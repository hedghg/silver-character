/**
 * Лицо аккаунта (docs/plans/accounts.md): экран первого запуска, панель
 * AzureStars ID и карточка аккаунта в боковом меню. Что происходит за
 * кнопками — net/account.js.
 *
 * Экран первого запуска — по референсу Brawl Stars: одна строка «как тебя
 * зовут» и кнопка, а вход для тех, кто уже играл, — маленькой плашкой
 * в углу. Главное на экране — начать играть, и ничто не должно выглядеть
 * обязательным шагом, кроме имени.
 *
 * Всё остальное про аккаунт живёт в панели ID, и она нарочно не похожа
 * на игру: светлая, плоская, без обводок, как Supercell ID. Логин, пароль
 * и устройства — это не часть боя, а служба рядом с ним, и человек должен
 * с одного взгляда понимать, что здесь он распоряжается аккаунтом, а не
 * тратит монеты.
 */
import { Profile } from '@as/ui/profile.js';
import { Account } from '@as/net/account.js';
import { featureOn } from '@as/platform/index.js';
import { NAME_MAX, NAME_RULES, typingName } from '@as/progression/names.js';
import { LOGIN_MAX, PASSWORD_MAX, cleanLogin, loginProblem, passwordProblem } from '@as/net/protocol.js';
import { plural } from '@as/progression/quests.js';
import { HERO_LIST } from '@as/heroes/index.js';
import { drawIcon } from '@as/ui/cosmetics.js';
import { canvasOf } from '@as/ui/lobby.js';
import { Sfx } from '@as/core/audio.js';

const node = (tag, cls = '', text = '') => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};

const stage = () => document.getElementById('stage');

/* Сколько длится уход панели и экрана — столько же, сколько переход
   в game.css: убирать узел раньше значит оборвать анимацию. */
const LEAVE_MS = 420;

/* Значки панели — линии в одну толщину, как у Supercell ID: картинок
   в игре нет, а контурный значок из пары путей рисуется разметкой. */
const ICONS = {
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8 20 3M16 7l3 3M13.5 9.5l2 2"/>',
  cloud: '<path d="M7 19h10.5a4.5 4.5 0 0 0 .4-9A6.5 6.5 0 0 0 5.6 9.6 4.8 4.8 0 0 0 7 19z"/>',
  devices: '<rect x="2" y="4" width="14" height="10" rx="1.5"/><path d="M1 17.5h16"/><rect x="18" y="8" width="5" height="12" rx="1.2"/>',
  swap: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18.5h2"/>',
};

function icon(name, cls = '') {
  const el = node('span', 'sid-ico ' + cls);
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return el;
}

/* Узор фона — звёзды, повёрнутые вразнобой, как черепа на экране
   оригинала: фон должен читаться как «экран игры», а не как пустая
   заливка. Рисуется один раз в плитку и повторяется CSS. */
let patternUrl = '';
function pattern() {
  if (patternUrl) return patternUrl;
  const S = 180;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const star = (x, y, r, turn) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const k = i % 2 ? 0.46 : 1;
      ctx.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(120, 190, 255, .16)';
    ctx.strokeStyle = 'rgba(8, 40, 110, .22)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  };
  star(45, 50, 30, -0.25);
  star(135, 140, 30, 0.3);
  patternUrl = cv.toDataURL();
  return patternUrl;
}

/* Имя вводится по тем же правилам, что и в профиле: поле просто не
   принимает то, чего в имени быть не может. */
function nameField(input) {
  input.maxLength = NAME_MAX * 2;   // обрезка — по символам, см. ui/lobby.js
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.oninput = () => {
    const raw = input.value;
    const clean = typingName(raw);
    if (clean === raw) return;
    const at = Math.max(0, (input.selectionStart ?? raw.length) - (raw.length - clean.length));
    input.value = clean;
    input.setSelectionRange(at, at);
  };
}

/* Перезапуск анимации отказа: на повторную ошибку строка должна дрогнуть
   снова, а класс, оставшийся с прошлого раза, анимацию не повторит. */
function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

/**
 * Экран первого запуска. Промис разрешается, когда имя выбрано или
 * человек вошёл в свой аккаунт, — тогда пора в лобби.
 */
