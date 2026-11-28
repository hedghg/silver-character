/**
 * Соединение клиента с сервером матчей: сокет, приветствие с версией,
 * возвращение после обрыва и замер пинга. Работает и в браузере, и в node (там WebSocket встроен
 * с 22-й версии) — на этом стоит проверка tools/server.mjs.
 */
import { PROTOCOL, GRACE } from '@as/net/protocol.js';
import { featureOn } from '@as/platform/index.js';

/* Переподключение: первая попытка через полсекунды, дальше реже, но не
   реже раза в RETRY_MAX. Стучимся RETRY_FOR секунд — меньше, чем сервер
   держит место (GRACE): последняя попытка должна успеть до срока. */
const RETRY_FIRST = 0.5;
const RETRY_MAX = 4;
const RETRY_FOR = GRACE - 8;
const VERSION = 'Версия игры не совпадает с сервером — обнови страницу';
const ELSEWHERE = 'Аккаунт открыт на другом устройстве';

/**
 * Подключиться и поздороваться. Промис разрешается соединением, когда сервер
 * принял версию, и отклоняется понятной фразой — её и показывать игроку:
 * «сервер недоступен» и «обнови игру» лечатся по-разному.
 *
 * Оборвалась связь потом — соединение переподключается само, с ключом
 * из приветствия, и сервер возвращает человеку его место в комнате и бою.
 * Снаружи это видно тремя вызовами: `onlost(why)` — оборвалось, стучимся;
 * `onback(kept)` — вернулись, kept — место сохранилось; `onclose(why)` —
 * всё, насовсем. Подписки `on` переживают переподключение: сокет новый,
 * а соединение для игры то же.
 *
 * `token()` — токен аккаунта на миг приветствия: по нему сервер знает,
 * кто это из друзей (server/team.js). Спрашивается на каждое
 * переподключение — за время обрыва токен мог смениться. `sid` — сеанс
 * этой вкладки: аккаунт держит одна вкладка (server/accounts.js, `live`).
 */
export function connect(url, { timeout = 8000, retryFor = RETRY_FOR, token = () => '', sid = '' } = {}) {
  /* Единственное место, где игра открывает сокет: на площадке без сети
     дальше этой строки не уйти, что бы ни позвало. */
  if (!featureOn('net')) return Promise.reject(new Error('Сетевая игра здесь недоступна'));
  const handlers = new Map();
  let ws = null;
  let key = '';
  let quit = false;

  const link = {
    id: 0,
    url,
    /** Связь оборвалась, и идёт переподключение. */
    down: false,
    send: (msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); },
    on: (t, fn) => { handlers.set(t, fn); return link; },
    close: () => { quit = true; ws?.close(1000); },
    onclose: null,
    onlost: null,
    onback: null,
  };

  /* Один сокет до приветствия. Разрешается сообщением welcome. */
  const dial = () => new Promise((done, fail) => {
    let sock;
    try { sock = new WebSocket(url); } catch { fail(new Error('Неверный адрес сервера: ' + url)); return; }
    let ready = false;
    const timer = setTimeout(() => { sock.close(); fail(new Error('Сервер не ответил: ' + url)); }, timeout);
    sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL, back: key || undefined, token: token() || undefined, sid: sid || undefined }));
    sock.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (!ready) {
        clearTimeout(timer);
        if (msg.t === 'welcome') {
          ready = true;
          ws = sock;
          key = msg.key || '';
          link.id = msg.id;
          done(msg);
          return;
        }
        /* Вернуться в бой не пустили: аккаунт держит другая вкладка
           или устройство. Стучаться снова бессмысленно. */
        if (msg.t === 'elsewhere') handlers.get('elsewhere')?.(msg);
        const err = new Error(msg.t === 'bad' ? VERSION : msg.t === 'elsewhere' ? ELSEWHERE : 'Сервер ответил непонятно');
        err.final = msg.t === 'bad' || msg.t === 'elsewhere';
        fail(err);
        sock.close();
        return;
      }
      /* Длина — вторым аргументом: журнал сети считает по ней, сколько
         приносят снимки. Символы, а не байты, но JSON снимка — латиница. */
      handlers.get(msg.t)?.(msg, e.data.length);
    };
    sock.onerror = () => {};   // подробностей браузер не даёт; всё скажет onclose
    sock.onclose = (e) => {
      clearTimeout(timer);
      if (!ready) { fail(new Error('Не удалось подключиться к серверу: ' + url)); return; }
      if (sock === ws) { ws = null; dropped(e.code); }
    };
  });

  /*
   * Сокет закрылся. Закрыли сами, сервер отказал (4000 и выше) или сменил
   * нас другим соединением — это конец. Иначе стучимся обратно: сервер
   * за это время держит место и бойца.
   */
  async function dropped(code) {
    const why = code === 1001 ? 'Сервер перезапускается' : 'Связь с сервером потеряна';
    if (quit || code >= 4000) { link.onclose?.(why); return; }
    link.down = true;
    link.onlost?.(why);
    const end = Date.now() + retryFor * 1000;
    for (let i = 0; !quit && Date.now() < end; i++) {
      await new Promise((r) => setTimeout(r, 1000 * Math.min(RETRY_MAX, RETRY_FIRST * 2 ** i)));
      if (quit) break;
      try {
        const hi = await dial();
        link.down = false;
        link.onback?.(!!hi.back);
        return;
      } catch (e) {
        if (e.final) { link.down = false; link.onclose?.(e.message); return; }
      }
    }
    link.down = false;
    if (!quit) link.onclose?.(why);
  }

  return dial().then(() => link);
}

/**
 * Пинг: n замеров туда-обратно с паузой между ними. Время меряется часами
 * клиента, а сервер только возвращает метку — часы двух машин сравнивать
 * незачем, и расхождение их не портит замер.
 */
export async function measurePing(link, n = 20, gap = 100) {
  const rtt = [];
  let wait = null;
  link.on('pong', (m) => { rtt.push(performance.now() - m.c); wait?.(); });
  for (let i = 0; i < n; i++) {
    const got = new Promise((r) => { wait = r; });
    link.send({ t: 'ping', c: performance.now() });
    await Promise.race([got, new Promise((r) => setTimeout(r, 2000))]);
    await new Promise((r) => setTimeout(r, gap));
  }
  const s = [...rtt].sort((a, b) => a - b);
  const pick = (q) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]);
  return s.length
    ? { sent: n, got: s.length, min: pick(0), median: pick(0.5), p90: pick(0.9), max: Math.round(s[s.length - 1]) }
    : { sent: n, got: 0 };
}
