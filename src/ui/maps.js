import { storage } from '@as/platform/index.js';
import { TileMap, mapToJson, loadMap } from '@as/world/tilemap.js';
import { validateMap } from '@as/ui/editor/validate.js';
import { Profile } from '@as/ui/profile.js';
/* Список встроенных — в world/builtin.js: он нужен и серверу матчей. */
import { BUILTIN, mapMode } from '@as/world/builtin.js';
import { rotationMap } from '@as/world/rotation.js';

/**
 * Библиотека карт: встроенные и свои в одном списке.
 *
 * Встроенные лежат файлами в `assets/maps` и правке из игры не подлежат —
 * на них держатся эталоны тестов. Своя карта заводится копией встроенной или
 * с чистого листа, живёт в `localStorage` и уходит из браузера файлом того же
 * формата: обмен картой — это обмен тем же JSON, что лежит в репозитории.
 *
 * Режим спрашивает карту ровно здесь, одной функцией `mapFor`. Поэтому чтобы
 * матч пошёл на другой карте, менять нужно не режим и не `main.js`, а только
 * запись в профиле.
 */

const KEY = 'azurestars.maps';

/** id → { id, map, mode, builtin }. Порядок вставки: сперва встроенные. */
const library = new Map();

/* ---------- хранилище ---------- */

function readStore() {
  try {
    const raw = storage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data && data.maps ? data.maps : {};
  } catch {
    return {};   // приватный режим или битая запись — просто нет своих карт
  }
}

function writeStore(maps) {
  try { storage.setItem(KEY, JSON.stringify({ version: 1, maps })); }
  catch { return false; }
  return true;
}

/* ---------- загрузка ---------- */

export async function loadLibrary(onProgress) {
  /* Карты просятся все разом, а отчёт идёт по мере прихода: по одной они
     шли бы в два десятка раз дольше, чем того требует сеть. Библиотека
     заполняется в порядке BUILTIN, а не прихода: defaultFor берёт первую. */
  let done = 0;
  const maps = await Promise.all(BUILTIN.map(async (b) => {
    const map = await loadMap(b.url);
    onProgress?.(++done, BUILTIN.length);
    return map;
  }));
  BUILTIN.forEach((b, i) => library.set(b.id, { id: b.id, map: maps[i], mode: b.mode, builtin: true }));
  /* Своя карта, испорченная руками в консоли, не должна ронять запуск игры:
     пропускаем её и играем на остальных. */
  const store = readStore();
  for (const id of Object.keys(store)) {
    try {
      const json = store[id];
      library.set(id, { id, map: new TileMap(json), mode: json.mode || null, builtin: false });
    } catch { /* пропала одна карта, а не игра */ }
  }
  return library;
}

/* ---------- выбор ---------- */

export function entry(id) { return library.get(id) || null; }

export function listAll() { return [...library.values()]; }

/** Карты, годные режиму: свои без пометки режима показываем везде. */
export function listFor(mode) {
  mode = mapMode(mode);
  return listAll().filter((e) => e.mode === mode || (!e.builtin && !e.mode));
}

/** Первая встроенная карта режима — запас, если ротации нечего предложить. */
export function defaultFor(mode) {
  mode = mapMode(mode);
  return listAll().find((e) => e.builtin && e.mode === mode) || listAll()[0];
}

/** Встроенная карта режима, что сейчас стоит в ротации (world/rotation.js). */
export function rotationFor(mode, now = Date.now()) {
  return library.get(rotationMap(mapMode(mode), now)) || defaultFor(mode);
}

/**
 * Карта, на которой пойдёт матч: выбранная в профиле или та, что сейчас
 * в ротации. Пустой выбор — это и есть «по ротации»: так одиночный бой
 * идёт на той же карте, что и комнаты на сервере.
 *
 * Выбранная проверяется на пригодность режиму. Своя карта попадает сюда не
 * только из редактора, который за этим следит, но и файлом от кого угодно —
 * а режим, которому некуда ставить бойцов, ломается уже в расстановке.
 * Поэтому негодная карта молча уступает место ротации: играть важнее,
 * чем настоять на выборе.
 */
export function mapFor(mode) {
  mode = mapMode(mode);
  const picked = library.get(Profile.mapId(mode));
  if (picked && validateMap(picked.map, mode).playable) return picked.map;
  return rotationFor(mode).map;
}

/* ---------- правка ---------- */

/**
 * Свободный id из имени. Только латиница и цифры: id уходит в имя файла при
 * выгрузке, а кириллица там оборачивается в проценты на каждой второй системе.
 * Имя из одной кириллицы даёт `my_map`, `my_map_2` и так далее — и это честно:
 * человеку показывается название карты, а не её id.
 */
function makeId(name) {
  const base = 'my_' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'map');
  let id = base;
  for (let n = 2; library.has(id); n++) id = base + '_' + n;
  return id;
}

/**
 * Кладёт карту в библиотеку и в хранилище. `id` пустой — карта новая.
 * Возвращает запись; `saved: false` значит, что в браузере не нашлось места
 * или он запретил запись, и карта живёт только до перезагрузки.
 */
export function saveMap(map, { id = '', mode = null } = {}) {
  const json = mapToJson(map);
  if (mode) json.mode = mode;
  const key = id && !library.get(id)?.builtin ? id : makeId(map.name);
  const store = readStore();
  store[key] = json;
  const saved = writeStore(store);
  const rec = { id: key, map, mode: json.mode || null, builtin: false, saved };
  library.set(key, rec);
  return rec;
}

export function removeMap(id) {
  const rec = library.get(id);
  if (!rec || rec.builtin) return false;
  library.delete(id);
  const store = readStore();
  delete store[id];
  writeStore(store);
  /* Карта, выбранная в профиле, только что исчезла — забываем выбор, иначе
     режим будет искать её при каждом запуске. */
  for (const e of BUILTIN) if (Profile.mapId(e.mode) === id) Profile.setMapId(e.mode, '');
  return true;
}

/** Копия карты — с неё начинается правка встроенной. */
export function duplicate(id, name) {
  const rec = library.get(id);
  if (!rec) return null;
  const json = mapToJson(rec.map);
  json.name = name || (rec.map.name + ' (копия)');
  const copy = new TileMap(json);
  return saveMap(copy, { mode: rec.mode });
}

/* ---------- обмен файлом ---------- */

/** Независимая копия карты — с неё работает редактор, чтобы правка не уезжала
    в библиотеку раньше, чем человек нажал «сохранить». */
export function copyMap(map, name) {
  const json = mapToJson(map);
  if (name) json.name = name;
  return new TileMap(json);
}

export function toText(map, mode = null) {
  const json = mapToJson(map);
  if (mode) json.mode = mode;
  return JSON.stringify(json, null, 2);
}

/** Скачивание файла. Имя — латиницей, чтобы не зависеть от файловой системы. */
export function download(map, mode = null) {
  const blob = new Blob([toText(map, mode)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = makeId(map.name).replace(/^my_/, '') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Разбор принесённого файла. Бросает с человеческим текстом, а не с SyntaxError. */
export function fromText(text) {
  let json;
  try { json = JSON.parse(text); }
  catch { throw new Error('Это не JSON'); }
  return new TileMap(json);   // что не так с картой, скажет её собственная проверка
}
