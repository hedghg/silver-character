import { Sfx } from '@as/core/audio.js';
import { iconEl } from '@as/ui/icons.js';
import { saveMap, copyMap } from '@as/ui/maps.js';
import { mapSize } from '@as/ui/mapthumb.js';
import { brushes, applyBrush, brushColor, brushName, BRUSHES } from '@as/ui/editor/palette.js';
import { TOOLS, shapeCells, floodCells } from '@as/ui/editor/tools.js';
import { MIRRORS, mirrorsOf } from '@as/ui/editor/mirror.js';
import { resizeMap, clampSize, ANCHORS, MIN_W, MIN_H, MAX_SIDE } from '@as/ui/editor/resize.js';
import { validateMap, NEEDS } from '@as/ui/editor/validate.js';
import { OVERLAYS } from '@as/ui/editor/overlay.js';
import { makeDoc, mark, undo, redo } from '@as/ui/editor/state.js';
import { EditView } from '@as/ui/editor/view.js';
import { drawEditor } from '@as/ui/editor/render.js';
import { TIER, isDev } from '@as/ui/editor/tier.js';
import { TERRAIN_LIST } from '@as/render/terrain.js';

/**
 * Редактор карт: холст во весь экран, палитра слева, строка состояния снизу.
 *
 * Всё, что редактор умеет, он делает над обычной `TileMap` — той же самой,
 * которая потом уедет в матч. Ни промежуточного формата, ни «схемы карты»,
 * которую надо во что-то превращать, здесь нет.
 *
 * Кисти берутся из `palette.js` и зависят от уровня (`tier.js`): игроку нужны
 * блоки и точки появления, разработчику — ещё и пометки режимов.
 */
const SIZES = [1, 3, 5];

/* Подпись в строке состояния: живёт пару секунд и гаснет. Ею же меряется
   «ещё раз, чтобы выйти» — предупреждение и окно на ответ это одно и то же. */
let flashT = 0, flashText = '';
function flash(text) { flashText = text; flashT = 3; }

let root = null, canvas = null, ctx = null;
let doc = null;
const view = new EditView();
let brush = brushes()[1];        // стена: с неё начинается любая арена
let tool = TOOLS[0];
let mirror = 'off';
let size = 1;
let hover = null;
let frameOn = false;
let overlay = 'none';
/* Проверка считается не каждый кадр, а когда карта менялась: `map.version`
   растёт от любой правки, и этого достаточно, чтобы не пересчитывать зря. */
let check = null, checkedAt = -1;
let painting = false, panning = false, lastCell = null, lastPtr = null;
/* Фигура, которую сейчас тянут: от какой клетки и до какой. Пока тянут, на
   карту ничего не кладётся — только рисуется предпросмотр. */
let pending = null;
let onExit = () => {};
let onTest = null;
let alive = false;
let dpr = 1;
const el = {};

/* ---------- вход и выход ---------- */

