/**
 * Снимок мира — то, что сервер шлёт клиенту, чтобы тот нарисовал матч,
 * ничего не считая сам (третий этап, docs/plans/network.md).
 *
 * Снимок общий, а не перечень полей: берутся все собственные поля бойцов,
 * снарядов, зон и режима. Бойцу добавляют поля чуть ли не каждой правкой,
 * и перечень пришлось бы дописывать при каждой — а забытое поле всплыло бы
 * только по сети, как «у соперника не рисуется щит». Лишнее в снимке стоит
 * байтов, недостающее — ошибок, которые видно лишь вдвоём.
 *
 * Что в снимок не попадает:
 *   функции    — обратные вызовы звёздных сил живут только на сервере:
 *                клиент ничего не считает, ему нечего вызывать;
 *   мозг бота  — от него остаётся навык: рисовальщику нужен сам факт бота,
 *                а в мозге потоки случайности и маршруты на килобайты;
 *   game, карта, режим, камера, эффекты, если на них ссылаются изнутри, —
 *                у клиента свои, ссылки восстанавливаются на них.
 *
 * Ссылки. Боец, компаньон и цель режима (сейф) — объекты, на которые
 * ссылаются отовсюду: пуля на владельца, режим на сейф, результат на
 * победителя. Они едут один раз, а в остальных местах — номером: {$b: i},
 * {$p: i}, {$o: i}. Героя шлём по id: описание героя у клиента то же.
 *
 * JSON не знает Infinity, NaN, Set, Map и типизированных массивов, поэтому
 * они заворачиваются в {$num}, {$set}, {$map}, {$typed}. Ключей с «$»
 * в данных игры нет — на этом держится то, что обёртку не спутать с данными.
 */
import { HEROES, getHero } from '@as/heroes/index.js';
import { petHero } from '@as/entities/pet.js';

/* Поля самого мира. Их немного, и они меняются редко — здесь проще список,
   чем правило: у Game есть и то, что клиенту слать нельзя (ввод, камера). */
const GAME_KEYS = ['time', 'intro', 'hold', 'finishT', 'slowMo', 'watch', 'finished', 'pending', 'spectator'];
/* Короткоживущее: снаряды, лучи, зоны, кристаллы. Ссылок извне на них нет,
   поэтому клиент пересоздаёт их каждым снимком, а не правит на месте. */
const LISTS = ['bullets', 'beams', 'sweeps', 'chains', 'waves', 'discs', 'checkers', 'pickups', 'gems', 'zones', 'orbs'];

const SKIP = Symbol('skip');
const HERO_SET = new Set(Object.values(HEROES));

/** Мир целиком — простыми данными, которые переживают JSON. */
export function packWorld(game) {
  const refs = refTable(game);
  const objectives = game.mode.objectives || [];
  const own = new Set([game, game.map, game.mode, game.fx, game.cam, game.input]);
  const stack = new Set();

  const enc = (v) => {
    switch (typeof v) {
      case 'number': return Number.isFinite(v) ? v : { $num: String(v) };
      case 'string': case 'boolean': return v;
      case 'object': break;
      default: return SKIP;   // функции, undefined, символы
    }
    if (v === null) return null;
    if (own.has(v)) return SKIP;
    const ref = refs.get(v);
    if (ref) return ref;
    if (HERO_SET.has(v)) return { $h: v.id };
    if (v.id?.endsWith?.(':pet')) return packPetHero(v);
    if (ArrayBuffer.isView(v)) return { $typed: v.constructor.name, a: Array.from(v, enc) };
    /* Цикл в данных означал бы, что появилась новая сущность, на которую
       ссылаются с двух сторон, — её место в списке ссылок выше. Падаем
       громко: молча оборванная ссылка стала бы ошибкой только по сети. */
    if (stack.has(v)) throw new Error('snapshot: цикл в данных мира');
    stack.add(v);
    let out;
    if (Array.isArray(v)) out = v.map((x) => { const e = enc(x); return e === SKIP ? null : e; });
    else if (v instanceof Set) out = { $set: [...v].map(enc).filter((e) => e !== SKIP) };
    else if (v instanceof Map) out = { $map: [...v].map(([k, x]) => [enc(k), enc(x)]).filter(([k, x]) => k !== SKIP && x !== SKIP) };
    else out = fields(v);
    stack.delete(v);
    return out;
  };

  /* Поля объекта — отдельно от enc: сам боец в списке бойцов пакуется
     целиком, а в любом другом месте становится ссылкой. */
  const fields = (o, skip) => {
    const out = {};
    for (const k of Object.keys(o)) {
      if (skip?.has(k)) continue;
      const e = enc(o[k]);
      if (e !== SKIP) out[k] = e;
    }
    return out;
  };
  const fighter = (b) => {
    const out = fields(b, BOT_KEY);
    out.bot = b.bot ? { skill: b.bot.skill } : null;
    return out;
  };

  const snap = { v: 1 };
  for (const k of GAME_KEYS) { const e = enc(game[k]); if (e !== SKIP) snap[k] = e; }
  snap.brawlers = game.brawlers.map(fighter);
  snap.pets = game.pets.map(fighter);
  snap.objectives = objectives.map((o) => fields(o));
  for (const k of LISTS) snap[k] = enc(game[k]);
  snap.mode = fields(game.mode, MODE_KEYS);
  snap.map = packMap(game.map);
  return snap;
}

