import { HERO_LIST, HEROES, getHero } from '@as/heroes/index.js';
import { rarityOf, byRarity } from '@as/heroes/rarity.js';
import { Profile, NAME_MAX } from '@as/ui/profile.js';
import { NAME_RULES, typingName, sanitizeName, nameProblem } from '@as/progression/names.js';
import { Account } from '@as/net/account.js';
import { featureOn, platform } from '@as/platform/index.js';
import { resendScores } from '@as/ui/leaderboard-sync.js';
import { LEADERS_SHOWN } from '@as/net/protocol.js';
import { iconEl } from '@as/ui/icons.js';
import { signedTrophies, nextStop, roadProgress } from '@as/progression/trophies.js';
import { battleLog, clearLog, timeAgo, clock } from '@as/progression/battlelog.js';
import { modeUi } from '@as/ui/modeui.js';
import { drawBattlePortrait, drawPortrait } from '@as/ui/portrait.js';
import { Sfx } from '@as/core/audio.js';
import { ALL_ICONS, MASTERY_ICONS, PINS, DEFAULT_ICON, isIcon, isPin, iconHero, iconName, drawIcon, drawPin } from '@as/ui/cosmetics.js';
import { drawBattleCard } from '@as/ui/lineup.js';
import { skinOf } from '@as/heroes/skins.js';
import { masteryTitles, masteryTitleHero, masteryIconHero, masteryIconId, titleText } from '@as/progression/mastery.js';

/* 'maps' сюда не входит: экран карт — живой, со своей разметкой в index.html
   и перерисовкой из menu.js. Здесь лежат только статические страницы. */
export const LOBBY_SCREENS = ['pass', 'trophies', 'profile', 'quests', 'news', 'battlelog', 'leaders', 'player', 'shop', 'inbox', 'mastery'];

// Мастерство бойца собирает ui/mastery.js, путь трофеев — ui/road.js, Azure Pass и задания — ui/pass.js, магазин — ui/shop.js, почту — ui/inbox.js,
// новости — ui/news.js.

export function buildLobbyPages() {
  const pages = {
    pass: ['Azure Pass', '<div id="passContent"></div>'],
    trophies: ['Trophy Road', '<div id="trophyContent"></div>'],
    profile: ['Профиль', '<div id="profileContent" class="pf"></div>'],
    quests: ['Задания', '<div id="questsContent"></div>'],
    news: ['Новости', '<div id="newsContent"></div>'],
    battlelog: ['Журнал боёв', '<div id="battleLogContent"></div>'],
    leaders: ['Таблица лидеров', '<div id="leadersContent" class="lb"></div>'],
    player: ['Профиль игрока', '<div id="playerContent" class="pf"></div>'],
    shop: ['Магазин', '<div id="shopContent"></div>'],
    inbox: ['Почта', '<div id="inboxContent"></div>'],
    mastery: ['Мастерство', '<div id="masteryContent"></div>'],
  };
  for (const [id, [title, content]] of Object.entries(pages)) {
    const section = document.createElement('section');
    section.id = 's-' + id;
    section.className = 'screen hidden lobby-page';
    section.innerHTML = `<div class="bar" data-bar="${title}"></div><div class="body"><div class="lobby-content">${content}</div></div>`;
    document.getElementById('stage').appendChild(section);
  }
}

/* ---------- профиль ---------- */

/**
 * Профиль в раскладке «любимый боец слева, игрок справа». Собирается заново на
 * каждый заход и после каждой правки: чисел тут десяток, и все они меняются
 * от матча к матчу, — точечно обновлять их дороже, чем нарисовать страницу.
 *
 * Тот же экран показывает и чужой профиль — лидера из таблицы или друга.
 * Разница только в том, что чужой нельзя трогать: без шестерёнок, без выбора
 * и без поля имени. Поэтому страница собирается из «вида» — простого объекта
 * с именем, украшениями и счётчиками, — а не читает Profile напрямую: у
 * другого игрока Profile нет, есть только его карточка с сервера.
 *
 * Живое превью бойца живёт в menu.js вместе с общим кадром анимации, а menu.js
 * сам импортирует этот файл. Поэтому превью приходит сюда крючком `preview`,
 * а не импортом: иначе модули связались бы по кругу. Без крючка боец рисуется
 * неподвижным портретом.
 */
let profileHooks = {};

/* Статистика тремя группами под одной плашкой. Девять одинаковых плиток
   читались как одна свалка: «бои», «рекорды» и «коллекция» — разные вопросы
   про игрока, и разделены они тонкой обводкой, а не отдельными коробками.
   Каждая строка — одно число из вида; ни одно не хранится ради строки:
   всё, что можно посчитать из счётчиков и уровней, считается. */
const PROFILE_GROUPS = [
  ['БОИ', [
    ['Матчей сыграно', 'target', (v) => v.matchesPlayed],
    ['Победы 3 на 3', 'versus', (v) => v.teamWins],
    ['Победы в Столкновении', 'skull', (v) => v.soloWins],
  ]],
  ['РЕКОРДЫ', [
    ['Рекорд трофеев', 'trophy', (v) => v.trophyBest],
    ['Лучшая серия побед', 'fire', (v) => v.streakBest],
  ]],
  ['КОЛЛЕКЦИЯ', [
    ['Бойцов открыто', 'star', (v) => `${v.collection} / ${HERO_LIST.length}`],
    ['Бойцы на максимуме', 'power', (v) => `${v.maxedHeroes} / ${HERO_LIST.length}`],
  ]],
];

