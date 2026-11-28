/**
 * Инструменты: чем именно кисть кладётся на карту.
 *
 * Каждый инструмент — это способ превратить пару клеток (откуда потянули и
 * куда отпустили) в список клеток. Дальше все они одинаковы: список уходит
 * в `applyBrush`, размноженный симметрией. Поэтому новый инструмент — это
 * новая ветка в `shapeCells` и строка здесь, а не ещё один обработчик мыши.
 *
 * Кисть тоже описана списком, хотя рисует по ходу движения: так у неё те же
 * подпись, клавиша и место в панели, что у остальных.
 */
export const TOOLS = [
  { id: 'brush', name: 'КИСТЬ', key: 'b', drag: false,
    note: 'Рисует по ходу движения.' },
  { id: 'line', name: 'ЛИНИЯ', key: 'l', drag: true,
    note: 'Прямая от нажатия до отпускания.' },
  { id: 'rect', name: 'РАМКА', key: 'r', drag: true,
    note: 'Контур прямоугольника — стены комнаты одним движением.' },
  { id: 'box', name: 'ПЛИТА', key: 'e', drag: true,
    note: 'Залитый прямоугольник — сплошной кусок стены или воды.' },
  { id: 'fill', name: 'ВЕДРО', key: 'g', drag: false,
    note: 'Заливает связную область одинаковых клеток.' },
  { id: 'pick', name: 'ПИПЕТКА', key: 'i', drag: false,
    note: 'Берёт кисть с карты. Работает и по Alt с любым инструментом.' },
];

/** Клетки фигуры. `from` и `to` — клетки, где нажали и где отпустили. */
export function shapeCells(kind, from, to) {
  if (kind === 'line') return lineCells(from, to);
  const x0 = Math.min(from.cx, to.cx), x1 = Math.max(from.cx, to.cx);
  const y0 = Math.min(from.cy, to.cy), y1 = Math.max(from.cy, to.cy);
  const out = [];
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const edge = cx === x0 || cx === x1 || cy === y0 || cy === y1;
      if (kind === 'box' || edge) out.push({ cx, cy });
    }
  }
  return out;
}

/** Брезенхем: линия без разрывов и без клеток «наискось через угол». */
function lineCells(from, to) {
  const out = [];
  let x = from.cx, y = from.cy;
  const dx = Math.abs(to.cx - x), dy = -Math.abs(to.cy - y);
  const sx = x < to.cx ? 1 : -1, sy = y < to.cy ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ cx: x, cy: y });
    if (x === to.cx && y === to.cy) break;
    const e2 = err * 2;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return out;
}

/**
 * Связная область одинаковых клеток от указанной. Одинаковых — значит и тайл
 * тот же, и пометка та же: залить пол вокруг точки появления, не тронув саму
 * точку, — обычное дело, а вот случайно стереть её заливкой обидно.
 */
export function floodCells(map, cx, cy) {
  if (!map.inside(cx, cy)) return [];
  // кактусы и стена — один тип тайла, но заливка ряда кактусов не должна утечь в стену
  const tile = map.get(cx, cy), mark = map.markOf(cx, cy), look = map.lookOf(cx, cy);
  const seen = new Uint8Array(map.w * map.h);
  const out = [];
  const stack = [[cx, cy]];
  seen[map.idx(cx, cy)] = 1;
  while (stack.length) {
    const [x, y] = stack.pop();
    out.push({ cx: x, cy: y });
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!map.inside(nx, ny)) continue;
      const i = map.idx(nx, ny);
      if (seen[i]) continue;
      if (map.tiles[i] !== tile || map.markOf(nx, ny) !== mark || map.lookOf(nx, ny) !== look) continue;
      seen[i] = 1;
      stack.push([nx, ny]);
    }
  }
  return out;
}