export function showWelcome() {
  return new Promise((done) => {
    const root = node('section', 'screen welcome');
    root.style.setProperty('--welcome-pattern', `url(${pattern()})`);

    const corner = node('div', 'welcome-corner');
    corner.append(node('span', 'welcome-corner-q', 'Играл раньше?'));
    const signIn = node('button', 'welcome-id');
    signIn.append(node('b', 'welcome-id-badge', 'ID'), node('span', '', 'ВОЙТИ'));
    corner.append(signIn);

    const middle = node('div', 'welcome-mid');
    const title = node('h1', 'welcome-title', 'Добро пожаловать в AzureStars!');
    const ask = node('label', 'welcome-ask', 'Как тебя зовут?');
    const row = node('div', 'welcome-row');
    const input = node('input', 'welcome-input');
    input.id = 'welcomeName';
    ask.htmlFor = input.id;
    nameField(input);
    const ok = node('button', 'btn welcome-ok', 'ОК');
    row.append(input, ok);
    const hint = node('div', 'welcome-hint', NAME_RULES);
    middle.append(title, ask, row, hint);
    /* Входа в чужой аккаунт на площадке без серверов нет — и подписи к нему тоже. */
    root.append(...(featureOn('accounts') ? [corner, middle] : [middle]));
    stage().appendChild(root);
    setTimeout(() => input.focus(), 0);

    let leaving = false;
    const finish = () => {
      if (leaving) return;
      leaving = true;
      /* Лобби уже нарисовано под экраном — он растворяется поверх него,
         а не исчезает рывком. */
      root.classList.add('leaving');
      setTimeout(() => { root.remove(); done(); }, LEAVE_MS);
    };

    const submit = () => {
      const problem = Profile.chooseName(input.value);
      Sfx.tap();
      if (problem) {
        hint.textContent = problem;
        hint.classList.add('bad');
        shake(row);
        input.focus();
        return;
      }
      /* Гость заводится в фоне: ждать сервер, чтобы пустить в игру,
         незачем — без него игра та же. */
      Account.welcome();
      finish();
    };
    ok.onclick = submit;
    input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    input.addEventListener('input', () => { hint.textContent = NAME_RULES; hint.classList.remove('bad'); });

    signIn.onclick = () => {
      Sfx.tap();
      openId({ signedIn: finish, closed: () => input.focus() });
    };
  });
}

/* ---- панель ID: общие куски ---- */

/** Кнопка панели; `busy` крутит на ней колесо, пока идёт запрос. */
function button(text, tone = '') {
  const b = node('button', 'sid-btn ' + tone);
  b.type = 'button';
  b.append(node('span', '', text));
  return b;
}

/* Кнопка на время запроса: колесо вместо текста и без повторных нажатий. */
async function busy(btn, work) {
  if (btn.classList.contains('busy')) return undefined;
  btn.classList.add('busy');
  btn.disabled = true;
  try { return await work(); } finally {
    btn.classList.remove('busy');
    btn.disabled = false;
  }
}

function field({ label, type = 'text', max = 64, autocomplete = 'off' }) {
  const wrap = node('label', 'sid-field');
  wrap.append(node('span', '', label));
  const input = node('input', 'sid-input');
  input.type = type;
  input.maxLength = max;
  input.autocomplete = autocomplete;
  input.spellcheck = false;
  input.autocapitalize = 'off';
  wrap.append(input);
  return { wrap, input };
}

/* Строка отказа под формой. Пустая держит место, чтобы форма не прыгала. */
function sayLine() {
  const say = node('div', 'sid-say');
  say.set = (text) => {
    say.textContent = text || '';
    say.classList.toggle('on', !!text);
    if (text) shake(say);
  };
  return say;
}

function card(title = '', cls = '') {
  const c = node('section', 'sid-card ' + cls);
  if (title) c.append(node('h3', 'sid-card-title', title));
  return c;
}

/* Порядковый номер в --i раскладывает появление карточек лесенкой. */
function stagger(pane) {
  [...pane.children].forEach((el, i) => el.style.setProperty('--i', i));
  return pane;
}

const LOGIN_FIELD = { label: 'Логин', max: LOGIN_MAX, autocomplete: 'username' };
const PASSWORD = (label, autocomplete) => ({ label, type: 'password', max: PASSWORD_MAX, autocomplete });

