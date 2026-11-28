/**
 * То, о чём клиент и сервер договариваются заранее. Файл общий: сервер
 * (server/main.js) берёт его из того же дерева, что и игра, поэтому
 * разойтись они могут только разными версиями кода — это и ловит PROTOCOL.
 *
 * Сообщения — JSON-объекты с полем t:
 *   клиент → сервер   hello {v, back?} первое сообщение, версия протокола; back —
 *                                      ключ из прошлого welcome, если связь
 *                                      оборвалась и это возвращение
 *                     ping {c}         c — время клиента, вернётся как есть
 *                     make {me}        создать комнату; me — {name, hero, skin, level, star, trophies}
 *                     join {code, me}  войти в комнату по коду
 *                     me {me}          сменить бойца, пока бой не начался;
 *                                      снимает свою готовность
 *                     side {side}      перейти на другую сторону, пока бой не начался;
 *                                      сколько сторон, решает режим (lineupOf);
 *                                      снимает свою готовность
 *                     mode {mode}      выбрать режим — любой в комнате; снимает
 *                                      готовность у всех
 *                     ready {on}       готов к бою или передумал; бой начинается,
 *                                      когда готовы все, кто на связи, после
 *                                      паузы поиска; «передумал» в поиске
 *                                      отменяет его у всех
 *                     in {f, n}        кадр намерений (core/intent.js), раз в тик;
 *                                      n — его номер у клиента, растёт с каждым
 *                     return           вернуться в бой после afk: сервер
 *                                      отвечает go, как вернувшемуся по ключу
 *                     leave            выйти из комнаты
 *                     say {text | pin} в чат команды слово или пин (server/chat.js)
 *                     offer {to, hero} предложить бойца человеку из комнаты: строка чата
 *                     pick {on}        на экране выбора бойца или ушёл с него
 *                     roster {heroes}  открытые бойцы {id: [трофеи, уровень]} — для offer
 *                     peek {id}        бойцы того, кому хотят предложить; ответ — peek
 *                     kick {id}        хозяин исключает человека до боя; тому — kicked
 *   сервер → клиент   welcome {v, id, key, back}  версия подошла; id — номер
 *                                      человека, key — ключ для возвращения,
 *                                      back — место по ключу сохранено: следом
 *                                      придут room и, если бой идёт, go
 *                     bad {why}        версия не та; сервер закрывает сокет
 *                     pong {c, s}      c — то, что прислал клиент, s — время сервера
 *                     room {code, host, mode, playing, searching, people}  состав комнаты;
 *                                      у каждого в people — боец hero, его скин
 *                                      skin, уровень level, трофеи бойца trophies, сторона
 *                                      side, готовность ready и away, если
 *                                      у него сейчас нет связи
 *                     nope {why}       отказ — фраза для игрока
 *                     note {text}      кто-то вошёл, вышел — фраза для игрока
 *                     search {left}    все готовы: через left секунд придёт go,
 *                                      а пока — экран поиска и загрузки;
 *                                      searching: false в room без go — отмена
 *                     go {mode, map, seed, seat}  бой начался; seat — номер своего бойца
 *                     afk              человек AFK секунд ничего не делал в бою —
 *                                      его бойца ведёт бот, пока он не пришлёт return
 *                     snap {k, full | d, ev, a}  снимок мира целиком или разницей
 *                                      от прошлого (net/snapshot.js), события
 *                                      между ними (net/events.js) и номер
 *                                      последнего своего кадра, который мир
 *                                      уже учёл, — у каждого клиента свой
 */

/* Меняется при любой несовместимой правке сообщений. Клиент старой версии
   получает понятный отказ, а не матч, в котором всё едет вкривь. */
export const PROTOCOL = 10;

/* Сетевые режимы. Пустые места в них занимают боты (server/match.js).
   Полигонов нет: они не матч. */
export const NET_MODES = ['gems', 'ball', 'hotzone', 'heist', 'knockout', 'promotion', 'showdown', 'duo'];
/* Людей на одной стороне в командном режиме — сколько бойцов в команде. */
export const TEAM_SEATS = 3;
/* Мест в комнате по устройству сторон: две стороны командного режима. */
export const ROOM_SEATS = 2 * TEAM_SEATS;
/* Сколько людей пускает комната сейчас. Главный экран ставит друзей
   бойцами рядом со своим, и в кадр входят трое — одна команда. Стороны
   и переходы между ними остаются рассчитаны на ROOM_SEATS: когда появятся
   дружеские матчи, предел поднимется, а не перепишется устройство. */
export const ROOM_LIMIT = TEAM_SEATS;

/**
 * Как комната делит людей в режиме: сколько сторон и мест на каждой.
 * Командные — две тройки. Одиночная битва — одна сторона на всех: люди
 * там друг другу соперники, и делить их не на что. Парная — пары по двое;
 * пар в матче пять, но людей в комнате не больше шести — на три пары.
 */
