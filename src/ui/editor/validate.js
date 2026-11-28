import { T } from '@as/world/tilemap.js';
import { MIN_W, MIN_H } from '@as/ui/editor/resize.js';

/**
 * Проверка карты: что в ней сломано, что подозрительно и что про неё известно.
 *
 * Проверяется не красота, а работоспособность. Карта, где точка появления
 * заперта в кармане, выглядит нормально ровно до первого матча — а в матче
 * боец рождается там и стоит до конца. Такие вещи должен ловить редактор,
 * а не игрок.
 *
 * Деление на ошибки и предупреждения простое: ошибка означает, что матч
 * сломается или станет нечестным, предупреждение — что так обычно не делают,
 * но автор мог хотеть именно этого. Запрещать второе редактор не должен.
 *
 * Модуль не знает про DOM нарочно: то же самое считает и headless.
 */

/** Чего режим ждёт от карты. Новый режим — строка здесь, а не ветка в коде. */
export const NEEDS = {
  /* Кристаллам и футбольному полю годятся оба вида симметрии. Отражение
     сверху вниз оставляет левый фланг левым, поворот на 180° меняет фланги
     местами, и оба одинаково честны: каждая тройка бежит к шахте или к мячу
     по той же дороге, что и соперник. Кристаллы из шахты падают то влево,
     то вправо — при повороте это те же чередующиеся «свой фланг — чужой». */
  gems: { perSide: 3, mine: true, mirror: ['y', 'rot'],
    what: 'две тройки друг напротив друга и шахта посередине' },
  ball: { perSide: 3, goals: true, mirror: ['y', 'rot'],
    what: 'две стартовые тройки и по одним воротам на противоположных краях' },
  hotzone: { perSide: 3, zones: 1, mirror: 'rot',
    what: 'две тройки и хотя бы одна доступная зона контроля' },
  knockout: { perSide: 3, mirror: 'rot', what: 'две тройки на противоположных сторонах' },
  heist: { perSide: 3, safes: true, mirror: 'rot',
    what: 'две тройки и по одному сейфу на противоположных сторонах' },
  promotion: { perSide: 3, safes: true, mirror: 'rot',
    what: 'две тройки и по одной метке базы (A и D): оттуда пешка стартует, а к чужой идёт' },
  showdown: { spawns: 10,
    what: 'десять точек появления, разнесённых по краям' },
  training: { spawns: 1, what: 'одна точка появления' },
  tutorial: { spawns: 1, what: 'одна точка появления' },
};

export function validateMap(map, mode = null) {
  const errors = [], warns = [];
  const need = NEEDS[mode] || null;

  /* ---------- форма ---------- */

  if (map.w < MIN_W || map.h < MIN_H) {
    errors.push('Карта меньше кадра боя: ' + map.w + '×' + map.h +
      ', нужно хотя бы ' + MIN_W + '×' + MIN_H + '.');
  }

  const open = openEdges(map);
  if (open.length) {
    errors.push('Край карты открыт в ' + open.length + ' клетках: арена должна быть замкнута.');
  }

  /* ---------- связность ---------- */

  const areas = regions(map);
  const main = areas.sizes.indexOf(Math.max(...areas.sizes));
  const spawns = map.spawns;

  if (!spawns.length) {
    errors.push('На карте нет ни одной точки появления.');
  } else {
    const lost = spawns.filter((p) => areas.of[map.idx(p.cx, p.cy)] !== main);
    if (lost.length) {
      errors.push(lost.length + ' точек появления отрезаны от основной части карты.');
    }
  }

  if (areas.sizes.length > 1) {
    const stray = areas.sizes.length - 1;
    warns.push('Карта распадается на ' + areas.sizes.length + ' части; ' +
      stray + ' из них никак не связаны с остальным полем.');
  }

  /* ---------- требования режима ---------- */

  if (need && need.spawns && spawns.length < need.spawns) {
    errors.push('Режиму нужно ' + need.spawns + ' точек появления, а их ' + spawns.length + '.');
  }

  if (need && need.perSide) {
    const sides = sideCounts(map);
    if (Math.min(sides[0], sides[1]) < need.perSide) {
      errors.push('Командам нужно по ' + need.perSide + ' точки, а их ' +
        sides[0] + ' и ' + sides[1] + '.');
    }
  }

  if (need && need.mine) {
    const marked = map.marks('mine')[0];
    const cx = marked ? marked.cx : Math.floor(map.w / 2);
    const cy = marked ? marked.cy : Math.floor(map.h / 2);
    if (map.solid(cx, cy)) {
      errors.push('Шахта стоит в непроходимой клетке — к кристаллам не подойти.');
    } else if (areas.of[map.idx(cx, cy)] !== main) {
      errors.push('Шахта отрезана от основной части карты.');
    }
  }

  if (need && need.goals) {
    const goals = [map.marks('goal1'), map.marks('goal2')];
    if (goals.some((list) => list.length !== 1)) {
      errors.push('AzureBall нужны ровно одни свои и одни чужие ворота.');
    }
    const lost = goals.flat().filter((p) => areas.of[map.idx(p.cx, p.cy)] !== main);
    if (lost.length) errors.push(lost.length + ' ворот отрезаны от основной части карты.');
  }

  if (need && need.zones) {
    const zones = map.marks('zone');
    if (zones.length < need.zones) errors.push('На карте нет горячей зоны.');
    const lost = zones.filter((p) => areas.of[map.idx(p.cx, p.cy)] !== main);
    if (lost.length) errors.push(lost.length + ' зон отрезаны от основной части карты.');
  }

  if (need && need.safes) {
    const safes = [map.marks('safe1'), map.marks('safe2')];
    if (safes.some((list) => list.length !== 1)) {
      errors.push(mode === 'promotion'
        ? 'Превращению нужны ровно одна своя и одна чужая метка базы.'
        : 'Ограблению нужны ровно один свой и один чужой сейф.');
    }
    const lost = safes.flat().filter((p) => areas.of[map.idx(p.cx, p.cy)] !== main);
    if (lost.length) errors.push(lost.length + (mode === 'promotion' ? ' баз' : ' сейфов') + ' отрезаны от основной части карты.');
  }

  if (need && need.mirror) {
    const off = Math.min(...[need.mirror].flat().map((axis) => asymmetry(map, axis)));
    if (off > 0.02) {
      warns.push('Половины карты расходятся на ' + Math.round(off * 100) +
        '% клеток: командный режим на несимметричной арене нечестен.');
    }
  }

  /* Пометки чужого режима не ломают ничего — режим их просто не спросит, —
     но обычно это след того, что карту начали делать для другого. */
  if (mode && mode !== 'gems' && map.marks('mine').length) {
    warns.push('На карте есть шахта, а режим её не использует.');
  }

  /* Отдельно от ошибок — можно ли вообще запустить матч. Кривая карта
     запускается и играется криво, а карта без точек появления не запускается:
     режиму некуда ставить бойцов. Такую тест-прогон должен отклонить. */
  const sides = need && need.perSide ? sideCounts(map) : null;
  const goalMarks = [map.marks('goal1'), map.marks('goal2')];
  const goalsOk = !need?.goals || (goalMarks.every((list) => list.length === 1) &&
    goalMarks.flat().every((p) => areas.of[map.idx(p.cx, p.cy)] === main));
  const zoneMarks = map.marks('zone');
  const zonesOk = !need?.zones || (zoneMarks.length >= need.zones &&
    zoneMarks.every((p) => areas.of[map.idx(p.cx, p.cy)] === main));
  const safeMarks = [map.marks('safe1'), map.marks('safe2')];
  const safesOk = !need?.safes || (safeMarks.every((list) => list.length === 1) &&
    safeMarks.flat().every((p) => areas.of[map.idx(p.cx, p.cy)] === main));
  const playable = spawns.length >= (need && need.spawns ? need.spawns : 1) &&
    (!sides || Math.min(sides[0], sides[1]) >= need.perSide) && goalsOk && zonesOk && safesOk;

  return { errors, warns, playable, stats: statsOf(map, areas), areas };
}

