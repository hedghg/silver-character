import { getHero } from '@as/heroes/index.js';
import { rarityOf, RARITY } from '@as/heroes/rarity.js';
import { costOf } from '@as/progression/levels.js';
import { starPowerOf } from '@as/progression/starpowers.js';
import { Profile } from '@as/ui/profile.js';
import { iconUrl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';
import { drawPortrait, drawBattlePortrait } from '@as/ui/portrait.js';
import { preview, dropDeadPreviews } from '@as/ui/previews.js';
import { skinById, tierOf } from '@as/heroes/skins.js';
import { starBadge } from '@as/ui/starbadge.js';
import { boxCanvas } from '@as/ui/boxart.js';
import { openBoxes } from '@as/ui/boxopen.js';
import { wireScroll, layer } from '@as/ui/road.js';
import { boxType, heroChances, starChance, gemChance, GEM_DROP } from '@as/progression/boxes.js';
import { nextMidnight, timeLeft, dayNumber } from '@as/progression/pass.js';
import { bigNum } from '@as/progression/quests.js';
import { platform } from '@as/platform/index.js';
import { AD_SHOP, adDealOf } from '@as/progression/adrewards.js';
import { OFFER_DAYS, priceKind, priceAmount, valueOf, packBonus } from '@as/progression/shop.js';

/**
 * Страница магазина: одна длинная лента разделов, как в жанре, — наборы,
 * ежедневные, скины, ресурсы. Лента листается вбок тем же `wireScroll`, что
 * пути трофеев и пасс; вкладки снизу прыгают к разделу, а не переключают
 * страницы: всё, что продаётся, видно одним движением. Вкладки же и
 * показывают, где ты на ленте, — полосы прокрутки у неё нет.
 *
 * Страница собирается заново после каждой покупки — меняются цены «хватает
 * или нет», отметки «куплено» и кошелёк. Прокрутка при этом сохраняется.
 * Поэтому неподвижные картинки здесь не холсты, а снимки (`snap`): холст
 * на каждую иконку ценника — это шесть десятков 2D-контекстов на сборку,
 * и открытие магазина и каждая покупка на телефоне заметно подвисали.
 *
 * Покупка — всегда два нажатия: карточка, потом «Купить» в окне с ценой.
 * Одно нажатие по ленте, которую тащат пальцем, слишком легко случается
 * само. Исключение — бесплатное: там терять нечего.
 */

const SCREEN = 's-shop';

let hooks = {};

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* ---------- снимки ---------- */

/* Неподвижная картинка рисуется один раз, дальше ставится готовым снимком:
   <img> из data-URL браузер декодирует один раз на все копии, а холст стоит
   своего контекста и перерисовки на каждую. Ключ — всё, от чего картинка
   зависит. Картинка по-прежнему синтезирована кодом — снимок лишь её копия. */
const snaps = new Map();

function snap(key, w, h, paint) {
  let url = snaps.get(key);
  if (!url) { url = paint().toDataURL(); snaps.set(key, url); }
  const img = node('img');
  img.src = url;
  img.width = w; img.height = h;
  img.alt = '';
  img.draggable = false;
  return img;
}

/* Иконка — вектором, как везде (ui/vector.js): data-URL SVG, а не снимок канваса. */
function icon(name, size) {
  const key = `i:${name}:${size}`;
  if (!snaps.has(key)) snaps.set(key, iconUrl(name, size));
  const img = node('img');
  img.src = snaps.get(key);
  img.width = size; img.height = size;
  img.alt = '';
  img.draggable = false;
  img.className = 'icon';
  return img;
}

function portrait(heroId, w, h) {
  return snap(`p:${heroId}:${w}:${h}`, w, h, () => {
    const cv = node('canvas');
    drawPortrait(cv, getHero(heroId), w, h, false);
    return cv;
  });
}

const boxArt = (size, w, h) => () => snap(`x:${size}:${w}:${h}`, w, h, () => boxCanvas(size, w, h));

/* ---------- страница ---------- */

const SECTIONS = [
  ['offers', 'ПРЕДЛОЖЕНИЯ'],
  ['video', 'ЗА ВИДЕО'],
  ['daily', 'ЕЖЕДНЕВНЫЕ'],
  ['skins', 'СКИНЫ'],
  ['resources', 'РЕСУРСЫ'],
];

const sectionsNow = () => SECTIONS.filter(([id]) => id !== 'video' || platform.ads.canReward);

/**
 * Крючки от menu.js: `onChange` — перерисовать кошельки после покупки. `open` —
 * страницу открыли, а не пересобрали: тогда лента встаёт в начало.
 */
export function refreshShopPage({ open = false, onChange } = {}) {
  const root = document.getElementById('shopContent');
  if (!root) return;
  if (onChange) hooks.onChange = onChange;
  Profile.shopTick();
  const keep = root.querySelector('.sh-scroll')?.scrollLeft ?? 0;

  const shop = Profile.shop;
  const now = Date.now();
  const scroll = node('div', 'sh-scroll');
  const lane = node('div', 'sh-lane');
  const video = platform.ads.canReward;
  lane.append(
    section('offers', 'ПРЕДЛОЖЕНИЯ', timeLeft(offersEnd(now), now), shop.offers.map(offerCard), 'sh-grid--offers'),
    section('daily', 'ЕЖЕДНЕВНЫЕ', timeLeft(nextMidnight(now), now), shop.deals.map(dealCard), 'sh-grid--daily'),
    section('skins', 'СКИНЫ', timeLeft(nextMidnight(now), now), skinCards(shop.skins), 'sh-grid--skins'),
    section('resources', 'РЕСУРСЫ', '', resourceGroups(shop.resources), 'sh-grid--resources'),
  );
  /* Видео за награду — только там, где площадка его даёт. Раздел стоит
     вторым после предложений: это то, что игрок получает, ничего не платя. */
  if (video) lane.children[0].after(section('video', 'ЗА ВИДЕО', timeLeft(nextMidnight(now), now), AD_SHOP.map(videoCard), 'sh-grid--video'));
  scroll.appendChild(lane);
  wireScroll(scroll);

  root.className = 'sh';
  root.replaceChildren(scroll, tabsFor(scroll, lane));
  // старые живые скины остались в выброшенной ленте — их кадр больше не нужен
  dropDeadPreviews();
  scroll.scrollLeft = open ? 0 : keep;
  scroll.dispatchEvent(new Event('scroll'));
}

/**
 * Вкладки — отдельная полоса под лентой вместо полосы прокрутки: кнопка
 * раздела, в котором ты сейчас, жёлтая, остальные белые; нажатие ведёт
 * к разделу. Раздел «сейчас» — тот, что под левой третью ленты: у левого
 * края он уже начался, а следующий ещё только показался. Дошёл до конца —
 * последний, даже если он короче экрана и к левому краю не доедет.
 */
function tabsFor(scroll, lane) {
  const tabs = node('nav', 'sh-tabs');
  tabs.setAttribute('aria-label', 'Разделы магазина');
  const buttons = new Map();
  const mark = (id) => {
    for (const [key, b] of buttons) {
      b.classList.toggle('is-active', key === id);
      b.setAttribute('aria-current', String(key === id));
    }
  };
  for (const [id, label] of sectionsNow()) {
    const b = node('button', 'sh-tab', label);
    b.type = 'button';
    if (id === 'daily' && Profile.shopFree) b.appendChild(node('span', 'sh-tab-free', 'БЕСПЛАТНО'));
    b.onclick = () => {
      Sfx.tap();
      const target = lane.querySelector(`[data-section="${id}"]`);
      /* Пока лента плывёт к разделу, вкладки по пути не мигают:
         подсвечена та, которую нажали. */
      jumping = id;
      mark(id);
      clearTimeout(jumpTimer);
      jumpTimer = setTimeout(() => { jumping = ''; follow(); }, 700);
      scroll.scrollTo({ left: target.offsetLeft - LANE_PAD, behavior: 'smooth' });
    };
    buttons.set(id, b);
    tabs.appendChild(b);
  }

  let jumping = '';
  let jumpTimer = 0;
  let queued = false;
  const follow = () => {
    queued = false;
    if (jumping) return;
    const end = scroll.scrollLeft >= scroll.scrollWidth - scroll.clientWidth - 2;
    const probe = scroll.scrollLeft + scroll.clientWidth / 3;
    let current = sectionsNow()[0][0];
    for (const box of lane.children) if (box.offsetLeft <= probe) current = box.dataset.section;
    mark(end ? sectionsNow().at(-1)[0] : current);
  };
  // раз в кадр, а не на каждое событие: прокрутка шлёт их чаще, чем рисует
  scroll.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(follow);
  }, { passive: true });
  return tabs;
}

