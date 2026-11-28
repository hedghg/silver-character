import { closedParts, PART_NAMES } from '@as/core/frameprof.js';
import { TH } from '@as/render/theme.js';

/**
 * Тест скорости: один и тот же бой ботов, прогнанный несколько раз с разными
 * выключенными слоями, и отчёт, по которому видно, откуда рывки.
 *
 * Зачем он, когда есть «Замер кадра». Замер говорит, что рывок был и что
 * код игры в нём почти не работал («вне игры»), но не говорит, кто тогда
 * работал: браузер, видеокарта, сборщик мусора, звук. Это выясняется
 * только вычитанием: тот же бой без звука, без бойцов, с меньшей
 * резкостью — и если рывки ушли вместе со слоем, виноват он. Бой каждый раз
 * один и тот же (то же зерно, та же карта, те же боты), иначе разница
 * между прогонами была бы разницей между стычками.
 *
 * Вдобавок, где браузер это умеет (Chrome 123+), рывки сверяются с его
 * записями долгих кадров (Long Animation Frames): если во время рывка
 * главный поток был свободен, ждали не скрипт, а видеокарту или систему.
 *
 * Прогон «как в игре» стоит и первым, и последним: если к концу рывков
 * заметно больше, телефон греется и сбрасывает частоту — тогда сравнивать
 * середину с началом надо с поправкой.
 *
 * Бой ботов не трогают пальцами, а телефон на касание отвечает по-своему:
 * поднимает частоту экрана, будит ядра. Поэтому есть и второй режим —
 * запись следующего живого боя целиком (`armLive`): те же замеры плюс
 * касания и то, на какой частоте экран шёл каждую секунду. Отчёт — после
 * боя, поверх результатов.
 */

const SCENARIOS = [
  { id: 'full', name: 'как в игре' },
  { id: 'nomusic', name: 'без музыки', music: false },
  { id: 'nosound', name: 'без звука совсем', music: false, sfx: false },
  { id: 'noheroes', name: 'без бойцов', heroes: false },
  { id: 'nooverlay', name: 'без полосок и эффектов', overlay: false },
  { id: 'dpr1', name: 'резкость ×1', dpr: 1 },
  { id: 'blank', name: 'без рисования мира', world: false },
  { id: 'full2', name: 'как в игре, повтор' },
];

const SETTLE_MS = 1500;     // после смены сценария: сборщик и кэши успокаиваются, не в счёт
const MEASURE_MS = 12000;
const CAP = 4000;           // кадров на сценарий с запасом: 12 с на 144 Гц — 1728
const LIVE_CAP = 60000;     // живой бой: до семи минут на 144 Гц
const NEAR_TOUCH = 150;     // мс вокруг нажатия или отпускания, где рывок считается «от касания»
const RATES = [30, 45, 48, 60, 72, 90, 120, 144];   // частоты экранов телефонов
const GC_DROP = 256 * 1024; // куча похудела на столько за кадр — это сборка мусора
const LOAF_SHARE = 0.25;    // какая доля рывка должна прийтись на долгий кадр браузера
/* Интервал от этого и выше — не рывок игры, а пауза снаружи: вкладку
   свернули, опустили шторку, браузер придушил фон (цикл и так режет шаг
   до 0.25 с). Такие кадры не в счёт, а прогон с ними помечается как сбитый:
   сравнивать его с остальными нельзя. */
const PAUSE_MS = 200;
const SPOILED = 3;          // пауз в прогоне, после которых он сбит
/* Части кадра хранятся только у длинных кадров: среднее по бою говорит, что
   дорого всегда, а рывок — это кадр, в котором одна часть вдруг раздулась.
   Порог ниже нижней планки рывка (35 мс), поэтому все рывки попадут. */
const SLOW_MS = 30;
const SLOW_CAP = 3000;
const NEAR_SWITCH = 1000;   // мс вокруг смены частоты экрана, где рывок считается «от смены»

const heap = () => performance.memory?.usedJSHeapSize ?? 0;