export function openEditor(opts) {
  doc = makeDoc(opts.map, { id: opts.id, mode: opts.mode });
  onExit = opts.onExit || (() => {});
  onTest = opts.onTest || null;
  /* Проверку считаем заново: версии карт между собой не сравнимы, и у свежей
     карты она вполне может совпасть с версией той, что правили до неё. */
  checkedAt = -1;
  pending = null;
  if (!root) build();
  root.classList.remove('hidden');
  alive = true;
  buildPalette();
  resize();
  view.fit(doc.map, canvas.clientWidth, canvas.clientHeight);
  el.name.value = doc.map.name;
  addEventListener('keydown', onKey);
  addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

/**
 * Выход. Несохранённую карту молча терять нельзя, но и модальное окно ради
 * этого заводить незачем: первое нажатие предупреждает, второе выпускает.
 * Предупреждение живёт ровно столько, сколько висит подпись в строке снизу.
 */
function close() {
  if (!doc.saved && flashT <= 0) {
    flash('ПРАВКИ НЕ СОХРАНЕНЫ — ЕЩЁ РАЗ, ЧТОБЫ ВЫЙТИ БЕЗ НИХ');
    return;
  }
  suspend();
  onExit();
}

/**
 * Прогон карты. Уходим из редактора, не закрывая его: документ, камера и
 * стопка отмен остаются на месте, и `Esc` из боя возвращает ровно туда, где
 * бросили. В матч карта уезжает копией — в бою ломаются ящики и сносятся
 * стены, и эти следы не должны попасть в то, что потом сохранят.
 */
function test(watch) {
  if (!onTest) return;
  if (check && !check.playable) {
    flash('НЕ ХВАТАЕТ ТОЧЕК ПОЯВЛЕНИЯ — БОЙЦОВ НЕКУДА СТАВИТЬ');
    return;
  }
  suspend();
  onTest({
    map: copyMap(doc.map),
    mode: doc.mode,
    watch,
    onEnd: resume,
  });
}

/** Спрятать редактор, не разбирая его. */
function suspend() {
  alive = false;
  removeEventListener('keydown', onKey);
  removeEventListener('resize', resize);
  root.classList.add('hidden');
}

function resume() {
  root.classList.remove('hidden');
  alive = true;
  resize();
  addEventListener('keydown', onKey);
  addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

/* ---------- разметка ---------- */

function build() {
  root = document.getElementById('s-editor');
  root.innerHTML =
    '<div class="ed">' +
      '<div class="ed-top">' +
        '<button class="btn btn--ghost btn--icon" data-a="exit"></button>' +
        '<input class="ed-name" maxlength="28">' +
        '<span class="ed-spacer"></span>' +
        '<button class="btn btn--ghost btn--small" data-a="undo">ОТМЕНА</button>' +
        '<button class="btn btn--ghost btn--small" data-a="redo">ВЕРНУТЬ</button>' +
        '<button class="btn btn--ghost btn--small" data-a="fit">ВПИСАТЬ</button>' +
        '<button class="btn btn--ghost btn--small" data-a="size">РАЗМЕР</button>' +
        '<button class="btn btn--ghost btn--small" data-a="frame">КАДР</button>' +
        '<button class="btn btn--ghost btn--small" data-a="check">ПРОВЕРКА</button>' +
        '<button class="btn btn--green btn--small" data-a="watch">СМОТРЕТЬ</button>' +
        '<button class="btn btn--green btn--small" data-a="play">В БОЙ</button>' +
        '<button class="btn btn--gold btn--small" data-a="save">СОХРАНИТЬ</button>' +
      '</div>' +
      '<div class="ed-main">' +
        '<div class="ed-tools"></div>' +
        '<canvas class="ed-canvas"></canvas>' +
        '<div class="ed-check"></div>' +
        '<div class="ed-size hidden"></div>' +
      '</div>' +
      '<div class="ed-status"></div>' +
    '</div>';

  el.name = root.querySelector('.ed-name');
  el.tools = root.querySelector('.ed-tools');
  el.status = root.querySelector('.ed-status');
  el.size = root.querySelector('.ed-size');
  el.check = root.querySelector('.ed-check');
  canvas = root.querySelector('.ed-canvas');
  ctx = canvas.getContext('2d');

  root.querySelector('[data-a="exit"]').appendChild(iconEl('back', 24));
  const act = {
    exit: () => close(),
    undo: () => step(undo),
    redo: () => step(redo),
    fit: () => view.fit(doc.map, canvas.clientWidth, canvas.clientHeight),
    frame: () => { frameOn = !frameOn; },
    size: () => toggleSizeBox(),
    check: () => el.check.classList.toggle('hidden'),
    play: () => test(false),
    watch: () => test(true),
    save: () => save(),
  };
  for (const b of root.querySelectorAll('[data-a]')) {
    b.onclick = () => { Sfx.tap(); act[b.dataset.a](); };
  }
  el.name.onchange = () => { doc.map.name = el.name.value.trim() || 'Без имени'; doc.saved = false; };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', () => { hover = null; onUp(); });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

/**
 * Шаг отмены или возврата. Панель после него пересобирается: снимок хранит
 * и тему, а значит шагом назад могли смениться и выбранная тема, и цвета
 * образцов в палитре — панель, оставшаяся от прошлого состояния, врала бы
 * о том, что сейчас на карте.
 */
function step(fn) {
  if (fn(doc)) buildPalette();
}

function buildPalette() {
  el.tools.innerHTML = '';

  el.tools.appendChild(group('ИНСТРУМЕНТ', TOOLS.map((t) => rowBtn({
    label: t.name, key: t.key.toUpperCase(), note: t.note, on: t === tool,
    act: () => { tool = t; pending = null; buildPalette(); },
  }))));

  el.tools.appendChild(group('СИММЕТРИЯ', MIRRORS.map((m) => rowBtn({
    label: m.name, note: m.note, on: m.id === mirror,
    act: () => { mirror = m.id; buildPalette(); },
  }))));

  el.tools.appendChild(group('РАЗБОР', OVERLAYS.map((o) => rowBtn({
    label: o.name, note: o.note, on: o.id === overlay,
    act: () => { overlay = o.id; buildPalette(); },
  }))));

  /* Тема — такая же правка карты, как и любая другая: попадает в отмену
     и делает карту несохранённой. Иначе перекрасил, закрыл — и удивился. */
  el.tools.appendChild(group('ТЕМА', TERRAIN_LIST.map((t) => rowBtn({
    label: t.name, note: t.note, on: doc.map.theme === t.id,
    act: () => {
      if (doc.map.theme === t.id) return;
      mark(doc);
      doc.map.theme = t.id;
      doc.map.version++;
      buildPalette();          // образцы блоков перекрашиваются вместе с картой
    },
  }))));

  const box = document.createElement('div');
  box.className = 'ed-group';
  const head = document.createElement('b');
  head.textContent = 'БЛОК';
  box.appendChild(head);
  el.tools.appendChild(box);
  el.blocks = box;

  for (const b of brushes()) {
    const btn = document.createElement('button');
    btn.className = 'ed-brush' + (b === brush ? ' sel' : '');
    btn.dataset.id = b.id;
    btn.title = b.note;
    btn.innerHTML = '<i style="--c:' + brushColor(b, doc.map) + '"></i><span></span><em></em>';
    btn.querySelector('span').textContent = brushName(b, doc.map);
    btn.querySelector('em').textContent = b.key;
    btn.onclick = () => { Sfx.tap(); pick(b); };
    box.appendChild(btn);
  }

  const sizes = document.createElement('div');
  sizes.className = 'ed-sizes';
  for (const s of SIZES) {
    const btn = document.createElement('button');
    btn.className = 'btn btn--ghost btn--small' + (s === size ? ' sel' : '');
    btn.textContent = s + '×' + s;
    btn.onclick = () => { Sfx.tap(); size = s; buildPalette(); };
    sizes.appendChild(btn);
  }
  box.appendChild(sizes);


}

/**
 * Заголовок и кнопки раздела. Инструменты и симметрия идут в два столбца:
 * их много, а панель одна, и блоки не должны уезжать под нижний край.
 */
function group(title, rows, cols = 2) {
  const box = document.createElement('div');
  box.className = 'ed-group';
  const head = document.createElement('b');
  head.textContent = title;
  box.appendChild(head);
  const grid = document.createElement('div');
  grid.className = cols > 1 ? 'ed-cols' : '';
  for (const r of rows) grid.appendChild(r);
  box.appendChild(grid);
  return box;
}

function rowBtn({ label, key = '', note = '', on = false, act }) {
  const b = document.createElement('button');
  b.className = 'ed-brush' + (on ? ' sel' : '');
  b.title = note;
  b.innerHTML = '<span></span>';
  b.querySelector('span').textContent = label;
  // подпись клавиши только там, где клавиша есть: пустой чип читается как ошибка
  if (key) {
    const em = document.createElement('em');
    em.textContent = key;
    b.appendChild(em);
  }
  b.onclick = () => { Sfx.tap(); act(); };
  return b;
}

/* Кнопки всех разделов выглядят одинаково, поэтому подсветку выбранного блока
   ищем только среди блоков: иначе выбор кисти гасил бы выбранный инструмент. */
function pick(b) {
  brush = b;
  for (const btn of el.blocks.querySelectorAll('.ed-brush')) {
    btn.classList.toggle('sel', btn.dataset.id === b.id);
  }
}

/* ---------- ввод ---------- */

function onKey(e) {
  if (!alive) return;
  if (e.target === el.name) return;                 // в поле имени клавиши свои
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    step(e.shiftKey ? redo : undo);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); step(redo); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
  if (e.key === 'Escape') { close(); return; }
  const byKey = brushes().find((b) => b.key === e.key);
  if (byKey) { pick(byKey); return; }
  const byTool = TOOLS.find((t) => t.key === k);
  if (byTool) { tool = byTool; pending = null; buildPalette(); return; }
  if (k === 'm') {                                   // симметрия по кругу
    mirror = MIRRORS[(MIRRORS.findIndex((x) => x.id === mirror) + 1) % MIRRORS.length].id;
    buildPalette();
    return;
  }
  if (e.key === '[') { size = SIZES[Math.max(0, SIZES.indexOf(size) - 1)]; buildPalette(); }
  if (e.key === ']') { size = SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(size) + 1)]; buildPalette(); }
  if (k === 'f') frameOn = !frameOn;
}