/** Свой профиль в том же виде, что и чужой. */
const myView = () => Profile.card();

export function refreshProfilePage(hooks = profileHooks) {
  profileHooks = hooks;
  paintProfile(document.getElementById('profileContent'), myView(), true);
}

function paintProfile(root, view, editable) {
  if (!root) return;
  const fav = getHero(view.favorite);
  root.replaceChildren(favoritePanel(fav, editable), playerPanel(view, fav, editable));

  /* Превью заводится после замены: старый канвас к этому моменту уже вне
     документа, и menu.js выбросит его анимацию, а не будет крутить вхолостую. */
  const stage = root.querySelector('.pf-fav-stage');
  if (profileHooks.preview) profileHooks.preview(stage, fav, 320, 400, view.favoriteSkin);
  else drawBattlePortrait(stage, fav, 320, 400, false, view.favoriteSkin);
}

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * Плашка с шестерёнкой: всё, что на профиле можно поменять, выглядит одинаково.
 * Без `action` — просто плашка с текстом: на чужом профиле шестерёнка обещала
 * бы то, чего нельзя.
 */
function plate(text, action) {
  if (!action) {
    const p = node('div', 'pf-plate pf-plate--static');
    p.append(node('span', '', text));
    return p;
  }
  const b = node('button', 'pf-plate');
  b.type = 'button';
  b.setAttribute('aria-label', `${action}: ${text}`);
  b.append(iconEl('settings', 24), node('span', '', text));
  return b;
}

function favoritePanel(hero, editable) {
  const box = node('section', 'pf-fav');
  box.style.setProperty('--rc', rarityOf(hero).color);
  const choose = plate(hero.name, editable && 'Выбрать любимого бойца');
  if (editable) choose.onclick = () => { Sfx.tap(); openFavoritePicker(); };
  box.append(node('canvas', 'pf-fav-stage'), node('small', 'pf-caption', 'ЛЮБИМЫЙ БОЕЦ'), choose);
  return box;
}

function playerPanel(view, fav, editable) {
  const box = node('section', 'pf-main');

  const head = node('div', 'pf-head');
  /* Аватарка — кнопка: по ней выбирают иконку. Шестерёнка в углу та же,
     что на плашках, — всё, что на профиле меняется, помечено одинаково. */
  const avatar = node(editable ? 'button' : 'div', 'pf-avatar' + (editable ? '' : ' pf-avatar--static'));
  avatar.append(canvasOf(120, 120, (ctx) => drawIcon(ctx, view.avatar, 0, 0, 120)));
  if (editable) {
    avatar.type = 'button';
    avatar.setAttribute('aria-label', 'Сменить аватарку');
    avatar.append(iconEl('settings', 26));
    avatar.onclick = () => { Sfx.tap(); openAvatarPicker(); };
  }
  if (featureOn('net')) avatar.append(node('small', 'pf-tag', '#' + view.tag));   // тег нужен друзьям; без сети — шум
  const who = node('div', 'pf-id');
  who.append(editable ? nameField() : plate(view.name), roadMeter(view.totalTrophies));
  head.append(avatar, who);

  const stats = node('div', 'pf-groups');
  for (const [title, rows] of PROFILE_GROUPS) {
    const col = node('section', 'pf-col');
    col.appendChild(node('h3', '', title));
    for (const [label, icon, value] of rows) {
      const row = node('div', 'pf-row');
      row.append(iconEl(icon, 24), node('small', '', label), node('b', '', String(value(view))));
      col.appendChild(row);
    }
    stats.appendChild(col);
  }

  box.append(head, stats, battleCard(view, fav, editable));
  return box;
}

/**
 * Имя правится прямо в плашке. Правила имени живут в progression/names.js,
 * а записывает `Profile.rename` — поле только собирает текст и показывает,
 * что с ним не так.
 *
 * Чужие символы (пробел, эмодзи, `&`) поле не принимает вовсе: объяснять
 * отказ проще, когда его нельзя получить. А вот короткое или запрещённое имя
 * набрать можно — оно отклоняется по Enter с подсказкой под полем. Уход
 * из поля с таким именем возвращает прежнее: молча записать нельзя, а
 * удерживать фокус в поле, из которого игрок ушёл, — навязчиво.
 */
function nameField() {
  const show = plate(Profile.name, 'Изменить имя');
  show.classList.add('pf-name');
  show.onclick = () => {
    Sfx.tap();
    const wrap = node('div', 'pf-name-edit');
    const input = node('input', 'pf-plate pf-name pf-name-input');
    const hint = node('small', 'pf-name-hint');
    input.value = Profile.name;
    /* maxLength считает UTF-16-единицы, и иероглиф из дополнительной плоскости
       весит в нём два. Запас вдвое, настоящая обрезка — по символам. */
    input.maxLength = NAME_MAX * 2;
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Имя игрока');
    const paintHint = (problem) => {
      hint.textContent = problem || NAME_RULES;
      wrap.classList.toggle('bad', !!problem);
    };
    paintHint(null);

    input.oninput = () => {
      const raw = input.value;
      const clean = typingName(raw);
      if (clean !== raw) {
        /* Курсор ставим туда, где он был, за вычетом выброшенного: иначе
           вставка в середину имени отправляла бы каретку в конец. */
        const at = Math.max(0, (input.selectionStart ?? raw.length) - (raw.length - clean.length));
        input.value = clean;
        input.setSelectionRange(at, at);
      }
      paintHint(null);
    };

    let done = false;
    const finish = (commit) => {
      /* Пересборка страницы вынимает поле из документа, и браузер тут же шлёт
         ему blur. Без флага имя записалось бы второй раз — уже после Escape. */
      if (done) return;
      if (commit) {
        const problem = Profile.rename(input.value);
        if (problem) {
          paintHint(problem);
          wrap.classList.remove('shake');
          void wrap.offsetWidth;   // перезапуск анимации на повторный Enter
          wrap.classList.add('shake');
          return;
        }
      }
      done = true;
      refreshProfilePage();
      document.querySelector('#profileContent .pf-name')?.focus();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    };
    input.onblur = () => finish(!nameProblem(sanitizeName(input.value)));
    wrap.append(input, hint);
    show.replaceWith(wrap);
    input.focus();
    input.select();
  };
  return show;
}

