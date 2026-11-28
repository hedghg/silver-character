import { rr, circ } from '@as/render/theme.js';

/**
 * Темы арен: во что выкрашена карта.
 *
 * Тема — свойство самой карты, а не режима и не матча. Поэтому спрашивают её
 * одной функцией `terrainOf(map)`, и всё, что рисует карту, — бой, превью
 * в меню, редактор — берёт цвета из одного места и переключается заодно.
 *
 * Меняются только земля и блоки. Бойцы, снаряды, полоски здоровья и весь
 * интерфейс остаются в общей палитре `theme.js`: тема должна отвечать на
 * вопрос «где я», а не перекрашивать то, по чему игрок читает бой. По той же
 * причине у всех тем одинаково тёмный контур — силуэт бойца обязан
 * выделяться на любом фоне.
 *
 * Роли цветов важнее их значений. В каждой теме:
 *   groundA/groundB — клетка пола, различаются едва-едва;
 *   wall/wallTop    — блок и его верхняя грань, самое светлое пятно карты;
 *   bush*           — заросли; они всегда заметно темнее пола, иначе куст
 *                     перестаёт читаться как укрытие;
 *   water           — единственное, сквозь что летят пули, и потому нарочно
 *                     не похоже ни на пол, ни на стену ни в одной теме;
 *   waterDeep/Foam  — середина большого водоёма и светлая кромка у берега;
 *   bank            — мокрая стенка берега, видна над водой у верхнего края;
 *   pit/pitDeep/pitCore — обрыв, провал и почти чёрное дно; pitRim — кромка
 *                     вокруг ямы, в цвет пола, но темнее; pitDust — пылинки.
 *                     Как всё это собирается в фигуру — render/hollows.js.
 *
 *   looks/post/prop/fence/brittle/steel — как в этой теме зовутся и каким цветом
 *                     показываются пять обликов препятствий (world/tilemap.js,
 *                     LOOKS); сами фигуры рисует render/props.js. Хрупкое
 *                     всегда светлее стен и фигур: ломается с удара, и это
 *                     должно быть видно издалека.
 *
 * Необязательное, чего у рощи нет:
 *   floor(ctx, x, y, ts, cx, cy) — рисунок поверх клетки пола (доски настила).
 *                     Печётся вместе с землёй один раз, поэтому в кадре не стоит
 *                     ничего; и всё равно едва заметен — пол фон, а не узор.
 *   sea*, lawn*, void*, quayCap — цвета фона за краем арены, если он у темы
 *                     есть (render/backdrop.js): море у гавани, газон у дворца,
 *                     сукно игрового стола у шахмат. Им же красит рамку миниатюра
 *                     карты (ui/mapthumb.js).
 *
 * Новая тема — один объект здесь и ни строчки больше: список сам появится
 * в редакторе, а фигуры, которых для неё не нарисовали, возьмутся у рощи.
 */

/** Трещины на верхней грани блока — по ним пустынный камень читается сухим. */
function cracks(ctx, x, y, ts, v) {
  /* Рисунок постоянный для клетки, а не случайный на каждый кадр: карта не
     должна мерцать. Клетка приходит уже номером варианта (см. decorVariants):
     стена рисуется спрайтом, и на каждую клетку своего холста не напасёшься. */
  const h = Math.imul(v + 1, 2654435761) >>> 0;
  ctx.strokeStyle = 'rgba(60,38,18,.34)';
  ctx.lineWidth = ts * 0.035;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const s = (h >> (i * 8 + 8)) & 255;
    const x0 = x + ts * (0.22 + (s & 7) / 22);
    const y0 = y + ts * (0.24 + ((s >> 3) & 7) / 22);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + ts * 0.16, y0 + ts * 0.2);
    ctx.lineTo(x0 + ts * (s & 1 ? 0.3 : 0.06), y0 + ts * 0.36);
  }
  ctx.stroke();
}

