import { storage, useStorage } from '@as/platform/storage.js';
import { WEB_FEATURES, YANDEX_FEATURES } from '@as/platform/features.js';

/**
 * Площадка, на которой запущена игра, — единая точка. Остальной код
 * импортирует отсюда `platform` и `storage` и никогда не трогает SDK
 * площадки напрямую: SDK Яндекса — внешний скрипт, и правило «без
 * зависимостей» держится, пока он живёт только в `yandex.js`.
 *
 * Игра одна. Какая площадка — решает `globalThis.AZURESTARS_TARGET`, который
 * выставляет страница сборки для Яндекса (`tools/pack.mjs --target=yandex`);
 * в обычной раздаче его нет, и это сайт. `yandex.js` подгружается только
 * при `'yandex'`, так что сайт его не исполняет.
 *
 * Объект `platform` один и тот же всё время, поля подменяет `initPlatform`:
 * модули держат на него ссылку с момента загрузки, а адаптер готов только
 * после ответа SDK. Читать `platform.features` надо в момент использования,
 * а не при загрузке модуля.
 *
 * Что есть в интерфейсе:
 *   id        — 'web' | 'yandex'
 *   features  — см. features.js
 *   lang      — язык игрока по данным площадки: двухбуквенный код
 *   uiLang    — язык, на котором игра реально говорит: из UI_LANGS, пока тексты
 *               только русские — это всегда 'ru' (см. uiLang())
 *   ready()   — «игра загрузилась, можно показывать» (LoadingAPI.ready)
 *   ads       — interstitial() между матчами, rewarded() за награду; без площадки
 *               ничего не показывают и отвечают сразу. canReward — есть ли вообще
 *               видео за награду: от него зависят кнопки «посмотреть» в меню
 *   gameplay(on) — отметка «идёт игровой процесс» (GameplayAPI), повторы схлопываются
 *   leaderboard — таблицы площадки (yandex.js) или null: authorized(), signIn(),
 *               report(key, score), entries(key); key — 'total' или id бойца
 */

/* Флаги известны с первой строки, не дожидаясь SDK: сеть должна быть выключена
   уже для ошибок, которые ловит экран загрузки, а страница Яндекса объявляет
   цель до всех модулей. */
const yandex = globalThis.AZURESTARS_TARGET === 'yandex';

/* Языки, на которые переведены тексты. Строки лежат в разметке меню, описаниях
   героев и новостях (roadmap: единого модуля строк нет намеренно), так что
   перевод — отдельная большая работа, а не переключатель. Язык площадки
   сверяется с этим списком: показывать английскому игроку «en» в <html lang>
   поверх русского текста значило бы врать браузеру и читалкам экрана. */
export const UI_LANGS = Object.freeze(['ru']);

export const uiLang = (lang = platform.lang) => (UI_LANGS.includes(lang) ? lang : UI_LANGS[0]);

export const platform = {
  id: yandex ? 'yandex' : 'web',
  features: yandex ? YANDEX_FEATURES : WEB_FEATURES,
  lang: 'ru',
  leaderboard: null,
  ads: { canReward: false, interstitial: async () => false, rewarded: async () => false },
  gameplay() {},
  ready() {},
};

export { storage };

/** Проставить язык страницы по тому, на чём игра говорит на самом деле. */
export function applyLang(doc = globalThis.document) {
  if (doc?.documentElement) doc.documentElement.lang = uiLang();
}

/**
 * Включена ли возможность. Для `leaderboard` — любое значение, кроме
 * `'none'`. Спрашивать надо в миг использования, а не при загрузке модуля.
 */
export function featureOn(name) {
  const v = platform.features[name];
  return !!v && v !== 'none';
}

let started = null;

/**
 * Подготовить площадку. Звать один раз, до загрузки игры: профиль читается
 * при загрузке модуля, а облачные данные приходят только асинхронно.
 * Никогда не отказывает — при сбое SDK игра работает с локальным хранилищем.
 */
export function initPlatform(target = globalThis.AZURESTARS_TARGET) {
  started ??= (async () => {
    if (target !== 'yandex') return platform;
    const { createYandex } = await import('@as/platform/yandex.js');
    const impl = await createYandex({ sdk: globalThis.YaGames, local: safeLocal() });
    useStorage(impl.storage);
    Object.assign(platform, impl.platform);
    return platform;
  })();
  return started;
}

/**
 * Спрятать в разметке то, чего площадка не умеет: элементы с
 * `data-requires="net|chat|accounts|leaderboard"`. Прячутся, а не удаляются —
 * меню вешает на них обработчики по id, и пропавший элемент был бы ошибкой.
 */
export function applyFeatures(root = globalThis.document) {
  for (const el of root?.querySelectorAll?.('[data-requires]') ?? []) {
    el.hidden = !featureOn(el.dataset.requires);
  }
}

function safeLocal() {
  try { return globalThis.localStorage || null; } catch { return null; } // в сторонних фреймах доступ бросает
}