/**
 * Титул — в шапке боевой карточки: он часть того, как тебя видят в матче.
 * Свой — кнопка выбора, чужой — просто слово, а у игрока
 * без титула на чужом профиле строки нет вовсе: «без титула» там ничего не
 * сообщает. Титул берётся из мастерства бойца (progression/mastery.js).
 */
function titleLine(view, editable) {
  const text = titleText(view.title);
  if (!editable) {
    if (!text) return node('span', 'pf-title pf-title--empty');
    return node('span', 'pf-title', text);
  }
  const b = node('button', 'pf-title pf-title--edit');
  b.type = 'button';
  b.setAttribute('aria-label', 'Выбрать титул');
  b.append(node('small', '', 'ТИТУЛ'), node('b', '', text || 'БЕЗ ТИТУЛА'), iconEl('settings', 18));
  b.onclick = () => { Sfx.tap(); openTitlePicker(); };
  return b;
}

/* Полоса пути — тот же общий счёт и те же этапы, что на главном экране:
   одно число в двух местах не должно расходиться, поэтому и заполнение
   считает одна функция. */
function roadMeter(total) {
  const next = nextStop(total);
  const box = node('div', 'pf-road');
  const badge = node('span', 'pf-road-badge');
  badge.appendChild(iconEl('trophy', 32));
  const bar = node('span', 'pf-road-bar');
  const fill = node('i');
  fill.style.width = roadProgress(total) * 100 + '%';
  bar.append(fill, node('b', '', next ? `${total} / ${next}` : String(total)));
  box.append(badge, bar);
  return box;
}

/**
 * Боевая карточка — то, что все игроки матча видят перед стартом боя. Боец
 * на ней тот, с кем выходишь в бой, поэтому в превью стоит любимый: в меню
 * другого бойца «на карточке» нет. Настраиваются три слота — две иконки
 * и пин, — и превью тут же показывает, как это будет выглядеть.
 */
function battleCard(view, fav, editable) {
  const card = node('article', 'pf-card');
  const top = node('div', 'pf-card-top');
  const eyebrow = node('small', 'pf-eyebrow', 'БОЕВАЯ КАРТОЧКА');
  /* Подсказка про зрителей — рядом с заголовком, а не отдельной строкой: так карточка ниже на тридцать пикселей. */
  if (editable) eyebrow.append(node('span', 'pf-eyebrow-note', 'иконки и пин видят все игроки матча'));
  top.append(eyebrow, titleLine(view, editable));
  card.appendChild(top);

  const body = node('div', 'pf-card-body');
  const preview = canvasOf(CARD_PREVIEW.w, CARD_PREVIEW.h, (ctx) => drawBattleCard(ctx, {
    hero: fav, skin: view.favoriteSkin, name: view.name, icons: view.cardIcons, pin: view.pin, side: 'ally', me: editable,
  }, CARD_PREVIEW.w, CARD_PREVIEW.h));
  preview.classList.add('pf-card-preview');

  const slots = node('div', 'pf-slots');
  view.cardIcons.forEach((id, i) => {
    slots.appendChild(slot(`ИКОНКА ${i + 1}`, id, (ctx, size) => drawIcon(ctx, id, 0, 0, size), editable && (() => openIconPicker(i))));
  });
  const pin = view.pin;
  slots.appendChild(slot('ПИН', pin, (ctx, size) => drawPin(ctx, pin, 0, 0, size), editable && openPinPicker));

  body.append(preview, slots);
  card.append(body);
  return card;
}

const CARD_PREVIEW = { w: 202, h: 154 };

/* Пустой слот — плюс, а не пустота: так видно, что сюда можно что-то
   поставить, и не нужно гадать, кликабельна ли серая клетка. На чужом
   профиле слот не нажимается, и плюса там нет. */
function slot(label, id, paint, open) {
  const b = node(open ? 'button' : 'div', 'pf-slot' + (id ? '' : ' pf-slot--empty') + (open ? '' : ' pf-slot--static'));
  b.dataset.slot = label;
  const face = id ? canvasOf(84, 84, (ctx) => paint(ctx, 84)) : open ? iconEl('plus', 34, '#9fc3e3') : node('span', 'pf-slot-none', '—');
  b.append(face, node('small', '', label));
  if (!open) return b;
  b.type = 'button';
  b.setAttribute('aria-label', `${label}: ${id ? 'сменить' : 'поставить'}`);
  b.onclick = () => { Sfx.tap(); open(); };
  return b;
}