/**
 * Бойцы, компаньоны и цели режима — номерами. Общая для снимка и событий:
 * событие «попали в бойца 3» должно значить того же бойца, что снимок.
 */
export function refTable(game) {
  const refs = new Map();
  game.brawlers.forEach((b, i) => refs.set(b, { $b: i }));
  game.pets.forEach((p, i) => refs.set(p, { $p: i }));
  (game.mode.objectives || []).forEach((o, i) => refs.set(o, { $o: i }));
  return refs;
}

/** Обратно: номер → объект мира клиента. */
export function resolveRef(game, v) {
  if ('$b' in v) return game.brawlers[v.$b];
  if ('$p' in v) return game.pets[v.$p];
  if ('$o' in v) return game.mode.objectives?.[v.$o];
  return undefined;
}

const BOT_KEY = new Set(['bot']);
const MODE_KEYS = new Set(['objectives']);

/* Герой компаньона собирается из героя хозяина, а прыткий (Жабий гоп) —
   отдельный объект с тем же id. Отличаются они только скоростью. */
function packPetHero(h) {
  const owner = getHero(h.id.slice(0, -4));
  return { $pet: owner.id, zeal: h === petHero(owner, true) };
}

/* Карта меняется от ящиков и «Обвала»: клетки, прочность ящиков и облик
   клеток (хрупкое, разбитое). Остальное в ней — с загрузки и у клиента то же. */
function packMap(map) {
  return {
    tiles: Array.from(map.tiles),
    crateHp: Array.from(map.crateHp),
    crateMax: map.crateMax,
    lookAt: [...map.lookAt],
  };
}

/**
 * Записать снимок в мир клиента. `mirror` — обычный Game того же режима на
 * той же карте, только его update никто не зовёт: мир живёт снимками.
 *
 * Бойцы, компаньоны и сейфы правятся на месте, а не создаются заново:
 * рисовальщик держит по ним своё состояние (растворение в кустах, атласы),
 * и новый объект каждым снимком сбрасывал бы его. `player` мир не трогает:
 * чей это экран, знает клиент, а не сервер.
 */
