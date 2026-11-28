import { getHero } from '@as/heroes/index.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl, ICONS } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';
import { canvasOf } from '@as/ui/lobby.js';
import { drawPortrait } from '@as/ui/portrait.js';
import { modeUi } from '@as/ui/modeui.js';
import { drawPin, drawIcon, pinName, iconName } from '@as/ui/cosmetics.js';
import { boxCanvas } from '@as/ui/boxart.js';
import { openBoxes } from '@as/ui/boxopen.js';
import { wireScroll, layer } from '@as/ui/road.js';
import { boxType } from '@as/progression/boxes.js';
import { PASS_MAX, PASS_PRICE, BONUS_XP, passRewards, bonusBox, seasonAt, nextMidnight, timeLeft } from '@as/progression/pass.js';
import { questText, bigNum, megaReward, MEGA_COUNT, MEGA_FREE, SEASON_EVERY } from '@as/progression/quests.js';

/**
 * Страницы Azure Pass: «Награды» — лента из двух веток, и «Задания» —
 * мега-задание слева и лента ежедневных с сезонными справа. У обеих общая шапка с сезоном, вкладками
 * и опытом: это одна вещь, разложенная на два экрана, а не два раздела меню.
 *
 * Обе страницы собираются заново на каждый заход и после каждого действия:
 * меняется сразу многое (кнопки, счётчики, кошелёк), а собирать недолго.
 * Лента при пересборке остаётся там, где её оставили.
 */

const STEP_W = 170;   // шаг ленты: карточка 150 и воздух
const PAD = 90;

const colX = (level) => PAD + (level - 0.5) * STEP_W;

let hooks = {};

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const heroName = (id) => getHero(id).name;
const modeName = (id) => modeUi(id).name;

/* ---------- общая шапка ---------- */

function header(active) {
  const now = Date.now();
  const season = seasonAt(now);
  const pass = Profile.pass;
  const box = node('div', 'bp-head');

  const title = node('div', 'bp-season');
  title.append(
    node('small', '', `СЕЗОН ${String(season.number).padStart(2, '0')}`),
    node('b', '', season.name),
    node('small', 'bp-ends', `Закончится через ${timeLeft(season.endsAt, now)}`),
  );

  const tabs = node('div', 'bp-tabs');
  for (const [id, label] of [['pass', 'НАГРАДЫ'], ['quests', 'ЗАДАНИЯ']]) {
    const b = node('button', 'bp-tab' + (id === active ? ' is-active' : ''), label);
    b.type = 'button';
    if (id !== active) b.onclick = () => { Sfx.tap(); hooks.go?.(id); };
    tabs.appendChild(b);
  }

  /* Опыт: номер пройденного уровня, полоса к следующему и его номер. После
     50-го полоса показывает путь к очередному бонусному ящику. */
  const xp = node('div', 'bp-xp');
  const max = pass.level >= PASS_MAX;
  const bar = node('div', 'bp-xp-bar');
  const fill = node('i');
  fill.style.width = (pass.into / pass.need) * 100 + '%';
  bar.append(fill, node('b', '', `${pass.into} / ${pass.need}`));
  xp.append(levelBadge(pass.level), iconEl('xp', 30), bar, max ? iconEl('box', 34) : levelBadge(pass.level + 1, true));

  box.append(title, tabs, xp);
  if (Profile.doubler) {
    const dbl = node('span', 'bp-doubler');
    dbl.title = 'Столько опыта с заданий удвоится';
    dbl.append(iconEl('doubler', 28), node('b', '', `${Profile.doubler} XP`));
    box.appendChild(dbl);
  }
  return box;
}

function levelBadge(n, next = false) {
  return node('span', 'bp-level' + (next ? ' is-next' : ''), String(n));
}

/* ---------- награды ---------- */