function makeRun(scn, cap = CAP) {
  return {
    scn,
    n: 0,
    cap,
    at: new Float64Array(cap),     // когда кадр начал рисоваться, performance.now()
    gap: new Float32Array(cap),    // сколько прошло с прошлого кадра
    work: new Float32Array(cap),   // код игры в закрытом кадре
    worst: new Uint8Array(cap),    // его самая долгая часть
    gc: new Uint8Array(cap),       // между кадрами похудела куча
    parts: new Float64Array(PART_NAMES.length),
    slow: [],                      // { k, parts } — части кадров длиннее SLOW_MS
    heapUp: 0,                     // сколько куча выросла за прогон — темп выделения
    heapSeen: false,
    paused: 0,
    t0: 0, t1: 0,
  };
}

/**
 * `h` — ручки main.js: `start(scn)` заводит бой под сценарий (зерно, флаги
 * слоёв, резкость, звук), `finish()` возвращает всё как было и уходит
 * в меню, `info()` — строка про экран и холст.
 */
export function makeBench(h) {
  let runs = null, idx = -1, phase = '', left = 0, lastHeap = 0;
  let loafs = [], observer = null, loafKind = '';
  let taps = 0, tapAt = 0;
  let measureMs = MEASURE_MS;
  /* Живой бой: null — не просили; { run: null } — ждём начала боя;
     { run, touch } — пишем. */
  let live = null;

  function watchBrowser() {
    loafs = [];
    const types = globalThis.PerformanceObserver?.supportedEntryTypes || [];
    loafKind = types.includes('long-animation-frame') ? 'long-animation-frame'
      : types.includes('longtask') ? 'longtask' : '';
    if (!loafKind) return;
    observer = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        loafs.push({
          start: e.startTime,
          end: e.startTime + e.duration,
          blocking: e.blockingDuration || 0,
          // стиль и раскладка — от их начала до конца кадра
          layout: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          scripts: (e.scripts || []).map((s) => ({
            what: (s.invokerType || '') + ' ' + (s.invoker || '').slice(0, 60),
            where: (s.sourceURL || '').split('/').pop() + (s.sourceFunctionName ? ' ' + s.sourceFunctionName : ''),
            ms: s.duration,
          })),
        });
      }
    });
    observer.observe({ type: loafKind, buffered: false });
  }

  /** Кадр в прогон: интервал до него, работа закрытого кадра, сборка мусора. */
  function record(r, gapMs, now, dh) {
    if (gapMs >= PAUSE_MS) { r.paused++; return; }
    if (r.n >= r.cap) return;
    const p = closedParts();
    let work = 0, worst = 0;
    for (let i = 0; i < p.length; i++) {
      work += p[i];
      r.parts[i] += p[i];
      if (p[i] > p[worst]) worst = i;
    }
    const k = r.n++;
    if (gapMs >= SLOW_MS && r.slow.length < SLOW_CAP) r.slow.push({ k, parts: Float32Array.from(p) });
    r.at[k] = now; r.gap[k] = gapMs; r.work[k] = work; r.worst[k] = worst;
    if (dh < -GC_DROP) r.gc[k] = 1;
    if (dh > 0) r.heapUp += dh;
    if (dh !== 0) r.heapSeen = true;
  }

  /* Касания живого боя. Слушаем окно на погружении и пассивно: игре
     ничего не мешаем и видим все пальцы, над каким бы слоем они ни были. */
  function makeTouchLog() {
    const t = { downs: [], ups: [], holds: [], moves: 0, open: new Map(), off: null };
    const down = (e) => { t.downs.push(e.timeStamp); t.open.set(e.pointerId, e.timeStamp); };
    const up = (e) => {
      t.ups.push(e.timeStamp);
      const from = t.open.get(e.pointerId);
      if (from !== undefined) { t.holds.push([from, e.timeStamp]); t.open.delete(e.pointerId); }
    };
    const move = () => { t.moves++; };
    const opt = { capture: true, passive: true };
    addEventListener('pointerdown', down, opt);
    addEventListener('pointerup', up, opt);
    addEventListener('pointercancel', up, opt);
    addEventListener('pointermove', move, opt);
    t.off = () => {
      removeEventListener('pointerdown', down, opt);
      removeEventListener('pointerup', up, opt);
      removeEventListener('pointercancel', up, opt);
      removeEventListener('pointermove', move, opt);
      // палец, лежавший на экране к концу боя, держался до конца записи
      const end = performance.now();
      for (const from of t.open.values()) t.holds.push([from, end]);
    };
    return t;
  }

  function liveFrame(gapMs, fighting, now, dh) {
    if (!live.run) {
      if (!fighting) return;
      live.run = makeRun({ id: 'live', name: 'живой бой' }, LIVE_CAP);
      live.run.t0 = now;
      live.touch = makeTouchLog();
      watchBrowser();
      return;
    }
    if (fighting) { record(live.run, gapMs, now, dh); return; }
    // бой кончился — отчёт поверх результатов
    const { run, touch } = live;
    live = null;
    run.t1 = now;
    touch.off();
    observer?.disconnect();
    observer = null;
    const text = liveReport(run, touch);
    console.info(text);
    globalThis.__benchReport = text;
    showReport(text, 'ЗАМЕР БОЯ');
  }

  function next() {
    idx++;
    if (idx >= SCENARIOS.length) { done(); return; }
    phase = 'settle';
    left = Math.min(SETTLE_MS, measureMs);
    h.start(SCENARIOS[idx]);
    lastHeap = heap();
  }

  function done() {
    observer?.disconnect();
    observer = null;
    const text = report();
    runs = null;
    h.finish();
    console.info(text);
    globalThis.__benchReport = text;
    showReport(text);
  }

  function cancel() {
    observer?.disconnect();
    observer = null;
    runs = null;
    h.finish();
  }

  /* Прервать — двойным тапом: одиночное касание во время теста бывает и
     случайным, а прогон жалко терять на второй минуте. */
  addEventListener('pointerdown', () => {
    if (!runs) return;
    const now = performance.now();
    taps = now - tapAt < 400 ? taps + 1 : 1;
    tapAt = now;
    if (taps >= 2) cancel();
  });

  return {
    get running() { return !!runs; },
    /** Ждёт ли запись живого боя или уже пишет. */
    get liveArmed() { return !!live; },

    /** Записать следующий живой бой; повторный вызов отменяет ожидание. */
    armLive() {
      if (live?.run) return true;
      live = live ? null : { run: null };
      return !!live;
    },

    /** `sec` — длина прогона; меньше обычной нужна только для проверки самого теста. */
    start(sec) {
      if (runs) return;
      measureMs = sec > 0 ? sec * 1000 : MEASURE_MS;
      runs = SCENARIOS.map(makeRun);
      idx = -1;
      watchBrowser();
      next();
    },

    /**
     * Раз в кадр, сразу после `FrameProf.frame`: интервал до этого кадра и
     * работа закрытого кадра — это одна пара, как и в журнале провалов.
     */
    frame(gapMs, fighting) {
      if (!runs && !live) return;
      const now = performance.now();
      const hp = heap();
      const dh = hp - lastHeap;
      lastHeap = hp;
      if (live) { liveFrame(gapMs, fighting, now, dh); return; }
      left -= gapMs;
      if (phase === 'settle') {
        if (left <= 0) { phase = 'measure'; left = measureMs; runs[idx].t0 = now; }
        return;
      }
      const r = runs[idx];
      record(r, gapMs, now, dh);
      if (left <= 0) { r.t1 = now; next(); }
    },

    /** Строка хода теста внизу кадра, в координатах кадра. */
    draw(ctx, w, hgt) {
      if (live?.run) {
        // запись идёт — это должно быть видно, но не мешать бою
        ctx.save();
        ctx.font = 'bold 14px ' + TH.font;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,90,90,.85)';
        ctx.fillText('● ЗАМЕР БОЯ', w / 2, hgt - 8);
        ctx.restore();
        return;
      }
      if (!runs || idx < 0) return;
      const s = SCENARIOS[idx];
      const sec = Math.max(0, Math.ceil(left / 1000));
      const text = `ТЕСТ СКОРОСТИ ${idx + 1}/${SCENARIOS.length} · ${s.name}` +
        (phase === 'settle' ? ' · готовим' : ` · ${sec} с`) + ' · двойной тап — прервать';
      ctx.save();
      ctx.font = 'bold 18px ' + TH.font;
      ctx.textAlign = 'center';
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(w / 2 - tw / 2 - 12, hgt - 44, tw + 24, 30);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, w / 2, hgt - 23);
      ctx.restore();
    },
  };

  /* ---------- разбор ---------- */

  function report() {
    const ran = runs.filter((r) => r.n > 10);
    if (!ran.length) return 'ТЕСТ СКОРОСТИ: ни один прогон не успел набрать кадров';
    // частота экрана — по самому ровному прогону: медиана его интервалов
    const refresh = Math.min(...ran.map((r) => pct(r.gap, r.n, 0.5)));
    const spoiled = ran.filter((r) => r.paused >= SPOILED);
    const limit = Math.max(2.5 * refresh, 35);
    const stats = ran.map((r) => analyze(r, limit));
    // сбитые прогоны в таблице видны, а в выводы не идут
    const byId = Object.fromEntries(stats.filter((s) => !s.spoiled).map((s) => [s.id, s]));

    const L = [];
    L.push('ТЕСТ СКОРОСТИ AzureStars');
    L.push(h.info());
    L.push(`экран ~${(1000 / refresh).toFixed(0)} Гц (кадр ${refresh.toFixed(1)} мс) · рывок — кадр длиннее ${limit.toFixed(0)} мс` +
      ` · долгие кадры браузера: ${loafKind || 'не поддерживаются'}` +
      ` · память: ${ran.some((r) => r.heapSeen) ? 'видна' : 'не видна'}`);
    L.push('');
    L.push(row(['сценарий', 'FPS', 'медиана', 'p95', 'p99', 'макс', 'рывков/мин', 'в рывках', 'код', 'код/рывок', 'браузер', 'GC'],
      [24, 5, 8, 6, 6, 6, 11, 9, 6, 10, 8, 5]));
    for (const s of stats) {
      L.push(row([
        (s.spoiled ? '*' : '') + s.name, s.fps.toFixed(0), s.p50.toFixed(1), s.p95.toFixed(1), s.p99.toFixed(1), s.max.toFixed(0),
        s.perMin.toFixed(1), s.spikeShare.toFixed(1) + '%', s.work.toFixed(1), s.spikes ? s.spikeWork.toFixed(1) : '—',
        s.spikes && loafKind ? s.loafShare.toFixed(0) + '%' : '—',
        s.spikes && s.heapSeen ? s.gcShare.toFixed(0) + '%' : '—',
      ], [24, 5, 8, 6, 6, 6, 11, 9, 6, 10, 8, 5]));
    }
    L.push('');
    L.push('медиана/p95/p99/макс — интервал между кадрами, мс; код — работа игры на кадр, мс;');
    L.push('браузер — доля рывков, в которые главный поток был занят (долгий кадр браузера);');
    L.push('GC — доля рывков, совпавших со сборкой мусора.');
    if (spoiled.length) {
      L.push(`* прогон сбит: ${spoiled.map((r) => r.scn.name).join(', ')} — игра вставала на паузу дольше ${PAUSE_MS} мс` +
        ' (сворачивали, шторка, звонок); паузы не в счёт, но в выводах эти прогоны не участвуют');
    }

    const full = byId.full;
    if (full) {
      L.push('');
      L.push('части кадра «как в игре», мс в среднем: ' + PART_NAMES
        .map((n, i) => [n, full.parts[i]]).filter(([, v]) => v >= 0.03)
        .map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' · '));
      L.push(`память: выделяется ~${(full.alloc / 1024 / 1024).toFixed(1)} МБ/с`);
    }

    /* Долгие кадры — только из окон замера: промотка боя между прогонами
       тоже долгий кадр, и в списке она заслонила бы всё остальное. */
    const measured = loafs.filter((e) => ran.some((r) => e.end > r.t0 && e.start < r.t1));
    const src = topScripts(measured);
    if (src.length) {
      L.push('');
      L.push('кто занимал главный поток в долгих кадрах (весь тест):');
      for (const [what, ms] of src) L.push(`  ${ms.toFixed(0).padStart(6)} мс  ${what}`);
    }
    const layout = measured.reduce((a, e) => a + e.layout, 0);
    if (loafKind) L.push(`долгих кадров браузера за замеры: ${measured.length}, стиль и раскладка в них: ${layout.toFixed(0)} мс`);

    L.push('');
    L.push('ВЫВОД');
    for (const v of verdict(byId, refresh, src.length)) L.push('• ' + v);
    return L.join('\n');
  }

  /* ---------- живой бой ---------- */

  function liveReport(r, touch) {
    if (r.n < 60) return 'ЗАМЕР БОЯ: бой вышел слишком коротким, чтобы что-то сказать';
    const p50 = pct(r.gap, r.n, 0.5);
    const limit = Math.max(2.5 * p50, 35);
    const st = analyze(r, limit);
    const secs = (r.t1 - r.t0) / 1000;

    /* Частота экрана по секундам: медиана интервалов в каждой секунде,
       приведённая к ближайшей частоте телефонов. Сколько раз она менялась —
       столько раз телефон переключал режим экрана посреди боя. */
    const share = new Map();
    let switches = 0, prev = 0, from = 0;
    const switchAt = [];
    for (let i = 0; i <= r.n; i++) {
      if (i < r.n && r.at[i] - r.at[from] < 1000) continue;
      if (i - from >= 5) {
        const hz = nearest(1000 / pct(r.gap.subarray(from, i), i - from, 0.5));
        share.set(hz, (share.get(hz) || 0) + 1);
        if (prev && hz !== prev) { switches++; switchAt.push(r.at[from]); }
        prev = hz;
      }
      from = i;
    }
    const windows = [...share.values()].reduce((a, b) => a + b, 0) || 1;
    const rates = [...share].sort((a, b) => b[1] - a[1])
      .map(([hz, n]) => `${hz} Гц ${(n / windows * 100).toFixed(0)}%`).join(' · ');

    // рывки рядом с нажатием или отпусканием пальца и во время касания
    const edges = touch.downs.concat(touch.ups).sort((a, b) => a - b);
    let nearEdge = 0, whileHeld = 0, spikes = 0, nearSwitch = 0;
    for (let i = 0; i < r.n; i++) {
      if (r.gap[i] <= limit) continue;
      spikes++;
      const a = r.at[i] - r.gap[i], b = r.at[i];
      if (edges.some((t) => t >= a - NEAR_TOUCH && t <= b)) nearEdge++;
      if (switchAt.some((t) => Math.abs(t - b) <= NEAR_SWITCH)) nearSwitch++;
      if (touch.holds.some(([x, y]) => x < b && y > a)) whileHeld++;
    }
    let held = 0;
    for (const [x, y] of touch.holds) held += y - x;
    const heldShare = Math.min(100, held / (secs * 10));
    // сколько рывков попало бы к касанию случайно: доля времени у краёв касаний
    const edgeChance = Math.min(100, edges.length * (NEAR_TOUCH + p50 * 2.5) / (secs * 10));
    const switchChance = Math.min(100, switches * 2 * NEAR_SWITCH / (secs * 10));

    /* Части кадра в рывках против среднего: какая часть раздувается.
       Считается прирост, а не доля — бойцы дороги всегда, и в рывке их
       большая цифра ещё ничего не значит. */
    const jerkParts = new Float64Array(PART_NAMES.length);
    let jerkN = 0;
    for (const f of r.slow) {
      if (r.gap[f.k] <= limit) continue;
      jerkN++;
      for (let i = 0; i < jerkParts.length; i++) jerkParts[i] += f.parts[i];
    }
    const grown = jerkN ? PART_NAMES
      .map((n, i) => [n, jerkParts[i] / jerkN, jerkParts[i] / jerkN - st.parts[i]])
      .filter(([, , d]) => d >= 0.5).sort((a, b) => b[2] - a[2]) : [];
    /* Во сколько раз выросла каждая заметная часть. Если все выросли почти
       одинаково — от чистого JS симуляции до вызовов холста, — дело не
       в одной части, а в том, что весь поток шёл медленнее: телефон сбросил
       частоту ядра или пересадил поток на малое ядро. */
    const ratios = jerkN ? PART_NAMES
      .map((n, i) => [st.parts[i], jerkParts[i] / jerkN]).filter(([a]) => a >= 0.25)
      .map(([a, j]) => j / a).sort((a, b) => a - b) : [];
    const uniform = ratios.length >= 4 && ratios[0] >= 2 && ratios[ratios.length - 1] / ratios[0] < 3.5;
    const slowK = ratios.length ? ratios[ratios.length >> 1] : 1;

    const measured = loafs.filter((e) => e.end > r.t0 && e.start < r.t1);
    const L = [];
    L.push('ЗАМЕР БОЯ AzureStars');
    L.push(h.info());
    L.push(`бой ${secs.toFixed(0)} с · кадр обычно ${p50.toFixed(1)} мс · рывок — длиннее ${limit.toFixed(0)} мс` +
      ` · долгие кадры браузера: ${loafKind || 'не поддерживаются'}`);
    L.push('');
    L.push(row(['', 'FPS', 'медиана', 'p95', 'p99', 'макс', 'рывков/мин', 'в рывках', 'код', 'код/рывок', 'браузер', 'пауз'],
      [12, 5, 8, 6, 6, 6, 11, 9, 6, 10, 8, 5]));
    L.push(row(['живой бой', st.fps.toFixed(0), st.p50.toFixed(1), st.p95.toFixed(1), st.p99.toFixed(1), st.max.toFixed(0),
      st.perMin.toFixed(1), st.spikeShare.toFixed(1) + '%', st.work.toFixed(1), spikes ? st.spikeWork.toFixed(1) : '—',
      spikes && loafKind ? st.loafShare.toFixed(0) + '%' : '—', r.paused],
    [12, 5, 8, 6, 6, 6, 11, 9, 6, 10, 8, 5]));
    L.push('');
    L.push(`экран по секундам: ${rates || '—'} · смен частоты: ${switches}` +
      (spikes && switches ? ` · рывков в пределах секунды от смены: ${(nearSwitch / spikes * 100).toFixed(0)}%` +
        ` (случайно было бы ~${switchChance.toFixed(0)}%)` : ''));
    L.push(`касания: нажатий ${touch.downs.length}, палец на экране ${heldShare.toFixed(0)}% боя, ` +
      `движений пальца ${(touch.moves / Math.max(1, held / 1000)).toFixed(0)} в секунду касания`);
    if (spikes) {
      L.push(`рывков у нажатия или отпускания (±${NEAR_TOUCH} мс): ${(nearEdge / spikes * 100).toFixed(0)}%` +
        ` (случайно было бы ~${edgeChance.toFixed(0)}%) · во время касания: ${(whileHeld / spikes * 100).toFixed(0)}%` +
        ` (палец лежал ${heldShare.toFixed(0)}% времени)`);
    }
    L.push('части кадра, мс в среднем: ' + PART_NAMES
      .map((n, i) => [n, st.parts[i]]).filter(([, v]) => v >= 0.03)
      .map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' · '));
    if (jerkN) {
      L.push(`части кадра в рывках (${jerkN}), мс: ` + PART_NAMES
        .map((n, i) => [n, jerkParts[i] / jerkN]).filter(([, v]) => v >= 0.03)
        .map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' · '));
    }
    const src = topScripts(measured);
    if (src.length) {
      L.push('');
      L.push('кто занимал главный поток в долгих кадрах:');
      for (const [what, ms] of src) L.push(`  ${ms.toFixed(0).padStart(6)} мс  ${what}`);
    }

    L.push('');
    L.push('ВЫВОД');
    const out = [];
    if (st.perMin < 3) out.push(`рывков мало (${st.perMin.toFixed(1)} в минуту) — бой шёл ровно`);
    if (switches >= 3) out.push(`экран ${switches} раз менял частоту посреди боя (${rates}) — это решает телефон, и каждая смена видна как рывок или смена плавности`);
    /* Доли «липнут к…» — только от трёх рывков: «100%» из двух рывков —
       совпадение, а не причина. */
    if (spikes >= 3 && nearEdge / spikes * 100 > Math.max(2 * edgeChance, 30)) {
      out.push(`рывки липнут к нажатию и отпусканию пальца (${(nearEdge / spikes * 100).toFixed(0)}% против ~${edgeChance.toFixed(0)}% случайно) — телефон перестраивается на касание: частота экрана, частота ядер`);
    }
    if (spikes >= 3 && switches && nearSwitch / spikes * 100 > Math.max(1.5 * switchChance, 30)) {
      out.push(`рывки липнут к смене частоты экрана (${(nearSwitch / spikes * 100).toFixed(0)}% против ~${switchChance.toFixed(0)}% случайно)`);
    }
    if (spikes && st.spikeWork > Math.min(0.5 * limit, 2 * st.work) && uniform) {
      out.push(`в рывках весь кадр игры медленнее в ~${slowK.toFixed(1)} раза, и все части поровну — ` +
        'не одна часть раздулась, а телефон замедлил процессор (сбросил частоту ядра или пересадил игру на слабое ядро); ' +
        `помогает только меньше работы на кадр: сейчас ${st.work.toFixed(1)} мс в среднем`);
    } else if (spikes && st.spikeWork > Math.min(0.5 * limit, 2 * st.work)) {
      out.push(`в рывках работает сам код игры (${st.spikeWork.toFixed(1)} мс против ${st.work.toFixed(1)} в среднем)` +
        (grown.length ? ' — раздувается: ' + grown.slice(0, 3).map(([n, , d]) => `${n} +${d.toFixed(1)}`).join(', ') : ''));
    }
    if (spikes && loafKind === 'long-animation-frame') out.push(busyLine(st.loafShare, src.length));
    if (!out.length) out.push('явного виновника нет — пришли отчёт целиком');
    for (const v of out) L.push('• ' + v);
    return L.join('\n');
  }

  function analyze(r, limit) {
    const secs = (r.t1 - r.t0) / 1000 || measureMs / 1000;
    let spikes = 0, spikeTime = 0, total = 0, work = 0, gcHits = 0, loafHits = 0;
    const spikeWork = [];
    for (let i = 0; i < r.n; i++) {
      total += r.gap[i];
      work += r.work[i];
      if (r.gap[i] <= limit) continue;
      spikes++;
      spikeTime += r.gap[i];
      spikeWork.push(r.work[i]);
      if (r.gc[i]) gcHits++;
      const a = r.at[i] - r.gap[i], b = r.at[i];
      if (loafs.some((e) => Math.min(b, e.end) - Math.max(a, e.start) > r.gap[i] * LOAF_SHARE)) loafHits++;
    }
    spikeWork.sort((x, y) => x - y);
    return {
      id: r.scn.id,
      name: r.scn.name,
      spoiled: r.paused >= SPOILED,
      fps: r.n / secs,
      p50: pct(r.gap, r.n, 0.5),
      p95: pct(r.gap, r.n, 0.95),
      p99: pct(r.gap, r.n, 0.99),
      max: pct(r.gap, r.n, 1),
      spikes,
      perMin: spikes / secs * 60,
      spikeShare: total ? spikeTime / total * 100 : 0,
      work: work / r.n,
      spikeWork: spikeWork.length ? spikeWork[spikeWork.length >> 1] : 0,
      loafShare: spikes ? loafHits / spikes * 100 : 0,
      gcShare: spikes ? gcHits / spikes * 100 : 0,
      heapSeen: r.heapSeen,
      parts: Array.from(r.parts, (v) => v / r.n),
      alloc: r.heapUp / secs,
    };
  }

  function topScripts(list) {
    const sum = new Map();
    for (const e of list) {
      for (const s of e.scripts) {
        const key = `${s.what.trim()} · ${s.where}`;
        sum.set(key, (sum.get(key) || 0) + s.ms);
      }
    }
    return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }

  /**
   * Вывод словами. Числа выше — для разбора, а сюда то, что из них следует:
   * какой слой убрали — и рывков стало заметно меньше.
   */
  function verdict(s, refresh, named) {
    const out = [];
    // опора — первый полный прогон, а если он сбит — повтор
    const base = s.full || s.full2;
    if (!base) return ['прогон «как в игре» не состоялся или сбит — сравнивать не с чем; запусти тест ещё раз и не трогай телефон до отчёта'];
    const rate = base.perMin;
    if (s.full && s.full2 && s.full2.perMin > rate * 1.8 + 3) {
      out.push(`к концу теста рывков больше (${rate.toFixed(0)} → ${s.full2.perMin.toFixed(0)} в минуту): телефон греется и сбрасывает частоту — середину теста сравнивай с повтором`);
    }
    // опора — среднее двух полных прогонов, если оба есть: так меньше шума
    const ref = s.full && s.full2 ? (rate + s.full2.perMin) / 2 : rate;
    if (ref < 3) out.push(`рывков в полном бою мало (${ref.toFixed(1)} в минуту) — в этом тесте игра идёт ровно; если в живом бою дёргается, дело во вводе пальцами или в чём-то вне боя ботов`);
    const cause = {
      nomusic: 'музыка боя',
      nosound: 'звук (выстрелы, попадания, музыка)',
      noheroes: 'отрисовка бойцов',
      nooverlay: 'полоски здоровья, подписи и эффекты',
      dpr1: 'резкость холста: видеокарте не хватает сил на столько пикселей',
    };
    if (ref >= 3) {
      for (const [id, why] of Object.entries(cause)) {
        const x = s[id];
        if (!x) continue;
        const drop = 1 - x.perMin / ref;
        if (drop < 0.5) continue;
        // без музыки рывки остались, без всего звука ушли — значит, не музыка
        const sfxOnly = id === 'nosound' && s.nomusic && s.nomusic.perMin > ref * 0.5;
        out.push(`${x.name}: рывков на ${(drop * 100).toFixed(0)}% меньше — причина: ` +
          (sfxOnly ? 'звуки выстрелов и попаданий, музыка ни при чём' : why));
      }
      if (s.blank && s.blank.perMin >= ref * 0.5) {
        out.push(`рывки остаются даже без рисования мира (${s.blank.perMin.toFixed(0)} в минуту) — дело не в графике боя: сборка мусора, звук, браузер или сама система`);
      }
    }
    if (base.p50 > refresh * 1.15) out.push(`обычный кадр медленнее экрана (${base.p50.toFixed(1)} мс при ${refresh.toFixed(1)}) — игра не успевает ровно, не только рывками`);
    if (base.spikes) {
      if (base.spikeWork > 0.5 * refresh * 2.5) out.push(`в рывках работает сам код игры (${base.spikeWork.toFixed(1)} мс) — смотреть части кадра выше`);
      if (loafKind === 'long-animation-frame') out.push(busyLine(base.loafShare, named));
      if (base.heapSeen && base.gcShare >= 40) out.push(`${base.gcShare.toFixed(0)}% рывков совпадают со сборкой мусора — игра выделяет слишком много памяти`);
    }
    if (!out.length) out.push('явного виновника нет: ни один выключенный слой не убрал рывки — пришли отчёт целиком');
    return out;
  }
}