export function applyWorld(mirror, snap) {
  /*
   * Объекты зеркала V8 должен держать в быстром виде, а не словарём: их
   * читает каждый кадр рисования и разбирает каждый снимок. Объект,
   * собранный из {} по одному полю через o[k] = …, у бойца с его
   * девятью десятками полей сразу становится словарём, как и delete.
   * Собранный разворотом ({ ...v }) — быстрый, и перезапись полей на месте
   * его таким и оставляет. Поэтому новый боец рождается разворотом
   * снимка (значения тут же перепишет refill), вложенное — так же в dec,
   * а удаляются только поля, которых в снимке нет. Так разбор снимка
   * дешевле в 2–5 раз (1.1–2.4 → 0.3–0.4 мс на ПК в Node), а на телефоне это
   * заметная доля кадра тридцать раз в секунду (журнал 26.09: 54–58 кадров,
   * провалы до 20).
   */
  const bs = snap.brawlers.map((s, i) => mirror.brawlers[i] || { ...s });
  const ps = snap.pets.map((s, i) => mirror.pets[i] || { ...s });
  const os = snap.objectives.map((s, i) => mirror.mode.objectives?.[i] || { ...s });

  const dec = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    if ('$b' in v) return bs[v.$b];
    if ('$p' in v) return ps[v.$p];
    if ('$o' in v) return os[v.$o];
    if ('$h' in v) return getHero(v.$h);
    if ('$pet' in v) return petHero(getHero(v.$pet), v.zeal);
    if ('$num' in v) return Number(v.$num);
    if ('$typed' in v) return new globalThis[v.$typed](v.a.map(dec));
    if ('$set' in v) return new Set(v.$set.map(dec));
    if ('$map' in v) return new Map(v.$map.map(([k, x]) => [dec(k), dec(x)]));
    const out = { ...v };
    for (const k in out) out[k] = dec(v[k]);
    return out;
  };
  const refill = (o, src) => {
    for (const k of Object.keys(o)) if (!(k in src)) delete o[k];
    for (const k in src) o[k] = dec(src[k]);
  };

  snap.brawlers.forEach((src, i) => refill(bs[i], src));
  snap.pets.forEach((src, i) => refill(ps[i], src));
  snap.objectives.forEach((src, i) => refill(os[i], src));
  mirror.brawlers = bs;
  mirror.pets = ps;
  if (os.length) mirror.mode.objectives = os;

  for (const k of GAME_KEYS) mirror[k] = k in snap ? dec(snap[k]) : undefined;
  for (const k of LISTS) mirror[k] = dec(snap[k]);
  for (const k in snap.mode) mirror.mode[k] = dec(snap.mode[k]);
  applyMap(mirror.map, snap.map);
}

/* Версию карты клиент ведёт сам, а не берёт серверную: Нокаут между
   раундами ставит новую карту, её счёт версий начинается с нуля и может
   совпасть с тем, под который рисовальщик уже запёк землю и кусты. */
function applyMap(map, m) {
  let changed = map.crateMax !== m.crateMax || map.lookAt.size !== m.lookAt.length;
  for (let i = 0; i < m.tiles.length && !changed; i++) changed = map.tiles[i] !== m.tiles[i];
  map.tiles.set(m.tiles);
  map.crateHp.set(m.crateHp);
  map.crateMax = m.crateMax;
  map.lookAt = new Map(m.lookAt);
  if (changed) map.version++;
}

/* ------------------------------------------------------------ разница */

/* Между двумя снимками почти ничего не меняется: имя, герой, облик, стены,
   счёт — всё это слать тридцать раз в секунду незачем. Разница считается
   по уже упакованным данным и потому общая, как и сам снимок: о бойцах
   и режимах она ничего не знает.

     {$d: {ключ: разница}}      поля объекта; {$del: 1} — поле исчезло
     {$a: {номер: разница}, n}  массив длины n, изменившиеся места
     любое другое значение      замена целиком */

const SAME = Symbol('same');

/** Разница между двумя снимками; undefined, если они совпадают. */
export function diff(a, b) {
  const d = delta(a, b);
  return d === SAME ? undefined : d;
}

function delta(a, b) {
  if (a === b) return SAME;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return b;
  if (Array.isArray(a) !== Array.isArray(b)) return b;
  if (Array.isArray(b)) {
    const out = {};
    let any = a.length !== b.length;
    for (let i = 0; i < b.length; i++) {
      const d = i < a.length ? delta(a[i], b[i]) : b[i];
      if (d !== SAME) { out[i] = d; any = true; }
    }
    return any ? { $a: out, n: b.length } : SAME;
  }
  const out = {};
  let any = false;
  for (const k in b) {
    const d = k in a ? delta(a[k], b[k]) : b[k];
    if (d !== SAME) { out[k] = d; any = true; }
  }
  for (const k in a) if (!(k in b)) { out[k] = { $del: 1 }; any = true; }
  return any ? { $d: out } : SAME;
}

/**
 * Прошлый снимок плюс разница — новый снимок. Прошлый не меняется: копия
 * снимается только по пути правки, остальное делится с прошлым.
 */
export function patch(a, d) {
  if (d === undefined) return a;
  if (d === null || typeof d !== 'object') return d;
  if ('$a' in d) {
    const out = (Array.isArray(a) ? a : []).slice(0, d.n);
    for (const i in d.$a) out[i] = patch(out[i], d.$a[i]);
    return out;
  }
  if ('$d' in d) {
    const out = { ...a };
    for (const k in d.$d) {
      const x = d.$d[k];
      if (x && typeof x === 'object' && '$del' in x) delete out[k];
      else out[k] = patch(out[k], x);
    }
    return out;
  }
  return d;
}
