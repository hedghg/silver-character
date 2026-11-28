import { HERO_LIST, HEROES } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { heroUnlock } from '@as/progression/road.js';
import { STAR_PRICE } from '@as/progression/starpowers.js';
import { DOUBLER_XP } from '@as/progression/pass.js';
import { SKINS, skinById, skinPrice } from '@as/heroes/skins.js';

/**
 * Магазин: что продаётся, почём и что лежит на витрине сегодня. Здесь только
 * числа и сборка витрины — ни профиля, ни экрана. Витрину собирает профиль
 * (`Profile.shopTick`) и хранит у себя: предложение дня, которое пересобиралось
 * бы из текущего состояния на каждый заход, менялось бы после каждой покупки
 * уровня, а обещанное утром должно дожить до полуночи.
 *
 * Разделы:
 *
 * * **Предложения** — два набора со скидкой на три дня. Живут дольше дня,
 *   чтобы на гемы, которых мало, успели накопить.
 * * **Ежедневные** — шесть ячеек до полуночи, первая всегда бесплатная.
 *   Бесплатная ячейка и есть причина заходить в магазин каждый день, поэтому
 *   в ней всегда прогресс (очки силы, ящик, монеты), а не украшение.
 * * **Скины** — облики бойцов за гемы (heroes/skins.js), пять в ротации до
 *   полуночи. Не весь каталог сразу: скин, который можно купить в любой
 *   день, не торопит, а сегодняшняя пятёрка — повод заглянуть и завтра.
 * * **Ресурсы** — ящики, монеты и удвоители за гемы, без ограничений.
 *
 * Товар везде один и тот же объект: `{ id, kind, …, price, was?, limit? }`.
 * `kind` — что получишь (`power`, `coins`, `box`, `star`, `hero`, `doubler`,
 * `skin`; у силы её id лежит в поле `star`, у скина — в `skin`, потому что
 * `id` — это id самого товара),
 * `price` — `{ coins }`, `{ gems }` или `{ free: true }`, `was` — цена до
 * скидки, её зачёркивают. Одно описание на все разделы, чтобы покупку делала
 * одна функция и экран рисовал карточку одним кодом.
 *
 * Гемы за деньги описаны (`GEM_PACKS`), но не продаются: покупка за деньги на
 * площадке идёт только через её SDK, а слоя площадки (`src/platform/`) ещё нет.
 */

/* ---- постоянная витрина ---- */

/* Бойцы за гемы по редкости. На витрине их нет — место раздела отдано
   скинам, — а покупают бойца на его экране, рядом с ним самим (heroOffer).
   Мифический стоит примерно три сезона гемов без доплаты: так его можно
   купить, ничего не заплатив, но ящик остаётся главной дорогой к нему,
   а покупка — страховкой от невезения. */
export const HERO_PRICE = { rare: 49, superrare: 99, epic: 199, mythic: 349, legendary: 699 };

/* Ящики за гемы. Мегаящик внутри стоит примерно десяти маленьких, большой —
   трёх (boxes.js), а по гемам мега дешевле трёх больших: крупная покупка
   выгоднее, иначе её никто не выбрал бы. */
export const BOX_PRICE = { big: 30, mega: 80 };

/* Монеты за гемы: чем крупнее пачка, тем больше монет на гем. Прибавку
   к курсу мелкой пачки карточка пишет сама («+25%»), а не хранит.
   Мерка — мегаящик: в нём за 80 гемов около 400 монет и ещё столько же
   очков силы (очко на витрине стоит две монеты). Монет на гем пачка даёт
   в два с половиной раза больше мегаящика, но меньше, чем монеты и очки из него вместе:
   не грабёж, но и не замена ящику. */
export const COIN_PACKS = [
  { amount: 250, gems: 20 },
  { amount: 650, gems: 50 },
  { amount: 1500, gems: 110 },
  { amount: 3200, gems: 220 },
];

/* Удвоитель — те же 500 XP, что дают пасс и мега-задания, и в ресурсах он
   один. Крупный удвоитель — только набором (2000 XP со скидкой, см.
   OFFER_TEMPLATES): постоянная пачка покрупнее отнимала бы у набора его
   выгоду. Цена одного — мерка «цены до скидки» в наборах. */
export const DOUBLER_PRICE = 19;
export const DOUBLER_PACKS = [
  { amount: DOUBLER_XP, gems: DOUBLER_PRICE },
];

/* Гемы за деньги: под покупку через SDK площадки. Цены — в рублях, как их
   показала бы площадка; на самом деле цену назначит её каталог, а здесь —
   только сколько гемов за какой товар площадки. Витрина их не показывает,
   пока покупка за деньги не подключена. */
