/**
 * Журнал сети: что происходило со связью в сетевых боях — чтобы после игры
 * с другом через интернет было что показать, а не пересказывать «иногда
 * дёргало». Пишется всегда, в каждом сетевом бою, и стоит копейки: строка
 * в секунду и короткие события.
 *
 * Строка секунды — сводка: сколько пришло снимков и насколько неровно,
 * какой запас держит буфер снимков, насколько сервер поправлял своего
 * бойца, за сколько доходит свой ввод и как жил сам браузер (кадры, фризы).
 * К ней приклеивается сводка очереди ввода с сервера (server/match.js,
 * statOf): пропущенные сервером шаги, догон, выброшенные кадры.
 * События — редкое и заметное глазом: поправка больше пары шагов, пустой
 * буфер, обрыв связи, фриз страницы.
 *
 * Последние бои лежат в localStorage и переживают перезагрузку страницы.
 * F9 в любой момент или кнопка на экране итога сохраняют их файлом.
 */

import { storage } from '@as/platform/index.js';

const KEY = 'azurestars.netlog';
/* Боёв в памяти. Бой в десять минут — около 100 КБ, шесть влезают
   в localStorage с большим запасом. */
const KEEP = 6;
/* Событий на бой не больше: при совсем плохой связи они шли бы каждую
   секунду, а читать нужно начало беды, а не её тысячу повторов. */
const EVENTS_MAX = 400;
/* Фриз страницы — кадр дольше этого: за него к серверу уходит пачка
   кадров ввода разом, и такое видно в игре. */
const HITCH_MS = 60;

let cur = null;      // пишущийся бой
let acc = null;      // копящаяся секунда
let saved = 0;       // строк на момент прошлой записи в localStorage

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const round = (v, k = 1) => Math.round(v * k) / k;

function freshAcc() {
  return {
    t: 0, snaps: 0, gap: 0, late: 0,
    fixN: 0, fixSum: 0, fixMax: 0,
    rttN: 0, rttSum: 0, rttMax: 0,
    pingN: 0, pingSum: 0, pingMax: 0,
    bytes: 0, big: 0,
    frames: 0, hitch: 0, frameMax: 0, code: null, dpr: 0,
    unacked: 0, buf: 0, jit: 0, srv: null,
    shotN: 0, shotSum: 0, miss: 0,
    markN: 0, markSum: 0, markMiss: 0,
  };
}

function load() {
  try { return JSON.parse(storage.getItem(KEY)) || []; } catch { return []; }
}

function store() {
  if (!cur) return;
  saved = cur.rows.length;
  try {
    const all = load().filter((m) => m.meta.id !== cur.meta.id);
    all.push(cur);
    storage.setItem(KEY, JSON.stringify(all.slice(-KEEP)));
  } catch { /* нет места или хранилище закрыто — журнал останется в памяти */ }
}

