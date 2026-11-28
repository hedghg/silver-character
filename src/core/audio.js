import { storage } from '@as/platform/index.js';
import { clamp, fxRandom } from '@as/core/math.js';

/**
 * Процедурный звук на WebAudio. Внешних файлов нет ни одного — как и картинка,
 * каждый звук собирается кодом в тот момент, когда он понадобился: пара
 * осцилляторов и полоса шума через фильтр с огибающей.
 *
 * Так сделано по той же причине, что и графика: игра остаётся одним каталогом
 * с текстом, который открывается и правится целиком. Плюс у синтеза есть то,
 * чего не даст библиотека сэмплов: выстрел каждого класса можно вывести из его
 * роли, а не подбирать на слух из чужого набора, и один и тот же звук не
 * повторяется нота в ноту — высота слегка гуляет от раза к разу.
 *
 * Инициализация ленивая: до первого клика браузер всё равно не даст звучать
 * (автозапуск заблокирован), поэтому AudioContext создаётся из `unlock()`,
 * которую main.js зовёт по первому нажатию.
 */

const MASTER = 0.5;      // громкость по умолчанию, дальше её крутит игрок
const MAX_VOICES = 22;   // одновременно звучащих голосов — потолок против каши
const NEAR = 240;        // ближе — на полной громкости
const FAR = 1100;        // дальше — не слышно вообще
const HALF_W = 600;      // половина кадра: по ней раскладывается стерео

/* Минимальный промежуток между двумя звуками одного рода. Дробовик выдаёт
   восемь попаданий в один кадр, а в столкновении стреляют десять
   бойцов сразу: без этого порога всё превращается в белый шум. */
const GAP = {
  shot: 0.035, hit: 0.045, death: 0.05, crate: 0.06,
  cube: 0.05, gem: 0.05, poison: 0.25, super: 0.05, tap: 0.04, bounce: 0.07,
  tick: 0.05,
};

const KEY = 'azurestars.mute';
const VOL_KEY = 'azurestars.volume';
const MUS_KEY = 'azurestars.music';

let ctx = null;
let master = null;
let noiseBuf = null;
let muted = load();
let volume = loadVolume();
const active = [];            // времена окончания звучащих голосов
const lastAt = new Map();     // род звука → когда он звучал в прошлый раз
const listener = { x: 0, y: 0 };

function load() {
  try { return storage.getItem(KEY) === '1'; } catch { return false; }
}

function save() {
  try { storage.setItem(KEY, muted ? '1' : '0'); } catch { /* приватный режим */ }
}

function loadVolume() {
  try {
    const v = parseFloat(storage.getItem(VOL_KEY));
    return Number.isFinite(v) ? clamp(v, 0, 1) : MASTER;
  } catch { return MASTER; }
}

/** Итоговая громкость выхода: ноль, если выключено. */
function applyVolume() {
  if (master) master.gain.value = muted ? 0 : volume;
}

/* ---------- запуск ---------- */

/** Создаёт контекст по первому жесту пользователя; повторные вызовы дёшевы. */
function unlock() {
  if (ctx) {
    if (ctx.state === 'suspended' && !held) ctx.resume();
    return;
  }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  /* Компрессор на выходе — не для красоты: голосов бывает два десятка,
     и без него залп со взрывом уходят в клиппинг и хрустят. */
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 8;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;
  comp.connect(ctx.destination);

  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(comp);

  // секунда белого шума, из которой нарезаны все шумовые звуки
  const n = Math.floor(ctx.sampleRate);
  noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = fxRandom() * 2 - 1;

  if (musicOn && wantMusic) { setTrack(wantMusic); startMusic(); }
  if (held) ctx.suspend();
}

/* Страница держит игру тихой (platform/hold.js): свёрнута, без фокуса, идёт
   реклама. Контекст приостанавливается целиком — вместе с расписанием
   музыки, а не только громкость в ноль: после паузы трек продолжится с того
   же места. Первый жест после этого его не разбудит (unlock). */
let held = false;
function hold(on) {
  held = !!on;
  if (!ctx) return;
  if (held) ctx.suspend(); else ctx.resume();
}

/* Музыку просят завести ещё до первого жеста — контекста тогда нет.
   Запоминаем, какой трек просили, и заводим его сразу, как он появится. */
let wantMusic = false;

function toggleMute() {
  muted = !muted;
  save();
  applyVolume();
  return muted;
}

function setVolume(v) {
  volume = clamp(v, 0, 1);
  try { storage.setItem(VOL_KEY, String(volume)); } catch { /* не судьба */ }
  applyVolume();
}

/* ---------- позиция ---------- */

/**
 * Громкость и панорама источника относительно камеры. За FAR не слышно совсем:
 * карта втрое шире кадра, и без обрезки в ушах постоянно идёт чужой бой,
 * которого не видно.
 *
 * Уши стоят на камере, а не на бойце, потому что слышно должно быть ровно то,
 * что видно: источник у левого края кадра и звучит слева. Но у края карты
 * камера упирается в границу и отъезжает от игрока — и собственный выстрел
 * начинал бы уезжать вбок и глохнуть. Поэтому всё своё (`mine`) считается
 * непозиционным: то, что делаешь сам, слышно изнутри головы, а не с экрана.
 */