export const GEM_PACKS = [
  { id: 'gems30', amount: 30 },
  { id: 'gems80', amount: 80 },
  { id: 'gems170', amount: 170 },
  { id: 'gems360', amount: 360 },
  { id: 'gems950', amount: 950 },
  { id: 'gems2000', amount: 2000 },
];

/* Кого можно будет купить: те же, кого может дать ящик. Бойцов с пути
   не продаём по той же причине, по которой их не даёт ящик: этап,
   к которому игрок шёл, не должен оказаться пустым. */
export const shopHeroes = () => HERO_LIST.filter((h) => heroUnlock(h.id) === 'box' && HERO_PRICE[rarityOf(h).id]);

/** Боец как товар — для кнопки на экране бойца; null, если его не продают.
 *  id — от бойца, как у скина: где бы ни нажали «купить», товар один. */
export function heroOffer(id) {
  const h = shopHeroes().find((x) => x.id === id);
  return h ? { id: 'hero-' + h.id, kind: 'hero', hero: h.id, price: { gems: HERO_PRICE[rarityOf(h).id] } } : null;
}

/**
 * Ресурсы: цены не меняются, лимитов нет. Порядок — порядок витрины: ящики,
 * пачки монет по возрастанию, удвоитель; экран делит их на колонки по `kind`.
 */
export function catalog() {
  return [
    ...Object.entries(BOX_PRICE).map(([size, gems]) => ({ id: 'box-' + size, kind: 'box', size, count: 1, price: { gems } })),
    ...COIN_PACKS.map((p) => ({ id: 'coins-' + p.amount, kind: 'coins', amount: p.amount, price: { gems: p.gems } })),
    ...DOUBLER_PACKS.map((p) => ({ id: 'doubler-' + p.amount, kind: 'doubler', amount: p.amount, price: { gems: p.gems } })),
  ];
}

/** Скин как товар: цена по ступени скина. id — от скина, а не от дня, чтобы
 *  окно скинов в карточке бойца покупало тот же товар, что и витрина. */
export const skinOffer = (s) => ({ id: 'skin-' + s.id, kind: 'skin', hero: s.hero, skin: s.id, price: { gems: skinPrice(s) } });

/** Весь каталог скинов товарами — для проверок; витрина показывает `makeSkins`. */
export const skinOffers = () => SKINS.map(skinOffer);

/* ---- скины в ротации ---- */

export const SKIN_SLOTS = 5;

/**
 * Скины дня — пять из каталога, меняются в полночь вместе с ежедневными.
 * `view.owned` — купленные скины, `view.open` — открытые бойцы. Купленный
 * на витрину не встаёт: место на ней — то, чего у игрока нет. Сперва скины
 * тех, кем можно играть, и лишь если их меньше пяти — скины закрытых
 * бойцов: пятёрка, из которой ничего нельзя купить, была бы пустой.
 */
export function makeSkins(view, random = Math.random) {
  const { owned = [], open = [] } = view;
  const fresh = SKINS.filter((s) => !owned.includes(s.id));
  const picked = [];
  for (const group of [fresh.filter((s) => open.includes(s.hero)), fresh.filter((s) => !open.includes(s.hero))]) {
    while (group.length && picked.length < SKIN_SLOTS) picked.push(take(random, group));
  }
  return picked.map(skinOffer);
}

/** На сколько процентов пачка выгоднее самой мелкой; 0 — у самой мелкой. */
export function packBonus(pack) {
  const base = COIN_PACKS[0].amount / COIN_PACKS[0].gems;
  return Math.round(((pack.amount / pack.gems) / base - 1) * 100);
}

/* ---- ежедневные ---- */

export const DEAL_SLOTS = 6;

/* Очки силы за монеты — по две монеты за очко, как в жанре. Очки у нас
   копятся быстрее монет (levels.js), так что это не главная покупка дня,
   а способ дотянуть конкретного бойца до следующего уровня. */
export const POWER_COINS = 2;
const POWER_AMOUNTS = [30, 50, 80];

/* Бесплатная ячейка: всегда прогресс. Очки силы — тому, кем играешь больше
   всех: ради него игрок и возвращается. */
const FREE_POWER = [15, 25];
const FREE_COINS = [20, 40];

/* Звёздная сила на витрине — на четверть дешевле, чем в карточке бойца:
   по полной цене её и так можно купить в любой день, и ячейка витрины без
   скидки была бы пустым местом. */
export const STAR_DEAL = 1500;

/* Скидка дня на ящики, удвоитель и монеты — четверть от постоянной цены:
   ежедневная, а не праздничная. Маленький ящик постоянной цены не имеет
   и продаётся только здесь, за монеты. */
const DEAL_OFF = 0.25;
const SMALL_BOX_COINS = 80;

