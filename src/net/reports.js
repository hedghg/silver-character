/**
 * Что игра сообщает серверу сама, помимо аккаунта: пойманные ошибки,
 * сообщения игрока о проблеме и итоги боёв с ботами для статистики бойцов
 * (server/reports.js, server/herostats.js).
 *
 * Модуль лёгкий нарочно: его подключает экран загрузки (boot.js) раньше
 * самой игры, чтобы поймать и ошибку, из-за которой игра не загрузилась.
 * Поэтому профиль и аккаунт он не импортирует — кто играет и где, ему
 * рассказывает игра, когда загрузится (`Reports.about`).
 *
 * Всё уходит без токена и без ожидания ответа: отчёт не должен ни забирать
 * аккаунт у другой вкладки (server/accounts.js, handle), ни тормозить игру,
 * ни ломать её, если сервера нет.
 */
import { PROTOCOL, chosenServer, apiBase } from '@as/net/protocol.js';
import { featureOn } from '@as/platform/index.js';

/* Разных ошибок за сеанс. Сломанный кадр бросает одно и то же каждый
   кадр — повторы отсекаются по тексту, а предел держит и тот случай,
   когда текст каждый раз новый (в нём число или id). */
const SESSION_MAX = 20;
/* Сколько последних ошибок помнить для сообщения игрока: написавший
   «всё зависло» почти всегда видел одну из них. */
const RECENT = 10;
const STACK_MAX = 4000;

const sent = new Set();
const recent = [];
let about = () => ({});

function post(name, body) {
  /* Без сети — ни отчётов об ошибках, ни статистики: данные игрока на сторону
     не уходят (условия Яндекс Игр про данные пользователей). */
  if (!featureOn('net')) return Promise.resolve({ ok: false, why: 'Нет связи с сервером' });
  try {
    return fetch(apiBase(chosenServer()) + name, {
      /* text/plain — без предварительного OPTIONS, как в net/account.js;
         keepalive — отчёт об ошибке при закрытии вкладки тоже дойдёт. */
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), keepalive: true,
    }).then(async (res) => ({ ok: res.ok, ...(await res.json().catch(() => ({}))) }), () => ({ ok: false, why: 'Нет связи с сервером' }));
  } catch {
    return Promise.resolve({ ok: false, why: 'Нет связи с сервером' });
  }
}

/* Кто и где — то, что игра рассказала о себе, плюс то, что видно всегда. */
function context() {
  let who = {};
  try { who = about() || {}; } catch { /* рассказ сам сломался — отчёт важнее */ }
  const g = globalThis;
  return {
    ver: PROTOCOL, tag: who.tag || '', name: who.name || '', where: who.where || '',
    page: g.location ? g.location.pathname + g.location.search : '',
    screen: g.innerWidth ? `${g.innerWidth}×${g.innerHeight}@${g.devicePixelRatio || 1}` : '',
  };
}

/* Своя ли это ошибка. Расширения браузера и чужие скрипты бросают в то же
   окно, и их ошибки — не наши. Файл из src/ или из blob (игра одним
   файлом, tools/pack.mjs) — наш; «Script error.» без файла — чужой
   скрипт, чьих подробностей браузер не отдаёт. */
function ours(file) {
  if (!file) return true;   // отказ промиса: файла нет, но бросили мы
  return file.startsWith('blob:') || /\/src\/|\/index\.html/.test(file) || file.startsWith(globalThis.location?.origin || '\0');
}

function catchError(message, stack, src) {
  const text = String(message || 'неизвестная ошибка').slice(0, 500);
  const key = text + '|' + src;
  recent.push(`${new Date().toISOString().slice(11, 19)} ${text}${src ? ' @ ' + src : ''}`);
  if (recent.length > RECENT) recent.shift();
  if (sent.has(key) || sent.size >= SESSION_MAX) return;
  sent.add(key);
  post('report', { kind: 'error', text, stack: String(stack || '').slice(0, STACK_MAX), src, ...context() });
}

let installed = false;

export const Reports = {
  /** Слушать ошибки страницы. Зовётся раз, как можно раньше. */
  install() {
    if (installed || !globalThis.addEventListener) return;
    installed = true;
    globalThis.addEventListener('error', (e) => {
      /* Не загрузилась картинка или шрифт — тоже 'error', но без message. */
      if (!e.message || e.message === 'Script error.' || !ours(e.filename)) return;
      const file = (e.filename || '').replace(/^.*\/src\//, 'src/');
      catchError(e.message, e.error?.stack, file ? `${file}:${e.lineno}:${e.colno}` : '');
    });
    globalThis.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      /* Оборванный запрос (AbortController, нет сети) — не ошибка игры. */
      if (r?.name === 'AbortError' || (r instanceof TypeError && /fetch|network/i.test(r.message))) return;
      catchError(r?.message || String(r), r?.stack, '');
    });
  },

  /** Ошибка, которую поймали руками, но знать о ней всё равно надо. */
  error(e, where = '') {
    catchError(e?.message || String(e), e?.stack, where);
  },

  /** fn() → {tag, name, where}: кто играет и на каком он экране. */
  about(fn) { about = fn; },

  /** Сообщение игрока о проблеме. Отвечает {ok, why}. */
  send(text) {
    return post('report', { kind: 'user', text: String(text).slice(0, 2000), recent: recent.slice(), ...context() });
  },

  /**
   * Итог боя с ботами — в статистику бойцов. Сетевой бой сюда не идёт:
   * его итог сервер записал сам по своему миру (server/match.js, statOf).
   * `stat` — строка в виде server/herostats.js (cleanStat).
   */
  match(stat) {
    post('match', { ...stat, tag: context().tag });
  },
};