function pointer(e) {
  const r = canvas.getBoundingClientRect();
  return { px: e.clientX - r.left, py: e.clientY - r.top };
}

function onDown(e) {
  /* Захват указателя — удобство, а не необходимость: без него мазок обрывается,
     если увести курсор за холст. Не всякое событие его допускает, и падать
     из-за этого редактор не должен. */
  try { canvas.setPointerCapture(e.pointerId); } catch { /* обойдёмся */ }
  const { px, py } = pointer(e);
  lastPtr = { px, py };
  /* Средняя и правая кнопки таскают карту. Правая — потому что мышь с тремя
     кнопками есть не у всех, а таскать нужно постоянно. */
  if (e.button !== 0) { panning = true; return; }

  const cell = view.cellAt(px, py, doc.map, canvas.clientWidth, canvas.clientHeight);

  /* Alt — пипетка поверх любого инструмента. Так кисть меняют, не отрывая
     руки от рисования и не целясь в панель. */
  if (e.altKey || tool.id === 'pick') { pickFrom(cell); return; }

  if (tool.drag) { pending = { from: cell, to: cell }; return; }

  painting = true;
  mark(doc);
  lastCell = null;
  if (tool.id === 'fill') { applyCells(floodCells(doc.map, cell.cx, cell.cy)); return; }
  paintAt(px, py);
}

