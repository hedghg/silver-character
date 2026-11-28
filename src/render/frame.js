import { T } from '@as/world/tilemap.js';

/**
 * Геометрия рамки — общая для всех фонов арены (render/backdrop.js — гавань,
 * render/backdrop-court.js — дворец). Сколько колец стен у края, где проходит
 * парапет, как описана каждая сторона и постоянный для места разброс.
 *
 * Отдельным файлом, а не внутри backdrop.js: фон каждой темы живёт в своём
 * модуле, а геометрия у них обязана быть одна — пуля упирается в один и тот
 * же край, какой бы рисунок за ним ни лежал.
 */

/* Глубже четырёх колец рамок не бывает: дальше это уже планировка, а не край. */
const MAX_DEPTH = 4;

const depthCache = new WeakMap();   // map → { version, d }

const plainWall = (map, cx, cy) => map.get(cx, cy) === T.WALL && !map.lookOf(cx, cy);

/** Кольцо k (0 — самый край) целиком из обычных стен. */
function ringSolid(map, k) {
  const x0 = k, y0 = k, x1 = map.w - 1 - k, y1 = map.h - 1 - k;
  if (x1 - x0 < 3 || y1 - y0 < 3) return false;
  for (let cx = x0; cx <= x1; cx++) if (!plainWall(map, cx, y0) || !plainWall(map, cx, y1)) return false;
  for (let cy = y0; cy <= y1; cy++) if (!plainWall(map, x0, cy) || !plainWall(map, x1, cy)) return false;
  return true;
}

/** Сколько сплошных колец стен у края карты — толщина рамки в клетках. */
export function frameDepth(map) {
  const c = depthCache.get(map);
  if (c && c.version === map.version) return c.d;
  let d = 0;
  while (d < MAX_DEPTH && ringSolid(map, d)) d++;
  depthCache.set(map, { version: map.version, d });
  return d;
}

/** Лежит ли клетка в рамке толщиной d. */
export const inFrame = (map, d, cx, cy) =>
  cx < d || cy < d || cx >= map.w - d || cy >= map.h - d;

/** Перемешивание пары чисел: постоянный для места разброс, карта не мерцает. */
export function mix(a, b) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return h >>> 0;
}

export function strHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Геометрия рамки. Внутренний прямоугольник — поле боя; P — толщина парапета,
 * room — сколько моря остаётся за ним. Стороны описаны одинаково: вдоль чего
 * тянутся, где середина полосы моря и куда смотрит нормаль к причалу.
 */
export function frameOf(map, d) {
  const ts = map.ts, B = d * ts;
  const W = map.pxW, H = map.pxH;
  const P = ts * 0.42;
  const x0 = B, y0 = B, x1 = W - B, y1 = H - B;
  const room = B - P;
  const sides = [
    { id: 0, along: 'y', a0: y0, a1: y1, c: (x0 - P) / 2, n: [1, 0], face: x0 - P },
    { id: 1, along: 'y', a0: y0, a1: y1, c: x1 + P + (W - x1 - P) / 2, n: [-1, 0], face: x1 + P },
    { id: 2, along: 'x', a0: x0, a1: x1, c: (y0 - P) / 2, n: [0, 1], face: y0 - P },
    { id: 3, along: 'x', a0: x0, a1: x1, c: y1 + P + (H - y1 - P) / 2, n: [0, -1], face: y1 + P },
  ];
  return { ts, d, B, W, H, P, x0, y0, x1, y1, room, sides, seed: strHash(map.name || '') };
}

/** Точка на стороне: along — координата вдоль, across — смещение от середины полосы к причалу. */
export function at(side, along, across = 0) {
  return side.along === 'y'
    ? { x: side.c + side.n[0] * across, y: along }
    : { x: along, y: side.c + side.n[1] * across };
}

/** Точка на парапете напротив: k = 0 — наружная грань, 1 — внутренняя. */
export function onQuay(f, side, along, k) {
  const q = side.face + (side.n[0] || side.n[1]) * f.P * k;
  return side.along === 'y' ? { x: q, y: along } : { x: along, y: q };
}

/** Тот же сдвиг тени, что у стен: солнце на арене одно. */
export const SX = 0.08, SY = 0.13;

/** Кольцо рамки — вся карта без поля боя (для обрезки). */
export function frameRing(ctx, f) {
  ctx.beginPath();
  ctx.rect(0, 0, f.W, f.H);
  ctx.rect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
}

/** Прямоугольник поля, раздутый на e и скруглённый на e, — дописывается в текущий путь. */
export function grownPath(ctx, f, e) {
  const x = f.x0 - e, y = f.y0 - e, w = f.x1 - f.x0 + e * 2, h = f.y1 - f.y0 + e * 2;
  ctx.moveTo(x + e, y);
  ctx.arcTo(x + w, y, x + w, y + h, e);
  ctx.arcTo(x + w, y + h, x, y + h, e);
  ctx.arcTo(x, y + h, x, y, e);
  ctx.arcTo(x, y, x + w, y, e);
  ctx.closePath();
}

/** То же, новым путём. */
export function grown(ctx, f, e) {
  ctx.beginPath();
  grownPath(ctx, f, e);
}
