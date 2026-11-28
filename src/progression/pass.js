/**
 * Azure Pass: уровни, опыт на них, награды обеих веток и календарь сезонов.
 * Здесь только числа и арифметика — ни профиля, ни экрана, — поэтому таблицу
 * наград можно проверить в Node целиком, суммами.
 *
 * Опыт в пасс приходит только с заданий (progression/quests.js). За сами
 * бои его нет: иначе пасс проходился бы просто временем в игре, и задания
 * превратились бы в необязательную прибавку.
 *
 * Уровень L считается пройденным, когда опыта набрано на сумму первых L
 * уровней. Награды за пройденный уровень забираются кнопкой, как на пути
 * трофеев: ветка «с пассом» — только после покупки, но купленный посреди
 * сезона пасс открывает и все уже пройденные её уровни.
 */

export const PASS_MAX = 50;
/* Цена в гемах. Бесплатная ветка приносит 80 гемов за сезон — одной её
   хватает на следующий пасс: однажды купленный пасс дальше держится сам,
   а гемы с мега-заданий и ящиков остаются на магазин. */
export const PASS_PRICE = 67;
/* После 50-го уровня опыт не сгорает: каждые столько XP — бонусный ящик. */
export const BONUS_XP = 500;
/* Удвоитель удваивает столько опыта с заданий, сколько в нём лежит. */
export const DOUBLER_XP = 500;

/**
 * Опыт на уровень. Первые уровни дешёвые — пасс должен сдвинуться с первого
 * же задания, — середина ровная, последние пять дорогие: к концу сезона
 * финальный мегаящик должен ощущаться целью, а не случайностью.
 */
export function levelXp(level) {
  if (level <= 1) return 75;
  if (level <= 5) return 100;
  if (level <= 9) return 250;
  if (level <= 45) return 500;
  return 950;
}

/** Сколько опыта нужно, чтобы пройти уровни с первого по `level` включительно. */
export function xpToLevel(level) {
  let sum = 0;
  for (let l = 1; l <= Math.min(level, PASS_MAX); l++) sum += levelXp(l);
  return sum;
}

export const XP_TOTAL = xpToLevel(PASS_MAX);

/**
 * Где игрок в пассе: `level` — пройденных уровней (0..50), `into` и `need` —
 * прогресс к следующему, `bonus` — сколько бонусных ящиков набрано сверх 50-го.
 */
export function passProgress(xp) {
  const n = Math.max(0, Math.floor(xp) || 0);
  let level = 0;
  while (level < PASS_MAX && n >= xpToLevel(level + 1)) level++;
  if (level >= PASS_MAX) {
    const over = n - XP_TOTAL;
    return { level, into: over % BONUS_XP, need: BONUS_XP, bonus: Math.floor(over / BONUS_XP) };
  }
  return { level, into: n - xpToLevel(level), need: levelXp(level + 1), bonus: 0 };
}

/* ---- награды ---- */

const coins = (amount) => ({ kind: 'coins', amount });
const power = (amount) => ({ kind: 'power', amount });
const gems = (amount) => ({ kind: 'gems', amount });
const box = (size) => ({ kind: 'box', size });
const doubler = { kind: 'doubler', amount: DOUBLER_XP };
const pin = (id) => ({ kind: 'pin', id });
const icon = (id) => ({ kind: 'icon', id });

/**
 * Уровни по порядку: [бесплатно, с пассом]. В клетке одна награда или список.
 *
 * Суммы нарочно повторяются ступенями — 50, 100, 250, 500: одинаковые числа
 * читаются рядом лучше, чем 60, 70, 80, и рост заметен на глаз. Монет в каждой
 * ветке больше, чем очков силы: очки у бойцов копятся быстрее, упирается
 * прокачка в монеты. Мегаящик — на каждом десятом уровне обеих веток.
 */
