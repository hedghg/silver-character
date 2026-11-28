import { storage } from '@as/platform/index.js';
import { HERO_LIST, HEROES } from '@as/heroes/index.js';
import { matchTrophies, heroRank } from '@as/progression/trophies.js';
import { costOf, MAX_LEVEL } from '@as/progression/levels.js';
import { ROAD_STEPS, stepAt, unlockStep, claimable, heroUnlock } from '@as/progression/road.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { rollBox, BOX_ORDER, LUCK_CAP } from '@as/progression/boxes.js';
import { STAR_LEVEL, STAR_PRICE, starPowerOf, starPowersOf } from '@as/progression/starpowers.js';
import { PASS_MAX, PASS_PRICE, passProgress, passRewards, bonusBox, seasonAt, dayNumber, BETA_END_DAY } from '@as/progression/pass.js';
import { makeQuest, questDelta, megaXp, megaReward, DAILY_SLOTS, SEASON_EVERY, SEASON_BATCH, MEGA_COUNT, MEGA_FREE, MEGA_CHOICES } from '@as/progression/quests.js';
import { DAILY_XP_CAP, WIN_REWARDS, freshDaily, dailyXp } from '@as/progression/daily.js';
import { MODE_UI } from '@as/ui/modeui.js';
import { isIcon, isPin, isSeasonCosmetic, isMasteryCosmetic } from '@as/ui/cosmetics.js';
import {
  MASTERY_CAP, MASTERY_MAX, masteryLevel, masteryGain, masteryContribution, masteryOutcome, rewardOf, rewardIsSoon,
  decorOwned, masteryTitleHero, masteryTitleId,
} from '@as/progression/mastery.js';
import { sanitizeName, nameProblem } from '@as/progression/names.js';
import { makeDeals, makeOffers, makeSkins, catalog, heroOffer, rewardsOf, OFFER_DAYS, priceKind, priceAmount } from '@as/progression/shop.js';
import { skinById, skinOf } from '@as/heroes/skins.js';
import { adDealOf, adGifts } from '@as/progression/adrewards.js';
import { letterOf, letterFor, cleanLetter, ADMIN_PREFIX } from '@as/progression/mail.js';
import { RANKED, passState, shopState, CARD_ICONS, PIN_SLOTS, DEFAULT_PINS, isOpen, heroOpen, normalize, isTag } from '@as/ui/profile-schema.js';

/**
 * Что игра помнит об игроке между запусками: выбор режима, бойца и карты,
 * кошелёк, трофеи каждого бойца и то, проходил ли он полигон.
 *
 * Про открытость бойцов спрашивают ровно в одном месте — `unlocked()`, про
 * открытость режимов — в `modeOpen()`. Режим, стоящий на пути, открыт, когда
 * его этап забран; которого на пути нет — открыт всегда. У бойца три пути
 * (`heroUnlock`): начальный открыт сразу, стоящий на пути — забранным этапом,
 * остальные — выпав из ящика (`boxHeroes`).
 *
 * Монеты и очки силы копятся за матчи и тратятся на уровни силы бойцов —
 * по обеим валютам сразу. Уровень хранится у каждого бойца свой: прокачка
 * привязана к тому, кем ты играешь, а не к общему счётчику аккаунта.
 *
 * Очки силы лежат в двух местах. У каждого бойца свои (`heroPower`) — их
 * приносят матчи этим бойцом и ящики. И общий банк (`power`), как монеты, —
 * его пополняет путь трофеев, и туда же перешёл запас из времён, когда очки
 * были только общими. Уровень оплачивается сначала очками самого бойца,
 * недостающее добирается из банка: так своё не залёживается, а банк
 * остаётся запасом на того, кого решишь качать.
 *
 * Azure Pass и задания тоже живут здесь, в той же записи: награды пасса
 * пишут в те же кошельки, а задания двигает тот же матч, что даёт трофеи.
 * Сама арифметика пасса и заданий — в progression/pass.js и quests.js; здесь
 * только их состояние и то, как оно меняется.
 *
 * Магазин тоже здесь: витрина дня хранится в профиле (`state.shop`), а не
 * собирается на каждый заход, — обещанное утром должно дожить до полуночи,
 * а не меняться от каждой покупки уровня. Что на витрине и почём —
 * progression/shop.js.
 *
 * Для экрана профиля здесь же лежат имя, тег, любимый боец, украшения
 * боевой карточки и счётчики матчей и побед. Счётчики — единственное в профиле, чего нельзя восстановить задним
 * числом: журнал боёв держит двадцать матчей, и всё, что старше, существует
 * только в этих числах.
 */

/* Формат записи и её починка — в profile-schema.js. Прежние имена отсюда
   остаются: снаружи профиль по-прежнему один модуль, и тем, кто брал имя
   или тег отсюда, искать их заново незачем. */
export {
  RANKED, DEFAULT_NAME, NAME_MAX, cleanName, makeTag, CARD_ICONS, PIN_SLOTS, DEFAULT_PINS,
} from '@as/ui/profile-schema.js';

const KEY = 'azurestars.profile';

function load() {
  try {
    const raw = storage.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : {});
  } catch {
    return normalize({});   // приватный режим или битая запись — играем с нуля
  }
}

const state = load();

/* Кто хочет знать о каждом сохранении — аккаунт (net/account.js): он
   отправляет профиль на сервер. Подписка, а не импорт аккаунта сюда:
   профиль живёт и без сервера — в проверках, в игре одним файлом. */
const watchers = [];

function save() {
  try { storage.setItem(KEY, JSON.stringify(state)); } catch { /* не судьба */ }
  for (const fn of watchers) fn();
}

/* ---- трофеи за матч ---- */

/* Прибавить бойцу трофеи, не уходя ниже нуля. Отвечает настоящее изменение
   после этой поправки или null, если бойца или числа нет. Рекорд тянется
   следом — от него зависят этапы пути. */
function addTrophies(heroId, n) {
  if (!Object.hasOwn(state.trophies, heroId) || !Number.isSafeInteger(n)) return null;
  const before = state.trophies[heroId];
  state.trophies[heroId] = Math.max(0, before + n);
  state.trophyBest = Math.max(state.trophyBest, Profile.totalTrophies);
  noteRank(heroId);
  return state.trophies[heroId] - before;
}

/* Ранг не падает: запомнить высший, которого боец достиг. Зовётся после
   каждого изменения трофеев — их может убыть, а ранг остаётся. */
function noteRank(heroId) {
  state.rankBest[heroId] = Math.max(state.rankBest[heroId] || 0, heroRank(state.trophies[heroId]));
}

/* Сколько видео за награду смотрели сегодня — по одной записи на устройство,
   а не в профиле: это не прогресс, а суточный счётчик, и ради него профилю не
   нужны ни схема, ни сервер. Новые сутки — чистый лист. */
const AD_KEY = 'azurestars.ads';

function adLedger(now) {
  try {
    const l = JSON.parse(storage.getItem(AD_KEY) || 'null');
    if (l && l.day === dayNumber(now) && l.used && typeof l.used === 'object') return l;
  } catch { /* битая запись — как будто сегодня ещё не смотрели */ }
  return { day: dayNumber(now), used: {} };
}

function setStreak(heroId, n) {
  if (!Object.hasOwn(state.streaks, heroId) || !Number.isSafeInteger(n)) return;
  state.streaks[heroId] = Math.max(0, n);
  state.streakBest = Math.max(state.streakBest, state.streaks[heroId]);
}

/* Начисленное сервером за сетевые бои, по зерну матча, — пока экран итога
   его не забрал. Помнить нужно только последний бой, но пара запасных
   ничего не стоит: бой, чей итог так и не показали (вышел посреди), уже
   начислен, а показывать его некому. */
const battles = new Map();
const BATTLES_KEPT = 4;

/* ---- пасс: внутренняя кухня ---- */

/* Повтор сезонного украшения — ему уже некуда деться, поэтому монетами. */
export const DUPLICATE_COINS = 250;

/** Открытые сейчас бойцы и режимы: из них собираются задания. */
function openPools() {
  return {
    heroes: HERO_LIST.filter((h) => Profile.unlocked(h.id)).map((h) => h.id),
    modes: RANKED.filter((id) => isOpen(state.claimed, 'mode', id)),
  };
}