/** Канвас w×h в CSS-пикселях с резкостью по dpr; рисование — в CSS-пикселях. */
export function canvasOf(w, h, paint) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  paint(ctx);
  return cv;
}

/* Иконки, доступные игроку: череп всегда, портреты — только открытых
   бойцов, чтобы закрытый боец не оказался на аватарке раньше, чем в
   коллекции. Сезонные видны все, но неполученные не выбираются: так видно,
   что их можно заработать в пассе. */
function iconItems() {
  /* Иконка мастерства показана, пока открыт её боец; не заработанная погашена,
     как неполученная сезонная, — видно, за что играть. */
  const shown = [...ALL_ICONS, ...MASTERY_ICONS];
  const owner = (id) => iconHero(id)?.id || masteryIconHero(id);
  return shown.filter((id) => !owner(id) || Profile.unlocked(owner(id))).map((id) => ({
    id,
    label: iconName(id),
    locked: !Profile.owns(id),
    paint: (ctx, size) => drawIcon(ctx, id, 0, 0, size),
  }));
}

function openAvatarPicker() {
  openPicker({
    title: 'АВАТАРКА', focus: '#profileContent .pf-avatar', cols: 4,
    items: iconItems().map((it) => ({ ...it, selected: it.id === Profile.avatar, disabled: it.locked })),
    pick: (id) => Profile.setAvatar(id),
  });
}

function openIconPicker(slotIndex) {
  const icons = Profile.cardIcons;
  const current = icons[slotIndex];
  openPicker({
    title: `ИКОНКА ${slotIndex + 1}`, focus: `#profileContent .pf-slot[data-slot="ИКОНКА ${slotIndex + 1}"]`, cols: 4,
    /* Иконка из соседнего слота видна, но не выбирается: две одинаковые
       на одной карточке профиль не примет, и клик молча ничего бы не сделал. */
    items: iconItems().map((it) => ({
      ...it, selected: it.id === current, disabled: it.locked || (it.id !== current && icons.includes(it.id)),
    })),
    pick: (id) => Profile.setCardIcon(slotIndex, id),
    clear: current ? () => Profile.setCardIcon(slotIndex, '') : null,
  });
}

/** Все пины как пункты выбора; `current` отмечен рамкой, неполученные сезонные погашены. */
export const pinItems = (current) => PINS.map((p) => ({
  id: p.id, label: p.name, selected: p.id === current, disabled: !Profile.owns(p.id),
  paint: (ctx, size) => drawPin(ctx, p.id, 0, 0, size),
}));

function openPinPicker() {
  const current = Profile.pin;
  openPicker({
    title: 'ПИН', focus: '#profileContent .pf-slot[data-slot="ПИН"]', cols: 7,
    items: pinItems(current),
    pick: (id) => Profile.setPin(id),
    clear: current ? () => Profile.setPin('') : null,
  });
}

/* Титулы — по одному на бойца, их выдаёт золото III его мастерства. Показаны
   все: неполученные погашены, и видно, что бойцом ещё есть куда расти. */
function openTitlePicker() {
  const current = Profile.title;
  openPicker({
    title: 'ТИТУЛ', focus: '#profileContent .pf-title', cols: 4,
    items: masteryTitles().map((id) => ({
      id, label: titleText(id), selected: id === current, disabled: !Profile.owns(id),
      paint: (ctx, size) => drawIcon(ctx, masteryIconId(masteryTitleHero(id)), 0, 0, size),
    })),
    pick: (id) => Profile.setTitle(id),
    clear: current ? () => Profile.setTitle('') : null,
  });
}

/** Выбор любимого бойца: сетка по редкостям, в том же порядке, что экран бойцов. */
function openFavoritePicker() {
  openPicker({
    title: 'ЛЮБИМЫЙ БОЕЦ', focus: '#profileContent .pf-fav .pf-plate', cols: 4,
    items: byRarity(HERO_LIST).map((hero) => ({
      id: hero.id,
      label: hero.name,
      rc: rarityOf(hero).color,
      selected: hero.id === Profile.favorite,
      disabled: !Profile.unlocked(hero.id),
      /* Названия редкости под именем нет — как и на карточках в сетке бойцов:
         цвет подложки уже говорит это сам. */
      canvas: () => { const cv = node('canvas'); drawPortrait(cv, hero, 132, 96); return cv; },
    })),
    pick: (id) => Profile.setFavorite(id),
  });
}

/**
 * Слой выбора поверх всего экрана, а не внутри прокручиваемой страницы:
 * иначе при прокрутке он уезжал бы вместе с ней. Один на все выборы —
 * в профиле и пины бойца на его экране; отличаются они списком, тем, куда
 * записать, и тем, что после записи перерисовать (`refresh`).
 * `focus` — селектор, куда вернуть фокус после закрытия: страница к этому
 * моменту пересобрана, и прежней кнопки в документе уже нет.
 */
