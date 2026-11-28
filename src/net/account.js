/**
 * Аккаунт на стороне клиента (docs/plans/accounts.md): токен, отправка
 * профиля на сервер, привязка логина, вход и выход.
 *
 * Профиль по-прежнему живёт в localStorage, и игра читает только его:
 * сервер — копия, а не источник. Поэтому игра без сервера — та же игра,
 * просто прогресс остаётся на устройстве, пока связь не вернётся. Каждое
 * сохранение профиля помечает копию устаревшей, и через пару секунд она
 * уезжает на сервер; не уехала — уедет со следующим сохранением или
 * при следующем запуске.
 *
 * Два устройства в одном аккаунте сводятся номером версии (`rev`): при
 * запуске сервер отдаёт свою, и если она новее той, что устройство видело
 * последней, а своих неотправленных правок нет, — берётся серверная.
 * Правки есть с обеих сторон — побеждает устройство: играют тестеры,
 * и разбирать такое пока незачем (план, «Перенос прогресса»).
 *
 * Играют с одного устройства за раз (server/accounts.js, `live`): первый
 * запрос открытой игры забирает аккаунт себе (take), и прежнее устройство
 * получает отказ 409 с elsewhere — или сразу по сокету. С этого мига оно
 * ничего не отправляет, а меню ставит стену с кнопкой «Вернуться» (reclaim).
 */
import { storage, featureOn } from '@as/platform/index.js';
import { Profile, Admin } from '@as/ui/profile.js';
import { chosenServer, apiBase } from '@as/net/protocol.js';
import { setPins } from '@as/world/rotation.js';

const KEY = 'azurestars.account';
/* Прежний профиль устройства перед входом в другой аккаунт. Вход заменяет
   прогресс целиком, и если человек вошёл не туда, вернуть своё можно
   руками из хранилища — игра этим сама не пользуется. */
const BACKUP_KEY = 'azurestars.profile.before-login';

/* Пауза между сохранением профиля и отправкой: после матча профиль
   пишется несколько раз подряд (награда, задания, журнал), и уезжать
   должна последняя запись, а не каждая. */
const PUSH_DELAY = 2000;
/* Сколько ждать сервер при запуске. Дольше держать загрузку нельзя: без
   сервера игра всё равно работает, и ждать его незачем. */
const BOOT_WAIT = 2500;
const CALL_WAIT = 8000;
/* Как часто открытая игра говорит серверу «я здесь»: по этому отклику
   друзья видят «в сети», а плитка «Друзья» — новые запросы. Минута —
   с запасом внутри порога «в сети» на сервере (ONLINE_MS). */
const HEARTBEAT = 60 * 1000;

const OFFLINE = 'Нет связи с сервером';

function read() {
  try {
    const v = JSON.parse(storage.getItem(KEY) || '{}');
    return {
      token: typeof v.token === 'string' ? v.token : '',
      login: typeof v.login === 'string' ? v.login : '',
      rev: Number.isSafeInteger(v.rev) ? v.rev : 0,
      dirty: !!v.dirty,
      done: Number.isSafeInteger(v.done) ? v.done : 0,
      expired: !!v.expired,
    };
  } catch {
    return { token: '', login: '', rev: 0, dirty: false, done: 0, expired: false };
  }
}

const acc = read();
const store = () => { try { storage.setItem(KEY, JSON.stringify(acc)); } catch { /* приватный режим */ } };

let online = null;       // последний запрос дошёл; null — ещё не спрашивали
let started = false;
let timer = 0;
let pushing = null;      // идущая отправка
let muted = false;       // профиль пишем мы сами — это не правка игрока
let edits = 0;           // сохранений профиля с начала сеанса: правка во время отправки не теряется
let devices = 0;         // сколько устройств держат вход; 0 — не спрашивали
let created = 0;
let syncedAt = 0;        // когда сервер последний раз подтвердил копию
let asks = 0;            // запросов в друзья ждёт ответа
let admin = false;       // логин в списке админов сервера
let ban = null;          // {why, until} — аккаунт заблокирован
let deviceRows = null;   // список устройств с сервера (Account.deviceRows)
let deviceAt = 0;
/* Аккаунт уже забран этой открытой игрой. Пока нет — каждый запрос
   с токеном просит его себе (take): первый же дошедший и забирает. После —
   уже нет: иначе вытесненная вкладка молча отбирала бы аккаунт обратно
   своим откликом раз в минуту, и два устройства перетягивали бы его. */
