/**
 * Замер кадра: сколько заняла каждая часть и какие кадры провалились.
 *
 * Зачем он встроен в игру, а не живёт в DevTools. Провалы редкие — один
 * кадр на 50–100 мс раз в несколько секунд, — и на чужой машине их не
 * воспроизвести: всё решает размер экрана и видеокарта. Поэтому игра сама
 * помнит последние провалы и по F3 показывает, в какой части кадра он
 * случился. Скопировать то же текстом — `__frames()` в консоли.
 *
 * Работает всегда, а не только при открытом F3: провал случается до того,
 * как успеваешь нажать клавишу. Цена — десяток `performance.now()` на кадр,
 * без выделения памяти: всё лежит в заранее созданных массивах.
 *
 * Время части включает то, что браузер сделал внутри её вызовов. Если
 * canvas ждал видеокарту посреди рисования стен, провал запишется на стены,
 * хотя дело не в них, — поэтому смотреть надо на то, повторяется ли часть
 * от провала к провалу, а не на один случай.
 */

export const PART = {
  SIM: 0, UI: 1, GROUND: 2, WALLS: 3, FIELD: 4, HEROES: 5, BUSHES: 6, BARS: 7, FX: 8, HUD: 9,
};
export const PART_NAMES = [
  'симуляция', 'интерфейс', 'земля', 'стены', 'снаряды', 'бойцы', 'кусты', 'полоски', 'эффекты', 'HUD',
];

const N = PART_NAMES.length;
const HISTORY = 240;      // около трёх секунд на 75 Гц — столько видно на графике
const LOG = 8;            // последних провалов в памяти

/* Провал — кадр, пропустивший больше одного обновления экрана. Одиночный
   пропуск случается и в здоровой игре и глазом почти не виден. */
const LONG_K = 2.5;

let t0 = 0;
let parts = new Float64Array(N);        // текущий кадр
let prevParts = new Float64Array(N);    // прошлый: провал виден только по следующему кадру
let typical = 1000 / 60;
let simAcc = 0;                         // симуляция, ещё не отнесённая к кадру

/* Среднее по частям за последние секунды. Провалы показывают редкие рывки,
   а ровно медленный кадр виден только здесь: на слабом телефоне каждая
   часть дороже, и важно, какая из них съедает кадр постоянно. */
const avg = new Float64Array(N);

const gaps = new Float32Array(HISTORY);   // интервалы между кадрами, по кругу
let gapHead = 0;
export const longFrames = [];   // { at, gap, work, parts: Float64Array }

/** Начать отсчёт части. */
export function begin() {
  t0 = performance.now();
}

/** Закрыть часть и сразу начать следующую. Повторные вызовы складываются. */
export function mark(part) {
  const now = performance.now();
  if (part === PART.SIM) simAcc += now - t0;
  else parts[part] += now - t0;
  t0 = now;
}

/**
 * Начало рисования кадра. gapMs — сколько прошло с прошлого кадра; если это
 * провал, виноват прошлый кадр, и в журнал идут его части.
 */
export function frame(gapMs) {
  const t = prevParts; prevParts = parts; parts = t;
  parts.fill(0);
  /* Цикл зовёт update до render, так что накопленная симуляция — уже этого
     кадра, а не закрытого: она открывает новый. */
  parts[PART.SIM] = simAcc;
  simAcc = 0;

  for (let i = 0; i < N; i++) avg[i] += (prevParts[i] - avg[i]) * 0.02;

  gaps[gapHead] = gapMs;
  gapHead = (gapHead + 1) % HISTORY;
  if (gapMs > typical * LONG_K) {
    let work = 0;
    for (let i = 0; i < N; i++) work += prevParts[i];
    longFrames.push({ at: performance.now(), gap: gapMs, work, parts: prevParts.slice() });
    if (longFrames.length > LOG) longFrames.shift();
  } else {
    // обычный интервал медленно подстраивается под частоту экрана
    typical += (gapMs - typical) * 0.02;
  }
}

/** Части только что закрытого кадра (живой массив — копировать, если хранить). */
export const closedParts = () => prevParts;

/** Интервалы между кадрами от старых к новым — для графика. */
export function eachGap(fn) {
  for (let i = 0; i < HISTORY; i++) fn(gaps[(gapHead + i) % HISTORY], i, HISTORY);
}

export const typicalGapMs = () => typical;

/** Самая долгая часть кадра — { name, ms }. */
export function worstPart(p) {
  let best = 0;
  for (let i = 1; i < N; i++) if (p[i] > p[best]) best = i;
  return { name: PART_NAMES[best], ms: p[best] };
}

/** Средний кадр по частям текстом: «земля 0.4 · стены 0.2 …», мс. */
export function averageText() {
  let sum = 0;
  const list = [];
  for (let i = 0; i < N; i++) {
    sum += avg[i];
    if (avg[i] >= 0.05) list.push(PART_NAMES[i] + ' ' + avg[i].toFixed(2));
  }
  return `в среднем ${sum.toFixed(2)} мс: ` + list.join(' · ');
}

/** Журнал провалов текстом — для консоли. */
export function longFramesText() {
  const head = averageText() + '\n';
  if (!longFrames.length) return head + 'провалов не было';
  const now = performance.now();
  return head + longFrames.map((f) => {
    const list = [];
    for (let i = 0; i < N; i++) if (f.parts[i] >= 1) list.push(PART_NAMES[i] + ' ' + f.parts[i].toFixed(1));
    const ago = ((now - f.at) / 1000).toFixed(1);
    return `${ago} с назад · кадр ${f.gap.toFixed(0)} мс · код игры ${f.work.toFixed(1)} мс` +
      (list.length ? ' · ' + list.join(', ') : '');
  }).join('\n');
}
