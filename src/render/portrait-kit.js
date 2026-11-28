import { shade } from '@as/render/theme.js';

/**
 * Кисти для портретов-сцен (portrait-cat.js, portrait-ampere.js). Те же
 * обводки и толщины, что у бюстов в portrait-art.js, чтобы сцена и бюст
 * стояли в сетке рядом и не выглядели нарисованными разными руками.
 * Как рисовать такие портреты и на чём мы уже спотыкались —
 * docs/portraits.md.
 */

export const TAU = Math.PI * 2;
export const O = '#142438';
export const SPARK = '#fff36b';

export function kit(ctx, col = '#ffffff') {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 3;
  const shape = (c, draw, stroke = true, lw = 3) => {
    ctx.beginPath(); draw();
    if (c) { ctx.fillStyle = c; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = O; ctx.lineWidth = lw; ctx.stroke(); ctx.lineWidth = 3; }
  };
  const poly = (c, pts, stroke = true, lw = 3) => shape(c, () => {
    ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.closePath();
  }, stroke, lw);
  const oval = (c, x, y, rx, ry, stroke = true, rot = 0) => shape(c, () => ctx.ellipse(x, y, rx, ry, rot, 0, TAU), stroke);
  const box = (c, x, y, w, h, r = 5, stroke = true) => shape(c, () => ctx.roundRect(x, y, w, h, r), stroke);
  const line = (c, pts, w = 3) => {
    ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p);
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); ctx.lineWidth = 3;
  };
  const save = (x, y, rot = 0, s = 1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); };
  const restore = () => ctx.restore();
  return { ctx, col, dark: shade(col, 0.48), light: shade(col, 1.25), shape, poly, oval, box, line, save, restore };
}

/** Четырёхлучевая искра без обводки. */
export function spark(k, x, y, r, c = SPARK) {
  const q = r * 0.28;
  k.poly(c, [[x, y - r], [x + q, y - q], [x + r, y], [x + q, y + q], [x, y + r], [x - q, y + q], [x - r, y], [x - q, y - q]], false);
}
