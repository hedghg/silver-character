import { drawGround, drawWalls, drawBushes } from '@as/render/tiles.js';
import { VIEW_W, VIEW_H } from '@as/core/camera.js';
import { brushById, brushColor } from '@as/ui/editor/palette.js';
import { axesOf, mirrorsOf } from '@as/ui/editor/mirror.js';
import { drawOverlay } from '@as/ui/editor/overlay.js';

/**
 * Карта в редакторе рисуется теми же функциями, что и в бою. Это не экономия
 * кода, а единственный способ увидеть то, во что будут играть: отдельная
 * «схематичная» отрисовка врёт ровно там, где важнее всего, — в том, насколько
 * куст закрывает обзор и как читается стена.
 *
 * Сверху ложится только то, чего в бою нет: сетка, пометки, рамка кадра
 * и клетка под курсором.
 */
const MARK_LETTER = {
  spawn: 'S', spawn1: '1', spawn2: '2', mine: 'M',
  goal1: 'G', goal2: 'E', zone: 'Z', safe1: 'A', safe2: 'D',
};
const MARK_BRUSH = {
  spawn: 'spawn', spawn1: 'spawn1', spawn2: 'spawn2', mine: 'mine',
  goal1: 'goal1', goal2: 'goal2', zone: 'zone', safe1: 'safe1', safe2: 'safe2',
};

export function drawEditor(ctx, doc, view, w, h, t, ui = {}) {
  const map = doc.map;

  ctx.fillStyle = '#0b1a26';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  view.apply(ctx, w, h);
  const rect = view.rect(w, h);

  // тень под картой — чтобы её край читался как край, а не как конец экрана
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(-6, -6, map.pxW + 12, map.pxH + 12);

  drawGround(ctx, map, rect, t);
  drawWalls(ctx, map, rect);
  drawBushes(ctx, map, rect);

  /* Разбор ложится поверх тайлов, но под пометками и курсором: он объясняет
     карту, а не заменяет её. */
  if (ui.overlay && ui.overlay !== 'none') drawOverlay(ctx, map, ui.overlay, ui.busy);
  if (ui.grid !== false) drawGrid(ctx, map, rect, view.zoom);
  drawMarks(ctx, map, view.zoom);
  if (ui.mirror && ui.mirror !== 'off') drawAxes(ctx, map, ui.mirror);
  // курсор ушёл с холста — рамку кадра показываем там, куда смотрят
  if (ui.frame) drawViewFrame(ctx, map, ui.hover || centerCell(map, view));
  if (ui.preview) drawPreview(ctx, map, ui);
  else if (ui.hover) drawCursor(ctx, map, ui);

  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 3 / view.zoom;
  ctx.strokeRect(0, 0, map.pxW, map.pxH);
  ctx.restore();
}

/** Сетка нужна для счёта клеток, поэтому каждая пятая — заметнее прочих. */
function drawGrid(ctx, map, rect, zoom) {
  if (zoom < 0.3) return;
  const ts = map.ts;
  const c0 = Math.max(0, Math.floor(rect.x0 / ts)), c1 = Math.min(map.w, Math.ceil(rect.x1 / ts));
  const r0 = Math.max(0, Math.floor(rect.y0 / ts)), r1 = Math.min(map.h, Math.ceil(rect.y1 / ts));

  ctx.lineWidth = 1 / zoom;
  for (let cx = c0; cx <= c1; cx++) {
    ctx.strokeStyle = cx % 5 ? 'rgba(0,0,0,.16)' : 'rgba(0,0,0,.4)';
    ctx.beginPath();
    ctx.moveTo(cx * ts, Math.max(0, r0 * ts));
    ctx.lineTo(cx * ts, Math.min(map.pxH, r1 * ts));
    ctx.stroke();
  }
  for (let cy = r0; cy <= r1; cy++) {
    ctx.strokeStyle = cy % 5 ? 'rgba(0,0,0,.16)' : 'rgba(0,0,0,.4)';
    ctx.beginPath();
    ctx.moveTo(Math.max(0, c0 * ts), cy * ts);
    ctx.lineTo(Math.min(map.pxW, c1 * ts), cy * ts);
    ctx.stroke();
  }
}

