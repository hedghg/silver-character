import { HERO_LIST } from '@as/heroes/index.js';
import { CATS, ROOMS } from '@as/drills/rooms.js';
import { drillMap } from '@as/drills/maps.js';
import { drillResult } from '@as/modes/drill.js';
import { Replay } from '@as/core/replay.js';
import { Sfx } from '@as/core/audio.js';

/**
 * Список комнат (`__rooms()` в консоли, только в отладке).
 *
 * Запись здесь одна на весь сеанс: открыл список — она пошла, прошёл сколько
 * хотел комнат — «СОХРАНИТЬ» отдаёт один файл. Возврат в список запись
 * не рвёт, а каждая комната ложится в файл отдельным сегментом с метой `room`.
 * Иначе после каждой комнаты пришлось бы нажимать кнопку и ловить файл,
 * и до конца списка не дошёл бы никто.
 *
 * Список не обещает порядка и ничего не засчитывает: прошёл комнату или нет,
 * записи всё равно нужны обе, и «провалил» — такие же данные, как «прошёл».
 */

const TAKEN = new Map();        // id комнаты → сколько раз сыграна и чем кончилась последняя
let root = null;
let hero = null;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function closeRooms() {
  if (!root) return;
  root.remove();
  root = null;
}

/**
 * Открыть список. `menu` — чтобы запускать бой и возвращать лобби под список,
 * `heroId` — боец, которым играем по умолчанию: комнаты не привязаны к классу,
 * а как человек играет разными бойцами — тоже данные.
 */
export function openRooms(menu, heroId) {
  closeRooms();
  hero = heroId;
  if (!Replay.active) Replay.toggle();

  root = el('div', 'rooms');
  const head = el('header', 'rooms-head');
  head.appendChild(el('b', null, 'КОМНАТЫ'));

  const pick = el('select');
  for (const h of HERO_LIST) {
    pick.appendChild(new Option(h.name + ' · ' + h.cls + ' · дальность ' + (h.stats.range / 48).toFixed(1), h.id));
  }
  pick.value = hero;
  pick.onchange = () => { hero = pick.value; };

  const status = el('span', 'rooms-status');
  const paintStatus = () => {
    status.textContent = Replay.active
      ? 'запись идёт · матчей ' + Replay.matches + ' · пройдено комнат ' + [...TAKEN.values()].reduce((a, r) => a + r.n, 0)
      : 'запись не идёт';
  };
  paintStatus();

  const save = el('button', 'rooms-btn rooms-btn--go', 'СОХРАНИТЬ ЗАПИСЬ');
  save.onclick = () => {
    if (Replay.active) Replay.toggle();      // выключение и есть скачивание файла
    paintStatus();
  };
  const close = el('button', 'rooms-btn', 'ЗАКРЫТЬ');
  close.onclick = () => { closeRooms(); menu.home(); };
  head.append(pick, status, save, close);

  const body = el('div', 'rooms-body');
  const intro = el('p', 'rooms-intro',
    'Выбери комнату и сыграй как обычно: запись идёт сама. Esc — выйти из комнаты. ' +
    'Файл сохрани кнопкой сверху и пришли на разбор.');
  body.appendChild(intro);

  for (const cat of CATS) {
    const sec = el('section', 'rooms-cat');
    sec.appendChild(el('h3', null, cat.title));
    sec.appendChild(el('p', 'rooms-note', cat.note));
    const grid = el('div', 'rooms-grid');
    for (const room of ROOMS.filter((r) => r.cat === cat.id)) grid.appendChild(card(room, menu, paintStatus));
    sec.appendChild(grid);
    body.appendChild(sec);
  }

  root.append(head, body);
  document.body.appendChild(root);
}

function card(room, menu, repaint) {
  const c = el('button', 'rooms-card');
  c.appendChild(el('b', null, room.title));
  c.appendChild(el('span', null, room.brief));
  const done = TAKEN.get(room.id);
  if (done) {
    c.classList.add(done.win ? 'is-won' : 'is-lost');
    c.appendChild(el('i', null, (done.win ? 'пройдена' : 'не пройдена') + ' · раз: ' + done.n));
  }
  c.onclick = () => {
    Sfx.tap();
    play(room, menu, repaint);
  };
  return c;
}

function play(room, menu, repaint) {
  closeRooms();
  drillResult.last = null;
  menu.play('drill', hero, {
    map: drillMap(room.map),
    room,
    onEnd: () => {
      const res = drillResult.last;
      const prev = TAKEN.get(room.id);
      // брошенная по Esc комната тоже данные, но проходом не считается
      if (res) TAKEN.set(room.id, { n: (prev?.n || 0) + 1, win: res.win });
      Sfx.music('menu');
      menu.home();
      openRooms(menu, hero);
      repaint?.();
      if (res) flash(res.title + ' · ' + res.text);
    },
  });
}

/** Итог прошедшей комнаты — строкой сверху списка, чтобы не прятать его за диалогом. */
function flash(text) {
  if (!root) return;
  const n = el('div', 'rooms-flash', text);
  root.querySelector('.rooms-body')?.prepend(n);
}