export function lineupOf(mode) {
  if (mode === 'showdown') return { sides: 1, seats: ROOM_SEATS };
  if (mode === 'duo') return { sides: ROOM_SEATS / 2, seats: 2 };
  return { sides: 2, seats: TEAM_SEATS };
}

/* Сколько сервер держит место оборвавшего связь: в комнате, а в бою —
   бойца, которого пока ведёт бот. Клиент стучится обратно чуть меньше
   (net/link.js, RETRY_FOR), чтобы последняя попытка успела до срока.
   Минуты хватает на смену сети и на переход телефона из фона. */
export const GRACE = 60;

/* Сколько секунд сервер держит комнату, где все нажали «в бой», перед go:
   поиск и загрузка, как в бою с ботами (ui/menu.js). Разброс — чтобы
   поиск не выглядел секундомером. Нижняя граница оставляет загрузке её
   полторы секунды (LOAD_LEAD там же) и хоть немного — поиску. */
export const SEARCH = [2.5, 5.5];

/* Сколько секунд живой боец в идущем бою может не ходить, не стрелять и не
   жать супер, пока его не заберёт бот (server/match.js). Стоящий столбом
   подводит команду сильнее бота; вернуться — кнопкой в окне, а не молча:
   человек, который отошёл, должен узнать, что бой шёл без него. */
export const AFK = 20;

/* Порт сервера матчей на своей машине. Отдельный от дев-сервера (8124):
   игру по-прежнему отдаёт он, а этот держит только сокеты. На VPS снаружи
   порта не видно — туда ходят через HTTPS-прокси на 443. */
export const NET_PORT = 8125;

/* Клик, который мир не выполнил (пауза атаки, патрон), ждёт столько шагов.
   Клиент стреляет у себя по своему счёту кадров, а догон и выброс кадров
   сжимают у сервера промежутки между ними на шаг-другой: клик ровно на
   конце паузы приходил на шаг раньше неё и пропадал — и у клиента на
   экране оставался выстрел, которого не было. Ждут клик оба одинаково:
   сервер (server/match.js) и клиент (net/client.js), — чтобы выстрел,
   выполненный сервером позже клика, клиент предсказал в тот же кадр. */
export const CLICK_WAIT = 6;

/* Ждущий клик на этот кадр: новый клик его сменяет, а отмена или смена
   того, что он пускал (атака или супер), — гасит: отпущенный супер
   не должен выйти обычной атакой. */
export function carried(carry, f) {
  if (f.release != null) return { release: f.release, sup: !!f.superHeld, left: CLICK_WAIT };
  if (!carry || f.cancel || carry.sup !== !!f.superHeld) return null;
  return carry;
}

/** Адрес сервера по умолчанию: с HTTPS-страницы — тот же домен по WSS. */
export function defaultServer(loc = globalThis.location) {
  if (!loc || loc.protocol === 'file:') return 'ws://localhost:' + NET_PORT;
  if (loc.protocol === 'https:') return 'wss://' + loc.host;
  return 'ws://' + loc.hostname + ':' + NET_PORT;
}

/* Сервер, с которым играет эта страница. ?server= в адресе — чтобы игра,
   открытая у себя, могла сыграть через настоящий сервер на VPS. Один на
   комнаты и на аккаунт: прогресс, сохранённый на одном сервере, а бой на
   другом, развёл бы игрока с самим собой. */
export function chosenServer(loc = globalThis.location) {
  const asked = loc?.search ? new URLSearchParams(loc.search).get('server') : null;
  return asked || defaultServer(loc);
}

/**
 * Устройство по строке User-Agent: {name, kind} — «Chrome · Windows»
 * и значок (phone, tablet, laptop). Нужно одно: чтобы игрок во вкладке
 * «Устройства» узнал свой телефон и чужой ноутбук. Точность тут не важна,
 * поэтому разбор грубый и без таблиц версий; неузнанное — «Браузер».
 * Порядок проверок значим: Edge, Opera и Яндекс пишут о себе и «Chrome»,
 * а Chrome — и «Safari».
 */
export function describeDevice(ua) {
  const s = String(ua || '');
  const browser = /YaBrowser|YaSearchBrowser/.test(s) ? 'Яндекс Браузер'
    : /Edg(e|A|iOS)?\//.test(s) ? 'Edge'
    : /OPR\/|Opera/.test(s) ? 'Opera'
    : /SamsungBrowser/.test(s) ? 'Samsung Internet'
    : /Firefox\/|FxiOS/.test(s) ? 'Firefox'
    : /Chrome\/|CriOS/.test(s) ? 'Chrome'
    : /Safari\//.test(s) ? 'Safari'
    : /node/i.test(s) ? 'Node'
    : 'Браузер';
  /* iPad с iPadOS 13 выдаёт себя за Mac: отличить его можно только
     по экрану, а у сервера экрана нет — пусть будет Mac. */
  const os = /iPhone/.test(s) ? 'iPhone'
    : /iPad/.test(s) ? 'iPad'
    : /Android/.test(s) ? 'Android'
    : /Windows/.test(s) ? 'Windows'
    : /CrOS/.test(s) ? 'ChromeOS'
    : /Mac OS X|Macintosh/.test(s) ? 'Mac'
    : /Linux/.test(s) ? 'Linux'
    : '';
  const kind = os === 'iPhone' || (os === 'Android' && /Mobile/.test(s)) ? 'phone'
    : os === 'iPad' || os === 'Android' ? 'tablet'
    : 'laptop';
  return { name: os ? `${browser} · ${os}` : browser, kind };
}

