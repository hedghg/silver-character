/**
 * Комната с друзьями: подключение к серверу матчей, комната по коду,
 * режим, готовность и запуск боя. Сам бой — обычный матч в main.js, только
 * мир в нём живёт снимками сервера (net/client.js).
 *
 * Показывают комнату два места: главный экран (ui/party.js) — друзья
 * рядом со своим бойцом, «в бой» там значит «готов», — и экран комнаты
 * с полным составом по сторонам. Состояние одно, здесь; оба места
 * перерисовываются от `changed`.
 *
 * Соединение открывается при входе в игру, если есть аккаунт, — тихо:
 * через него друзья зовут в команду (server/team.js), и приглашение должно
 * дойти, пока игра открыта. Не вышло — ни строки на экране: игра без
 * сервера — обычная игра, и «нет связи» у того, кто не звал друзей, было
 * бы ложной тревогой. Громко о связи говорят только действия с комнатой.
 * Обрыв — сначала попытка вернуться (net/link.js): сервер держит место
 * в комнате и бойца в бою, и вернувшийся встаёт туда же. Не вышло —
 * понятная фраза, остальная игра работает как была.
 */
import { NetLog } from '@as/net/netlog.js';
import { connect } from '@as/net/link.js';
import { chosenServer, NET_MODES, ROOM_LIMIT, lineupOf } from '@as/net/protocol.js';
import { getHero, HERO_LIST } from '@as/heroes/index.js';
import { MODE_UI } from '@as/ui/modeui.js';
import { Profile } from '@as/ui/profile.js';
import { Sfx } from '@as/core/audio.js';

/**
 * `root` — куда рисовать экран комнаты. `play(go, link)` — бой начался:
 * пора прятать меню и ставить сетевой матч. `search(left)` — все готовы,
 * go придёт через left секунд: пора показать поиск. `lost(text)` — связь оборвалась
 * посреди боя: матч надо снять и вернуть человека в меню. `changed()` —
 * комната или фраза поменялись: главному экрану пора перерисоваться.
 * `bench(on)` — сервер отдал бойца боту за бездействие (on) или это
 * кончилось: пора показать или спрятать окно «ты отошёл». `token()` —
 * токен аккаунта для приветствия. `social(msg)` — пришло про друзей:
 * панель команды (team), приглашение (invite), просьба (ask). `mail(inbox)` —
 * очередь правок аккаунта: в ней награда за сетевой бой (server/rooms.js).
 * `elsewhere()` — аккаунт забрало другое устройство: сервер следом
 * закрывает сокет насовсем (server/team.js). `chat(msg)` — чат команды
 * (server/chat.js): история, новое сообщение, удалённое, отказ.
 */