function ago(t) {
  if (!t) return 'в этом сеансе ещё не было';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 10) return 'только что';
  if (s < 60) return `${s} с назад`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} мин назад`;
  return new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

const onPhone = () => matchMedia?.('(pointer: coarse)').matches;

/* ---- панель ID: вкладки ---- */

/** Вход в аккаунт с логином — и с экрана имени, и из вкладки «Сменить аккаунт». */
function signInForm(ok) {
  const box = node('div', 'sid-form');
  const login = field(LOGIN_FIELD);
  const pass = field(PASSWORD('Пароль', 'current-password'));
  const say = sayLine();
  const go = button('ВОЙТИ');
  box.append(login.wrap, pass.wrap, say, go);
  const submit = () => busy(go, async () => {
    Sfx.tap();
    say.set('');
    if (!cleanLogin(login.input.value) || !pass.input.value) return say.set('Введи логин и пароль');
    const why = await Account.signIn(login.input.value, pass.input.value);
    if (why) return say.set(why);
    go.classList.add('done');
    ok();
  });
  go.onclick = submit;
  box.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  box.first = login.input;
  return box;
}

function profilePane(ui) {
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Профиль'));

  const who = card('', 'sid-who');
  const tagRow = node('div', 'sid-tag');
  tagRow.append(node('span', 'sid-tag-hash', '#'), node('b', '', Profile.tag));
  const copy = node('button', 'sid-copy');
  copy.type = 'button';
  copy.append(icon('copy'), node('span', '', 'Копировать'));
  /* Тег — то, что диктуют другу, поэтому он копируется одним нажатием. */
  copy.onclick = async () => {
    Sfx.tap();
    try { await navigator.clipboard.writeText('#' + Profile.tag); } catch { return; }
    copy.classList.add('copied');
    copy.lastChild.textContent = 'Скопировано';
    setTimeout(() => { copy.classList.remove('copied'); copy.lastChild.textContent = 'Копировать'; }, 1600);
  };
  tagRow.append(copy);
  who.append(node('div', 'sid-who-name', Profile.name), tagRow);
  pane.append(who);

  const stats = node('div', 'sid-stats');
  const opened = HERO_LIST.filter((h) => Profile.unlocked(h.id)).length;
  for (const [label, value] of [
    ['Трофеи', Profile.totalTrophies],
    ['Рекорд', Profile.trophyBest],
    ['Бойцы', `${opened} / ${HERO_LIST.length}`],
    ['Матчи', Profile.matchesPlayed],
  ]) {
    const s = node('div', 'sid-stat');
    s.append(node('b', '', String(value)), node('span', '', label));
    stats.append(s);
  }
  pane.append(stats);

  const kind = card('Аккаунт');
  const rows = node('dl', 'sid-rows');
  const row = (k, v) => rows.append(node('dt', '', k), node('dd', '', v));
  row('Вход', Account.login ? `по логину «${Account.login}»` : 'гость — только это устройство');
  if (Account.created) row('Заведён', new Date(Account.created).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }));
  kind.append(rows);
  pane.append(kind);

  if (!Account.login) {
    const offer = card('', 'sid-offer');
    offer.append(
      node('b', '', 'Прогресс держится на этом браузере'),
      node('p', '', 'Привяжи логин и пароль — и входи с любого устройства. Очистка браузера тогда ничего не сотрёт.'),
    );
    const go = button('ПРИВЯЗАТЬ ЛОГИН', 'sid-btn--light');
    go.onclick = () => { Sfx.tap(); ui.select('login'); };
    offer.append(go);
    pane.append(offer);
  }
  return stagger(pane);
}

/**
 * Привязка логина — шагами, как регистрация Supercell ID: логин, пароль,
 * готово. Почты нет, поэтому и шага подтверждения нет: вместо него —
 * честное предупреждение, что пароль не восстановить.
 */
function bindPane() {
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Привязать логин'));
  const box = card('', 'sid-steps');
  const rail = node('ol', 'sid-rail');
  const names = ['Логин', 'Пароль', 'Готово'];
  for (const n of names) rail.append(node('li', '', n));
  const dot = node('i', 'sid-rail-dot');
  rail.append(dot);
  const view = node('div', 'sid-steps-view');
  const track = node('div', 'sid-steps-track');
  view.append(track);
  box.append(rail, view);
  pane.append(box);

  let at = 0;
  const go = (i) => {
    at = i;
    track.style.transform = `translateX(${-100 * i}%)`;
    box.style.setProperty('--step', i);
    box.classList.toggle('last', i === names.length - 1);
    [...rail.children].forEach((li, k) => {
      li.classList.toggle('now', k === i);
      li.classList.toggle('past', k < i);
    });
    /* Невидимые шаги не должны ловить Tab: иначе фокус уехал бы
       в поле соседнего шага за краем. */
    [...track.children].forEach((s, k) => { s.inert = k !== i; });
    const first = track.children[i].querySelector('input, button');
    setTimeout(() => first?.focus(), 360);
  };

  /* Шаг 1: логин */
  const s1 = node('div', 'sid-step');
  s1.append(node('p', 'sid-note', 'Логин — латиница, цифры и _. По нему тебя узнает игра на любом устройстве, и он не меняется.'));
  const login = field(LOGIN_FIELD);
  const say1 = sayLine();
  const next = button('ДАЛЕЕ');
  s1.append(login.wrap, say1, next);
  const toPassword = () => {
    Sfx.tap();
    const problem = loginProblem(cleanLogin(login.input.value));
    if (problem) return say1.set(problem);
    say1.set('');
    go(1);
  };
  next.onclick = toPassword;
  login.input.onkeydown = (e) => { if (e.key === 'Enter') toPassword(); };

  /* Шаг 2: пароль */
  const s2 = node('div', 'sid-step');
  s2.append(node('p', 'sid-note sid-note--warn', 'Почты нет, поэтому забытый пароль не восстановить. Запиши его.'));
  const pass = field(PASSWORD('Пароль', 'new-password'));
  const again = field(PASSWORD('Пароль ещё раз', 'new-password'));
  const say2 = sayLine();
  const pair = node('div', 'sid-pair');
  const back = button('НАЗАД', 'sid-btn--ghost');
  const bind = button('ПРИВЯЗАТЬ');
  pair.append(back, bind);
  s2.append(pass.wrap, again.wrap, say2, pair);
  back.onclick = () => { Sfx.tap(); go(0); };
  const submit = () => busy(bind, async () => {
    Sfx.tap();
    say2.set('');
    const problem = passwordProblem(pass.input.value);
    if (problem) return say2.set(problem);
    if (pass.input.value !== again.input.value) return say2.set('Пароли не совпадают');
    const why = await Account.bind(login.input.value, pass.input.value);
    if (!why) { done.querySelector('b').textContent = `Логин «${Account.login}» привязан`; go(2); return; }
    /* Занятый логин — ошибка первого шага, туда и вернуть. */
    if (/логин/i.test(why)) { go(0); say1.set(why); return; }
    say2.set(why);
  });
  bind.onclick = submit;
  s2.onkeydown = (e) => { if (e.key === 'Enter') submit(); };

  /* Шаг 3: готово */
  const s3 = node('div', 'sid-step sid-step--done');
  const mark = node('div', 'sid-mark');
  mark.append(icon('check'));
  const done = node('div', 'sid-done');
  done.append(node('b', '', ''), node('p', '', 'Теперь на другом устройстве нажми «ID · Войти» на экране имени или «Сменить аккаунт» здесь.'));
  s3.append(mark, done);

  track.append(s1, s2, s3);
  go(0);
  return stagger(pane);
}

function passwordCard() {
  const c = card('Сменить пароль');
  const old = field(PASSWORD('Старый пароль', 'current-password'));
  const pass = field(PASSWORD('Новый пароль', 'new-password'));
  const again = field(PASSWORD('Новый ещё раз', 'new-password'));
  const say = sayLine();
  const go = button('СМЕНИТЬ ПАРОЛЬ');
  c.append(old.wrap, pass.wrap, again.wrap, say, go);
  const submit = () => busy(go, async () => {
    Sfx.tap();
    say.set('');
    const problem = passwordProblem(pass.input.value);
    if (problem) return say.set(problem);
    if (pass.input.value !== again.input.value) return say.set('Пароли не совпадают');
    const why = await Account.changePassword(old.input.value, pass.input.value);
    if (why) return say.set(why);
    for (const f of [old, pass, again]) f.input.value = '';
    say.set('');
    say.textContent = 'Пароль сменён';
    say.classList.add('on', 'good');
  });
  go.onclick = submit;
  c.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  return c;
}

/**
 * Опасное действие с подтверждением на месте: кнопка раскрывает строку
 * «точно?», а не ещё одно окно поверх панели.
 */
function confirmCard({ title, text, action, ask, run }) {
  const c = card(title, 'sid-danger');
  c.append(node('p', 'sid-note', text));
  const open = button(action, 'sid-btn--danger');
  const sure = node('div', 'sid-sure');
  const inner = node('div', 'sid-sure-in');
  const say = sayLine();
  const pair = node('div', 'sid-pair');
  const no = button('ОТМЕНА', 'sid-btn--ghost');
  const yes = button(action, 'sid-btn--red');
  pair.append(no, yes);
  inner.append(node('p', 'sid-note', ask), pair, say);
  sure.append(inner);
  c.append(open, sure);
  /* Свёрнутая строка не должна ловить Tab: кнопки в ней не видно. */
  const toggle = (on) => { c.classList.toggle('asking', on); sure.inert = !on; if (on) setTimeout(() => no.focus({ preventScroll: true }), 200); };
  toggle(false);
  open.onclick = () => { Sfx.tap(); toggle(true); };
  no.onclick = () => { Sfx.tap(); toggle(false); say.set(''); };
  yes.onclick = () => busy(yes, async () => {
    Sfx.tap();
    const why = await run();
    if (why) return say.set(why);
    toggle(false);
  });
  return c;
}

function loginPane(ui) {
  if (!Account.login) return bindPane();
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Логин и пароль'));
  /* Вход вытеснили другие устройства или выкинул админ: аккаунт жив,
     и вернуться в него — войти тем же логином, а не стать гостем. */
  if (Account.expired) {
    const warn = card('', 'sid-warn');
    warn.append(node('b', '', 'Вход на этом устройстве устарел'));
    warn.append(node('p', '', `Войди в «${Account.login}» снова — тег и прогресс останутся твоими. Сыгранное с тех пор уедет на сервер после входа.`));
    const c = card('Вход');
    const form = signInForm(() => setTimeout(() => location.reload(), 350));
    form.first.value = Account.login;
    c.append(form);
    pane.append(warn, c);
    ui.focus = form.first;
    return stagger(pane);
  }
  const me = card('', 'sid-login');
  me.append(node('b', 'sid-id-badge', 'ID'));
  const txt = node('div', '');
  txt.append(node('b', '', Account.login), node('span', '', 'Входи этим логином на любом устройстве'));
  me.append(txt);
  pane.append(me, passwordCard());
  pane.append(confirmCard({
    title: 'Выйти из аккаунта',
    text: 'Прогресс останется на сервере под твоим логином.',
    action: 'ВЫЙТИ',
    ask: 'На этом устройстве игра начнётся заново — с выбора имени. Выйти?',
    run: async () => {
      if (!(await Account.signOut())) return 'Не получилось выйти';
      location.reload();
      return null;
    },
  }));
  return stagger(pane);
}

function savePane() {
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Сохранение'));
  let state = 'ok';
  let title = 'Прогресс на сервере';
  if (Account.expired) { state = 'off'; title = 'Вход устарел — войди снова во вкладке «Логин»'; }
  else if (!Account.linked) { state = 'off'; title = 'Сервер пока недоступен'; }
  else if (Account.dirty) { state = 'wait'; title = Account.online === false ? 'Ждём связи с сервером' : 'Отправляем изменения'; }
  const head = card('', 'sid-sync sid-sync--' + state);
  const cloud = node('div', 'sid-cloud');
  cloud.append(icon('cloud'), icon('check', 'sid-cloud-ok'));
  const text = node('div', 'sid-sync-text');
  const when = node('span', '', '');
  const paint = () => { when.textContent = `Последнее подтверждение: ${ago(Account.syncedAt)}` + (Account.rev ? ` · версия ${Account.rev}` : ''); };
  paint();
  when.dataset.tick = '';
  when.tick = paint;
  text.append(node('b', '', title), when);
  const now = button('СОХРАНИТЬ СЕЙЧАС', 'sid-btn--ghost');
  const say = sayLine();
  now.onclick = () => busy(now, async () => {
    Sfx.tap();
    say.set(await Account.saveNow());
  });
  head.append(cloud, text, now);
  pane.append(head, say);

  const how = card('Как это работает');
  const list = node('ul', 'sid-list');
  for (const line of [
    'Через пару секунд после каждого изменения прогресс уезжает на сервер сам.',
    'При закрытии вкладки — сразу, не дожидаясь паузы.',
    'Без связи игра та же: изменения дождутся сервера и уедут, когда он вернётся.',
    'Если играл на двух устройствах, при запуске берётся более свежая копия.',
  ]) list.append(node('li', '', line));
  how.append(list);
  pane.append(how);
  return stagger(pane);
}

/* Вкладка живая и перерисовывается от любого отклика сервера, а
   спрашивать список устройств на каждый такой раз незачем: свежий
   рисуется по памяти (Account.deviceRows). */
const DEVICES_TTL = 15 * 1000;

/* «Сколько назад» для устройства: от минут до месяцев — входы живут
   долго, и «в 14:05» без дня тут ничего не говорит. */
function since(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 2) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ${plural(h, 'час', 'часа', 'часов')} назад`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'вчера';
  if (d < 30) return `${d} ${plural(d, 'день', 'дня', 'дней')} назад`;
  return 'больше месяца назад';
}
const onDay = (t) => new Date(t).toLocaleDateString('ru-RU', {
  day: 'numeric', month: 'long', ...(new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
});

/* Строка устройства. Чужое закрывается двумя нажатиями — «Выйти»,
   потом «Точно?»: промах пальцем не должен выкидывать телефон. */
function deviceRow(d, onOut) {
  const r = node('div', 'sid-device');
  r.append(icon(d.kind === 'phone' ? 'phone' : d.kind === 'tablet' ? 'tablet' : 'laptop'));
  const t = node('div', '');
  const seen = d.me ? 'Сейчас здесь' : d.ago < 0 ? 'Давно не заходило' : 'Заходило ' + since(d.ago);
  const came = d.at ? ' · вход ' + onDay(d.at) : '';
  t.append(node('b', '', d.name || 'Неизвестное устройство'), node('span', '', seen + came));
  r.append(t);
  if (d.me) { r.append(node('em', '', 'ЭТО')); return r; }
  if (!onOut) return r;
  const out = node('button', 'sid-device-out', 'Выйти');
  out.type = 'button';
  let armed = false;
  out.onclick = () => busy(out, async () => {
    Sfx.tap();
    if (!armed) {
      armed = true;
      out.classList.add('armed');
      out.textContent = 'Точно?';
      setTimeout(() => { if (!out.isConnected) return; armed = false; out.classList.remove('armed'); out.textContent = 'Выйти'; }, 3000);
      return;
    }
    await onOut(d, out);
  });
  r.append(out);
  return r;
}

function devicesPane() {
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Устройства'));
  if (!Account.linked) {
    const c = card('', 'sid-empty');
    c.append(node('p', 'sid-note', Account.expired
      ? 'Вход на этом устройстве устарел — войди снова во вкладке «Логин», и список появится.'
      : 'Нет связи с сервером — список устройств появится, когда она вернётся.'));
    pane.append(c);
    return stagger(pane);
  }
  const list = card('');
  const title = node('h3', 'sid-card-title', '');
  const rows = node('div', 'sid-devices');
  const say = sayLine();
  list.append(title, rows, say);
  pane.append(list);

  const fill = (devs) => {
    const n = devs ? devs.length : Math.max(1, Account.devices);
    title.textContent = `Вход открыт на ${n} ${plural(n, 'устройстве', 'устройствах', 'устройствах')}`;
    if (!devs) {
      rows.replaceChildren(deviceRow({ me: true, name: 'Это устройство', kind: onPhone() ? 'phone' : 'laptop' }));
      rows.append(node('p', 'sid-foot sid-devices-wait', 'Спрашиваем сервер о других…'));
      return;
    }
    rows.replaceChildren(...devs.map((d) => deviceRow(d, Account.login ? revoke : null)));
  };
  /* Удача перерисует вкладку сама (changed); здесь — только отказ. */
  const revoke = async (d) => {
    const why = await Account.revokeDevice(d.id);
    if (why) say.set(why);
  };

  fill(Account.deviceRows);
  if (!Account.deviceRows || Date.now() - Account.deviceAt > DEVICES_TTL) {
    Account.deviceList().then((why) => {
      if (why && !Account.deviceRows && rows.isConnected) rows.lastChild.textContent = why;
    });
  }

  if (!Account.login) {
    const c = card('', 'sid-empty');
    c.append(node('p', 'sid-note', 'У гостя устройство одно — это. Привяжи логин, и войти можно будет откуда угодно.'));
    pane.append(c);
  } else if (Account.devices > 1) {
    const n = Account.devices;
    pane.append(confirmCard({
      title: 'Входил с чужого компьютера?',
      text: 'Выйди на всех устройствах, кроме этого, — там попросят войти заново.',
      action: 'ВЫЙТИ НА ДРУГИХ',
      ask: `Выйти на ${n - 1} ${plural(n - 1, 'устройстве', 'устройствах', 'устройствах')}? Прогресс не пострадает.`,
      run: () => Account.signOutOthers(),
    }));
  }
  pane.append(node('p', 'sid-foot', 'Одновременно вход держат до восьми устройств — то, где дольше всех не играли, выходит само. Вышедшее устройство попросит войти заново; прогресс не пострадает.'));
  return stagger(pane);
}

function switchPane(ui) {
  const pane = node('div', 'sid-pane');
  pane.append(node('h2', 'sid-h', 'Сменить аккаунт'));
  const warn = card('', 'sid-warn');
  warn.append(node('b', '', 'Прогресс этого устройства сменится прогрессом аккаунта'));
  warn.append(node('p', '', Account.login
    ? `Твой логин «${Account.login}» никуда не денется — войдёшь в него снова в любой момент.`
    : 'Ты гость без логина: в этот профиль потом не вернуться. Сначала привяжи логин, если он тебе дорог.'));
  pane.append(warn);
  const c = card('Вход');
  /* Вход подменяет весь прогресс — экраны меню перечитывать по одному
     незачем, проще начать страницу заново. */
  const form = signInForm(() => setTimeout(() => location.reload(), 350));
  c.append(form);
  pane.append(c);
  ui.focus = form.first;
  return stagger(pane);
}

const TABS = [
  { id: 'profile', label: 'Профиль', icon: 'profile', render: profilePane, live: true },
  { id: 'login', label: 'Логин', icon: 'key', render: loginPane },
  { id: 'save', label: 'Сохранение', icon: 'cloud', render: savePane, live: true },
  { id: 'devices', label: 'Устройства', icon: 'devices', render: devicesPane, live: true },
  { id: 'switch', label: 'Сменить аккаунт', icon: 'swap', render: switchPane },
];

/* ---- панель ID ---- */

let openPanel = null;

/**
 * Панель AzureStars ID: выезжает справа и закрывает почти всю сцену —
 * полоска игры слева остаётся видна, чтобы было понятно, куда вернёт ✕.
 *
 * Пока имени нет (зовут с экрана первого запуска), вкладок нет: гостю
 * без имени распоряжаться нечем, и панель — только вход. `signedIn`
 * зовётся после удачного входа, `closed` — если закрыли без него.
 */
export function openId({ tab = 'profile', signedIn = null, closed = null } = {}) {
  if (openPanel) return;
  const entry = !Profile.named;
  const layer = node('div', 'sid' + (entry ? ' sid--entry' : ''));
  const scrim = node('div', 'sid-scrim');
  const panel = node('section', 'sid-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'AzureStars ID');
  const side = node('aside', 'sid-side');
  const main = node('div', 'sid-main');
  panel.append(side, main);
  layer.append(scrim, panel);

  const close = node('button', 'sid-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Закрыть');
  close.append(icon('close'));
  const brand = node('div', 'sid-brand');
  brand.append(node('b', 'sid-id-badge', 'ID'), node('span', '', 'AzureStars'));
  const top = node('div', 'sid-top');
  top.append(close, brand);
  side.append(top);

  const ui = { focus: null, select: () => {} };
  const offs = [];
  let ticker = 0;
  let leaving = false;

  const shut = (after = closed) => {
    if (leaving) return;
    leaving = true;
    layer.classList.remove('open');
    for (const off of offs) off();
    clearInterval(ticker);
    setTimeout(() => {
      layer.remove();
      openPanel = null;
      after?.();
    }, LEAVE_MS);
  };
  close.onclick = () => { Sfx.tap(); shut(); };
  scrim.onclick = () => shut();
  /* Escape закрывает только панель: до меню под ней он доходить не должен,
     иначе заодно захлопнулось бы и боковое меню. */
  layer.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') shut();
  };

  if (entry) {
    const hello = node('div', 'sid-hello');
    hello.append(
      node('b', '', 'Один вход — весь прогресс'),
      node('p', '', 'Бойцы, трофеи и монеты хранятся на сервере под твоим логином. Входи с телефона или компьютера — и продолжай с того же места.'),
    );
    side.append(hello);
    const pane = node('div', 'sid-pane sid-pane--entry');
    pane.append(node('h2', 'sid-h', 'Вход'));
    const c = card();
    c.append(node('p', 'sid-note', 'Логин и пароль, которые ты привязал на другом устройстве.'));
    const form = signInForm(() => shut(signedIn));
    c.append(form);
    const back = node('button', 'sid-link', 'Нет логина? Вернуться и просто ввести имя');
    back.type = 'button';
    back.onclick = () => { Sfx.tap(); shut(); };
    pane.append(c, back);
    main.append(stagger(pane));
    ui.focus = form.first;
  } else {
    const me = node('div', 'sid-me');
    const ava = node('div', 'sid-ava');
    const status = node('div', 'sid-status');
    const nameRow = node('div', 'sid-name');
    const tag = node('div', 'sid-me-tag');
    me.append(ava, status, nameRow, tag);
    const paintMe = () => {
      ava.replaceChildren(canvasOf(120, 120, (ctx) => drawIcon(ctx, Profile.avatar, -6, -6, 132)));
      const on = Account.linked && Account.online !== false;
      status.className = 'sid-status ' + (on ? 'on' : 'off');
      status.replaceChildren(node('i'), node('span', '', on ? 'В сети' : 'Не в сети'));
      nameRow.replaceChildren(node('b', 'sid-id-badge', 'ID'), node('span', '', Profile.name));
      tag.textContent = Account.login ? `#${Profile.tag} · ${Account.login}` : `#${Profile.tag} · гость`;
    };
    paintMe();

    const nav = node('nav', 'sid-tabs');
    const pill = node('i', 'sid-tabs-pill');
    nav.append(pill);
    const buttons = {};
    TABS.forEach((t, i) => {
      const b = node('button', 'sid-tab');
      b.type = 'button';
      b.append(icon(t.icon), node('span', '', t.label));
      b.onclick = () => { Sfx.tap(); select(t.id); };
      b.style.setProperty('--i', i);
      nav.append(b);
      buttons[t.id] = b;
    });
    side.append(me, nav);

    let now = null;
    function render(id) {
      const t = TABS.find((x) => x.id === id);
      ui.focus = null;
      const pane = t.render(ui);
      main.replaceChildren(pane);
      main.scrollTop = 0;
      ui.focus?.focus({ preventScroll: true });
    }
    function select(id) {
      if (id === now) return;
      now = id;
      const i = TABS.findIndex((x) => x.id === id);
      nav.style.setProperty('--at', i);
      for (const [k, b] of Object.entries(buttons)) b.classList.toggle('now', k === id);
      render(id);
    }
    ui.select = select;

    /* Живые вкладки перерисовываются, когда сервер ответил; вкладки
       с полями — нет: перерисовка стёрла бы набранное. */
    offs.push(Account.onChange(() => {
      paintMe();
      const t = TABS.find((x) => x.id === now);
      if (t?.live) {
        const y = main.scrollTop;
        main.replaceChildren(t.render(ui));
        main.firstChild.classList.add('quiet');
        main.scrollTop = y;
      }
    }));
    ticker = setInterval(() => {
      for (const el of main.querySelectorAll('[data-tick]')) el.tick();
    }, 10000);
    select(TABS.some((t) => t.id === tab) ? tab : 'profile');
    /* Логин и устройства могли смениться с запуска — вход на другом
       устройстве не шлёт этому ничего. */
    if (Account.linked) Account.refresh();
  }

  stage().appendChild(layer);
  openPanel = layer;
  /* Класс ставится кадром позже: элемент должен успеть встать в
     начальное положение, иначе переход не с чего начинать. */
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('open')));
  setTimeout(() => (ui.focus || close).focus({ preventScroll: true }), entry ? 380 : 0);
}

