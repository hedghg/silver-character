/** Типы тайлов. Карта хранится плоским Uint8Array. */
export const T = {
  FLOOR: 0,
  WALL: 1,   // не пройти, не простреливается
  CRATE: 2,  // разрушаемый, роняет куб силы
  BUSH: 3,   // проходим, прячет стоящего внутри
  WATER: 4,  // не пройти, но пули летят над — стреляющее «окно» в карте
  PIT: 5,    // не пройти, но пули летят над
};

export const LEGEND = {
  '.': T.FLOOR, '#': T.WALL, 'C': T.CRATE, 'B': T.BUSH,
  '~': T.WATER, '_': T.PIT, 'S': T.FLOOR,
  'M': T.FLOOR, '1': T.FLOOR, '2': T.FLOOR,
  'G': T.FLOOR, 'E': T.FLOOR, 'Z': T.FLOOR,
  'A': T.FLOOR, 'D': T.FLOOR,
  'T': T.WALL, 'O': T.WALL, '=': T.WATER, 'K': T.CRATE, 'X': T.WALL, 'P': T.WALL,
};

/**
 * Облик препятствия — отдельно от его типа. Кактус, бочка и снеговик по
 * правилам та же стена, а забор — та же вода: не пройти, но простреливается.
 * Нового типа тайла ради них нет нарочно — каждая проверка проходимости,
 * прострела и видимости знает ровно шесть типов, и седьмой, который «как
 * стена, но другой», пришлось бы вписать во все. Облик же читает только
 * рисование, и чем он станет, решает тема карты: 'post' в пустыне — кактус,
 * в мерзлоте — ледяной кристалл.
 *
 * Хрупкое препятствие ('brittle') — единственный облик, который трогает
 * правила, и трогает ровно в двух местах: у него одна единица прочности и из
 * него ничего не падает. Во всём остальном это ящик — заперт, держит пулю,
 * ломается любым ударом, что ломает ящики, — и потому каждая проверка,
 * знающая про ящик, уже знает и про него.
 *
 * Коробка ('box') — стена, одетая светлым крупным блоком. Правил у неё нет
 * совсем: это обычная стена, которую снесёт всё, что сносит стены. Нужна
 * картографу, чтобы отличать «толстую» стену от фигур и предметов и не лепить
 * поле из случайных объектов. От ящика отличается нарочно — не ломается пулей
 * и ничего не роняет: ящики остаются эксклюзивом Столкновения.
 *
 * Сталь ('steel') — зеркало хрупкого: стена, которую нельзя снести. Разгон
 * танка и взрывы, проламывающие стены, об неё упираются. Нужна там, где
 * форма арены — часть режима: стенка в горячей зоне, снесённая одним супером
 * в первые секунды, превращала бы продуманную точку в голый круг до конца
 * матча. Правило живёт в одном месте — `breakWall`, — и всё, что ломает
 * стены, узнаёт про сталь через него.
 */
export const LOOKS = { 'T': 'post', 'O': 'prop', '=': 'fence', 'K': 'brittle', 'X': 'steel', 'P': 'box' };

/** На каком тайле облик имеет смысл: кактус без стены под ним — это пол. */
const LOOK_TILE = { post: T.WALL, prop: T.WALL, fence: T.WATER, brittle: T.CRATE, steel: T.WALL, box: T.WALL };

/**
 * Пометки для режимов. Под каждой лежит обычный пол, поэтому режим волен их
 * не заметить: карты, где стоит только 'S', продолжают работать по прежним
 * правилам — шахта в центре, команды делятся по половинам поля. Явные пометки
 * нужны там, где эти правила врут: асимметричная арена, смещённая шахта,
 * спавны не напротив друг друга.
 */
export const MARKS = {
  'S': 'spawn', 'M': 'mine', '1': 'spawn1', '2': 'spawn2',
  'G': 'goal1', 'E': 'goal2', 'Z': 'zone',
  'A': 'safe1', 'D': 'safe2',
};

/** Обратные таблицы — по ним карта собирается обратно в текст. */
const CHAR = {
  [T.FLOOR]: '.', [T.WALL]: '#', [T.CRATE]: 'C',
  [T.BUSH]: 'B', [T.WATER]: '~', [T.PIT]: '_',
};
const MARK_CHAR = {
  spawn: 'S', mine: 'M', spawn1: '1', spawn2: '2',
  goal1: 'G', goal2: 'E', zone: 'Z', safe1: 'A', safe2: 'D',
};
const LOOK_CHAR = { post: 'T', prop: 'O', fence: '=', brittle: 'K', steel: 'X', box: 'P' };