export function makeNetRoom({ root, play, search = () => {}, lost, changed = () => {}, bench = () => {}, token = () => '', sid = '', social = () => {}, mail = () => {}, elsewhere = () => {}, chat = () => {} }) {
  let link = null;
  let linking = null;       // промис подключения, пока оно идёт
  let room = null;          // последнее сообщение room от сервера
  let say = '';             // строка состояния: ошибка или новость
  let fighting = false;
  let told = '';            // что сервер уже знает о бойце — чтобы не слать то же
  let toldRoster = '';      // и о том, какими бойцами человек располагает
  let picking = false;      // сервер знает, что человек на экране выбора бойца
  /* Ждущие ответа «покажи бойцов»: id человека → как ответить. */
  const peeks = new Map();
  /* Связь вернулась, и сервер вот-вот пришлёт комнату и, если бой идёт, go.
     Значение — был ли человек в бою, когда связь оборвалась: только его
     и надо вернуть в бой. Кто уже смотрел итог, того go туда не тянет. */
  let backing = null;
  /* Бойца ведёт бот: человек отошёл (protocol.js, AFK). Бой идёт дальше,
     а вернуться в него — кнопкой (rejoin). */
  let benched = false;
  /* Идёт бой с ботами: сервер должен знать, чтобы не отдать аккаунт
     другому устройству посреди боя (server/team.js, busy). Помнится здесь
     и повторяется на каждое подключение — сокет мог смениться. */
  let solo = false;
  const unbench = () => { if (benched) { benched = false; bench(false); } };

  /* Что сервер узнаёт о человеке: имя, боец, его облик и прокачка. Облик
     сервер раздаёт остальным — в комнате и в бою. */
  const me = () => {
    const hero = Profile.hero;
    return {
      name: Profile.name, hero, skin: Profile.skin(hero),
      level: Profile.level(hero), star: Profile.starPower(hero), trophies: Profile.trophies(hero),
    };
  };

  /* `quiet` — фоновое подключение при входе в игру: о нём ни строки. */
  function ensureLink(quiet = false) {
    if (link) return Promise.resolve(link);
    if (linking) return linking;
    if (!quiet) {
      say = 'Подключаемся к серверу…';
      paint();
    }
    linking = connect(chosenServer(), { token, sid }).then((l) => {
      link = l;
      linking = null;
      say = '';
      if (solo) l.send({ t: 'busy', on: true });
      l.on('room', (m) => {
        /* Другая комната — другой разговор: историю её чата спросить сразу,
           чтобы открытая панель не показывала прежний. */
        if (m.code !== room?.code) l.send({ t: 'chat' });
        room = m;
        /* Вернулись, а боя уже нет: go не будет, ждать его в замершем
           мире незачем. */
        if (!m.playing) unbench();
        if (backing !== null && !m.playing) {
          if (backing && fighting) { fighting = false; say = 'Бой кончился, пока не было связи'; lost(say); }
          backing = null;
        }
        paint();
      });
      /* Состав с searching придёт следом, но поиск уже идёт: без отметки
         перерисовка до него сочла бы поиск снятым (ui/menu.js). */
      l.on('search', (m) => {
        if (room) room = { ...room, searching: true };
        search(m.left);
      });
      l.on('nope', (m) => { say = m.why; Sfx.tap(); paint(); });
      /* Хозяин исключил: комнаты больше нет, и фраза говорит почему. */
      l.on('kicked', () => { room = null; picking = false; say = 'Тебя исключили из команды'; paint(); });
      l.on('peek', (m) => { peeks.get(m.id)?.(m.heroes); peeks.delete(m.id); });
      l.on('note', (m) => { say = m.text; paint(); });
      for (const t of ['team', 'invite', 'ask']) l.on(t, social);
      for (const t of ['chat', 'say', 'unsay', 'chatno']) l.on(t, chat);
      l.on('mail', (m) => mail(m.inbox));
      l.on('elsewhere', () => elsewhere());
      /* Хозяин пустил по просьбе — входим сами, как по коду. */
      l.on('let', (m) => api.join(m.code));
      l.on('afk', () => {
        if (!fighting) return;
        NetLog.event('afk');
        benched = true;
        bench(true);
      });
      l.on('go', (m) => {
        const skip = backing === false;
        backing = null;
        if (skip) return;
        unbench();
        fighting = true;
        say = '';
        play(m, l);
      });
      l.onlost = (why) => { NetLog.event('lost', { why }); say = why + ' — переподключаемся…'; paint(); };
      l.onback = (kept) => {
        NetLog.event('back', { kept });
        say = kept ? 'Связь восстановлена' : 'Связь восстановлена, но место в комнате не сохранилось';
        if (solo) l.send({ t: 'busy', on: true });
        if (kept) backing = fighting;
        else {
          room = null;
          if (fighting) { fighting = false; lost(say); }
        }
        paint();
      };
      l.onclose = (why) => {
        unbench();
        link = null;
        /* Оборвалась связь, по которой только ждали приглашений, —
           говорить не о чем: в комнате человека не было. */
        say = room || fighting ? why : '';
        room = null;
        backing = null;
        if (fighting) { fighting = false; lost(why); }
        paint();
      };
      paint();
      return l;
    }, (e) => {
      linking = null;
      if (!quiet) say = e.message;
      paint();
      throw e;
    });
    return linking;
  }

  const send = async (msg) => {
    try { (await ensureLink()).send(msg); } catch { /* фраза уже на экране */ }
  };

  /* С чем входишь в комнату, то сервер и знает: дальше sync шлёт только
     перемены. */
  const enter = (msg) => {
    const m = me();
    told = JSON.stringify(m);
    picking = false;
    send({ ...msg, me: m });
    send({ t: 'roster', heroes: roster() }).then(() => { toldRoster = JSON.stringify(roster()); });
  };

  const mine = () => room?.people.find((p) => p.id === link?.id) || null;

  /* Открытые бойцы с трофеями и силой: по ним друзья предлагают бойца
     (server/rooms.js, peek). Закрытых в списке нет — их предлагать нельзя. */
  const roster = () => Object.fromEntries(HERO_LIST.filter((h) => Profile.unlocked(h.id)).map((h) => [h.id, [Profile.trophies(h.id), Profile.level(h.id)]]));
  const tellRoster = (force = false) => {
    const text = JSON.stringify(roster());
    if (!force && text === toldRoster) return;
    toldRoster = text;
    link?.send({ t: 'roster', heroes: JSON.parse(text) });
  };

  /* ---------- экран комнаты ---------- */

  const btn = (text, cls, fn) => {
    const b = document.createElement('button');
    b.className = 'btn ' + cls;
    b.textContent = text;
    b.onclick = () => { Sfx.tap(); fn(); };
    return b;
  };
  const panel = (title, note) => {
    const box = document.createElement('div');
    box.className = 'panel setting';
    const label = document.createElement('span');
    label.className = 'setting-label';
    const txt = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = title;
    const n = document.createElement('div');
    n.className = 'setting-note';
    n.textContent = note;
    txt.append(b, n);
    label.appendChild(txt);
    box.appendChild(label);
    return box;
  };

  function paint() {
    changed();
    root.replaceChildren();
    if (say) {
      const line = document.createElement('div');
      line.className = 'net-say';
      line.textContent = say;
      root.appendChild(line);
    }
    if (!room) { paintDoor(); return; }
    paintRoom();
  }

  /* Не в комнате: создать свою или войти в чужую по коду. */
  function paintDoor() {
    const make = panel('СОЗДАТЬ КОМНАТУ', 'Получишь код из четырёх букв — скажи его друзьям. До ' + ROOM_LIMIT + ' человек: вместе против ботов или друг против друга.');
    make.appendChild(btn('СОЗДАТЬ', 'btn--gold btn--small', api.make));
    root.appendChild(make);

    const join = panel('ВОЙТИ ПО КОДУ', 'Код комнаты друга.');
    const row = document.createElement('span');
    row.className = 'net-join';
    const code = codeInput(api.join);
    row.append(code, btn('ВОЙТИ', 'btn--green btn--small', () => api.join(code.value)));
    join.appendChild(row);
    root.appendChild(join);
  }

  /* В комнате: код, кто пришёл и на какой стороне, режим и готовность. */
  function paintRoom() {
    const head = panel('КОМНАТА ' + room.code, room.playing ? 'Идёт бой.'
      : 'Бой начнётся, когда все нажмут «в бой». Режим может выбрать любой.');
    head.appendChild(btn('ВЫЙТИ', 'btn--small', api.leave));
    root.appendChild(head);

    /* Стороны — глазами своего экрана: своя всегда первая и называется
       «твоя команда», как и в бою своя всегда синяя (Game.side). Какой
       стороне какая команда мира достанется, решает сервер. Сколько сторон
       и мест, решает режим (lineupOf): в одиночном столкновении сторона одна
       на всех — там каждый сам за себя. */
    const { sides: count, seats } = lineupOf(room.mode);
    const mySide = mine()?.side ?? 0;
    const order = [mySide, ...Array.from({ length: count }, (_, i) => i).filter((i) => i !== mySide)];
    const sides = document.createElement('div');
    sides.className = 'net-sides' + (count > 2 ? ' net-sides--pairs' : '');
    order.forEach((side, n) => {
      const list = document.createElement('div');
      list.className = 'panel net-people' + (side === mySide && count > 1 ? ' is-mine' : '');
      const head = document.createElement('div');
      head.className = 'net-side-head';
      head.textContent = sideName(count, side === mySide, n);
      list.appendChild(head);
      const here = room.people.filter((p) => p.side === side);
      for (const p of here) {
        const row = document.createElement('div');
        row.className = 'net-person' + (p.id === link?.id ? ' is-me' : '') + (p.away ? ' is-away' : '') + (p.ready ? ' is-ready' : '');
        const name = document.createElement('b');
        name.textContent = p.name + (p.id === room.host ? ' ★' : '') + (p.away ? ' · нет связи' : p.ready ? ' · ГОТОВ' : '');
        const hero = document.createElement('span');
        hero.textContent = getHero(p.hero).name + ' · ур. ' + p.level + ' · трофеев ' + p.trophies;
        row.append(name, hero);
        list.appendChild(row);
      }
      /* В одиночном столкновении пустых мест не шесть, а сколько бойцов в бою
         без людей, — но расписывать восемь строк «бот» незачем: хватит одной. */
      if (count === 1) {
        const row = document.createElement('div');
        row.className = 'net-person is-bot';
        row.textContent = 'остальные из десяти — боты';
        list.appendChild(row);
      }
      for (let i = here.length; count > 1 && i < seats; i++) {
        const row = document.createElement('div');
        row.className = 'net-person is-bot';
        row.textContent = 'место займёт бот';
        list.appendChild(row);
      }
      // перейти можно, пока бой не начался и там есть место; сервер проверит то же
      if (side !== mySide && !room.playing && here.length < seats) {
        list.appendChild(btn('ПЕРЕЙТИ СЮДА', 'btn--small', () => send({ t: 'side', side })));
      }
      sides.appendChild(list);
    });
    root.appendChild(sides);

    const modes = panel('РЕЖИМ', MODE_UI[room.mode]?.note || '');
    modes.classList.add('net-mode');
    const pick = document.createElement('span');
    pick.className = 'toggle toggle--pick net-modes';
    for (const id of NET_MODES) {
      const b = document.createElement('button');
      b.textContent = MODE_UI[id].name;
      b.className = id === room.mode ? 'on' : '';
      b.disabled = room.playing;
      b.onclick = () => { Sfx.tap(); api.mode(id); };
      pick.appendChild(b);
    }
    modes.appendChild(pick);
    root.appendChild(modes);

    if (!room.playing) {
      const row = document.createElement('div');
      row.className = 'row';
      const ready = !!mine()?.ready;
      row.appendChild(btn(ready ? 'ОТМЕНА' : 'В БОЙ', ready ? '' : 'btn--gold', () => api.ready(!ready)));
      root.appendChild(row);
    }
  }

  const api = {
    get room() { return room; },
    get say() { return say; },
    get id() { return link?.id ?? 0; },
    /** Свой человек в комнате: сторона, готовность. */
    get mine() { return mine(); },
    /** Подключение идёт: кнопки комнаты пока ничего не сделают. */
    get busy() { return !!linking; },

    /** Экран комнаты открыт: подключиться, если ещё нет. */
    open() {
      fighting = false;
      paint();
      ensureLink().then(() => api.sync(), () => {});
    },
    /** Игра открыта: подключиться тихо, чтобы друзья могли позвать. */
    online() {
      if (!link && !linking && token()) ensureLink(true).catch(() => {});
    },
    /** Аккаунт сменился (завёлся гость, вход в другой): сказать серверу. */
    auth() {
      if (link) link.send({ t: 'auth', token: token(), sid });
      else api.online();
    },
    /** На связи ли — панели команды есть что спросить. */
    get linked() { return !!link; },

    /* Команда с друзьями (server/team.js). Ответы приходят в `social`. */
    askTeam() { send({ t: 'team' }); },
    invite(tag) { send({ t: 'invite', tag, me: me() }); },
    nay(tag) { send({ t: 'nay', tag }); },
    askIn(tag) { send({ t: 'ask', tag }); },
    answer(tag, yes) { send({ t: yes ? 'let' : 'deny', tag }); },

    /** Написать в чат команды. Ответ — сообщение `say` всем в комнате. */
    talk(text) { link?.send({ t: 'say', text }); },
    /** Отправить в чат пин. */
    talkPin(pin) { link?.send({ t: 'say', pin }); },

    /** Человек на экране выбора бойца (или ушёл с него): остальные видят
        это над его бойцом. Одинаковое подряд не отправляется. */
    picking(on) {
      on = !!on && !!room && !room.playing;
      if (on === picking) return;
      picking = on;
      if (room && !room.playing) link?.send({ t: 'pick', on });
    },
    /** Хозяин исключает человека из команды. */
    kick(id) { link?.send({ t: 'kick', id }); },
    /**
     * Бойцы человека в комнате, которому хотят кого-то предложить:
     * {боец: [трофеи, уровень]} — открытые у него. Не ответили за три
     * секунды — null.
     */
    peek(id) {
      return new Promise((done) => {
        peeks.set(id, done);
        send({ t: 'peek', id });
        setTimeout(() => { if (peeks.get(id) === done) { peeks.delete(id); done(null); } }, 3000);
      });
    },
    /** Предложить человеку из комнаты бойца: строка в чате, ответ — его. */
    offer(to, hero) { link?.send({ t: 'offer', to, hero }); },

    /** Начался или кончился бой с ботами — сказать серверу (busy). */
    solo(on) {
      if (solo === !!on) return;
      solo = !!on;
      link?.send({ t: 'busy', on: solo });
    },

    /** Бой кончился — следующий снова начнётся из меню. */
    ended() { fighting = false; unbench(); },

    /** Бойца ведёт бот: человек отошёл, бой идёт без него. */
    get benched() { return benched; },
    /** Отошедший вернулся — сервер ответит go, и бой откроется заново. */
    rejoin() {
      if (benched) link?.send({ t: 'return' });
    },
    /** Отошедший возвращаться не стал: бой без него, человек — в меню. */
    abandon() {
      unbench();
      if (!fighting) return;
      fighting = false;
      lost('');
    },

    make() { enter({ t: 'make' }); },
    join(code) {
      code = String(code || '').toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) { say = 'Код — четыре латинские буквы'; paint(); return; }
      enter({ t: 'join', code });
    },
    leave() {
      if (link && room) link.send({ t: 'leave' });
      room = null;
      picking = false;
      say = '';
      paint();
    },
    /* Режим меняет любой, и готовность после этого снимается у всех
       (server/rooms.js): соглашались не на этот режим. */
    mode(id) {
      if (!room || room.playing || !NET_MODES.includes(id)) return;
      send({ t: 'mode', mode: id });
    },
    ready(on) {
      if (!room || room.playing) return;
      send({ t: 'ready', on: !!on });
    },
    /**
     * Сказать серверу, с кем идёшь, если это поменялось: другой боец,
     * новый уровень, трофеи после боя. Зовётся на каждый заход на главный
     * экран — одинаковое не отправляется: `me` снимает готовность, и
     * повтор без перемен сбросил бы её зря.
     */
    sync() {
      if (!link || !room || room.playing) return;
      tellRoster();
      const m = me();
      const text = JSON.stringify(m);
      if (text === told) return;
      told = text;
      picking = false;
      link.send({ t: 'me', me: m });
    },
  };
  return api;
}

/** Как назвать сторону комнаты глазами своего экрана. */
export function sideName(count, own, n) {
  if (count === 1) return 'КАЖДЫЙ САМ ЗА СЕБЯ';
  if (count > 2) return own ? 'ТВОЯ ПАРА' : 'ПАРА ' + (n + 1);
  return own ? 'ТВОЯ КОМАНДА' : 'СОПЕРНИКИ';
}

/** Поле кода: только латиница, четыре буквы, Enter — войти. */
export function codeInput(go) {
  const code = document.createElement('input');
  code.className = 'net-code';
  code.maxLength = 4;
  code.placeholder = 'КОД';
  code.autocomplete = 'off';
  code.spellcheck = false;
  code.setAttribute('aria-label', 'Код комнаты');
  code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); };
  // клавиши поля не должны доходить до игры и меню: M выключил бы звук
  code.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(code.value); };
  return code;
}