function newQuest(tier, avoid, opts = {}) {
  const q = makeQuest(tier, { open: openPools(), avoid, ...opts });
  if (!q) return null;
  state.pass.uid += 1;
  return { uid: state.pass.uid, ...q, progress: 0, done: false };
}

/* Три варианта очередного мега-задания; с девятого — вдвое длиннее и только с пассом. */
function rollMega() {
  const m = state.pass.mega;
  m.variants = [];
  m.choice = 0;
  m.ready = false;
  for (let i = 0; i < MEGA_CHOICES; i++) {
    const q = newQuest('mega', m.variants, { pass: m.index >= MEGA_FREE, xp: megaXp(m.index) });
    if (q) m.variants.push(q);
  }
}

/** Опыт с задания. Удвоитель прибавляет столько же, сколько в нём осталось. */
function gainXp(base) {
  const extra = Math.min(base, state.doubler);
  state.doubler -= extra;
  state.pass.xp += base + extra;
  return base + extra;
}

/**
 * Начислить награды. Возвращает, что показать: `items` — сложенные валюты
 * и украшения, `boxes` — ящики, уже разыгранные и начисленные, каждый своим
 * содержимым: «10 ящиков» — это десять открытий подряд, а не один ящик
 * с суммой. Сложенный ящик выглядел как один усиленный, и бойца из третьего
 * по счёту было не отличить от бойца из десятого. Ящики, как и на пути
 * трофеев, начисляются до анимации.
 */
function grant(list) {
  const sums = new Map();
  const extras = [];
  const loots = new Map();
  const add = (kind, amount) => sums.set(kind, (sums.get(kind) || 0) + amount);
  for (const it of list) {
    if (it.kind === 'coins') { state.coins += it.amount; add('coins', it.amount); }
    /* Очки силы с бойцом — ему лично (покупка в магазине), без бойца — в банк. */
    if (it.kind === 'power' && it.hero) {
      if (Object.hasOwn(state.heroPower, it.hero)) state.heroPower[it.hero] += it.amount;
      extras.push({ kind: 'power', hero: it.hero, amount: it.amount });
    }
    if (it.kind === 'power' && !it.hero) { state.power += it.amount; add('power', it.amount); }
    if (it.kind === 'gems') { state.gems += it.amount; add('gems', it.amount); }
    if (it.kind === 'doubler') { state.doubler += it.amount; add('doubler', it.amount); }
    if (it.kind === 'pin' || it.kind === 'icon') {
      if (state.owned.includes(it.id)) {
        state.coins += DUPLICATE_COINS;
        add('coins', DUPLICATE_COINS);
      } else {
        state.owned.push(it.id);
        extras.push({ kind: it.kind, id: it.id });
      }
    }
    if (it.kind === 'star' && addStar(it.hero, it.id)) extras.push({ kind: 'star', hero: it.hero, id: it.id });
    if (it.kind === 'hero' && openHero(it.hero)) extras.push({ kind: 'hero', hero: it.hero });
    if (it.kind === 'skin' && addSkin(it.id)) extras.push({ kind: 'skin', id: it.id });
    if (it.kind === 'box') {
      /* Каждый ящик разыгрывается уже после начисления предыдущего: выпавший
         боец второй раз не выпадет, а удача копится от ящика к ящику. */
      const loot = Profile.rollBox(it.size);
      applyItems(loot);
      if (!loots.has(loot.kind)) loots.set(loot.kind, []);
      loots.get(loot.kind).push(loot);
    }
  }
  return {
    items: [...[...sums].map(([kind, amount]) => ({ kind, amount })), ...extras],
    boxes: BOX_ORDER.filter((kind) => loots.has(kind)).flatMap((kind) => loots.get(kind)),
  };
}

function applyItems(loot) {
  for (const item of loot.items) {
    if (item.type === 'coins') state.coins += item.amount;
    if (item.type === 'gems') state.gems += item.amount;
    if (item.type === 'power' && Object.hasOwn(state.heroPower, item.hero)) state.heroPower[item.hero] += item.amount;
    if (item.type === 'hero') openHero(item.hero);
    if (item.type === 'star') addStar(item.hero, item.id);
  }
  if (Number.isSafeInteger(loot.luck)) state.boxLuck = Math.min(LUCK_CAP, Math.max(0, loot.luck));
  if (Number.isSafeInteger(loot.starLuck)) state.starLuck = Math.min(LUCK_CAP, Math.max(0, loot.starLuck));
}

/* Боец, которого нельзя открыть на пути, — из ящика или из магазина. Оба пути
   пишут в один список `boxHeroes`: для открытости неважно, откуда он пришёл. */
function openHero(heroId) {
  if (heroUnlock(heroId) !== 'box' || state.boxHeroes.includes(heroId)) return false;
  state.boxHeroes.push(heroId);
  return true;
}

/* Сила в коллекцию бойца. Первая полученная сразу становится выбранной:
   иначе боец девятого уровня с силой шёл бы в бой без неё. */
function addStar(heroId, id) {
  if (!starPowerOf(HEROES[heroId], id)) return false;
  const own = (state.stars[heroId] ||= []);
  if (own.includes(id)) return false;
  own.push(id);
  if (!state.starPick[heroId]) state.starPick[heroId] = id;
  return true;
}

/**
 * Боец целиком: открыт, на последнем уровне и со всеми звёздными силами.
 * Открывается тем путём, каким его открывает игра (как Admin.openHero):
 * с пути — забранным этапом, иначе — в коллекцию из ящиков. Отвечает
 * содержимое ящика, которым это показывают: боец первым, потом его силы.
 *
 * Боец здесь первым, хотя обычный ящик кладёт его последним: подарок —
 * это сам боец, а силы — подробности о нём, и раскрывать их до бойца
 * значило бы назвать его раньше, чем перевернулась карточка.
 */
function maxHero(heroId) {
  const hero = HEROES[heroId];
  if (!hero) return null;
  const fresh = !Profile.unlocked(heroId);
  if (fresh && heroUnlock(heroId) === 'road') {
    const at = unlockStep('hero', heroId).at;
    if (!state.claimed.includes(at)) state.claimed.push(at);
  } else if (fresh) {
    openHero(heroId);
  }
  state.levels[heroId] = MAX_LEVEL;
  const stars = starPowersOf(hero).filter((sp) => addStar(heroId, sp.id));
  return {
    kind: 'mega',
    gift: true,
    items: [
      { type: 'hero', hero: heroId, level: MAX_LEVEL, fresh },
      ...stars.map((sp) => ({ type: 'star', hero: heroId, id: sp.id })),
    ],
  };
}

/* Скин в коллекцию — и сразу на бойца: скин покупают, чтобы в нём играть,
   и купленный облик, который надо ещё найти и надеть в карточке, выглядел
   бы как покупка, которая не сработала. Снять его можно там же. */
function addSkin(id) {
  const skin = skinById(id);
  if (!skin || state.skins.includes(id)) return false;
  state.skins.push(id);
  state.skinPick[skin.hero] = id;
  return true;
}

/**
 * Сезон кончился, а награды остались незабранными — отдаём их сами. Игрок их
 * заработал, и то, что он не заходил в последнюю неделю, не повод отнимать.
 */
function closeSeason() {
  const p = state.pass;
  const { level, bonus } = passProgress(p.xp);
  const items = [];
  for (let l = 1; l <= level; l++) {
    if (!p.free.includes(l)) items.push(...passRewards('free', l));
    if (p.premium && !p.paid.includes(l)) items.push(...passRewards('paid', l));
  }
  for (let i = p.bonus; i < bonus; i++) items.push(bonusBox(p.premium));
  if (p.mega.ready) items.push(...megaReward(p.mega.index));
  grant(items);
}

/** Матч двинул задания. Возвращает те, что сдвинулись, с набранным опытом. */
function progressQuests(stats) {
  const p = state.pass;
  const moved = [];
  const step = (q) => {
    if (q.done) return;
    const delta = questDelta(q, stats);
    if (!delta) return;
    const before = q.progress;
    q.progress = Math.min(q.goal, q.progress + delta);
    let xp = 0;
    if (q.progress >= q.goal) {
      q.done = true;
      xp = gainXp(q.xp);
    }
    moved.push({ ...q, before, gained: xp });
  };
  for (const q of p.daily) if (!q.pass || p.premium) step(q);
  for (const q of p.quests) if (!q.pass || p.premium) step(q);
  const m = p.mega;
  const chosen = m.variants[m.choice];
  if (chosen && !m.ready && (m.index < MEGA_FREE || p.premium)) {
    step(chosen);
    if (chosen.done) m.ready = true;
  }
  return moved;
}