/** Человеческие имена типов — нужны только легенде в файле. */
const NAME_OF = {
  [T.FLOOR]: 'floor', [T.WALL]: 'wall', [T.CRATE]: 'crate',
  [T.BUSH]: 'bush', [T.WATER]: 'water', [T.PIT]: 'pit',
};

export const CRATE_HP = 1000;

/* Хрупкому хватает любого попадания: самая слабая пуля в игре бьёт на сотни,
   а единица прочности не оставляет ни одного удара, который бы не сломал. */
const BRITTLE_HP = 1;

/* Предел стороны карты. Живёт здесь, а не в редакторе: карта приходит в игру
   и мимо редактора — файлом, из localStorage, — а размер, на который сразу
   выделяются массивы, обязан проверять тот, кто их выделяет. 96 — вдвое
   больше самой большой штатной карты (48×48). */
export const MAX_SIDE = 96;

/**
 * Что не так с JSON карты: текст для человека или null, если годится.
 *
 * Ловит только то, что роняет или вешает игру: размеры, под которые тут же
 * выделяются массивы (w = 100 000 повесит вкладку, дробное или отрицательное
 * число уронит её невнятным RangeError), и размер тайла, на который потом
 * делят. Остальное конструктор прощает сам — незнакомый символ станет полом,
 * короткая строка дополнится, — чтобы карта из чужой версии игры открывалась.
 * Нижнего предела редактора тут нет: тесты строят арены 5×3, и это законно.
 */
export function mapProblem(json) {
  if (!json || typeof json !== 'object') return 'Это не карта';
  const rows = json.rows;
  if (!Array.isArray(rows) || !rows.length) return 'В карте нет строк';
  if (!rows.every((r) => typeof r === 'string')) return 'Строки карты должны быть текстом';
  /* Те же правила подстановки, что в конструкторе: проверять надо ровно те
     числа, которые он возьмёт. */
  const w = json.w || rows[0].length;
  const h = json.h || rows.length;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) {
    return `Размер карты ${w}×${h} — нужны целые положительные числа`;
  }
  if (w > MAX_SIDE || h > MAX_SIDE) {
    return `Карта ${w}×${h} больше предела ${MAX_SIDE}×${MAX_SIDE}`;
  }
  const ts = json.tileSize || 64;
  if (typeof ts !== 'number' || !(ts > 0) || !Number.isFinite(ts)) {
    return `Размер клетки ${ts} — нужно положительное число`;
  }
  return null;
}

export class TileMap {
  constructor(json) {
    /* Проверка до первого выделения памяти: после new Uint8Array(w * h) уже
       поздно — вкладка к тому времени висит или упала. */
    const problem = mapProblem(json);
    if (problem) throw new Error(problem);
    this.name = json.name || 'arena';
    this.ts = json.tileSize || 64;
    this.w = json.w || json.rows[0].length;
    this.h = json.h || json.rows.length;
    this.pxW = this.w * this.ts;
    this.pxH = this.h * this.ts;
    /* Номер версии: растёт всякий раз, когда карта меняется. По нему поиск
       пути понимает, что старое поле расстояний больше не годится. */
    this.version = 0;
    this.tiles = new Uint8Array(this.w * this.h);
    this.crateHp = new Float32Array(this.w * this.h);
    /* Прочность целого ящика. Свойство карты, а не константа: столкновение
       подгоняет её под силу собравшихся (modes/showdown.js), и полоска
       прочности обязана мерить от того же числа, иначе новый ящик покажется
       побитым. */
    this.crateMax = CRATE_HP;
    /* Пометки живут отдельным разрежённым списком, а не восьмым типом тайла:
       иначе каждая проверка проходимости обязана была бы про них знать. */
    this.markAt = new Map();
    this.lookAt = new Map();            // тем же разрежённым списком, что и пометки
    this.mode = json.mode || null;      // для какого режима нарисована, если сказано
    /* Во что арена выкрашена. Свойство карты, а не режима: одна и та же
       перестрелка одинаково хороша и в роще, и в песках. Незнакомая или
       отсутствующая тема — роща, поэтому все карты, нарисованные до тем,
       продолжают открываться и выглядеть как раньше. */
    this.theme = json.theme || 'grove';
    this.author = json.author || '';

    for (let cy = 0; cy < this.h; cy++) {
      const row = json.rows[cy] || '';
      for (let cx = 0; cx < this.w; cx++) {
        const ch = row[cx] ?? '.';
        const t = LEGEND[ch] ?? T.FLOOR;
        const i = cy * this.w + cx;
        this.tiles[i] = t;
        if (MARKS[ch]) this.markAt.set(i, MARKS[ch]);
        if (LOOKS[ch]) this.lookAt.set(i, LOOKS[ch]);
      }
    }
    this.resetCrates();
  }