function onMove(e) {
  const { px, py } = pointer(e);
  hover = view.cellAt(px, py, doc.map, canvas.clientWidth, canvas.clientHeight);
  if (panning && lastPtr) {
    view.pan(px - lastPtr.px, py - lastPtr.py);
    view.clampTo(doc.map);
  } else if (pending) {
    pending.to = hover;
  } else if (painting) {
    paintAt(px, py);
  }
  lastPtr = { px, py };
}

function onUp() {
  /* Фигура ложится на карту только на отпускании: до этого её видно
     предпросмотром, и её ещё можно передумать, не тратя шаг отмены. */
  if (pending) {
    mark(doc);
    applyCells(shapeCells(tool.id, pending.from, pending.to));
    pending = null;
  }
  painting = false; panning = false; lastCell = null;
}

/** Пипетка: какая кисть лежит в клетке. Пометка важнее тайла — она сверху. */
function pickFrom(cell) {
  const m = doc.map;
  if (!m.inside(cell.cx, cell.cy)) return;
  const kind = m.markOf(cell.cx, cell.cy);
  const tile = m.get(cell.cx, cell.cy);
  const look = m.lookOf(cell.cx, cell.cy);
  const found = kind
    ? BRUSHES.find((b) => b.mark === kind)
    : BRUSHES.find((b) => b.tile === tile && (b.look || null) === look);
  if (found && brushes().includes(found)) pick(found);
}

function onWheel(e) {
  e.preventDefault();
  const { px, py } = pointer(e);
  view.zoomAt(px, py, e.deltaY < 0 ? 1.12 : 1 / 1.12, canvas.clientWidth, canvas.clientHeight);
}

/**
 * Мазок. Курсор между кадрами успевает уехать на несколько клеток, поэтому
 * кисть ставится по всей линии от прошлой клетки к нынешней — иначе быстрый
 * росчерк оставляет пунктир.
 */
