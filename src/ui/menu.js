import { storage, featureOn, platform } from '@as/platform/index.js';
import { fullscreenElement, fullscreenSupported, toggleFullscreen } from '@as/ui/fullscreen.js';
import { loadingTransition } from '@as/ui/transition.js';
import { NetLog } from '@as/net/netlog.js';
import { VERSION } from '@as/version.js';
import { HERO_LIST, getHero } from '@as/heroes/index.js';
import { rarityOf, byRarity } from '@as/heroes/rarity.js';
import { drawPortrait } from '@as/ui/portrait.js';
import { drawMapThumb, mapSize } from '@as/ui/mapthumb.js';
import { mapFor, listFor, rotationFor, entry, duplicate, removeMap, saveMap, download, fromText, copyMap } from '@as/ui/maps.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl } from '@as/ui/icons.js';
import { showBackground } from '@as/ui/bg.js';
import { Sfx } from '@as/core/audio.js';
import { makeFriends } from '@as/ui/friends.js';
import { makeTeam } from '@as/ui/team.js';
import { makeChat } from '@as/ui/chat.js';
import { makeMate } from '@as/ui/mate.js';
import { Account } from '@as/net/account.js';
import { buildLobbyPages, LOBBY_SCREENS, refreshProfilePage, refreshPlayerPage, refreshLeaders, refreshBattleLog, canvasOf } from '@as/ui/lobby.js';
import { drawIcon } from '@as/ui/cosmetics.js';
import { refreshTrophyPage, wireScroll } from '@as/ui/road.js';
import { refreshPassPage, refreshQuestsPage } from '@as/ui/pass.js';
import { refreshShopPage } from '@as/ui/shop.js';
import { heroOffer } from '@as/progression/shop.js';
import { refreshInboxPage } from '@as/ui/inbox.js';
import { refreshNewsPage, newsUnread } from '@as/ui/news.js';
import { dueLetters } from '@as/progression/mail.js';
import { questText, bigNum } from '@as/progression/quests.js';
import { unlockStep } from '@as/progression/road.js';
import { openBoxes } from '@as/ui/boxopen.js';
import { makeDaily } from '@as/ui/daily.js';
import { faceOf } from '@as/ui/pass.js';
import { DAILY_XP_CAP, WIN_REWARDS } from '@as/progression/daily.js';
import { streakBonus, rankFill, nextStop, roadProgress } from '@as/progression/trophies.js';
import { MODE_UI, MODE_CARDS, SHOWDOWN_PICK, cardOf, cardName } from '@as/ui/modeui.js';
import { sceneSvg, MODE_ICONS } from '@as/ui/modescenes.js';
import { hubIcon } from '@as/ui/hubicons.js';
import { mapMode } from '@as/world/builtin.js';
import { slotAt, untilNext, pinsStamp } from '@as/world/rotation.js';
import { NET_MODES, AFK } from '@as/net/protocol.js';
import { showResults } from '@as/ui/results.js';
import { rankBadge } from '@as/ui/rankbadge.js';
import { buildResultRank } from '@as/ui/resultrank.js';
import { previews, preview, profilePreview, dropDeadPreviews, frame } from '@as/ui/previews.js';
import { bindHeroCard, openHero, paintHomeStar, powerStrip, paintHeroMastery } from '@as/ui/herocard.js';
import { refreshMasteryPage } from '@as/ui/mastery.js';
import { makeNetRoom } from '@as/ui/netroom.js';
import { makeParty, lobbyHero, heroH } from '@as/ui/party.js';
import { makeAdmin, bindHold, adminAllowed } from '@as/ui/admin.js';
import { openReport } from '@as/ui/report.js';

/**
 * Меню. Экранов несколько, переключаются стопкой: дом → режимы, дом → бойцы →
 * карточка бойца, дом → настройки. Шапка «назад — заголовок — домой» и полоса
 * кошелька собираются здесь, а не повторяются в разметке.
 *
 * Всё, что показывает бойца, рисуется тем же `drawHero`, что и бой; превью
 * карты — сама карта тайлами; иконки — тоже код. Внешних картинок нет нигде.
 */

/* Экран карт стоит в разметке, а не собирается лобби: он живой, с кнопками и
   перерисовкой, а страницы лобби — статический HTML одной строкой. */
const SCREENS = ['home', 'modes', 'maps', 'heroes', 'hero', 'settings', 'controls', 'result', 'search', 'net', 'friends', 'admin',
  ...LOBBY_SCREENS];

const el = {};
const purses = [];
let onPlay = () => {};
let onHome = () => {};
let stack = ['home'];
let drawerOpen = false;
let search = null;
let searchTick = null;
/* Этап, к которому прокрутить ленту пути при следующем заходе: его ставит
   замок на карточке бойца или режима, чтобы было видно, где открывается. */
let roadFocus = null;
// боец, чья страница мастерства открывается; ставит кнопка на экране бойца
let masteryHero = null;
/* Экран комнаты и итог сетевого боя: «ещё раз» ведёт не в поиск
   матча с ботами, а обратно в комнату. */
let netRoom = null;
let party = null;
let mate = null;
let friends = null;
let team = null;
let chat = null;
let admin = null;
let againNet = false;
let daily = null;
/* Ящики за победу дня, которых экран итога ещё не показал: награда уже
   начислена (ящик разыгран при выдаче), осталось открыть. Покинуть итог,
   не посмотрев их, нельзя — `flushDailyBoxes` откроет их по дороге. */
let dailyBoxes = [];

const HOME_W = 1200;
const HOME_H = 675;
/* Ниже этой высоты сцена не ужимается: на совсем вытянутом экране меню
   снова получает поля, а не режет экраны. 540 — это ровно 20:9. */
const MENU_MIN_H = 540;
/* С этой высоты и ниже экраны переходят на сжатую раскладку. */
const SHORT_H = 640;

/* ---------- переключение экранов ---------- */

function show(name, push = true) {
  if (name !== 'home') setDrawer(false);
  if (name !== 'heroes') heroFor = null;
  /* Сидит на выборе своего бойца — друзья в комнате видят это над ним.
     Выбирать бойца другому — не «выбирать бойца». */
  netRoom?.picking((name === 'heroes' && !heroFor) || name === 'hero');
  if (push && stack[stack.length - 1] !== name) stack.push(name);
  for (const id of SCREENS) {
    document.getElementById('s-' + id).classList.toggle('hidden', id !== name);
  }
  showBackground(true);
  Sfx.music('menu');
  paintPurses();
  if (name === 'home') refreshHome();
  /* Сетку бойцов пересобираем на каждый заход: сегодня меняется только рамка
     выбранного, но когда бойцов начнут открывать по ходу игры, открывшийся
     должен появиться сам. */
  if (name === 'heroes') buildHeroes();
  if (name === 'modes') buildModes();
  if (name === 'maps') buildMaps();
  if (name === 'net') netRoom.open();
  if (name === 'friends') friends.open();
  /* Приглашение, пришедшее в бою, ждало меню. */
  team?.shown();
  if (name === 'admin') admin.open();
  if (name === 'settings') buildSettings();
  if (name === 'profile') refreshProfilePage({ preview: profilePreview });
  if (name === 'player') refreshPlayerPage({ preview: profilePreview });
  if (name === 'leaders') refreshLeaders({ go: show });
  if (name === 'trophies') {
    refreshTrophyPage({ open: true, focus: roadFocus, onClaim: paintPurses, openHero });
    roadFocus = null;
  }
  if (name === 'hero') paintHeroMastery();
  if (name === 'mastery') refreshMasteryPage({ open: true, heroId: masteryHero, onClaim: paintPurses });
  if (name === 'battlelog') { refreshBattleLog(); wireGo(); }
  if (name === 'pass') refreshPassPage({ open: true, go: tab, onChange: paintPurses });
  if (name === 'quests') refreshQuestsPage({ go: tab, onChange: paintPurses });
  if (name === 'shop') refreshShopPage({ open: true, onChange: paintPurses });
  if (name === 'inbox') refreshInboxPage({ open: true, onChange: () => { paintPurses(); paintMailBadge(); } });
  if (name === 'news') refreshNewsPage({ go: show, openHero, onRead: paintNewsBadge });
}

/* Вкладки пасса меняют экран на месте, а не кладут его в стопку: «назад»
   из заданий, открытых вкладкой, должен вести туда, откуда пришли в пасс. */
function tab(name) {
  stack[stack.length - 1] = name;
  show(name, false);
}

function back() {
  stack.pop();
  show(stack[stack.length - 1] || 'home', false);
}

function home() {
  netRoom?.solo(false);
  stack = ['home'];
  onHome();
  show('home', false);
}

/* ---------- кошелёк ---------- */

/** Полоса валют — одна и та же на всех экранах. */
function buildPurse(parent) {
  const box = document.createElement('div');
  box.className = 'purse';
  for (const kind of ['coin', 'power', 'gems']) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    /* Очки силы в шапке — банк, а не всё, что есть: у бойцов лежат ещё свои.
       Подсказка говорит это прямо, иначе цифра после ящика «не растёт». */
    if (kind === 'power') chip.title = 'Банк очков силы — на любого бойца';
    if (kind === 'gems') chip.title = 'Гемы — на Azure Pass и в магазине';
    chip.appendChild(iconEl(kind, 22));
    const n = document.createElement('b');
    chip.appendChild(n);
    box.appendChild(chip);
    purses.push({ kind, node: n });
  }
  parent.appendChild(box);
  return box;
}

function paintPurses() {
  for (const p of purses) {
    p.node.textContent = p.kind === 'coin' ? Profile.coins : p.kind === 'gems' ? Profile.gems : Profile.power;
  }
}

/** Шапка собирается из `data-bar`: заголовок из разметки, кнопки одинаковы. */
function buildBars() {
  for (const bar of document.querySelectorAll('[data-bar]')) {
    const left = document.createElement('span');
    left.className = 'bar-side';
    const b = document.createElement('button');
    b.className = 'btn btn--ghost btn--icon';
    b.setAttribute('aria-label', 'Назад');
    b.appendChild(iconEl('back', 24));
    b.onclick = () => { Sfx.tap(); back(); };
    left.appendChild(b);

    const title = document.createElement('h2');
    title.className = 'bar-title';
    title.textContent = bar.dataset.bar;

    const right = document.createElement('span');
    right.className = 'bar-side right';
    buildPurse(right);
    const h = document.createElement('button');
    h.className = 'btn btn--ghost btn--icon';
    h.setAttribute('aria-label', 'Главное меню');
    h.appendChild(iconEl('home', 24));
    h.onclick = () => { Sfx.tap(); home(); };
    right.appendChild(h);

    bar.append(left, title, right);
  }
}

/* ---------- живые превью бойцов ---------- */

/**
 * Кнопки перехода. Любая кнопка с `data-go` ведёт на экран с этим именем,
 * где бы она ни лежала. Вызывается повторно после каждой пересборки страницы:
 * присвоение onclick идемпотентно, и следить за тем, что уже подключено,
 * дешевле не следить.
 */
