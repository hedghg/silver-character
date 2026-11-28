import { terrainOf } from '@as/render/terrain.js';
import { frameDepth, inFrame, hasBackdrop } from '@as/render/backdrop.js';
import { T } from '@as/world/tilemap.js';

/**
 * Превью карты для карточки режима. В референсе на этом месте нарисованная
 * иллюстрация — у нас на её месте сама карта, выложенная тайлами.
 *
 * Так честнее и полезнее: по картинке видно настоящую форму арены — где узкие
 * проходы, где вода, сколько укрытий, — а не художественное впечатление о ней.
 * И обновляется она сама: правишь JSON карты — меняется превью, ничего
 * дорисовывать не надо.
 */
/* Превью красится темой карты, как и сама карта: по картинке в меню видно
   не только форму арены, но и то, куда ты попадёшь. */
const colorsOf = (th) => ({
  [T.WALL]: th.wallTop,
  [T.CRATE]: th.crateTop,
  [T.BUSH]: th.bush,
  [T.WATER]: th.water,
  [T.PIT]: th.pitDeep,
});

/** Рисует карту целиком, вписав её в w×h и оставив поля по краям. */
export function drawMapThumb(ctx, map, w, h, pad = 8) {
  ctx.clearRect(0, 0, w, h);
  const th = terrainOf(map);
  const COLOR = colorsOf(th);

  const cell = Math.min((w - pad * 2) / map.w, (h - pad * 2) / map.h);
  const ox = (w - cell * map.w) / 2;
  const oy = (h - cell * map.h) / 2;

  // трава в клетку — тем же чередованием, что и в бою
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      ctx.fillStyle = (cx + cy) % 2 ? th.groundB : th.groundA;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
    }
  }

  // рамка темы с фоном — её морем, газоном или бездной, а не стеной: по превью видно, куда попадёшь
  const frame = hasBackdrop(th) ? frameDepth(map) : 0;
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      // кактусы и заборы видны и на превью: по ним карту узнают в меню
      const look = map.lookOf(cx, cy);
      const c = frame && inFrame(map, frame, cx, cy) ? th.sea || th.lawn || th.void : (look && th[look]) || COLOR[map.get(cx, cy)];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
    }
  }

  // Объекты режима тоже входят в силуэт карты: без ворот и зоны два новых
  // поля на карточках выглядели бы как обычный набор стен.
  for (const z of map.marks('zone')) {
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#3aa7ff';
    ctx.beginPath();
    ctx.arc(ox + (z.cx + 0.5) * cell, oy + (z.cy + 0.5) * cell, cell * 3.33, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#8fd7ff';
    ctx.lineWidth = Math.max(2, cell * 0.35);
    ctx.stroke();
  }
  for (const [kind, color] of [['goal1', '#4ec3ff'], ['goal2', '#ff6a6a']]) {
    for (const g of map.marks(kind)) {
      // метка стоит в устье кармана, сам карман уходит от неё к краю карты
      const deep = g.cy < map.h / 2 ? -1 : 1;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = color;
      ctx.fillRect(ox + (g.cx - 3) * cell, oy + Math.min(g.cy, g.cy + deep * 2) * cell,
        cell * 7, Math.max(3, cell * 3));
    }
  }
  for (const [kind, color] of [['safe1', '#4ec3ff'], ['safe2', '#ff6a6a']]) {
    for (const safe of map.marks(kind)) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillRect(ox + (safe.cx - 0.65) * cell, oy + (safe.cy - 0.65) * cell, cell * 1.3, cell * 1.3);
      ctx.strokeStyle = '#26303b';
      ctx.lineWidth = Math.max(2, cell * 0.28);
      ctx.strokeRect(ox + (safe.cx - 0.65) * cell, oy + (safe.cy - 0.65) * cell, cell * 1.3, cell * 1.3);
    }
  }
  if (map.mode === 'ball') {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ox + map.w * cell / 2, oy + map.h * cell / 2, Math.max(2.5, cell * 0.55), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // тонкая рамка по границе поля, чтобы карта не сливалась с подложкой
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, cell * map.w, cell * map.h);
}

/** Размер карты словами — «48 × 48 тайлов». */
export const mapSize = (map) => map.w + ' × ' + map.h + ' тайлов';
