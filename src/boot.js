import { storage, initPlatform } from '@as/platform/index.js';
import { bootShow, bootStep, bootFail } from '@as/ui/bootscreen.js';
import { Reports } from '@as/net/reports.js';

/**
 * Точка входа страницы. Сама игра — main.js, но её граф модулей браузер
 * грузит целиком, прежде чем выполнить хоть строку: изнутри main.js ход его
 * собственной загрузки не показать. Поэтому сначала приходит этот файл
 * с экраном загрузки (десяток КБ), а игру он просит уже сам и смотрит, как
 * она приходит.
 *
 * Прогресс кода — число модулей из src/, которые браузер уже получил. Их
 * видно через Resource Timing: каждый пришедший файл — запись о ресурсе.
 */

bootShow();
/* Ошибки ловятся с первой строки: самая обидная — та, из-за которой игра
   не загрузилась вовсе, и о ней иначе не узнать никогда. */
Reports.install();

/* Сколько модулей ждать. Точное число браузер узнаёт, только разобрав весь
   граф, поэтому берём прошлый раз: он запоминается ниже, после загрузки.
   На первом заходе прошлого раза нет — тогда оценка; tools/modules.mjs
   следит, чтобы она не отстала от настоящего графа больше чем на пятую часть.
   Ошибка оценки не ломает ничего: полоса упрётся в потолок этапа и дождётся
   конца, или скакнёт в конце на остаток. */
const MODULES_HINT = 208;
const KEY = 'azurestars.bootModules';

let expected = MODULES_HINT;
try { expected = Number(storage.getItem(KEY)) || MODULES_HINT; } catch { /* приватный режим */ }

/* Буфер записей о ресурсах по умолчанию — 250, а модулей, шрифтов и карт
   набирается под двести: запас, чтобы счёт не встал на полпути. */
performance.setResourceTimingBufferSize?.(1000);

const seen = new Set();
const isModule = (url) => /\/src\/[^?#]+\.js(?:[?#]|$)/.test(url);
const count = (entries) => {
  for (const e of entries) if (isModule(e.name)) seen.add(e.name);
  /* Потолок чуть ниже конца этапа: пока main.js не выполнился, код не готов,
     сколько бы файлов ни пришло. */
  bootStep('code', Math.min(0.97, seen.size / expected), 'Загружаем игру…');
};

let watch = null;
try {
  watch = new PerformanceObserver((list) => count(list.getEntries()));
  watch.observe({ type: 'resource', buffered: true });
} catch { /* без Resource Timing полоса просто скакнёт, когда код придёт */ }

/* Площадка — до игры: профиль читается при загрузке её модулей, а облачные
   данные Яндекса приходят только асинхронно (platform/yandex.js). Отказа
   не бывает: без SDK игра идёт на локальном хранилище. */
await initPlatform();

import('@as/main.js').then(
  () => {
    watch?.disconnect();
    /* В собранном файле (tools/pack.mjs) модули приходят из blob и в записи
       о ресурсах не попадают — такой ноль запоминать нельзя. */
    if (seen.size >= 20) try { storage.setItem(KEY, String(seen.size)); } catch { /* приватный режим */ }
  },
  (e) => {
    watch?.disconnect();
    if (location.protocol !== 'file:') Reports.error(e, 'загрузка игры');
    bootFail(location.protocol === 'file:'
      ? 'Игру нужно открывать через локальный сервер, а не как файл.'
      : 'Не удалось загрузить игру: ' + e.message + '. Обнови страницу.');
  },
);