function wireGo(root = document) {
  for (const b of root.querySelectorAll('[data-go]')) {
    b.onclick = () => { Sfx.tap(); show(b.dataset.go); };
  }
}

/* ---------- бан ---------- */

/* Забаненному игра закрыта целиком — стеной поверх всего, без кнопки
   «закрыть»: бой с ботами тоже игра с этим аккаунтом. Стена снимается
   сама, когда сервер перестанет отказывать (срок вышел или разбанили). */
let banWall = null;
function paintBanWall() {
  const ban = Account.banned;
  if (!ban) { banWall?.remove(); banWall = null; return; }
  if (!banWall) {
    banWall = document.createElement('div');
    banWall.className = 'ban-wall';
    document.body.appendChild(banWall);
  }
  const box = document.createElement('div');
  box.className = 'panel ban-box';
  const title = document.createElement('b');
  title.textContent = 'АККАУНТ ЗАБЛОКИРОВАН';
  const why = document.createElement('p');
  why.textContent = ban.why ? 'Причина: ' + ban.why : 'Причина не указана.';
  const until = document.createElement('p');
  until.textContent = ban.until
    ? 'До ' + new Date(ban.until).toLocaleString('ru-RU', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })
    : 'Навсегда.';
  box.append(title, why, until);
  banWall.replaceChildren(box);
}

/* ---------- аккаунт на другом устройстве ---------- */

/* Аккаунт забрал другой сеанс — другое устройство или другая вкладка.
   Стена, как у бана, но с выходом: «Вернуться» забирает аккаунт обратно
   (Account.reclaim), а там теперь встанет такая же стена. Бой с ботами под
   стеной тоже закрыт: его награда не сохранилась бы.
   Если там идёт бой (Account.waiting), забрать аккаунт нельзя до его конца:
   стена сама стучится раз в WAIT_RETRY и пускает, как только бой кончился.
   Бан важнее — при нём эта стена не нужна. */
const WAIT_RETRY = 5000;
let awayWall = null;
let awayRetry = 0;
let awayState = '';   // что нарисовано: перерисовка — только когда оно сменилось
let reclaiming = false;
async function comeBack(say) {
  if (reclaiming) return;
  reclaiming = true;
  say.textContent = Account.waiting ? say.textContent : 'Забираем аккаунт…';
  const problem = await Account.reclaim();
  reclaiming = false;
  if (problem) { if (!Account.waiting) say.textContent = problem; return; }
  /* Сокет сервер закрыл насовсем — подключиться заново и сказать, что
     аккаунт теперь здесь; человека — на главный экран: бой, шедший под
     стеной, уже не его. */
  netRoom.online();
  netRoom.auth();
  home();
}
function paintAwayWall() {
  const state = !Account.elsewhere || Account.banned ? '' : Account.waiting ? 'wait' : 'away';
  if (state === awayState) return;
  awayState = state;
  clearInterval(awayRetry);
  awayRetry = 0;
  if (!state) { awayWall?.remove(); awayWall = null; return; }
  if (!awayWall) {
    awayWall = document.createElement('div');
    awayWall.className = 'ban-wall';
    document.body.appendChild(awayWall);
  }
  const box = document.createElement('div');
  box.className = 'panel ban-box';
  const title = document.createElement('b');
  const why = document.createElement('p');
  const say = document.createElement('p');
  if (Account.waiting) {
    title.textContent = 'ИДЁТ БОЙ НА ДРУГОМ УСТРОЙСТВЕ';
    why.textContent = 'Этим аккаунтом сейчас играют бой на другом устройстве или в другой вкладке. Зайдём сами, как только он закончится.';
    say.textContent = 'Ждём конца боя…';
    box.append(title, why, say);
    awayRetry = setInterval(() => comeBack(say), WAIT_RETRY);
  } else {
    title.textContent = 'АККАУНТ ОТКРЫТ НА ДРУГОМ УСТРОЙСТВЕ';
    why.textContent = 'Играть можно только с одного устройства и из одной вкладки за раз. Пока ты не вернёшься, прогресс здесь не сохраняется.';
    const back = document.createElement('button');
    back.className = 'btn btn--gold away-back';
    back.textContent = 'ВЕРНУТЬСЯ';
    back.onclick = () => { Sfx.tap(); comeBack(say); };
    box.append(title, why, back, say);
  }
  awayWall.replaceChildren(box);
}

/* ---------- дом ---------- */

let homePreview = null;

function buildHome() {
  el.eventName = document.getElementById('eventName');
  el.eventMap = document.getElementById('eventMap');
  el.eventThumb = document.getElementById('eventThumb');

  for (const b of document.querySelectorAll('[data-icon]')) {
    const size = b.classList.contains('hub-ticket') ? 46
      : b.classList.contains('hub-road-r') ? 50
      : b.classList.contains('hub-item') ? 30
      : b.classList.contains('id-slot') ? 30 : 26;
    b.prepend(iconEl(b.dataset.icon, size));
  }
  for (const b of document.querySelectorAll('[data-hub]')) b.prepend(hubIcon(b.dataset.hub, 62));
  wireGo();
  document.getElementById('homeStreakIcon').appendChild(iconEl('fire', 30));
  daily = makeDaily({ root: document.getElementById('homeDaily') });
  document.getElementById('eventCard').onclick = () => { Sfx.tap(); show('modes'); };
  /* В комнате с друзьями «в бой» — это «я готов»: бой начнёт сервер,
     когда готовы все (server/rooms.js). Нажатое ещё раз — «передумал». */
  document.getElementById('play').onclick = () => {
    const room = netRoom.room;
    if (!room) { start(Profile.mode, Profile.hero); return; }
    Sfx.tap();
    netRoom.ready(!netRoom.mine?.ready);
  };
  /* «Друзья» — экран комнаты: там вход по коду, код крупно и стороны. */
  document.getElementById('homeFriends').onclick = () => { Sfx.tap(); show('friends'); };
  document.getElementById('homeInbox').onclick = () => { Sfx.tap(); show('inbox'); };
  document.getElementById('homeChat').onclick = () => { Sfx.tap(); chat.open(); };


  const training = document.getElementById('training');
  training.onclick = () => { setDrawer(false); start('training', Profile.hero); };
  el.trainLabel = training.querySelector('span');

  buildPurse(document.getElementById('homePurse'));

  const toggle = document.getElementById('menuToggle');
  toggle.appendChild(hubIcon('menu', 34));
  toggle.onclick = () => { Sfx.tap(); setDrawer(!drawerOpen); };
  document.getElementById('drawerScrim').onclick = () => {
    Sfx.tap();
    setDrawer(false, true);
  };
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (drawerOpen) setDrawer(false, true);
    else closeModeLayers();
  });

  resizeStage();
}

/** Боковое меню не занимает место в обычном состоянии и выезжает справа,
 *  когда его явно открыли. */
function setDrawer(open, returnFocus = false) {
  drawerOpen = open;
  const frame = document.getElementById('homeFrame');
  if (!frame) return;
  frame.classList.toggle('drawer-open', open);
  for (const child of frame.children) {
    if (['menuToggle', 'homeDrawer', 'drawerScrim'].includes(child.id)) continue;
    child.inert = open;
  }
  const toggle = document.getElementById('menuToggle');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  document.getElementById('homeDrawer').setAttribute('aria-hidden', String(!open));
  document.getElementById('homeDrawer').inert = !open;
  document.getElementById('drawerScrim').setAttribute('aria-hidden', String(!open));
  if (returnFocus) toggle.focus();
}

/** Вся мета-игра нарисована в тех же логических 1200×675, что и бой. Окно
 *  меняет масштаб сцены целиком, но не разъезжает композицию по сторонам —
 *  и дом, и сетка бойцов, и настройки живут в одном и том же кадре. */
function resizeStage() {
  /* На джойстиках сцена, как и кадр боя (core/camera.js), тянется по ширине
     ценой высоты: телефон вытянут сильнее 16:9, и поля по бокам делали меню
     на четверть мельче, чем позволяет экран. Экраны сцены свёрстаны так,
     чтобы уместиться и в пониженную высоту — до MENU_MIN_H. */
  const fill = !!touchCtl?.get();
  const scale = Math.min(innerWidth / HOME_W, innerHeight / (fill ? MENU_MIN_H : HOME_H));
  const stage = document.getElementById('stage');
  stage.style.setProperty('--ui-scale', scale);
  const h = Math.min(HOME_H, innerHeight / scale);
  stage.style.height = h + 'px';
  stage.style.setProperty('--short-k', h / HOME_H);
  // пониженной сцене экраны перестраиваются сами, по классу (game.css, «Низкая сцена»)
  stage.classList.toggle('short', h < SHORT_H);
}

function refreshHome() {
  const hero = getHero(Profile.hero);
  const canvas = document.getElementById('homeHero');
  /* Боец пересобирается, только если сменился он сам или рост кадра
     (низкая сцена ниже): иначе превью просто продолжает дышать. */
  const skin = Profile.skin(hero.id);
  if (!homePreview || homePreview.dummy.hero !== hero || homePreview.dummy.skinId !== skin || homePreview.h !== heroH()) {
    if (homePreview) previews.splice(previews.indexOf(homePreview), 1);
    homePreview = lobbyHero(canvas, hero, 0, skin);
  }
  /* На плитке профиля — сам игрок: аватарка и имя. */
  document.getElementById('homeBrandName').textContent = Profile.name;
  document.getElementById('homeAvatar').replaceChildren(canvasOf(50, 50, (ctx) => drawIcon(ctx, Profile.avatar, 0, 0, 50)));

  /* Плашка над бойцом: ранг, трофеи и уровень силы. Все три числа меняются
     по ходу игры, и все три видно, не заходя ни в одну вкладку. */
  const heroTrophies = Profile.trophies();
  document.getElementById('homeRank').replaceChildren(rankBadge(Profile.rank(), 40));
  const tro = document.getElementById('homeHeroTrophies');
  tro.replaceChildren(iconEl('trophy', 18), document.createTextNode(String(heroTrophies)));
  tro.style.setProperty('--fill', rankFill(Profile.rank(), heroTrophies));
  document.getElementById('homeLevel').textContent = Profile.level();
  paintHomeStar(hero);

  const total = Profile.totalTrophies;
  const next = nextStop(total);
  document.getElementById('homeTotal').textContent = String(total);
  document.getElementById('homeTrophyCount').textContent = next ? `${total} / ${next}` : String(total);
  document.getElementById('homeTrophyProgress').style.width = roadProgress(total) * 100 + '%';
  /* Число готовых наград на пути: «Забрать» — ручное действие,
     и без этого значка награда могла бы ждать неделями незамеченной. */
  const ready = Profile.roadReady;
  const badge = document.getElementById('homeRoadBadge');
  badge.hidden = !ready;
  badge.textContent = ready;
  document.querySelector('.hub-road').classList.toggle('ready', ready > 0);

  refreshHomePass();
  paintHomeStreak();
  /* Бесплатное в магазине — каждый день, и значок на плитке зовёт за ним:
     незамеченный подарок сгорает в полночь. */
  Profile.shopTick();
  document.getElementById('homeShopBadge').hidden = !Profile.shopFree;
  paintMailBadge();
  paintNewsBadge();
  /* На плитке бойцов — сколько из них можно прокачать прямо сейчас: монеты
     и очки копятся между заходами, и повод зайти должен быть виден снаружи. */
  const upgradable = HERO_LIST.filter((h) => Profile.canUpgrade(h.id)).length;
  const heroes = document.getElementById('homeHeroesBadge');
  heroes.hidden = !upgradable;
  heroes.textContent = upgradable;

  /* В комнате режим общий, и карта — та, что сейчас в ротации: её возьмёт
     сервер. Своя из редактора в комнату не идёт — её у друзей нет. */
  const room = netRoom.room;
  const mode = room ? room.mode : Profile.mode;
  const ui = MODE_UI[mode] || MODE_UI.gems;
  const map = room ? rotationFor(mode).map : mapFor(mode);
  el.eventName.textContent = ui.name;
  el.eventMap.textContent = map ? map.name : '';
  const card = cardOf(mode);
  el.eventThumb.innerHTML = sceneSvg(card.id) + `<span class="hub-thumb-icon">${MODE_ICONS[mode === 'duo' ? 'duo' : card.id]}</span>`;

  el.trainLabel.textContent = Profile.seenTraining ? 'ПОЛИГОН' : 'ОБУЧЕНИЕ';

  // боец или его прокачка могли смениться, пока человек был на других экранах
  netRoom.sync();
  paintParty();
}