/** Наледь: светлый блик по верхней кромке блока. */
function frostCap(ctx, x, y, ts) {
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.ellipse(x + ts * 0.5, y + ts * 0.24, ts * 0.28, ts * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Кирпичная кладка на верхней грани: портовый склад, а не валун. */
function bricks(ctx, x, y, ts, v) {
  const x0 = x + ts * 0.13, y0 = y + ts * 0.13, w = ts * 0.74, h = ts * 0.74;
  ctx.strokeStyle = 'rgba(72,26,14,.4)';
  ctx.lineWidth = ts * 0.03;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let i = 1; i < 3; i++) { ctx.moveTo(x0, y0 + h * i / 3); ctx.lineTo(x0 + w, y0 + h * i / 3); }
  // вертикальные швы через ряд сдвинуты на полкирпича — так кладка и узнаётся
  for (let i = 0; i < 3; i++) {
    const off = (i + v) & 1 ? 0.5 : 0.25;
    for (let k = off; k < 1; k += 0.5) {
      ctx.moveTo(x0 + w * k, y0 + h * i / 3);
      ctx.lineTo(x0 + w * k, y0 + h * (i + 1) / 3);
    }
  }
  ctx.stroke();
}

/**
 * Настил причала: по три доски на клетку и редкий стык поперёк доски. Швы —
 * у кромки клетки и через треть, поэтому доска тянется через соседние клетки
 * не прерываясь, а стык стоит там, куда укажет хеш клетки. Гвоздей нет
 * нарочно: стык с парой точек по бокам читался крестиком, и пол пестрел.
 */
function planks(ctx, x, y, ts, cx, cy) {
  ctx.strokeStyle = 'rgba(96,64,34,.24)';
  ctx.lineWidth = ts * 0.028;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const py = y + ts * i / 3;
    ctx.moveTo(x, py); ctx.lineTo(x + ts, py);
    const h = (Math.imul(cx * 3 + i + 1, 2654435761) ^ Math.imul(cy + 7, 40503)) >>> 0;
    if ((h >>> 4) % 3) continue;
    const jx = x + ts * (0.15 + ((h >>> 8) & 7) / 10);
    ctx.moveTo(jx, py); ctx.lineTo(jx, py + ts / 3);
  }
  ctx.stroke();
}

/**
 * Мраморная плитка дворца: светлый шов по кромке клетки и редкая прожилка.
 * Шов светлее пола, а не темнее: тёмная сетка читалась клеткой тетради.
 */
function marble(ctx, x, y, ts, cx, cy) {
  ctx.strokeStyle = 'rgba(255,255,255,.2)';
  ctx.lineWidth = ts * 0.03;
  ctx.beginPath();
  ctx.moveTo(x, y + ts * 0.015); ctx.lineTo(x + ts, y + ts * 0.015);
  ctx.moveTo(x + ts * 0.015, y); ctx.lineTo(x + ts * 0.015, y + ts);
  ctx.stroke();
  const h = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
  if (h % 5) return;
  ctx.lineWidth = ts * 0.02;
  ctx.beginPath();
  const y0 = y + ts * (0.2 + ((h >>> 4) & 7) / 14);
  ctx.moveTo(x + ts * 0.1, y0);
  ctx.bezierCurveTo(x + ts * 0.35, y0 - ts * 0.18, x + ts * 0.55, y0 + ts * 0.2, x + ts * 0.9, y0 - ts * 0.05);
  ctx.stroke();
}

/** Карниз: белая кромка по верхней грани камня, на части блоков — розетка. */
function cornice(ctx, x, y, ts, v) {
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = ts * 0.035;
  rr(ctx, x + ts * 0.19, y + ts * 0.19, ts * 0.62, ts * 0.62, ts * 0.07);
  ctx.stroke();
  if (!v) return;
  ctx.fillStyle = '#d6a2b8';
  circ(ctx, x + ts * 0.5, y + ts * 0.5, ts * 0.075); ctx.fill();
  ctx.fillStyle = '#ffffff';
  circ(ctx, x + ts * 0.5, y + ts * 0.5, ts * 0.03); ctx.fill();
}

/**
 * Шахматное поле: пол и так клетка через клетку (groundA/groundB), поэтому
 * сюда — только то, что делает его доской, а не двумя оттенками. Светлая
 * клетка получает блик по верхней кромке, тёмная — тонкие волокна дерева.
 * Оба рисунка едва заметны и не лежат поперёк шва: поле не должно рябить
 * под ногами бойцов, а клетку с клеткой различает сам цвет.
 */
function chessboard(ctx, x, y, ts, cx, cy) {
  if ((cx + cy) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = ts * 0.03;
    ctx.beginPath();
    ctx.moveTo(x, y + ts * 0.015); ctx.lineTo(x + ts, y + ts * 0.015);
    ctx.stroke();
    return;
  }
  const h = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
  ctx.strokeStyle = 'rgba(70,44,28,.16)';
  ctx.lineWidth = ts * 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const y0 = y + ts * (0.25 + i * 0.4 + ((h >>> (i * 4)) & 7) / 60);
    ctx.moveTo(x + ts * 0.12, y0);
    ctx.bezierCurveTo(x + ts * 0.35, y0 - ts * 0.06, x + ts * 0.62, y0 + ts * 0.07, x + ts * 0.88, y0 - ts * 0.02);
  }
  ctx.stroke();
}