function paintAt(px, py) {
  const cell = view.cellAt(px, py, doc.map, canvas.clientWidth, canvas.clientHeight);
  const from = lastCell || cell;
  const steps = Math.max(Math.abs(cell.cx - from.cx), Math.abs(cell.cy - from.cy));
  for (let i = 0; i <= steps; i++) {
    const k = steps ? i / steps : 0;
    stamp(Math.round(from.cx + (cell.cx - from.cx) * k), Math.round(from.cy + (cell.cy - from.cy) * k));
  }
  lastCell = cell;
}

function stamp(cx, cy) {
  const half = (size - 1) / 2;
  for (let y = cy - half; y <= cy + half; y++) {
    for (let x = cx - half; x <= cx + half; x++) put(x, y);
  }
}

/** Одна клетка со всеми её отражениями. Через неё проходит любая правка карты. */
function put(cx, cy) {
  for (const p of mirrorsOf(doc.map, cx, cy, mirror)) applyBrush(doc.map, p.cx, p.cy, brush);
}

/** Список клеток от инструмента. Размер кисти к фигурам не применяется:
    у прямоугольника толщина задаётся самим прямоугольником. */
function applyCells(cells) {
  for (const c of cells) put(c.cx, c.cy);
}

/* ---------- проверка ---------- */

/**
 * Список того, что не так с картой, и несколько чисел о ней.
 *
 * Ошибки редактор не запрещает: карту иногда сохраняют на середине работы,
 * и запрет сохранить недоделанное раздражает сильнее, чем испорченный матч.
 * Но молчать о них тоже нельзя — поэтому они всегда на виду, пока открыты.
 */
function paintCheck() {
  if (!check) return;
  const s = check.stats;
  const pc = (k) => Math.round(k * 100) + '%';
  const need = NEEDS[doc.mode];

  el.check.innerHTML = '';
  const head = document.createElement('b');
  head.textContent = check.errors.length ? 'НЕ ГОТОВА К БОЮ'
    : check.warns.length ? 'ИГРАБЕЛЬНА, НО' : 'ГОТОВА К БОЮ';
  head.className = check.errors.length ? 'bad' : check.warns.length ? 'warn' : 'good';
  el.check.appendChild(head);

  if (need) {
    const p = document.createElement('p');
    p.className = 'ed-hint';
    p.textContent = 'Режиму нужно: ' + need.what + '.';
    el.check.appendChild(p);
  }

  for (const [kind, list] of [['bad', check.errors], ['warn', check.warns]]) {
    for (const text of list) {
      const row = document.createElement('div');
      row.className = 'ed-issue ' + kind;
      row.textContent = text;
      el.check.appendChild(row);
    }
  }

  const rows = [
    ['точек появления', s.spawns],
    ['открытого поля', pc(s.open)],
    ['укрытий', pc(s.cover)],
    ['кустов', pc(s.bush)],
    ['частей карты', s.areas],
  ];
  const table = document.createElement('div');
  table.className = 'ed-facts';
  for (const [k, v] of rows) {
    const row = document.createElement('span');
    row.innerHTML = '<i></i><b></b>';
    row.querySelector('i').textContent = k;
    row.querySelector('b').textContent = v;
    table.appendChild(row);
  }
  el.check.appendChild(table);
}

/* ---------- размер карты ---------- */

let anchor = 'mc';

/**
 * Форма размера. Якорь — сетка три на три: он говорит, где остаётся старое
 * содержимое, когда карта растёт или обрезается. Без него любая правка размера
 * сдвигает всё нарисованное, и рисовать приходится заново.
 */