/* Письма, которых ещё ни прочли, ни забрали: награда в почте ждёт нажатия
   так же, как этап пути, и без числа на плитке её бы не нашли. */
function paintMailBadge() {
  const n = Profile.mailWaiting;
  const badge = document.getElementById('homeInboxBadge');
  badge.hidden = !n;
  badge.textContent = n;
}

/* Статьи, которых на этом устройстве ещё не открывали (ui/news.js). */
function paintNewsBadge() {
  const n = newsUnread();
  const badge = document.getElementById('homeNewsBadge');
  badge.hidden = !n;
  badge.textContent = n;
}

/**
 * Положить в почту то, что игроку теперь положено (progression/mail.js).
 * Только после того, как сервер в этом сеансе подтвердил копию: письмо —
 * правка профиля, и сделанная до ответа сервера она пометила бы копию
 * устройства свежее серверной (net/account.js), а там письмо, может быть,
 * уже забрано на другом устройстве.
 */
function deliverMail() {
  /* Без сети копии на сервере нет, и сверять письмо не с чем: письма
     «с обновлением» (progression/mail.js) приходят сразу. */
  if (featureOn('net') && !Account.syncedAt) return;
  if (!Profile.deliverMail(dueLetters({ login: Account.login, platform: platform.id }))) return;
  paintMailBadge();
  if (!document.getElementById('s-inbox').classList.contains('hidden')) refreshInboxPage();
}

/**
 * Комната на главном экране: друзья по бокам, своё «готов» над своим
 * бойцом и надпись на кнопке боя. Зовётся на каждую перемену комнаты
 * (ui/netroom.js), и потому своего бойца не пересобирает.
 */
function paintParty() {
  party.paint();
  const room = netRoom.room;
  const ready = !!netRoom.mine?.ready;
  const play = document.getElementById('play');
  play.textContent = !room ? 'В БОЙ' : room.playing ? 'ИДЁТ БОЙ' : ready ? 'ОТМЕНА' : 'В БОЙ';
  play.disabled = !!room?.playing;
  play.classList.toggle('btn--gold', !ready);
  play.classList.toggle('btn--red', !!room && ready);
}

/* Комната поменялась: главный экран перекрашивается, если он на виду,
   а режим на карточке события — вслед за комнатой. */
function netChanged() {
  const room = netRoom?.room;
  if (netFlow && !room?.searching && !room?.playing) netUnsearch();
  team?.roomChanged();
  chat?.changed();
  if (!party) return;
  if (document.getElementById('s-home').classList.contains('hidden')) return;
  const mode = room ? room.mode : Profile.mode;
  if (el.eventName.textContent !== (MODE_UI[mode] || MODE_UI.gems).name) { refreshHome(); return; }
  paintParty();
}

/**
 * Серия побед выбранного бойца — полоской над кнопкой боя: это то, что
 * решается прямо сейчас, следующим матчем. Бонус подписан тем, что даст
 * следующая победа, а не текущая серия: «+4» после четырёх побед подряд
 * обещал бы на трофей меньше, чем начислят.
 */
function paintHomeStreak() {
  const n = Profile.streak();
  const box = document.getElementById('homeStreak');
  box.classList.toggle('hot', n >= 2);
  const tip = n
    ? `Серия побед: ${n}. Следующая победа даст +${streakBonus(n + 1)} к трофеям сверху`
    : 'Серии нет. Со второй победы подряд к трофеям идёт прибавка';
  box.setAttribute('aria-label', tip);
  document.getElementById('homeStreakTip').textContent = tip;
  document.getElementById('homeStreakCount').textContent = String(n);
  daily.paint();
}

const questName = (q) => questText(q, (id) => getHero(id).name, (id) => (MODE_UI[id] || MODE_UI.gems).name);

/** Карточка пасса на главном экране: уровень и опыт до следующего. */
function refreshHomePass() {
  Profile.passTick();
  const pass = Profile.pass;
  document.getElementById('homePassProgress').style.width = (pass.into / pass.need) * 100 + '%';
  document.getElementById('homePassXp').textContent = `${pass.into} / ${pass.need}`;
  document.getElementById('homePassLevel').textContent = pass.level;
  const ready = Profile.passReady;
  const badge = document.getElementById('homePassBadge');
  badge.hidden = !ready;
  badge.textContent = ready;
  document.querySelector('.hub-pass').classList.toggle('ready', ready > 0);
}

/* ---------- выбор режима ---------- */

/** Открыть путь трофеев на этапе, где открывается `step`. */
function openRoad(step) {
  roadFocus = step?.at ?? null;
  show('trophies');
}

/** Открыть мастерство бойца: кнопка на его экране. */
function openMastery(heroId) {
  masteryHero = heroId;
  show('mastery');
}

/* Бирка на закрытой карточке: не просто замок, а где его снимают. Без числа
   закрытая карточка читается как «недоступно навсегда». */
function lockTag(step, heroId) {
  const lock = document.createElement('span');
  lock.className = 'lock lock--road';
  lock.appendChild(iconEl('lock', 44, '#cfe3f2'));
  const text = document.createElement('b');
  /* Без этапа — значит, боец из ящиков; такого можно и купить, и цена
     на бирке говорит об этом раньше, чем игрок откроет его экран. */
  const offer = !step && heroOffer(heroId);
  if (step) text.append(iconEl('trophy', 18), document.createTextNode(String(step.at)));
  else if (offer) text.append(iconEl('gems', 18), document.createTextNode(String(offer.price.gems)));
  else text.append(iconEl('box', 18), document.createTextNode('ЯЩИКИ'));
  lock.appendChild(text);
  return lock;
}

/**
 * Можно ли играть режим сейчас. В комнате с друзьями режим общий: путь
 * трофеев его не запирает — новичок, которого позвали в Ограбление, должен
 * в него попасть, — зато режим, который по сети не играется, закрыт.
 */
function modeState(id) {
  const room = netRoom?.room;
  const open = !!room || Profile.modeOpen(id);
  const offline = !!room && !NET_MODES.includes(id);
  return { open, offline, ok: open && !offline };
}

const currentMode = () => (netRoom?.room ? netRoom.room.mode : Profile.mode);

/* Карта карточки: в комнате — из ротации, её возьмёт сервер; одному —
   выбранная в редакторе карт, а без выбора та же ротация. */
function mapOfMode(id) {
  return netRoom?.room ? rotationFor(id).map : mapFor(id);
}

/* Что будет после смены. Своя карта, выбранная для игры с ботами, со сменой
   не уходит — так и пишем, а не обещаем чужую. */
function nextOfMode(id) {
  if (!netRoom?.room && mapFor(id) !== rotationFor(id).map) return 'Своя карта: смена её не трогает';
  return 'Следующая карта: ' + rotationFor(id, Date.now() + untilNext(Date.now())).map.name;
}

const rotationText = () => 'Новые карты через ' + clock(untilNext(Date.now()));