function place(x, y) {
  if (x == null) return { gain: 1, pan: 0 };
  const dx = x - listener.x, dy = y - listener.y;
  const d = Math.hypot(dx, dy);
  if (d >= FAR) return null;
  const k = d <= NEAR ? 1 : 1 - (d - NEAR) / (FAR - NEAR);
  return { gain: k * k, pan: clamp(dx / HALF_W, -1, 1) * 0.8 };
}

/** Голос: громкость и панорама, дальше всё сводится в общий выход. */
function bus(gain, pan) {
  const g = ctx.createGain();
  g.gain.value = gain;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(master);
  } else {
    g.connect(master);   // Safari постарше стерео-панорамы не знает
  }
  return g;
}

/** Пускать ли ещё один голос: старые вычёркиваем по времени окончания. */
function budget(dur) {
  const now = ctx.currentTime;
  for (let i = active.length - 1; i >= 0; i--) {
    if (active[i] <= now) active.splice(i, 1);
  }
  if (active.length >= MAX_VOICES) return false;
  active.push(now + dur);
  return true;
}

/* ---------- кирпичи синтеза ---------- */

/**
 * Огибающая: мгновенная атака и экспоненциальный спад. Экспонента, а не
 * линейка, потому что слух логарифмичен — линейное затухание слышно как
 * обрыв в конце.
 */
function env(t0, dur, gain, attack = 0.004) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  return g;
}

/** Тон с проездом по частоте от f0 к f1 — из него собрано всё «музыкальное». */
function tone(dest, o) {
  const t0 = ctx.currentTime + (o.delay || 0);
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
  }
  const e = env(t0, o.dur, o.gain ?? 0.3, o.attack);
  osc.connect(e);
  e.connect(dest);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

/** Шум через фильтр, тоже с проездом — из него собрано всё «физическое». */
function noise(dest, o) {
  const t0 = ctx.currentTime + (o.delay || 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = o.rate ?? 1;
  const f = ctx.createBiquadFilter();
  f.type = o.filter || 'lowpass';
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) {
    f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
  }
  f.Q.value = o.q ?? 1;
  const e = env(t0, o.dur, o.gain ?? 0.3, o.attack);
  src.connect(f);
  f.connect(e);
  e.connect(dest);
  src.start(t0, fxRandom() * 0.5);   // каждый раз с другого места буфера
  src.stop(t0 + o.dur + 0.02);
}

/** Разброс высоты: один и тот же звук подряд не должен звучать нота в ноту. */
const vary = (v, k = 0.06) => v * (1 + (fxRandom() * 2 - 1) * k);

/* ---------- сами звуки ---------- */

/**
 * Выстрел у каждого класса свой, и выведен он из роли, а не из вкуса:
 * у стрелка — щелчок с искрой, у дробовиков — короткий выхлоп шумом,
 * у убийцы — тонкий укол, у контроля — свист волны, у поддержки — мягкая
 * нота, у артиллерии — глухой хлопок миномёта. По звуку слышно, кто стреляет
 * рядом, даже если его самого не видно.
 */