function toggleSizeBox() {
  if (!el.size.classList.contains('hidden')) { el.size.classList.add('hidden'); return; }
  const m = doc.map;
  el.size.innerHTML =
    '<b>РАЗМЕР КАРТЫ</b>' +
    '<div class="ed-size-row">' +
      '<input type="number" class="ed-num" data-f="w"><span>×</span>' +
      '<input type="number" class="ed-num" data-f="h"><span>тайлов</span>' +
    '</div>' +
    '<div class="ed-anchor"></div>' +
    '<p class="ed-hint"></p>' +
    '<div class="ed-size-row">' +
      '<button class="btn btn--gold btn--small" data-f="ok">ПРИМЕНИТЬ</button>' +
      '<button class="btn btn--ghost btn--small" data-f="no">ОТМЕНИТЬ</button>' +
    '</div>';

  const w = el.size.querySelector('[data-f="w"]');
  const h = el.size.querySelector('[data-f="h"]');
  w.value = m.w; h.value = m.h;
  w.min = MIN_W; h.min = MIN_H; w.max = MAX_SIDE; h.max = MAX_SIDE;

  const grid = el.size.querySelector('.ed-anchor');
  for (const row of ANCHORS) {
    for (const id of row) {
      const b = document.createElement('button');
      b.className = 'ed-anchor-cell' + (id === anchor ? ' sel' : '');
      b.onclick = () => {
        anchor = id;
        for (const c of grid.children) c.classList.remove('sel');
        b.classList.add('sel');
      };
      grid.appendChild(b);
    }
  }

  el.size.querySelector('.ed-hint').textContent =
    'Меньше ' + MIN_W + '×' + MIN_H + ' нельзя: столько видно в бою, ' +
    'на карте впритык камере некуда двигаться. Обрезанное пропадёт.';

  el.size.querySelector('[data-f="no"]').onclick = () => { Sfx.tap(); el.size.classList.add('hidden'); };
  el.size.querySelector('[data-f="ok"]').onclick = () => {
    Sfx.tap();
    const want = clampSize(+w.value, +h.value);
    if (want.w !== doc.map.w || want.h !== doc.map.h) {
      mark(doc);
      doc.map = resizeMap(doc.map, want.w, want.h, anchor);
      view.fit(doc.map, canvas.clientWidth, canvas.clientHeight);
      flash('РАЗМЕР: ' + want.w + '×' + want.h);
    }
    el.size.classList.add('hidden');
  };
  el.size.classList.remove('hidden');
}

/* ---------- сохранение ---------- */

function save() {
  doc.map.name = el.name.value.trim() || 'Без имени';
  const rec = saveMap(doc.map, { id: doc.id, mode: doc.mode });
  doc.id = rec.id;
  doc.saved = true;
  /* `saved: false` от библиотеки — это не «не сохранилось у нас», а «браузер
     не дал записать». Молчать об этом нельзя: человек уйдёт и потеряет карту. */
  flash(rec.saved === false ? 'БРАУЗЕР НЕ ДАЛ СОХРАНИТЬ' : 'СОХРАНЕНО');
}

/* ---------- кадр ---------- */

function resize() {
  if (!alive) return;
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
}

function frame(ms) {
  if (!alive) return;
  requestAnimationFrame(frame);
  if (canvas.width !== Math.round(canvas.clientWidth * dpr)) resize();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawEditor(ctx, doc, view, canvas.clientWidth, canvas.clientHeight, ms / 1000, {
    hover, brush, size, frame: frameOn, mirror, overlay,
    busy: painting || panning || !!pending,
    preview: pending ? shapeCells(tool.id, pending.from, pending.to) : null,
  });

  if (doc.map.version !== checkedAt) {
    checkedAt = doc.map.version;
    check = validateMap(doc.map, doc.mode);
    paintCheck();
  }

  if (flashT > 0) flashT -= 1 / 60;
  el.status.textContent = status();
}

function status() {
  const m = doc.map;
  const at = hover && m.inside(hover.cx, hover.cy) ? hover.cx + ', ' + hover.cy : '—';
  return [
    m.name,
    doc.mode ? 'режим: ' + doc.mode : 'без режима',
    isDev() ? 'уровень: ' + TIER : '',
    mapSize(m),
    'точек: ' + m.spawns.length,
    'клетка: ' + at,
    tool.name.toLowerCase() + ': ' + brushName(brush, m) + (tool.id === 'brush' && size > 1 ? ' ' + size + '×' + size : ''),
    mirror === 'off' ? '' : 'симметрия: ' + MIRRORS.find((m) => m.id === mirror).name.toLowerCase(),
    doc.saved ? 'сохранено' : 'есть несохранённые правки',
    flashT > 0 ? '· ' + flashText : '',
  ].filter(Boolean).join('   ·   ');
}
