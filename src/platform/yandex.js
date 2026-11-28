import { YANDEX_FEATURES } from '@as/platform/features.js';
import { holdOn, holdOff } from '@as/platform/hold.js';

/**
 * Адаптер Яндекс Игр. Единственный файл, который знает про SDK площадки
 * (`YaGames`, внешний скрипт `/sdk.js`).
 *
 * Сохранения (пункты 1.9, 1.11, 1.13.3 требований): прогресс обязан лежать
 * в облаке игрока, чтобы переезжать между устройствами. Игра читает его
 * синхронно (см. storage.js), а облако асинхронное, поэтому здесь два слоя:
 *
 *   * `mem` — копия в памяти, с неё игра читает и в неё пишет мгновенно;
 *     зеркалом пишется и в `localStorage`, если он доступен (на следующем
 *     запуске без связи игрок не теряет прогресс);
 *   * облако — один ключ `azurestars` с `{ t, d }`: метка последней записи
 *     и значения ключей из `CLOUD_KEYS`. Пишется с задержкой, одной записью
 *     на пачку изменений: у SDK есть лимит на частоту, а профиль меняется
 *     на каждый выстрел счётчиков.
 *
 * Кто новее — решает метка `t`: облако новее локального — берём облако,
 * локальное новее или облака ещё нет (игрок начинал играть без SDK) — берём
 * локальное и отправляем наверх. Часы разных устройств разойтись могут, но
 * ошибка тут — «взяли чуть старую копию», а не потеря всего.
 *
 * Только то, что нужно переносить между устройствами. Громкость, сброс
 * кадра, касания, диагностика — свойства устройства, они остаются локальными.
 *
 * Таблица лидеров — таблицы площадки (`ysdk.leaderboards`). Их заводят руками
 * в консоли, по одной на счёт: `LB_TOTAL` и `LB_HERO_PREFIX` + id бойца
 * (список — docs/plans/yandex.md). Вписать результат может только вошедший
 * игрок, читать таблицу — любой.
 */

/* Технические названия таблиц в консоли. Меняются только вместе с консолью. */
export const LB_TOTAL = 'trophies';
export const LB_HERO_PREFIX = 'hero_';
export const lbName = (key) => (key === 'total' ? LB_TOTAL : LB_HERO_PREFIX + key);
const LB_SENT = 'azurestars.lbSent';
/* Больше двадцати первых строк getEntries не отдаёт. */
const LB_TOP = 20;
const LB_AROUND = 3;

const CLOUD_KEYS = new Set([
  'azurestars.profile',
  'azurestars.battlelog',
  'azurestars.maps',
  'azurestars.tutorial',
  'azurestars.news.read',
  'azurestars.homeHint',
  'azurestars.dailyOpen',
  'azurestars.heroSort',
  'azurestars.heroSortDir',
  'azurestars.ads',
]);

const CLOUD_FIELD = 'azurestars';
const STAMP_KEY = 'azurestars.cloudStamp';

/* Лимиты SDK: данные игрока — 200 КБ и 100 записей за 5 минут, то есть реже
   раза в три секунды; пачка в 4 с оставляет запас. Результат в таблицу —
   не чаще раза в секунду (lbGap). */
const DEBOUNCE_MS = 4000;
const SDK_WAIT_MS = 8000;

/* Реклама между матчами не чаще, чем раз в две минуты: площадка и сама
   отсекает частые показы, но игра, которая просит рекламу после каждого боя,
   выглядит назойливой — и первую рекламу игрок не должен увидеть, не
   успев поиграть (отсчёт идёт с запуска). */
const AD_GAP_MS = 2 * 60 * 1000;
/* Реклама, которая не сообщила о конце, не должна запереть игру навсегда. */
const AD_SAFETY_MS = 90 * 1000;

const withTimeout = (p, ms) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error('SDK не ответил')), ms)),
]);

/**
 * @param sdk    глобальный `YaGames` (или заглушка в проверках); без него
 *               игра работает на одном локальном хранилище
 * @param local  `localStorage` или `null`, если он закрыт
 */