const SHOTS = {
  blaster(g) {
    tone(g, { type: 'sawtooth', f0: vary(1250), f1: 380, dur: 0.1, gain: 0.3 });
    noise(g, { filter: 'highpass', f0: 2200, dur: 0.05, gain: 0.18 });
  },
  tank(g) {
    noise(g, { f0: vary(2400), f1: 320, dur: 0.18, gain: 0.42 });
    tone(g, { f0: 170, f1: 60, dur: 0.13, gain: 0.34 });
  },
  damage(g) {
    noise(g, { f0: vary(1700), f1: 420, dur: 0.13, gain: 0.32 });
    tone(g, { type: 'square', f0: 230, f1: 110, dur: 0.08, gain: 0.16 });
  },
  assassin(g) {
    tone(g, { type: 'triangle', f0: vary(980), f1: 520, dur: 0.06, gain: 0.2 });
    noise(g, { filter: 'bandpass', f0: 3200, q: 2, dur: 0.035, gain: 0.16 });
  },
  control(g) {
    noise(g, { filter: 'bandpass', f0: vary(700), f1: 2800, q: 2.2, dur: 0.22, gain: 0.3 });
    tone(g, { type: 'triangle', f0: 420, f1: 900, dur: 0.18, gain: 0.12 });
  },
  support(g) {
    tone(g, { f0: vary(560, 0.03), dur: 0.16, gain: 0.22, attack: 0.012 });
    tone(g, { type: 'triangle', f0: 840, dur: 0.12, gain: 0.1, delay: 0.03 });
  },
  artillery(g) {
    tone(g, { f0: vary(320), f1: 70, dur: 0.17, gain: 0.4 });
    noise(g, { f0: 900, f1: 200, dur: 0.1, gain: 0.22 });
  },
  /* Коржик — не укол Убийцы, а выпечка с подноса: звонкий «тынь» металла
     и три коротких «шух», ровно в такт трём коржикам (GAP 0.07 в korzhik.js).
     Атака одна — и звук один, иначе порог рода съел бы второй и третий бросок. */
  /* Финн ничем не стреляет, поэтому ни выхлопа, ни щелчка: широкий «вух»
     рассекаемого воздуха и низкий лязг железа в конце замаха. */
  /* Единственный звук в игре, у которого удар не в начале: сперва три щелчка
     цепи — это занос, — и только к концу заноса рассекаемый воздух и лязг
     железа. Слышимый занос важнее красоты: по нему уворачиваются на слух,
     не глядя в сторону Финна. Задержки привязаны к `wind` из heroes/finn.js
     (0.20 с) — поменяется занос, надо двигать и их. */
  finn(g) {
    for (let i = 0; i < 3; i++) {
      noise(g, { filter: 'bandpass', f0: vary(1450 + i * 190), f1: 2500, q: 6, dur: 0.05, gain: 0.1, delay: i * 0.06 });
    }
    noise(g, { filter: 'bandpass', f0: vary(430), f1: 1700, q: 1.0, dur: 0.26, gain: 0.34, delay: 0.18 });
    tone(g, { type: 'triangle', f0: vary(140), f1: 78, dur: 0.22, gain: 0.34, delay: 0.27 });
    tone(g, { type: 'square', f0: 600, f1: 260, dur: 0.08, gain: 0.09, delay: 0.28 });
  },
  /* Трубик — единственный, кто стреляет нотами: короткий сигнал горна из двух
     тонов квартой вверх (соль — до). Пила, а не синус, — медь звучит резко;
     вторая нота с задержкой ровно во вдох атаки (\`wind\` 0.06 в heroes/trubik.js). */
  trubik(g) {
    const f = vary(392, 0.02);
    tone(g, { type: 'sawtooth', f0: f, dur: 0.07, gain: 0.12, attack: 0.01 });
    tone(g, { type: 'sawtooth', f0: f * 4 / 3, dur: 0.16, gain: 0.15, attack: 0.012, delay: 0.06 });
    tone(g, { type: 'square', f0: f * 8 / 3, dur: 0.12, gain: 0.04, delay: 0.06 });
  },
  /* Тина: огоньки вылетают из фонаря — три тихих стеклянных «дзинь» вверх
     и мягкий взмах шеста под ними. Синус, а не пила: её атака про свет,
     а не про удар, и рядом с медью Трубика не должна звучать резко. */
  ferry(g) {
    const f = vary(880, 0.03);
    [0, 0.04, 0.08].forEach((d, i) => {
      tone(g, { type: 'sine', f0: f * (1 + i * 0.25), f1: f * (1.08 + i * 0.25), dur: 0.1, gain: 0.08, delay: d });
    });
    noise(g, { filter: 'bandpass', f0: 520, f1: 1300, q: 0.8, dur: 0.16, gain: 0.14 });
  },
  /* Мира: Звёздочка срывается с ладони — короткий хрустальный «дзинь»
     с мягкой вершиной. Тише и выше огоньков Тины: одна звезда, а не строй. */
  mira(g) {
    const f = vary(1568, 0.03);
    tone(g, { type: 'sine', f0: f, f1: f * 1.12, dur: 0.12, gain: 0.1 });
    tone(g, { type: 'triangle', f0: f * 2, dur: 0.07, gain: 0.03, delay: 0.02 });
    noise(g, { filter: 'highpass', f0: 3200, dur: 0.05, gain: 0.05 });
  },
  /* Алиса: шашку отправляют щелчком, как по доске, — сухой деревянный
     «тк» без звона. Звенят у неё только дамки (recall), и бросок
     не должен звучать как супер. */
  alice(g) {
    noise(g, { filter: 'bandpass', f0: vary(1900, 0.06), q: 3.2, dur: 0.04, gain: 0.3 });
    tone(g, { type: 'triangle', f0: vary(720, 0.04), f1: 520, dur: 0.06, gain: 0.12 });
    noise(g, { filter: 'highpass', f0: 2600, f1: 1400, dur: 0.12, gain: 0.05, delay: 0.02 });
  },
  /* Робин: щелчок спуска и короткий свист болта — сухо и без электрического
     звона Вольта. Пила не нужна: арбалет — дерево и жила, а не медь. */
  sentinel(g) {
    noise(g, { filter: 'bandpass', f0: vary(1200, 0.05), q: 2.4, dur: 0.035, gain: 0.3 });
    tone(g, { type: 'triangle', f0: vary(260, 0.04), f1: 150, dur: 0.07, gain: 0.14 });
    noise(g, { filter: 'highpass', f0: 3000, f1: 1800, dur: 0.14, gain: 0.06, delay: 0.03 });
  },
  korzhik(g) {
    tone(g, { type: 'triangle', f0: vary(1480, 0.03), f1: 1320, dur: 0.12, gain: 0.12 });
    tone(g, { type: 'sine', f0: 2960, dur: 0.07, gain: 0.05 });
    for (let i = 0; i < 3; i++) {
      const d = i * 0.07;
      noise(g, { filter: 'bandpass', f0: vary(900 + i * 250), f1: 2600, q: 1.6, dur: 0.06, gain: 0.22, delay: d });
      tone(g, { f0: vary(420 + i * 60), f1: 260, dur: 0.035, gain: 0.1, delay: d });
    }
  },
};


/* ---------- музыка ---------- */