/**
 * Инкрустация на ореховом блоке: светлая вставка квадратом, на половине
 * блоков — ромб в середине. Вставка тонкая, чтобы блок читался тёмным
 * массивом, а не рамкой.
 */
function inlay(ctx, x, y, ts, v) {
  ctx.strokeStyle = 'rgba(232,224,250,.7)';
  ctx.lineWidth = ts * 0.03;
  ctx.strokeRect(x + ts * 0.2, y + ts * 0.2, ts * 0.6, ts * 0.6);
  if (!v) return;
  ctx.fillStyle = 'rgba(232,224,250,.85)';
  ctx.beginPath();
  ctx.moveTo(x + ts * 0.5, y + ts * 0.37); ctx.lineTo(x + ts * 0.63, y + ts * 0.5);
  ctx.lineTo(x + ts * 0.5, y + ts * 0.63); ctx.lineTo(x + ts * 0.37, y + ts * 0.5);
  ctx.closePath(); ctx.fill();
}

/* Сталь одного цвета во всех темах: неразрушимость узнаётся по виду, а не
   переучивается на каждой арене (см. render/props.js). */
const STEEL = '#8d99ab';

export const TERRAIN = {
  grove: {
    id: 'grove',
    name: 'РОЩА',
    note: 'Сочная трава, деревянные ящики, густые заросли.',
    groundA: '#59b551', groundB: '#4faa48',
    wall: '#7a5a3c', wallTop: '#96714c',
    bush: '#2f8f43', bushDark: '#256f35', bushStroke: '#173d20',
    crate: '#c98a3a', crateTop: '#e0a04a', crateLine: '#7a4d18',
    water: '#3aa8d8', waterLine: '#e3f8ff', waterDeep: '#2582bd', waterFoam: '#a9e5f5',
    bank: '#6b4f33',
    pit: '#7a5a3c', pitDeep: '#231a14', pitCore: '#0d0907', pitRim: '#3f8c3a', pitDust: '#f2d9b0',
    decor: null,
    looks: { post: 'ГРИБ', prop: 'БОЧКА', fence: 'ИЗГОРОДЬ', brittle: 'ТЫКВА', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    post: '#d8473c', prop: '#a8703c', fence: '#8a5a34', brittle: '#f2922e', steel: STEEL,
  },

  desert: {
    id: 'desert',
    name: 'ПУСТЫНЯ',
    note: 'Песок, растрескавшийся камень и сухой кустарник.',
    /* Песок светлее травы, поэтому камень пришлось увести в тёмно-рыжий:
       песочная стена на песочном полу переставала читаться как стена. */
    groundA: '#dcb46e', groundB: '#d1a760',
    wall: '#8a5a34', wallTop: '#ab7444',
    /* Кустарник сухой, но всё ещё заметно темнее пола — иначе укрытие
       перестаёт быть видно с одного взгляда. */
    bush: '#7d9440', bushDark: '#5f7532', bushStroke: '#2c3a15',
    crate: '#c2853c', crateTop: '#dd9f4f', crateLine: '#6f4415',
    water: '#2fb3c9', waterLine: '#e6fcff', waterDeep: '#1c8aa6', waterFoam: '#bdeeee',
    bank: '#9c6d3c',
    pit: '#a8743f', pitDeep: '#2e1c10', pitCore: '#110a05', pitRim: '#b58c4c', pitDust: '#ffe2a8',
    /* Шестнадцать рисунков трещин на всю карту: соседние блоки повторяются
       редко, а спрайтов на тему выходит горсть, а не по холсту на клетку. */
    decor: cracks, decorVariants: 16,
    looks: { post: 'КАКТУС', prop: 'КУВШИН', fence: 'ВЕРЁВКА', brittle: 'ЧЕРЕП', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    post: '#4f9a3a', prop: '#c8683a', fence: '#b88a52', brittle: '#f4ecd8', steel: STEEL,
  },

  frost: {
    id: 'frost',
    name: 'МЕРЗЛОТА',
    note: 'Наледь, промёрзший камень и заснеженный ельник.',
    /* Лёд держим средним по светлоте, а не белым: на белом полу тёмный контур
       бойца выжигает глаза, и читать бой становится тяжело. */
    groundA: '#a9c9de', groundB: '#9dbdd4',
    wall: '#5f7288', wallTop: '#8296ad',
    bush: '#2f7a5e', bushDark: '#235e48', bushStroke: '#122b21',
    crate: '#9e7a4e', crateTop: '#bb9563', crateLine: '#57401f',
    water: '#54c2e6', waterLine: '#f5ffff', waterDeep: '#3592c6', waterFoam: '#e2f8ff',
    bank: '#6d8398',
    pit: '#6f8499', pitDeep: '#1b2533', pitCore: '#0a0f17', pitRim: '#86a6bd', pitDust: '#dff4ff',
    decor: frostCap,
    looks: { post: 'КРИСТАЛЛ', prop: 'СНЕГОВИК', fence: 'ЛЕДЯНАЯ ОГРАДА', brittle: 'МЁРЗЛЫЙ ЧЕРЕП', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    /* Ограда темнее льда под ней: светлая перекладина на светлом полу терялась,
       а забор, которого не видно, — это невидимая стена поперёк прохода. */
    post: '#7fe3ff', prop: '#f4fbff', fence: '#5f93b8', brittle: '#e6eef2', steel: STEEL,
  },

  harbor: {
    id: 'harbor',
    name: 'ГАВАНЬ',
    note: 'Дощатый причал в открытом море, кирпичные склады и сети.',
    /* Выбеленное солнцем дерево: светлее ящиков и заметно бледнее их, иначе
       деревянный ящик на деревянном полу терялся бы. */
    groundA: '#c9ae85', groundB: '#c2a67c',
    floor: planks,
    /* Кирпич, а не камень: серый камень спорил бы со сталью, которая во всех
       темах серая, а неразрушимость обязана узнаваться сразу. */
    wall: '#8f4a36', wallTop: '#b35f45',
    /* Развешанные сети с водорослями — бирюзовые, чтобы не спорить с рощей,
       и много темнее настила. */
    bush: '#2e7d6b', bushDark: '#225f52', bushStroke: '#10302a',
    crate: '#a8652f', crateTop: '#c47c3e', crateLine: '#5c3310',
    /* Вода на арене — прорехи в настиле, под которыми то же море, что за
       краем, только светлее: там глубина, тут мелководье у свай. */
    water: '#2b8fc2', waterLine: '#e6f8ff', waterDeep: '#1d6d9f', waterFoam: '#a7e0f0',
    bank: '#6a4a2e',
    /* Яма — открытый люк в трюм: мокрая тёмная доска по кромке. */
    pit: '#7a5635', pitDeep: '#2a1a10', pitCore: '#0f0906', pitRim: '#9c7a52', pitDust: '#f3dfbd',
    decor: bricks, decorVariants: 2,
    looks: { post: 'ЯКОРЬ', prop: 'БУХТА КАНАТА', fence: 'ЛЕЕР', brittle: 'РАКУШКА', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    post: '#3f4c5e', prop: '#e8d4a2', fence: '#ece6d8', brittle: '#f7d6c2', steel: STEEL,
    sea: '#1f79a8', seaDeep: '#15608a', seaShallow: '#3a9dcc', seaFoam: '#c4ecf6', quayCap: '#ddd0b3',
  },

  court: {
    id: 'court',
    name: 'ДВОРЕЦ',
    note: 'Мраморный двор розового звёздного дворца, стриженый сад и фонтаны.',
    /* Пол тёплый серый, а не розовый: розовым сплошь поле сливалось со
       стенами, а холодный серый выпадал из темы. Розовое остаётся стенам
       и саду за краем. */
    groundA: '#d3cac9', groundB: '#cbc1c1',
    floor: marble,
    /* Розовый уведён в пыльный лиловатый, а не малиновый: красная команда
       соперника (#ff6a6a) должна оставаться самым тёплым пятном кадра.
       Жёлтого в теме нет нигде — он у кубов силы. */
    wall: '#9c7084', wallTop: '#efdde3',
    /* Топиарии — в цвет газона за краем, чуть темнее: стриженый сад один,
       а зелёное на сером полу видно укрытием с первого взгляда. */
    bush: '#7fc471', bushDark: '#62a757', bushStroke: '#2b5a2c',
    crate: '#b5774f', crateTop: '#cc8f63', crateLine: '#5e3322',
    water: '#48bfe0', waterLine: '#f2feff', waterDeep: '#2f98c6', waterFoam: '#d4f6ff',
    bank: '#a58a91',
    pit: '#9b6a8a', pitDeep: '#2d1a2b', pitCore: '#120a11', pitRim: '#b1a5a4', pitDust: '#ffe8f2',
    decor: cornice, decorVariants: 2,
    /* Подарок, а не колонна: тонкий столб на полу не узнавался предметом
       рядом с бочкой рощи, а коробку с бантом видно с любого расстояния.
       Лиловый — чтобы не путать ни с ящиком, ни со стенами. */
    looks: { post: 'СТАТУЯ-ЗВЕЗДА', prop: 'ПОДАРОК', fence: 'БАЛЮСТРАДА', brittle: 'ФАРФОРОВАЯ ВАЗА', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    post: '#9a86c8', prop: '#a98bd4', fence: '#f6eef3', brittle: '#fffafd', steel: STEEL,
    lawn: '#8ccb7f', lawnLight: '#99d58c', quayCap: '#fbe9f1',
  },

  chess: {
    id: 'chess',
    name: 'ШАХМАТЫ',
    note: 'Шахматная доска на игровом столе: ореховые блоки, фигуры и зеркала.',
    /* Клетки различаются так же ненавязчиво, как в других темах: первая
       версия с резким контрастом била в глаза и мешала читать бойцов. Доской
       пол делает сама клетка и волокна, а не контраст. */
    groundA: '#d9ceb2', groundB: '#cdc1a2',
    floor: chessboard,
    /* Тёмный орех, а не серый и не лиловый: серое спорит со сталью, лиловое —
       со стенами дворца. Блок темнее обеих клеток, поэтому читается и на
       светлой, и на тёмной. */
    wall: '#4a3328', wallTop: '#7a5848',
    /* Изгородь — оливково-зелёная, а не сине-зелёная: бирюза сливалась с сукном
       стола за бортом. Заметно темнее обеих клеток. */
    bush: '#5a8f3a', bushDark: '#456f2c', bushStroke: '#1f3a14',
    crate: '#b3703a', crateTop: '#cf8c4c', crateLine: '#6a3d16',
    /* Вода — зеркальная гладь: бледно-голубая, почти серебро. Холоднее и светлее
       любой клетки пола, чтобы не принять её за плитку. */
    water: '#8fd3ea', waterLine: '#ffffff', waterDeep: '#5fb2d4', waterFoam: '#e4f7fd',
    bank: '#5b4638',
    /* Яма — провал в зеркало: ночной индиго, а не чёрный. */
    pit: '#5e4a78', pitDeep: '#1e1838', pitCore: '#0b0818', pitRim: '#9d8a6d', pitDust: '#d8ccff',
    decor: inlay, decorVariants: 2,
    /* Бархатный канат вместо ограды: тёмно-сливовый, светлый терялся бы на
       светлой клетке — забор, которого не видно, это невидимая стена.
       Хрупкое — зеркало: светлее всего на поле. */
    looks: { post: 'ПЕШКА', prop: 'ШАХМАТНЫЕ ЧАСЫ', fence: 'БАРХАТНЫЙ КАНАТ', brittle: 'ЗЕРКАЛО', steel: 'СТАЛЬ', box: 'КОРОБКА' },
    post: '#f1ead8', prop: '#8b5a35', fence: '#6a3a7a', brittle: '#e9f5fb', steel: STEEL,
    /* Фон — игровой стол с тёмно-бирюзовым сукном, без красного и без жёлтого
       (красный у соперника, жёлтый у кубов силы), серебро вместо золота. */
    void: '#245560', voidDeep: '#183b44', voidLight: '#2c6571', quayCap: '#cfd6ea',
  },
};

/* Дерево коробки у каждой темы — в цвет её стен, но светлее и досками:
   [доска, светлая доска, тёмное, рамка]. Розовый дворец — розовые коробки,
   красная гавань — красные, синеватая мерзлота — серо-голубые. Общий жёлтый цвет
   сливался с землёй и спорил со стеной. Рисует render/props.js; доска идёт и
   в палитру редактора (th.box). */
const BOX_WOOD = {
  grove: ['#b08a5c', '#c8a272', '#7a5a3c', '#5a3f26'],
  desert: ['#c48a52', '#d9a468', '#8a5a34', '#66401f'],
  frost: ['#8fa3ba', '#aebfd2', '#5f7288', '#44546a'],
  harbor: ['#c4684c', '#da8466', '#8f4a36', '#6a3123'],
  court: ['#e0a4b8', '#f0c2d1', '#b57a90', '#8a5568'],
  chess: ['#a27a62', '#ba927a', '#6a4a3a', '#43291f'],
};
for (const th of Object.values(TERRAIN)) {
  th.boxWood = BOX_WOOD[th.id] || BOX_WOOD.grove;
  th.box = th.boxWood[0];
}

export const TERRAIN_LIST = Object.values(TERRAIN);

/** Тема карты. Не указана или незнакомая — роща: так выглядели все карты до тем. */
export const terrainOf = (map) => TERRAIN[map && map.theme] || TERRAIN.grove;