/* Что встаёт в свободные ячейки, с какими весами. Очки силы — чаще всего:
   это главная покупка за монеты. Трёх ящиков, удвоителя и монет вместе
   пять — столько же, сколько ячеек после бесплатной, так что витрина полна
   всегда, даже когда вся коллекция докачана. */
const DEAL_WEIGHT = { power: 5, box: 2, star: 2, doubler: 1, coins: 1 };

const between = (random, [lo, hi]) => lo + Math.floor(random() * (hi - lo + 1));
const pick = (random, list) => list[Math.floor(random() * list.length)];
const take = (random, list) => list.splice(Math.floor(random() * list.length), 1)[0];
const off = (price, share) => Math.round(price * (1 - share));

/**
 * Собрать ежедневные предложения — всегда шесть.
 *
 * `view` — что магазин знает об игроке: `main` — боец, которым играют больше
 * всех; `pool` — открытые и не докачанные бойцы (им имеет смысл давать очки);
 * `stars` — звёздные силы, которые можно купить сейчас (`{ hero, id }`).
 * Витрина собирается из открытого, как задания: очки закрытому бойцу
 * потратить не на что.
 *
 * Первые ячейки не случайны: бесплатное и звёздная сила того, кем играешь
 * (если купить её уже можно), — обещание «зайди завтра, и оно будет».
 * Остальное разыгрывается по весам без повторов: очки силы другим бойцам,
 * ящики со скидкой, чужие звёздные силы, удвоитель, монеты.
 */
export function makeDeals(view, random = Math.random) {
  const { main, pool = [], stars = [] } = view;
  const deals = [];
  const add = (deal) => deals.push({ ...deal, limit: 1 });
  const starDeal = (s) => ({ kind: 'star', hero: s.hero, star: s.id, price: { coins: STAR_DEAL }, was: STAR_PRICE });

  /* 1. Бесплатное. Очки главному бойцу, если он ещё растёт; иначе ящик или
     монеты — они нужны всегда. */
  const roll = random();
  const target = pool.includes(main) ? main : pool.length ? pick(random, pool) : '';
  if (target && roll < 0.55) add({ kind: 'power', hero: target, amount: between(random, FREE_POWER), price: { free: true } });
  else if (roll < 0.8) add({ kind: 'box', size: 'small', count: 1, price: { free: true } });
  else add({ kind: 'coins', amount: between(random, FREE_COINS), price: { free: true } });

  /* 2. Звёздная сила того, кем играешь. */
  const starsLeft = [...stars];
  const mine = starsLeft.filter((s) => s.hero === main);
  if (mine.length) add(starDeal(starsLeft.splice(starsLeft.indexOf(pick(random, mine)), 1)[0]));

  /* 3. Остальное — по весам. Главному бойцу очки не продаём: его и так
     двигает каждый матч; тому, кому их дали бесплатно, — тоже. */
  const heroes = pool.filter((id) => id !== main && id !== deals[0].hero);
  const boxes = ['small', 'big', 'mega'];
  const once = { doubler: 1, coins: 1 };
  const make = {
    power: () => {
      const amount = pick(random, POWER_AMOUNTS);
      return { kind: 'power', hero: take(random, heroes), amount, price: { coins: amount * POWER_COINS } };
    },
    star: () => starDeal(take(random, starsLeft)),
    box: () => {
      const size = take(random, boxes);
      if (size === 'small') return { kind: 'box', size, count: 1, price: { coins: SMALL_BOX_COINS } };
      return { kind: 'box', size, count: 1, price: { gems: off(BOX_PRICE[size], DEAL_OFF) }, was: BOX_PRICE[size] };
    },
    doubler: () => {
      once.doubler = 0;
      return { kind: 'doubler', amount: DOUBLER_XP, price: { gems: off(DOUBLER_PRICE, DEAL_OFF) }, was: DOUBLER_PRICE };
    },
    coins: () => {
      once.coins = 0;
      const pack = COIN_PACKS[1];
      return { kind: 'coins', amount: pack.amount, price: { gems: off(pack.gems, DEAL_OFF) }, was: pack.gems };
    },
  };
  const left = { power: heroes, star: starsLeft, box: boxes };
  const open = (k) => (left[k] ? left[k].length : once[k]) > 0;
  while (deals.length < DEAL_SLOTS) {
    const kinds = Object.keys(DEAL_WEIGHT).filter(open);
    if (!kinds.length) break;
    let r = random() * kinds.reduce((n, k) => n + DEAL_WEIGHT[k], 0);
    const kind = kinds.find((k) => (r -= DEAL_WEIGHT[k]) < 0) || kinds.at(-1);
    add(make[kind]());
  }
  return deals;
}

/* ---- предложения на три дня ---- */

export const OFFER_DAYS = 3;
export const OFFER_SLOTS = 2;