/**
 * Музыки две, и разница между ними — не украшение, а информация: по одному
 * такту слышно, где ты находишься. В меню играет спокойный круг, в бою — та же
 * идея, но вдвое быстрее, с барабаном на каждой доле и без воздуха между нотами.
 *
 * Мелодии как записи нет ни у той, ни у другой — есть сетка: четыре аккорда
 * по кругу, по ним арпеджио, под ними бас и пульс. Ноты выкладываются вперёд
 * небольшими порциями по часам аудио-контекста, а не по таймеру страницы:
 * setInterval в фоновой вкладке плывёт, и музыка начинает спотыкаться.
 */

/* Ля-минор: Am — F — C — G. Дешёвый и безотказный круг, который не надоедает
   за те полминуты, что человек проводит в меню. */
const MENU_CHORDS = [
  { root: 220.00, notes: [220.00, 261.63, 329.63] },   // Am
  { root: 174.61, notes: [174.61, 220.00, 261.63] },   // F
  { root: 261.63, notes: [261.63, 329.63, 392.00] },   // C
  { root: 196.00, notes: [196.00, 246.94, 293.66] },   // G
];

/* Бой: ре-минор, круг тянет вверх и после C хочет начаться заново, а не
   успокоиться. Dm — Bb — F — C. */
const BATTLE_CHORDS = [
  { root: 293.66, notes: [293.66, 349.23, 440.00] },   // Dm
  { root: 233.08, notes: [233.08, 293.66, 349.23] },   // Bb
  { root: 349.23, notes: [349.23, 440.00, 523.25] },   // F
  { root: 261.63, notes: [261.63, 329.63, 392.00] },   // C
];

/* Верхний голос: по одной ноте на восьмушку, рисунок повторяется, но каждый
   круг чуть смещается — из-за этого петля не читается как петля. */
const MENU_FIGURE = [0, 2, 1, 2, 0, 1, 2, 1];
const BATTLE_FIGURE = [0, 1, 2, 1, 2, 1, 0, 2];

/**
 * Чем треки отличаются, кроме нот: темпом, громкостью и тем, есть ли под ними
 * барабан. Всё остальное — общий планировщик ниже, и второй трек не стоил
 * ни одной новой функции.
 *
 * Бой заметно тише меню: под музыку там идут выстрелы, попадания и супер,
 * и она обязана оставаться подложкой, а не спорить с ними за слух.
 */
const TRACKS = {
  menu: {
    bpm: 92, gain: 0.5, chords: MENU_CHORDS, figure: MENU_FIGURE,
    lead: 0.11, bass: 0.26, drums: false,
  },
  battle: {
    bpm: 138, gain: 0.3, chords: BATTLE_CHORDS, figure: BATTLE_FIGURE,
    lead: 0.085, bass: 0.3, drums: true,
  },
};

let musicOn = loadMusic();
let musicGain = null;
let track = TRACKS.menu;
let nextNote = 0;      // время следующей доли по часам контекста
let bar = 0;
let musicTimer = null;

function loadMusic() {
  try { return storage.getItem(MUS_KEY) !== '0'; } catch { return true; }
}

function musicBus() {
  if (musicGain) return musicGain;
  musicGain = ctx.createGain();
  musicGain.connect(master);
  return musicGain;
}

/** Одна доля: бас, аккорд на слабую, нота арпеджио, пульс и — в бою — барабан. */
function schedule(at, step) {
  const g = musicBus();
  const beat = 60 / track.bpm;
  const ch = track.chords[Math.floor(step / 4) % track.chords.length];
  const pos = step % 4;

  if (pos === 0) {
    tone(g, { type: 'triangle', f0: ch.root / 2, dur: beat * 1.6, gain: track.bass, attack: 0.02, delay: at });
  }
  if (pos === 2) {
    for (const n of ch.notes) {
      tone(g, { type: 'sine', f0: n, dur: beat * 1.1, gain: 0.07, attack: 0.05, delay: at });
    }
  }
  for (let e = 0; e < 2; e++) {
    const idx = (step * 2 + e) % track.figure.length;
    const oct = ((bar + Math.floor(step / 8)) % 2) ? 2 : 1;
    tone(g, {
      type: 'triangle', f0: ch.notes[track.figure[idx]] * oct,
      dur: beat * 0.5, gain: track.lead, attack: 0.008,
      delay: at + e * beat / 2,
    });
  }
  noise(g, {
    filter: 'highpass', f0: 6000, dur: 0.04,
    gain: pos % 2 ? 0.05 : 0.09, delay: at,
  });

  /* Барабан только в бою — он и делает всю разницу на слух: бочка на 1 и 3,
     хлопок на 2 и 4. Рисунок, под который не стоят на месте. */
  if (!track.drums) return;
  if (pos % 2 === 0) {
    tone(g, { f0: 130, f1: 45, dur: 0.16, gain: 0.34, attack: 0.004, delay: at });
  } else {
    noise(g, { filter: 'bandpass', f0: 1900, q: 0.9, dur: 0.13, gain: 0.16, delay: at });
  }
}

/**
 * Выкладывает вперёд всё, что должно прозвучать в ближайшие полторы секунды.
 * Запас нарочно большой: в неактивной вкладке браузер душит setInterval, и
 * с коротким горизонтом музыка начинала спотыкаться на каждой паузе.
 */