export function openPicker({ title, items, pick, clear = null, focus, cols, screen: screenId = 's-profile', refresh = refreshProfilePage }) {
  const screen = document.getElementById(screenId);
  if (!screen || screen.querySelector('.pf-picker')) return;
  const layer = node('div', 'pf-picker');
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', title);

  const panel = node('div', 'pf-picker-panel');
  const grid = node('div', 'pf-picker-grid');
  grid.style.setProperty('--cols', cols);
  const close = () => {
    layer.remove();
    document.querySelector(focus)?.focus();
  };
  const done = (write) => {
    Sfx.tap();
    write();
    refresh();
    close();
  };

  for (const it of items) {
    const b = node('button', 'pf-pick' + (it.selected ? ' sel' : '') + (it.rc ? '' : ' pf-pick--plain'));
    b.type = 'button';
    if (it.rc) b.style.setProperty('--rc', it.rc);
    b.disabled = !!it.disabled;
    b.append(it.canvas ? it.canvas() : canvasOf(64, 64, (ctx) => it.paint(ctx, 64)), node('b', '', it.label));
    b.onclick = () => done(() => pick(it.id));
    grid.appendChild(b);
  }

  const actions = node('div', 'pf-picker-actions');
  if (clear) {
    const remove = node('button', 'btn btn--ghost', 'УБРАТЬ');
    remove.type = 'button';
    remove.onclick = () => done(clear);
    actions.appendChild(remove);
  }
  const cancel = node('button', 'btn btn--ghost', 'ЗАКРЫТЬ');
  cancel.type = 'button';
  cancel.onclick = () => { Sfx.tap(); close(); };
  actions.appendChild(cancel);

  panel.append(node('h2', '', title), grid, actions);
  layer.appendChild(panel);
  layer.onclick = (e) => { if (e.target === layer) close(); };
  layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  screen.appendChild(layer);
  (grid.querySelector('.sel') || grid.querySelector('button:not(:disabled)'))?.focus();
}

/* ---------- журнал боёв ---------- */

/**
 * Страница журнала. Собирается заново на каждый заход: записей два десятка,
 * а портретов в них под сотню — держать всё это в памяти между заходами
 * дороже, чем нарисовать один раз при открытии.
 *
 * Раскладок две, и обе повторяют то, что показывает сам режим. В командном
 * матче важно, кто против кого, — состав идёт двумя тройками через «VS».
 * В столкновении команд нет вовсе, и состав ложится общей сеткой:
 * десять бойцов, среди которых надо найти себя.
 */
export function refreshBattleLog() {
  const root = document.getElementById('battleLogContent');
  if (!root) return;
  const list = battleLog();
  root.replaceChildren(logIntro(list.length));
  if (!list.length) {
    root.appendChild(emptyLog());
    return;
  }
  for (const entry of list) root.appendChild(logEntry(entry));
}

function logIntro(count) {
  const box = document.createElement('div');
  box.className = 'page-intro';
  box.innerHTML = '<div><span class="eyebrow">АРХИВ АРЕНЫ</span><h1>КАЖДЫЙ БОЙ — ИСТОРИЯ</h1>' +
    '<p>Последние матчи с составом, местом и трофеями. Полигон и прогоны карт сюда не попадают: они не матчи.</p></div>';
  if (!count) return box;
  const clear = document.createElement('button');
  clear.className = 'btn btn--ghost btn--small';
  clear.textContent = 'ОЧИСТИТЬ';
  clear.onclick = () => { clearLog(); refreshBattleLog(); };
  box.appendChild(clear);
  return box;
}

function emptyLog() {
  const box = document.createElement('div');
  box.className = 'empty-lobby';
  box.appendChild(iconEl('news', 85));
  const h = document.createElement('h2');
  h.textContent = 'ЗАПИСЕЙ ПОКА НЕТ';
  const p = document.createElement('p');
  p.innerHTML = 'Сыграй бой в Захвате кристаллов или Столкновении —<br>и он окажется здесь.';
  const b = document.createElement('button');
  b.className = 'btn btn--gold';
  b.dataset.go = 'modes';
  b.textContent = 'К РЕЖИМАМ';
  box.append(h, p, b);
  return box;
}

/** Одна запись: шапка с итогом и состав под ней. */
function logEntry(entry) {
  const ui = modeUi(entry.mode);
  const card = document.createElement('article');
  card.className = 'log-entry ' + entry.result;
  card.style.setProperty('--c', ui.color);

  const head = document.createElement('header');
  head.className = 'log-head';

  const mode = document.createElement('span');
  mode.className = 'log-mode';
  mode.appendChild(iconEl(ui.icon, 34));
  const names = document.createElement('span');
  names.innerHTML = '<b></b><small></small>';
  names.querySelector('b').textContent = ui.name;
  names.querySelector('small').textContent = entry.map;
  mode.appendChild(names);

  const verdict = document.createElement('span');
  verdict.className = 'log-verdict ' + entry.result;
  verdict.textContent = verdictText(entry);

  const troph = document.createElement('span');
  troph.className = 'log-troph ' + (entry.trophies < 0 ? 'loss' : entry.trophies > 0 ? 'gain' : '');
  troph.append(document.createTextNode(signedTrophies(entry.trophies)), iconEl('trophy', 26));

  const when = document.createElement('span');
  when.className = 'log-when';
  when.innerHTML = '<b></b><small></small>';
  when.querySelector('b').textContent = timeAgo(entry.at);
  when.querySelector('small').textContent = 'бой ' + clock(entry.duration) + ' · убийств: ' + entry.kills;

  head.append(mode, verdict, troph, when);
  card.append(head, ui.team ? teamRoster(entry) : freeRoster(entry));
  return card;
}