/* 1:05:09 — часы без ведущего нуля, как на таймерах магазина и пасса. */
function clock(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/* Раз в секунду: отсчёт на экране режимов, а в миг смены — новые карты
   и там, и на главном экране. Без этого карточка события показывала бы
   прошлую карту, а бой начался бы на новой. Карту, назначенную админом
   (pinsStamp), ловим тем же тиком: она приходит с откликом сервера. */
const rotationKey = (now) => slotAt(now) + '|' + pinsStamp();
let rotationSlot = rotationKey(Date.now());
function tickRotation() {
  const now = Date.now();
  const onModes = !document.getElementById('s-modes').classList.contains('hidden');
  if (onModes) document.getElementById('modeTime').textContent = rotationText();
  if (rotationKey(now) === rotationSlot) return;
  rotationSlot = rotationKey(now);
  if (onModes) buildModes();
  if (!document.getElementById('s-home').classList.contains('hidden')) refreshHome();
}

function pickMode(id) {
  Sfx.tap();
  // свой режим для игры с ботами — только открытый
  if (Profile.modeOpen(id)) Profile.mode = id;
  netRoom.mode(id);
  home();
}

/* Что делает нажатие на карточку: столкновение сперва спрашивает состав. */
function chooseCard(card) {
  if (card.modes.length > 1) { Sfx.tap(); openShowdownPick(card); return; }
  pickMode(card.modes[0]);
}

/** Почему карточку нельзя выбрать — или null, если можно. */
function cardLock(card) {
  const states = card.modes.map(modeState);
  if (states.some((s) => s.ok)) return null;
  if (states.some((s) => s.open)) return { text: 'Только одному', step: null };
  return { text: null, step: unlockStep('mode', card.modes[0]) };
}

function lockPlate(lock) {
  const plate = document.createElement('span');
  plate.className = 'mc-lock';
  plate.appendChild(iconEl('lock', 24));
  const text = document.createElement('span');
  if (lock.step) text.textContent = `${lock.step.at} трофеев`;
  else text.textContent = lock.text;
  plate.appendChild(text);
  return plate;
}

/* Пересобирается на каждый заход: режим мог открыться на пути трофеев. */
function buildModes() {
  closeModeLayers();
  const grid = document.getElementById('modeGrid');
  grid.replaceChildren();
  const current = cardOf(currentMode());
  for (const card of MODE_CARDS) {
    const lock = cardLock(card);
    const map = mapOfMode(card.modes[0]);
    /* Карточка и кнопка «i» — соседи, а не вложены: кнопка в кнопке
       недопустима, и «i» не должна выбирать режим. */
    const cell = document.createElement('div');
    cell.className = 'mc-cell' + (card === current ? ' sel' : '') + (lock ? ' locked' : '');
    cell.dataset.id = card.id;
    const b = document.createElement('button');
    b.className = 'mc-card';
    b.style.setProperty('--c', card.head[0]);
    b.style.setProperty('--cd', card.head[1]);
    b.innerHTML = `<span class="mc-strip"><span class="mc-fmt"></span></span>
      <span class="mc-head"><span class="mc-icon">${MODE_ICONS[card.id]}</span><span class="mc-txt"><b></b><small></small></span></span>
      <span class="mc-scene">${sceneSvg(card.id)}</span>`;
    b.querySelector('.mc-fmt').textContent = card.fmt;
    b.querySelector('.mc-txt b').textContent = cardName(card);
    b.querySelector('.mc-txt small').textContent = map ? map.name : '';
    if (lock) b.querySelector('.mc-scene').appendChild(lockPlate(lock));
    b.onclick = () => {
      if (!lock) { chooseCard(card); return; }
      // замок пути ведёт к этапу, где он снимается
      if (lock.step) { Sfx.tap(); openRoad(lock.step); }
    };

    const tag = document.createElement('span');
    tag.className = 'mc-picked';
    tag.textContent = 'ВЫБРАН';
    const info = document.createElement('button');
    info.className = 'mc-info';
    info.textContent = 'i';
    info.setAttribute('aria-label', 'О режиме: ' + cardName(card));
    info.onclick = () => { Sfx.tap(); openModeInfo(card); };
    cell.append(b, tag, info);
    grid.appendChild(cell);
  }
  /* Выбранный режим — на виду, даже когда он в хвосте ленты. Прокручиваем
     саму ленту, а не scrollIntoView: тот двигал бы и масштабированную сцену. */
  const sel = grid.querySelector('.mc-cell.sel');
  const scroll = document.getElementById('modeScroll');
  if (sel && sel.offsetLeft + sel.offsetWidth > scroll.scrollLeft + scroll.clientWidth) {
    scroll.scrollLeft = sel.offsetLeft + sel.offsetWidth - scroll.clientWidth + 26;
  }
  document.getElementById('modeTime').textContent = rotationText();
  paintModeDots();
}

/* Точки страниц и туман: сколько экранов в ленте и на каком мы. Считается
   по прокрутке, а не по числу карточек, — ширина окна у всех своя. */
function paintModeDots() {
  const scroll = document.getElementById('modeScroll');
  const dots = document.getElementById('modeDots');
  const span = scroll.scrollWidth - scroll.clientWidth;
  const pages = span > 4 ? Math.ceil(scroll.scrollWidth / scroll.clientWidth) : 1;
  const at = pages > 1 ? Math.min(pages - 1, Math.round((scroll.scrollLeft / span) * (pages - 1))) : 0;
  if (dots.children.length !== pages) {
    dots.replaceChildren(...Array.from({ length: pages }, () => document.createElement('i')));
  }
  [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
  dots.hidden = pages < 2;
  document.getElementById('modeFade').classList.toggle('gone', span - scroll.scrollLeft < 8);
}

function closeModeLayers() {
  for (const id of ['modeInfo', 'modePick']) document.getElementById(id).hidden = true;
}

/* Слой поверх сетки: затемнение, окно с крестиком. Щелчок мимо окна
   закрывает — как у выбора в профиле. */
function modeLayer(id, cls, title) {
  const layer = document.getElementById(id);
  const box = document.createElement('div');
  box.className = 'mc-box ' + cls;
  const bar = document.createElement('div');
  bar.className = 'mc-box-bar';
  bar.textContent = title;
  const close = document.createElement('button');
  close.className = 'mc-close';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Закрыть');
  close.onclick = () => { Sfx.tap(); layer.hidden = true; };
  box.append(bar, close);
  layer.replaceChildren(box);
  layer.onclick = (e) => { if (e.target === layer) layer.hidden = true; };
  layer.hidden = false;
  return box;
}

/**
 * Окно «О режиме»: настоящая карта слева — по ней видно форму арены, —
 * справа значок, карта, формат и правила. Карта рисуется той же
 * drawMapThumb, что и превью на экране карт.
 */
function openModeInfo(card) {
  closeModeLayers();
  const box = modeLayer('modeInfo', 'mc-info-box', 'О РЕЖИМЕ');
  const lock = cardLock(card);
  const map = mapOfMode(card.modes[0]);

  const body = document.createElement('div');
  body.className = 'mc-info-body';
  const left = document.createElement('div');
  left.className = 'mc-info-map';
  if (map) {
    const short = document.getElementById('stage').classList.contains('short');
    const k = Math.min((short ? 250 : 320) / map.w, (short ? 290 : 380) / map.h);
    const w = Math.round(map.w * k), h = Math.round(map.h * k);
    left.appendChild(canvasOf(w, h, (ctx) => drawMapThumb(ctx, map, w, h, 0)));
  }
  const right = document.createElement('div');
  right.className = 'mc-info-txt';
  right.innerHTML = `<div class="mc-info-head"><span class="mc-info-icon">${MODE_ICONS[card.id]}</span><b></b></div>
    <div class="mc-info-map-name"></div><div class="mc-info-next"></div><div class="mc-info-fmt"></div><p></p>`;
  right.querySelector('b').textContent = cardName(card);
  right.querySelector('.mc-info-map-name').textContent = map ? map.name : '';
  right.querySelector('.mc-info-next').textContent = nextOfMode(card.modes[0]);
  right.querySelector('.mc-info-fmt').textContent = card.fmt;
  right.querySelector('p').textContent = card.rules;

  const pick = document.createElement('button');
  const chosen = cardOf(currentMode()) === card;
  pick.className = 'btn mc-info-pick' + (chosen ? ' btn--gold' : '');
  pick.textContent = lock ? (lock.step ? `${lock.step.at} ТРОФЕЕВ` : lock.text.toUpperCase()) : chosen ? '✓ ВЫБРАН' : '✓ ВЫБРАТЬ';
  pick.disabled = !!lock && !lock.step;
  pick.onclick = () => {
    if (!lock) { closeModeLayers(); chooseCard(card); return; }
    if (lock.step) { Sfx.tap(); openRoad(lock.step); }
  };
  body.append(left, right, pick);
  box.appendChild(body);
}

/** Выбор состава внутри столкновения: одиночное или парное. */
function openShowdownPick(card) {
  closeModeLayers();
  const box = modeLayer('modePick', 'mc-pick-box', cardName(card));
  box.style.setProperty('--c', card.head[0]);
  box.style.setProperty('--cd', card.head[1]);
  const row = document.createElement('div');
  row.className = 'mc-pick-row';
  const current = currentMode();
  for (const opt of SHOWDOWN_PICK) {
    const state = modeState(opt.id);
    const b = document.createElement('button');
    b.className = 'mc-pick' + (opt.id === current ? ' sel' : '') + (state.ok ? '' : ' locked');
    b.innerHTML = `<span class="mc-pick-scene">${sceneSvg(card.id)}<span class="mc-pick-icon">${MODE_ICONS[opt.icon]}</span></span>
      <span class="mc-pick-txt"><b></b><small></small></span>`;
    b.querySelector('b').textContent = opt.name;
    b.querySelector('small').textContent = state.ok ? opt.text : state.offline ? 'Только одному' : `Открывается на ${unlockStep('mode', opt.id)?.at} трофеях`;
    b.onclick = () => {
      if (state.ok) { closeModeLayers(); pickMode(opt.id); return; }
      const step = !state.open && unlockStep('mode', opt.id);
      if (step) { Sfx.tap(); openRoad(step); }
    };
    row.appendChild(b);
  }
  box.appendChild(row);
}

/* ---------- карты ---------- */

/**
 * На чём играется режим. Экран один на все режимы, потому что карта — свойство
 * режима, а не отдельная сущность меню: сверху вкладки режимов, ниже — арены,
 * которые этому режиму годятся. Встроенные отсюда не правятся никогда: на них
 * держатся эталоны тестов, и их копия — единственный способ что-то поменять.
 */
let mapTab = '';

function buildMaps() {
  mapTab = mapTab || mapMode(Profile.mode);
  buildMapTabs();
  buildMapGrid();
}

function buildMapTabs() {
  const box = document.getElementById('mapTabs');
  box.innerHTML = '';
  for (const id of Object.keys(MODE_UI)) {
    // парное столкновение играет на картах одиночного: вкладка у них одна
    if (mapMode(id) !== id) continue;
    const b = document.createElement('button');
    b.className = 'tab' + (id === mapTab ? ' sel' : '');
    b.style.setProperty('--c', MODE_UI[id].color);
    b.appendChild(iconEl(MODE_UI[id].icon, 22));
    const t = document.createElement('span');
    t.textContent = MODE_UI[id].name;
    b.appendChild(t);
    b.onclick = () => { Sfx.tap(); mapTab = id; buildMaps(); };
    box.appendChild(b);
  }
}

function buildMapGrid() {
  const tools = document.getElementById('mapTools');
  tools.innerHTML = '';
  const make = document.createElement('button');
  make.className = 'btn btn--green';
  make.textContent = 'НОВАЯ КАРТА';
  make.onclick = async () => {
    Sfx.tap();
    const { presetFor, blankMap } = await import('@as/ui/editor/presets.js');
    const preset = presetFor(mapTab);
    openEditorWith(blankMap(preset, 'Новая арена'), { mode: mapTab });
  };
  tools.appendChild(make);
  tools.appendChild(fileButton());

  const grid = document.getElementById('mapGrid');
  grid.innerHTML = '';
  /* В профиле может остаться id карты, которой больше нет, — встроенную убрали
     из игры. Бой тогда идёт по ротации, и подсвечивать надо её. */
  const chosen = entry(Profile.mapId(mapTab))?.id || '';
  grid.appendChild(rotationCard(chosen === ''));
  for (const rec of listFor(mapTab)) grid.appendChild(mapCard(rec, chosen));
}

/* «По ротации» — первым и выбрано, пока человек сам не взял карту: тогда
   бой с ботами идёт на той же карте, что и комнаты (world/rotation.js).
   Выбрать карту можно, но вернуться к ротации тоже должно быть куда. */
function rotationCard(sel) {
  const rec = rotationFor(mapTab);
  const card = document.createElement('div');
  card.className = 'mode-card mode-card--pick' + (sel ? ' sel' : '');
  const head = document.createElement('span');
  head.className = 'mode-head';
  head.style.setProperty('--c', '#b8860b');
  head.appendChild(iconEl('clock', 30));
  const txt = document.createElement('span');
  txt.innerHTML = '<span class="mode-title">По ротации</span><span class="mode-map"></span>';
  txt.querySelector('.mode-map').textContent = `сейчас ${rec.map.name} · ещё ${clock(untilNext(Date.now()))}`;
  head.appendChild(txt);
  const thumb = document.createElement('canvas');
  thumb.className = 'mode-thumb';
  thumb.width = 640; thumb.height = 380;
  drawMapThumb(thumb.getContext('2d'), rec.map, 640, 380, 10);
  card.append(head, thumb);
  card.onclick = () => {
    Sfx.tap();
    Profile.setMapId(mapTab, '');
    buildMapGrid();
  };
  return card;
}

function mapCard(rec, chosen) {
  const card = document.createElement('div');
  card.className = 'mode-card mode-card--pick' + (rec.id === chosen ? ' sel' : '');

  const head = document.createElement('span');
  head.className = 'mode-head';
  head.style.setProperty('--c', rec.builtin ? '#2b5f86' : '#6a3f9e');
  head.appendChild(iconEl('map', 30));
  const txt = document.createElement('span');
  txt.innerHTML = '<span class="mode-title"></span><span class="mode-map"></span>';
  txt.querySelector('.mode-title').textContent = rec.map.name;
  txt.querySelector('.mode-map').textContent =
    (rec.builtin ? 'встроенная · ' : 'своя · ') + mapSize(rec.map);
  head.appendChild(txt);

  const thumb = document.createElement('canvas');
  thumb.className = 'mode-thumb';
  thumb.width = 640; thumb.height = 380;
  drawMapThumb(thumb.getContext('2d'), rec.map, 640, 380, 10);

  const acts = document.createElement('span');
  acts.className = 'mode-acts';
  acts.appendChild(smallBtn('КОПИЯ', () => {
    const copy = duplicate(rec.id, rec.map.name + ' (копия)');
    if (copy) { copy.mode = copy.mode || mapTab; buildMaps(); }
  }));
  acts.appendChild(smallBtn('ФАЙЛ', () => download(rec.map, rec.mode || mapTab)));
  /* Встроенную правим копией: файлы репозитория из игры не меняются, на них
     держатся эталоны тестов. Человеку это видно по имени — оно уже с пометкой. */
  acts.appendChild(smallBtn('ПРАВИТЬ', () => {
    const own = !rec.builtin;
    openEditorWith(copyMap(rec.map, own ? null : rec.map.name + ' (копия)'),
      { id: own ? rec.id : '', mode: rec.mode || mapTab });
  }));
  if (!rec.builtin) {
    acts.appendChild(smallBtn('УДАЛИТЬ', () => { removeMap(rec.id); buildMaps(); }, 'btn--danger'));
  }

  card.append(head, thumb, acts);
  card.onclick = () => {
    Sfx.tap();
    Profile.setMapId(mapTab, rec.id);
    buildMapGrid();
  };
  return card;
}

/**
 * Редактор грузится по требованию: игрок, который в него не заходит, не платит
 * за него ни байтом. Меню при этом уходит целиком — редактору нужен весь экран.
 */
async function openEditorWith(map, opts) {
  const { openEditor } = await import('@as/ui/editor/index.js');
  for (const id of SCREENS) document.getElementById('s-' + id).classList.add('hidden');
  showBackground(false);
  openEditor({
    ...opts, map,
    onExit: () => { showBackground(true); show('maps', false); },
    /* Прогон: карта уходит в матч копией, чтобы сломанные в бою ящики и
       снесённые стены не оказались в том, что человек потом сохранит. */
    onTest: ({ map: play, mode, watch, onEnd }) => {
      Sfx.music('battle');
      onPlay(mode || 'showdown', Profile.hero, { map: play, watch, onEnd });
    },
  });
}

/** Кнопка внутри карточки: свой клик не должен считаться выбором карты. */
function smallBtn(label, act, extra = '') {
  const b = document.createElement('button');
  b.className = 'btn btn--ghost btn--small ' + extra;
  b.textContent = label;
  b.onclick = (e) => { e.stopPropagation(); Sfx.tap(); act(); };
  return b;
}

/** Приём карты файлом. Скрытый input, потому что штатный вид его невыносим. */
function fileButton() {
  const wrap = document.createElement('label');
  wrap.className = 'btn btn--ghost';
  wrap.textContent = 'ЗАГРУЗИТЬ ФАЙЛ';
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.hidden = true;
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    try {
      const map = fromText(await file.text());
      saveMap(map, { mode: map.mode || mapTab });
      buildMaps();
    } catch (e) {
      wrap.textContent = 'НЕ ВЫШЛО: ' + e.message;
      setTimeout(() => { wrap.textContent = 'ЗАГРУЗИТЬ ФАЙЛ'; }, 2500);
    }
    inp.value = '';
  };
  wrap.appendChild(inp);
  return wrap;
}

/* ---------- сетка бойцов ---------- */

/* Порядок сетки. По умолчанию — по возрастанию редкости, а не по порядку
   реестра: так она читается как лестница сложности — первый ряд начинают,
   последний осваивают. С дюжиной бойцов этого мало: «кого качать» и «кем
   я играю» ищутся по трофеям и уровню, и листать ради этого всю лестницу
   неудобно. В трофеях и уровне закрытые идут в конце: у них оба числа
   нулевые, и вперемешку с открытыми они только мешали бы. Равные — по
   редкости, чтобы порядок не прыгал от перерисовки к перерисовке.
   Выбор помнится в браузере, а не в профиле: это удобство экрана. */
const HERO_SORTS = [
  { id: 'rarity', name: 'РЕДКОСТЬ', icon: 'star', key: () => 0, asc: 'от обычных к редким', desc: 'от редких к обычным' },
  { id: 'trophies', name: 'ТРОФЕИ', icon: 'trophy', key: (h, v) => v.trophies(h.id), asc: 'меньше трофеев сверху', desc: 'больше трофеев сверху' },
  { id: 'level', name: 'УРОВЕНЬ', icon: 'power', key: (h, v) => v.level(h.id) * 1e6 + v.power(h.id), asc: 'ниже уровень сверху', desc: 'выше уровень сверху' },
];
/* Куда сортировка идёт сначала: лестница редкости — вверх, числа — от больших.
   Повторное нажатие на ту же вкладку переворачивает порядок; без стрелки
   и подписи было не понять ни куда смотрит список, ни что нажатие что-то меняет. */
const SORT_DEFAULT = { rarity: 'asc', trophies: 'desc', level: 'desc' };

/* Сетка бойцов открыта, чтобы предложить бойца другому человеку из комнаты:
   {p — он, heroes — его бойцы {id: [трофеи, уровень]}}. В ней те же карточки
   и те же сортировки, но числа — его, а закрытые у него бойцы не показаны:
   предложить то, чего у человека нет, нельзя. null — обычная сетка. */
let heroFor = null;

/* Чьими числами рисуется сетка: своими или того, кому предлагают. */
const ownView = {
  unlocked: (id) => Profile.unlocked(id),
  trophies: (id) => Profile.trophies(id),
  level: (id) => Profile.level(id),
  power: (id) => Profile.heroPower(id),
};
const offerView = (heroes) => ({
  unlocked: (id) => id in heroes,
  trophies: (id) => heroes[id]?.[0] ?? 0,
  level: (id) => heroes[id]?.[1] ?? 1,
  power: () => 0,
});
const SORT_KEY = 'azurestars.heroSort';
const SORT_DIR_KEY = 'azurestars.heroSortDir';
let heroSort = (() => {
  try { return HERO_SORTS.find((s) => s.id === storage.getItem(SORT_KEY))?.id || 'rarity'; } catch { return 'rarity'; }
})();
let heroDir = (() => {
  try { return storage.getItem(SORT_DIR_KEY) === 'flip'; } catch { return false; }
})();
/** Порядок текущей сортировки: 'asc' или 'desc' с учётом переворота. */
const sortDir = () => {
  const d = SORT_DEFAULT[heroSort];
  return heroDir ? (d === 'asc' ? 'desc' : 'asc') : d;
};

function sortedHeroes(view) {
  const list = byRarity(HERO_LIST);
  const sign = sortDir() === 'asc' ? 1 : -1;
  if (heroSort === 'rarity') return sign > 0 ? list : list.reverse();
  const key = HERO_SORTS.find((s) => s.id === heroSort).key;
  const at = new Map(list.map((h, i) => [h.id, i]));
  const open = (h) => (view.unlocked(h.id) ? 1 : 0);
  return list.sort((a, b) => open(b) - open(a) || sign * (key(a, view) - key(b, view)) || at.get(a.id) - at.get(b.id));
}

function buildHeroSort() {
  const box = document.getElementById('heroSort');
  box.replaceChildren();
  const cur = HERO_SORTS.find((s) => s.id === heroSort);
  const note = document.createElement('span');
  note.className = 'sort-note';
  note.textContent = 'Порядок: ' + cur[sortDir()];
  box.appendChild(note);
  for (const s of HERO_SORTS) {
    const b = document.createElement('button');
    b.type = 'button';
    const on = s.id === heroSort;
    b.className = 'tab' + (on ? ' sel' : '');
    b.setAttribute('aria-pressed', String(on));
    b.appendChild(iconEl(s.icon, 20, on ? '#3a2b00' : '#ffffff'));
    const t = document.createElement('span');
    t.textContent = s.name;
    b.appendChild(t);
    if (on) {
      /* Стрелка вниз — «по убыванию», вверх — «по возрастанию». */
      b.appendChild(iconEl(sortDir() === 'desc' ? 'down' : 'up', 18, '#3a2b00'));
      b.setAttribute('aria-label', `${s.name}: ${cur[sortDir()]}. Нажмите, чтобы перевернуть`);
    }
    b.onclick = () => {
      Sfx.tap();
      if (on) {
        heroDir = !heroDir;
        try { storage.setItem(SORT_DIR_KEY, heroDir ? 'flip' : ''); } catch { /* приватный режим */ }
      } else {
        heroSort = s.id;
        heroDir = false;
        try { storage.setItem(SORT_KEY, s.id); storage.setItem(SORT_DIR_KEY, ''); } catch { /* приватный режим */ }
      }
      buildHeroes();
    };
    box.appendChild(b);
  }
}

function buildHeroes() {
  const grid = document.getElementById('heroGrid');
  grid.innerHTML = '';
  dropDeadPreviews();
  buildHeroSort();
  const view = heroFor ? offerView(heroFor.heroes) : ownView;
  document.querySelector('#s-heroes .bar-title').textContent = heroFor ? 'Предложить бойца: ' + heroFor.p.name : 'Бойцы';
  for (const hero of sortedHeroes(view)) {
    const open = view.unlocked(hero.id);
    if (heroFor && !open) continue;
    const card = document.createElement('button');
    card.className = 'hero-card' + (!heroFor && hero.id === Profile.hero ? ' sel' : '') + (open ? '' : ' locked');
    card.dataset.id = hero.id;
    card.style.setProperty('--rc', rarityOf(hero).color);

    /* Портрет и корешок — одной строкой: канва своего размера, корешок
       забирает остаток ширины карточки. Зачем он там — styles/game.css. */
    const art = document.createElement('span');
    art.className = 'hero-art';
    const cv = document.createElement('canvas');
    art.appendChild(cv);
    const spine = document.createElement('span');
    spine.className = 'hero-spine';
    art.appendChild(spine);
    card.appendChild(art);

    const plate = document.createElement('span');
    plate.className = 'hero-plate';
    plate.innerHTML = '<b></b><span></span>';
    plate.querySelector('b').textContent = hero.name;
    plate.querySelector('span').textContent = hero.cls;
    card.appendChild(plate);
    /* У закрытого бойца ни трофеев, ни уровня, ни силы быть не может — три
       нуля на затемнённой карточке были шумом. Остаётся одна бирка: что
       нужно, чтобы открыть (lockTag ниже). */
    if (open) {
      const trophy = document.createElement('span');
      trophy.className = 'hero-trophy-badge';
      trophy.append(iconEl('trophy', 18), document.createTextNode(String(view.trophies(hero.id))));
      card.appendChild(trophy);
      const lvl = document.createElement('span');
      lvl.className = 'hero-level-badge';
      lvl.innerHTML = '<small>УР</small><b></b>';
      lvl.querySelector('b').textContent = view.level(hero.id);
      card.appendChild(lvl);
      /* Полоска очков силы — про прокачку своего бойца, у чужого её не видно. */
      if (!heroFor) card.appendChild(powerStrip(hero.id));
    }

    /* Закрытый боец тоже открывается: на его экране можно «Попробовать» на
       полигоне — выбирать, за чем идти по пути, лучше попробовав. */
    if (!open) card.appendChild(lockTag(unlockStep('hero', hero.id), hero.id));
    card.onclick = () => {
      Sfx.tap();
      if (!heroFor) { openHero(hero.id); return; }
      /* Предложение уходит строкой в чат команды; сетка закрывается, и человек
         возвращается на главный, где видит ответ. */
      netRoom.offer(heroFor.p.id, hero.id);
      heroFor = null;
      back();
    };

    grid.appendChild(card);
    drawPortrait(cv, hero, 260, 200);
  }
}

/**
 * «Предложить бойца» из окошка у друга (ui/mate.js): спросить, какие бойцы
 * у человека открыты и с какими числами, и открыть сетку с ними.
 */
async function offerHero(p) {
  const heroes = await netRoom.peek(p.id);
  if (!heroes || !Object.keys(heroes).length) { flash('Не удалось узнать бойцов ' + p.name); return; }
  heroFor = { p, heroes };
  show('heroes');
}

/* Короткая фраза в строке состояния главного: она же показывает отказы
   комнаты, и гаснет сама. */
let flashTimer = 0;
function flash(text) {
  const line = document.getElementById('homeSay');
  line.textContent = text;
  line.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => paintParty(), 3500);
}