/**
 * Наборы. Цена до скидки — сумма постоянных цен того же добра, так что
 * «×3 выгоднее» на карточке — не рекламное число, а честное отношение.
 * Очки силы идут в банк: набор покупают вперёд, не зная, кого будут качать.
 */
const OFFER_TEMPLATES = [
  { title: 'МЕГАЯЩИКИ', kind: 'box', size: 'mega', count: 3, gems: 119 },
  { title: 'МЕГАЯЩИКИ', kind: 'box', size: 'mega', count: 2, gems: 89 },
  { title: 'БОЛЬШИЕ ЯЩИКИ', kind: 'box', size: 'big', count: 5, gems: 69 },
  { title: 'УДВОИТЕЛЬ', kind: 'doubler', amount: DOUBLER_XP * 4, gems: 29 },
  { title: 'ОЧКИ СИЛЫ', kind: 'power', amount: 800, gems: 59 },
];

/* Сколько стоил бы набор по постоянным ценам. Очки силы постоянной цены
   в гемах не имеют; считаем их по курсу монет: очко — две монеты, монета —
   по курсу самой мелкой пачки. */
function fullPrice(t) {
  if (t.kind === 'box') return BOX_PRICE[t.size] * t.count;
  if (t.kind === 'doubler') return DOUBLER_PRICE * (t.amount / DOUBLER_XP);
  if (t.kind === 'power') return Math.round((t.amount * POWER_COINS * COIN_PACKS[0].gems) / COIN_PACKS[0].amount);
  return t.gems;
}

/** Предложения на очередные три дня: два разных набора. */
export function makeOffers(random = Math.random) {
  const left = [...OFFER_TEMPLATES];
  const offers = [];
  for (let i = 0; i < OFFER_SLOTS && left.length; i++) {
    const { gems, ...t } = left.splice(Math.floor(random() * left.length), 1)[0];
    // два набора одного вида рядом — это один набор дважды
    for (let j = left.length - 1; j >= 0; j--) if (left[j].kind === t.kind && left[j].size === t.size) left.splice(j, 1);
    offers.push({ ...t, price: { gems }, was: fullPrice({ ...t, gems }), limit: 1 });
  }
  return offers;
}

/** Во сколько раз набор выгоднее постоянных цен: «×3» на карточке. */
export const valueOf = (offer) => (offer.was && offer.price.gems ? Math.round(offer.was / offer.price.gems) : 1);

/* ---- что это за товар ---- */

/** Цена одной строкой для подписей: «БЕСПЛАТНО», «2000 монет», «60 гемов». */
export const priceKind = (price) => (price?.free ? 'free' : price?.gems ? 'gems' : 'coins');
export const priceAmount = (price) => (price?.free ? 0 : price?.gems || price?.coins || 0);

/** Товар существует: боец, сила и ящик настоящие. Битая запись с витрины снимается. */
export function validOffer(o) {
  if (!o || typeof o !== 'object' || !o.price || typeof o.price !== 'object') return false;
  const amount = priceAmount(o.price);
  if (!o.price.free && !(Number.isSafeInteger(amount) && amount > 0)) return false;
  switch (o.kind) {
    case 'power': return Number.isSafeInteger(o.amount) && o.amount > 0 && (!o.hero || Object.hasOwn(HEROES, o.hero));
    case 'coins': case 'doubler': return Number.isSafeInteger(o.amount) && o.amount > 0;
    case 'box': return Object.hasOwn(BOX_PRICE, o.size) || o.size === 'small';
    case 'star': return Object.hasOwn(HEROES, o.hero) && !!HEROES[o.hero].starPowers?.some((sp) => sp.id === o.star);
    case 'hero': return Object.hasOwn(HEROES, o.hero);
    case 'skin': return !!skinById(o.skin) && skinById(o.skin).hero === o.hero;
    default: return false;
  }
}

/**
 * Что начислить за товар — в тех же наградах, что раздают пасс и мега-задания
 * (`{ kind, amount }`, `{ kind: 'box', size }`), плюс два своих вида: очки силы
 * конкретному бойцу (`power` с `hero`) и боец целиком. Одна функция начисления
 * на всё — в профиле, `grant`.
 */
export function rewardsOf(o) {
  switch (o.kind) {
    case 'box': return Array.from({ length: o.count || 1 }, () => ({ kind: 'box', size: o.size }));
    case 'power': return [o.hero ? { kind: 'power', hero: o.hero, amount: o.amount } : { kind: 'power', amount: o.amount }];
    case 'coins': return [{ kind: 'coins', amount: o.amount }];
    case 'doubler': return [{ kind: 'doubler', amount: o.amount }];
    case 'star': return [{ kind: 'star', hero: o.hero, id: o.star }];
    case 'hero': return [{ kind: 'hero', hero: o.hero }];
    case 'skin': return [{ kind: 'skin', id: o.skin }];
    default: return [];
  }
}