export async function createYandex({ sdk, local = null, lbGap = 1200, adGap = AD_GAP_MS }) {
  const mem = new Map();
  try {
    for (let i = 0; i < (local?.length ?? 0); i++) {
      const k = local.key(i);
      mem.set(k, local.getItem(k));
    }
  } catch { /* хранилище закрыто — останемся с памятью */ }

  const mirror = (k, v) => {
    try { if (v == null) local?.removeItem(k); else local?.setItem(k, v); } catch { /* не судьба */ }
  };

  let ysdk = null;
  let player = null;
  let dirty = false;
  let timer = 0;
  let saving = null;

  /* Блок для облака: только переносимые ключи. */
  const pack = () => {
    const d = {};
    for (const k of CLOUD_KEYS) if (mem.has(k)) d[k] = mem.get(k);
    return { t: Number(mem.get(STAMP_KEY)) || Date.now(), d };
  };

  async function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!dirty || !player) return;
    if (saving) { await saving; if (!dirty) return; }
    dirty = false;
    saving = player.setData({ [CLOUD_FIELD]: pack() }).catch(() => { dirty = true; }); // повторим со следующей записью
    await saving;
    saving = null;
  }

  const touch = () => {
    const t = String(Date.now());
    mem.set(STAMP_KEY, t);
    mirror(STAMP_KEY, t);
    dirty = true;
    if (!player || timer) return;
    timer = setTimeout(flush, DEBOUNCE_MS);
  };

  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem(k, v) {
      v = String(v);
      mem.set(k, v);
      mirror(k, v);
      if (CLOUD_KEYS.has(k)) touch();
    },
    removeItem(k) {
      mem.delete(k);
      mirror(k, null);
      if (CLOUD_KEYS.has(k)) touch();
    },
  };

  /* Взять игрока и сверить его облако с локальным. Зовётся и при запуске, и
     после входа: вошедший игрок — другой объект, и данные у него другие. */
  async function pull() {
    player = await withTimeout(ysdk.getPlayer({ scopes: false }), SDK_WAIT_MS);
    const cloud = (await withTimeout(player.getData([CLOUD_FIELD]), SDK_WAIT_MS))?.[CLOUD_FIELD];
    const localT = Number(mem.get(STAMP_KEY)) || 0;
    if (cloud && typeof cloud === 'object' && cloud.d && Number(cloud.t) > localT) {
      for (const k of CLOUD_KEYS) {
        if (typeof cloud.d[k] === 'string') { mem.set(k, cloud.d[k]); mirror(k, cloud.d[k]); }
        else { mem.delete(k); mirror(k, null); }
      }
      mem.set(STAMP_KEY, String(cloud.t));
      mirror(STAMP_KEY, String(cloud.t));
    } else if ([...CLOUD_KEYS].some((k) => mem.has(k))) {
      dirty = true;   // локальный прогресс новее облака или облака нет — отправим
    }
  }

  let lang = 'ru';
  try {
    if (!sdk) throw new Error('нет SDK');
    ysdk = await withTimeout(sdk.init(), SDK_WAIT_MS);
    lang = String(ysdk.environment?.i18n?.lang || 'ru').slice(0, 2).toLowerCase();
    await pull();
  } catch {
    /* Нет SDK, нет связи или площадка не ответила: играем на локальном
       хранилище. Запись в облако при этом не копится — `player` пуст. */
    player = null;
  }

  /* ---- таблицы лидеров ---- */

  const authorized = () => {
    try { return !!player?.isAuthorized?.(); } catch { return false; }
  };
  const uid = () => { try { return String(player?.getUniqueID?.() || ''); } catch { return ''; } };

  /* Что уже отправлено этим игроком: счёт не изменился — запрос не нужен
     (setScore — не чаще раза в секунду, а таблиц у игры полтора десятка). */
  const sentFor = () => {
    try {
      const v = JSON.parse(mem.get(LB_SENT) || 'null');
      return v && v.uid === uid() && v.scores ? v.scores : {};
    } catch { return {}; }
  };
  const remember = (key, score) => {
    const v = JSON.stringify({ uid: uid(), scores: { ...sentFor(), [key]: score } });
    mem.set(LB_SENT, v);
    mirror(LB_SENT, v);
  };

  const want = new Map();   // key → счёт, который надо отправить
  let draining = null;

  async function drain() {
    while (want.size && player && authorized()) {
      const [key, score] = want.entries().next().value;
      want.delete(key);
      if (sentFor()[key] === score) continue;
      try {
        await ysdk.leaderboards.setScore(lbName(key), score);
        remember(key, score);
      } catch {
        /* Лимит, обрыв или таблицы нет в консоли: пропускаем — следующий матч
           принесёт свежий счёт, а ждать здесь значило бы стоять в очереди. */
      }
      if (want.size && lbGap) await new Promise((r) => setTimeout(r, lbGap));
    }
  }

  /* Сброс метки — после завершения, а не внутри: drain без единого await
     отработал бы целиком до присваивания и оставил бы метку навсегда. */
  const startDrain = () => {
    draining = drain().finally(() => { draining = null; });
    return draining;
  };

  const leaderboard = {
    /** Вошёл ли игрок: без входа счёт в таблицу не вписать. */
    authorized,
    /** Окно входа Яндекса; после него сверяется облако нового игрока. */
    async signIn() {
      try {
        await ysdk.auth.openAuthDialog();
        await pull();
        if (dirty) flush();
        if (want.size && !draining) startDrain();
      } catch { /* окно закрыли */ }
      return authorized();
    },
    /** Счёт в таблицу: `key` — 'total' или id бойца. Уходит в своё время, не сразу. */
    report(key, score) {
      want.set(key, Math.max(0, Math.round(score)));
      if (!draining && authorized()) startDrain();
      return draining;
    },
    /** Строки таблицы: `{ok, rows: [{rank, name, score, you}], why}`. */
    async entries(key) {
      try {
        const r = await withTimeout(ysdk.leaderboards.getEntries(lbName(key), {
          quantityTop: LB_TOP, includeUser: authorized(), quantityAround: LB_AROUND,
        }), SDK_WAIT_MS);
        const me = uid();
        const rows = (r.entries || []).map((e) => ({
          rank: e.rank,
          name: String(e.player?.publicName || '').trim() || 'Игрок',
          score: e.score,
          you: !!me && String(e.player?.uniqueID) === me,
        }));
        return { ok: true, rows };
      } catch {
        return { ok: false, why: 'Таблица не отвечает — попробуй позже' };
      }
    },
  };

  /* ---- реклама, пауза, игровой процесс ---- */

  let lastAd = Date.now();
  let adBusy = null;

  /* Один показ: открылась — мир и звук держатся (4.7), закрылась или упала —
     отпускаются. Отвечает, показана ли реклама, а у видео — выдана ли награда. */
  const showAd = (start) => new Promise((resolve) => {
    let rewarded = false;
    let shown = false;
    let over = false;
    const safety = setTimeout(() => end(), AD_SAFETY_MS);
    function end() {
      if (over) return;
      over = true;
      clearTimeout(safety);
      holdOff('ad');
      resolve({ shown, rewarded });
    }
    try {
      start({
        onOpen: () => { shown = true; holdOn('ad'); },
        onRewarded: () => { rewarded = true; },
        onClose: end,
        onError: end,
        onOffline: end,
      });
    } catch { end(); }
  });

  const ads = {
    /** Кнопки «за видео» показываются, только если SDK ответил. */
    canReward: !!ysdk,
    /**
     * Полноэкранная реклама в логической паузе (4.4). Звать между матчами,
     * не посреди боя. Разрешается, когда реклама закрылась или её не было:
     * вызывающему всё равно, показали ли, — он идёт дальше.
     */
    async interstitial() {
      if (!ysdk || adBusy || Date.now() - lastAd < adGap) return false;
      adBusy = showAd((callbacks) => ysdk.adv.showFullscreenAdv({ callbacks }));
      const r = await adBusy;
      adBusy = null;
      if (r.shown) lastAd = Date.now();
      return r.shown;
    },
    /** Видео за награду. Отвечает true, только если игрок досмотрел и награду надо выдать (4.5). */
    async rewarded() {
      if (!ysdk || adBusy) return false;
      adBusy = showAd((callbacks) => ysdk.adv.showRewardedVideo({ callbacks }));
      const r = await adBusy;
      adBusy = null;
      if (r.shown) lastAd = Date.now();
      return r.rewarded;
    },
  };

  /* Площадка просит остановиться и продолжить сама: меню Яндекса, чужая реклама. */
  try {
    ysdk?.on?.('game_api_pause', () => holdOn('platform'));
    ysdk?.on?.('game_api_resume', () => holdOff('platform'));
  } catch { /* старый SDK без событий — останутся реклама и фокус */ }

  /* Начался и кончился игровой процесс: Яндекс по этим отметкам отличает
     игру от меню (GameplayAPI). Повторы схлопываются — зовёт каждый кадр. */
  let playing = false;
  const gameplay = (on) => {
    if (on === playing) return;
    playing = on;
    try {
      const api = ysdk?.features?.GameplayAPI;
      if (on) api?.start?.(); else api?.stop?.();
    } catch { /* не судьба */ }
  };

  /* Закрытие вкладки не ждёт таймера: уходящий прогресс шлём сразу. */
  const onHide = () => { if (globalThis.document?.visibilityState !== 'visible') flush(); };
  globalThis.document?.addEventListener?.('visibilitychange', onHide);
  globalThis.addEventListener?.('pagehide', () => flush());
  if (dirty) flush();

  return {
    storage,
    flush,
    platform: {
      id: 'yandex',
      /* Таблица есть, только если SDK ответил: без него пустая вкладка хуже
         её отсутствия. */
      features: ysdk ? { ...YANDEX_FEATURES, leaderboard: 'sdk' } : YANDEX_FEATURES,
      leaderboard: ysdk ? leaderboard : null,
      ads,
      gameplay,
      lang,
      ready() { try { ysdk?.features?.LoadingAPI?.ready?.(); } catch { /* не судьба */ } },
    },
  };
}