/* ---------- карточка бойца ---------- */

function toggleRow(root, icon, label, note, isOn, flip) {
  const box = document.createElement('div');
  box.className = 'panel setting';
  const left = document.createElement('span');
  left.className = 'setting-label';
  left.appendChild(iconEl(icon, 24));
  const txt = document.createElement('span');
  txt.innerHTML = '<b></b><div class="setting-note"></div>';
  txt.querySelector('b').textContent = label;
  txt.querySelector('.setting-note').textContent = note;
  left.appendChild(txt);

  const tog = document.createElement('span');
  tog.className = 'toggle';
  tog.innerHTML = '<button data-v="on">ВКЛ</button><button data-v="off">ВЫКЛ</button>';
  const paint = () => {
    const on = isOn();
    tog.querySelector('[data-v="on"]').className = on ? 'on' : '';
    tog.querySelector('[data-v="off"]').className = on ? '' : 'off';
  };
  for (const b of tog.children) {
    b.onclick = () => { if ((b.dataset.v === 'on') !== isOn()) flip(); Sfx.tap(); paint(); };
  }
  paint();
  box.append(left, tog);
  root.appendChild(box);
  return paint;
}

/* Переключатель джойстиков: { get, set }. Его хозяин — ввод в main.js,
   меню только показывает и щёлкает. */
