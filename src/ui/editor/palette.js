import { T } from '@as/world/tilemap.js';
import { terrainOf } from '@as/render/terrain.js';
import { TIER } from '@as/ui/editor/tier.js';

/**
 * Кисти редактора — список, а не набор веток в коде.
 *
 * Новый тип блока стоит одной строки здесь: он сам появится в палитре, сам
 * получит горячую клавишу и сам будет рисоваться. Ровно поэтому кисть, которая
 * ставит пометку, и кисть, которая кладёт тайл, описаны одинаково: `tile` или
 * `mark`, а разбирается разница в одном месте — `applyBrush`.
 *
 * Блоки хранят не цвет, а его роль (`swatch`): выкрашены они темой карты,
 * и образец в палитре обязан показывать то, что ляжет на холст, а не вечную
 * зелень рощи. У пометок цвет свой — они часть разметки, а не ландшафта,
 * и в любой теме должны выглядеть одинаково.
 */
export const BRUSHES = [
  { id: 'floor', name: 'ПОЛ', key: '1', tile: T.FLOOR, swatch: 'groundA', tier: 'player',
    note: 'Ходят все, летит всё.' },
  { id: 'wall', name: 'СТЕНА', key: '2', tile: T.WALL, swatch: 'wallTop', tier: 'player',
    note: 'Не пройти и не простреливается.' },
  { id: 'crate', name: 'ЯЩИК', key: '3', tile: T.CRATE, swatch: 'crateTop', tier: 'player',
    note: 'Ломается, роняет куб силы.' },
  { id: 'bush', name: 'КУСТ', key: '4', tile: T.BUSH, swatch: 'bush', tier: 'player',
    note: 'Проходим и прячет того, кто внутри.' },
  { id: 'water', name: 'ВОДА', key: '5', tile: T.WATER, swatch: 'water', tier: 'player',
    note: 'Не пройти, но простреливается насквозь.' },
  { id: 'pit', name: 'ЯМА', key: '6', tile: T.PIT, swatch: 'pit', tier: 'player',
    note: 'То же, что вода, но выглядит провалом.' },
  /* Облики препятствий. По правилам это стена и вода, а чем они выглядят,
     решает тема: имя кисти тоже берётся у неё (см. brushName). */
  { id: 'post', name: 'ФИГУРА', key: '', tile: T.WALL, look: 'post', swatch: 'post', tier: 'player',
    note: 'Как стена. Кактус в пустыне, гриб в роще, кристалл в мерзлоте.' },
  { id: 'prop', name: 'ПРЕДМЕТ', key: '', tile: T.WALL, look: 'prop', swatch: 'prop', tier: 'player',
    note: 'Как стена. Кувшин в пустыне, бочка в роще, снеговик в мерзлоте.' },
  { id: 'fence', name: 'ЗАБОР', key: '', tile: T.WATER, look: 'fence', swatch: 'fence', tier: 'player',
    note: 'Как вода: не пройти, но простреливается. Соседние звенья смыкаются.' },
  { id: 'box', name: 'КОРОБКА', key: '', tile: T.WALL, look: 'box', swatch: 'box', tier: 'player',
    note: 'Как стена, но светлая и крупная. Не ломается пулей и ничего не роняет — это не ящик.' },
  { id: 'brittle', name: 'ХРУПКОЕ', key: '', tile: T.CRATE, look: 'brittle', swatch: 'brittle', tier: 'player',
    note: 'Как ящик, но ломается с одного удара и ничего не роняет. Тыква в роще, череп в пустыне и мерзлоте.' },
  { id: 'steel', name: 'СТАЛЬ', key: '', tile: T.WALL, look: 'steel', swatch: 'steel', tier: 'player',
    note: 'Стена, которую не проломит ни танк, ни взрыв. Во всех темах одинаковая.' },
  { id: 'spawn', name: 'СПАВН', key: '7', mark: 'spawn', color: '#ffd23f', tier: 'player',
    note: 'Где появляются бойцы. Под пометкой обычный пол.' },

  /* Дальше — про связь карты с правилами режима, а не про её форму. */
  { id: 'spawn1', name: 'СПАВН · СВОИ', key: '8', mark: 'spawn1', color: '#4ec3ff', tier: 'dev',
    note: 'Точки команды игрока. Без них стороны делятся по половинам поля.' },
  { id: 'spawn2', name: 'СПАВН · ЧУЖИЕ', key: '9', mark: 'spawn2', color: '#ff6a6a', tier: 'dev',
    note: 'Точки соперника.' },
  { id: 'mine', name: 'ШАХТА', key: '0', mark: 'mine', color: '#8be9ff', tier: 'dev',
    note: 'Откуда растут кристаллы. Не поставлена — считается центр карты.' },
  { id: 'goal1', name: 'ВОРОТА · СВОИ', key: '', mark: 'goal1', color: '#4ec3ff', tier: 'player',
    note: 'Центр ворот команды игрока и место её повторного появления.' },
  { id: 'goal2', name: 'ВОРОТА · ЧУЖИЕ', key: '', mark: 'goal2', color: '#ff6a6a', tier: 'player',
    note: 'Центр ворот команды соперника.' },
  { id: 'zone', name: 'ГОРЯЧАЯ ЗОНА', key: '', mark: 'zone', color: '#ee5a67', tier: 'player',
    note: 'Центр круга контроля. На карте может быть несколько зон.' },
  { id: 'safe1', name: 'СЕЙФ · СВОЙ', key: '', mark: 'safe1', color: '#4ec3ff', tier: 'player',
    note: 'Сейф команды игрока. Для Ограбления нужен ровно один.' },
  { id: 'safe2', name: 'СЕЙФ · ЧУЖОЙ', key: '', mark: 'safe2', color: '#ff6a6a', tier: 'player',
    note: 'Сейф команды соперника.' },
];

/** Каким цветом показать кисть на карте с этой темой. */
export function brushColor(brush, map) {
  return brush.color || terrainOf(map)[brush.swatch] || '#888888';
}

/** Имя кисти на карте с этой темой: «кактус», а не безликая «фигура». */
export function brushName(brush, map) {
  return (brush.look && terrainOf(map).looks?.[brush.look]) || brush.name;
}

/** Кисти, доступные на этом уровне. Игроку не показываем того, чего он не ждёт. */
export function brushes() {
  return BRUSHES.filter((b) => b.tier === 'player' || TIER === 'dev');
}

export const brushById = (id) => BRUSHES.find((b) => b.id === id) || BRUSHES[0];

/**
 * Кисть по карте. Тайл поверх пометки её снимает: под пометкой должен лежать
 * пол, и оставлять невидимый спавн внутри стены — верный способ потом полдня
 * искать, почему боец родился в камне.
 */
export function applyBrush(map, cx, cy, brush) {
  if (!map.inside(cx, cy)) return false;
  if (brush.mark) {
    if (map.markOf(cx, cy) === brush.mark) return false;
    map.setMark(cx, cy, brush.mark);
    return true;
  }
  const had = map.markOf(cx, cy);
  const same = map.get(cx, cy) === brush.tile && map.lookOf(cx, cy) === (brush.look || null);
  if (same && !had) return false;
  if (had) map.setMark(cx, cy, null);
  map.set(cx, cy, brush.tile);
  if (brush.look) map.setLook(cx, cy, brush.look);
  return true;
}
