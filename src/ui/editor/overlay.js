import { SIGHT_X, SIGHT_Y } from '@as/ai/perception.js';
import { regions } from '@as/ui/editor/validate.js';

/**
 * Разбор карты картинкой: то, что по самой карте не видно.
 *
 * Простреливаемость — главное из этого. Глядя на арену сверху, невозможно
 * сказать, где стоять смертельно: место посреди поля и место в проходе
 * выглядят одинаково зелёными, а играются противоположно. Поэтому для каждой
 * клетки считается, насколько далеко из неё видно, — и карта окрашивается
 * от укрытий к простреливаемым насквозь местам.
 *
 * Границы обзора берём те же, что у бойцов и ботов (`SIGHT_X`, `SIGHT_Y`):
 * мерить открытость по другой мерке — значит мерить не ту игру.
 */
export const OVERLAYS = [
  { id: 'none', name: 'НЕТ', note: 'Только карта.' },
  { id: 'sight', name: 'ПРОСТРЕЛ', note: 'Где далеко видно, а где укрытие. Красное — открытое поле.' },
  { id: 'reach', name: 'ЗАКУТКИ', note: 'Части карты, отрезанные от основной.' },
];

const RAYS = 24;          // направлений на клетку
const STEP = 24;          // полтайла: мельче — точнее, но считается заметно дольше

const cache = new WeakMap();

/**
 * Для каждой клетки — насколько далеко из неё видно, от 0 до 1. Считается
 * лучами, а не перебором пар клеток: пар слишком много, а лучи дают ту же
 * картину за десяток миллисекунд.
 */
export function sightField(map, allowStale = false) {
  const got = cache.get(map);
  if (got && got.version === map.version) return got.field;
  /* Пока рисуют, версия карты растёт на каждой клетке мазка, а полный пересчёт
     стоит около пятнадцати миллисекунд — это весь кадр. Поэтому во время
     движения кистью показываем прошлую картину и обновляем её на отпускании:
     подсказка отстаёт на мазок, зато рука не спотыкается. */
  if (got && allowStale) return got.field;

  const field = new Float32Array(map.w * map.h);
  const dirs = [];
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const cos = Math.cos(a), sin = Math.sin(a);
    // предел обзора — эллипс кадра, а не круг: по вертикали видно меньше
    const max = 1 / Math.hypot(cos / SIGHT_X, sin / SIGHT_Y);
    dirs.push({ cos, sin, max });
  }
  const maxSum = dirs.reduce((a, d) => a + d.max, 0);

  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      if (map.blocksBullet(cx, cy)) continue;      // из стены не смотрят
      const x0 = cx * map.ts + map.ts / 2, y0 = cy * map.ts + map.ts / 2;
      let sum = 0;
      for (const d of dirs) {
        let len = 0;
        while (len < d.max) {
          len = Math.min(len + STEP, d.max);
          const x = x0 + d.cos * len, y = y0 + d.sin * len;
          if (map.blocksBullet(Math.floor(x / map.ts), Math.floor(y / map.ts))) break;
        }
        sum += len;
      }
      field[map.idx(cx, cy)] = sum / maxSum;
    }
  }

  cache.set(map, { version: map.version, field });
  return field;
}

/** Цвет открытости: зелёное — есть куда спрятаться, красное — простреливается. */
function sightColor(k) {
  const hue = 120 * (1 - Math.min(1, k * 1.35));   // 120° зелёный → 0° красный
  return 'hsla(' + Math.round(hue) + ', 85%, 50%, .5)';
}

export function drawOverlay(ctx, map, kind, busy = false) {
  if (kind === 'sight') return drawSight(ctx, map, busy);
  if (kind === 'reach') return drawReach(ctx, map);
}

function drawSight(ctx, map, busy) {
  const field = sightField(map, busy);
  const ts = map.ts;
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      if (map.blocksBullet(cx, cy)) continue;
      ctx.fillStyle = sightColor(field[map.idx(cx, cy)]);
      ctx.fillRect(cx * ts, cy * ts, ts, ts);
    }
  }
}

/** Отрезанные куски карты: в них никто никогда не окажется. */
function drawReach(ctx, map) {
  const areas = regions(map);
  if (areas.sizes.length < 2) return;
  const main = areas.sizes.indexOf(Math.max(...areas.sizes));
  const ts = map.ts;
  ctx.fillStyle = 'rgba(255,70,70,.45)';
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const id = areas.of[map.idx(cx, cy)];
      if (id === -1 || id === main) continue;
      ctx.fillRect(cx * ts, cy * ts, ts, ts);
    }
  }
}
