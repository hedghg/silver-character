/**
 * Экран «Друзья» — по референсу Brawl Stars: слева «Добавить друзей»
 * со своим тегом и полем чужого, справа список с вкладками «Друзья»
 * и «Запросы». По строке всплывает окошко: открыть профиль (та же
 * страница «Профиль игрока», что у лидеров таблицы) или удалить из друзей.
 *
 * Друзья живут на сервере матчей (server/accounts.js): тег есть у всех
 * с первого запуска, так что добавить можно и гостя без логина. Запрос
 * ждёт ответа, встречный запрос — уже согласие.
 *
 * Список спрашивается у сервера один раз на заход и дальше стоит, пока
 * человек на него смотрит: строки не должны переезжать под пальцем.
 * Перерисовывается он только от своих действий — принял, удалил, позвал.
 */
import { Account } from '@as/net/account.js';
import { cleanTag, FRIENDS_MAX } from '@as/net/protocol.js';
import { Profile } from '@as/ui/profile.js';
import { DEFAULT_ICON, isIcon, drawIcon } from '@as/ui/cosmetics.js';
import { timeAgo } from '@as/progression/battlelog.js';
import { canvasOf, viewPlayer, playerView } from '@as/ui/lobby.js';
import { iconEl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';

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

/* «Был в сети» — по часам сервера: он отдаёт, сколько прошло, а не когда. */
export function lastSeen(p) {
  if (p.state === 'battle') return 'В бою';
  if (p.state === 'room') return 'В команде';
  if (p.online) return 'В сети';
  return 'Был в сети ' + timeAgo(Date.now() - p.ago);
}

const avatarCache = new Map();
/** Аватарка игрока канвасом; одинаковые рисуются один раз и копируются. */
export function avatar(id, size, cls = 'fr-avatar') {
  const pick = isIcon(id) ? id : DEFAULT_ICON;
  const key = pick + ':' + size;
  if (!avatarCache.has(key)) avatarCache.set(key, canvasOf(size, size, (ctx) => drawIcon(ctx, pick, 0, 0, size)));
  const src = avatarCache.get(key);
  const cv = node('canvas', cls);
  cv.width = src.width; cv.height = src.height;
  cv.style.width = size + 'px'; cv.style.height = size + 'px';
  cv.getContext('2d').drawImage(src, 0, 0);
  return cv;
}

/**
 * `root` — куда рисовать экран, `badge` — число запросов на плитке
 * «Друзья», `go(name)` — переход меню.
 */
export function makeFriends({ root, badge, go }) {
  const state = {
    tab: 'friends',
    lists: null,          // последний ответ сервера {friends, asks, sent}
    why: '',              // почему списков нет
    say: '', good: false, // строка под полем тега
    scroll: 0,
  };

  const paintBadge = () => {
    badge.hidden = !Account.asks;
    badge.textContent = String(Account.asks);
  };
  Account.onChange(paintBadge);
  paintBadge();

  const visible = () => !root.closest('.screen')?.classList.contains('hidden');

  async function load() {
    const r = await Account.friends();
    if (r.ok) { state.lists = { friends: r.friends, asks: r.asks, sent: r.sent }; state.why = ''; }
    else if (!state.lists) state.why = Account.linked ? r.why : 'Нет связи с сервером — друзья появятся, когда она вернётся';
    if (visible()) paintBoard();
  }

  /* ---- левая колонка ---- */

  let board = null;

  function paintSide() {
    const add = node('section', 'fr-panel fr-add');
    add.append(node('h2', 'fr-panel-head', 'ДОБАВИТЬ ДРУЗЕЙ'));
    const body = node('div', 'fr-panel-body');
    const mine = node('div', 'fr-mytag');
    mine.append(node('small', '', 'ТВОЙ ТЕГ'), node('b', '', '#' + Profile.tag));
    const row = node('div', 'fr-add-row');
    const input = node('input', 'fr-input');
    input.placeholder = 'Введи тег игрока';
    input.maxLength = 12;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Тег игрока');
    input.oninput = () => {
      input.value = input.value.toUpperCase().replace(/[^#0-9A-Z]/g, '');
      if (state.say) { state.say = ''; say.textContent = ''; }
    };
    const submit = async (btn) => {
      const tag = cleanTag(input.value);
      if (!tag) { input.focus(); return; }
      btn.disabled = true;
      const r = await Account.addFriend(tag);
      btn.disabled = false;
      if (!r.ok) { state.say = r.why; state.good = false; }
      else {
        input.value = '';
        state.good = true;
        state.say = r.friend ? `${r.player.name} теперь в друзьях` : `Запрос отправлен: ${r.player.name}`;
        if (!r.friend) state.tab = 'asks';
        load();
      }
      say.textContent = state.say;
      say.classList.toggle('good', state.good);
    };
    const addBtn = button('ДОБАВИТЬ', 'btn--gold fr-add-btn', submit);
    /* Клавиши поля не должны доходить до меню и игры: M выключил бы звук. */
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') addBtn.click(); };
    row.append(input, addBtn);
    const say = node('div', 'fr-say' + (state.good ? ' good' : ''), state.say);
    body.append(mine, row, say);
    add.append(body);

    const box = node('aside', 'fr-side');
    box.append(add);
    return box;
  }

  /* ---- список ---- */

  function paintBoard() {
    const list = board?.querySelector('.fr-list');
    if (list) state.scroll = list.scrollTop;
    const next = node('section', 'fr-board');
    const lists = state.lists;
    const asks = lists?.asks.length || 0;

    const tabs = node('div', 'fr-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, label, count] of [['friends', 'ДРУЗЬЯ', 0], ['asks', 'ЗАПРОСЫ', asks]]) {
      const t = node('button', 'fr-tab' + (state.tab === id ? ' sel' : ''));
      t.type = 'button';
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(state.tab === id));
      t.append(node('span', '', label));
      if (count) t.append(node('i', 'fr-tab-badge', String(count)));
      t.onclick = () => {
        if (state.tab === id) return;
        Sfx.tap();
        state.tab = id;
        state.scroll = 0;
        paintBoard();
      };
      tabs.append(t);
    }

    const body = node('div', 'fr-list');
    if (!lists) body.append(node('p', 'fr-empty', state.why || 'Загружаем…'));
    else if (state.tab === 'friends') friendsList(body, lists.friends);
    else asksList(body, lists);

    next.append(tabs, body);
    if (board) board.replaceWith(next);
    board = next;
    body.scrollTop = state.scroll;
    body.onscroll = () => { state.scroll = body.scrollTop; closeMenu(); };
  }

  function friendsList(body, friends) {
    body.append(node('div', 'fr-list-head', `ДРУЗЬЯ (${friends.length}/${FRIENDS_MAX})`));
    if (!friends.length) {
      body.append(node('p', 'fr-empty', 'Пока никого. Попроси друга назвать тег — он в профиле, в панели ID и слева на этом экране.'));
      return;
    }
    friends.forEach((p, i) => body.append(row(p, 'friend', i + 1)));
  }

  function asksList(body, { asks, sent }) {
    body.append(node('div', 'fr-list-head', `ХОТЯТ ДРУЖИТЬ (${asks.length})`));
    if (!asks.length) body.append(node('p', 'fr-empty fr-empty--small', 'Новых запросов нет.'));
    for (const p of asks) {
      const r = row(p, 'asks');
      r.append(
        actionBtn('✓', 'btn--green', 'Принять', () => answer(p, true)),
        actionBtn('✕', 'btn--red', 'Отклонить', () => answer(p, false)),
      );
      body.append(r);
    }
    body.append(node('div', 'fr-list-head', `ТЫ ПОЗВАЛ (${sent.length})`));
    if (!sent.length) body.append(node('p', 'fr-empty fr-empty--small', 'Запросы, которые ты отправил, ждут ответа здесь.'));
    for (const p of sent) {
      const r = row(p, 'sent');
      r.append(actionBtn('ОТМЕНИТЬ', 'fr-act--wide', 'Отменить запрос', () => answer(p, false)));
      body.append(r);
    }
  }

  function actionBtn(text, cls, label, fn) {
    const b = node('button', 'btn fr-act ' + cls, text);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    /* Кнопка внутри строки: нажатие не должно заодно открыть окошко. */
    b.onclick = (e) => { e.stopPropagation(); Sfx.tap(); b.disabled = true; fn(); };
    return b;
  }

  async function answer(p, yes) {
    const r = yes ? await Account.addFriend(p.tag) : await Account.dropFriend(p.tag);
    if (!r.ok) { state.say = r.why; state.good = false; paint(); }
    await load();
  }

  /* Строка игрока: номер, аватарка, имя и «в сети», трофеи. По нажатию —
     окошко действий у строки. */
  function row(p, rel, n = 0) {
    const r = node('div', 'fr-row' + (p.online ? ' is-online' : ''));
    r.tabIndex = 0;
    r.setAttribute('role', 'button');
    r.setAttribute('aria-haspopup', 'menu');
    r.setAttribute('aria-label', p.name);
    if (n) r.append(node('span', 'fr-num', String(n)));
    const who = node('span', 'fr-who');
    who.append(node('b', '', p.name), node('small', '', lastSeen(p)));
    const tro = node('span', 'fr-troph');
    tro.append(iconEl('trophy', 22), node('b', '', String(p.totalTrophies | 0)));
    r.append(avatar(p.avatar, 46), who, tro);
    r.onclick = () => { Sfx.tap(); menuFor(r, p, rel); };
    r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.click(); } };
    return r;
  }

  /* ---- окошко по строке ---- */

  let pop = null;
  function closeMenu() {
    if (!pop) return;
    const old = pop;
    pop = null;
    old.classList.add('out');
    setTimeout(() => old.remove(), 160);
  }

  /**
   * Окошко действий у строки: «Открыть профиль» и, у друга, «Удалить
   * из друзей». Удаление спрашивает ещё раз прямо в окошке: одно нажатие
   * мимо стоило бы друга.
   */
  function menuFor(anchor, p, rel) {
    closeMenu();
    const layer = node('div', 'fr-pop-layer');
    const box = node('div', 'fr-pop');
    box.setAttribute('role', 'menu');
    const head = node('div', 'fr-pop-head');
    head.append(avatar(p.avatar, 36), node('b', '', p.name));
    const actions = node('div', 'fr-pop-body');
    const open = button('ОТКРЫТЬ ПРОФИЛЬ', 'btn--gold', () => { closeMenu(); openProfile(p); });
    actions.append(open);
    if (rel === 'friend') {
      const drop = button('УДАЛИТЬ ИЗ ДРУЗЕЙ', 'btn--red', () => {
        const sure = node('div', 'fr-pop-body fr-pop-sure');
        sure.append(node('p', '', `Удалить ${p.name} из друзей?`));
        const pair = node('div', 'fr-pop-pair');
        pair.append(
          button('НЕТ', '', () => { sure.replaceWith(actions); open.focus(); }),
          button('ДА', 'btn--red', async (b) => {
            b.disabled = true;
            const r = await Account.dropFriend(p.tag);
            closeMenu();
            if (!r.ok) { state.say = r.why; state.good = false; paint(); return; }
            await load();
          }),
        );
        sure.append(pair);
        actions.replaceWith(sure);
        pair.firstChild.focus();
      });
      actions.append(drop);
    }
    box.append(head, actions);
    layer.append(box);
    layer.onclick = (e) => { if (e.target === layer) closeMenu(); };
    layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); anchor.focus(); } };
    root.append(layer);

    /* Окошко встаёт под строкой, по которой нажали, а у нижних строк —
       над ней, чтобы не вылезти за край. Координаты — в пикселях сцены:
       она масштабирована целиком. */
    const k = root.getBoundingClientRect().width / root.offsetWidth || 1;
    const at = anchor.getBoundingClientRect();
    const base = root.getBoundingClientRect();
    const top = (at.bottom - base.top) / k + 6;
    box.style.left = (at.left - base.left) / k + 70 + 'px';
    box.style.top = top + 'px';
    if (top + box.offsetHeight > root.offsetHeight - 10) {
      box.style.top = Math.max(10, (at.top - base.top) / k - box.offsetHeight - 6) + 'px';
      box.classList.add('up');
    }
    pop = layer;
    open.focus();
  }

  /* ---- профиль ---- */

  /* Профиль открывается сразу по карточке из списка, а свежая карточка
     приходит следом: пока список стоял, друг мог сыграть пару боёв. */
  async function openProfile(p) {
    viewPlayer(playerView(p));
    go('player');
    const r = await Account.player(p.tag);
    if (!r.ok) return;
    viewPlayer(playerView(r.player));
    if (!document.getElementById('s-player')?.classList.contains('hidden')) go('player', false);
  }

  function paint() {
    closeMenu();
    board = null;
    root.replaceChildren(paintSide());
    paintBoard();
    root.append(board);
  }

  return {
    /** Экран открыт: нарисовать, что знаем, и один раз переспросить сервер. */
    open() {
      paint();
      load();
    },
  };
}