function verdictText(entry) {
  if (entry.place) return entry.place + ' МЕСТО';
  if (entry.result === 'draw') return 'НИЧЬЯ';
  return entry.result === 'win' ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ';
}

/** Командный матч: своя тройка, «VS», чужая. */
function teamRoster(entry) {
  const box = document.createElement('div');
  box.className = 'log-roster log-roster--vs';
  /* Своя команда — та, где стоишь ты, а не нулевая: в бою с ботами ты всегда
     в нулевой, а по сети вошедший в комнату может сесть к соперникам
     хозяина, и его тройка оказывалась бы справа, под «VS». */
  const side = entry.players.find((p) => p.you)?.team ?? 0;
  const mine = entry.players.filter((p) => p.team === side);
  const theirs = entry.players.filter((p) => p.team !== side);

  const left = document.createElement('div');
  for (const p of mine) left.appendChild(fighter(p));
  const vs = document.createElement('span');
  vs.className = 'log-vs';
  vs.innerHTML = '<b>VS</b><small></small>';
  vs.querySelector('small').textContent = clock(entry.duration);
  const right = document.createElement('div');
  for (const p of theirs) right.appendChild(fighter(p));

  box.append(left, vs, right);
  return box;
}

/** Столкновение: все десять одной сеткой, сам игрок выделен. */
function freeRoster(entry) {
  const box = document.createElement('div');
  box.className = 'log-roster log-roster--grid';
  for (const p of entry.players) box.appendChild(fighter(p));
  return box;
}

/** Плашка бойца: портрет, трофеи сверху, уровень снизу, ник под ней. */
function fighter(p) {
  const hero = getHero(p.hero);
  const box = document.createElement('span');
  box.className = 'log-fighter' + (p.you ? ' you' : '');

  const frame = document.createElement('span');
  frame.className = 'log-portrait';
  frame.style.setProperty('--hc', hero.color);
  const cv = document.createElement('canvas');
  drawBattlePortrait(cv, hero, 92, 92);
  frame.appendChild(cv);

  const troph = document.createElement('span');
  troph.className = 'log-fighter-troph';
  troph.append(iconEl('trophy', 15), document.createTextNode(String(p.trophies)));
  const lvl = document.createElement('span');
  lvl.className = 'log-fighter-lvl';
  lvl.textContent = 'УР ' + p.level;
  frame.append(troph, lvl);

  const name = document.createElement('small');
  name.textContent = p.name;

  box.append(frame, name);
  return box;
}

/* ---------- таблица лидеров ---------- */

/**
 * Две вкладки: общий зачёт и зачёт по бойцу. Слева — переключатель и то, что
 * к вкладке относится: пьедестал тройки лучших или сетка бойцов; справа —
 * сама таблица и под ней, всегда на виду, строка игрока. Без неё своё место
 * приходилось бы искать прокруткой через двести строк.
 *
 * В таблице живые игроки — аккаунты сервера матчей (server/accounts.js,
 * `leaders`), и больше никого: пока людей мало, таблица короткая, и это
 * честнее выдуманных соперников. По строке открывается профиль игрока тем
 * же экраном, что и свой, — только без права что-то в нём поменять.
 *
 * Таблица спрашивается у сервера на заход и дальше стоит, пока на неё
 * смотрят: строки не должны переезжать под пальцем. Ответ помнится минуту
 * по каждой вкладке — возврат из чужого профиля не должен перетасовать
 * строки и сбросить прокрутку. Вкладка, боец и прокрутка переживают заход
 * в чужой профиль и обратно — иначе «назад» возвращал бы к первой строке.
 *
 * Своя строка ставится по своим трофеям, а не по серверной копии: копия
 * уходит с паузой после боя, и только что выигранный бой иначе не двигал
 * бы тебя в таблице.
 */
const BOARD_FRESH = 60 * 1000;
/* Больше двадцати строк getEntries площадки не отдаёт. */
const SDK_SHOWN = 20;
const board = { tab: 'total', hero: null, scroll: 0 };
const boards = new Map();   // '' или id бойца → {at, rows} | {at, why}
let asking = null;          // вкладка, за которой сейчас пошли к серверу
let leaderHooks = {};
/* Чей профиль открыт на странице «Профиль игрока». */
let viewed = null;

const onSdk = () => platform.features.leaderboard === 'sdk' && !!platform.leaderboard;
const shownCount = () => (onSdk() ? SDK_SHOWN : LEADERS_SHOWN);

const shownBoard = () => (board.tab === 'hero' ? board.hero : '');

export function refreshLeaders(hooks = leaderHooks) {
  leaderHooks = hooks;
  const root = document.getElementById('leadersContent');
  if (!root) return;
  if (!board.hero) board.hero = Profile.favorite;
  const hero = shownBoard();
  const got = boards.get(hero);
  if (!got || got.why || Date.now() - got.at > BOARD_FRESH) ask(hero);
  paintLeaders(root, hero);
}

/* Пошли за таблицей. Ответ рисуется, только если на неё всё ещё смотрят:
   пока шёл запрос, могли переключить вкладку или уйти со страницы. */