  /* ---------- облик ---------- */

  /**
   * Облик клетки или null. Проверяется по тайлу, а не только по списку:
   * стену сносят, воду в редакторе закрашивают полом, и забытая запись не
   * должна нарисовать кактус посреди пола.
   */
  lookOf(cx, cy) {
    if (!this.inside(cx, cy)) return null;
    const look = this.lookAt.get(this.idx(cx, cy));
    return look && LOOK_TILE[look] === this.get(cx, cy) ? look : null;
  }

  /** Ставит облик вместе с тайлом, которому он положен (или снимает, если пусто). */
  setLook(cx, cy, look) {
    if (!this.inside(cx, cy)) return;
    const i = this.idx(cx, cy);
    if (!look) { this.lookAt.delete(i); this.version++; return; }
    this.tiles[i] = LOOK_TILE[look];
    this.markAt.delete(i);
    this.lookAt.set(i, look);
    if (this.tiles[i] === T.CRATE) this.crateHp[i] = look === 'brittle' ? BRITTLE_HP : this.crateMax;
    this.version++;
  }

  /* ---------- пометки ---------- */

  markOf(cx, cy) { return this.markAt.get(this.idx(cx, cy)) || null; }

  /** Ставит пометку (или снимает, если kind пустой). Под пометкой всегда пол. */
  setMark(cx, cy, kind) {
    if (!this.inside(cx, cy)) return;
    const i = this.idx(cx, cy);
    if (!kind) { this.markAt.delete(i); this.version++; return; }
    this.tiles[i] = T.FLOOR;
    this.markAt.set(i, kind);
    this.version++;
  }

  /** Все точки одного вида пометки, в мировых координатах. */
  marks(kind) {
    const out = [];
    for (const [i, k] of this.markAt) {
      if (k !== kind) continue;
      const cx = i % this.w, cy = (i - cx) / this.w;
      out.push({ cx, cy, ...this.center(cx, cy) });
    }
    return out;
  }

  /**
   * Точки возрождения. Командные ('1' и '2') считаются такими же спавнами:
   * режимам без команд всё равно, чья точка, а «столкновению» важно
   * только их количество.
   */
  get spawns() {
    const out = [];
    for (const [i, k] of this.markAt) {
      if (k !== 'spawn' && k !== 'spawn1' && k !== 'spawn2') continue;
      const cx = i % this.w, cy = (i - cx) / this.w;
      out.push({ cx, cy, ...this.center(cx, cy) });
    }
    return out;
  }

  idx(cx, cy) { return cy * this.w + cx; }
  inside(cx, cy) { return cx >= 0 && cy >= 0 && cx < this.w && cy < this.h; }

  /** За пределами карты считаем стену — так ничто не убегает наружу. */
  get(cx, cy) { return this.inside(cx, cy) ? this.tiles[this.idx(cx, cy)] : T.WALL; }
  getWorld(x, y) { return this.get(Math.floor(x / this.ts), Math.floor(y / this.ts)); }

  solid(cx, cy) {
    const t = this.get(cx, cy);
    return t === T.WALL || t === T.CRATE || t === T.PIT || t === T.WATER;
  }
  blocksBullet(cx, cy) {
    const t = this.get(cx, cy);
    return t === T.WALL || t === T.CRATE;
  }

  set(cx, cy, t) {
    if (!this.inside(cx, cy)) return;
    const i = this.idx(cx, cy);
    this.tiles[i] = t;
    this.lookAt.delete(i);   // простой блок поверх кактуса — простой блок
    // только что поставленный ящик обязан быть целым, иначе рассыплется от касания
    if (t === T.CRATE) this.crateHp[i] = this.crateMax;
    this.version++;
  }

