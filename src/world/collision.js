import { clamp } from '@as/core/math.js';
import { T } from '@as/world/tilemap.js';

/**
 * Пересекается ли круг с каким-нибудь непроходимым тайлом.
 * passCrates — пропускать ящики: так сквозь них проходят рывки.
 */
export function circleBlocked(map, x, y, r, passCrates = false) {
  const ts = map.ts;
  const c0 = Math.floor((x - r) / ts), c1 = Math.floor((x + r) / ts);
  const r0 = Math.floor((y - r) / ts), r1 = Math.floor((y + r) / ts);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (!map.solid(cx, cy)) continue;
      if (passCrates && map.get(cx, cy) === T.CRATE) continue;
      const bx = cx * ts, by = cy * ts;
      const nx = clamp(x, bx, bx + ts), ny = clamp(y, by, by + ts);
      const dx = x - nx, dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

/** На столько боец сам подвинется вдоль стены, чтобы попасть в проём. */
const CORNER = 14;

/**
 * Сдвиг круга с раздельным разрешением по осям — получается скольжение вдоль стен.
 * Меняет e.x / e.y на месте.
 */
export function moveCircle(map, e, dx, dy, passCrates = false) {
  const x0 = e.x, y0 = e.y;
  if (dx) e.x = slide(map, e.x, e.y, e.r, dx, true, passCrates);
  if (dy) e.y = slide(map, e.x, e.y, e.r, dy, false, passCrates);

  // встали намертво — возможно, рядом есть проём, в который надо просто попасть
  const want = Math.hypot(dx, dy);
  if (want > 0.01 && Math.hypot(e.x - x0, e.y - y0) < want * 0.25) {
    cornerAssist(map, e, dx, dy, passCrates);
  }
}

/**
 * Помощь на углах. Проём в один тайл — это 48 px на корпус в 40, то есть
 * четыре пикселя запаса с каждой стороны; попасть в него, ведя бойца
 * клавишами, было бы почти невозможно. Поэтому упёршийся боец сам
 * подсматривает, не открывается ли ход в паре пикселей вбок, и подвигается
 * туда — не прыжком, а тем же шагом, каким шёл.
 *
 * Срабатывает только когда ход заблокирован целиком: вдоль сплошной стены
 * никакой сдвиг не помогает, и функция сразу выходит ни с чем.
 */
function cornerAssist(map, e, dx, dy, passCrates) {
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const d = horizontal ? dx : dy;
  if (!d) return;
  const step = Math.min(CORNER, Math.max(1.2, Math.abs(d)));

  for (let off = 2; off <= CORNER; off += 2) {
    for (const s of [1, -1]) {
      const tx = horizontal ? e.x + d : e.x + off * s;
      const ty = horizontal ? e.y + off * s : e.y + d;
      if (circleBlocked(map, tx, ty, e.r, passCrates)) continue;
      const nx = horizontal ? e.x : e.x + step * s;
      const ny = horizontal ? e.y + step * s : e.y;
      if (!circleBlocked(map, nx, ny, e.r, passCrates)) { e.x = nx; e.y = ny; }
      return;
    }
  }
}

function slide(map, x, y, r, d, horizontal, passCrates) {
  const tryX = horizontal ? x + d : x;
  const tryY = horizontal ? y : y + d;
  if (!circleBlocked(map, tryX, tryY, r, passCrates)) return horizontal ? tryX : tryY;

  // упёрлись: подползаем к стене по одному пикселю
  const step = Math.sign(d);
  let moved = 0;
  const total = Math.abs(d);
  for (let i = 1; i <= total; i++) {
    const nx = horizontal ? x + step * i : x;
    const ny = horizontal ? y : y + step * i;
    if (circleBlocked(map, nx, ny, r, passCrates)) break;
    moved = step * i;
  }
  return (horizontal ? x : y) + moved;
}

/**
 * Обход всех тайлов, которые пересекает отрезок, — и вопрос `blocked` про
 * каждый из них. Тайлы, в которых стоят сами концы отрезка, не в счёт:
 * важно то, что между ними.
 *
 * Раньше здесь была выборка точек через каждые 10–14 px. При тайле в 48 px
 * она честно ловила стену в лоб, но проходила мимо угла: отрезок мог задеть
 * тайл на пять пикселей и не получить внутри себя ни одной точки. Выглядело
 * это как выстрел, прошедший сквозь угол стены, — редко, но необъяснимо.
 * Шаг мельче лечил бы симптом ценой скорости: точный обход и точнее, и
 * дешевле, потому что тайлов на пути всегда меньше, чем точек выборки.
 */
function traverse(map, x0, y0, x1, y1, blocked) {
  const ts = map.ts;
  let cx = Math.floor(x0 / ts), cy = Math.floor(y0 / ts);
  const ex = Math.floor(x1 / ts), ey = Math.floor(y1 / ts);
  if (cx === ex && cy === ey) return false;

  const dx = x1 - x0, dy = y1 - y0;
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;

  /* Параметр t идёт от 0 в начале отрезка до 1 в конце. tMax — где отрезок
     пересечёт ближайшую границу тайла по этой оси, tDelta — сколько t между
     соседними границами. Идём каждый раз через ту границу, что ближе. */
  const tDeltaX = dx !== 0 ? Math.abs(ts / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(ts / dy) : Infinity;
  let tMaxX = dx !== 0 ? (dx > 0 ? (cx + 1) * ts - x0 : x0 - cx * ts) / Math.abs(dx) : Infinity;
  let tMaxY = dy !== 0 ? (dy > 0 ? (cy + 1) * ts - y0 : y0 - cy * ts) / Math.abs(dy) : Infinity;

  // предохранитель: отрезок длиной во всю карту пересекает w + h тайлов
  for (let guard = map.w + map.h + 2; guard > 0; guard--) {
    if (Math.min(tMaxX, tMaxY) > 1) return false;   // отрезок кончился раньше
    if (tMaxX < tMaxY) { cx += stepX; tMaxX += tDeltaX; }
    else { cy += stepY; tMaxY += tDeltaY; }
    if (cx === ex && cy === ey) return false;       // дошли до тайла с целью
    if (blocked(cx, cy)) return true;
  }
  return false;
}

/**
 * Можно ли дойти по прямой: в счёт всё непроходимое, включая воду и ямы.
 * По этому боты решают, нужен ли им обход, — стрелять сквозь воду можно,
 * а ходить нет, и `lineOfSight` тут ответил бы не на тот вопрос.
 */
export function walkClear(map, x0, y0, x1, y1) {
  return !traverse(map, x0, y0, x1, y1, (cx, cy) => map.solid(cx, cy));
}

/**
 * То же, но коридором в ширину корпуса: по центру и по обеим его кромкам.
 *
 * Одной линии тут мало ровно так же, как в `shotClear`, и цена ошибки выше.
 * Боец не точка: луч между ним и целью проходит мимо угла, а плечо в этот
 * угол упирается. Бот на такой прямой решал, что обход ему не нужен, шёл
 * напролом и тёрся о стену, пока цель не менялась, — а обойти угол он умеет.
 */
export function bodyClear(map, r, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d * r, ny = dx / d * r;
  return walkClear(map, x0, y0, x1, y1) &&
    walkClear(map, x0 + nx, y0 + ny, x1 + nx, y1 + ny) &&
    walkClear(map, x0 - nx, y0 - ny, x1 - nx, y1 - ny);
}

/** Есть ли прямая видимость между двумя точками (стены и ящики перекрывают). */
export function lineOfSight(map, x0, y0, x1, y1) {
  return !traverse(map, x0, y0, x1, y1, (cx, cy) => map.blocksBullet(cx, cy));
}

/** То же, но ящики не в счёт: сквозь них проходят волна «Мороза» и святой луч. */
export function wallClear(map, x0, y0, x1, y1) {
  return !traverse(map, x0, y0, x1, y1, (cx, cy) => map.get(cx, cy) === T.WALL);
}