/**
 * Ежедневное за матч: опыт пасса (20 за победу, 10 за остальное, 200 в сутки)
 * и награда за очередную победу дня. Считается после заданий: удвоитель
 * сначала достаётся им — они заработаны трудом, а не просто боем.
 * Возвращает то, что показать на экране итога.
 */
function dailyAward(r) {
  const d = state.daily;
  const base = dailyXp(r.win, d.xp);
  d.xp += base;
  const xp = base ? gainXp(base) : 0;
  let slot = -1;
  let got = null;
  if (r.win && d.wins < WIN_REWARDS.length) {
    slot = d.wins;
    d.wins += 1;
    got = grant([WIN_REWARDS[slot]]);
  }
  return { xp, base, xpLeft: DAILY_XP_CAP - d.xp, wins: d.wins, slot, got };
}

/* Нормализованный профиль записываем сразу после загрузки. Главная причина —
   тег: выданный впервые, до первой покупки или матча он жил бы только
   в памяти, и каждое обновление страницы выдавало бы игроку новый номер.
   Заодно хранилище перестаёт расходиться с тем, что игра показывает. */
save();

export const Profile = {
  /* Закрытого бойца или режим выбрать нельзя: запись молча не проходит.
     Меню до этого не доводит, а проверка здесь закрывает все прочие пути. */
  get hero() { return state.hero; },
  set hero(id) { if (Object.hasOwn(HEROES, id) && this.unlocked(id)) { state.hero = id; save(); } },

  get mode() { return state.mode; },
  set mode(id) { if (this.modeOpen(id)) { state.mode = id; save(); } },

  get coins() { return state.coins; },
  /** Банк очков силы — общий, на любого бойца. */
  get power() { return state.power; },
  /** Очки силы, лежащие у самого бойца. */
  heroPower(heroId = state.hero) { return state.heroPower[heroId] || 0; },

  mapId(mode) { return state.maps[mode] || ''; },
  setMapId(mode, id) { state.maps[mode] = id || ''; save(); },

  /* ---- уровни силы ---- */

  level(heroId = state.hero) { return state.levels[heroId] || 1; },

  /** Цена следующего уровня, или null — если боец уже девятого. */
  nextCost(heroId = state.hero) { return costOf(this.level(heroId)); },

  /** Хватает ли на следующий уровень. Не хватило — кнопка гаснет, а не врёт.
   *  Закрытого бойца не качаем: монеты ушли бы на того, кем нельзя играть. */
  canUpgrade(heroId = state.hero) {
    const cost = this.nextCost(heroId);
    return !!cost && this.unlocked(heroId) && state.coins >= cost.coins
      && this.heroPower(heroId) + state.power >= cost.power;
  },

  /** Поднять уровень на один. Возвращает новый уровень или 0, если не вышло. */
  upgrade(heroId = state.hero) {
    if (!this.canUpgrade(heroId)) return 0;
    const cost = this.nextCost(heroId);
    state.coins -= cost.coins;
    const own = Math.min(this.heroPower(heroId), cost.power);
    state.heroPower[heroId] -= own;
    state.power -= cost.power - own;
    state.levels[heroId] = Math.min(MAX_LEVEL, this.level(heroId) + 1);
    save();
    return state.levels[heroId];
  },

  /* ---- звёздные силы ---- */

  /** Есть ли у бойца эта сила. */
  hasStar(heroId, id) { return !!state.stars[heroId]?.includes(id); },

  /** Выбранная сила бойца; пустая строка — сил у него нет. */
  starPick(heroId = state.hero) { return state.starPick[heroId] || ''; },

  /** С какой силой боец идёт в бой: выбранная, если уровень до неё дорос. */
  starPower(heroId = state.hero) {
    return this.level(heroId) >= STAR_LEVEL ? this.starPick(heroId) : '';
  },

  /** Можно ли купить: боец открыт и девятого уровня, силы нет, монет хватает. */
  canBuyStar(heroId, id) {
    return !!starPowerOf(HEROES[heroId], id) && this.unlocked(heroId) && this.level(heroId) >= STAR_LEVEL
      && !this.hasStar(heroId, id) && state.coins >= STAR_PRICE;
  },

  buyStar(heroId, id) {
    if (!this.canBuyStar(heroId, id)) return false;
    state.coins -= STAR_PRICE;
    addStar(heroId, id);
    save();
    return true;
  },

  /**
   * Для проверок руками: открыть всех бойцов, поднять до девятого уровня и
   * выдать все звёздные силы. Монеты не тратятся и не начисляются. Бойцы
   * с пути открываются забранным этапом, поэтому награда этого этапа уже
   * не выдастся — профиль после этого тестовый, а не игровой.
   * Вызывается только из отладки (`?unlockall` или `__unlockAll()`, см. main.js).
   */
  unlockAllHeroes() {
    for (const h of HERO_LIST) {
      const how = heroUnlock(h.id);
      if (how === 'road') {
        const at = unlockStep('hero', h.id).at;
        if (!state.claimed.includes(at)) state.claimed.push(at);
      } else if (how === 'box' && !state.boxHeroes.includes(h.id)) {
        state.boxHeroes.push(h.id);
      }
      state.levels[h.id] = MAX_LEVEL;
      for (const sp of starPowersOf(h)) addStar(h.id, sp.id);
    }
    save();
    return HERO_LIST.length;
  },

  /** Выбрать силу в бой. Только из имеющихся. */
  selectStar(heroId, id) {
    if (!this.hasStar(heroId, id)) return false;
    state.starPick[heroId] = id;
    save();
    return true;
  },

  trophies(heroId = state.hero) { return state.trophies[heroId] || 0; },
  /** Показанный ранг бойца: высший из достигнутых, а не из нынешних трофеев. */
  rank(heroId = state.hero) { return Math.max(state.rankBest[heroId] || 0, heroRank(state.trophies[heroId] || 0)); },
  streak(heroId = state.hero) { return state.streaks[heroId] || 0; },
  get totalTrophies() { return Object.values(state.trophies).reduce((sum, n) => sum + n, 0); },
  get trophyBest() { return state.trophyBest; },
  get streakBest() { return state.streakBest; },

  get seenTraining() { return state.seenTraining; },
  markTrainingSeen() { state.seenTraining = true; save(); },

  /* ---- карточка игрока ---- */

  get name() { return state.name; },
  /* Имя проверяется здесь, а не в поле ввода: иначе любой другой путь записи —
     тест, консоль, будущая боевая карточка — обходил бы правила. */
  set name(raw) { this.rename(raw); },
  /**
   * Сменить имя. Возвращает null или причину отказа — её показывает поле
   * ввода. Неподходящее имя не записывается: прежнее остаётся, а не
   * сбрасывается в «ИГРОК» из-за опечатки.
   */
  rename(raw) {
    const name = sanitizeName(raw);
    const problem = nameProblem(name);
    if (problem) return problem;
    state.name = name;
    save();
    return null;
  },

  get tag() { return state.tag; },

  /** Выбрано ли имя на экране первого запуска. */
  get named() { return state.named; },
  /** Имя с экрана первого запуска: как `rename`, и экран больше не покажется. */
  chooseName(raw) {
    const problem = this.rename(raw);
    if (problem) return problem;
    state.named = true;
    save();
    return null;
  },

  /* ---- скины ---- */

  /** Есть ли у игрока этот скин. */
  ownsSkin(id) { return state.skins.includes(id); },

  /** Скин, в котором боец идёт в бой; пустая строка — базовый облик. */
  skin(heroId = state.hero) { return state.skinPick[heroId] || ''; },

  /**
   * Надеть скин на бойца; пустая строка — вернуть базовый облик. Чужой
   * или не купленный скин не надевается: false, и ничего не записано.
   */
  selectSkin(heroId, id) {
    if (!Object.hasOwn(HEROES, heroId)) return false;
    if (id === '') delete state.skinPick[heroId];
    else if (skinOf(heroId, id) && this.ownsSkin(id)) state.skinPick[heroId] = id;
    else return false;
    save();
    return true;
  },

  /* ---- почта (ui/inbox.js, progression/mail.js) ---- */

  /** Письма в ящике, новые первыми. */
  get mail() { return state.mail.map((m) => ({ ...m })); },

  /** Сколько писем ждёт внимания: непрочитанные и с незабранной наградой. */
  get mailWaiting() {
    return state.mail.filter((m) => !m.read || (letterFor(m).reward && !m.claimed)).length;
  },

  /**
   * Положить письма в ящик. Письмо, которое уже приходило, не приходит
   * снова — даже забранное (см. progression/mail.js). Отвечает, сколько
   * пришло новых; ничего нового — ничего и не записано.
   */
  deliverMail(ids, now = Date.now()) {
    let n = 0;
    for (const id of ids) {
      if (!letterOf(id) || state.mail.some((m) => m.id === id)) continue;
      state.mail.unshift({ id, at: now, read: false, claimed: false });
      n++;
    }
    if (n) save();
    return n;
  },

  /**
   * Письмо от админа (правка `mail` из server/admin.js). Номер письма —
   * `mid` рассылки: правка, пришедшая дважды, второго письма не кладёт.
   * `at` — когда админ его отправил, а не когда игра его забрала.
   */
  receiveLetter(op, now = Date.now()) {
    const letter = cleanLetter(op);
    if (!letter?.mid) return false;
    const id = ADMIN_PREFIX + letter.mid;
    if (state.mail.some((m) => m.id === id)) return false;
    const at = Number.isSafeInteger(op.at) && op.at > 0 ? op.at : now;
    state.mail.unshift({ id, at, read: false, claimed: false, title: letter.title, text: letter.text, gifts: letter.gifts });
    state.mail.sort((a, b) => b.at - a.at);
    save();
    return true;
  },

  /** Ящик открыт — все письма прочитаны. Награды остаются незабранными. */
  readMail() {
    if (!state.mail.some((m) => !m.read)) return;
    for (const m of state.mail) m.read = true;
    save();
  },

  /**
   * Забрать награду письма. Начисляется сразу, до анимации, как ящики
   * с пути: закрытая посреди вкладка не должна отнять уже нажатое.
   * Отвечает `{ loot }` — содержимое экрана ящика, `{ got }` — начисленное,
   * как у пасса, или null, если забирать нечего.
   */
  claimMail(id) {
    const m = state.mail.find((x) => x.id === id);
    const reward = m && !m.claimed ? letterFor(m)?.reward : null;
    if (!reward) return null;
    m.claimed = true;
    m.read = true;
    /* Боец — своим ящиком-подарком (`loot`); подарки админа — тем же
       начислением, что награды пасса (`got`: валюты и разыгранные ящики). */
    const got = reward.kind === 'maxhero' ? { loot: maxHero(reward.hero) } : { got: grant(reward.list) };
    save();
    return got;
  },

  /* ---- аккаунт (net/account.js) ---- */

  /** Подписаться на каждое сохранение профиля. */
  watch(fn) { watchers.push(fn); },

  /** Весь профиль как есть — то, что уезжает на сервер. */
  dump() { return JSON.parse(JSON.stringify(state)); },

  /**
   * Открытая карточка: то, что видно на экране профиля — своём и чужом.
   * Уезжает на сервер рядом с профилем и оттуда попадает к друзьям:
   * бойцов на максимуме и коллекцию сервер иначе считал бы вторым кодом.
   */
  card() {
    return {
      name: state.name, tag: state.tag, title: state.title,
      avatar: state.avatar, cardIcons: [...state.cardIcons], pin: state.pin,
      favorite: this.favorite,
      // любимый стоит в профиле в своём скине — и у друзей тоже
      favoriteSkin: this.skin(this.favorite),
      totalTrophies: this.totalTrophies, trophyBest: state.trophyBest, streakBest: state.streakBest,
      matchesPlayed: this.matchesPlayed, maxedHeroes: this.maxedHeroes,
      teamWins: this.teamWins, soloWins: this.soloWins,
      collection: HERO_LIST.filter((h) => this.unlocked(h.id)).length,
      /* Трофеи по бойцам — для таблицы лидеров по бойцу; профиль друга
         их не показывает. */
      trophies: Object.fromEntries(HERO_LIST.map((h) => [h.id, this.trophies(h.id)])),
    };
  },

  /**
   * Заменить профиль целиком: вход в аккаунт с другого устройства или
   * более свежая копия с сервера. Запись проходит ту же починку, что и
   * загрузка из localStorage, — сервер хранит присланное клиентом, и
   * доверять ей больше, чем своему хранилищу, незачем. Объект остаётся тем
   * же: на него смотрят все замыкания этого модуля.
   */
  adopt(data) {
    const next = normalize(data);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, next, { named: true });
    save();
  },

  /** Тег, выданный сервером: он следит, чтобы тег был один на всех. */
  setTag(tag) {
    if (tag === state.tag || !isTag(tag)) return;
    state.tag = tag;
    save();
  },

  /** Любимый боец; пока не выбран — тот, кем играешь. */
  get favorite() { return state.favorite || state.hero; },
  /** Выбрать любимого. Незнакомый id отвергается: false, и ничего не записано. */
  setFavorite(heroId) {
    if (!Object.hasOwn(HEROES, heroId) || !this.unlocked(heroId)) return false;
    state.favorite = heroId;
    save();
    return true;
  },

  /* ---- украшения ---- */

  get avatar() { return state.avatar; },
  /** Иконка на аватарку. Пустой аватарки не бывает, поэтому пустой id — отказ. */
  setAvatar(id) {
    if (!isIcon(id) || !this.owns(id)) return false;
    state.avatar = id;
    save();
    return true;
  },

  /** Иконки боевой карточки по местам; пустая строка — пустой слот. */
  get cardIcons() { return [...state.cardIcons]; },
  /**
   * Поставить иконку в слот или убрать её пустой строкой. Одна иконка дважды
   * на карточке не встаёт: второй такой же значок ничего не сообщает, а место
   * на карточке одно из двух.
   */
  setCardIcon(slot, id) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= CARD_ICONS) return false;
    if (id !== '' && (!isIcon(id) || !this.owns(id) || state.cardIcons.some((other, i) => i !== slot && other === id))) return false;
    state.cardIcons[slot] = id;
    save();
    return true;
  },

  get pin() { return state.pin; },
  /** Пин на карточку; пустая строка — без пина. */
  setPin(id) {
    if (id !== '' && (!isPin(id) || !this.owns(id))) return false;
    state.pin = id;
    save();
    return true;
  },

  /** Три пина для меню в бою, по местам; набор один на всех бойцов. */
  get battlePins() {
    return [...state.battlePins];
  },
  /**
   * Поставить пин в слот. Если такой пин уже стоит в другом слоте,
   * они меняются местами: запретить выбор было бы обиднее, а два одинаковых
   * пина в меню из трёх — пустая трата места.
   */
  setBattlePin(slot, id) {
    const pins = state.battlePins;
    if (!Number.isInteger(slot) || slot < 0 || slot >= PIN_SLOTS || !isPin(id) || !this.owns(id)) return false;
    const other = pins.indexOf(id);
    if (other >= 0) pins[other] = pins[slot];
    pins[slot] = id;
    save();
    return true;
  },

  /* ---- счётчики ---- */

  matches(mode) { return state.matches[mode] || 0; },
  wins(mode) { return state.wins[mode] || 0; },
  get matchesPlayed() { return RANKED.reduce((sum, id) => sum + state.matches[id], 0); },
  /* Командный режим или одиночный, знает лицо режима в MODE_UI — там это уже
     сказано для меню, и второй такой список тут разошёлся бы с первым. */
  get teamWins() { return RANKED.reduce((sum, id) => sum + (MODE_UI[id]?.team ? state.wins[id] : 0), 0); },
  get soloWins() { return RANKED.reduce((sum, id) => sum + (MODE_UI[id]?.team ? 0 : state.wins[id]), 0); },
  get maxedHeroes() { return HERO_LIST.filter(h => state.levels[h.id] >= MAX_LEVEL).length; },

  /** Начисление за матч. Возвращает то, что дали, — результат это показывает.
   *  `now` — для заданий: какие сутки и какой сезон сейчас. */
  award(r, now = Date.now()) {
    /* Очки мастерства зависят от трофеев бойца до матча. В сетевом бою сервер
       их уже начислил, и тут стоят трофеи после — разница в десяток трофеев
       двигает цену победы на единицы, и ради неё не стоит тащить «до» через сеть. */
    const trophiesNow = state.trophies[r.heroId] || 0;
    /* `given` — сетевой бой: трофеи и серию уже начислил сервер (battle),
       здесь только счётчики и задания. */
    if (!r.given) {
      const got = addTrophies(r.heroId, r.trophies);
      if (got !== null) r.trophies = got;
      if (r.ranked) setStreak(r.heroId, r.streak);
    }
    if (Object.hasOwn(state.trophies, r.heroId)) { r.heroTrophies = state.trophies[r.heroId]; r.heroRank = Profile.rank(r.heroId); }
    /* Победа — это `finished.win`, одно определение на все режимы. В Столкновении
       он истинен только за первое место: вторые по счёту в одиночной
       свалке не побеждали, и ничья в командном режиме тоже не победа. */
    if (r.ranked && Object.hasOwn(state.played, r.heroId)) state.played[r.heroId] += 1;
    if (r.ranked && Object.hasOwn(state.matches, r.mode)) {
      state.matches[r.mode] += 1;
      if (r.win) state.wins[r.mode] += 1;
    }
    /* Мастерство растёт и в сетевом бою: его очки считает клиент, а сервер
       их не знает (он начисляет только трофеи), и копия профиля поедет к нему
       обычным сохранением. */
    if (r.ranked && Object.hasOwn(state.mastery, r.heroId)) {
      const before = state.mastery[r.heroId];
      const levelBefore = masteryLevel(before);
      const gain = masteryGain({ trophies: trophiesNow, outcome: r.outcome, star: r.star, active: r.active });
      const after = Math.min(MASTERY_CAP, before + gain);
      state.mastery[r.heroId] = after;
      r.mastery = { before, after, gain: after - before, levelBefore, levelAfter: masteryLevel(after), star: !!r.star, active: r.active !== false };
    }
    /* Задания двигаются уже начисленным: трофеи здесь — настоящее изменение
       после поправки на ноль, а не то, что обещал расчёт. */
    if (r.ranked) {
      this.passTick(now);
      r.quests = progressQuests(r);
      r.daily = dailyAward(r);
    }
    save();
    return r;
  },

  /**
   * Трофеи и серия за сетевой бой — их считает сервер по своему итогу
   * и присылает очередью правок (net/account.js, takeMail): она доходит
   * ровно раз, даже если человек закрыл вкладку посреди боя. Экран итога
   * забирает начисленное по зерну матча (`takeBattle`), чтобы показать
   * то же число, а не посчитать своё.
   */
  battle(op) {
    const rankBefore = Profile.rank(op.hero);
    const got = addTrophies(op.hero, op.trophies);
    if (got === null) return;
    setStreak(op.hero, op.streak);
    battles.set(op.seed, { rankBefore, trophies: got, streak: state.streaks[op.hero], streakBonus: op.streakBonus || 0, streakLost: op.streakLost || 0 });
    while (battles.size > BATTLES_KEPT) battles.delete(battles.keys().next().value);
    save();
  },

  /** Начисленное сервером за бой с зерном `seed`, один раз; нет — null. */
  takeBattle(seed) {
    const got = battles.get(seed) ?? null;
    battles.delete(seed);
    return got;
  },

  unlocked(heroId) {
    return heroOpen(state.claimed, state.boxHeroes, heroId);
  },

  /** Режим открыт. Полигона на пути нет, поэтому он открыт всегда. */
  modeOpen(modeId) {
    return isOpen(state.claimed, 'mode', modeId);
  },

  /* ---- мастерство (progression/mastery.js) ---- */

  /** Очки мастерства бойца. */
  mastery(heroId = state.hero) { return state.mastery[heroId] || 0; },
  /** Достигнутый уровень мастерства, 0..9. */
  masteryLevel(heroId = state.hero) { return masteryLevel(state.mastery[heroId] || 0); },

  /**
   * Состояние награды уровня: 'claimed' — забрана; 'ready' — достигнут и ждёт
   * кнопки; 'soon' — достигнут, но награда пока заглушка; 'locked' — впереди. Как у этапа пути: достигнутость — по очкам,
   * а нажатие «Забрать» помнится отдельно.
   */
  masteryStatus(heroId, level) {
    if (!Object.hasOwn(state.mastery, heroId) || !Number.isInteger(level) || level < 1 || level > MASTERY_MAX) return 'locked';
    if (rewardIsSoon(level, heroId)) return level <= masteryLevel(state.mastery[heroId]) ? 'soon' : 'locked';
    /* Уровень со скином забран, только пока скин у игрока: в сохранении, где Золото I
       отмечено при заглушке или скин убран, награда выдастся заново, а не потеряется. */
    const skin = rewardOf(level, heroId).find((it) => it.kind === 'skin');
    if (state.masteryClaimed[heroId].includes(level) && (!skin || state.skins.includes(skin.id))) return 'claimed';
    return level <= masteryLevel(state.mastery[heroId]) ? 'ready' : 'locked';
  },

  /** Сколько наград мастерства ждёт кнопки: у бойца или у всех открытых. */
  masteryReady(heroId = null) {
    const heroes = heroId ? [heroId] : HERO_LIST.filter((h) => this.unlocked(h.id)).map((h) => h.id);
    let n = 0;
    for (const id of heroes) {
      for (let level = 1; level <= MASTERY_MAX; level++) if (this.masteryStatus(id, level) === 'ready') n++;
    }
    return n;
  },

  /**
   * Забрать награду уровня. Возвращает список выданного (`rewardOf`) или null,
   * если забирать нечего. Монеты и очки силы идут в кошелёк и в очки самого
   * бойца; иконку и титул открывает уже запись о забранном уровне. Первый
   * полученный титул сразу надевается: пустое место рядом с именем игрок
   * иначе не заметил бы, а лишнее нажатие ради единственного титула ни к чему.
   */
  claimMastery(heroId, level) {
    if (this.masteryStatus(heroId, level) !== 'ready') return null;
    const list = rewardOf(level, heroId);
    for (const item of list) {
      if (item.kind === 'coins') state.coins += item.amount;
      if (item.kind === 'gems') state.gems += item.amount;
      if (item.kind === 'power') state.heroPower[heroId] = (state.heroPower[heroId] || 0) + item.amount;
      // скин, который уже куплен, лишь отмечает уровень забранным: выбор игрока не трогаем
      if (item.kind === 'skin') addSkin(item.id);
    }
    if (!state.masteryClaimed[heroId].includes(level)) state.masteryClaimed[heroId].push(level);
    state.masteryClaimed[heroId].sort((a, b) => a - b);
    if (list.some((it) => it.kind === 'title') && !state.title && masteryTitleHero(masteryTitleId(heroId))) {
      state.title = masteryTitleId(heroId);
    }
    save();
    return list;
  },

  /** Титул рядом с именем; пустая строка — без титула. */
  get title() { return state.title; },
  /** Титулы, которые игрок уже заработал, в порядке бойцов. */
  get ownedTitles() {
    return HERO_LIST.map((h) => masteryTitleId(h.id)).filter((id) => masteryTitleHero(id) && decorOwned(id, state.masteryClaimed));
  },
  /** Надеть титул или снять его пустой строкой. Чужой — отказ, ничего не записано. */
  setTitle(id) {
    if (id !== '' && !(masteryTitleHero(id) && decorOwned(id, state.masteryClaimed))) return false;
    state.title = id;
    save();
    return true;
  },
  /* ---- Trophy Road ---- */

  /**
   * Состояние этапа: 'claimed' — забран; 'ready' — достигнут и ждёт кнопки;
   * 'soon' — достигнут, но награды ещё нет в игре (ящики); 'locked' — впереди.
   * Достигнутость считается по рекорду, а не по текущему счёту: поражение
   * не должно закрывать пройденный этап.
   */
  roadStatus(at) {
    const step = stepAt(at);
    if (!step) return 'locked';
    if (state.claimed.includes(at)) return 'claimed';
    if (at > state.trophyBest) return 'locked';
    return claimable(step) ? 'ready' : 'soon';
  },

  /** Сколько наград ждёт кнопки — число на значке «Пути к славе». */
  get roadReady() {
    return ROAD_STEPS.filter((s) => this.roadStatus(s.at) === 'ready').length;
  },

  /**
   * Забрать награду этапа. Возвращает этап или null, если забирать нечего.
   * У ящика в ответе ещё `loot` — уже начисленное содержимое для экрана
   * открытия. Разыгрывается и записывается оно здесь, до анимации: закрытая
   * посреди открытия вкладка не должна ни потерять ящик, ни выдать его дважды.
   */
  claimRoad(at) {
    if (this.roadStatus(at) !== 'ready') return null;
    const step = stepAt(at);
    let loot = null;
    if (step.kind === 'coins') state.coins += step.amount;
    if (step.kind === 'power') state.power += step.amount;
    if (step.kind === 'gems') state.gems += step.amount;
    if (step.kind === 'box') loot = this.applyLoot(this.rollBox(step.size));
    /* Бойцу и режиму начислять нечего: открытость и есть запись в `claimed`. */
    state.claimed.push(at);
    save();
    return loot ? { ...step, loot } : step;
  },

  /* ---- гемы, украшения ---- */

  get gems() { return state.gems; },
  /** Сколько опыта с заданий ещё удвоится. */
  get doubler() { return state.doubler; },
  /** Есть ли у игрока украшение. Базовые есть у всех, сезонные — только полученные. */
  owns(id) {
    return (!isSeasonCosmetic(id) || state.owned.includes(id))
      && (!isMasteryCosmetic(id) || decorOwned(id, state.masteryClaimed));
  },

  /* ---- Azure Pass ---- */

  /**
   * Свести пасс с календарём: сменился сезон — закрыть старый и начать новый,
   * сменились сутки — новые ежедневные задания, прошла очередная неделя —
   * новая пачка сезонных. Зовут его экраны перед показом и матч перед заданиями:
   * часов внутри профиля нет, и «сейчас» приходит снаружи.
   */
  passTick(now = Date.now()) {
    const p = state.pass;
    const season = seasonAt(now);
    let changed = false;
    /* Первый сезон стал бета-тестом, сезоном 00. Сохранение, где он записан
       первым и последний раз сводилось с календарём ещё до конца беты, —
       тот же самый сезон: переименовываем, а не закрываем, иначе смена
       номера выдала бы награды досрочно и обнулила бы пасс. */
    if (p.season === 1 && p.day < BETA_END_DAY) { p.season = 0; changed = true; }
    if (p.season !== season.number) {
      if (p.season >= 0) closeSeason();
      state.pass = passState({ uid: p.uid, season: season.number });
      changed = true;
    }
    const q = state.pass;
    const day = dayNumber(now);
    if (q.day !== day) {
      q.day = day;
      q.daily = [];
      for (let i = 0; i < DAILY_SLOTS; i++) {
        const quest = newQuest('daily', q.daily, { pass: i === DAILY_SLOTS - 1 });
        if (quest) q.daily.push(quest);
      }
      changed = true;
    }
    /* Лимит опыта и победы дня сгорают в ту же полночь, что и ежедневные
       задания, но живут отдельно от пасса: новый сезон их не сбрасывает. */
    if (state.daily.day !== day) {
      state.daily = freshDaily(day);
      changed = true;
    }
    const batch = Math.floor(season.day / SEASON_EVERY);
    if (q.batch < batch) {
      /* Выполненные сезонные убираются из записи с приходом новой пачки;
         экран их не показывает и раньше. */
      q.quests = q.quests.filter((quest) => !quest.done);
      /* Догоняем не больше двух пачек: бета длится годы, и новичок или
         вернувшийся через полгода получил бы сотни заданий разом. Новичку —
         только текущая. */
      q.batch = q.batch < 0 ? batch - 1 : Math.max(q.batch, batch - 2);
      while (q.batch < batch) {
        q.batch += 1;
        const fresh = [];
        for (let i = 0; i <= SEASON_BATCH; i++) {
          /* Шаблонов одиннадцать, а невыполненные копятся: когда повторить
             нечего, новое не повторяет хотя бы свою пачку. */
          const opts = { pass: i === SEASON_BATCH };
          const quest = newQuest('season', [...q.quests, ...fresh], opts) || newQuest('season', fresh, opts);
          if (quest) fresh.push(quest);
        }
        q.quests.push(...fresh);
      }
      changed = true;
    }
    if (q.mega.index < MEGA_COUNT && !q.mega.variants.length) {
      rollMega();
      changed = true;
    }
    if (changed) save();
  },

  /**
   * Награды за бои сегодня: сколько побед засчитано (из шести), сколько
   * базового опыта выдано из лимита и сколько осталось. Сводит сутки с
   * календарём так же, как экраны сводят пасс.
   */
  daily(now = Date.now()) {
    this.passTick(now);
    const d = state.daily;
    return { wins: d.wins, xp: d.xp, xpLeft: DAILY_XP_CAP - d.xp, cap: DAILY_XP_CAP };
  },

  /** Где игрок в пассе: сезон, опыт, уровень, прогресс к следующему, куплен ли. */
  get pass() {
    const p = state.pass;
    return { season: p.season, xp: p.xp, premium: p.premium, bonusClaimed: p.bonus, ...passProgress(p.xp) };
  },

  /**
   * Уровень ветки: 'claimed' — забран; 'ready' — можно забрать; 'locked' —
   * не пройден; 'premium' — пройден, но ветка пасса не куплена.
   */
  passStatus(track, level) {
    const p = state.pass;
    if ((track === 'paid' ? p.paid : p.free).includes(level)) return 'claimed';
    if (passProgress(p.xp).level < level) return 'locked';
    if (track === 'paid' && !p.premium) return 'premium';
    return 'ready';
  },

  /** Сколько бонусных ящиков после 50-го уровня ждёт кнопки. */
  get bonusReady() {
    return Math.max(0, passProgress(state.pass.xp).bonus - state.pass.bonus);
  },

  /** Сколько всего наград пасса можно забрать — число на значке главного экрана. */
  get passReady() {
    let n = this.bonusReady;
    for (let l = 1; l <= PASS_MAX; l++) {
      if (this.passStatus('free', l) === 'ready') n++;
      if (this.passStatus('paid', l) === 'ready') n++;
    }
    return n;
  },

  /** Забрать уровень ветки. Возвращает начисленное (см. `grant`) или null. */
  claimPass(track, level) {
    if (this.passStatus(track, level) !== 'ready') return null;
    (track === 'paid' ? state.pass.paid : state.pass.free).push(level);
    const got = grant(passRewards(track, level));
    save();
    return got;
  },

  claimBonus() {
    if (!this.bonusReady) return null;
    state.pass.bonus += 1;
    const got = grant([bonusBox(state.pass.premium)]);
    save();
    return got;
  },

  /** Забрать всё, что готово, одним начислением. null — забирать нечего. */
  claimAllPass() {
    const p = state.pass;
    const items = [];
    for (let l = 1; l <= PASS_MAX; l++) {
      for (const track of ['free', 'paid']) {
        if (this.passStatus(track, l) !== 'ready') continue;
        (track === 'paid' ? p.paid : p.free).push(l);
        items.push(...passRewards(track, l));
      }
    }
    for (let n = this.bonusReady; n > 0; n--) {
      p.bonus += 1;
      items.push(bonusBox(p.premium));
    }
    if (!items.length) return null;
    const got = grant(items);
    save();
    return got;
  },

  /** Купить пасс за гемы. Уже купленный второй раз не покупается. */
  buyPass() {
    if (state.pass.premium || state.gems < PASS_PRICE) return false;
    state.gems -= PASS_PRICE;
    state.pass.premium = true;
    save();
    return true;
  },

  /* ---- задания ---- */

  /** Ежедневные; `locked` — задание пасса, а пасса нет. */
  get dailyQuests() {
    return state.pass.daily.map((q) => ({ ...q, locked: !!q.pass && !state.pass.premium }));
  },

  /** Сезонные; `locked` — четвёртое задание пачки, а пасса нет. */
  get seasonQuests() {
    return state.pass.quests.map((q) => ({ ...q, locked: !!q.pass && !state.pass.premium }));
  },

  /** Текущее мега-задание: номер, варианты, выбранный, готово ли к награде. */
  get megaQuest() {
    const m = state.pass.mega;
    return {
      index: m.index, choice: m.choice, ready: m.ready,
      variants: m.variants.map((q) => ({ ...q })),
      finished: m.index >= MEGA_COUNT,
      locked: m.index >= MEGA_FREE && !state.pass.premium,
      reward: m.index < MEGA_COUNT ? megaReward(m.index) : [],
    };
  },

  /** Одна замена задания в сутки — на ежедневное или сезонное, на выбор. */
  get canReroll() { return state.pass.rerollDay !== state.pass.day; },

  rerollQuest(uid) {
    if (!this.canReroll) return false;
    const p = state.pass;
    for (const list of [p.daily, p.quests]) {
      const i = list.findIndex((q) => q.uid === uid);
      if (i < 0) continue;
      const old = list[i];
      if (old.done) return false;
      // новое не повторяет ни соседей, ни заменяемое — иначе замена была бы пустой
      const q = newQuest(old.tier, list, { pass: !!old.pass });
      if (!q) return false;
      list[i] = q;
      p.rerollDay = p.day;
      save();
      return true;
    }
    return false;
  },

  /** Выбрать вариант мега-задания. Прогресс у каждого варианта свой и не сгорает. */
  chooseMega(i) {
    const m = state.pass.mega;
    if (m.ready || !Number.isInteger(i) || i < 0 || i >= m.variants.length) return false;
    m.choice = i;
    save();
    return true;
  },

  /** Забрать награду выполненного мега-задания; опыт за него уже начислен. */
  claimMega() {
    const m = state.pass.mega;
    if (!m.ready) return null;
    const got = grant(megaReward(m.index));
    m.index += 1;
    m.variants = [];
    m.ready = false;
    if (m.index < MEGA_COUNT) rollMega();
    save();
    return got;
  },

  /* ---- магазин ---- */

  /**
   * Боец, которым играют больше всех, — ему бесплатные очки силы и звёздная
   * сила на витрине. Матчи в зачёт считаются с тех пор, как появился
   * магазин; при равенстве (и в старом сохранении, где счётчика нет) решают
   * трофеи, а без трофеев — тот, кто выбран сейчас.
   */
  get mostPlayed() {
    let best = state.hero;
    let key = [0, 0];
    for (const h of HERO_LIST) {
      if (!this.unlocked(h.id)) continue;
      const k = [state.played[h.id] || 0, state.trophies[h.id] || 0];
      if (k[0] > key[0] || (k[0] === key[0] && k[1] > key[1])) { best = h.id; key = k; }
    }
    return best;
  },

  /**
   * Свести витрину с календарём, как `passTick` — задания: новые сутки —
   * новые ежедневные предложения, новые три дня — новые наборы. `random`
   * подставляют проверки.
   */
  shopTick(now = Date.now(), random = Math.random) {
    const shop = state.shop;
    const day = dayNumber(now);
    const period = Math.floor(day / OFFER_DAYS);
    let changed = false;
    if (shop.day !== day) {
      shop.day = day;
      const deals = makeDeals({ main: this.mostPlayed, pool: this.boxPool, stars: this.boxStars }, random);
      shop.deals = deals.map((d, i) => ({ ...d, id: `d${day}-${i}`, bought: false }));
      changed = true;
    }
    if (shop.period !== period) {
      shop.period = period;
      shop.offers = makeOffers(random).map((o, i) => ({ ...o, id: `o${period}-${i}`, bought: false }));
      changed = true;
    }
    /* Скины — своим днём, а не днём ежедневных: сохранение, собранное до
       ротации, иначе ждало бы скинов до завтра. И разыгрываются последними,
       чтобы не сдвигать броски витрины и наборов. */
    if (shop.skinDay !== day) {
      shop.skinDay = day;
      shop.skins = makeSkins({ owned: state.skins, open: HERO_LIST.filter((h) => this.unlocked(h.id)).map((h) => h.id) }, random)
        .map((o) => ({ ...o, bought: false }));
      changed = true;
    }
    if (changed) save();
  },

  /** Витрина: наборы, ежедневные, скины дня и ресурсы. Копии — снаружи не правятся. */
  get shop() {
    return {
      offers: state.shop.offers.map((o) => ({ ...o })),
      deals: state.shop.deals.map((o) => ({ ...o })),
      skins: state.shop.skins.map((o) => ({ ...o })),
      resources: catalog(),
    };
  },

  /** Бесплатное на витрине ещё не забрано — значок на кнопке магазина. */
  get shopFree() {
    return state.shop.deals.some((d) => d.price.free && !d.bought);
  },

  /** Товар скина, если скин сегодня в ротации, иначе null: вне витрины скин не продаётся нигде. */
  skinOnSale(id) {
    const o = state.shop.skins.find((c) => c.skin === id);
    return o ? { ...o } : null;
  },

  /**
   * Можно ли купить товар: 'ready' — да; 'bought' — лимит исчерпан; 'owned' —
   * это уже есть (боец открыт, сила или скин получены); 'locked' — сила
   * бойцу ещё не по уровню или боец закрыт; 'short' — не хватает денег.
   * Скин закрытому бойцу не продаётся: носить его некому, а гемы редки.
   */
  shopStatus(o) {
    if (o.bought) return 'bought';
    if (o.kind === 'hero' && this.unlocked(o.hero)) return 'owned';
    if (o.kind === 'skin') {
      if (this.ownsSkin(o.skin)) return 'owned';
      if (!this.unlocked(o.hero)) return 'locked';
    }
    if (o.kind === 'star') {
      if (this.hasStar(o.hero, o.star)) return 'owned';
      if (!this.unlocked(o.hero) || this.level(o.hero) < STAR_LEVEL) return 'locked';
    }
    if (o.kind === 'power' && o.hero && !this.unlocked(o.hero)) return 'locked';
    const kind = priceKind(o.price);
    if (kind === 'coins' && state.coins < priceAmount(o.price)) return 'short';
    if (kind === 'gems' && state.gems < priceAmount(o.price)) return 'short';
    return 'ready';
  },

  /**
   * Купить товар по id. Возвращает начисленное (см. `grant`) или null. Товар
   * ищется в сохранённой витрине и постоянных разделах, а не принимается
   * снаружи: цену назначает магазин, а не тот, кто зовёт покупку. Бойцы —
   * постоянный раздел без витрины: их продаёт экран бойца.
   */
  buy(id) {
    const kept = [...state.shop.deals, ...state.shop.offers, ...state.shop.skins].find((o) => o.id === id);
    const o = kept || catalog().find((c) => c.id === id)
      || (id.startsWith('hero-') ? heroOffer(id.slice(5)) : null);
    if (!o || this.shopStatus(o) !== 'ready') return null;
    const kind = priceKind(o.price);
    if (kind === 'coins') state.coins -= priceAmount(o.price);
    if (kind === 'gems') state.gems -= priceAmount(o.price);
    if (kept) kept.bought = true;
    const got = grant(rewardsOf(o));
    save();
    return got;
  },

  /* ---- видео за награду (progression/adrewards.js) ---- */

  /** Сколько раз сегодня ещё можно получить награду `id` за видео. */
  adLeft(id, now = Date.now()) {
    const o = adDealOf(id);
    return o ? Math.max(0, o.limit - (adLedger(now).used[id] || 0)) : 0;
  },

  /**
   * Выдать награду за досмотренное видео. Звать только после того, как
   * площадка подтвердила награду. Отвечает начисленное (как `buy`) или null,
   * если лимит на сегодня выбран.
   */
  claimAd(id, now = Date.now()) {
    const o = adDealOf(id);
    if (!o || !this.adLeft(id, now)) return null;
    const l = adLedger(now);
    l.used[id] = (l.used[id] || 0) + 1;
    try { storage.setItem(AD_KEY, JSON.stringify(l)); } catch { /* не записалось — лимит не сработает, не беда */ }
    const got = grant(adGifts(o));
    save();
    return got;
  },

  /** Монеты за видео после матча — одним начислением, как подарок. */
  grantCoins(amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) return null;
    const got = grant([{ kind: 'coins', amount }]);
    save();
    return got;
  },

  /**
   * Вернуть серию побед, прерванную поражением (видео за награду на экране
   * итога). Трофеи, потерянные в матче, не возвращаются — спасается только
   * серия, и ни выше прежней, ни у другого бойца она не встанет.
   */
  restoreStreak(heroId, n) {
    if (Profile.streak(heroId) !== 0 || !Number.isSafeInteger(n) || n < 2) return false;
    setStreak(heroId, n);
    save();
    return true;
  },

  /* ---- ящики ---- */

  /** Кому ящик может дать очки силы: открытым и не на последнем уровне. */
  get boxPool() {
    return HERO_LIST.filter((h) => this.unlocked(h.id) && this.level(h.id) < MAX_LEVEL).map((h) => h.id);
  },

  /** Кто ещё может выпасть из ящика: закрытые бойцы, которых больше нигде не открыть. */
  get boxLocked() {
    return HERO_LIST.filter((h) => heroUnlock(h.id) === 'box' && !this.unlocked(h.id))
      .map((h) => ({ id: h.id, rarity: rarityOf(h).id }));
  },

  /** Сколько ящиков подряд открыто без бойца. */
  get boxLuck() { return state.boxLuck; },

  /** Сколько ящиков подряд звёздная сила могла выпасть и не выпала. */
  get starLuck() { return state.starLuck; },

  /** Какие звёздные силы может дать ящик: ещё не полученные у открытых бойцов девятого уровня. */
  get boxStars() {
    return HERO_LIST.filter((h) => this.unlocked(h.id) && this.level(h.id) >= STAR_LEVEL)
      .flatMap((h) => starPowersOf(h).filter((sp) => !this.hasStar(h.id, sp.id)).map((sp) => ({ hero: h.id, id: sp.id })));
  },

  /**
   * Разыграть содержимое, ничего не начисляя, — так работает и пробное открытие.
   * `force` — боец наверняка, только для пробного: если все бойцы из ящиков
   * уже открыты, выпадает любой из них — посмотреть анимацию всё равно хочется.
   * `forceStar` — так же звёздная сила: если выпадать нечему, любая из всех.
   */
  rollBox(kind, random = Math.random, { force = false, forceStar = false } = {}) {
    let locked = this.boxLocked;
    if (force && !locked.length) {
      locked = HERO_LIST.filter((h) => heroUnlock(h.id) === 'box').map((h) => ({ id: h.id, rarity: rarityOf(h).id }));
    }
    // сила наверняка — без бойца: маленький ящик с бойцом силу не даёт
    if (forceStar) locked = [];
    let stars = this.boxStars;
    if (forceStar && !stars.length) {
      stars = HERO_LIST.flatMap((h) => starPowersOf(h).map((sp) => ({ hero: h.id, id: sp.id })));
    }
    return rollBox(kind, this.boxPool, random, { locked, luck: state.boxLuck, force, stars, starLuck: state.starLuck, forceStar });
  },

  /** Начислить разыгранное содержимое. Возвращает его же. */
  applyLoot(loot) {
    applyItems(loot);
    save();
    return loot;
  },
};

