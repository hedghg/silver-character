/**
 * Встроенные карты: файлы в `assets/maps` и режим, которому каждая годится.
 * На какой из них режим играется сейчас, решает ротация (world/rotation.js);
 * порядок здесь — порядок круга и ничьих в нём.
 *
 * Список живёт отдельно от библиотеки карт (ui/maps.js), потому что его
 * читает и сервер матчей: карту матча выбирает он, а клиент берёт ту же
 * по id. Библиотека же знает про профиль и localStorage, которых в Node нет.
 *
 * `theme: 'harbor'`, `'court'` и `'chess'` повторяют тему из файла карты — ротации
 * (world/rotation.js) она нужна раньше, чем файлы загружены, а серверу — без
 * чтения всех карт. Что пометка не разошлась с файлом, следит tools/rotation.mjs.
 *
 * Карта, снятая с ротации, уезжает в `assets/maps/retired/`, а не удаляется:
 * вернуть её — одна строка здесь и перенос файла обратно. Упаковка
 * (tools/pack.mjs) берёт только верхний каталог, так что в игру снятые не
 * попадают. Сняты «Небесная дуэль», «Колючая лощина» и «Переменный крест»
 * (нокаут), «Сетевые склады» и «Лоскутные поля» (столкновение), «Серпантин»
 * и «Расколотый сейф» (ограбление).
 */
export const BUILTIN = [
  { id: 'mossy_crossroads', mode: 'gems', url: './assets/maps/mossy_crossroads.json' },
  { id: 'sunbaked_rift', mode: 'gems', url: './assets/maps/sunbaked_rift.json' },
  { id: 'frozen_fork', mode: 'gems', url: './assets/maps/frozen_fork.json' },
  { id: 'cargo_docks', mode: 'gems', url: './assets/maps/cargo_docks.json', theme: 'harbor' },
  { id: 'thicket_glade', mode: 'gems', url: './assets/maps/thicket_glade.json' },
  /* Карты дворца — арены Миры, перенесены клетка в клетку с планов автора.
     Сокровищница: шахта в открытом центре, по бокам от неё — стенки из
     бочек-стен и кусты, за которыми прячется унёсший кристаллы. */
  { id: 'treasury', mode: 'gems', url: './assets/maps/treasury.json', theme: 'court' },
  { id: 'clover_cup', mode: 'ball', url: './assets/maps/clover_cup.json' },
  { id: 'dune_derby', mode: 'ball', url: './assets/maps/dune_derby.json' },
  { id: 'frostbite_field', mode: 'ball', url: './assets/maps/frostbite_field.json' },
  { id: 'warehouse_yard', mode: 'ball', url: './assets/maps/warehouse_yard.json', theme: 'harbor' },
  { id: 'deadwood', mode: 'ball', url: './assets/maps/deadwood.json' },
  { id: 'silent_pass', mode: 'knockout', url: './assets/maps/silent_pass.json' },
  /* Две арены нокаута под танков и ближников: короткие линии огня, кусты
     на подходах и в центре, куда дым сгоняет конец раунда. */
  { id: 'cargo_hold', mode: 'knockout', url: './assets/maps/cargo_hold.json', theme: 'harbor' },
  { id: 'windfall', mode: 'knockout', url: './assets/maps/windfall.json' },
  /* Лебединые пруды: четыре пруда в стенах-уголках у баз и две стенки
     с кустами по флангам середины; центр открыт — туда дым и сгоняет. */
  { id: 'swan_ponds', mode: 'knockout', url: './assets/maps/swan_ponds.json', theme: 'court' },
  /* Ферзевый гамбит: две рощи, скобки со стенами по бокам и ступени кирпичей
     в середине; стальные ящики стоят по диагонали друг к другу. */
  { id: 'queens_gambit', mode: 'knockout', url: './assets/maps/queens_gambit.json', theme: 'chess' },
  { id: 'control_ring', mode: 'hotzone', url: './assets/maps/control_ring.json' },
  { id: 'dueling_beetles', mode: 'hotzone', url: './assets/maps/dueling_beetles.json' },
  { id: 'open_business', mode: 'hotzone', url: './assets/maps/open_business.json' },
  { id: 'parallel_plays', mode: 'hotzone', url: './assets/maps/parallel_plays.json' },
  { id: 'bear_pit', mode: 'hotzone', url: './assets/maps/bear_pit.json' },
  { id: 'twin_holds', mode: 'hotzone', url: './assets/maps/twin_holds.json', theme: 'harbor' },
  /* Два крыла: две зоны по диагонали, у каждой команды своя ближняя.
     Держать обе не выходит — надо решать, куда идти всей тройкой. */
  { id: 'twin_wings', mode: 'hotzone', url: './assets/maps/twin_wings.json', theme: 'court' },
  { id: 'double_lock', mode: 'heist', url: './assets/maps/double_lock.json' },
  { id: 'moat_keep', mode: 'heist', url: './assets/maps/moat_keep.json' },
  { id: 'badger_sett', mode: 'heist', url: './assets/maps/badger_sett.json' },
  { id: 'dry_dock', mode: 'heist', url: './assets/maps/dry_dock.json', theme: 'harbor' },
  /* Дворцовый тайник: два сейфа не по зеркалу, а по плану автора — нижний
     дальше от своей базы; бирюзовые стены прикрывают фланги. */
  { id: 'palace_stash', mode: 'heist', url: './assets/maps/palace_stash.json', theme: 'chess' },
  /* Превращение: метки A и D — старт пешки своей команды и клетка превращения
     чужой. Обе карты повёрнуты на 180°; у «Хода конём» фланги разные. */
  { id: 'kings_file', mode: 'promotion', url: './assets/maps/kings_file.json', theme: 'chess' },
  { id: 'knights_tour', mode: 'promotion', url: './assets/maps/knights_tour.json', theme: 'chess' },
  { id: 'hollow_harvest', mode: 'showdown', url: './assets/maps/hollow_harvest.json' },
  { id: 'bone_mesa', mode: 'showdown', url: './assets/maps/bone_mesa.json' },
  { id: 'floe_crossing', mode: 'showdown', url: './assets/maps/floe_crossing.json' },
  /* Шахматы и дворец в Столкновении — большие поля 60×60 клеток с планов
     автора: десять командных точек, десять ящиков с кубами по краям. */
  { id: 'grand_game', mode: 'showdown', url: './assets/maps/grand_game.json', theme: 'chess' },
  { id: 'royal_maze', mode: 'showdown', url: './assets/maps/royal_maze.json', theme: 'court' },
  { id: 'training_yard', mode: 'training', url: './assets/maps/training_yard.json' },
  { id: 'first_steps', mode: 'tutorial', url: './assets/maps/first_steps.json' },
];

/* Режимы, которые играют на чужих картах. Парное столкновение — то же одиночное:
   карта у неё та же, и выбор карты общий. Своей пометки у карт такого режима
   нет, поэтому его имя переводится в имя хозяина карт на входе — здесь и
   в библиотеке (ui/maps.js). */
const MAP_MODE = { duo: 'showdown' };

/** Чьи карты играет режим. */
export const mapMode = (mode) => MAP_MODE[mode] || mode;

/** Встроенная карта по id — только если она годится режиму. */
export function builtinFor(mode, id) {
  const own = mapMode(mode);
  return BUILTIN.find((b) => b.mode === own && (!id || b.id === id)) || null;
}