async function ask(hero) {
  if (asking === hero) return;
  asking = hero;
  /* Откуда таблица: с сервера матчей (сайт) или площадки (Яндекс). У площадки
     строки уже с местами, без тегов и без игровых аватарок, а видна только
     верхняя двадцатка и окрестность игрока. */
  const sdk = onSdk();
  const r = sdk ? await platform.leaderboard.entries(hero || 'total') : await Account.leaders(hero);
  if (asking === hero) asking = null;
  boards.set(hero, r.ok ? { at: Date.now(), rows: r.rows, sdk } : { at: Date.now(), why: r.why });
  const root = document.getElementById('leadersContent');
  if (!root || shownBoard() !== hero || document.getElementById('s-leaders')?.classList.contains('hidden')) return;
  paintLeaders(root, hero);
}

function paintLeaders(root, hero) {
  const got = boards.get(hero);
  const mine = hero ? Profile.trophies(hero) : Profile.totalTrophies;
  const you = { you: true, name: Profile.name, avatar: Profile.avatar, score: mine, rank: null };

  /* Себя из серверного ответа — вон, и на своё место по своим трофеям.
     При равенстве ниже: тот набрал это число раньше. Без трофеев в таблицу
     не встаёт никто, и ты тоже. */
  let rows = null;
  if (got?.sdk) {
    /* Места пришли готовые, свою строку площадка отметила сама. Вставлять
       себя по локальным трофеям нельзя: чужие места не пересчитать. */
    rows = got.rows.map((r) => (r.you ? { ...r, name: Profile.name, avatar: Profile.avatar } : r));
    const own = rows.find((r) => r.you);
    if (own) Object.assign(you, { rank: own.rank, score: own.score });
  } else if (got?.rows) {
    rows = got.rows.filter((r) => r.tag !== Profile.tag);
    const at = mine > 0 ? rows.filter((r) => r.score >= mine).length : LEADERS_SHOWN;
    if (at < LEADERS_SHOWN) rows.splice(at, 0, you);
    rows = rows.slice(0, LEADERS_SHOWN).map((r, i) => ({ ...r, rank: i + 1 }));
    you.rank = rows.find((r) => r.you)?.rank || null;
  }

  const side = node('aside', 'lb-side');
  side.append(boardTabs(), board.tab === 'hero' ? heroPicker() : podium(rows || []));

  const list = node('div', 'lb-list');
  if (rows?.length) for (const row of rows) list.appendChild(boardRow(row, rows));
  else list.appendChild(node('p', 'lb-empty', got?.why || (rows ? 'Здесь пока никого — сыграй бой и будь первым' : 'Загружаем таблицу…')));
  /* Без входа в Яндекс счёт в таблицу не вписать: вместо своей строки —
     приглашение войти. */
  const lb = platform.leaderboard;
  let pinned;
  if (got?.sdk && lb && !lb.authorized()) {
    pinned = node('button', 'btn btn--green lb-signin', 'ВОЙТИ ЧЕРЕЗ ЯНДЕКС, ЧТОБЫ ПОПАСТЬ В ТАБЛИЦУ');
    pinned.type = 'button';
    pinned.onclick = async () => {
      Sfx.tap();
      if (!(await lb.signIn())) return;
      resendScores();
      boards.clear();
      refreshLeaders();
    };
  } else {
    pinned = boardRow(you, got?.sdk ? null : rows);
    pinned.classList.add('lb-row--pinned');
  }

  const table = node('section', 'lb-board');
  table.append(list, pinned);
  root.replaceChildren(side, table);

  list.scrollTop = board.scroll;
  list.onscroll = () => { board.scroll = list.scrollTop; };
}

function boardTabs() {
  const tabs = node('div', 'lb-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const [id, label] of [['total', 'ОБЩИЕ ТРОФЕИ'], ['hero', 'ПО БОЙЦАМ']]) {
    const b = node('button', 'lb-tab' + (board.tab === id ? ' sel' : ''), label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(board.tab === id));
    b.onclick = () => {
      if (board.tab === id) return;
      Sfx.tap();
      board.tab = id;
      board.scroll = 0;
      refreshLeaders();
    };
    tabs.appendChild(b);
  }
  return tabs;
}

/* Сетка бойцов — все, а не только открытые у игрока: таблица по бойцу
   общая, и закрытый у тебя боец у других давно прокачан. */
function heroPicker() {
  const box = node('div', 'lb-heroes');
  for (const hero of byRarity(HERO_LIST)) {
    const b = node('button', 'lb-hero' + (hero.id === board.hero ? ' sel' : ''));
    b.type = 'button';
    b.style.setProperty('--rc', rarityOf(hero).color);
    b.setAttribute('aria-label', hero.name);
    b.title = hero.name;
    const cv = node('canvas');
    drawPortrait(cv, hero, 88, 88);
    b.appendChild(cv);
    b.onclick = () => {
      if (board.hero === hero.id) return;
      Sfx.tap();
      board.hero = hero.id;
      board.scroll = 0;
      refreshLeaders();
    };
    box.appendChild(b);
  }
  const cur = getHero(board.hero);
  const caption = node('div', 'lb-hero-name');
  caption.append(node('b', '', cur.name), node('small', '', `ЛУЧШИЕ ${shownCount()} НА ЭТОМ БОЙЦЕ`));
  const wrap = node('div', 'lb-side-body');
  wrap.append(box, caption);
  return wrap;
}

/* Пьедестал: второй, первый, третий — как на настоящем, первый в середине
   и выше всех. Нажимается так же, как строка таблицы. */