let touchCtl = null;
/* Замер кадра в бою: { get, set }, хозяин — main.js. */
let meterCtl = null;
/* Резкость холста: { get, set }, значения 'auto' | 'high' | 'mid' | 'low'. */
let sharpCtl = null;
/* Тест скорости: функция запуска, хозяин — main.js. */
let benchRun = null;
/* Замер живого боя: включает запись следующего боя, отвечает, ждёт ли она. */
let liveBench = null;
/* Обучение заново: функция запуска, хозяин — main.js. */
let tutorialRun = null;
/* Перерисовка «во весь экран» после сборки настроек. Слушатель на документе
   один на всю жизнь меню, а строка пересобирается при каждом заходе. */
let paintFs = null;
let fsHooked = false;

function buildSettings() {
  const root = document.getElementById('settingsRows');
  root.innerHTML = '';

  toggleRow(root, 'sound', 'ЗВУК', 'Выстрелы, попадания, супер. Переключается и на M прямо в бою.',
    () => !Sfx.muted, () => Sfx.toggleMute());
  toggleRow(root, 'music', 'МУЗЫКА', 'Две темы: спокойная в меню и быстрая в бою. Выключается обеими сразу.',
    () => Sfx.musicOn, () => Sfx.toggleMusic());

  /* На телефоне джойстики включаются сами (core/input.js, touchDevice),
     а здесь их выбирают руками — и выбор этот главнее угадывания. */
  if (touchCtl) {
    toggleRow(root, 'touch', 'СЕНСОРНОЕ УПРАВЛЕНИЕ',
      'Джойстики в бою: слева — ходьба, справа — атака и супер. Тап — автовыстрел, увёл палец — прицел, вернул в центр — отмена.',
      () => touchCtl.get(), () => { touchCtl.set(!touchCtl.get()); resizeStage(); });
  }

  /* Во весь экран — только по нажатию: браузер разрешает его лишь в ответ
     на жест. На iPhone Safari этого не умеет вовсе, и строки там нет. */
  if (fullscreenSupported()) {
    paintFs = toggleRow(root, 'fullscreen', 'ВО ВЕСЬ ЭКРАН',
      'Прячет панели браузера. Выйти — Esc или жестом системы.',
      () => !!fullscreenElement(), toggleFullscreen);
    // из полного экрана выходят и мимо кнопки (Esc, жест) — переключатель должен это видеть
    if (!fsHooked) {
      fsHooked = true;
      for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => paintFs?.());
    }
  }

  /* Резкость — выбор из четырёх, а не переключатель. Обзор от неё не
     меняется (правило «обзор одинаков у всех»): тот же кадр, только
     меньше пикселей холста. */
  if (sharpCtl) {
    const NOTES = {
      auto: 'Игра сама снижает резкость, если бой не успевает за экраном.',
      high: 'Всегда самая чёткая картинка. На слабом телефоне бой может дёргаться.',
      mid: 'Чуть мягче, заметно легче для телефона.',
      low: 'Самая лёгкая: картинка мягче, зато бой ровнее на слабом телефоне.',
    };
    const box = document.createElement('div');
    box.className = 'panel setting';
    const left = document.createElement('span');
    left.className = 'setting-label';
    left.appendChild(iconEl('target', 24));
    const txt = document.createElement('span');
    txt.innerHTML = '<b>РЕЗКОСТЬ</b><div class="setting-note"></div>';
    left.appendChild(txt);
    const pick = document.createElement('span');
    pick.className = 'toggle toggle--pick';
    pick.innerHTML = '<button data-v="auto">АВТО</button><button data-v="high">ВЫС</button>' +
      '<button data-v="mid">СРЕД</button><button data-v="low">НИЗ</button>';
    const paint = () => {
      const v = sharpCtl.get();
      for (const b of pick.children) b.className = b.dataset.v === v ? 'on' : '';
      txt.querySelector('.setting-note').textContent = NOTES[v];
    };
    for (const b of pick.children) b.onclick = () => { sharpCtl.set(b.dataset.v); Sfx.tap(); paint(); };
    paint();
    box.append(left, pick);
    root.appendChild(box);
  }

  /* Замеры и обучение заново — служебные строки: игроку они ни к чему, а
     разбираться с рывками на чужом телефоне и проверять обучение нужно
     тем, кто делает игру. Права те же, что у админ-панели (ui/admin.js):
     админ на сервере или своя машина. Настройки пересобираются при каждом
     заходе, поэтому вошедший админ увидит строки без перезагрузки. */
  const staff = adminAllowed();

  /* То же, что F3, но без клавиатуры: на телефоне F3 нажать нечем, а
     провалы кадра надо смотреть именно там. Хитбоксы F3 сюда не входят —
     нужен только сам замер. */
  if (meterCtl && staff) {
    toggleRow(root, 'speed', 'ЗАМЕР КАДРА',
      'В бою: кадры в секунду, график провалов и на что уходит кадр.',
      () => meterCtl.get(), () => meterCtl.set(!meterCtl.get()));
  }

  /* Тест скорости — кнопка, а не переключатель: он один раз прогоняет бой
     ботов и показывает отчёт. Нужен тому, у кого игра дёргается, — чтобы
     причину можно было прислать текстом, а не описывать на глаз. */
  if (benchRun && staff) {
    const box = document.createElement('div');
    box.className = 'panel setting';
    const left = document.createElement('span');
    left.className = 'setting-label';
    left.appendChild(iconEl('speed', 24));
    const txt = document.createElement('span');
    txt.innerHTML = '<b>ТЕСТ СКОРОСТИ</b><div class="setting-note"></div>';
    txt.querySelector('.setting-note').textContent =
      'Около двух минут боя ботов, по очереди без звука, бойцов, эффектов. В конце — отчёт: где рывки.';
    left.appendChild(txt);
    const go = document.createElement('button');
    go.className = 'btn btn--green btn--small';
    go.textContent = 'ЗАПУСТИТЬ';
    go.onclick = () => { Sfx.tap(); benchRun(); };
    box.append(left, go);
    root.appendChild(box);
  }

  /* Бой ботов не трогают пальцами, а рывки бывают и от касаний: второй
     замер пишет следующий настоящий бой целиком и показывает отчёт после. */
  if (liveBench && staff) {
    const box = document.createElement('div');
    box.className = 'panel setting';
    const left = document.createElement('span');
    left.className = 'setting-label';
    left.appendChild(iconEl('speed', 24));
    const txt = document.createElement('span');
    txt.innerHTML = '<b>ЗАМЕР БОЯ</b><div class="setting-note"></div>';
    txt.querySelector('.setting-note').textContent =
      'Записать следующий бой целиком — с касаниями и частотой экрана. Отчёт — после боя.';
    left.appendChild(txt);
    const go = document.createElement('button');
    go.className = 'btn btn--green btn--small';
    go.textContent = 'ЗАПИСАТЬ';
    go.onclick = () => {
      Sfx.tap();
      const on = liveBench();
      go.textContent = on ? 'ЖДЁТ БОЯ' : 'ЗАПИСАТЬ';
    };
    box.append(left, go);
    root.appendChild(box);
  }

  /* Обучение заново — то же, что видит новичок при первом запуске: без
     этого проверить его после правки можно было только чистым профилем. */
  if (tutorialRun && staff) {
    const box = document.createElement('div');
    box.className = 'panel setting';
    const left = document.createElement('span');
    left.className = 'setting-label';
    left.appendChild(iconEl('play', 24));
    const txt = document.createElement('span');
    txt.innerHTML = '<b>ОБУЧЕНИЕ</b><div class="setting-note"></div>';
    txt.querySelector('.setting-note').textContent =
      'Пройти первое обучение заново. Профиль и награды не трогает.';
    left.appendChild(txt);
    const go = document.createElement('button');
    go.className = 'btn btn--green btn--small';
    go.textContent = 'ЗАПУСТИТЬ';
    go.onclick = () => { Sfx.tap(); tutorialRun(); };
    box.append(left, go);
    root.appendChild(box);
  }

  const vol = document.createElement('div');
  vol.className = 'panel setting';
  const left = document.createElement('span');
  left.className = 'setting-label';
  left.appendChild(iconEl('sound', 24));
  const txt = document.createElement('span');
  txt.innerHTML = '<b>ГРОМКОСТЬ</b><div class="setting-note"></div>';
  left.appendChild(txt);

  const ctrls = document.createElement('span');
  ctrls.className = 'vol';
  const minus = document.createElement('button');
  minus.className = 'btn btn--ghost btn--icon';
  minus.appendChild(iconEl('minus', 20));
  const meter = document.createElement('i');
  meter.innerHTML = '<b></b>';
  const plus = document.createElement('button');
  plus.className = 'btn btn--ghost btn--icon';
  plus.appendChild(iconEl('plus', 20));
  ctrls.append(minus, meter, plus);

  const paint = () => {
    txt.querySelector('.setting-note').textContent =
      Math.round(Sfx.volume * 100) + '% · запоминается между запусками';
    meter.querySelector('b').style.width = Math.round(Sfx.volume * 100) + '%';
  };
  minus.onclick = () => { Sfx.volume = Sfx.volume - 0.1; Sfx.tap(); paint(); };
  plus.onclick = () => { Sfx.volume = Sfx.volume + 0.1; Sfx.tap(); paint(); };
  paint();

  vol.append(left, ctrls);
  root.appendChild(vol);

  /* Для всех, а не для своих: о проблеме лучше всего знает тот, у кого
     она случилась, и на бете это главный путь, которым она до нас дойдёт. */
  const report = document.createElement('div');
  report.className = 'panel setting';
  const rLeft = document.createElement('span');
  rLeft.className = 'setting-label';
  rLeft.appendChild(iconEl('info', 24));
  const rTxt = document.createElement('span');
  rTxt.innerHTML = '<b>СООБЩИТЬ О ПРОБЛЕМЕ</b><div class="setting-note"></div>';
  rTxt.querySelector('.setting-note').textContent = 'Что-то сломалось или ведёт себя странно — напиши, мы прочитаем.';
  rLeft.appendChild(rTxt);
  const rGo = document.createElement('button');
  rGo.className = 'btn btn--green btn--small';
  rGo.textContent = 'НАПИСАТЬ';
  rGo.onclick = () => { Sfx.tap(); openReport(document.getElementById('s-settings')); };
  report.append(rLeft, rGo);
  if (featureOn('net')) root.appendChild(report);   // отчёт уходит на сервер, а там его нет

  /* Версия — чтобы по скриншоту сразу было видно, какая у человека игра. */
  const ver = document.createElement('p');
  ver.className = 'set-version';
  ver.textContent = 'AzureStars v' + VERSION;
  root.appendChild(ver);
}

