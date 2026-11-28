import { BUILTIN, mapMode } from '@as/world/builtin.js';

/**
 * Ротация карт: на какой встроенной карте играется режим прямо сейчас.
 *
 * Карта — функция одного лишь времени, без сервера и без хранилища. Поэтому
 * комната на сервере, одиночный бой с ботами и карточка в меню у каждого
 * игрока сходятся на одной карте сами, никому ничего не сообщая: достаточно
 * часов. Расхождение часов клиента с сервером сказывается только у самой
 * границы смены, и там решает сервер — клиент берёт карту из его `go`.
 *
 * Смена всех режимов разом, раз в PERIOD: одно время до смены на всё меню.
 *
 * Поверх часов — назначения админа (pins): «на этой смене у режима такая-то
 * карта». Назначение привязано к номеру смены, а не ко времени и не к флагу
 * «до отмены»: срочная смена сама кончается вместе со сменой, назначенная
 * следующей — сама начинается, и круг дальше идёт как шёл. Помнит их сервер
 * и раздаёт игре (server/accounts.js, `rotation` в ответах); без связи их
 * просто нет, и карта снова — функция одних часов.
 */

export const PERIOD = 2 * 60 * 60 * 1000;

/* Отсчёт от полуночи UTC: смены приходятся на чётные часы UTC, и у всех
   часовых поясов граница выпадает на ровный час. */
const EPOCH = Date.UTC(2026, 0, 1);

/* Карты новых тем — гавани, дворца и шахмат — показываем чуть чаще: вес 3 против 2,
   то есть в полтора раза чаще любой другой карты режима, но не подряд.
   Тема здесь — пометка `theme` в BUILTIN, а не файл карты: круг строится
   раньше, чем карты загружены. */
export const WEIGHT = { harbor: 3, court: 3, chess: 3 };
const BASE = 2;

/**
 * Порядок карт режима на один круг. Не случайный, а плавный взвешенный
 * круговой обход (как у балансировщиков nginx): каждая карта копит свой вес,
 * ходит та, у которой накопилось больше, и сходивший платит сумму весов.
 * Так тяжёлая карта выходит чаще, но её выходы разнесены по кругу, а не
 * сбиты в кучу. Ничья решается порядком BUILTIN — круг от этого один и тот
 * же везде.
 */
function buildOrder(mode) {
  const maps = BUILTIN.filter((b) => b.mode === mode);
  const weights = maps.map((b) => WEIGHT[b.theme] || BASE);
  const total = weights.reduce((a, b) => a + b, 0);
  const acc = maps.map(() => 0);
  const order = [];
  for (let n = 0; n < total; n++) {
    let best = 0;
    for (let i = 0; i < maps.length; i++) {
      acc[i] += weights[i];
      if (acc[i] > acc[best]) best = i;
    }
    acc[best] -= total;
    order.push(maps[best].id);
  }
  return maps.length > 1 ? spread(order) : order.slice(0, 1);
}

/* Круги идут друг за другом, и обход сажает тяжёлую карту и в начало круга,
   и в конец: на стыке она вышла бы дважды подряд, а это не смена. Такой
   повтор переносится туда, где до своих копий дальше всего. */
function spread(order) {
  const gap = (list, id) => {
    const at = list.flatMap((x, i) => (x === id ? [i] : []));
    return Math.min(...at.map((a, k) => (at[(k + 1) % at.length] - a + list.length) % list.length || list.length));
  };
  for (let i = 0; i < order.length; i++) {
    const j = (i + 1) % order.length;
    if (order[i] !== order[j]) continue;
    const [id] = order.splice(j, 1);
    let best = 0;
    let wide = -1;
    for (let p = 0; p <= order.length; p++) {
      const trial = [...order.slice(0, p), id, ...order.slice(p)];
      const g = gap(trial, id);
      if (g > wide) { wide = g; best = p; }
    }
    order.splice(best, 0, id);
  }
  return order;
}

const orders = new Map();

/** Круг карт режима — id встроенных по порядку выхода. */
export function rotationOrder(mode) {
  mode = mapMode(mode);
  if (!orders.has(mode)) orders.set(mode, buildOrder(mode));
  return orders.get(mode);
}

/** Номер смены, идущей в момент `now`. */
export const slotAt = (now) => Math.floor((now - EPOCH) / PERIOD);

/** Сколько миллисекунд до следующей смены карт. */
export const untilNext = (now) => (slotAt(now) + 1) * PERIOD + EPOCH - now;

/* Назначения: { режим: { номер смены: id карты } }. */
let pins = {};
let pinsKey = '{}';

/**
 * Назначения из чужих рук (с сервера, из файла) — только годные: режим
 * с кругом, карта из его круга, смена не прошла. Прошедшие выпадают здесь
 * же, так что список не копится.
 */
export function cleanPins(raw, now = Date.now()) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const cur = slotAt(now);
  for (const mode of Object.keys(raw)) {
    const order = rotationOrder(mode);
    const slots = raw[mode];
    if (!order.length || !slots || typeof slots !== 'object') continue;
    for (const k of Object.keys(slots)) {
      const slot = Number(k);
      if (!Number.isSafeInteger(slot) || slot < cur || slot > cur + 1) continue;
      if (!order.includes(slots[k])) continue;
      (out[mapMode(mode)] ||= {})[slot] = slots[k];
    }
  }
  return out;
}

/** Заменить назначения. Отвечает, поменялось ли что-то. */
export function setPins(raw, now = Date.now()) {
  const next = cleanPins(raw, now);
  const key = JSON.stringify(next);
  if (key === pinsKey) return false;
  pins = next;
  pinsKey = key;
  return true;
}

/** Назначения как есть — отдать игре или положить на диск. */
export const getPins = () => pins;

/** Слепок назначений: меню перестраивает карточки, когда он меняется. */
export const pinsStamp = () => pinsKey;

/** Назначенная админом карта режима на смене `slot`, или null. */
export const pinnedMap = (mode, slot) => pins[mapMode(mode)]?.[slot] || null;

/** Карта режима по одному кругу, без назначений. */
export function clockMap(mode, now = Date.now()) {
  const order = rotationOrder(mode);
  if (!order.length) return null;
  const i = ((slotAt(now) % order.length) + order.length) % order.length;
  return order[i];
}

/**
 * Id встроенной карты режима в момент `now`, или null — если у режима нет
 * встроенных карт. Режимы стоят в своих кругах на разных местах: круги
 * разной длины, и одна смена двигает все на шаг. Назначение админа на эту
 * смену важнее круга.
 */
export function rotationMap(mode, now = Date.now()) {
  return pinnedMap(mode, slotAt(now)) || clockMap(mode, now);
}