/* Отступ ленты слева (game.css, .sh-lane): вкладка ставит раздел на него,
   а не вплотную к краю. */
const LANE_PAD = 28;

/* Наборы живут три дня (OFFER_DAYS) и меняются в полночь последнего. */
function offersEnd(now) {
  const day = dayNumber(now);
  const left = OFFER_DAYS - (day % OFFER_DAYS);
  return nextMidnight(now) + (left - 1) * 86400000;
}

function section(id, title, timer, cards, gridCls) {
  const box = node('section', 'sh-section sh-section--' + id);
  box.dataset.section = id;
  const head = node('div', 'sh-head');
  if (timer) {
    const t = node('span', 'sh-timer', timer);
    t.title = 'До смены витрины';
    head.appendChild(t);
  }
  head.appendChild(node('h2', '', title));
  const grid = node('div', 'sh-grid ' + gridCls);
  grid.append(...cards);
  box.append(head, grid);
  return box;
}

/* ---------- карточки ---------- */

/**
 * Общая карточка: заголовок, картинка, количество под ней и ценник снизу.
 * Разделы отличаются раскладкой и цветом; нажатие везде одно — окно покупки.
 *
 * `name` — что это за товар словами, для окна покупки; `amount` — сколько,
 * крупно под картинкой: число читается быстрее, чем «+500» в углу.
 */