let claimed = false;
let elsewhere = false;   // аккаунт забрало другое устройство
let waiting = false;     // …и там идёт бой: зайти можно, когда он кончится
/* Сеанс этой вкладки. Аккаунт держит одна открытая вкладка, а не один
   браузер: у двух вкладок токен общий, и сервер различает их только по
   этому числу. Не в хранилище — оно общее у вкладок, а sessionStorage
   копируется при дублировании вкладки. */
const SID = Array.from(globalThis.crypto?.getRandomValues?.(new Uint32Array(4)) || [Math.random() * 2 ** 32, Date.now()],
  (n) => (n >>> 0).toString(36)).join('');
const listeners = [];
const changed = () => { for (const fn of listeners) fn(); };
function setDevices(rows) {
  deviceRows = rows;
  deviceAt = Date.now();
  devices = rows.length;
  changed();
}

/**
 * Запрос к серверу. Отвечает `{ok, status, …поля ответа}`; нет связи —
 * status 0 и фраза в why. Тело — text/plain: так браузер не шлёт
 * предварительный OPTIONS, и каждый запрос — один круг, а не два.
 */
async function call(name, body, { wait = CALL_WAIT, keepalive = false } = {}) {
  /* На площадке без сети (Яндекс) запрос не уходит вовсе — аккаунт ведёт себя
     так, будто сервера нет: играть можно, прогресс лежит в хранилище. */
  if (!featureOn('net')) return { ok: false, status: 0, why: OFFLINE };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), wait);
  /* Свой тег — с каждым запросом по токену: если токен не узнан, сервер
     по тегу скажет, жив ли аккаунт (gone), — см. lost(). */
  if (body.token) body = { ...body, mine: Profile.tag, take: !claimed, sid: SID };
  try {
    const res = await fetch(apiBase(chosenServer()) + name, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body), signal: ctl.signal, keepalive,
    });
    const data = await res.json().catch(() => ({}));
    online = true;
    if (body.token && res.ok) claimed = true;
    if (res.status === 409 && data.elsewhere) away(!!data.busy);
    /* Карты, назначенные админом (world/rotation.js), едут с откликом и
       входом: ловим их здесь, а не у каждого вызова. Меню заметит смену
       по pinsStamp в своём секундном тике. */
    if (res.ok && data.rotation) setPins(data.rotation);
    return { ...data, ok: res.ok, status: res.status, why: data.why || (res.ok ? '' : 'Сервер ответил ошибкой') };
  } catch {
    online = false;
    return { ok: false, status: 0, why: OFFLINE };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Правки админа (server/admin.js). Применяются как обычные правки
 * профиля — не quietly: профиль с ними должен уехать на сервер, и с ним
 * уезжает номер последней применённой (done), чтобы сервер вычеркнул
 * их из очереди. Номер хранится с аккаунтом: если связь оборвётся
 * между применением и отправкой, пришедшая снова правка не выдастся
 * дважды.
 */
function takeMail(r) {
  if (!Array.isArray(r.inbox) || !r.inbox.length) return;
  for (const op of r.inbox.slice().sort((a, b) => a.id - b.id)) {
    if (!(op.id > acc.done)) continue;
    try { Admin.apply(op); } catch (e) { console.warn('правка админа не применилась', op, e); }
    acc.done = op.id;
  }
  /* Отправить, даже если правки ничего не поменяли: иначе сервер так
     и не узнал бы, что они забраны, и слал бы их с каждым откликом. */
  acc.dirty = true;
  store();
  changed();
  if (started) schedule();
}

/* Аккаунт забрало другое устройство (или не отдало: там бой — busy).
   Отправки встают: сохранение отсюда затёрло бы профиль, в который
   играют там. */
function away(busy = false) {
  if (elsewhere && waiting === busy) return;
  elsewhere = true;
  waiting = busy;
  clearTimeout(timer);
  changed();
}

/* Бан приходит отказом 403 на любой запрос с токеном. */
function banned(r) {
  if (!r.banned) return false;
  ban = r.banned;
  changed();
  return true;
}
function unbanned() {
  if (!ban) return;
  ban = null;
  changed();
}

/** Записать в профиль то, что прислал сервер, не считая это правкой. */
function quietly(fn) {
  muted = true;
  try { fn(); } finally { muted = false; }
}

/* Завести гостя: имя и весь текущий профиль. Прогресс, накопленный до
   аккаунтов, так и переезжает на сервер — сам, без кнопки. Тег, который
   игрок уже видел, просится обратно (want): сервер отдаст его, если он
   свободен, — так аккаунт, потерянный сервером, возвращается с тем же
   тегом, а не с новым. */
async function makeGuest(wait) {
  const r = await call('guest', { name: Profile.name, profile: Profile.dump(), card: Profile.card(), want: Profile.tag, sid: SID }, { wait });
  if (!r.ok) return r;
  acc.token = r.token;
  acc.login = '';
  acc.rev = r.rev;
  acc.dirty = false;
  acc.done = 0;
  acc.expired = false;
  store();
  claimed = true;
  devices = 1;
  created = Date.now();
  syncedAt = Date.now();
  quietly(() => Profile.setTag(r.tag));
  changed();
  return r;
}

async function push(wait) {
  if (!Profile.named || elsewhere) return;
  /* Вход устарел, а аккаунт жив — ждём, пока игрок войдёт снова.
     Гость здесь был бы вторым аккаунтом с новым тегом. */
  if (acc.expired) return;
  if (!acc.token) {
    const r = await makeGuest(wait);
    if (!r.ok) return;
    /* Профиль ушёл вместе с гостем; правка, случившаяся за время
       запроса, уедет следующим сохранением. */
    return;
  }
  const seen = edits;
  const r = await call('save', { token: acc.token, profile: Profile.dump(), card: Profile.card(), done: acc.done }, { wait });
  if (r.status === 401) { lost(r); return; }
  if (banned(r) || !r.ok) return;
  unbanned();
  acc.rev = r.rev;
  if (seen === edits) acc.dirty = false;
  syncedAt = Date.now();
  store();
  quietly(() => Profile.setTag(r.tag));
  changed();
  takeMail(r);
}

/* Токен сервер больше не знает. Причины две, и сервер их различает
   по тегу (gone):
   * аккаунт жив — вход вытеснили другие устройства или выкинул админ.
     С логином это «войди заново»: завести тут гостя значило бы отколоть
     от аккаунта второй с тем же прогрессом и новым тегом — так тег и
     «менялся сам». Номер версии остаётся: по нему вход решит, чья копия
     свежее (signIn). Гостю без логина вернуться некуда — он станет
     новым гостем, как прежде;
   * аккаунта нет — сервер его потерял или его удалили. Прогресс
     устройства никуда не делся: он станет гостем и попросит свой тег
     обратно (makeGuest); логин придётся привязать заново. */
function lost(r = {}) {
  const relogin = !!acc.login && r.gone === false;
  acc.token = '';
  acc.dirty = true;
  acc.done = 0;
  acc.expired = relogin;
  if (!relogin) { acc.login = ''; acc.rev = 0; }
  devices = 0;
  deviceRows = null;
  admin = false;
  store();
  changed();
}

/* Что сервер рассказал об аккаунте сверх профиля. */
function learn(r) {
  acc.login = r.login || '';
  devices = r.devices || 0;
  created = r.created || 0;
  admin = !!r.admin;
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(flush, PUSH_DELAY);
}

/**
 * Отправить сейчас, если есть что. Отправки идут по одной: две разом
 * завели бы двух гостей на одно устройство.
 */
function flush(wait = CALL_WAIT) {
  clearTimeout(timer);
  if (pushing) return pushing.then(() => (acc.dirty ? flush(wait) : undefined));
  if (!acc.dirty && acc.token) return Promise.resolve();
  pushing = push(wait).finally(() => { pushing = null; });
  return pushing;
}

Profile.watch(() => {
  if (muted) return;
  edits += 1;
  if (!acc.dirty) { acc.dirty = true; store(); changed(); }
  if (started) schedule();
});

/* Закрывают вкладку — последнее сохранение уходит, не дожидаясь паузы.
   keepalive даёт запросу пережить саму страницу. */
globalThis.addEventListener?.('pagehide', () => {
  if (!acc.dirty || !acc.token || !Profile.named || elsewhere) return;
  call('save', { token: acc.token, profile: Profile.dump(), card: Profile.card() }, { keepalive: true });
});

/* Отклик раз в минуту — только из видимой вкладки: свёрнутая игра
   не «в сети», и отвечать за неё незачем. */
async function heartbeat() {
  if (!acc.token || elsewhere || globalThis.document?.visibilityState === 'hidden') return;
  const r = await call('hi', { token: acc.token, done: acc.done });
  if (r.status === 401) { lost(r); flush(); return; }
  if (banned(r) || !r.ok) return;
  unbanned();
  if (r.asks !== asks) { asks = r.asks; changed(); }
  takeMail(r);
}

/* Запрос от имени аккаунта: без токена — сразу отказ, устаревший токен —
   как везде, новый гость. Отвечает ответ сервера целиком. */
async function asMe(name, body = {}) {
  if (!acc.token) return { ok: false, status: 0, why: OFFLINE };
  const r = await call(name, { ...body, token: acc.token });
  if (r.status === 401) { lost(r); flush(); }
  banned(r);
  return r;
}

export const Account = {
  /** Есть аккаунт на сервере (гость или с логином). */
  get linked() { return !!acc.token; },
  /** Логин, если привязан; пусто — гость. */
  get login() { return acc.login; },
  /** Вход по логину на этом устройстве устарел: аккаунт жив, нужно войти снова. */
  get expired() { return acc.expired; },
  /** Дошёл ли последний запрос; null — ещё не спрашивали. */
  get online() { return online; },
  /** Есть правки, которых на сервере ещё нет. */
  get dirty() { return acc.dirty; },
  /** Сколько устройств держат вход в аккаунт; 0 — неизвестно. */
  get devices() { return devices; },
  /** Когда заведён аккаунт; 0 — неизвестно. */
  get created() { return created; },
  /** Когда сервер последний раз подтвердил копию; 0 — в этом сеансе не было. */
  get syncedAt() { return syncedAt; },
  /** Номер версии копии на сервере. */
  get rev() { return acc.rev; },
  /** Токен — для приветствия сокета: по нему сервер знает, кто это из друзей. */
  get token() { return acc.token; },
  /** Сколько запросов в друзья ждёт ответа. */
  get asks() { return asks; },
  /** Логин в списке админов сервера: открыта админ-панель игроков. */
  get isAdmin() { return admin; },
  /** Аккаунт заблокирован: {why, until} (until 0 — навсегда) или null. */
  get banned() { return ban; },
  /** Аккаунтом сейчас играют на другом устройстве; здесь ничего не сохраняется. */
  get elsewhere() { return elsewhere; },
  /** …и там идёт бой: пустят, когда он кончится. */
  get waiting() { return elsewhere && waiting; },
  /** Сеанс этой вкладки — для приветствия сокета. */
  get sid() { return SID; },

  /** Сервер сказал по сокету, что аккаунт забрало другое устройство. */
  kicked() { if (acc.token) away(); },

  /**
   * «Вернуться»: забрать аккаунт обратно на это устройство. Пока здесь
   * стояла стена, играли там, и копия сервера новее — она и берётся,
   * даже поверх неотправленного здесь: эти правки сделаны до ухода
   * аккаунта, и положить их поверх чужой игры значило бы её стереть.
   * Отвечает null или фразой.
   */
  async reclaim() {
    if (!acc.token) return OFFLINE;
    claimed = false;
    const r = await call('me', { token: acc.token });
    if (r.status === 401) { elsewhere = false; lost(r); flush(); return null; }
    if (banned(r)) { elsewhere = false; changed(); return null; }
    if (!r.ok) return r.why;
    elsewhere = false;
    waiting = false;
    learn(r);
    syncedAt = Date.now();
    if (r.rev > acc.rev && r.profile) {
      quietly(() => Profile.adopt(r.profile));
      acc.rev = r.rev;
      acc.dirty = false;
    }
    store();
    quietly(() => Profile.setTag(r.tag));
    if (acc.dirty) flush();
    changed();
    takeMail(r);
    heartbeat();
    return null;
  },

  /** Перерисоваться, когда что-то из этого поменялось. Отвечает отпиской. */
  onChange(fn) {
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  },

  /**
   * Свести устройство с сервером при запуске. Ждёт не дольше BOOT_WAIT:
   * загрузка игры не должна стоять из-за сервера. Имени ещё нет — ничего
   * не делает: гостя заведёт экран первого запуска (`welcome`).
   */
  async start() {
    started = true;
    setInterval(heartbeat, HEARTBEAT);
    globalThis.document?.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') heartbeat(); });
    if (!Profile.named) return;
    if (!acc.token) {
      acc.dirty = true;
      store();
      await flush(BOOT_WAIT);
      return;
    }
    const r = await call('me', { token: acc.token }, { wait: BOOT_WAIT });
    if (r.status === 401) { lost(r); flush(); return; }
    if (banned(r)) return;
    if (!r.ok) { if (acc.dirty) schedule(); return; }
    learn(r);
    syncedAt = Date.now();
    if (r.rev > acc.rev && !acc.dirty && r.profile) {
      quietly(() => Profile.adopt(r.profile));
      acc.rev = r.rev;
    }
    store();
    quietly(() => Profile.setTag(r.tag));
    if (acc.dirty) flush();
    changed();
    takeMail(r);
    heartbeat();   // число запросов в друзья — на плитку сразу, а не через минуту
  },

  /**
   * Переспросить сервер о логине и устройствах — панель ID открывается
   * не сразу после запуска, а вход на другом устройстве мог случиться
   * за это время. Профиль не трогает. Отвечает null или фразой.
   */
  async refresh() {
    if (!acc.token) return OFFLINE;
    const r = await call('me', { token: acc.token });
    if (r.status === 401) { lost(r); flush(); return r.why; }
    if (banned(r) || !r.ok) { changed(); return r.why; }
    learn(r);
    changed();
    return null;
  },

  /**
   * Очередь правок, пришедшая сокетом сервера матчей, а не ответом на
   * запрос: так награда за сетевой бой (server/rooms.js) попадает в профиль
   * до экрана итога. Применяется тем же путём, что и из отклика, — по
   * номерам и ровно раз.
   */
  mail(inbox) { takeMail({ inbox }); },

  /** Спросить сервер сейчас, а не через минуту: правка админа самому себе
      должна дойти сразу. */
  poke() { return heartbeat(); },

  /** Действие админ-панели (server/admin.js): {ok, …} или {ok: false, why}. */
  admin(act, body = {}) { return asMe('admin', { ...body, do: act }); },

  /** Отправить копию сейчас, не дожидаясь паузы. Отвечает null или фразой. */
  async saveNow() {
    acc.dirty = true;
    store();
    await flush();
    changed();
    return acc.dirty ? OFFLINE : null;
  },

  /** Сменить пароль, зная старый. Отвечает null или фразой отказа. */
  async changePassword(old, password) {
    const r = await call('password', { token: acc.token, old, password });
    if (r.status === 401) { lost(r); return r.why; }
    return r.ok ? null : r.why;
  },

  /** Выйти на всех устройствах, кроме этого. Отвечает null или фразой. */
  async signOutOthers() {
    const r = await call('others', { token: acc.token });
    if (r.status === 401) { lost(r); return r.why; }
    if (!r.ok) return r.why;
    devices = r.devices;
    deviceRows = null;
    changed();
    return null;
  },

  /**
   * Устройства со входом — последний ответ сервера: [{id, name, kind, at,
   * ago, me}] или null, пока не спрашивали. Помнятся здесь, а не во
   * вкладке: вкладка перерисовывается по changed() и должна увидеть уже
   * новый список, а не прежний.
   */
  get deviceRows() { return deviceRows; },
  /** Когда deviceRows пришли; 0 — не приходили. */
  get deviceAt() { return deviceAt; },
  /** Спросить список заново. Отвечает null или фразой. */
  async deviceList() {
    const r = await asMe('devices');
    if (!r.ok) return r.why;
    setDevices(r.devices);
    return null;
  },
  /** Выйти на одном чужом устройстве. Отвечает null или фразой. */
  async revokeDevice(id) {
    const r = await asMe('revoke', { id });
    if (!r.ok) return r.why;
    setDevices(r.devices);
    return null;
  },

  /* ---- друзья (server/accounts.js, «друзья по тегу») ---- */

  /** Списки друзей и запросов: {ok, friends, asks, sent} или {ok: false, why}. */
  async friends() {
    const r = await asMe('friends');
    if (r.ok && r.asks.length !== asks) { asks = r.asks.length; changed(); }
    return r;
  },
  /** Позвать в друзья по тегу (или принять встречный запрос): {ok, friend, player} или why. */
  addFriend(tag) { return asMe('add', { tag }); },
  /** Удалить друга, отклонить или отменить запрос. */
  dropFriend(tag) { return asMe('drop', { tag }); },
  /** Профиль по тегу: {ok, player, is}. */
  player(tag) { return asMe('player', { tag }); },

  /** Таблица лидеров, общая или по бойцу: {ok, rows} или why. Без токена:
      таблица открыта всем. */
  leaders(hero = '') { return call('leaders', { hero }); },

  /** Имя выбрано на экране первого запуска — пора завести гостя. */
  welcome() {
    acc.dirty = true;
    store();
    return flush();
  },

  /** Привязать логин и пароль к гостю. Отвечает null или фразой отказа. */
  async bind(login, password) {
    if (!acc.token) {
      await flush();
      if (!acc.token) return OFFLINE;
    }
    const r = await call('bind', { token: acc.token, login, password });
    if (r.status === 401) { lost(r); return r.why; }
    if (!r.ok) {
      /* Ответ мог потеряться, а логин — привязаться: обрыв, прокси
         ответил за упавший сервер. Тогда игра считала бы себя гостем,
         а повтор упирался бы в «логин уже привязан». Спросить сервер,
         как на самом деле. */
      const m = await call('me', { token: acc.token });
      if (!m.ok || !m.login) return r.why;
      learn(m);
      store();
      changed();
      return null;
    }
    acc.login = r.login;
    store();
    changed();
    return null;
  },

  /**
   * Войти в аккаунт с логином. Прогресс устройства заменяется прогрессом
   * аккаунта; прежний откладывается в BACKUP_KEY. Отвечает null или фразой.
   */
  async signIn(login, password) {
    const r = await call('login', { login, password, sid: SID });
    if (!r.ok) return r.why;
    /* busy — пароль верный, но на другом устройстве идёт бой: вход
       запомнен, а аккаунт перейдёт сюда после боя (reclaim). */
    claimed = !r.busy;
    elsewhere = false;
    /* Снова вошли в тот же аккаунт, чей вход устарел, а на сервере ничего
       новее того, что устройство видело, — профиль устройства свежее:
       в нём игра, сыгранная без входа. Он и уезжает, а не затирается. */
    const mine = acc.expired && r.tag === Profile.tag && r.rev <= acc.rev;
    if (!mine) try { storage.setItem(BACKUP_KEY, JSON.stringify(Profile.dump())); } catch { /* не судьба */ }
    acc.token = r.token;
    acc.login = r.login;
    acc.rev = r.rev;
    acc.dirty = mine;
    acc.done = 0;
    acc.expired = false;
    store();
    learn(r);
    unbanned();
    syncedAt = Date.now();
    quietly(() => {
      if (!mine && r.profile) Profile.adopt(r.profile);
      else if (!mine) Profile.chooseName(r.name);
      Profile.setTag(r.tag);
    });
    changed();
    takeMail(r);
    if (r.busy) { away(true); return null; }
    if (mine) flush();
    return null;
  },

  /**
   * Выйти: прогресс уже на сервере, а устройство начинает с чистого листа —
   * экран имени, новый гость. Гостю выход не дают: без логина обратно
   * не войти, и выход был бы удалением.
   */
  async signOut() {
    if (!acc.login) return false;
    await flush();
    const token = acc.token;
    Account.forget();
    try { storage.removeItem('azurestars.profile'); } catch { /* не судьба */ }
    await call('logout', { token }, { wait: BOOT_WAIT });
    return true;
  },

  /** Забыть аккаунт на этом устройстве (выход, сброс профиля в админке). */
  forget() {
    clearTimeout(timer);
    acc.token = '';
    acc.login = '';
    acc.rev = 0;
    acc.dirty = false;
    acc.done = 0;
    acc.expired = false;
    devices = 0;
    deviceRows = null;
    admin = false;
    ban = null;
    claimed = false;
    elsewhere = false;
    waiting = false;
    try { storage.removeItem(KEY); } catch { /* не судьба */ }
  },
};
