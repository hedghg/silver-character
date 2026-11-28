/**
 * Админ-панель. Открывается долгим нажатием на «Настройки» — одинаково
 * пальцем и мышью, и случайно её не откроешь. Строки в настройках больше
 * нет: игру теперь видят не только свои, и панели там не место.
 *
 * Вкладки шесть:
 *  - «Игроки» — любой аккаунт на сервере: поиск, профиль целиком, выдача,
 *    письмо в почту (одному или всем сразу), ник, бан, выход со всех устройств, пароль, откат и удаление. Работает
 *    только у админов сервера (логин в AZURESTARS_ADMINS, server/admin.js):
 *    права проверяет сервер на каждом действии, панель лишь не показывает
 *    кнопок тому, у кого их нет.
 *  - «Отчёты» — ошибки, пойманные игрой у игроков, и сообщения о проблемах
 *    из настроек (server/reports.js). Разобранное убирается.
 *  - «Чат» — свежие сообщения всех команд (server/chat.js): удалить
 *    сообщение, открыть автора и там запретить ему писать.
 *  - «Бойцы» — как бойцы выступают в руках живых игроков
 *    (server/herostats.js): доля побед с интервалом, урон, место.
 *  - «Журнал» — кто из админов что и с кем сделал.
 *  - «Себе» — прежнее админ-меню: выдать ресурсы своему профилю на этом
 *    устройстве. Без сервера оно открыто на своей машине (localhost):
 *    разработчику нужен тестовый профиль и без аккаунта.
 *
 * Правки чужого профиля не пишутся в копию на сервере, а уходят игроку
 * очередью: профиль считает его игра (net/account.js, takeMail). Поэтому
 * профиль в панели — копия с последнего сохранения игрока, а ждущие
 * правки показаны списком рядом.
 */
import { HERO_LIST, HEROES } from '@as/heroes/index.js';
import { rarityOf, byRarity } from '@as/heroes/rarity.js';
import { MAX_LEVEL } from '@as/progression/levels.js';
import { starPowersOf } from '@as/progression/starpowers.js';
import { BOX_ORDER, boxType } from '@as/progression/boxes.js';
import { passProgress } from '@as/progression/pass.js';
import { TITLE_MAX, TEXT_MAX, GIFTS_MAX, GIFT_MAX } from '@as/progression/mail.js';
import { timeAgo } from '@as/progression/battlelog.js';
import { NAME_RULES } from '@as/progression/names.js';
import { normalize, heroOpen, NAME_MAX, RANKED } from '@as/ui/profile-schema.js';
import { MODE_UI } from '@as/ui/modeui.js';
import { entry } from '@as/ui/maps.js';
import { Profile, Admin } from '@as/ui/profile.js';
import { Account } from '@as/net/account.js';
import { featureOn } from '@as/platform/index.js';
import { cleanTag } from '@as/net/protocol.js';
import { openBox } from '@as/ui/boxopen.js';
import { avatar, lastSeen } from '@as/ui/friends.js';
import { iconEl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';

/* Сколько даёт одно нажатие «себе». Круглые и крупные: цель — быстро
   дойти до нужного состояния, а не подобрать число поштучно. */
const GIFTS = [
  ['coins', 1000, 'МОНЕТЫ'],
  ['gems', 500, 'ГЕМЫ'],
  ['power', 1000, 'ОЧКИ СИЛЫ'],
  ['doubler', 1000, 'УДВОИТЕЛЬ'],
];
const TROPHY_STEP = 100;
const WHAT = [
  ['coins', 'Монеты'], ['gems', 'Гемы'], ['power', 'Очки силы (банк)'], ['doubler', 'Удвоитель'], ['xp', 'Опыт пасса'],
];
/* Сроки бана — те, что реально выбирают: остыть, подумать, уйти. */
const BAN_TERMS = [[1, '1 час'], [24, '1 день'], [24 * 7, '7 дней'], [24 * 30, '30 дней'], [0, 'навсегда']];
/* Сколько держать палец на «Настройках». Дольше обычного тапа с запасом,
   но не настолько, чтобы гадать, сработало ли. */
const HOLD_MS = 700;
const SEARCH_DELAY = 300;

/* Что можно положить в письмо: валюты и ящики (progression/mail.js).
   Ящик разыгрывается у игрока, когда он нажмёт «Получить», — как с пути. */
const MAIL_GIFTS = [
  ['coins', 'Монеты'], ['gems', 'Гемы'], ['power', 'Очки силы'], ['doubler', 'Удвоитель'],
  ...BOX_ORDER.map((id) => ['box:' + id, boxType(id).name]),
];
const giftName = (g) => (g.kind === 'box' ? boxType(g.size).name : `${MAIL_GIFTS.find(([v]) => v === g.kind)[1]} ${g.amount}`);

const ACT_NAMES = {
  mailall: 'письмо всем',
  grant: 'выдача', rename: 'смена ника', ban: 'бан', unban: 'разбан', kick: 'выход с устройств',
  password: 'новый пароль', rollback: 'откат', wipe: 'стёрт прогресс', remove: 'удалён',
  reportdrop: 'отчёты разобраны', heroesclear: 'статистика бойцов сброшена',
  mute: 'запрет чата', unmute: 'чат разрешён', chatdrop: 'сообщение удалено',
  pin: 'карта в ротации',
};

/* Меньше стольких матчей доля побед — шум: строка бледнеет, чтобы
   на неё не смотрели как на вывод. */
const FEW = 30;
const pct = (v) => Math.round(v * 100) + '%';
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);