function pump() {
  if (!ctx || !musicOn) return;
  const beat = 60 / track.bpm;
  let step = Math.round(nextNote / beat);
  while (nextNote < ctx.currentTime + 1.5) {
    schedule(nextNote - ctx.currentTime, step);
    nextNote += beat;
    step++;
    if (step % 16 === 0) bar++;
  }
}

function startMusic() {
  if (!ctx || !musicOn || musicTimer || hushed.music) return;
  musicBus().gain.value = track.gain;
  nextNote = ctx.currentTime + 0.08;
  pump();
  musicTimer = setInterval(pump, 400);
}

function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

/**
 * Сменить трек. Уже выложенные вперёд ноты доигрывают: обрывать их значило бы
 * щёлкать на каждом переходе, а полторы секунды старого круга под новую сцену
 * не замечает никто.
 */
function setTrack(name) {
  const next = TRACKS[name];
  if (!next || next === track) return;
  track = next;
  bar = 0;
  if (musicTimer) { stopMusic(); startMusic(); }
}

/* Тишина на время теста скорости (ui/bench.js): не выключатель игрока,
   в профиль не пишется. `sfx` глушит звуки событий так, что их голоса даже
   не создаются, `music` останавливает досыпание нот — тест сравнивает бой
   со звуком и без, и «без» должно значить «без всякой работы на звук». */
let hushed = { sfx: false, music: false };

function hush(h) {
  hushed = { sfx: !!h.sfx, music: !!h.music };
  if (hushed.music) stopMusic();
  else if (musicOn && wantMusic) startMusic();
}

function toggleMusic() {
  musicOn = !musicOn;
  try { storage.setItem(MUS_KEY, musicOn ? '1' : '0'); } catch { /* не судьба */ }
  if (musicOn && wantMusic) startMusic(); else stopMusic();
  return musicOn;
}

