import { TileMap } from '@as/world/tilemap.js';

/**
 * Документ редактора: та же `TileMap`, что крутится в бою, плюс имя, режим и
 * стопка отмен. Отдельного представления карты для правки нет нарочно —
 * иначе пришлось бы держать два кода, которые обязаны совпадать, и они бы
 * рано или поздно разошлись. Правим ровно то, во что потом играем.
 *
 * Отмена хранит снимки целиком, а не список действий. Карта 48×48 — это
 * 2 КБ на снимок; сорока шагов хватает на любую правку, а код обратного
 * действия для каждого инструмента не нужен вовсе.
 */
const LIMIT = 40;

export function makeDoc(map, { id = '', mode = null } = {}) {
  /* Карта без id ещё нигде не лежит, и «сохранено» про неё — неправда:
     закроешь — и её не станет. Поэтому новая считается несохранённой сразу. */
  return { map, id, mode: mode || map.mode || null, undo: [], redo: [], saved: !!id };
}

function snapshot(map) {
  return {
    tiles: map.tiles.slice(), marks: [...map.markAt], looks: [...map.lookAt],
    w: map.w, h: map.h, name: map.name, theme: map.theme,
  };
}

function restore(doc, snap) {
  const map = doc.map;
  /* Размер мог поменяться — тогда карту пересобираем целиком, иначе хватает
     переписать содержимое: так не рвутся ссылки на карту у того, кто её держит. */
  if (snap.w !== map.w || snap.h !== map.h) {
    doc.map = new TileMap({ name: snap.name, tileSize: map.ts, w: snap.w, h: snap.h,
      theme: snap.theme,
      rows: Array.from({ length: snap.h }, () => '.'.repeat(snap.w)) });
    doc.map.tiles.set(snap.tiles);
    doc.map.markAt = new Map(snap.marks);
    doc.map.lookAt = new Map(snap.looks);
    doc.map.mode = doc.mode;
    doc.map.resetCrates();
    doc.map.version++;
    return;
  }
  map.tiles.set(snap.tiles);
  map.markAt = new Map(snap.marks);
  map.lookAt = new Map(snap.looks);
  map.name = snap.name;
  map.theme = snap.theme;
  map.resetCrates();
  map.version++;
}

/** Зовётся перед изменением, а не после: снимок — это «как было». */
export function mark(doc) {
  doc.undo.push(snapshot(doc.map));
  if (doc.undo.length > LIMIT) doc.undo.shift();
  doc.redo.length = 0;
  doc.saved = false;
}

export function undo(doc) {
  if (!doc.undo.length) return false;
  doc.redo.push(snapshot(doc.map));
  restore(doc, doc.undo.pop());
  doc.saved = false;
  return true;
}

export function redo(doc) {
  if (!doc.redo.length) return false;
  doc.undo.push(snapshot(doc.map));
  restore(doc, doc.redo.pop());
  doc.saved = false;
  return true;
}
