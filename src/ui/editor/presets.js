import { TileMap } from '@as/world/tilemap.js';

/**
 * Заготовки под режимы.
 *
 * Пустое поле — плохое начало: не видно ни масштаба, ни того, где вообще
 * появятся бойцы. Поэтому новая карта — это уже замкнутая рамка нужного
 * режиму размера с расставленными точками появления; дальше по ней рисуют.
 *
 * Размеры не выдуманы: они взяты со штатных арен, на которых режимы
 * настраивались. Меньше 25×14 карта быть не должна вовсе — столько видно
 * в кадре, и на карте впритык камере некуда двигаться.
 *
 * Отсюда же `edge` — толщина рамки. У командных арен она в два тайла, и это
 * не украшение: игровая зона у них 21×33, а полный размер обязан остаться
 * 25 тайлов в ширину, иначе кадр боя шире карты и по бокам видно пустоту за
 * краем мира. Лишний ряд стены и есть та разница.
 */
export const PRESETS = [
  { id: 'gems', mode: 'gems', name: 'Захват кристаллов', w: 25, h: 37, edge: 2,
    note: 'Как «Замшелый перекрёсток»: вытянута, шахта в середине, тройки сверху и снизу.' },
  { id: 'ball', mode: 'ball', name: 'AzureBall', w: 25, h: 37, edge: 2,
    note: 'Поле как у захвата: старт ближе к центру, ворота и респавн — по краям.' },
  { id: 'hotzone', mode: 'hotzone', name: 'Горячая зона', w: 25, h: 37, edge: 2,
    note: 'Вытянутая командная арена с кругом контроля в центре.' },
  { id: 'showdown', mode: 'showdown', name: 'Столкновение', w: 45, h: 45, edge: 1,
    note: 'Квадрат под сжимающееся кольцо, десять бойцов по краям.' },
  { id: 'training', mode: 'training', name: 'Полигон', w: 25, h: 20, edge: 1,
    note: 'Небольшая площадка на одного.' },
  { id: 'knockout', mode: 'knockout', name: 'Нокаут', w: 25, h: 37, edge: 2,
    note: 'Две тройки, укрытия и свободный центр для последней схватки.' },
  { id: 'heist', mode: 'heist', name: 'Ограбление', w: 25, h: 37, edge: 2,
    note: 'Две базы с сейфами, по три точки появления и пути для атаки.' },
  { id: 'promotion', mode: 'promotion', name: 'Превращение', w: 25, h: 37, edge: 2,
    note: 'Две базы с метками пешек, по три точки появления и путь через поле.' },
  { id: 'free', mode: null, name: 'Свободная', w: 33, h: 25, edge: 1,
    note: 'Ничего не предполагает: рамка, пол и одна точка.' },
];

export const presetFor = (mode) => PRESETS.find((p) => p.mode === mode) || PRESETS[3];

/** Пустая арена по заготовке: рамка стен, пол внутри, точки появления. */
export function blankMap(preset, name) {
  const { w, h } = preset;
  const edge = preset.edge || 1;
  const lo = edge, hiX = w - 1 - edge, hiY = h - 1 - edge;   // границы игровой зоны
  const rows = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) row += (x < lo || y < lo || x > hiX || y > hiY) ? '#' : '.';
    rows.push(row);
  }

  const put = (cx, cy, ch) => {
    if (cx < lo || cy < lo || cx > hiX || cy > hiY) return;
    rows[cy] = rows[cy].slice(0, cx) + ch + rows[cy].slice(cx + 1);
  };

  if (preset.mode === 'gems') {
    // по три точки на команду, симметрично: тройка бежит к шахте одинаково
    for (const cx of [lo + 1, (w >> 1), hiX - 1]) { put(cx, lo, 'S'); put(cx, hiY, 'S'); }
  } else if (preset.mode === 'ball') {
    /* Ворота этого режима — карман в стене, а не полоска у края. Заготовка
       обязана давать ту же постройку: иначе своя карта играется не по правилам
       режима. Метки стоят у центра — это стартовая линия; в ворота режим
       возвращает убитых сам, меток для этого не нужно. */
    const mid = w >> 1, deep = 3, half = 3;
    for (let d = lo; d < lo + deep; d++) {
      for (let cx = lo; cx <= hiX; cx++) {
        const mouth = Math.abs(cx - mid) <= half;
        put(cx, d, mouth ? '.' : '#');
        put(cx, h - 1 - d, mouth ? '.' : '#');
      }
    }
    put(mid, lo + deep - 1, 'E'); put(mid, h - lo - deep, 'G');
    /* Стартовая линия — за штрафной, но заметно ближе к центру, чем ворота.
       На штатных полях её точный ряд подогнан под укрытия перед воротами,
       поэтому на пустой заготовке это только отправная точка. */
    for (const cx of [mid - 4, mid, mid + 4]) { put(cx, lo + 12, '2'); put(cx, hiY - 12, '1'); }
  } else if (preset.mode === 'hotzone' || preset.mode === 'knockout' || preset.mode === 'heist' || preset.mode === 'promotion') {
    for (const cx of [lo + 5, (w >> 1), hiX - 5]) { put(cx, lo, '2'); put(cx, hiY, '1'); }
    if (preset.mode === 'hotzone') put(w >> 1, h >> 1, 'Z');
    if (preset.mode === 'heist' || preset.mode === 'promotion') { put(w >> 1, lo + 3, 'D'); put(w >> 1, hiY - 3, 'A'); }
  } else if (preset.mode === 'showdown') {
    /* Двенадцать точек по кольцу — на две больше, чем бойцов: режим тасует
       их и разбирает, и запас не даёт старту стать предсказуемым. */
    const inset = 3;
    for (const k of [0.25, 0.5, 0.75]) {
      const fx = inset + Math.round(k * (w - 1 - inset * 2));
      const fy = inset + Math.round(k * (h - 1 - inset * 2));
      put(fx, inset, 'S'); put(fx, h - 1 - inset, 'S');
      put(inset, fy, 'S'); put(w - 1 - inset, fy, 'S');
    }
  } else {
    put(w >> 1, hiY - 1, 'S');
  }

  return new TileMap({ name: name || preset.name, tileSize: 48, w, h, rows, mode: preset.mode });
}