/**
 * Ручки админ-панели (ui/admin.js): выдать что угодно, чтобы проверить
 * игру, не наигрывая это часами. Всё пишется в тот же профиль, что и
 * игра, — после админки он тестовый, а не заработанный. Правки админа
 * с сервера (server/admin.js) приходят сюда же, через `apply`.
 */
export const Admin = {
  /** Валюта или опыт пасса: 'coins' | 'gems' | 'power' | 'doubler' | 'xp'. */
  give(kind, amount) {
    if (kind === 'xp') state.pass.xp = Math.max(0, state.pass.xp + amount);
    else if (Object.hasOwn(state, kind) && typeof state[kind] === 'number') state[kind] = Math.max(0, state[kind] + amount);
    else return false;
    save();
    return true;
  },

  get premium() { return !!state.pass.premium; },
  setPremium(on) { state.pass.premium = !!on; save(); },

  /**
   * Открыть бойца тем же путём, каким его открывает игра: с пути трофеев —
   * забранным этапом, из ящика — в коллекцию. Отдельного флага «открыт»
   * в профиле нет, и заводить его ради админки незачем.
   */
  openHero(heroId) {
    if (!Object.hasOwn(HEROES, heroId) || Profile.unlocked(heroId)) return false;
    if (heroUnlock(heroId) === 'road') {
      const at = unlockStep('hero', heroId).at;
      if (!state.claimed.includes(at)) state.claimed.push(at);
    } else {
      openHero(heroId);
    }
    save();
    return true;
  },

  setLevel(heroId, level) {
    if (!Object.hasOwn(HEROES, heroId)) return;
    state.levels[heroId] = Math.max(1, Math.min(MAX_LEVEL, Math.round(level)));
    save();
  },

  /** Все звёздные силы бойца — даже если уровень ещё не девятый. */
  giveStars(heroId) {
    if (!Object.hasOwn(HEROES, heroId)) return 0;
    let n = 0;
    for (const sp of starPowersOf(HEROES[heroId])) if (addStar(heroId, sp.id)) n++;
    save();
    return n;
  },

  /** Трофеи бойца. Рекорд тянется следом — от него зависят этапы пути. */
  setTrophies(heroId, n) {
    if (!Object.hasOwn(state.trophies, heroId)) return;
    state.trophies[heroId] = Math.max(0, Math.round(n));
    state.trophyBest = Math.max(state.trophyBest, Profile.totalTrophies);
    noteRank(heroId);
    save();
  },

  /** Настоящий ящик: разыгрывается и начисляется, как с пути или из магазина. */
  box(kind) {
    return Profile.applyLoot(Profile.rollBox(kind));
  },

  /** Стереть профиль: страница перезагрузится с новым игроком. */
  reset() {
    try { storage.removeItem(KEY); } catch { /* не судьба */ }
  },

  /**
   * Правка из админ-панели сервера — тем же путём, что и кнопки «себе».
   * Незнакомую правку или бойца пропускает молча: сервер бойцов не знает,
   * а правка из новой версии панели не должна ронять старую игру.
   */
  apply(op) {
    switch (op?.kind) {
      case 'give': this.give(op.what, op.n); break;
      case 'trophies': this.setTrophies(op.hero, op.n); break;
      case 'level': this.setLevel(op.hero, op.n); break;
      case 'unlock': this.openHero(op.hero); break;
      case 'stars': this.giveStars(op.hero); break;
      case 'premium': this.setPremium(op.on); break;
      case 'all': Profile.unlockAllHeroes(); break;
      case 'name': Profile.rename(op.name); break;
      case 'profile': if (op.profile && typeof op.profile === 'object') Profile.adopt(op.profile); break;
      /* Не правка админа, а награда за сетевой бой: она едет той же
         очередью, потому что та доходит ровно раз (server/accounts.js). */
      case 'battle': Profile.battle(op); break;
      case 'mail': Profile.receiveLetter(op); break;
      default: break;
    }
  },
};