function card(o, { cls = '', title, name = title, sub = '', art, amount = '', badge = '', info = null, extra = null }) {
  const status = Profile.shopStatus(o);
  const done = status === 'bought' || status === 'owned';
  const el = node('button', `sh-card ${cls} is-${status}`);
  el.type = 'button';
  el.disabled = done;
  const top = node('div', 'sh-top');
  // длинные имена сил и ящиков — мельче, иначе обрезаются на узкой карточке
  top.appendChild(node('b', 'sh-title' + (title.length > 11 ? ' is-long' : ''), title));
  if (sub) top.appendChild(node('small', 'sh-sub', sub));
  const body = node('div', 'sh-body');
  const pic = node('div', 'sh-art');
  pic.appendChild(art());
  body.appendChild(pic);
  if (amount) body.appendChild(node('span', 'sh-amount', amount));
  if (extra) body.appendChild(extra);
  el.append(top, body);
  if (badge) el.appendChild(node('span', 'sh-badge', badge));
  el.appendChild(priceTag(o, status));
  if (info) {
    const i = node('span', 'sh-info');
    i.setAttribute('role', 'button');
    i.setAttribute('aria-label', 'Что внутри');
    i.appendChild(icon('info', 18));
    i.onclick = (e) => { e.stopPropagation(); Sfx.tap(); info(); };
    el.appendChild(i);
  }
  if (!done) el.onclick = () => { Sfx.tap(); ask(o, name, art, cls); };
  return el;
}