/* Занят ли главный поток в рывках. Браузер называет только скрипты дольше
   5 мс; если список пуст, занят был кадр целиком — наш рисующий вызов вместе
   с выдачей картинки, — а не посторонний скрипт. */
function busyLine(share, named) {
  if (share < 30) return `в ${(100 - share).toFixed(0)}% рывков главный поток свободен — ждали видеокарту, композитор или систему, а не скрипт`;
  return `в ${share.toFixed(0)}% рывков главный поток занят — ` +
    (named ? 'кто именно, в списке выше' : 'посторонних скриптов браузер не назвал: это сам кадр игры');
}

/** Доля q распределения первых n значений; массив не трогаем. */
function pct(arr, n, q) {
  if (!n) return 0;
  const a = Array.from(arr.subarray(0, n)).sort((x, y) => x - y);
  return a[Math.min(n - 1, Math.floor(q * (n - 1)))];
}

function row(cells, widths) {
  return cells.map((c, i) => (i === 0 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]))).join(' ');
}

/** Ближайшая частота экрана из тех, что бывают у телефонов. */
function nearest(hz) {
  return RATES.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a));
}

/** Отчёт поверх меню: текст моноширинным и кнопка «скопировать». */
function showReport(text, title = 'ТЕСТ СКОРОСТИ') {
  document.querySelector('.bench-report')?.remove();
  const box = document.createElement('div');
  box.className = 'bench-report';
  box.innerHTML =
    '<div class="bench-panel">' +
      '<h2></h2>' +
      '<pre></pre>' +
      '<div class="bench-actions">' +
        '<button class="btn btn--gold" data-act="copy">СКОПИРОВАТЬ</button>' +
        '<button class="btn" data-act="close">ГОТОВО</button>' +
      '</div>' +
    '</div>';
  box.querySelector('h2').textContent = title;
  box.querySelector('pre').textContent = text;
  const copyBtn = box.querySelector('[data-act="copy"]');
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // без https буфер обмена закрыт — выделяем текст, скопировать руками
      const range = document.createRange();
      range.selectNodeContents(box.querySelector('pre'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      document.execCommand?.('copy');
    }
    copyBtn.textContent = 'СКОПИРОВАНО';
  };
  box.querySelector('[data-act="close"]').onclick = () => box.remove();
  document.body.appendChild(box);
}
