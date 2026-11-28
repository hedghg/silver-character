/**
 * Панель «Команда» — по референсу Brawl Stars (Team Up): выезжает справа
 * по «+» на главном. Сверху команды друзей — в них можно попроситься,
 * ниже друзья в игре — их можно позвать, внизу «Создать» и «Войти по коду».
 * Быстрой игры, «Поделиться» и глаза-наблюдателя из референса нет нарочно:
 * следить за чужим боем игра не даёт.
 *
 * Здесь же окна «Приглашение в команду» и «Просьба в команду» — по второму
 * референсу: кто зовёт, его трофеи, «Отклонить» и «Принять» и «Не звать
 * 10 минут». Приходят они по сокету (server/team.js) в любой момент; пока
 * идёт бой, ждут конца, а старые сами гаснут: через минуту приглашение
 * уже ничего не значит.
 *
 * Состояние комнаты — в ui/netroom.js, отсюда только просьбы к нему.
 */
import { avatar } from '@as/ui/friends.js';
import { codeInput } from '@as/ui/netroom.js';
import { ROOM_LIMIT } from '@as/net/protocol.js';
import { iconEl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';

/* Сколько окно приглашения ждёт ответа, прежде чем погаснуть само. */
const INVITE_TTL = 60 * 1000;
/* «Не звать» — на столько: как у референса. */
const MUTE_MS = 10 * 60 * 1000;
/* Уход панели — столько же, сколько переход в game.css. */
const LEAVE_MS = 320;

const node = (tag, cls = '', text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

function button(text, cls, fn) {
  const b = node('button', 'btn ' + cls, text);
  b.type = 'button';
  b.onclick = () => { Sfx.tap(); fn(b); };
  return b;
}

function trophies(n, size = 20) {
  const t = node('span', 'tu-troph');
  t.append(iconEl('trophy', size), node('b', '', String(n | 0)));
  return t;
}

const STATE_TEXT = { online: 'В сети', room: 'В команде', battle: 'В бою' };

/**
 * `net` — комната (ui/netroom.js), `go(name)` — переход меню, `stage` —
 * куда класть панель и окна.
 */
export function makeTeam({ net, go, stage }) {
  let layer = null;       // открытая панель
  let data = null;        // последний ответ сервера: {friends, rooms}
  const asked = new Set();    // к кому уже попросились — кнопка ждёт ответа
  const invited = new Set();  // кого уже позвали
  const muted = new Map();    // тег → до какого времени не звать
  const queue = [];           // окна, дождавшиеся конца боя
  let shown = null;           // открытое окно приглашения
  let code = null;            // поле кода открыто: набранное; null — закрыто
  /* Вошли по коду или попросились сами: как придёт другая комната, чем
     была, — панель закрывается. Хранит код прежней ('' — не было); null —
     не входим. */
  let joining = null;

  const inMenu = () => [...stage.querySelectorAll(':scope > .screen')].some((s) => !s.classList.contains('hidden'));

  /* ---- панель ---- */

  function open() {
    if (layer) return;
    data = null;
    code = null;
    joining = null;
    asked.clear();
    invited.clear();
    layer = node('div', 'tu');
    const scrim = node('div', 'tu-scrim');
    const panel = node('section', 'tu-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Команда');
    layer.append(scrim, panel);
    scrim.onclick = close;
    layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    stage.append(layer);
    paint();
    requestAnimationFrame(() => requestAnimationFrame(() => layer?.classList.add('open')));
    net.online();
    net.askTeam();
  }

  function close() {
    if (!layer) return;
    const old = layer;
    layer = null;
    old.classList.remove('open');
    setTimeout(() => old.remove(), LEAVE_MS);
  }

  function paint() {
    if (!layer) return;
    const panel = layer.querySelector('.tu-panel');
    const y = panel.querySelector('.tu-body')?.scrollTop || 0;

    const head = node('div', 'tu-head');
    head.append(node('h2', '', 'КОМАНДА'));
    const x = button('✕', 'btn--red tu-close', close);
    x.setAttribute('aria-label', 'Закрыть');
    head.append(x);

    const body = node('div', 'tu-body');
    const room = net.room;
    if (room) body.append(ownRoom(room));

    if (!data) body.append(node('p', 'tu-empty', net.linked ? 'Загружаем…' : 'Подключаемся к серверу…'));
    else {
      if (data.rooms.length) {
        body.append(node('div', 'tu-section', 'КОМАНДЫ ДРУЗЕЙ'));
        data.rooms.forEach((r, i) => body.append(roomRow(r, i)));
      }
      body.append(node('div', 'tu-section', 'ДРУЗЬЯ'));
      if (!data.friends.length) {
        const empty = node('div', 'tu-empty');
        empty.append(node('p', '', 'Никого из друзей сейчас нет в игре.'));
        empty.append(button('К ДРУЗЬЯМ', 'btn--small', () => { close(); go('friends'); }));
        body.append(empty);
      }
      data.friends.forEach((f, i) => body.append(friendRow(f, i)));
    }

    const say = node('div', 'tu-say', net.say || '');

    const foot = node('div', 'tu-foot');
    if (code === null) {
      const pair = node('div', 'tu-foot-pair');
      pair.append(
        button('СОЗДАТЬ', 'btn--gold', () => { net.make(); close(); }),
        button('ВОЙТИ ПО КОДУ', '', () => { code = ''; paint(); layer?.querySelector('.tu-code input')?.focus(); }),
      );
      foot.append(pair);
    } else {
      /* Поле переживает перерисовку панели: строка «нет такой комнаты»
         приходит, пока человек ещё правит код. */
      const row = node('div', 'tu-code');
      const enter = (v) => { joining = net.room?.code || ''; net.join(v); };
      const input = codeInput(enter);
      input.value = code;
      input.addEventListener('input', () => { code = input.value; });
      row.append(input,
        button('ВОЙТИ', 'btn--green', () => enter(input.value)),
        button('✕', 'tu-code-x', () => { code = null; paint(); }));
      foot.append(row);
    }

    panel.replaceChildren(head, body, say, foot);
    body.scrollTop = y;
  }

  /* Своя команда — строкой сверху: код, стороны и выход. */
  function ownRoom(room) {
    const box = node('div', 'tu-own');
    const text = node('div', 'tu-own-text');
    text.append(node('small', '', `ТВОЯ КОМАНДА · ${room.people.length} ИЗ ${ROOM_LIMIT}`), node('b', '', room.code));
    box.append(text,
      button('СТОРОНЫ', 'btn--small', () => { close(); go('net'); }),
      button('ВЫЙТИ', 'btn--small btn--red', () => { net.leave(); paint(); }));
    return box;
  }

  function member(p) {
    const m = node('div', 'tu-member');
    const who = node('div', 'tu-who');
    who.append(node('b', '', p.name), trophies(p.trophies, 16));
    m.append(avatar(p.avatar, 40, 'tu-avatar'), who);
    return m;
  }

  function roomRow(r, i) {
    const row = node('div', 'tu-row tu-row--room');
    row.style.setProperty('--i', i);
    const people = node('div', 'tu-people');
    for (const p of r.people) people.append(member(p));
    let b;
    if (r.playing) b = node('span', 'tu-state', 'В БОЮ');
    else if (r.full) b = node('span', 'tu-state', 'ПОЛНАЯ');
    else if (asked.has(r.via)) b = node('span', 'tu-state tu-state--wait', 'ЖДЁМ ОТВЕТА');
    else b = button('ПОПРОСИТЬСЯ', 'btn--green tu-act', () => { asked.add(r.via); joining = net.room?.code || ''; net.askIn(r.via); paint(); });
    row.append(people, b);
    return row;
  }

  function friendRow(f, i) {
    const row = node('div', 'tu-row');
    row.style.setProperty('--i', i);
    const who = node('div', 'tu-who');
    who.append(node('b', '', f.name), trophies(f.totalTrophies, 16));
    const state = node('span', 'tu-status tu-status--' + f.state, STATE_TEXT[f.state] || '');
    let b;
    if (f.state === 'battle') b = node('span', 'tu-state', 'В БОЮ');
    else if (invited.has(f.tag)) b = node('span', 'tu-state tu-state--wait', 'ПРИГЛАШЁН');
    else b = button('ПРИГЛАСИТЬ', 'btn--green tu-act', () => { invited.add(f.tag); net.invite(f.tag); paint(); });
    row.append(avatar(f.avatar, 46, 'tu-avatar'), who, state, b);
    return row;
  }

  /* ---- окна приглашения и просьбы ---- */

  function offer(kind, msg) {
    const from = msg.from || {};
    if ((muted.get(from.tag) || 0) > Date.now()) {
      if (kind === 'invite') net.nay(from.tag);
      else net.answer(from.tag, false);
      return;
    }
    queue.push({ kind, msg, at: Date.now() });
    pump();
  }

  /* Показать следующее окно, если сейчас меню и окна нет. Протухшие
     (дольше минуты) выбрасываются молча. */
  function pump() {
    if (shown || !inMenu()) return;
    while (queue.length && Date.now() - queue[0].at > INVITE_TTL) queue.shift();
    const next = queue.shift();
    if (next) showOffer(next);
  }

  function showOffer({ kind, msg, at }) {
    const from = msg.from || {};
    const invite = kind === 'invite';
    const box = node('div', 'ti');
    const panel = node('section', 'ti-panel');
    panel.setAttribute('role', 'alertdialog');
    panel.append(node('h2', 'ti-head', invite ? 'ПРИГЛАШЕНИЕ В КОМАНДУ' : 'ПРОСЬБА В КОМАНДУ'));
    panel.append(node('p', 'ti-text', invite ? `${from.name} хочет играть с тобой!` : `${from.name} просится в твою команду!`));
    const card = node('div', 'ti-card');
    const who = node('div', 'ti-who');
    who.append(node('b', '', from.name || 'ИГРОК'), trophies(from.totalTrophies, 28));
    card.append(avatar(from.avatar, 76, 'ti-avatar'), who);
    panel.append(card);

    const done = (after) => {
      clearTimeout(timer);
      box.classList.add('out');
      setTimeout(() => { box.remove(); shown = null; after?.(); pump(); }, 220);
    };
    const no = () => { if (invite) net.nay(from.tag); else net.answer(from.tag, false); };
    const pair = node('div', 'ti-pair');
    pair.append(
      button('ОТКЛОНИТЬ', 'btn--red', () => done(no)),
      button('ПРИНЯТЬ', 'btn--green', () => done(() => {
        if (invite) { net.join(msg.code); go('home'); } else net.answer(from.tag, true);
      })),
    );
    panel.append(pair);
    const mute = node('button', 'ti-mute');
    mute.type = 'button';
    mute.append(node('b', '', invite ? `Не звать от ${from.name}` : `Не принимать просьбы ${from.name}`), node('span', '', 'следующие 10 минут'));
    mute.onclick = () => { Sfx.tap(); muted.set(from.tag, Date.now() + MUTE_MS); done(no); };
    panel.append(mute);
    box.append(panel);
    stage.append(box);
    shown = box;
    Sfx.tap();
    /* Не ответил за минуту — окно гаснет само, без отказа: звавший
       и так увидит, что никто не пришёл. */
    const timer = setTimeout(() => done(), Math.max(1000, INVITE_TTL - (Date.now() - at)));
    requestAnimationFrame(() => box.classList.add('open'));
    pair.lastChild.focus();
  }

  return {
    open,
    /** Пришло по сокету про друзей: панель, приглашение или просьба. */
    social(msg) {
      if (msg.t === 'team') { data = { friends: msg.friends, rooms: msg.rooms }; paint(); return; }
      if (msg.t === 'invite') offer('invite', msg);
      if (msg.t === 'ask') offer('ask', msg);
    },
    /** Комната или строка поменялись — панель показывает и то и другое. */
    roomChanged() {
      if (joining !== null && net.room && net.room.code !== joining) {
        joining = null;
        close();
        go('home');
        return;
      }
      const input = layer?.querySelector('.tu-code input');
      const focused = input && document.activeElement === input;
      paint();
      if (focused) layer.querySelector('.tu-code input')?.focus();
    },
    /** Меню снова на экране: показать приглашения, дождавшиеся конца боя. */
    shown() { pump(); },
  };
}