/**
 * Карточка аккаунта сверху бокового меню — вход в панель ID. Зелёная
 * у гостя: это предложение привязать логин; синяя с логином — просто
 * кто ты.
 */
export function mountAccountCard(el) {
  const paint = () => {
    el.replaceChildren();
    const bound = !!Account.login;
    el.classList.toggle('acct--bound', bound);
    el.append(node('small', '', bound ? 'AZURESTARS ID · ' + Account.login.toUpperCase() : 'AZURESTARS ID · ГОСТЬ'));
    let line;
    if (bound && Account.expired) line = 'Вход устарел — войди снова';
    else if (bound) line = Account.dirty ? 'Сохраним на сервер, когда будет связь' : 'Войдёшь с любого устройства';
    else if (Account.linked && !Account.dirty) line = 'Привяжи логин, чтобы входить откуда угодно';
    else line = 'Прогресс пока только на этом устройстве';
    el.append(node('b', '', line));
    const open = node('button', 'btn btn--wide acct-btn ' + (bound ? 'btn--ghost' : 'btn--green'), !bound ? 'ПРИВЯЗАТЬ ЛОГИН' : Account.expired ? 'ВОЙТИ' : 'ОТКРЫТЬ ID');
    open.onclick = () => { Sfx.tap(); openId({ tab: bound && !Account.expired ? 'profile' : 'login' }); };
    el.append(open);
  };
  Account.onChange(paint);
  paint();
}