/* ---------- управление ---------- */

function buildControls() {
  const root = document.getElementById('controlsRows');
  root.innerHTML =
    '<div class="panel"><h3>Движение</h3><dl class="keys">' +
      row('W A S D', 'Ходьба. Разгон и разворот занимают время — боец весит, и это не задержка ввода.') +
    '</dl></div>' +
    '<div class="panel"><h3>Атака · выстрел уходит на отпускании</h3><dl class="keys">' +
      row('Короткий клик', 'Выстрел сам наводится на ближайшего видимого врага. Упреждения нет, поэтому клик выручает вблизи и почти бесполезен на длинной дистанции.') +
      row('Зажать и отпустить', 'Пока кнопка зажата, видно прицел и дальность — можно спокойно довести мушку. Отпустил — выстрелил.') +
    '</dl></div>' +
    '<div class="panel"><h3>Супер</h3><dl class="keys">' +
      row('SHIFT / ПРОБЕЛ', 'Держи, чтобы выбрать супер. На поле ничего не появляется до удержания ЛКМ.') +
      row('+ короткий клик', 'Супер сам наводится на ближайшую подходящую цель.') +
      row('+ зажать и отпустить', 'При удержании появляется точный прицел; отпускание применяет супер.') +
      row('ПКМ', 'Отмена наведения.') +
    '</dl></div>' +
    '<div class="panel"><h3>Сенсорное управление · включается в настройках</h3><dl class="keys">' +
      row('Левый джойстик', 'Встаёт под палец в любом месте левой половины экрана.') +
      row('Тап справа', 'Автовыстрел в ближайшего, как короткий клик.') +
      row('Повести и отпустить', 'Прицел по направлению, дальность — по отклонению. Вернул палец в центр — отмена.') +
      row('Жёлтая кнопка', 'Супер тем же жестом. Кольцо вокруг — его заряд.') +
    '</dl></div>' +
    '<div class="panel"><h3>Прочее</h3><dl class="keys">' +
      row('Облачко', 'Кнопка справа внизу: три пина бойца над головой. Набор — на экране бойца.') +
      row('M', 'Звук вкл/выкл.') +
      row('F3', 'Хитбоксы и счётчик кадров.') +
      row('F4', 'Разбор поведения ботов.') +
    '</dl></div>' +
    '<div class="row"><button class="btn btn--green btn--play" id="ctlTrain">НА ПОЛИГОН</button></div>';
  root.querySelector('#ctlTrain').onclick = () => start('training', Profile.hero);
}

const row = (k, v) => '<dt><span class="kbd">' + k + '</span></dt><dd>' + v + '</dd>';

/* ---------- запуск и результат ---------- */

function launch(modeId, heroId, opts) {
  if (modeId === 'training') Profile.markTrainingSeen();
  for (const id of SCREENS) document.getElementById('s-' + id).classList.add('hidden');
  showBackground(false);
  Sfx.music('battle');       // у боя своя тема — быстрее и с барабаном
  /* Бой с ботами — сервер не отдаст аккаунт другому устройству, пока он
     идёт. Сетевой бой сервер знает сам, а просмотр — не игра. */
  if (!opts?.net && !opts?.watch) netRoom?.solo(true);
  onPlay(modeId, heroId, opts);
}

function clearSearch() {
  if (search) clearTimeout(search);
  if (searchTick) clearTimeout(searchTick);
  search = null;
  searchTick = null;
}

/** Подбор идёт короткими «волнами», как живой список игроков, а не секундомером. */
function start(modeId, heroId) {
  Sfx.tap();
  // Полигон — личная площадка, искать в нём некого.
  if (modeId === 'training') { launch(modeId, heroId); return; }
  /* Иногда соперники уже ждут, иногда подбор растягивается до пяти секунд. */
  const duration = Math.random() < 0.18 ? 160 : 850 + Math.random() * 4150;
  searchScreen(modeId, 1, duration, () => loadingTransition(() => launch(modeId, heroId)));
}

/**
 * Экран поиска: счётчик от `found` до полного состава за `duration` мс,
 * потом `done`. Игроки приходят группами с разными паузами, поэтому
 * счётчик не выглядит механическим «по одному каждые N миллисекунд».
 */
function searchScreen(modeId, found, duration, done) {
  clearSearch();
  for (const id of SCREENS) document.getElementById('s-' + id).classList.toggle('hidden', id !== 'search');
  showBackground(true);
  Sfx.music('menu');

  // В обоих столкновениях бойцов десять: одиночки или пять пар.
  const total = modeId === 'showdown' || modeId === 'duo' ? 10 : 6;
  found = Math.min(found, total);
  const count = document.getElementById('searchPlayers');
  const mode = document.getElementById('searchMode');
  count.textContent = found + ' / ' + total;
  mode.textContent = MODE_UI[modeId]?.name || 'ПОИСК ИГРЫ';
  const deadline = performance.now() + duration;
  const addPlayers = () => {
    const remaining = total - found;
    if (remaining <= 1 || performance.now() >= deadline - 180) return;
    found += 1 + Math.floor(Math.random() * Math.min(4, remaining - 1));
    count.textContent = found + ' / ' + total;
    const left = deadline - performance.now();
    searchTick = setTimeout(addPlayers, Math.min(left - 120, 240 + Math.random() * 980));
  };
  searchTick = setTimeout(addPlayers, Math.min(duration * 0.45, 160 + Math.random() * 580));
  search = setTimeout(() => {
    count.textContent = total + ' / ' + total;
    clearSearch();
    done();
  }, duration);
}

/*
 * Поиск в комнате с друзьями — те же поиск и загрузка, что у боя с ботами,
 * только срок ставит сервер (server/rooms.js, hold): через `left` секунд
 * он пришлёт go. Счётчик с первого кадра показывает всех из комнаты — они
 * уже нашлись. Загрузка открывается за LOAD_LEAD секунд до go и ждёт его
 * (ui/transition.js): бой открывается ровно на go, иначе пропали бы его
 * первые снимки.
 */
const LOAD_LEAD = 1.5;
let netFlow = null;   // { go } — идущий сетевой поиск; go — чем отпустить загрузку

function netSearch(left) {
  const room = netRoom.room;
  if (!room) return;
  const flow = netFlow = { go: null };
  const people = room.people.length;
  searchScreen(room.mode, people, Math.max(0.2, left - LOAD_LEAD) * 1000, () => {
    if (netFlow !== flow) return;
    const gate = new Promise((r) => { flow.go = r; });
    if (!loadingTransition(gate)) flow.go = null;
  });
}

/** Сервер начал бой: из поиска или загрузки — сразу в него. */
function netPlay(go, link) {
  const flow = netFlow;
  netFlow = null;
  clearSearch();
  const run = () => launch(go.mode, Profile.hero, { net: { go, link } });
  if (flow?.go) flow.go(run);
  else run();
}