const ROWS = [
  [coins(50), icon('azure')],
  [power(50), power(100)],
  [box('small'), box('big')],
  [gems(10), coins(100)],
  [coins(50), pin('starry')],
  [power(50), power(100)],
  [doubler, box('big')],
  [box('small'), coins(100)],
  [gems(10), power(100)],
  [box('mega'), box('mega')],
  [coins(100), coins(250)],
  [power(100), power(150)],
  [box('small'), box('big')],
  [gems(10), coins(250)],
  [coins(100), doubler],
  [power(100), power(150)],
  [pin('wink'), doubler],
  [doubler, coins(250)],
  [gems(10), power(150)],
  [box('mega'), box('mega')],
  [coins(250), coins(250)],
  [power(150), power(250)],
  [box('small'), box('big')],
  [gems(10), coins(250)],
  [coins(250), pin('love')],
  [power(150), power(250)],
  [icon('dawn'), box('big')],
  [doubler, coins(250)],
  [gems(10), pin('frozen')],
  [box('mega'), [box('mega'), icon('megabox')]],
  [coins(250), coins(500)],
  [power(250), power(250)],
  [box('small'), box('big')],
  [gems(10), coins(500)],
  [coins(250), doubler],
  [power(250), power(250)],
  [pin('sleepy'), doubler],
  [doubler, coins(500)],
  [gems(10), power(250)],
  [box('mega'), box('mega')],
  [coins(500), coins(500)],
  [power(250), power(500)],
  [box('small'), box('big')],
  [coins(500), coins(500)],
  [power(250), pin('sunrise')],
  [power(250), power(500)],
  [pin('tongue'), box('big')],
  [box('small'), coins(500)],
  [coins(500), pin('crown')],
  [box('mega'), [box('mega'), icon('champion')]],
];

const cell = (x) => (Array.isArray(x) ? x : [x]);

/** Награды уровня `level` в ветке: 'free' или 'paid'. Всегда список, возможно пустой. */
export function passRewards(track, level) {
  const row = ROWS[level - 1];
  if (!row) return [];
  return cell(track === 'paid' ? row[1] : row[0]);
}

/** Бонусный ящик за каждые BONUS_XP после 50-го уровня: с пассом — большой. */
export const bonusBox = (premium) => box(premium ? 'big' : 'small');

/* ---- календарь ---- */

const DAY = 86400000;
export const SEASON_DAYS = 56;

/* Номер календарного дня по местному времени: сутки заданий кончаются
   в полночь у игрока, а не по Гринвичу посреди его вечера. */
export function dayNumber(ms) {
  const d = new Date(ms);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

/* Отсчёт сезонов идёт с 1 сентября 2026 года. */
const EPOCH = { y: 2026, m: 8, d: 1 };
const EPOCH_DAY = Math.floor(Date.UTC(EPOCH.y, EPOCH.m, EPOCH.d) / DAY);

/* Первый сезон стал бета-тестом — сезоном 00. Его награды и задания те же,
   что у обычного сезона, а срок — десять лет: пока игра в бете, прогресс
   пасса не должен сгорать по календарю, но и «бессрочным» он не объявлен,
   чтобы закрытие беты оставалось обычной сменой сезона, а не особым случаем. */
export const BETA_DAYS = 3650;
/* Номер дня (`dayNumber`), с которого идёт первый настоящий сезон. */
export const BETA_END_DAY = EPOCH_DAY + BETA_DAYS;

const SEASON_NAMES = ['ЛАЗУРНЫЙ РАССВЕТ', 'ГРОЗОВОЙ ПЕРЕВАЛ', 'ЗОЛОТАЯ ЛИХОРАДКА', 'ЛЕДЯНОЙ ПРИЛИВ'];

const dateAt = (days) => new Date(EPOCH.y, EPOCH.m, EPOCH.d + days).getTime();

/**
 * Сезон на момент `ms`: номер (0 — бета-тест, дальше с единицы), день внутри
 * сезона, его длина в днях и когда он кончится. Часы, выставленные раньше
 * начала беты, — это всё ещё бета.
 */
export function seasonAt(ms) {
  const since = Math.max(0, dayNumber(ms) - EPOCH_DAY);
  if (since < BETA_DAYS) {
    return { number: 0, day: since, length: BETA_DAYS, name: 'БЕТА-ТЕСТ', endsAt: dateAt(BETA_DAYS) };
  }
  const after = since - BETA_DAYS;
  const index = Math.floor(after / SEASON_DAYS);
  return {
    number: index + 1,
    day: after - index * SEASON_DAYS,
    length: SEASON_DAYS,
    name: SEASON_NAMES[index % SEASON_NAMES.length],
    endsAt: dateAt(BETA_DAYS + (index + 1) * SEASON_DAYS),
  };
}

/** Полночь следующего дня по местному времени — когда обновятся ежедневные задания. */
export function nextMidnight(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** «3д 4ч», «5ч 12м», «48м» — сколько осталось до `at`. */
export function timeLeft(at, now) {
  const min = Math.max(0, Math.ceil((at - now) / 60000));
  const days = Math.floor(min / 1440);
  const hours = Math.floor((min % 1440) / 60);
  if (days) return `${days}д ${hours}ч`;
  if (hours) return `${hours}ч ${min % 60}м`;
  return `${min}м`;
}