/* ---- аккаунты (docs/plans/accounts.md) ----
 *
 * Аккаунт — не сокет, а обычные запросы POST /api/<что> с JSON: сохранить
 * профиль или войти нужно и тому, кто не звал друзей, а держать ради этого
 * соединение незачем. Тело — {token, …}, ответ — объект или {why} с кодом
 * ошибки; why — фраза для игрока.
 *
 *   guest {name, profile}        завести гостя: {token, tag, name, rev}
 *   me {token}                   что лежит на сервере: {tag, name, login, rev, profile, devices, created, admin, inbox?}
 *   save {token, profile, done}  сохранить профиль: {rev, inbox?}; done — номер последней
 *                                применённой правки админа, такие вычёркиваются
 *   bind {token, login, password}  гостю — логин и пароль: {login}
 *   login {login, password}      войти с другого устройства: как me, плюс token
 *   password {token, old, password}  сменить пароль, зная старый
 *   others {token}               выйти на всех устройствах, кроме этого: {devices}
 *   devices {token}              устройства со входом: {devices: [{id, name, kind, at, ago, me}]} —
 *                                at — когда вошли, ago — сколько назад заходили
 *   revoke {token, id}           выйти на одном чужом устройстве: {devices}
 *   logout {token}               забыть этот токен
 *
 *   hi {token, done}             игра открыта: {asks, inbox?} — сколько ждёт запросов в друзья
 *   friends {token}              {friends, asks, sent} — карточки игроков
 *   add {token, tag}             позвать в друзья (встречный запрос — согласие): {friend, player}
 *   drop {token, tag}            удалить друга, отклонить или отменить запрос
 *   player {token, tag}          профиль по тегу: {player, is} — friend, sent, asks, me или ''
 *
 *   leaders {hero?}              таблица лидеров, общая или по бойцу: {rows} —
 *                                карточки игроков с местом rank и счётом score
 *
 *   admin {token, do, …}         админ-панель (server/admin.js), только логинам
 *                                из AZURESTARS_ADMINS: stats, find {q, sort}, view,
 *                                grant {tag, ops}, rename, ban {why, hours}, unban,
 *                                kick, password, rollback {i}, wipe, remove, log
 *
 * inbox — правки админа, ждущие игру: [{id, kind, …}], применяет их
 * Admin.apply (ui/profile.js). Забаненному любой запрос с токеном отвечает
 * 403 {why, banned: {why, until}}.
 */

/** Адрес запросов аккаунта рядом с сокетом: ws → http, wss → https. */
export function apiBase(ws) {
  return ws.replace(/^ws(s?):\/\//, 'http$1://').replace(/\/+$/, '') + '/api/';
}

/* Друзей у одного игрока. Сотня — больше, чем помещается в голове,
   и список ещё листается без поиска. */
export const FRIENDS_MAX = 100;

/* Мест в таблице лидеров. Двести — вершина, до которой есть смысл
   тянуться; ниже своё место игрок видит в закреплённой строке. */
export const LEADERS_SHOWN = 200;

/** Тег, как его ввели: без решётки и пробелов, заглавными. */
export const cleanTag = (raw) => String(raw ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');

/* Логин — только латиница, цифры и _: его вводят на телефоне по памяти,
   и «а» кириллицей вместо латинской не должна давать второй аккаунт.
   Регистр не различается — хранится строчными. */
export const LOGIN_MIN = 3;
export const LOGIN_MAX = 16;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;
const LOGIN_RE = /^[a-z0-9_]+$/;

export const cleanLogin = (raw) => String(raw ?? '').trim().toLowerCase();

/** Почему логин не годится, или null. */
export function loginProblem(login) {
  if (login.length < LOGIN_MIN) return `Логин — от ${LOGIN_MIN} символов`;
  if (login.length > LOGIN_MAX) return `Логин — не длиннее ${LOGIN_MAX} символов`;
  if (!LOGIN_RE.test(login)) return 'В логине — только латиница, цифры и _';
  return null;
}

/** Почему пароль не годится, или null. */
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) return `Пароль — от ${PASSWORD_MIN} символов`;
  if (password.length > PASSWORD_MAX) return `Пароль — не длиннее ${PASSWORD_MAX} символов`;
  return null;
}