/** Ценник: бесплатно, куплено, уже есть — или цена со старой зачёркнутой. */
function priceTag(o, status) {
  const tag = node('span', 'sh-price');
  if (o.price.ad) {
    tag.classList.add(status === 'bought' ? 'is-done' : 'is-video');
    tag.textContent = status === 'bought' ? 'НА СЕГОДНЯ ВСЁ' : '▶ ВИДЕО';
    return tag;
  }
  if (status === 'bought') { tag.classList.add('is-done'); tag.textContent = o.price.free ? 'ЗАБРАНО' : 'КУПЛЕНО'; return tag; }
  if (status === 'owned') { tag.classList.add('is-done'); tag.textContent = 'УЖЕ ЕСТЬ'; return tag; }
  if (o.price.free) { tag.classList.add('is-free'); tag.textContent = 'БЕСПЛАТНО'; return tag; }
  if (o.was) tag.appendChild(node('s', 'sh-was', bigNum(o.was)));
  tag.append(icon(priceKind(o.price) === 'gems' ? 'gems' : 'coin', 22), node('span', '', bigNum(priceAmount(o.price))));
  if (status === 'short') tag.classList.add('is-short');
  return tag;
}

/* Портрет на подложке цвета редкости, как в карточках бойцов: кто это,
   видно по цвету раньше имени. */
function heroArt(heroId, w, h) {
  return () => {
    const wrap = node('div', 'sh-hero-art');
    wrap.style.setProperty('--rc', rarityOf(getHero(heroId)).color);
    wrap.appendChild(portrait(heroId, w, h));
    return wrap;
  };
}

/* ---- наборы ---- */

/**
 * Набор: заголовок на своей тёмной полосе, чтобы читался поверх любого фона;
 * под ним — нарядная подложка с лучами, товар и его количество плашкой.
 * Звезда «×2 ВЫГОДА» — во сколько раз набор дешевле тех же вещей
 * по постоянной цене.
 */
function offerCard(o) {
  const el = offerFace(o);
  const value = valueOf(o);
  if (value > 1 && !el.disabled) el.appendChild(node('span', 'sh-value', `×${value}`));
  return el;
}

function offerFace(o) {
  const base = { cls: 'sh-card--offer', title: 'СПЕЦПРЕДЛОЖЕНИЕ' };
  if (o.kind === 'box') {
    const name = boxType(o.size).name;
    return card(o, { ...base, name: `${name} ×${o.count}`, extra: tagName(name), art: boxArt(o.size, 170, 130), amount: `×${o.count}`, info: () => boxInfo(o.size) });
  }
  if (o.kind === 'doubler') {
    return card(o, { ...base, name: 'УДВОИТЕЛЬ', extra: tagName('УДВОИТЕЛЬ'), art: () => icon('doubler', 120), amount: `${bigNum(o.amount)} XP` });
  }
  return card(o, { ...base, name: 'ОЧКИ СИЛЫ', extra: tagName('ОЧКИ СИЛЫ', 'В БАНК'), art: () => icon('power', 120), amount: bigNum(o.amount) });
}

/* Имя товара в углу подложки, как у жанра: крупно, с подписью мельче. */
function tagName(name, note = '') {
  const t = node('span', 'sh-tagname', name);
  if (note) t.appendChild(node('small', '', note));
  return t;
}

/* ---- ежедневные ---- */