function podium(rows) {
  const box = node('div', 'lb-podium');
  for (const i of [1, 0, 2]) {
    const row = rows[i];
    if (!row) continue;
    const b = node(row.you ? 'div' : 'button', `lb-step lb-step--${i + 1}`);
    b.append(avatarCanvas(row.avatar, 84), node('b', '', row.name), trophyChip(row.score), node('span', 'lb-step-place', String(i + 1)));
    if (!row.you && row.tag) {
      b.type = 'button';
      b.onclick = () => openLeader(row);
    }
    box.appendChild(b);
  }
  const wrap = node('div', 'lb-side-body');
  wrap.append(box, node('p', 'lb-note', onSdk()
    ? 'Таблица Яндекс Игр: здесь настоящие игроки.'
    : 'Здесь живые игроки AzureStars. Нажми на игрока, чтобы открыть его профиль.'));
  return wrap;
}

/* `rows` — таблица, если она пришла. «200+» — только когда трофеи есть,
   а до двухсотого места не хватило; без таблицы или без трофеев места
   нет вовсе, и в своей строке прочерк. */
function boardRow(row, rows) {
  const you = !!row.you;
  const b = node('button', 'lb-row' + (you ? ' lb-row--you' : '') + (row.rank && row.rank <= 3 ? ` lb-row--top${row.rank}` : ''));
  b.type = 'button';
  const rank = node('span', 'lb-rank' + (row.rank ? '' : ' lb-rank--out'), row.rank ? String(row.rank) : rows && row.score > 0 ? `${LEADERS_SHOWN}+` : '—');
  const who = node('span', 'lb-who');
  who.append(node('b', '', row.name), node('small', '', you ? 'ЭТО ТЫ' : row.tag ? '#' + row.tag : ''));
  b.append(rank, avatarCanvas(row.avatar, 46), who, trophyChip(row.score));
  b.setAttribute('aria-label', `${row.rank ? row.rank + ' место' : 'вне таблицы'}: ${row.name}, ${row.score} трофеев`);
  /* Своя строка ведёт в свой профиль — туда, где его можно поменять. */
  if (you) b.onclick = () => { Sfx.tap(); leaderHooks.go?.('profile'); };
  else if (row.tag) b.onclick = () => openLeader(row);   // у строк площадки тега нет — и чужого профиля тоже
  return b;
}

function trophyChip(n) {
  const chip = node('span', 'lb-troph');
  chip.append(iconEl('trophy', 24), node('b', '', String(n)));
  return chip;
}

/* Двести строк — двести канвасов, а разных аватарок в игре пара десятков.
   Каждая рисуется один раз и дальше копируется: рисовать иконку бойца
   заново на каждую строку заметно тормозило бы открытие страницы.
   Незнакомая аватарка (другая версия игры) — своя по умолчанию. */
const avatarCache = new Map();
function avatarCanvas(raw, size) {
  const id = isIcon(raw) ? raw : DEFAULT_ICON;
  const key = id + ':' + size;
  let src = avatarCache.get(key);
  if (!src) {
    src = canvasOf(size, size, (ctx) => drawIcon(ctx, id, 0, 0, size));
    avatarCache.set(key, src);
  }
  const cv = node('canvas', 'lb-avatar');
  cv.width = src.width; cv.height = src.height;
  cv.style.width = size + 'px'; cv.style.height = size + 'px';
  cv.getContext('2d').drawImage(src, 0, 0);
  return cv;
}

/* Строка — карточка игрока целиком, поэтому профиль открывается сразу. */
function openLeader(row) {
  Sfx.tap();
  viewPlayer(playerView(row));
  leaderHooks.go?.('player');
}

/**
 * Карточка с сервера в виде страницы профиля. Сервер хранит присланное
 * игрой как есть, поэтому незнакомые иконки, пины и бойцы (другая версия
 * игры, ручная правка) заменяются своими по умолчанию, а не ломают страницу.
 */
export function playerView(p) {
  const icons = Array.isArray(p.cardIcons) ? p.cardIcons : [];
  return {
    name: p.name, tag: p.tag,
    // чужой титул проверяется по каталогу: незнакомый id не рисуется вовсе
    title: masteryTitleHero(p.title) ? p.title : '',
    avatar: isIcon(p.avatar) ? p.avatar : DEFAULT_ICON,
    cardIcons: [0, 1].map((i) => (isIcon(icons[i]) ? icons[i] : '')),
    pin: isPin(p.pin) ? p.pin : '',
    favorite: Object.hasOwn(HEROES, p.favorite) ? p.favorite : 'damage',
    // скин проверяется против бойца: чужой или незнакомый — базовый облик
    favoriteSkin: skinOf(p.favorite, p.favoriteSkin) ? p.favoriteSkin : '',
    totalTrophies: p.totalTrophies | 0, trophyBest: p.trophyBest | 0, streakBest: p.streakBest | 0,
    matchesPlayed: p.matchesPlayed | 0, maxedHeroes: p.maxedHeroes | 0,
    teamWins: p.teamWins | 0, soloWins: p.soloWins | 0, collection: p.collection | 0,
  };
}

/**
 * Показать на странице «Профиль игрока» другого игрока: `view` — его
 * карточка в том же виде, что и своя (Profile.card). Переход на страницу —
 * за вызывающим.
 */
export function viewPlayer(view) {
  viewed = view;
}

/** Чужой профиль — тот же экран, что и свой, только без правки. */
export function refreshPlayerPage(hooks = profileHooks) {
  profileHooks = hooks;
  if (!viewed) return;
  paintProfile(document.getElementById('playerContent'), viewed, false);
}