export const NetLog = {
  /**
   * Начать бой. `meta` — режим, боец, место, зерно, сервер. Тот же бой
   * после переподключения (то же зерно) пишется дальше в ту же запись.
   */
  begin(meta) {
    if (cur && cur.meta.seed === meta.seed) { NetLog.event('rejoin'); return; }
    if (cur) NetLog.end(null);
    cur = {
      meta: {
        id: Date.now().toString(36),
        at: new Date().toISOString(),
        ua: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
        ...meta,
      },
      rows: [], events: [],
    };
    acc = freshAcc();
    acc.start = now();
    saved = 0;
  },

  get on() { return !!cur; },

  /** Событие: `kind` и немного чисел к нему. */
  event(kind, data = {}) {
    if (!cur || cur.events.length >= EVENTS_MAX) return;
    cur.events.push({ t: round((now() - acc.start) / 1000, 100), kind, ...data });
  },

  /** Снимок пришёл; `gap` — мс с прошлого, `size` — его длина. */
  snap(gap, size = 0) {
    if (!acc) return;
    acc.snaps++;
    acc.gap = Math.max(acc.gap, gap);
    acc.bytes += size;
    acc.big = Math.max(acc.big, size);
  },

  /** Пинг туда-обратно, мс: одна дорога, без очереди сервера. */
  ping(ms) {
    if (!acc) return;
    acc.pingN++; acc.pingSum += ms; acc.pingMax = Math.max(acc.pingMax, ms);
  },

  /** Сервер поправил своего бойца на `px` пикселей. */
  fix(px) {
    if (!acc) return;
    acc.fixN++; acc.fixSum += px; acc.fixMax = Math.max(acc.fixMax, px);
  },

  /** Свой кадр ввода вернулся учтённым через `ms`. */
  rtt(ms) {
    if (!acc) return;
    acc.rttN++; acc.rttSum += ms; acc.rttMax = Math.max(acc.rttMax, ms);
  },

  /** Предсказанный выстрел сервер подтвердил через `ms`: столько клик ждал бы без предсказания. */
  shot(ms) {
    if (!acc) return;
    acc.shotN++; acc.shotSum += ms;
  },

  /** Предсказанный выстрел не случился на сервере. */
  miss() { if (acc) acc.miss++; },

  /**
   * Своё попадание отмечено у клиента, и сервер подтвердил его через `ms`
   * (столько метка опередила цифру урона) — или, с `null`, так и не
   * подтвердил: метка была неверной.
   */
  mark(ms) {
    if (!acc) return;
    if (ms == null) acc.markMiss++;
    else { acc.markN++; acc.markSum += ms; }
  },

  /** Буфер снимков опустел — чужие бойцы встали, ожидая снимка. */
  late() { if (acc) acc.late++; },

  /** Состояние, которое берётся последним значением секунды. */
  state({ buf, jit, unacked }) {
    if (!acc) return;
    acc.buf = buf; acc.jit = jit;
    acc.unacked = Math.max(acc.unacked, unacked);
  },

  /** Сводка очереди ввода с сервера. */
  server(s) { if (acc) acc.srv = s; },

  /**
   * Кадр страницы длиной `ms`. `parts` — сколько в нём занял код игры по
   * частям (core/frameprof.js, PART_NAMES), `dpr` — резкость холста. Строка
   * секунды пишет их средним: по журналам 26.09 телефон держал 54–58 кадров
   * с провалами до 20, и было не понять, рисование ли это, снимки или сам
   * телефон, — а резкость «авто» снижается посреди боя сама.
   */
  frame(ms, parts = null, dpr = 0) {
    if (!acc) return;
    acc.frames++;
    if (parts) {
      acc.code ||= new Array(parts.length).fill(0);
      for (let i = 0; i < parts.length; i++) acc.code[i] += parts[i];
    }
    if (dpr) acc.dpr = round(dpr, 100);
    acc.frameMax = Math.max(acc.frameMax, ms);
    if (ms > HITCH_MS) { acc.hitch++; NetLog.event('hitch', { ms: round(ms) }); }
  },

  /** Шаг времени боя: раз в секунду копилка становится строкой. */
  tick(dt) {
    if (!acc || (acc.t += dt) < 1) return;
    const a = acc;
    cur.rows.push({
      t: round((now() - a.start) / 1000),
      snaps: a.snaps, gap: round(a.gap), late: a.late,
      fix: a.fixN ? round(a.fixSum / a.fixN, 100) : 0, fixMax: round(a.fixMax, 10),
      rtt: a.rttN ? round(a.rttSum / a.rttN) : null, rttMax: round(a.rttMax),
      ping: a.pingN ? round(a.pingSum / a.pingN) : null, pingMax: round(a.pingMax),
      kb: round(a.bytes / 1024, 10), big: a.big,
      buf: round(a.buf), jit: round(a.jit),
      unacked: a.unacked,
      fps: a.frames, hitch: a.hitch, frameMax: round(a.frameMax),
      code: a.code && a.frames ? a.code.map((v) => round(v / a.frames, 10)) : null, dpr: a.dpr || null,
      shots: a.shotN, shotMs: a.shotN ? round(a.shotSum / a.shotN) : null, miss: a.miss,
      marks: a.markN, markMs: a.markN ? round(a.markSum / a.markN) : null, markMiss: a.markMiss,
      srv: a.srv,
    });
    const start = a.start;
    acc = freshAcc();
    acc.start = start;
    if (cur.rows.length - saved >= 10) store();
  },

  /** Бой кончился: итог в шапку, бой — в память. */
  end(result) {
    if (!cur) return;
    if (result) cur.meta.result = result.title || (result.win ? 'win' : 'lose');
    cur.meta.secs = cur.rows.length;
    store();
    cur = null;
    acc = null;
  },

  /** Сохранённые бои — для файла и для проверки. */
  all() {
    const list = load();
    if (cur && !list.some((m) => m.meta.id === cur.meta.id)) list.push(cur);
    return list;
  },

  /** Отдать журнал файлом. Возвращает, было ли что отдавать. */
  download() {
    if (cur) store();
    const list = NetLog.all();
    if (!list.length) return false;
    const text = JSON.stringify({ kind: 'azurestars-netlog', v: 1, matches: list }, null, 1);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    a.download = `azurestars-net-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  },
};