function dealCard(o) {
  if (o.kind === 'power') return powerCard(o);
  if (o.kind === 'star') {
    const hero = getHero(o.hero);
    const sp = starPowerOf(hero, o.star);
    return card(o, {
      cls: 'sh-card--deal sh-card--star', title: sp?.name || 'ЗВЁЗДНАЯ СИЛА', sub: hero.name.toUpperCase(),
      art: () => { const w = heroArt(o.hero, 150, 112)(); w.appendChild(starBadge(sp?.icon, 50)); return w; },
    });
  }
  if (o.kind === 'box') {
    return card(o, { cls: 'sh-card--deal sh-card--box', title: boxType(o.size).name, art: boxArt(o.size, 130, 100), info: () => boxInfo(o.size) });
  }
  if (o.kind === 'doubler') {
    return card(o, { cls: 'sh-card--deal sh-card--doubler', title: 'УДВОИТЕЛЬ', art: () => icon('doubler', 84), amount: `${bigNum(o.amount)} XP` });
  }
  return card(o, { cls: 'sh-card--deal sh-card--coins', title: 'МОНЕТЫ', name: `${bigNum(o.amount)} монет`, art: () => coinStack(o.amount), amount: bigNum(o.amount) });
}

/**
 * Очки силы бойцу: крупный портрет на цвете редкости и полоска — сколько
 * очков у него уже есть из нужных на следующий уровень. Так видно, дотянет
 * ли покупка до уровня, не открывая карточку бойца.
 */
function powerCard(o) {
  const have = Profile.heroPower(o.hero);
  const need = costOf(Profile.level(o.hero))?.power || 0;
  const bar = node('div', 'sh-pbar');
  const fill = node('i');
  fill.style.width = need ? `${Math.min(100, (have / need) * 100)}%` : '100%';
  bar.append(fill, icon('power', 22), node('span', '', need ? `${bigNum(have)}/${bigNum(need)}` : bigNum(have)));
  const row = node('div', 'sh-prow');
  row.append(bar, node('b', 'sh-pplus', `+${o.amount}`));
  return card(o, {
    cls: 'sh-card--deal sh-card--power', title: getHero(o.hero).name, name: `${o.amount} очков силы`,
    art: heroArt(o.hero, 154, 116), extra: row,
  });
}

/* ---- скины ---- */

/* Непокупаемые — в конец: сперва то, что можно купить сейчас, потом скины
   закрытых бойцов, и последними — уже купленные. Внутри — порядок ротации. */
const SKIN_ORDER = { ready: 0, short: 0, locked: 1, bought: 2, owned: 2 };