/* ---------- разбор карты ---------- */

/** Проходимые клетки по краю: через них боец упрётся в невидимую стену. */
function openEdges(map) {
  const out = [];
  for (let cx = 0; cx < map.w; cx++) {
    for (const cy of [0, map.h - 1]) if (!map.solid(cx, cy)) out.push({ cx, cy });
  }
  for (let cy = 1; cy < map.h - 1; cy++) {
    for (const cx of [0, map.w - 1]) if (!map.solid(cx, cy)) out.push({ cx, cy });
  }
  return out;
}

/**
 * Связные области проходимых клеток. Ящики считаем проходимыми: их ломают,
 * и запертым за ящиком спавн не назовёшь — а вот за стеной назовёшь.
 */
export function regions(map) {
  const of = new Int16Array(map.w * map.h).fill(-1);
  const sizes = [];
  const walkable = (cx, cy) => !map.solid(cx, cy) || map.get(cx, cy) === T.CRATE;

  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const start = map.idx(cx, cy);
      if (of[start] !== -1 || !walkable(cx, cy)) continue;
      const id = sizes.length;
      let n = 0;
      const stack = [[cx, cy]];
      of[start] = id;
      while (stack.length) {
        const [x, y] = stack.pop();
        n++;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (!map.inside(nx, ny) || !walkable(nx, ny)) continue;
          const i = map.idx(nx, ny);
          if (of[i] !== -1) continue;
          of[i] = id;
          stack.push([nx, ny]);
        }
      }
      sizes.push(n);
    }
  }
  return { of, sizes };
}

/** Сколько точек появления с каждой стороны — по пометкам или по половинам. */
function sideCounts(map) {
  const one = map.marks('spawn1').length, two = map.marks('spawn2').length;
  if (one && two) return [one, two];
  let top = 0, bottom = 0;
  for (const p of map.spawns) (p.cy < map.h / 2 ? top++ : bottom++);
  return [bottom, top];
}

/** Доля клеток, не совпадающих со своим отражением. */
export function asymmetry(map, axis) {
  let off = 0;
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const mx = axis === 'x' || axis === 'rot' ? map.w - 1 - cx : cx;
      const my = axis === 'y' || axis === 'rot' ? map.h - 1 - cy : cy;
      if (map.get(cx, cy) !== map.get(mx, my)) off++;
    }
  }
  return off / (map.w * map.h);
}

function statsOf(map, areas) {
  const count = { floor: 0, wall: 0, crate: 0, bush: 0, water: 0, pit: 0 };
  const name = { [T.FLOOR]: 'floor', [T.WALL]: 'wall', [T.CRATE]: 'crate',
    [T.BUSH]: 'bush', [T.WATER]: 'water', [T.PIT]: 'pit' };
  for (let i = 0; i < map.tiles.length; i++) count[name[map.tiles[i]]]++;
  const total = map.w * map.h;
  return {
    total,
    open: count.floor / total,
    cover: (count.wall + count.crate) / total,
    bush: count.bush / total,
    spawns: map.spawns.length,
    areas: areas.sizes.length,
    counts: count,
  };
}