/** Как выглядит одна награда: картинка, крупная подпись, мелкая подпись. */
export function faceOf(item, size = 70) {
  switch (item.kind) {
    case 'coins': return { art: () => iconEl('coin', size), title: bigNum(item.amount), label: 'МОНЕТЫ' };
    case 'power': return { art: () => iconEl('power', size), title: bigNum(item.amount), label: 'ОЧКИ СИЛЫ' };
    case 'gems': return { art: () => iconEl('gems', size), title: String(item.amount), label: 'ГЕМЫ' };
    case 'doubler': return { art: () => iconEl('doubler', size), title: `+${item.amount} XP`, label: 'УДВОИТЕЛЬ' };
    case 'pin': return { art: () => canvasOf(size, size, (ctx) => drawPin(ctx, item.id, 0, 0, size)), title: pinName(item.id), label: 'ПИН' };
    case 'icon': return { art: () => canvasOf(size, size, (ctx) => drawIcon(ctx, item.id, 0, 0, size)), title: iconName(item.id), label: 'ИКОНКА' };
    case 'box': return { art: () => boxCanvas(item.size, Math.round(size * 1.6), Math.round(size * 1.2)), title: boxType(item.size).name, label: 'ЯЩИК' };
    default: return { art: () => node('span'), title: '', label: '' };
  }
}

/* ---------- страница «Награды» ---------- */

/**
 * Крючки от menu.js: `go` — перейти на экран, `onChange` — перерисовать
 * кошельки и значки после начисления. `open` — страницу открыли, а не
 * пересобрали: тогда лента встаёт на первую готовую награду или на текущий уровень.
 */
export function refreshPassPage({ open = false, go, onChange } = {}) {
  const root = document.getElementById('passContent');
  if (!root) return;
  if (go) hooks.go = go;
  if (onChange) hooks.onChange = onChange;
  Profile.passTick();
  const keep = root.querySelector('.bp-scroll')?.scrollLeft ?? 0;

  root.className = 'bp';
  const main = node('div', 'bp-main');
  main.append(sidePanel(), track());
  root.replaceChildren(header('pass'), main);

  const scroll = root.querySelector('.bp-scroll');
  wireScroll(scroll);
  if (!open) { scroll.scrollLeft = keep; return; }
  const pass = Profile.pass;
  let target = pass.level + 1;
  for (let l = 1; l <= PASS_MAX; l++) {
    if (Profile.passStatus('free', l) === 'ready' || Profile.passStatus('paid', l) === 'ready') { target = l; break; }
  }
  scroll.scrollLeft = Math.max(0, colX(Math.min(target, PASS_MAX + 1)) - scroll.clientWidth / 2);
}

/** Левая колонка: билет пасса с покупкой и бесплатный билет. */
function sidePanel() {
  const box = node('div', 'bp-side');
  const pass = Profile.pass;

  const paid = node('div', 'bp-ticket bp-ticket--paid');
  paid.append(ticketArt(true), node('b', '', 'AZURE PASS'));
  if (pass.premium) {
    paid.appendChild(node('span', 'bp-active', 'АКТИВИРОВАН'));
  } else {
    const buy = node('button', 'btn btn--gold bp-buy');
    buy.type = 'button';
    buy.append(iconEl('gems', 26), document.createTextNode(String(PASS_PRICE)));
    const short = Profile.gems < PASS_PRICE;
    buy.disabled = short;
    buy.onclick = () => {
      if (!Profile.buyPass()) return;
      Sfx.cheer();
      hooks.onChange?.();
      refreshPassPage();
    };
    paid.append(buy, node('small', '', short ? `Гемов: ${Profile.gems} из ${PASS_PRICE}` : 'Открывает верхнюю ветку и задания пасса'));
  }

  const free = node('div', 'bp-ticket bp-ticket--free');
  free.append(ticketArt(false), node('b', '', 'БЕСПЛАТНО'));

  const ready = Profile.passReady;
  box.append(paid, free);
  if (ready) {
    const all = node('button', 'btn btn--green bp-all', `ЗАБРАТЬ ВСЁ · ${ready}`);
    all.type = 'button';
    all.onclick = () => showGot(Profile.claimAllPass(), true);
    box.appendChild(all);
  }
  return box;
}

/* Билет — жёлтый у пасса, белый у бесплатной ветки, как в жанре: цвет
   сразу говорит, какая строка ленты чья. */
