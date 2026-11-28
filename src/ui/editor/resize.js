import { TileMap, MAX_SIDE } from '@as/world/tilemap.js';
import { VIEW_W, VIEW_H } from '@as/core/camera.js';

/**
 * Смена размера карты.
 *
 * Якорь говорит, где остаётся старое содержимое: тянем карту вправо — левый
 * край не должен уехать. Появившееся место заполняется полом, а не стеной:
 * дорисовать стену проще, чем выковыривать её из свежего куска.
 *
 * Нижний предел — кадр боя, 25×14 тайлов. Карта меньше кадра не сломается,
 * но камере в ней некуда двигаться, и половину экрана займут поля.
 */
export const MIN_W = Math.ceil(VIEW_W / 48);
export const MIN_H = Math.ceil(VIEW_H / 48);
/* Верхний предел — общий с разбором карты (world/tilemap.js): редактор не
   должен уметь нарисовать то, что потом не откроется. */
export { MAX_SIDE };

export const ANCHORS = [
  ['tl', 'tc', 'tr'],
  ['ml', 'mc', 'mr'],
  ['bl', 'bc', 'br'],
];

export function clampSize(w, h) {
  return {
    w: Math.max(MIN_W, Math.min(MAX_SIDE, Math.round(w) || MIN_W)),
    h: Math.max(MIN_H, Math.min(MAX_SIDE, Math.round(h) || MIN_H)),
  };
}

/** Смещение старого содержимого в новой карте по якорю. */
function offset(anchor, oldN, newN) {
  const side = anchor;
  if (side === 'l' || side === 't') return 0;
  if (side === 'r' || side === 'b') return newN - oldN;
  return Math.round((newN - oldN) / 2);
}

export function resizeMap(map, w, h, anchor = 'mc') {
  const size = clampSize(w, h);
  const ox = offset(anchor[1], map.w, size.w);
  const oy = offset(anchor[0], map.h, size.h);

  const next = new TileMap({
    name: map.name, tileSize: map.ts, w: size.w, h: size.h,
    rows: Array.from({ length: size.h }, () => '.'.repeat(size.w)),
    mode: map.mode || undefined,
  });

  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const nx = cx + ox, ny = cy + oy;
      if (!next.inside(nx, ny)) continue;               // обрезали — часть карты уходит
      next.tiles[next.idx(nx, ny)] = map.tiles[map.idx(cx, cy)];
      const mark = map.markOf(cx, cy);
      if (mark) next.markAt.set(next.idx(nx, ny), mark);
      const look = map.lookOf(cx, cy);
      if (look) next.lookAt.set(next.idx(nx, ny), look);
    }
  }
  next.resetCrates();
  next.author = map.author;
  return next;
}
