import { createRng } from '@as/core/rng.js';

export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const dist2 = (ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  return dx * dx + dy * dy;
};

export function normalize(x, y) {
  const l = Math.hypot(x, y);
  return l ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

/** Кратчайшая разница между углами, всегда в диапазоне [-PI, PI]. */
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const angLerp = (a, b, t) => a + angDiff(a, b) * t;

/* Общих rnd/pick/chance на Math.random здесь больше нет — и это нарочно.
   Случайность матча берётся из его зерна (Game.rng, core/rng.js), и
   функция «под рукой», молча идущая мимо зерна, первой бы туда и вернулась.
   Меню и экранам, где повторяемость не нужна, хватает Math.random напрямую.

   ---------- косметическая случайность ----------

   Всё, что только для глаз и ушей — искры, дым, клочья волны, мерцание
   кристалла, пины ботов, — берёт случайность отсюда, а не из потоков матча.
   Иначе новая искра у ствола сдвигала бы поток боя, а с ним решение бота
   через десять секунд и пол-эталона. Свой поток развязывает их — эффекты
   можно добавлять и убирать, не трогая tools/golden.json, — и рендеру не
   нужен объект Game, чтобы бросить искру.

   Правило одно: если число может хоть как-то дойти до правил матча —
   урона, позиции, решения бота, — ему место в game.rng, а не здесь.
   Отсюда только в картинку и в звук. */

let fx = createRng(Date.now() ^ 0x5bd1e995);

/** Задать зерно косметики — тестам, чтобы и она повторялась от прогона к прогону. */
export function seedFx(seed) { fx = createRng(seed); }

export const fxRandom = () => fx.float();
export const fxRnd = (a = 1, b) => fx.rnd(a, b);
export const fxPick = (arr) => fx.pick(arr);
export const fxChance = (p) => fx.chance(p);