/** Пометки: кружок цветом своей кисти и буква, как в файле карты. */
function drawMarks(ctx, map, zoom) {
  const ts = map.ts;
  for (const [i, kind] of map.markAt) {
    const cx = i % map.w, cy = (i - cx) / map.w;
    const x = cx * ts + ts / 2, y = cy * ts + ts / 2;
    ctx.beginPath();
    ctx.arc(x, y, ts * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = brushById(MARK_BRUSH[kind]).color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b1a26';
    ctx.stroke();
    if (zoom < 0.4) continue;
    ctx.fillStyle = '#0b1a26';
    ctx.font = 'bold ' + Math.round(ts * 0.42) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(MARK_LETTER[kind], x, y + 1);
  }
}

/**
 * Рамка кадра боя вокруг курсора. Обзор в игре фиксирован — 1200×675, — и
 * это главное, чего не видно, пока смотришь на карту целиком: коридор,
 * который на схеме выглядит коротким, в бою не помещается в экран.
 */
const centerCell = (map, view) => ({
  cx: Math.floor(view.x / map.ts), cy: Math.floor(view.y / map.ts),
});

function drawViewFrame(ctx, map, at) {
  const x = at.cx * map.ts + map.ts / 2, y = at.cy * map.ts + map.ts / 2;
  const x0 = Math.max(0, Math.min(map.pxW - VIEW_W, x - VIEW_W / 2));
  const y0 = Math.max(0, Math.min(map.pxH - VIEW_H, y - VIEW_H / 2));
  ctx.strokeStyle = 'rgba(255,210,63,.75)';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 4;
  ctx.strokeRect(x0, y0, VIEW_W, VIEW_H);
  ctx.setLineDash([]);
}

/** Оси симметрии: по ним видно, где карта складывается пополам. */
function drawAxes(ctx, map, mode) {
  ctx.strokeStyle = 'rgba(140,220,255,.5)';
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 3;
  for (const a of axesOf(map, mode)) {
    ctx.beginPath();
    if (a.vertical) { ctx.moveTo(a.at, 0); ctx.lineTo(a.at, map.pxH); }
    else { ctx.moveTo(0, a.at); ctx.lineTo(map.pxW, a.at); }
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/**
 * Предпросмотр фигуры. Показываем её ровно тем цветом, которым она ляжет:
 * пока фигуру тянут, важно понять не «где рамка», а «что получится».
 */
function drawPreview(ctx, map, ui) {
  const ts = map.ts;
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = ui.brush ? brushColor(ui.brush, map) : '#fff';
  for (const c of ui.preview) {
    // отражения показываем сразу: половина смысла симметрии — видеть вторую половину
    for (const p of mirrorsOf(map, c.cx, c.cy, ui.mirror || 'off')) {
      if (!map.inside(p.cx, p.cy)) continue;
      ctx.fillRect(p.cx * ts, p.cy * ts, ts, ts);
    }
  }
  ctx.globalAlpha = 1;
}

function drawCursor(ctx, map, ui) {
  if (!map.inside(ui.hover.cx, ui.hover.cy)) return;
  const ts = map.ts;
  const size = ui.size || 1;
  const half = (size - 1) / 2;
  ctx.fillStyle = (ui.brush ? brushColor(ui.brush, map) : '#fff') + '55';
  ctx.lineWidth = 2;
  for (const p of mirrorsOf(map, ui.hover.cx, ui.hover.cy, ui.mirror || 'off')) {
    const x = (p.cx - half) * ts, y = (p.cy - half) * ts;
    ctx.fillRect(x, y, ts * size, ts * size);
    ctx.strokeStyle = p.cx === ui.hover.cx && p.cy === ui.hover.cy ? '#fff' : 'rgba(255,255,255,.5)';
    ctx.strokeRect(x, y, ts * size, ts * size);
  }
}