/**
 * Что даёт матч: трофеи (с серией), счётчики, задания и строку журнала.
 * Монет и очков силы за бой нет — это старая механика; монеты и очки
 * приходят с пути трофеев, из ящиков и магазина, а другие награды за бои
 * придут позже своим способом.
 */
export function matchReward(game) {
  const p = game.player;
  const win = !!(game.finished && game.finished.win);
  const kills = p ? p.kills : 0;
  const heroId = p?.hero.id;
  const mode = game.mode?.id;
  const ranked = !!game.finished && RANKED.includes(mode);
  /* Серия считается здесь, а не в award: прибавка входит в трофеи за матч,
     и экран результата должен показать её тем же числом, что начислено.
     Сетевой бой не считает ничего: трофеи и серию за него начислил сервер
     по своему итогу (server/accounts.js, battle), и они уже в профиле. */
  const before = Profile.streak(heroId);
  const given = !!game.net;
  const kept = { trophies: 0, streak: before, streakBonus: 0, streakLost: 0, rankBefore: Profile.rank(heroId) };
  /* Мастерство ждёт от матча то же, что серия побед: исход и, сверх него,
     вклад игрока — «Лучший игрок» и порог активности. */
  const mastery = ranked ? { outcome: masteryOutcome(mode, game.finished), ...masteryContribution(game) } : {};
  const t = given ? Profile.takeBattle(game.seed) ?? kept
    : ranked ? matchTrophies(mode, game.finished, Profile.trophies(heroId), before) : kept;
  return {
    win, kills, heroId, ranked, mode, given,
    // для заданий: то, что после матча больше нигде не узнать
    hero: heroId, team: !!MODE_UI[mode]?.team,
    damage: p?.dealt || 0, heal: p?.healed || 0, safe: p?.safeDmg || 0, cubes: p?.cubes || 0,
    trophies: t.trophies, streak: t.streak, streakBonus: t.streakBonus, streakLost: t.streakLost,
    ...mastery,
    rankBefore: t.rankBefore ?? Profile.rank(heroId),
  };
}