  /** То же самое оптом — после записи целого поля тайлов мимо `set`. */
  resetCrates() {
    for (let i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i] !== T.CRATE) continue;
      this.crateHp[i] = this.lookAt.get(i) === 'brittle' ? BRITTLE_HP : this.crateMax;
    }
  }

  /** Новая прочность всех ящиков разом — до начала боя, пока их никто не бил. */
  setCrateMax(hp) {
    this.crateMax = hp;
    this.resetCrates();
  }

  /** Хрупкое ли препятствие в клетке — то, что ломается с удара и ничего не роняет. */
  brittle(cx, cy) {
    return this.lookOf(cx, cy) === 'brittle';
  }

  /** Стена, которую не снести ничем: сталь и внешнее кольцо карты. */
  unbreakable(cx, cy) {
    if (cx <= 0 || cy <= 0 || cx >= this.w - 1 || cy >= this.h - 1) return true;
    return this.lookOf(cx, cy) === 'steel';
  }

  /**
   * Урон по ящику. Возвращает false, пока ящик цел, а разрушенный — что это
   * было: 'crate' или 'brittle'. Спросить после удара уже не у кого, клетка
   * к этому моменту пол, поэтому ответ отдаётся сразу: из ящика режим роняет
   * куб, из хрупкого — ничего.
   */
  damageCrate(cx, cy, dmg) {
    if (this.get(cx, cy) !== T.CRATE) return false;
    const i = this.idx(cx, cy);
    this.crateHp[i] -= dmg;
    if (this.crateHp[i] > 0) return false;
    const kind = this.lookAt.get(i) === 'brittle' ? 'brittle' : 'crate';
    this.tiles[i] = T.FLOOR;
    this.lookAt.delete(i);
    this.version++;
    return kind;
  }

  /**
   * Сносит стену. Внешнее кольцо карты не трогаем ни при каких условиях:
   * арена должна оставаться замкнутой, иначе бойцов вынесет за её пределы.
   * Сталь не трогаем по той же логике, только замкнутой остаётся форма
   * арены, а не её край. Возвращает true, если стена действительно снесена.
   */
  breakWall(cx, cy) {
    if (this.get(cx, cy) !== T.WALL) return false;
    if (this.unbreakable(cx, cy)) return false;
    this.tiles[this.idx(cx, cy)] = T.FLOOR;
    this.lookAt.delete(this.idx(cx, cy));
    this.version++;
    return true;
  }

  crateRatio(cx, cy) {
    return this.crateHp[this.idx(cx, cy)] / this.crateMax;
  }

  /** Центр тайла в мировых координатах. */
  center(cx, cy) {
    return { x: cx * this.ts + this.ts / 2, y: cy * this.ts + this.ts / 2 };
  }

  /** Список координат всех тайлов заданного типа. */
  findAll(type) {
    const out = [];
    for (let cy = 0; cy < this.h; cy++)
      for (let cx = 0; cx < this.w; cx++)
        if (this.tiles[this.idx(cx, cy)] === type) out.push({ cx, cy, ...this.center(cx, cy) });
    return out;
  }
}

/**
 * Карта обратно в JSON — ровно того же вида, что лежит в `assets/maps`.
 * Правило простое: `new TileMap(mapToJson(m))` обязан давать ту же карту.
 * На этом держится и редактор, и обмен картами файлом.
 */
export function mapToJson(map) {
  const rows = [];
  for (let cy = 0; cy < map.h; cy++) {
    let row = '';
    for (let cx = 0; cx < map.w; cx++) {
      const mark = map.markOf(cx, cy);
      const look = map.lookOf(cx, cy);
      row += mark ? MARK_CHAR[mark] : look ? LOOK_CHAR[look] : (CHAR[map.get(cx, cy)] || '.');
    }
    rows.push(row);
  }
  const legend = {};
  for (const ch of Object.keys(LEGEND)) legend[ch] = NAME_OF[LEGEND[ch]];
  for (const ch of Object.keys(MARKS)) legend[ch] = MARKS[ch];
  for (const ch of Object.keys(LOOKS)) legend[ch] = NAME_OF[LEGEND[ch]] + ':' + LOOKS[ch];
  const out = { name: map.name, tileSize: map.ts, w: map.w, h: map.h, legend, rows };
  if (map.theme && map.theme !== 'grove') out.theme = map.theme;
  if (map.mode) out.mode = map.mode;
  if (map.author) out.author = map.author;
  return out;
}

export async function loadMap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Не удалось загрузить карту: ' + url);
  return new TileMap(await res.json());
}