function ticketArt(premium) {
  return canvasOf(120, 70, (ctx) => {
    ctx.translate(60, 35);
    ctx.rotate(-0.1);
    ctx.beginPath();
    ctx.roundRect(-52, -28, 104, 56, 8);
    ctx.fillStyle = premium ? '#ffd23f' : '#eef3f8';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0b1a26';
    ctx.stroke();
    // штрихкод и дырочки — то, по чему билет узнают как билет
    ctx.fillStyle = '#0b1a26';
    for (let i = 0; i < 5; i++) ctx.fillRect(28, -18 + i * 8, 14, 4);
    for (const y of [-10, 10]) { ctx.beginPath(); ctx.arc(14, y, 4.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.translate(-46, -22);
    ctx.scale(0.44, 0.44);
    ICONS.skull(ctx, premium ? '#fff3b0' : '#ffffff');
  });
}

function track() {
  const scroll = node('div', 'bp-scroll');
  const lane = node('div', 'bp-track');
  const pass = Profile.pass;
  lane.style.width = colX(PASS_MAX + 1) + STEP_W / 2 + PAD + 'px';

  /* Полоса уровней: залита до текущего опыта, пропорционально внутри уровня. */
  const bar = node('div', 'bp-bar');
  const fill = node('i');
  const into = pass.level >= PASS_MAX ? 0 : pass.into / pass.need;
  fill.style.width = (pass.level >= PASS_MAX ? colX(PASS_MAX + 1) : PAD + (pass.level + into) * STEP_W) + 'px';
  bar.appendChild(fill);
  lane.appendChild(bar);

  for (let l = 1; l <= PASS_MAX; l++) {
    const stop = node('span', 'bp-stop' + (pass.level >= l ? ' is-reached' : ''), String(l));
    stop.style.left = colX(l) + 'px';
    lane.append(card('paid', l), stop, card('free', l));
  }
  lane.appendChild(bonusCard());

  scroll.appendChild(lane);
  return scroll;
}

/** Клетка ветки на уровне. Готовая к получению — сама кнопка. */
function card(track, level) {
  const status = Profile.passStatus(track, level);
  const items = passRewards(track, level);
  const el = node(status === 'ready' ? 'button' : 'div', `bp-card bp-card--${track} is-${status}`);
  el.style.left = colX(level) + 'px';
  if (status === 'ready') {
    el.type = 'button';
    el.setAttribute('aria-label', `Забрать награду уровня ${level}`);
    el.onclick = () => showGot(Profile.claimPass(track, level));
  }

  const art = node('div', 'bp-art' + (items.length > 1 ? ' is-pair' : ''));
  for (const item of items) art.appendChild(faceOf(item, items.length > 1 ? 44 : 64).art());
  const main = faceOf(items[0]);
  const title = items.length > 1 ? `${main.title} +` : main.title;
  // длинные имена — «БОЛЬШОЙ ЯЩИК», «ПОДМИГНУЛ» — мельче, иначе не влезают в карточку
  el.append(art, node('b', 'bp-amount' + (title.length > 8 ? ' is-long' : ''), title),
    node('small', 'bp-label', items.map((it) => faceOf(it).label).join(' + ')));

  if (status === 'claimed') el.appendChild(node('span', 'tr-check'));
  if (status === 'premium' || (track === 'paid' && !Profile.pass.premium && status === 'locked')) {
    const lock = node('span', 'bp-lock');
    lock.appendChild(iconEl('lock', 24, '#cfe3f2'));
    el.appendChild(lock);
  }
  if (status === 'ready') el.appendChild(node('span', 'bp-claim', 'ЗАБРАТЬ'));
  return el;
}

/** После 50-го уровня: ящик за каждые BONUS_XP. С пассом — большой. */
function bonusCard() {
  const premium = Profile.pass.premium;
  const ready = Profile.bonusReady;
  const el = node(ready ? 'button' : 'div', 'bp-card bp-card--bonus' + (ready ? ' is-ready' : ''));
  el.style.left = colX(PASS_MAX + 1) + 'px';
  const item = bonusBox(premium);
  const art = node('div', 'bp-art');
  art.appendChild(faceOf(item, 64).art());
  el.append(art, node('b', 'bp-amount', ready ? `×${ready}` : 'БОНУС'), node('small', 'bp-label', `КАЖДЫЕ ${BONUS_XP} XP`));
  if (ready) {
    el.type = 'button';
    el.onclick = () => showGot(Profile.claimBonus());
    el.appendChild(node('span', 'bp-claim', 'ЗАБРАТЬ'));
  }
  return el;
}

/**
 * Показать начисленное. Валюты уходят в кошелёк со звуком, как на пути
 * трофеев; украшения и сводка «Забрать всё» — слоем; ящики — экраном открытия.
 * Кошелёк перерисовывается после ящиков, чтобы цифры не выдали содержимое.
 */
function showGot(got, summary = false, screen = 's-pass', refresh = refreshPassPage) {
  if (!got) return;
  const after = () => { hooks.onChange?.(); refresh(); };
  const openAll = () => (got.boxes.length ? openBoxes(got.boxes, after) : after());
  refresh();
  const cosmetic = got.items.some((it) => it.kind === 'pin' || it.kind === 'icon');
  if (!got.items.length || (!cosmetic && !summary)) {
    if (got.items.length) Sfx.cheer();
    if (!got.boxes.length) hooks.onChange?.();
    openAll();
    return;
  }
  Sfx.cheer();
  const grid = node('div', 'bp-got');
  for (const it of got.items) {
    const f = faceOf(it, 64);
    const tile = node('div', 'bp-got-tile');
    tile.append(f.art(), node('b', '', f.title), node('small', '', f.label));
    grid.appendChild(tile);
  }
  if (got.boxes.length) grid.appendChild(node('p', 'bp-got-note', 'Дальше — ящики.'));
  if (!got.boxes.length) hooks.onChange?.();
  layer('ТЫ ПОЛУЧИЛ:', grid, [['ОТЛИЧНО', 'btn--gold', openAll]], screen);
}

/* ---------- страница «Задания» ---------- */

let rerolling = false;

export function refreshQuestsPage({ go, onChange } = {}) {
  const root = document.getElementById('questsContent');
  if (!root) return;
  if (go) hooks.go = go;
  if (onChange) hooks.onChange = onChange;
  Profile.passTick();
  if (!Profile.canReroll) rerolling = false;
  const keep = root.querySelector('.qs-scroll')?.scrollLeft ?? 0;

  root.className = 'bp';
  const main = node('div', 'qs-main');
  main.append(megaColumn(), questStrip());
  root.replaceChildren(header('quests'), main);
  const scroll = root.querySelector('.qs-scroll');
  wireScroll(scroll);
  scroll.scrollLeft = keep;
}

const STAT_ICON = {
  wins: 'versus', matches: 'play', team: 'brawlers', kills: 'skull', damage: 'target',
  heal: 'plus', safe: 'safe', cubes: 'power', trophies: 'trophy',
};

/** Картинка задания: портрет бойца, значок режима или значок того, что считать. */
function questArt(q, size = 56) {
  if (q.hero) {
    const cv = node('canvas');
    drawPortrait(cv, getHero(q.hero), size, size);
    return cv;
  }
  if (q.mode) return iconEl(modeUi(q.mode).icon, size);
  return iconEl(STAT_ICON[q.stat] || 'target', size);
}

function progressBar(q) {
  const bar = node('div', 'qs-progress');
  const fill = node('i');
  fill.style.width = (q.progress / q.goal) * 100 + '%';
  bar.append(fill, node('b', '', `${bigNum(q.progress)} / ${bigNum(q.goal)}`));
  return bar;
}

function xpChip(xp) {
  const chip = node('span', 'qs-xp');
  chip.append(iconEl('xp', 26), node('b', '', String(xp)));
  return chip;
}

function questCard(q) {
  const canSwap = rerolling && !q.done && !q.locked;
  const el = node(canSwap ? 'button' : 'article', 'qs-card' + (q.done ? ' is-done' : '') + (q.locked ? ' is-locked' : '') + (canSwap ? ' is-swap' : ''));
  if (q.pass) el.appendChild(node('span', 'qs-ribbon', 'ТОЛЬКО С AZURE PASS'));
  const body = node('div', 'qs-body');
  body.append(questArt(q), node('p', 'qs-text', questText(q, heroName, modeName)));
  el.append(body, progressBar(q), xpChip(q.xp));
  if (q.done) el.appendChild(node('span', 'tr-check'));
  if (q.locked) {
    const lock = node('span', 'bp-lock');
    lock.appendChild(iconEl('lock', 24, '#cfe3f2'));
    el.appendChild(lock);
  }
  if (canSwap) {
    el.type = 'button';
    el.appendChild(node('span', 'qs-swap', 'СМЕНИТЬ'));
    el.onclick = () => {
      if (!Profile.rerollQuest(q.uid)) return;
      Sfx.tap();
      rerolling = false;
      refreshQuestsPage();
    };
  }
  return el;
}

function columnHead(title, note) {
  const head = node('div', 'qs-head');
  head.append(node('h2', '', title), node('small', '', note));
  return head;
}

/**
 * Ежедневные и сезонные — одна лента: колонки по три задания, дальше
 * листается вправо. Сезонные приходят пачками и копятся, и сетка вниз
 * уводила их под край экрана, а лента вбок растёт, не тесня мега-задание.
 * Выполненные не показываются вовсе: опыт за них уже начислен, а погашенная
 * карточка с галочкой занимала место, нужное живым заданиям.
 */
function questStrip() {
  const scroll = node('div', 'qs-scroll');
  const lane = node('div', 'qs-lane');
  lane.append(dailyGroup(), seasonGroup());
  scroll.appendChild(lane);
  return scroll;
}

function questGrid(list, empty) {
  const grid = node('div', 'qs-grid');
  for (const q of list) grid.appendChild(questCard(q));
  if (!list.length) grid.appendChild(node('p', 'qs-empty', empty));
  return grid;
}

function dailyGroup() {
  const col = node('section', 'qs-group qs-group--daily');
  const now = Date.now();
  const left = timeLeft(nextMidnight(now), now);
  col.append(columnHead('ЕЖЕДНЕВНЫЕ', `Обновятся через ${left}`),
    questGrid(Profile.dailyQuests.filter((q) => !q.done), `Все выполнены. Новые — через ${left}.`));
  return col;
}

function seasonGroup() {
  const col = node('section', 'qs-group qs-group--season');
  const now = Date.now();
  const season = seasonAt(now);
  const nextDay = (Math.floor(season.day / SEASON_EVERY) + 1) * SEASON_EVERY;
  const when = timeLeft(nextMidnight(now) + (nextDay - season.day - 1) * 86400000, now);
  const note = nextDay < season.length ? `Новые через ${when}` : 'Новых до конца сезона не будет';

  const head = columnHead('СЕЗОННЫЕ', note);
  const swap = node('button', 'btn btn--small ' + (rerolling ? 'btn--ghost' : 'btn--gold'), rerolling ? 'ОТМЕНА' : 'СМЕНИТЬ ЗАДАНИЕ');
  swap.type = 'button';
  swap.disabled = !Profile.canReroll;
  swap.title = Profile.canReroll ? 'Одна замена в сутки: ежедневного или сезонного' : 'Замена уже использована сегодня';
  swap.onclick = () => { Sfx.tap(); rerolling = !rerolling; refreshQuestsPage(); };
  head.appendChild(swap);
  col.append(head, questGrid(Profile.seasonQuests.filter((q) => !q.done), `Все выполнены. Новые — через ${when}.`));
  return col;
}

/**
 * Награда звена мега-цепочки одной плиткой: картинка первой вещи и число —
 * сумма у валют, «×10» у ящиков. Одна плитка, а не по плитке на вид:
 * две рядом с опытом вылезали за края карточки.
 */
function rewardTile(list, size = 46, cls = 'qs-reward-tile') {
  const tile = node('span', cls);
  if (!list.length) return tile;
  const f = faceOf(list[0], size);
  tile.append(f.art(), node('b', '', list.length > 1 ? `×${list.length}` : f.title));
  return tile;
}

/** Мега-задание: одно на экран, с выбором условия и наградой сверх опыта. */
function megaColumn() {
  const col = node('section', 'qs-col qs-col--mega');
  const mega = Profile.megaQuest;
  col.appendChild(columnHead('МЕГА-ЗАДАНИЕ', mega.finished ? 'Все выполнены' : `${mega.index + 1} / ${MEGA_COUNT}`));

  const card = node('article', 'qs-mega' + (mega.locked ? ' is-locked' : '') + (mega.ready ? ' is-ready' : ''));
  if (mega.finished) {
    card.append(iconEl('trophy', 90), node('p', 'qs-text', 'Все мега-задания сезона выполнены. Новые — в следующем сезоне.'));
    col.append(card, megaNext(mega.index));
    return col;
  }

  const q = mega.variants[mega.choice];
  if (q?.pass) card.appendChild(node('span', 'qs-ribbon', 'ТОЛЬКО С AZURE PASS'));
  if (q) {
    card.append(questArt(q, 90), node('p', 'qs-text', questText(q, heroName, modeName)), progressBar(q));
  }

  const reward = node('div', 'qs-reward');
  reward.append(xpChip(q?.xp ?? 0), node('span', 'qs-plus', '+'), rewardTile(mega.reward));
  card.appendChild(reward);

  if (mega.locked) {
    const lock = node('span', 'bp-lock');
    lock.appendChild(iconEl('lock', 30, '#cfe3f2'));
    card.appendChild(lock);
  } else if (mega.ready) {
    const claim = node('button', 'btn btn--gold qs-mega-btn', 'ЗАБРАТЬ');
    claim.type = 'button';
    claim.onclick = () => showGot(Profile.claimMega(), false, 's-quests', refreshQuestsPage);
    card.appendChild(claim);
  } else {
    const choose = node('button', 'btn btn--ghost btn--small qs-mega-btn', 'СМЕНИТЬ УСЛОВИЕ');
    choose.type = 'button';
    choose.onclick = () => { Sfx.tap(); openMegaChoice(); };
    card.appendChild(choose);
  }
  col.append(card, megaNext(mega.index));
  return col;
}

const MEGA_PEEK = 3;

/* Что дальше по цепочке: следующие звенья мелкими плитками. Вся плашка —
   кнопка к полной цепочке: ради мегаящиков тринадцатого звена цепочку
   и проходят, и видно это должно быть заранее, а не после двенадцатого. */
function megaNext(index) {
  const box = node('button', 'qs-next');
  box.type = 'button';
  box.setAttribute('aria-label', 'Вся цепочка мега-заданий');
  box.onclick = () => { Sfx.tap(); openMegaChain(); };
  const row = node('span', 'qs-next-row');
  for (let i = index + 1; i < Math.min(MEGA_COUNT, index + 1 + MEGA_PEEK); i++) row.appendChild(chainTile(i, index, 30));
  const title = row.childElementCount ? 'ДАЛЬШЕ' : index >= MEGA_COUNT ? 'ЦЕПОЧКА ПРОЙДЕНА' : 'ПОСЛЕДНЕЕ ЗВЕНО';
  box.append(node('b', 'qs-next-title', title), row, node('small', 'qs-next-all', 'ВСЯ ЦЕПОЧКА ›'));
  return box;
}

/** Звено цепочки: номер, награда, галочка у пройденного, замок у звеньев пасса без пасса. */
function chainTile(i, current, size = 40) {
  const done = i < current;
  const cls = 'qs-link' + (done ? ' is-done' : '') + (i === current ? ' is-current' : '') + (i >= MEGA_FREE ? ' is-pass' : '');
  const tile = node('span', cls);
  tile.append(node('small', 'qs-link-n', String(i + 1)), rewardTile(megaReward(i), size, 'qs-link-reward'));
  if (done) tile.appendChild(node('span', 'tr-check'));
  else if (i >= MEGA_FREE && !Profile.pass.premium) {
    const lock = node('span', 'bp-lock');
    lock.appendChild(iconEl('lock', 18, '#cfe3f2'));
    tile.appendChild(lock);
  }
  return tile;
}

function openMegaChain() {
  const { index } = Profile.megaQuest;
  const box = node('div', 'qs-chain');
  for (let i = 0; i < MEGA_COUNT; i++) box.appendChild(chainTile(i, index));
  box.appendChild(node('p', 'qs-chain-note', `С ${MEGA_FREE + 1}-го звена — только с Azure Pass: условия вдвое длиннее, опыта вдвое больше.`));
  layer('ЦЕПОЧКА МЕГА-ЗАДАНИЙ', box, [['ЗАКРЫТЬ', 'btn--ghost']], 's-quests');
}

/* Три варианта условия. Прогресс у каждого свой: переключение ничего не сбрасывает. */
function openMegaChoice() {
  const mega = Profile.megaQuest;
  const box = node('div', 'qs-choices');
  mega.variants.forEach((q, i) => {
    const b = node('button', 'qs-card qs-choice' + (i === mega.choice ? ' is-chosen' : ''));
    b.type = 'button';
    const body = node('div', 'qs-body');
    body.append(questArt(q), node('p', 'qs-text', questText(q, heroName, modeName)));
    b.append(body, progressBar(q), xpChip(q.xp));
    b.onclick = () => {
      Profile.chooseMega(i);
      Sfx.tap();
      document.querySelector('#s-quests .pf-picker')?.remove();
      refreshQuestsPage();
    };
    box.appendChild(b);
  });
  layer('ВЫБЕРИ УСЛОВИЕ', box, [['ЗАКРЫТЬ', 'btn--ghost']], 's-quests');
}