const node = (tag, cls = '', text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

const when = (at) => new Date(at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/* Своя машина разработчика: там «себе» открыто и без админа на сервере. */
const devHost = () => location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/** Можно ли открыть панель: админ сервера или своя машина. */
export const adminAllowed = () => featureOn('net') && (Account.isAdmin || devHost());

/**
 * Долгое нажатие открывает панель. Обычное нажатие остаётся обычным:
 * кнопка ведёт, куда вела. Если панель открылась, клик на отпускании
 * гасится — иначе поверх панели открылись бы настройки.
 */
export function bindHold(el, fire) {
  let timer = 0;
  let fired = false;
  const stop = () => { clearTimeout(timer); el.classList.remove('is-holding'); };
  el.addEventListener('pointerdown', (e) => {
    fired = false;
    if (e.button !== 0 || !adminAllowed()) return;
    el.classList.add('is-holding');
    timer = setTimeout(() => { stop(); fired = true; fire(); }, HOLD_MS);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, stop);
  el.addEventListener('click', (e) => {
    if (!fired) return;
    fired = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
  /* Долгое касание на телефоне открывает меню браузера — не у админа. */
  el.addEventListener('contextmenu', (e) => { if (adminAllowed()) e.preventDefault(); });
}

/**
 * `root` — куда рисовать. `changed()` — свой профиль поменялся: меню
 * перерисовывает кошелёк и всё, что от него зависит.
 */
export function makeAdmin({ root, changed }) {
  const state = {
    tab: 'players',
    q: '', sort: 'seen',
    rows: null, total: 0, stats: null,
    player: null,        // открытый игрок целиком (ответ view)
    log: null,
    why: '',             // почему списка нет
    say: '', good: false,
    busy: false,
    typing: false,       // фокус был в поле поиска
    /* Недописанные письма: игроку (по тегу) и всем ('*'). Живут в состоянии,
       а не в полях: панель перерисовывается целиком после каждого действия,
       и набранный текст не должен пропадать вместе с ней. */
    drafts: {},
    broadcast: false,    // форма «письмо всем» раскрыта
    reports: null,       // ответ reports: {rows, total, errors}
    reportKind: '',      // '' | 'error' | 'user'
    heroStats: null,     // ответ heroes: {rows, total, kept, oldest}
    chat: null,          // ответ chat: {rows}
    rotation: null,      // ответ rotation: {until, modes}
    heroFilter: { mode: '', src: '', days: 0 },
  };
  let searchTimer = 0;

  const btn = (text, cls, fn) => {
    const b = node('button', 'btn btn--small ' + cls, text);
    b.type = 'button';
    b.onclick = () => { Sfx.tap(); fn(b); };
    return b;
  };
  const panel = (title, note, into = root) => {
    const box = node('div', 'panel adm-panel');
    const head = node('div', 'adm-head');
    head.appendChild(node('b', '', title));
    if (note) head.appendChild(node('span', 'setting-note', note));
    const row = node('div', 'adm-row');
    box.append(head, row);
    into.appendChild(box);
    return row;
  };
  const input = (type, value, placeholder = '', cls = '') => {
    const i = node('input', 'adm-input ' + cls);
    i.type = type;
    i.value = value;
    i.placeholder = placeholder;
    return i;
  };
  const select = (pairs, value) => {
    const s = node('select', 'adm-input');
    for (const [v, text] of pairs) {
      const o = node('option', '', text);
      o.value = String(v);
      s.appendChild(o);
    }
    s.value = String(value);
    return s;
  };

  /* ---- письмо ---- */

  const draftOf = (key) => (state.drafts[key] ||= { title: '', text: '', gifts: [] });

  /**
   * Форма письма: заголовок, текст и до GIFTS_MAX подарков. `send(letter)`
   * отвечает, ушло ли письмо; ушло — черновик стирается.
   */
  function composer(into, key, label, send) {
    const d = draftOf(key);
    const title = input('text', d.title, 'Заголовок', 'adm-wide');
    title.maxLength = TITLE_MAX;
    title.oninput = () => { d.title = title.value; };
    const text = node('textarea', 'adm-input adm-wide adm-text');
    text.value = d.text;
    text.placeholder = 'Текст письма';
    text.maxLength = TEXT_MAX;
    text.rows = 3;
    text.oninput = () => { d.text = text.value; };

    const gifts = node('div', 'adm-row');
    if (!d.gifts.length) gifts.appendChild(node('span', 'setting-note', 'Без подарков — просто письмо.'));
    d.gifts.forEach((g, i) => {
      const chip = btn(giftName(g) + ' ✕', 'adm-chip', () => { d.gifts.splice(i, 1); paint(); });
      chip.title = 'Убрать подарок';
      gifts.appendChild(chip);
    });

    const add = node('div', 'adm-row');
    const kind = select(MAIL_GIFTS, 'coins');
    const n = input('number', '100', 'сколько', 'adm-num');
    kind.onchange = () => { n.hidden = kind.value.startsWith('box:'); };
    add.append(kind, n, btn('+ ПОДАРОК', '', () => {
      if (d.gifts.length >= GIFTS_MAX) { say(`Подарков в письме — не больше ${GIFTS_MAX}`, false); return; }
      if (kind.value.startsWith('box:')) d.gifts.push({ kind: 'box', size: kind.value.slice(4) });
      else {
        const v = Math.round(Number(n.value));
        if (!(v > 0 && v <= GIFT_MAX)) { say(`Сколько положить? От 1 до ${GIFT_MAX}`, false); return; }
        d.gifts.push({ kind: kind.value, amount: v });
      }
      paint();
    }));

    const go = node('div', 'adm-row');
    go.appendChild(btn(label, 'btn--gold', async () => {
      if (!d.title.trim() && !d.text.trim() && !d.gifts.length) { say('Письмо пустое', false); return; }
      if (await send({ title: d.title, text: d.text, gifts: d.gifts })) delete state.drafts[key];
      paint();
    }));
    into.append(title, text, gifts, add, go);
  }

  /* ---- запросы ---- */

  async function ask(act, body = {}) {
    state.busy = true;
    const r = await Account.admin(act, body);
    state.busy = false;
    return r;
  }

  async function loadList() {
    const [s, f] = await Promise.all([ask('stats'), ask('find', { q: state.q, sort: state.sort })]);
    if (!f.ok) { state.why = f.why; state.rows = null; } else { state.why = ''; state.rows = f.rows; state.total = f.total; }
    state.stats = s.ok ? s : null;
    paint();
  }

  async function openPlayer(tag) {
    state.tab = 'players';
    state.say = '';
    const r = await ask('view', { tag });
    if (!r.ok) { say(r.why, false); return; }
    state.player = r.player;
    paint(true);
  }

  /* Действие над открытым игроком. Себе — правка сразу забирается
     откликом: ждать минуту, пока её заберёт игра, незачем. */
  async function act(action, body, done) {
    if (state.busy) return false;
    const tag = state.player.tag;
    const r = await ask(action, { tag, ...body });
    if (!r.ok) { say(r.why, false); return false; }
    if (r.player) state.player = r.player;
    if (tag === Profile.tag) {
      await Account.poke();
      changed();
    }
    say(done, true);
    return true;
  }

  function say(text, good) {
    state.say = text;
    state.good = good;
    paint();
  }

  /* ---- рисование ---- */

  function paint(top = false) {
    const body = root.closest('.body');
    const y = top ? 0 : body?.scrollTop ?? 0;
    /* Список перерисовывается на каждую букву поиска — фокус и курсор
       должны остаться в поле, а не пропасть вместе со старым. */
    state.typing = document.activeElement?.classList.contains('adm-q') || false;
    root.replaceChildren();
    root.appendChild(tabs());
    if (state.tab === 'self') paintSelf();
    else if (!Account.isAdmin) paintLocked();
    else if (state.tab === 'log') paintLog();
    else if (state.tab === 'reports') paintReports();
    else if (state.tab === 'chat') paintChat();
    else if (state.tab === 'heroes') paintHeroStats();
    else if (state.tab === 'maps') paintMaps();
    else if (state.player) paintPlayer(state.player);
    else paintList();
    if (body) body.scrollTop = y;
  }

  function tabs() {
    const bar = node('div', 'tabs adm-tabs');
    for (const [id, text] of [['players', 'ИГРОКИ'], ['reports', 'ОТЧЁТЫ'], ['chat', 'ЧАТ'], ['heroes', 'БОЙЦЫ'], ['maps', 'КАРТЫ'], ['log', 'ЖУРНАЛ'], ['self', 'СЕБЕ']]) {
      const b = node('button', 'tab' + (state.tab === id ? ' sel' : ''), text);
      b.type = 'button';
      b.onclick = () => {
        Sfx.tap();
        /* Повторное нажатие на «Игроки» — назад к списку. */
        if (id === 'players' && state.tab === 'players') state.player = null;
        state.tab = id;
        state.say = '';
        if (id === 'log' && Account.isAdmin) loadLog();
        if (id === 'reports' && Account.isAdmin) loadReports();
        if (id === 'chat' && Account.isAdmin) loadChat();
        if (id === 'heroes' && Account.isAdmin) loadHeroStats();
        if (id === 'maps' && Account.isAdmin) loadMaps();
        if (id === 'players' && Account.isAdmin && !state.player) loadList();
        paint(true);
      };
      bar.appendChild(b);
    }
    return bar;
  }

  function paintLocked() {
    const box = node('div', 'panel adm-panel');
    box.append(
      node('b', '', 'ПАНЕЛЬ ИГРОКОВ — ТОЛЬКО ДЛЯ АДМИНОВ СЕРВЕРА'),
      node('span', 'setting-note', Account.login
        ? `Логина «${Account.login}» нет в списке админов сервера (AZURESTARS_ADMINS). На этой машине открыта только вкладка «Себе».`
        : 'Админ — это аккаунт с логином из списка AZURESTARS_ADMINS на сервере. Войди в него в панели AzureStars ID.'),
    );
    root.appendChild(box);
  }

  function statsStrip() {
    const s = state.stats;
    const strip = node('div', 'adm-stats');
    if (!s) return strip;
    const chip = (n, text, cls = '') => {
      const c = node('span', 'adm-stat ' + cls);
      c.append(node('b', '', String(n)), node('small', '', text));
      strip.appendChild(c);
    };
    chip(s.accounts, 'аккаунтов');
    chip(s.logins, 'с логином');
    chip(s.guests, 'гостей');
    chip(s.today, 'новых за сутки');
    chip(s.online, 'в сети', 'is-on');
    chip(s.battle, 'в бою');
    chip(s.banned, 'в бане', s.banned ? 'is-bad' : '');
    if (s.errors != null) {
      chip(s.errors, 'ошибок', s.errors ? 'is-bad' : '');
      chip(s.messages, 'сообщений', s.messages ? 'is-bad' : '');
    }
    if (s.server?.uptime != null) {
      chip(s.server.matches, 'боёв идёт');
      chip(s.server.rooms, 'комнат');
      chip(Math.round(s.server.uptime / 3600) + ' ч', 'сервер работает');
    }
    return strip;
  }

  function paintList() {
    root.appendChild(statsStrip());

    const form = node('div', 'panel adm-panel adm-search');
    const q = input('search', state.q, 'Тег, ник или логин', 'adm-q');
    q.oninput = () => {
      state.q = q.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadList, SEARCH_DELAY);
    };
    q.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(searchTimer); loadList(); } };
    const sort = select([['seen', 'Заходили недавно'], ['trophies', 'Больше трофеев'], ['new', 'Новые аккаунты']], state.sort);
    sort.onchange = () => { state.sort = sort.value; loadList(); };
    const row = node('div', 'adm-row');
    row.append(q, sort, btn('НАЙТИ', 'btn--gold', loadList));
    form.appendChild(row);
    root.appendChild(form);
    if (state.say) root.appendChild(node('div', 'adm-say' + (state.good ? ' is-good' : ''), state.say));
    paintBroadcast();

    const list = node('div', 'panel adm-list');
    if (state.why) list.appendChild(node('div', 'lb-empty', state.why));
    else if (!state.rows) list.appendChild(node('div', 'lb-empty', 'Загружаем игроков…'));
    else if (!state.rows.length) list.appendChild(node('div', 'lb-empty', 'Никого не нашли'));
    else {
      if (state.total > state.rows.length) list.appendChild(node('div', 'setting-note', `Показаны ${state.rows.length} из ${state.total} — уточни поиск.`));
      for (const r of state.rows) list.appendChild(playerRow(r));
    }
    root.appendChild(list);
    if (state.typing) q.focus({ preventScroll: true });
  }

  function badges(p) {
    const box = node('span', 'adm-badges');
    if (p.admin) box.appendChild(node('span', 'adm-badge is-admin', 'АДМИН'));
    if (p.banned) box.appendChild(node('span', 'adm-badge is-bad', 'БАН'));
    if (p.muted) box.appendChild(node('span', 'adm-badge is-bad', 'БЕЗ ЧАТА'));
    box.appendChild(node('span', 'adm-badge', p.login ? 'логин ' + p.login : 'гость'));
    const waiting = Array.isArray(p.inbox) ? p.inbox.length : p.inbox;
    if (waiting) box.appendChild(node('span', 'adm-badge is-wait', `ждёт правок: ${waiting}`));
    return box;
  }

  const trophies = (n) => {
    const b = node('b', 'adm-troph');
    b.append(iconEl('trophy', 18), node('span', '', String(n)));
    return b;
  };

  function playerRow(r) {
    const b = node('button', 'adm-player');
    b.type = 'button';
    b.onclick = () => { Sfx.tap(); openPlayer(r.tag); };
    const who = node('span', 'adm-who');
    const name = node('b', '', r.name);
    who.append(name, node('small', '', '#' + r.tag), badges(r));
    const side = node('span', 'adm-side');
    side.append(trophies(r.trophies), node('small', r.online ? 'is-on' : '', lastSeen(r)));
    b.append(avatar(r.avatar, 44, 'adm-avatar'), who, side);
    return b;
  }

  /* ---- игрок ---- */

  function paintPlayer(p) {
    const head = node('div', 'panel adm-panel adm-card');
    const top = node('div', 'adm-card-top');
    const who = node('span', 'adm-who');
    who.append(node('b', 'adm-big', p.name), node('small', '', '#' + p.tag), badges(p));
    top.append(avatar(p.card.avatar, 64, 'adm-avatar'), who, btn('← ВСЕ ИГРОКИ', '', () => { state.player = null; state.say = ''; loadList(); paint(true); }));
    head.appendChild(top);
    head.appendChild(node('span', 'setting-note',
      `Создан ${when(p.created)} · ${lastSeen(p)} · устройств с входом: ${p.devices} · версия ${p.rev} · друзей ${p.friends.length}, запросов ${p.asks}/${p.sent}`));
    if (p.ban) {
      head.appendChild(node('span', 'adm-say',
        `Заблокирован ${p.ban.until ? 'до ' + when(p.ban.until) : 'навсегда'}${p.ban.why ? ': ' + p.ban.why : ''}`));
    }
    root.appendChild(head);
    if (state.say) root.appendChild(node('div', 'adm-say' + (state.good ? ' is-good' : ''), state.say));

    const prof = p.profile ? normalize(p.profile) : null;
    paintWallet(p, prof);
    paintLetter(p);
    if (p.inbox.length) paintInbox(p);
    if (prof) paintHeroes(prof);
    paintModeration(p);
    if (p.friends.length) paintFriends(p);
    paintPast(p);
    paintDanger(p);
  }

  function paintWallet(p, prof) {
    const note = prof
      ? `Монеты ${prof.coins} · гемы ${prof.gems} · очки силы в банке ${prof.power} · удвоитель ${prof.doubler} · пасс: ур. ${passProgress(prof.pass.xp).level}, опыт ${prof.pass.xp}${prof.pass.premium ? ', премиум' : ''} · трофеи ${p.card.totalTrophies} (рекорд ${p.card.trophyBest}) · боёв ${p.card.matchesPlayed}`
      : 'Профиля на сервере ещё нет.';
    const row = panel('КОШЕЛЁК И ВЫДАЧА', note);
    const what = select(WHAT, 'coins');
    const n = input('number', '1000', 'сколько', 'adm-num');
    row.append(what, n, btn('ВЫДАТЬ', 'btn--gold', () => {
      const v = Math.round(Number(n.value));
      if (!v) { say('Сколько выдать? Минус — забрать.', false); return; }
      act('grant', { ops: [{ kind: 'give', what: what.value, n: v }] }, v > 0 ? 'Выдано — дойдёт до игрока с ближайшим откликом игры' : 'Забрано');
    }));
    const row2 = node('div', 'adm-row');
    row2.append(
      btn(prof?.pass.premium ? 'УБРАТЬ ПРЕМИУМ' : 'ДАТЬ ПРЕМИУМ', '', () => act('grant', { ops: [{ kind: 'premium', on: !prof?.pass.premium }] }, 'Премиум пасса поменян')),
      btn('ВСЕ БОЙЦЫ НА МАКСИМУМ', 'btn--gold', () => {
        if (!confirm(`Открыть ${p.name} всех бойцов, ${MAX_LEVEL}-й уровень и все силы?`)) return;
        act('grant', { ops: [{ kind: 'all' }] }, 'Все бойцы открыты и прокачаны');
      }),
    );
    row.parentNode.appendChild(row2);
  }

  function paintLetter(p) {
    const row = panel('ПИСЬМО В ПОЧТУ', 'Придёт в «Почту» игрока; подарки он заберёт кнопкой «Получить».');
    row.classList.add('adm-compose');
    composer(row, p.tag, 'ОТПРАВИТЬ ПИСЬМО', (letter) =>
      act('grant', { ops: [{ kind: 'mail', ...letter }] }, 'Письмо отправлено — дойдёт с ближайшим откликом игры'));
  }

  /* Письмо всем — над списком игроков, свёрнутым: рассылка редкая,
     и держать форму раскрытой над поиском незачем. */
  function paintBroadcast() {
    const row = panel('ПИСЬМО ВСЕМ', state.stats ? `Получат все аккаунты сервера: ${state.stats.accounts}.` : 'Получат все аккаунты сервера.');
    if (!state.broadcast) {
      row.appendChild(btn('НАПИСАТЬ ВСЕМ', '', () => { state.broadcast = true; paint(); }));
      return;
    }
    row.classList.add('adm-compose');
    composer(row, '*', 'ОТПРАВИТЬ ВСЕМ', async (letter) => {
      if (state.busy) return false;
      if (!confirm(`Отправить письмо всем игрокам${letter.gifts.length ? ' с подарками' : ''}? Отозвать его будет нельзя.`)) return false;
      const r = await ask('mailall', { letter });
      if (!r.ok) { say(r.why, false); return false; }
      state.broadcast = false;
      if (Account.linked) { await Account.poke(); changed(); }
      say(`Письмо ушло: ${r.sent}${r.skipped ? `, не дошло ${r.skipped} — у них полная очередь правок` : ''}`, true);
      return true;
    });
    row.lastChild.appendChild(btn('СВЕРНУТЬ', '', () => { state.broadcast = false; paint(); }));
  }

  function paintInbox(p) {
    const row = panel('ЖДЁТ ИГРОКА', 'Правки заберёт его игра с ближайшим откликом — раз в минуту, пока она открыта.');
    for (const o of p.inbox) row.appendChild(node('span', 'adm-badge is-wait', `${when(o.at)} · ${o.text}`));
  }

  function paintHeroes(prof) {
    const list = node('div', 'panel adm-heroes');
    const head = node('div', 'adm-head');
    head.append(node('b', '', 'БОЙЦЫ'), node('span', 'setting-note', 'Уровень и трофеи задаются числом, а не прибавкой: копия на сервере отстаёт от игры, и «+1» считал бы от старого.'));
    list.appendChild(head);
    for (const h of byRarity(HERO_LIST)) {
      const open = heroOpen(prof.claimed, prof.boxHeroes, h.id);
      const stars = starPowersOf(h);
      const owned = stars.filter((sp) => prof.stars?.[h.id]?.includes(sp.id)).length;
      const row = node('div', 'adm-hero');
      const name = node('span', 'adm-name');
      const b = node('b', '', h.name);
      b.style.color = rarityOf(h).color;
      name.append(b, node('span', 'setting-note', open
        ? `ур. ${prof.levels[h.id]} · силы ${owned}/${stars.length} · трофеи ${prof.trophies[h.id]}`
        : 'закрыт'));
      const tools = node('span', 'adm-tools');
      const lvl = input('number', String(prof.levels[h.id]), 'ур.', 'adm-num adm-num--s');
      lvl.min = '1'; lvl.max = String(MAX_LEVEL);
      const tr = input('number', String(prof.trophies[h.id]), 'трофеи', 'adm-num');
      tr.min = '0';
      tools.append(lvl, tr, btn('ЗАДАТЬ', '', () => {
        const ops = [];
        const l = Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(lvl.value))));
        const t = Math.max(0, Math.round(Number(tr.value)));
        if (l !== prof.levels[h.id]) ops.push({ kind: 'level', hero: h.id, n: l });
        if (t !== prof.trophies[h.id]) ops.push({ kind: 'trophies', hero: h.id, n: t });
        if (!ops.length) { say('Числа те же — нечего менять', false); return; }
        act('grant', { ops }, `${h.name}: правка отправлена`);
      }));
      if (!open) tools.appendChild(btn('ОТКРЫТЬ', 'btn--green', () => act('grant', { ops: [{ kind: 'unlock', hero: h.id }] }, `${h.name} открыт`)));
      if (owned < stars.length) tools.appendChild(btn('СИЛЫ', 'btn--green', () => act('grant', { ops: [{ kind: 'stars', hero: h.id }] }, `${h.name}: все силы`)));
      row.append(name, tools);
      list.appendChild(row);
    }
    root.appendChild(list);
  }

  function paintModeration(p) {
    const row = panel('НИК', NAME_RULES);
    const name = input('text', p.name, 'Новый ник');
    name.maxLength = NAME_MAX;
    row.append(name, btn('СМЕНИТЬ НИК', '', () => act('rename', { name: name.value }, 'Ник сменён — в таблице и у друзей сразу')));

    if (p.admin) return;
    const ban = panel('БАН', 'Забаненный не может ни играть с аккаунтом, ни войти по паролю; из таблицы лидеров пропадает.');
    if (p.ban) {
      ban.appendChild(btn('РАЗБАНИТЬ', 'btn--green', () => act('unban', {}, 'Бан снят')));
    } else {
      const why = input('text', '', 'Причина — её увидит игрок');
      why.maxLength = 120;
      const term = select(BAN_TERMS, 24);
      ban.append(why, term, btn('ЗАБАНИТЬ', 'btn--red', () => {
        if (!confirm(`Забанить ${p.name} (#${p.tag})?`)) return;
        act('ban', { why: why.value, hours: Number(term.value) }, 'Игрок забанен');
      }));
    }

    const mute = panel('ЧАТ', 'Запрет писать в чат команды. Играть не мешает. Писать в чат может только игрок с логином.');
    if (p.mute) {
      mute.append(node('span', 'setting-note', `Запрещено ${p.mute.until ? 'до ' + when(p.mute.until) : 'навсегда'}${p.mute.why ? ': ' + p.mute.why : ''}`),
        btn('РАЗРЕШИТЬ ЧАТ', 'btn--green', () => act('unmute', {}, 'Чат снова разрешён')));
    } else {
      const why = input('text', '', 'Причина — её увидит игрок');
      why.maxLength = 120;
      const term = select(BAN_TERMS, 24);
      mute.append(why, term, btn('ЗАПРЕТИТЬ ЧАТ', 'btn--red', () => act('mute', { why: why.value, hours: Number(term.value) }, 'Писать в чат игроку запрещено')));
    }

    if (!p.login) return;
    const acc = panel('ВХОД', `Логин ${p.login}. Новый пароль передай игроку сам — старый перестанет подходить.`);
    const pass = input('text', '', 'Новый пароль');
    pass.autocomplete = 'off';
    acc.append(pass, btn('СМЕНИТЬ ПАРОЛЬ', '', () => act('password', { password: pass.value }, 'Пароль сменён')),
      btn('ВЫКИНУТЬ СО ВСЕХ УСТРОЙСТВ', 'btn--red', () => {
        if (!confirm(`Выкинуть ${p.name} со всех устройств? Вернуться можно только по паролю.`)) return;
        act('kick', {}, 'Вход на всех устройствах сброшен');
      }));
  }

  function paintFriends(p) {
    const row = panel('ДРУЗЬЯ', '');
    for (const f of p.friends) row.appendChild(btn(`${f.name} #${f.tag}`, '', () => openPlayer(f.tag)));
  }

  function paintPast(p) {
    const row = panel('СНИМКИ ПРОФИЛЯ', 'Снимок делается сам раз в шесть часов игры и перед каждой правкой из панели. Откат сам станет снимком — его можно откатить обратно.');
    row.classList.add('adm-col');
    if (!p.past.length) row.appendChild(node('span', 'setting-note', 'Снимков пока нет.'));
    for (const s of p.past.slice().reverse()) {
      const line = node('div', 'adm-past');
      line.append(node('span', '', `${when(s.at)} · ${s.why} · ${s.name} · трофеи ${s.trophies} · версия ${s.rev}`),
        btn('ОТКАТИТЬ', '', () => {
          if (!confirm(`Откатить профиль ${p.name} на снимок от ${when(s.at)}?`)) return;
          act('rollback', { i: s.i }, 'Профиль откачен — игра игрока подхватит его с ближайшим откликом');
        }));
      row.appendChild(line);
    }
  }

  function paintDanger(p) {
    const row = panel('СТЕРЕТЬ И УДАЛИТЬ', 'Стереть — начать прогресс с нуля, оставив тег, логин, ник и друзей. Удалить — аккаунта больше нет, тег свободен.');
    row.appendChild(btn('СТЕРЕТЬ ПРОГРЕСС', 'btn--red', () => {
      if (!confirm(`Стереть весь прогресс ${p.name}? Снимок перед этим сохранится.`)) return;
      act('wipe', {}, 'Прогресс стёрт');
    }));
    if (p.admin) return;
    row.appendChild(btn('УДАЛИТЬ АККАУНТ', 'btn--red', async () => {
      const typed = prompt(`Удаление не отменить. Впиши тег ${p.tag}, чтобы удалить ${p.name}:`);
      if (typed == null) return;
      if (cleanTag(typed) !== p.tag) { say('Тег не совпал — ничего не удалено', false); return; }
      const r = await ask('remove', { tag: p.tag });
      if (!r.ok) { say(r.why, false); return; }
      state.player = null;
      state.say = `Аккаунт ${p.name} #${p.tag} удалён`;
      state.good = true;
      loadList();
    }));
  }

  /* ---- журнал ---- */

  async function loadLog() {
    const r = await ask('log');
    state.log = r.ok ? r.rows : null;
    state.why = r.ok ? '' : r.why;
    paint();
  }

  function paintLog() {
    const list = node('div', 'panel adm-list');
    if (state.why) list.appendChild(node('div', 'lb-empty', state.why));
    else if (!state.log) list.appendChild(node('div', 'lb-empty', 'Загружаем журнал…'));
    else if (!state.log.length) list.appendChild(node('div', 'lb-empty', 'В журнале пока пусто'));
    else {
      for (const e of state.log) {
        const line = node('div', 'adm-log');
        line.append(
          node('small', '', `${when(e.at)} · ${timeAgo(e.at)}`),
          node('span', '', `${e.byName} (#${e.by}) — ${ACT_NAMES[e.act] || e.act}`),
        );
        if (e.tag) {
          const who = node('button', 'adm-link', `${e.name} #${e.tag}`);
          who.type = 'button';
          who.onclick = () => { Sfx.tap(); openPlayer(e.tag); };
          line.appendChild(who);
        }
        if (e.note) line.appendChild(node('small', 'setting-note', e.note));
        list.appendChild(line);
      }
    }
    root.appendChild(list);
  }

  /* ---- чат ---- */

  async function loadChat() {
    const r = await ask('chat');
    state.chat = r.ok ? r : null;
    state.why = r.ok ? '' : r.why;
    paint();
  }

  function paintChat() {
    const bar = panel('ЧАТ КОМАНД', 'Свежие сообщения всех команд, новые сверху; помнятся до перезапуска сервера. Мат уже закрыт решётками. Удалённое пропадает и у тех, кто в команде. Запрет писать — в профиле автора.');
    bar.appendChild(btn('ОБНОВИТЬ', '', loadChat));
    if (state.say) root.appendChild(node('div', 'adm-say' + (state.good ? ' is-good' : ''), state.say));
    const list = node('div', 'panel adm-list');
    const r = state.chat;
    if (state.why) list.appendChild(node('div', 'lb-empty', state.why));
    else if (!r) list.appendChild(node('div', 'lb-empty', 'Загружаем чат…'));
    else if (!r.rows.length) list.appendChild(node('div', 'lb-empty', 'В чатах пока тихо'));
    else {
      for (const m of r.rows) {
        const line = node('div', 'adm-log');
        line.append(node('small', '', `${when(m.at)} · команда ${m.code}${m.gone ? ' (распалась)' : ''}`));
        const who = node('button', 'adm-link', `${m.name} #${m.tag}`);
        who.type = 'button';
        who.onclick = () => { Sfx.tap(); openPlayer(m.tag); };
        line.append(who, node('span', '', m.text), btn('УДАЛИТЬ', 'btn--red', async () => {
          const d = await ask('chatdrop', { id: m.id });
          if (!d.ok) { say(d.why, false); return; }
          state.chat = d;
          say('Сообщение удалено', true);
        }));
        list.appendChild(line);
      }
    }
    root.appendChild(list);
  }

  /* ---- отчёты ---- */

  async function loadReports() {
    const r = await ask('reports', { kind: state.reportKind });
    state.reports = r.ok ? r : null;
    state.why = r.ok ? '' : r.why;
    paint();
  }

  function paintReports() {
    const bar = panel('ОТЧЁТЫ', 'Ошибки игра шлёт сама, одинаковые склеиваются в одну строку со счётчиком. Сообщения игроки пишут из настроек. Разобранное — убрать.');
    const kind = select([['', 'Все'], ['error', 'Ошибки игры'], ['user', 'Сообщения игроков']], state.reportKind);
    kind.onchange = () => { state.reportKind = kind.value; loadReports(); };
    bar.append(kind, btn('ОБНОВИТЬ', '', loadReports));
    if (state.reports?.errors) {
      bar.appendChild(btn('УБРАТЬ ВСЕ ОШИБКИ', 'btn--red', async () => {
        if (!confirm(`Убрать все ошибки (${state.reports.errors})? Сообщения игроков останутся.`)) return;
        await ask('reportdrop', { kind: 'error' });
        loadReports();
      }));
    }

    const list = node('div', 'panel adm-list');
    const r = state.reports;
    if (state.why) list.appendChild(node('div', 'lb-empty', state.why));
    else if (!r) list.appendChild(node('div', 'lb-empty', 'Загружаем отчёты…'));
    else if (!r.rows.length) list.appendChild(node('div', 'lb-empty', 'Отчётов нет — всё спокойно'));
    else {
      if (r.total > r.rows.length) list.appendChild(node('div', 'setting-note', `Показаны ${r.rows.length} свежих из ${r.total}.`));
      for (const rep of r.rows) list.appendChild(reportRow(rep));
    }
    root.appendChild(list);
  }

  /* Отчёт: что, сколько раз, от кого (тег ведёт в профиль — оттуда
     можно ответить письмом), где и на чём. Стек и ошибки перед
     сообщением — под катом: они длинные, а нужны не всегда. */
  function reportRow(rep) {
    const box = node('div', 'adm-report');
    const head = node('div', 'adm-row');
    head.append(
      node('span', 'adm-badge' + (rep.kind === 'user' ? ' is-admin' : ' is-bad'), rep.kind === 'user' ? 'СООБЩЕНИЕ' : 'ОШИБКА'),
      node('small', 'setting-note', rep.n > 1
        ? `${rep.n} раз · первый ${when(rep.at)} · последний ${timeAgo(rep.last)}`
        : `${when(rep.at)} · ${timeAgo(rep.at)}`),
    );
    for (const tag of rep.tags) {
      const who = node('button', 'adm-link', (rep.tags.length === 1 && rep.name ? rep.name + ' ' : '') + '#' + tag);
      who.type = 'button';
      who.onclick = () => { Sfx.tap(); openPlayer(tag); };
      head.appendChild(who);
    }
    head.appendChild(btn('РАЗОБРАНО', 'btn--green', async () => {
      await ask('reportdrop', { id: rep.id });
      loadReports();
    }));
    box.appendChild(head);
    box.appendChild(node('div', 'adm-report-text', rep.text));
    const facts = [rep.src, rep.where, rep.screen, rep.ua, rep.page, rep.ver ? 'протокол ' + rep.ver : ''].filter(Boolean);
    if (facts.length) box.appendChild(node('small', 'setting-note', facts.join(' · ')));
    const more = [rep.stack, rep.recent?.length ? 'Последние ошибки у игрока:\n' + rep.recent.join('\n') : ''].filter(Boolean).join('\n\n');
    if (more) {
      const d = node('details', 'adm-report-more');
      d.append(node('summary', '', rep.stack ? 'Стек' : 'Ошибки перед сообщением'), node('pre', '', more));
      box.appendChild(d);
    }
    return box;
  }

  /* ---- статистика бойцов ---- */

  async function loadHeroStats() {
    const r = await ask('heroes', state.heroFilter);
    state.heroStats = r.ok ? r : null;
    state.why = r.ok ? '' : r.why;
    paint();
  }

  function paintHeroStats() {
    const f = state.heroFilter;
    const bar = panel('БОЙЦЫ', 'Только живые игроки: боты не входят. Бой с ботами присылает игра, сетевой записывает сервер.');
    const mode = select([['', 'Все режимы'], ...RANKED.map((id) => [id, MODE_UI[id]?.name || id])], f.mode);
    const src = select([['', 'Все бои'], ['bots', 'С ботами'], ['net', 'Сетевые']], f.src);
    const days = select([[0, 'Всё время'], [1, 'Сутки'], [7, '7 дней'], [30, '30 дней']], f.days);
    mode.onchange = () => { f.mode = mode.value; loadHeroStats(); };
    src.onchange = () => { f.src = src.value; loadHeroStats(); };
    days.onchange = () => { f.days = Number(days.value); loadHeroStats(); };
    bar.append(mode, src, days, btn('ОБНОВИТЬ', '', loadHeroStats));
    if (state.say) root.appendChild(node('div', 'adm-say' + (state.good ? ' is-good' : ''), state.say));

    const s = state.heroStats;
    const list = node('div', 'panel adm-list');
    if (state.why) list.appendChild(node('div', 'lb-empty', state.why));
    else if (!s) list.appendChild(node('div', 'lb-empty', 'Считаем…'));
    else if (!s.rows.length) list.appendChild(node('div', 'lb-empty', 'Под этот отбор матчей пока нет'));
    else {
      list.appendChild(node('div', 'setting-note',
        `Матчей: ${s.total} (всего хранится ${s.kept}${s.oldest ? ', с ' + when(s.oldest) : ''}). `
        + 'В скобках — где доля побед лежит на самом деле (95%): пока интервал шире двадцати процентов, выводов не делать. '
        + 'С ботами доля побед зависит и от их навыка, а он растёт с трофеями, — поэтому рядом средние трофеи. '
        + `Бледные строки — меньше ${FEW} матчей.`));
      const table = node('table', 'adm-stats-table');
      const head = node('tr');
      for (const t of ['Боец', 'Матчей', 'Побед', 'Место', 'Убийств / смертей', 'Урон / мин', 'Лечение / мин', 'Бой, с', 'Ур.', 'Трофеи', 'Игроков']) head.appendChild(node('th', '', t));
      table.appendChild(head);
      for (const r of s.rows) {
        const tr = node('tr', r.n < FEW ? 'is-few' : '');
        const h = HEROES[r.hero];
        const name = node('td', '', h?.name || r.hero);
        if (h) name.style.color = rarityOf(h).color;
        tr.append(
          name,
          node('td', '', `${r.n} · ${pct(r.share)}`),
          node('td', '', `${pct(r.win)} (${pct(r.lo)}–${pct(r.hi)})${r.draw ? ` · ничьих ${pct(r.draw)}` : ''}`),
          node('td', '', r.place ? one(r.place) : '—'),
          node('td', '', `${one(r.kills)} / ${one(r.deaths)}`),
          node('td', '', String(Math.round(r.dpm))),
          node('td', '', r.hpm >= 1 ? String(Math.round(r.hpm)) : '—'),
          node('td', '', String(Math.round(r.len))),
          node('td', '', one(r.lv)),
          node('td', '', String(Math.round(r.tr))),
          node('td', '', String(r.players)),
        );
        table.appendChild(tr);
      }
      const wrap = node('div', 'adm-table-wrap');
      wrap.appendChild(table);
      list.appendChild(wrap);
    }
    root.appendChild(list);

    const reset = panel('НАЧАТЬ ЗАНОВО', 'После правки баланса старые матчи сыграны другими бойцами. Стирает все записи; вчерашнее состояние остаётся в ежесуточной копии сервера.');
    reset.appendChild(btn('СТЕРЕТЬ СТАТИСТИКУ', 'btn--red', async () => {
      if (!confirm('Стереть статистику бойцов целиком?')) return;
      const r = await ask('heroesclear');
      say(r.ok ? `Стёрто матчей: ${r.dropped}` : r.why, r.ok);
      loadHeroStats();
    }));
  }

  /* ---- карты: ротация ---- */

  async function loadMaps() {
    const r = await ask('rotation');
    state.rotation = r.ok ? r : null;
    state.why = r.ok ? '' : r.why;
    paint();
  }

  /* Назначить карту. Ответ сервера — та же ротация, уже с назначением.
     Свою игру отклик обновляет сразу (poke), не через минуту: админ видит
     новую карту в меню, едва закрыв панель. */
  async function pinMap(mode, when, map, done) {
    const r = await ask('pin', { mode, when, map });
    if (!r.ok) { say(r.why, false); return; }
    state.rotation = r;
    await Account.poke();
    say(done, true);
  }

  const mapName = (id) => entry(id)?.map.name || id;

  function paintMaps() {
    const bar = panel('КАРТЫ', 'Что сейчас в ротации у каждого режима. «Срочно» меняет карту сразу — до конца этой смены, потом круг идёт как шёл. «Следующая» — карта на следующую смену. Идущие бои доигрываются на своей карте. Игры в сети увидят смену в течение минуты.');
    bar.appendChild(btn('ОБНОВИТЬ', '', loadMaps));
    if (state.say) root.appendChild(node('div', 'adm-say' + (state.good ? ' is-good' : ''), state.say));
    const r = state.rotation;
    const list = node('div', 'panel adm-list');
    root.appendChild(list);
    if (state.why) { list.appendChild(node('div', 'lb-empty', state.why)); return; }
    if (!r) { list.appendChild(node('div', 'lb-empty', 'Загружаем ротацию…')); return; }
    const mins = Math.ceil(r.until / 60000);
    list.appendChild(node('div', 'setting-note', `Смена карт через ${Math.floor(mins / 60)} ч ${mins % 60} мин.`));
    for (const m of r.modes) list.appendChild(mapRow(m));
  }

  /* Режим: сейчас и следом, у каждого — выбор карты из круга и сброс
     назначения, если оно есть. */
  function mapRow(m) {
    const box = node('div', 'adm-report');
    box.appendChild(node('b', '', MODE_UI[m.mode]?.name || m.mode));
    const line = (label, when, id, pinned, clock) => {
      const row = node('div', 'adm-row');
      row.appendChild(node('span', '', `${label}: ${mapName(id)}`));
      if (pinned) row.appendChild(node('span', 'adm-badge is-admin', 'НАЗНАЧЕНА'));
      const pick = select(m.order.map((x) => [x, mapName(x)]), id);
      row.appendChild(pick);
      row.appendChild(btn(when === 'now' ? 'СМЕНИТЬ СРОЧНО' : 'НАЗНАЧИТЬ', when === 'now' ? 'btn--red' : 'btn--gold', () => {
        if (pick.value === id) { say('Эта карта уже стоит', false); return; }
        if (when === 'now' && !confirm(`Сменить карту режима «${MODE_UI[m.mode]?.name || m.mode}» на «${mapName(pick.value)}» прямо сейчас?`)) return;
        pinMap(m.mode, when, pick.value, when === 'now' ? 'Карта сменена' : 'Следующая карта назначена');
      }));
      if (pinned) {
        row.appendChild(btn('ПО КРУГУ', '', () => pinMap(m.mode, when, '', `Снова по кругу: ${mapName(clock)}`)));
      }
      return row;
    };
    box.append(
      line('Сейчас', 'now', m.now, m.nowPinned, m.nowClock),
      line('Следующая', 'next', m.next, m.nextPinned, m.nextClock),
    );
    return box;
  }

  /* ---- себе: прежнее админ-меню ---- */

  function paintSelf() {
    const mine = (text, cls, fn) => btn(text, cls, () => { fn(); changed(); paint(); });

    const money = panel('РЕСУРСЫ', `Монеты ${Profile.coins} · гемы ${Profile.gems} · очки силы ${Profile.power} · удвоитель ${Profile.doubler}`);
    for (const [kind, amount, name] of GIFTS) money.appendChild(mine(`+${amount} ${name}`, 'btn--gold', () => Admin.give(kind, amount)));

    const pass = Profile.pass;
    const passRow = panel('AZURE PASS', `Уровень ${pass.level} · опыт ${pass.xp} · ${Admin.premium ? 'премиум' : 'бесплатный'}`);
    passRow.appendChild(mine('+500 XP', 'btn--green', () => Admin.give('xp', 500)));
    passRow.appendChild(mine('+5000 XP', 'btn--green', () => Admin.give('xp', 5000)));
    passRow.appendChild(mine(Admin.premium ? 'УБРАТЬ ПРЕМИУМ' : 'ДАТЬ ПРЕМИУМ', '', () => Admin.setPremium(!Admin.premium)));

    const boxes = panel('ЯЩИКИ', 'Настоящие: содержимое начисляется в профиль.');
    for (const kind of BOX_ORDER) {
      boxes.appendChild(btn(boxType(kind).name, 'btn--gold', () => openBox({ kind, loot: Admin.box(kind), onClose: () => { changed(); paint(); } })));
    }

    const all = panel('ВСЕ БОЙЦЫ', `Трофеев всего ${Profile.totalTrophies}, рекорд ${Profile.trophyBest}.`);
    all.appendChild(mine('ОТКРЫТЬ И ПРОКАЧАТЬ ВСЕХ', 'btn--gold', () => Profile.unlockAllHeroes()));
    all.appendChild(mine(`+${TROPHY_STEP} ТРОФЕЕВ КАЖДОМУ`, '', () => { for (const h of HERO_LIST) Admin.setTrophies(h.id, Profile.trophies(h.id) + TROPHY_STEP); }));

    const list = node('div', 'panel adm-heroes');
    for (const h of byRarity(HERO_LIST)) list.appendChild(selfHero(h, mine));
    root.appendChild(list);

    const reset = panel('СБРОС', 'Стереть профиль целиком и начать новым игроком. Не отменить.');
    reset.appendChild(btn('СТЕРЕТЬ ПРОФИЛЬ', 'btn--red', () => {
      if (!confirm('Стереть профиль целиком? Всё накопленное пропадёт.')) return;
      Admin.reset();
      /* Новый игрок — и новый гость: иначе чистый профиль уехал бы
         на сервер поверх прежнего аккаунта. */
      Account.forget();
      location.reload();
    }));
  }

  /* Строка своего бойца: открыт ли, уровень, силы, трофеи. */
  function selfHero(h, mine) {
    const row = node('div', 'adm-hero');
    const name = node('span', 'adm-name');
    const b = node('b', '', h.name);
    b.style.color = rarityOf(h).color;
    const open = Profile.unlocked(h.id);
    const stars = starPowersOf(h);
    const owned = stars.filter((sp) => Profile.hasStar(h.id, sp.id)).length;
    name.append(b, node('span', 'setting-note', open
      ? `ур. ${Profile.level(h.id)} · силы ${owned}/${stars.length} · трофеи ${Profile.trophies(h.id)}`
      : 'закрыт'));
    row.appendChild(name);

    const tools = node('span', 'adm-tools');
    if (!open) {
      tools.appendChild(mine('ОТКРЫТЬ', 'btn--green', () => Admin.openHero(h.id)));
    } else {
      const lvl = Profile.level(h.id);
      tools.appendChild(mine('УР −', '', () => Admin.setLevel(h.id, lvl - 1)));
      tools.appendChild(mine('УР +', '', () => Admin.setLevel(h.id, lvl + 1)));
      tools.appendChild(mine('МАКС', 'btn--gold', () => Admin.setLevel(h.id, MAX_LEVEL)));
      if (owned < stars.length) tools.appendChild(mine('СИЛЫ', 'btn--green', () => Admin.giveStars(h.id)));
      tools.appendChild(mine('ТРОФ −', '', () => Admin.setTrophies(h.id, Profile.trophies(h.id) - TROPHY_STEP)));
      tools.appendChild(mine('ТРОФ +', '', () => Admin.setTrophies(h.id, Profile.trophies(h.id) + TROPHY_STEP)));
    }
    row.appendChild(tools);
    return row;
  }

  return {
    open() {
      state.say = '';
      if (!Account.isAdmin) state.tab = 'self';
      else if (state.tab === 'players' && !state.player) loadList();
      else if (state.tab === 'log') loadLog();
      else if (state.tab === 'reports') loadReports();
      else if (state.tab === 'chat') loadChat();
      else if (state.tab === 'heroes') loadHeroStats();
      else if (state.tab === 'maps') loadMaps();
      paint(true);
    },
  };
}