const Sfx = {
  unlock,
  hold,
  toggleMute,
  hush,
  get muted() { return muted; },
  get ready() { return !!ctx; },
  get volume() { return volume; },
  set volume(v) { setVolume(v); },

  get musicOn() { return musicOn; },
  toggleMusic,
  /**
   * Что играет сейчас: 'menu', 'battle' или false — тишина. Просить трек можно
   * когда угодно, в том числе до первого жеста пользователя: контекста тогда
   * ещё нет, просьба запоминается и исполняется, как только он появится.
   */
  music(name) {
    wantMusic = name ? (TRACKS[name] ? name : 'menu') : false;
    if (!wantMusic) { stopMusic(); return; }
    setTrack(wantMusic);
    startMusic();
  },

  /** Нажатие в меню: сухой щелчок, ничего не значащий, кроме «нажалось». */
  tap() {
    const g = start('tap', null, null, 0.1, 0.5);
    if (!g) return;
    tone(g, { type: 'square', f0: vary(880), f1: 620, dur: 0.05, gain: 0.14 });
    noise(g, { filter: 'highpass', f0: 3000, dur: 0.03, gain: 0.1 });
  },

  /** Куда «поставлены уши» — камера, то есть сам игрок. */
  listen(x, y) { listener.x = x; listener.y = y; },

  /** Выстрел бойца b; mine — стреляет тот, кто слушает. */
  shot(b, mine = b.isPlayer) {
    const g = start('shot', ...where(b.x, b.y, mine), 0.2, 0.9);
    if (!g) return;
    (SHOTS[b.hero.id] || SHOTS.blaster)(g);
  },

  /**
   * Попадание. Высота падает с уроном: слабый тик и тяжёлый удар должны
   * различаться на слух, иначе по звуку не понять, чем именно в тебя прилетело.
   * Свой урон отдельно подчёркнут низом — его надо замечать, не глядя на полоску.
   */
  hit(x, y, dmg, mine) {
    const g = start('hit', ...where(x, y, mine), 0.12, mine ? 1.15 : 0.75);
    if (!g) return;
    const k = clamp(dmg / 900, 0.25, 1.6);
    noise(g, { f0: vary(2000) / k, f1: 500, dur: 0.07, gain: 0.3 });
    tone(g, { type: 'triangle', f0: 330 / k, f1: 130, dur: 0.07, gain: 0.26 });
    if (mine) tone(g, { f0: 190, f1: 90, dur: 0.18, gain: 0.34 });
  },

  death(x, y, mine) {
    const g = start('death', ...where(x, y, mine), 0.5, mine ? 1.2 : 0.8);
    if (!g) return;
    noise(g, { f0: 1300, f1: 180, dur: 0.45, gain: 0.32 });
    tone(g, { type: 'sawtooth', f0: vary(420), f1: 70, dur: 0.4, gain: 0.24 });
  },

  /** Ящик: сухой треск и пара щепок вдогонку. */
  crate(x, y) {
    const g = start('crate', x, y, 0.2, 0.95);
    if (!g) return;
    noise(g, { filter: 'bandpass', f0: vary(950), q: 3, dur: 0.13, gain: 0.4 });
    for (const [d, f] of [[0, 210], [0.035, 300], [0.075, 170]]) {
      tone(g, { type: 'square', f0: vary(f), dur: 0.04, gain: 0.12, delay: d });
    }
  },

  /** Стена: она сносится насовсем, и звучать должна тяжелее ящика. */
  wall(x, y) {
    const g = start('crate', x, y, 0.6, 1.1);
    if (!g) return;
    noise(g, { f0: 500, f1: 80, dur: 0.55, gain: 0.45 });
    tone(g, { f0: 95, f1: 40, dur: 0.5, gain: 0.36 });
  },

  cube(x, y, mine) {
    const g = start('cube', ...where(x, y, mine), 0.22, 0.9);
    if (!g) return;
    tone(g, { type: 'triangle', f0: 660, dur: 0.09, gain: 0.24 });
    tone(g, { type: 'triangle', f0: 990, dur: 0.15, gain: 0.22, delay: 0.07 });
  },

  gem(x, y, mine) {
    const g = start('gem', ...where(x, y, mine), 0.24, 0.9);
    if (!g) return;
    tone(g, { f0: 1180, dur: 0.13, gain: 0.2 });
    tone(g, { f0: 1770, dur: 0.17, gain: 0.16, delay: 0.06 });
  },

  ball(x, y, mine) {
    const g = start('ball', ...where(x, y, mine), 0.18, 0.8);
    if (!g) return;
    tone(g, { type: 'triangle', f0: 520, f1: 760, dur: 0.11, gain: 0.2 });
    noise(g, { filter: 'bandpass', f0: 700, q: 2, dur: 0.08, gain: 0.12 });
  },

  kick(x, y, mine, strong = false) {
    const g = start('kick', ...where(x, y, mine), 0.25, strong ? 1.05 : 0.85);
    if (!g) return;
    noise(g, { filter: 'lowpass', f0: strong ? 900 : 1200, f1: 180, dur: 0.16, gain: 0.32 });
    tone(g, { f0: strong ? 150 : 210, f1: 65, dur: 0.2, gain: 0.3 });
  },

  /**
   * Мяч ударился о стену. Глуше и тише удара ногой, и тем ниже, чем медленнее
   * катился: по звуку слышно, отскочил мяч в поле или уже доживает у стенки.
   */
  bounce(x, y, power) {
    const g = start('bounce', x, y, 0.14, 0.2 + power * 0.35);
    if (!g) return;
    tone(g, { f0: 200 + power * 150, f1: 80, dur: 0.12, gain: 0.22 });
    noise(g, { filter: 'bandpass', f0: 520, q: 1.6, dur: 0.06, gain: 0.1 });
  },

  /**
   * Звёздочка отскочила от стены: звон, и с каждым отскоком выше — по звуку
   * слышно, что удар растёт. Не глухой стук мяча: звезда, а не резина.
   */
  ricochet(x, y, n = 1) {
    const g = start('bounce', x, y, 0.16, 0.55);
    if (!g) return;
    const f = 1175 * Math.pow(1.19, Math.max(0, n - 1));
    tone(g, { type: 'sine', f0: f, f1: f * 1.05, dur: 0.14, gain: 0.12 });
    tone(g, { type: 'sine', f0: f * 1.5, dur: 0.1, gain: 0.05, delay: 0.03 });
  },

  /**
   * Колыбельная легла: три ноты музыкальной шкатулки вниз и шорох пыли.
   * Слышно всем рядом — засыпают не только свои, и чужому надо понять, что
   * его выключили, а не что он завис.
   */
  lullaby(x, y) {
    const g = start('super', x, y, 0.9, 0.8);
    if (!g) return;
    [1319, 1047, 784].forEach((f, i) => {
      tone(g, { type: 'sine', f0: f, dur: 0.28, gain: 0.1, delay: i * 0.13 });
      tone(g, { type: 'sine', f0: f * 2, dur: 0.12, gain: 0.025, delay: i * 0.13 });
    });
    noise(g, { filter: 'bandpass', f0: 4000, f1: 1800, q: 0.7, dur: 0.5, gain: 0.07 });
  },

  /**
   * Шашка легла на пол: короткий стук дерева о камень. Тихо — шашек за бой
   * ложится много, но слышно, куда: раскладку врага узнают и ушами.
   */
  checker(x, y) {
    const g = start('bounce', x, y, 0.1, 0.4);
    if (!g) return;
    noise(g, { filter: 'bandpass', f0: vary(1300, 0.08), q: 2.5, dur: 0.035, gain: 0.22 });
    tone(g, { type: 'triangle', f0: vary(430, 0.05), f1: 300, dur: 0.05, gain: 0.1 });
  },

  goal(ours) {
    const g = start('goal', null, null, 0.8, 1);
    if (!g) return;
    const notes = ours ? [523, 659, 784, 1047] : [392, 330, 262];
    notes.forEach((f, i) => tone(g, { type: 'triangle', f0: f, dur: 0.25, gain: 0.2, delay: i * 0.08 }));
  },

  /** Супер набрался — только у игрока и только один раз на заряд. */
  superReady() {
    const g = start('ready', null, null, 0.45, 0.85);
    if (!g) return;
    for (const [d, f] of [[0, 660], [0.09, 880], [0.18, 1320]]) {
      tone(g, { type: 'triangle', f0: f, dur: 0.24, gain: 0.2, delay: d, attack: 0.01 });
    }
  },

  /** Что-то засчитано: шаг обучения, купленный уровень. Короткий восходящий
   *  росчерк, ни на что другое в игре не похожий. */
  cheer() {
    const g = start('cheer', null, null, 0.5, 0.9);
    if (!g) return;
    [784, 1047, 1568].forEach((f, i) => tone(g, {
      type: 'triangle', f0: f, dur: i === 2 ? 0.34 : 0.13,
      gain: 0.2, delay: i * 0.07, attack: 0.008,
    }));
  },

  /* ---- ящики ---- */

  /** Ящик упал на экран открытия: глухой удар, чтобы у него был вес. */
  boxLand() {
    const g = start('box', null, null, 0.4, 0.9);
    if (!g) return;
    tone(g, { f0: 150, f1: 48, dur: 0.22, gain: 0.45, attack: 0.003 });
    noise(g, { filter: 'lowpass', f0: 900, f1: 200, dur: 0.18, gain: 0.25 });
  },

  /** Удар по ящику. `k` 0..1 — насколько близко к открытию: каждый следующий
   *  стук выше предыдущего, и по звуку слышно, что вот-вот откроется. */
  boxTap(k = 0) {
    const g = start('box', null, null, 0.35, 0.9);
    if (!g) return;
    tone(g, { f0: vary(170 + k * 140), f1: 70, dur: 0.14, gain: 0.4, attack: 0.003 });
    noise(g, { filter: 'bandpass', f0: 1400 + k * 1600, q: 1.4, dur: 0.1, gain: 0.22 });
    tone(g, { type: 'triangle', f0: 880 * (1 + k), dur: 0.12, gain: 0.08, delay: 0.03 });
  },

  /** Крышка слетела: хлопок, свист вверх и мажорный аккорд под вспышку. */
  boxBurst() {
    const g = start('boxBurst', null, null, 1.1, 1);
    if (!g) return;
    noise(g, { filter: 'bandpass', f0: 500, f1: 5000, q: 0.8, dur: 0.45, gain: 0.34 });
    tone(g, { f0: 110, f1: 40, dur: 0.35, gain: 0.45 });
    [523, 659, 784, 1047].forEach((f, i) => tone(g, {
      type: 'triangle', f0: f, dur: 0.6, gain: 0.12, delay: 0.08 + i * 0.03, attack: 0.01,
    }));
  },

  /** Выпали монеты: россыпь звонких щелчков. */
  boxCoins() {
    const g = start('boxItem', null, null, 0.6, 0.9);
    if (!g) return;
    for (let i = 0; i < 6; i++) {
      tone(g, { type: 'square', f0: vary(2300, 0.15), f1: 1700, dur: 0.05, gain: 0.05, delay: i * 0.055 });
    }
  },

  /** Выпали очки силы: электрический росчерк вверх. */
  boxPower() {
    const g = start('boxItem', null, null, 0.6, 0.9);
    if (!g) return;
    tone(g, { type: 'sawtooth', f0: 220, f1: 1300, dur: 0.28, gain: 0.12 });
    tone(g, { type: 'triangle', f0: 660, f1: 1760, dur: 0.3, gain: 0.12, delay: 0.04 });
    noise(g, { filter: 'highpass', f0: 4000, dur: 0.2, gain: 0.08, delay: 0.1 });
  },

  /** Перед бойцом: ещё не ясно, что выпало, и звук не должен ничего обещать.
   *  Низкий гул нарастает, над ним — редкие звенящие ноты без тоники, ни
   *  мажор, ни минор: ожидание, а не радость. Радость — у `boxHero`. */
  boxMystery() {
    const g = start('boxItem', null, null, 2.6, 1);
    if (!g) return;
    tone(g, { f0: 55, f1: 82, dur: 2.4, gain: 0.3, attack: 1.6 });
    tone(g, { type: 'triangle', f0: 110, f1: 164, dur: 2.4, gain: 0.08, attack: 1.8 });
    noise(g, { filter: 'bandpass', f0: 400, f1: 3200, q: 2, dur: 2.2, gain: 0.12 });
    [1480, 1976, 1661, 2217, 1864].forEach((f, i) => tone(g, {
      type: 'sine', f0: f, dur: 0.5, gain: 0.05, delay: 0.25 + i * 0.32, attack: 0.02,
    }));
  },

  /** Выпал боец: самое редкое, что бывает в ящике, поэтому длиннее и ниже
   *  прочих — гул снизу и фанфара из двух аккордов поверх. */
  boxHero() {
    const g = start('boxItem', null, null, 1.6, 1);
    if (!g) return;
    tone(g, { f0: 90, f1: 55, dur: 0.9, gain: 0.35, attack: 0.05 });
    noise(g, { filter: 'bandpass', f0: 300, f1: 6000, q: 0.7, dur: 0.6, gain: 0.2 });
    [[392, 494, 587], [523, 659, 784, 1047]].forEach((chord, j) => chord.forEach((f) => tone(g, {
      type: 'triangle', f0: f, dur: j ? 0.8 : 0.22, gain: 0.1, delay: 0.12 + j * 0.24, attack: 0.01,
    })));
  },

  /** Счётчик выпадения крутится: тихий тик, реже раза в 50 мс не бывает. */
  boxTick() {
    const g = start('tick', null, null, 0.05, 0.5);
    if (!g) return;
    tone(g, { type: 'square', f0: vary(1500, 0.1), dur: 0.025, gain: 0.05 });
  },

  /** Пуск супера: свист замаха и низ под ним. */
  superFire(x, y, mine, id = '') {
    const g = start('super', ...where(x, y, mine), 0.5, mine ? 1.15 : 0.85);
    if (!g) return;
    /* Общий сбор Трубика — не свист, а сигнал горна: тремя нотами вверх
       по трезвучию и долгой верхней. Замаха-свиста у него нет: врагу нечего
       бояться, а своим надо услышать, что пора собираться. */
    /* Мира отпускает Звёздочку — не свист удара, а мягкий взлёт вверх:
       сама пыль прозвучит, когда ляжет (lullaby). */
    /* Алиса зовёт дамки — не свист удара, а торжественная квинта вверх
       и звон под ней: «Пора короноваться!». Удары пойдут потом, от шашек. */
    if (id === 'alice') {
      [523, 784, 1047].forEach((f, i) => {
        tone(g, { type: 'triangle', f0: f, dur: i === 2 ? 0.32 : 0.1, gain: 0.13, attack: 0.008, delay: i * 0.07 });
      });
      tone(g, { type: 'sine', f0: 2093, dur: 0.3, gain: 0.04, delay: 0.14 });
      noise(g, { filter: 'bandpass', f0: 1800, f1: 3600, q: 1, dur: 0.25, gain: 0.08 });
      return;
    }
    /* Перекат Робина: шорох плаща по земле и два быстрых щелчка перезарядки —
       рывок слышен как движение, а не как удар. */
    if (id === 'sentinel') {
      noise(g, { filter: 'bandpass', f0: 700, f1: 2400, q: 0.9, dur: 0.28, gain: 0.14 });
      tone(g, { type: 'triangle', f0: 300, f1: 180, dur: 0.05, gain: 0.1, delay: 0.16 });
      tone(g, { type: 'triangle', f0: 340, f1: 210, dur: 0.05, gain: 0.1, delay: 0.24 });
      return;
    }
    if (id === 'mira') {
      tone(g, { type: 'sine', f0: 660, f1: 1320, dur: 0.4, gain: 0.14 });
      tone(g, { type: 'triangle', f0: 990, f1: 1980, dur: 0.3, gain: 0.05, delay: 0.05 });
      noise(g, { filter: 'highpass', f0: 2500, dur: 0.3, gain: 0.06 });
      return;
    }
    if (id === 'trubik') {
      [392, 523, 659, 784].forEach((f, i) => {
        tone(g, { type: 'sawtooth', f0: f, dur: i === 3 ? 0.4 : 0.1, gain: 0.14, attack: 0.012, delay: i * 0.09 });
      });
      return;
    }
    noise(g, { filter: 'bandpass', f0: 300, f1: 2400, q: 1.2, dur: 0.3, gain: 0.3 });
    tone(g, { type: 'sawtooth', f0: vary(760), f1: 190, dur: 0.26, gain: 0.2 });
    tone(g, { f0: 220, f1: 55, dur: 0.45, gain: 0.4 });
  },

  /** Яд: шипение на каждом тике урона вне зоны — сигнал «уходи отсюда». */
  poison() {
    const g = start('poison', null, null, 0.4, 0.7);
    if (!g) return;
    noise(g, { filter: 'highpass', f0: 2600, f1: 1200, dur: 0.35, gain: 0.22 });
    tone(g, { type: 'triangle', f0: 300, f1: 210, dur: 0.3, gain: 0.1 });
  },

  win() {
    const g = start('end', null, null, 1.1, 1);
    if (!g) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(g, {
      type: 'triangle', f0: f, dur: i === 3 ? 0.7 : 0.28,
      gain: 0.24, delay: i * 0.13, attack: 0.012,
    }));
  },

  lose() {
    const g = start('end', null, null, 1.3, 1);
    if (!g) return;
    [440, 349, 262, 196].forEach((f, i) => tone(g, {
      type: 'triangle', f0: f, dur: i === 3 ? 0.9 : 0.34,
      gain: 0.22, delay: i * 0.17, attack: 0.014,
    }));
  },
};

/** Своё звучит из головы (без координат), чужое — с того места, где оно на экране. */
const where = (x, y, mine) => (mine ? [null, null] : [x, y]);

/**
 * Общая проходная для всех звуков: контекст поднят, не молчим, род звука не
 * тараторит, голосов ещё хватает и источник в пределах слышимости. Возвращает
 * готовый голос или null — тогда звук просто не играем.
 */
function start(kind, x, y, dur, vol) {
  if (!ctx || muted || hushed.sfx) return null;
  const now = ctx.currentTime;
  const gap = GAP[kind];
  if (gap) {
    if (now - (lastAt.get(kind) || -1) < gap) return null;
    lastAt.set(kind, now);
  }
  const pos = place(x, y);
  if (!pos) return null;
  if (!budget(dur)) return null;
  return bus(pos.gain * vol, pos.pan);
}

export { Sfx };