function skinCards(list) {
  if (!list.length) {
    const empty = node('div', 'sh-skins-empty');
    empty.append(node('b', '', 'ВСЕ СКИНЫ УЖЕ ТВОИ'), node('small', '', 'Новые придут в магазин вместе с обновлениями игры.'));
    return [empty];
  }
  return list
    .map((o, i) => ({ o, i, k: SKIN_ORDER[Profile.shopStatus(o)] ?? 0 }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map(({ o }) => skinCard(o));
}

/**
 * Скин дня — большой карточкой с живым бойцом: он дышит и водит стволом,
 * как на главном. Покупают то, как боец выглядит в бою, — и видно это
 * лучше в движении, чем застывшим. Кадр общий на все превью (previews.js),
 * и прокрученные за край ленты он не рисует.
 */
function skinCard(o) {
  const skin = skinById(o.skin);
  const tier = tierOf(skin);
  const chip = node('span', 'sh-skin-tier', tier.name);
  chip.style.color = tier.color;
  return card(o, {
    cls: 'sh-card--skin', title: skin.name, sub: getHero(o.hero).name.toUpperCase(),
    name: `${skin.name} · ${getHero(o.hero).name}`,
    art: skinArt(o.hero, skin.id),
    extra: chip,
  });
}

/* Холст превью — с запасом под самую большую карточку; на экране его
   вписывает CSS (object-fit), так что в низкой сцене боец просто мельче. */
const SKIN_W = 210;
const SKIN_H = 280;

function skinArt(heroId, skinId) {
  return () => {
    const wrap = node('div', 'sh-hero-art sh-skin-art');
    wrap.style.setProperty('--rc', tierOf(skinById(skinId)).color);
    const cv = node('canvas');
    preview(cv, getHero(heroId), SKIN_W, SKIN_H, 'lobby', false, { skin: skinId, phase: (heroId.length + skinId.length) * 0.7 });
    cv.style.width = ''; cv.style.height = '';
    wrap.appendChild(cv);
    return wrap;
  };
}

/* ---- ресурсы ---- */

/* Ресурсы — три колонки со своими подложками: ящики, монеты, удвоители.
   Одним списком они сливались, а выбирают между ними по-разному. */
const GROUPS = [
  ['box', 'ЯЩИКИ'],
  ['coins', 'МОНЕТЫ'],
  ['doubler', 'УДВОИТЕЛЬ'],
];

function resourceGroups(list) {
  return GROUPS.map(([kind, title]) => {
    const g = node('div', 'sh-group sh-group--' + kind);
    const col = node('div', 'sh-col');
    col.append(...list.filter((o) => o.kind === kind).map(resourceCard));
    g.append(node('h3', '', title), col);
    return g;
  });
}

function resourceCard(o) {
  if (o.kind === 'box') {
    return card(o, { cls: 'sh-card--res sh-card--box', title: boxType(o.size).name, art: boxArt(o.size, 116, 88), info: () => boxInfo(o.size) });
  }
  if (o.kind === 'doubler') {
    return card(o, { cls: 'sh-card--res sh-card--doubler', title: 'УДВОИТЕЛЬ', art: () => icon('doubler', 70), amount: `${bigNum(o.amount)} XP` });
  }
  const bonus = packBonus({ amount: o.amount, gems: o.price.gems });
  return card(o, {
    cls: 'sh-card--res sh-card--coins', title: 'МОНЕТЫ', name: `${bigNum(o.amount)} монет`, art: () => coinStack(o.amount),
    amount: bigNum(o.amount), badge: bonus ? `+${bonus}%` : '',
  });
}

/* Пачка монет: чем крупнее, тем выше стопка — размер покупки видно до цифры. */
function coinStack(amount) {
  const n = amount >= 3000 ? 4 : amount >= 1500 ? 3 : amount >= 500 ? 2 : 1;
  const box = node('div', 'sh-coins');
  for (let i = 0; i < n; i++) {
    const c = icon('coin', 50);
    c.style.transform = `translate(${(i - (n - 1) / 2) * 20}px, ${(i % 2) * 8 - 4}px)`;
    box.appendChild(c);
  }
  return box;
}

/* ---------- покупка ---------- */

/**
 * Окно покупки: товар на той же подложке, что и карточка, его имя, что он
 * даёт — и кнопка с ценой. Бесплатное — без окна.
 */
function ask(o, name, art, cls) {
  if (o.price.ad) { askVideo(o, name, art, cls); return; }
  if (o.price.free) { buy(o); return; }
  const status = Profile.shopStatus(o);
  const box = node('div', 'sh-ask');
  const stage = node('div', 'sh-ask-art ' + cls);
  stage.appendChild(art());
  box.append(stage, node('b', 'sh-ask-name', name), node('p', 'sh-ask-text', describe(o)));
  const kind = priceKind(o.price);
  if (status === 'short') {
    const have = kind === 'gems' ? Profile.gems : Profile.coins;
    box.appendChild(node('p', 'sh-ask-short', `Не хватает: ${bigNum(priceAmount(o.price) - have)} ${kind === 'gems' ? 'гемов' : 'монет'}`));
    layer('НЕ ХВАТАЕТ', box, [['ПОНЯТНО', 'btn--ghost']], SCREEN);
    return;
  }
  if (status === 'locked') {
    box.appendChild(node('p', 'sh-ask-short', o.kind === 'skin' ? 'Сначала открой бойца.' : 'Сначала подними бойца до 9-го уровня.'));
    layer('ПОКА НЕЛЬЗЯ', box, [['ПОНЯТНО', 'btn--ghost']], SCREEN);
    return;
  }
  layer('ПОКУПКА', box, [['КУПИТЬ', 'btn--gold sh-buy', () => buy(o)], ['ОТМЕНА', 'btn--ghost']], SCREEN);
  // цена на кнопке — значком и числом, как на ценнике карточки
  document.querySelector(`#${SCREEN} .sh-buy`)?.append(icon(kind === 'gems' ? 'gems' : 'coin', 24), node('span', '', bigNum(priceAmount(o.price))));
}

/* Видео за награду: товар из AD_SHOP, а не из сохранённой витрины — цену
   назначает каталог, а остаток дня знает профиль. */
function videoCard(def) {
  const left = Profile.adLeft(def.id);
  const o = { ...def, price: { ad: true }, bought: left === 0 };
  const base = { cls: 'sh-card--res sh-card--video', sub: `Осталось: ${left} из ${def.limit}` };
  let extra;
  if (def.kind === 'box') extra = { title: boxType(def.size).name, art: boxArt(def.size, 116, 88) };
  else if (def.kind === 'power') extra = { title: 'ОЧКИ СИЛЫ', art: () => icon('power', 70), amount: `+${def.amount}` };
  else extra = { title: 'МОНЕТЫ', name: `${def.amount} монет`, art: () => coinStack(def.amount), amount: bigNum(def.amount) };
  return card(o, { ...base, ...extra });
}

function askVideo(o, name, art, cls) {
  const box = node('div', 'sh-ask');
  const stage = node('div', 'sh-ask-art ' + cls);
  stage.appendChild(art());
  box.append(stage, node('b', 'sh-ask-name', name), node('p', 'sh-ask-text', 'Посмотри короткое видео — награда придёт сразу после него.'));
  layer('ЗА ВИДЕО', box, [['СМОТРЕТЬ', 'btn--gold sh-buy', () => watch(o)], ['ОТМЕНА', 'btn--ghost']], SCREEN);
}

/** Показать видео и, если его досмотрели, выдать награду. Отказ или обрыв — без награды и без шума. */
async function watch(o) {
  if (!adDealOf(o.id)) return;
  const ok = await platform.ads.rewarded();
  if (!ok) return;
  const got = Profile.claimAd(o.id);
  if (!got) return;
  Sfx.cheer();
  refreshShopPage();
  if (got.boxes.length) { openBoxes(got.boxes, () => { hooks.onChange?.(); refreshShopPage(); }); return; }
  hooks.onChange?.();
  const grid = node('div', 'bp-got');
  for (const it of got.items) grid.appendChild(gotTile(it));
  layer('ТЫ ПОЛУЧИЛ:', grid, [['ОТЛИЧНО', 'btn--gold']], SCREEN);
}

function describe(o) {
  switch (o.kind) {
    case 'star': return `Звёздная сила бойца ${getHero(o.hero).name}. Выбрать её в бой можно в карточке бойца.`;
    case 'power': return o.hero ? `Бойцу ${getHero(o.hero).name}.` : 'В банк — на любого бойца.';
    case 'box': return o.count > 1 ? 'Откроются сразу после покупки.' : 'Откроется сразу после покупки.';
    case 'coins': return 'В кошелёк.';
    case 'doubler': return `Следующие ${bigNum(o.amount)} XP с заданий удвоятся.`;
    case 'skin': return `Облик бойца ${getHero(o.hero).name}. Наденется сразу; сменить можно в карточке бойца. На бой не влияет.`;
    default: return '';
  }
}

/**
 * Купить и показать. Ящики — экраном открытия (они уже разыграны и начислены
 * в профиле, как на пути трофеев), прочее — слоем «Ты получил». Кошелёк
 * перерисовывается после ящиков, чтобы цифры не выдали содержимое раньше
 * анимации. Страница собирается один раз на покупку: вторая сборка подряд
 * ничего не меняла, а стоила ещё одного подвисания.
 */
function buy(o) {
  const got = Profile.buy(o.id);
  if (!got) return;
  Sfx.cheer();
  refreshShopPage();
  if (got.boxes.length) { openBoxes(got.boxes, () => { hooks.onChange?.(); refreshShopPage(); }); return; }
  hooks.onChange?.();
  const grid = node('div', 'bp-got');
  for (const it of got.items) grid.appendChild(gotTile(it));
  layer('ТЫ ПОЛУЧИЛ:', grid, [['ОТЛИЧНО', 'btn--gold']], SCREEN);
}

function gotTile(it) {
  const tile = node('div', 'bp-got-tile');
  if (it.kind === 'power' && it.hero) tile.append(portrait(it.hero, 64, 64), node('b', '', `+${it.amount}`), node('small', '', 'ОЧКИ СИЛЫ'));
  else if (it.kind === 'power') tile.append(icon('power', 64), node('b', '', bigNum(it.amount)), node('small', '', 'ОЧКИ СИЛЫ'));
  else if (it.kind === 'coins') tile.append(icon('coin', 64), node('b', '', bigNum(it.amount)), node('small', '', 'МОНЕТЫ'));
  else if (it.kind === 'gems') tile.append(icon('gems', 64), node('b', '', String(it.amount)), node('small', '', 'ГЕМЫ'));
  else if (it.kind === 'doubler') tile.append(icon('doubler', 64), node('b', '', `+${bigNum(it.amount)} XP`), node('small', '', 'УДВОИТЕЛЬ'));
  else if (it.kind === 'skin') {
    const skin = skinById(it.id);
    const cv = node('canvas');
    drawBattlePortrait(cv, getHero(skin.hero), 64, 64, false, skin.id);
    tile.append(cv, node('b', '', skin.name), node('small', '', 'СКИН'));
  }
  else if (it.kind === 'star') {
    const sp = starPowerOf(getHero(it.hero), it.id);
    tile.append(starBadge(sp?.icon, 64), node('b', '', sp?.name || ''), node('small', '', 'ЗВЁЗДНАЯ СИЛА'));
  }
  return tile;
}

/* ---------- что внутри ящика ---------- */

const pct = (p) => (p >= 0.1 ? Math.round(p * 100) : Math.round(p * 1000) / 10).toString().replace('.', ',') + '%';

/**
 * Что может выпасть из ящика — с шансами на сейчас, с учётом накопленной
 * удачи. Шанс бойца растёт с размером ящика: большой — это три попытки
 * маленького, мега — десять. У звёздной силы и гемов шанс один на ящик
 * любого размера, так что и число здесь одно.
 */
function boxInfo(size) {
  const type = boxType(size);
  const box = node('div', 'sh-info-box');
  box.appendChild(boxArt(size, 150, 116)());
  const list = node('ul', 'sh-odds');
  const row = (label, value) => {
    const li = node('li');
    li.append(node('span', '', label), node('b', '', value));
    list.appendChild(li);
  };
  row('Монеты', `${type.coins[0]}–${type.coins[1]}`);
  row('Очки силы', `${type.power[0]}–${type.power[1]}, на ${type.drops} ${type.drops > 4 ? 'бойцов' : 'бойца'}`);
  row('Гемы', `${pct(gemChance(size))} · ${GEM_DROP[0]}–${GEM_DROP[1]}`);
  const stars = Profile.boxStars.length;
  row('Звёздная сила', stars ? pct(starChance(Profile.starLuck)) : 'нет бойцов 9-го уровня');
  const chances = heroChances(size, Profile.boxLocked, Profile.boxLuck);
  if (!chances.length) row('Новый боец', 'все уже открыты');
  for (const [rarity, p] of chances) row(`Боец · ${RARITY[rarity].name.toLowerCase()}`, pct(p));
  box.append(list, node('p', 'sh-odds-note', 'Каждый ящик без нового бойца чуть поднимает шанс следующего — до тех пор, пока боец не выпадет.'));
  layer(type.name, box, [['ПОНЯТНО', 'btn--ghost']], SCREEN);
}