/** Поиск сняли — кто-то передумал, вышел или сменил режим. */
function netUnsearch() {
  const flow = netFlow;
  netFlow = null;
  clearSearch();
  flow.go?.(null);
  home();
}

function cancelSearch() {
  if (!search) return;
  Sfx.tap();
  /* В комнате отмена — общая: сервер снимет поиск у всех. */
  if (netFlow) { netRoom.ready(false); netUnsearch(); return; }
  clearSearch();
  home();
}

/**
 * Что матч сделал с заданиями: выполненные — с опытом, сдвинутые — с прогрессом.
 * Больше трёх строк не показываем: экран результата про бой, а не про задания.
 */
function questResult(moved, today) {
  const box = document.getElementById('questResult');
  box.replaceChildren();
  dailyBoxes = today?.got?.boxes ?? [];
  const lines = dailyLines(today);
  box.hidden = !moved.length && !lines.length;
  box.append(...lines);
  const sorted = [...moved].sort((a, b) => b.gained - a.gained);
  // строк на итоге не больше четырёх: он про бой, а не про задания
  for (const q of sorted.slice(0, 4 - lines.length)) {
    const row = document.createElement('div');
    row.className = 'quest-line' + (q.done ? ' is-done' : '');
    const text = document.createElement('span');
    text.textContent = questName(q);
    const right = document.createElement('b');
    right.textContent = q.done ? `+${q.gained} XP` : `${bigNum(q.progress)} / ${bigNum(q.goal)}`;
    row.append(iconEl(q.done ? 'xp' : 'target', 22), text, right);
    box.appendChild(row);
  }
}

/**
 * Что дали ежедневные награды за этот матч: опыт пасса и, за победу, очередная
 * награда дня. Строка с ящиком — кнопка: ящик открывается нажатием (или по
 * дороге с экрана итога, если про него забыли).
 */
function dailyLines(today) {
  if (!today) return [];
  const lines = [];
  const xp = document.createElement('div');
  xp.className = 'quest-line' + (today.xp ? ' is-done' : '');
  const text = document.createElement('span');
  text.textContent = today.xp ? `ОПЫТ ЗА БОЙ · осталось ${today.xpLeft}` : 'ЛИМИТ ОПЫТА НА СЕГОДНЯ НАБРАН';
  const right = document.createElement('b');
  right.textContent = today.xp ? `+${today.xp} XP` : `${DAILY_XP_CAP} / ${DAILY_XP_CAP}`;
  xp.append(iconEl('xp', 22), text, right);
  lines.push(xp);
  if (!today.got) return lines;

  const item = WIN_REWARDS[today.slot];
  const face = faceOf(item, 22);
  const isBox = item.kind === 'box';
  const row = document.createElement(isBox ? 'button' : 'div');
  row.className = 'quest-line is-done';
  if (isBox) row.type = 'button';
  const label = document.createElement('span');
  label.textContent = `НАГРАДА ЗА ПОБЕДУ ${today.slot + 1} / ${WIN_REWARDS.length}`;
  const prize = document.createElement('b');
  prize.textContent = isBox ? 'ОТКРЫТЬ' : `+${face.title} ${face.label}`;
  row.append(face.art(), label, prize);
  if (isBox) {
    row.onclick = () => { Sfx.tap(); flushDailyBoxes(paintPurses); row.disabled = true; prize.textContent = 'ОТКРЫТО'; };
  } else {
    Sfx.cheer();
  }
  lines.push(row);
  return lines;
}

function flushDailyBoxes(next) {
  if (!dailyBoxes.length) { next(); return; }
  const boxes = dailyBoxes;
  dailyBoxes = [];
  openBoxes(boxes, next);
}

/* ---------- сборка ---------- */

export function initMenu(opts) {
  onPlay = opts.onPlay;
  touchCtl = opts.touch || null;
  meterCtl = opts.meter || null;
  sharpCtl = opts.sharp || null;
  benchRun = opts.bench || null;
  liveBench = opts.liveBench || null;
  tutorialRun = opts.tutorial || null;
  onHome = opts.onHome || onHome;
  bindHeroCard({ el, show, home, paintPurses, openRoad, openMastery, start });
  /* Выданное в админке должно сразу стоять в кошельке и на главном:
     туда возвращаются кнопкой «назад», минуя show('home'). */
  admin = makeAdmin({ root: document.getElementById('adminBox'), changed: paintPurses });
  /* Админ-панель — долгим нажатием на «Настройки» (ui/admin.js). */
  bindHold(document.querySelector('.hub-plate[data-go="settings"]'), () => { Sfx.tap(); show('admin'); });
  /* Бан узнаётся ещё при запуске (Account.start), до меню, — поэтому
     стена рисуется и сразу, а не только на следующее изменение. */
  Account.onChange(paintBanWall);
  paintBanWall();
  /* Игру могли открыть, пока на другом устройстве шёл бой: Account.start
     узнал это ещё до меню. */
  Account.onChange(paintAwayWall);
  paintAwayWall();
  netRoom = makeNetRoom({
    root: document.getElementById('netBox'),
    play: netPlay,
    search: netSearch,
    /* Связь оборвалась посреди боя: матч снимаем, человека — на главный
       экран, где фраза об обрыве уже написана в колонке комнаты. */
    lost: () => home(),
    changed: netChanged,
    bench: (on) => document.getElementById('afk').classList.toggle('hidden', !on),
    token: () => Account.token,
    sid: Account.sid,
    social: (m) => team?.social(m),
    mail: (inbox) => Account.mail(inbox),
    elsewhere: () => Account.kicked(),
    chat: (m) => chat?.receive(m),
  });
  document.getElementById('afkText').textContent = AFK + ' секунд без движения — твоего бойца повёл бот. Бой идёт дальше.';
  document.getElementById('afkBack').onclick = () => { Sfx.tap(); netRoom.rejoin(); };
  document.getElementById('afkMenu').onclick = () => { Sfx.tap(); netRoom.abandon(); };
  party = makeParty({
    slots: [document.getElementById('homeSlotA'), document.getElementById('homeSlotB')],
    code: document.getElementById('homeCode'),
    say: document.getElementById('homeSay'),
    net: netRoom,
    team: () => team.open(),
    mine: { state: document.getElementById('homeState'), talk: document.getElementById('homeTalk') },
    mate: (p, canvas) => mate.open(p, canvas),
  });
  mate = makeMate({ net: netRoom, stage: document.getElementById('stage'), offer: offerHero });
  friends = makeFriends({
    root: document.getElementById('friendsBox'),
    badge: document.getElementById('homeFriendsBadge'),
    go: show,
  });
  team = makeTeam({ net: netRoom, go: show, stage: document.getElementById('stage') });
  chat = makeChat({ net: netRoom, stage: document.getElementById('stage'), badge: document.getElementById('homeChatBadge'), team: () => team.open(),
    talked: (row) => party.talk(row),
    /* Принятый боец — на главный: там видно, что он сменился. */
    picked: () => home() });
  /* Привязал логин — поле ввода чата открывается сразу. */
  Account.onChange(() => chat.changed());
  /* Сокет — с самого входа в игру: иначе приглашение друга некому
     доставить. Сменился аккаунт — сервер должен узнать нового. */
  let token = Account.token;
  netRoom.online();
  Account.onChange(deliverMail);
  Account.onChange(() => {
    if (Account.token === token) return;
    token = Account.token;
    netRoom.auth();
  });

  buildLobbyPages();
  buildBars();
  buildHome();
  wireScroll(document.getElementById('modeScroll'));
  document.getElementById('modeScroll').addEventListener('scroll', paintModeDots, { passive: true });
  buildModes();
  setInterval(tickRotation, 1000);
  buildHeroes();
  buildSettings();
  // аккаунт сведён ещё до меню (main.js): положенное к этому часу — сразу в почту
  deliverMail();
  buildControls();
  requestAnimationFrame(frame);

  addEventListener('resize', () => {
    resizeStage();
    if (!document.getElementById('s-home').classList.contains('hidden')) refreshHome();
  });

  /* Логическая пауза между матчами — единственное место, где площадка может
     показать рекламу (4.4): бой кончился, награда получена, следующий ещё
     не начат. Идём дальше и если рекламы не было, и если она упала. */
  let leaving = false;   // второе нажатие, пока реклама открывается, не должно запустить второй матч
  const afterMatch = (next) => {
    if (leaving) return;
    leaving = true;
    const go = () => { leaving = false; next(); };
    platform.ads.interstitial().then(go, go);
  };

  document.getElementById('again').onclick = () => {
    /* После сетевого боя «ещё раз» — к тем же друзьям и сразу «готов»:
       ради этого его и нажали. */
    if (againNet) { Sfx.tap(); flushDailyBoxes(() => { home(); netRoom.ready(true); }); return; }
    flushDailyBoxes(() => afterMatch(() => start(Profile.mode, Profile.hero)));
  };
  document.getElementById('toMenu').onclick = () => { Sfx.tap(); flushDailyBoxes(() => afterMatch(() => loadingTransition(home))); };
  document.getElementById('netLog').onclick = () => { Sfx.tap(); NetLog.download(); };
  document.getElementById('searchCancel').onclick = cancelSearch;

  return {
    home,
    /** Сервер отдал своего бойца боту за бездействие — сетевой бой не шлёт ввод. */
    get benched() { return netRoom.benched; },
    /* Запустить матч, минуя меню. Нужно одному только dev-полигону: его
       в меню нет, а экраны прятать и музыку переключать всё равно надо. */
    play: launch,
    /**
     * Результат матча: статистика команд, затем боец, награда и две кнопки.
     * Сразу, без загрузки: мир замер на последнем кадре, и итог должен
     * появиться, пока бой ещё перед глазами. Загрузка стоит на выходе
     * из результата в меню — там и правда меняется вся сцена.
     */
    result(game, reward) {
      againNet = !!game.net;
      /* Журнал нужен и после боя с ботами, если до него были сетевые: жалуются
         на связь обычно уже потом, а бои в журнале лежат по нескольку штук. */
      document.getElementById('netLog').hidden = !againNet && !NetLog.all().length;
      if (againNet) netRoom.ended();
      netRoom.solo(false);
      showResult(game, reward);
    },
  };
}

/** Собрать экран результата: награда и ранг из resultrank.js, команды и боец из results.js. */
function showResult(game, reward) {
  const rank = buildResultRank(reward);
  questResult(reward?.quests || [], reward?.daily);
  showBackground(true);
  Sfx.music('menu');
  paintPurses();
  document.getElementById('s-result').classList.remove('hidden');
  showResults({
    game,
    me: { name: Profile.name },
    onRank: rank.play,
    preview: (canvas, hero, w, h, pose) => {
      dropDeadPreviews();
      return preview(canvas, hero, w, h, 'lobby', false, pose);
    },
  });
  stack = ['home'];
}
