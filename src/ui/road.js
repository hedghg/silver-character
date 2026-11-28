import { getHero } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl } from '@as/ui/icons.js';
import { drawPortrait } from '@as/ui/portrait.js';
import { preview, dropDeadPreviews } from '@as/ui/previews.js';
import { modeUi } from '@as/ui/modeui.js';
import { Sfx } from '@as/core/audio.js';
import { ROAD_STEPS } from '@as/progression/road.js';
import { boxType } from '@as/progression/boxes.js';
import { boxLook, boxCanvas } from '@as/ui/boxart.js';
import { openBox } from '@as/ui/boxopen.js';
import { TROPHY_BANDS, trophyBand, signedTrophies } from '@as/progression/trophies.js';

/**
 * Страница Trophy Road: одна длинная лента этапов, листается влево-вправо.
 *
 * Этапы стоят на ленте через равный шаг, хотя трофеи между ними — нет:
 * в масштабе трофеев первые десять этапов слиплись бы в точку, а последние
 * разъехались бы на экраны пустоты. Своё место игрок видит маркером,
 * который делит отрезок между соседними этапами пропорционально.
 *
 * Страница собирается заново после каждой «Забрать»: меняется сразу
 * несколько вещей (карточка, счётчик готовых, кошелёк), а этапов всего
 * четыре десятка. Позиция прокрутки при этом сохраняется.
 */

const STEP_W = 190;   // шаг ленты: карточка 160 и воздух между соседями
const PAD = 120;      // поля по краям — чтобы старт и финиш не липли к краю окна

/** Где на ленте стоит этап с индексом `i`; −1 — это старт, ноль трофеев. */
const stopX = (i) => PAD + (i + 1) * STEP_W;

/** Где на ленте стоит счёт `n`: между соседними этапами — пропорционально. */
function trophyX(n) {
  const next = ROAD_STEPS.findIndex((s) => s.at > n);
  if (next < 0) return stopX(ROAD_STEPS.length - 1);
  const prevAt = next === 0 ? 0 : ROAD_STEPS[next - 1].at;
  const k = (n - prevAt) / (ROAD_STEPS[next].at - prevAt);
  return stopX(next - 1) + k * STEP_W;
}

let hooks = {};

/**
 * Крючки от menu.js (он сам импортирует этот файл, поэтому обратно — только
 * так): `onClaim` перерисовывает кошелёк в шапке, `openHero` ведёт на экран
 * открывшегося бойца.
 *
 * `open` — страницу открыли, а не пересобрали после «Забрать». Тогда лента
 * встаёт на этап `focus` (пришли из замка бойца или режима), иначе на первую
 * готовую награду, а если таких нет — на текущий счёт. При пересборке она
 * остаётся там, где её оставили.
 */
export function refreshTrophyPage({ open = false, focus = null, onClaim, openHero } = {}) {
  const root = document.getElementById('trophyContent');
  if (!root) return;
  const keep = root.querySelector('.tr-scroll')?.scrollLeft ?? 0;
  if (onClaim) hooks.onClaim = onClaim;
  if (openHero) hooks.openHero = openHero;

  dropDeadPreviews();
  root.className = 'tr';
  root.replaceChildren(header(), track());
  const scroll = root.querySelector('.tr-scroll');
  wireScroll(scroll);

  if (!open) {
    scroll.scrollLeft = keep;
  } else if (focus !== null) {
    const i = ROAD_STEPS.findIndex((s) => s.at === focus);
    centerOn(scroll, i < 0 ? trophyX(Profile.trophyBest) : stopX(i));
    scroll.querySelector(`.tr-step[data-at="${focus}"]`)?.classList.add('is-focus');
  } else {
    const ready = ROAD_STEPS.findIndex((s) => Profile.roadStatus(s.at) === 'ready');
    centerOn(scroll, ready >= 0 ? stopX(ready) : trophyX(Profile.totalTrophies));
  }
}

function centerOn(scroll, x) {
  scroll.scrollLeft = Math.max(0, x - scroll.clientWidth / 2);
}

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* ---------- шапка ---------- */

/** Что лежит на этапе — словами, для строки «до следующей награды». */
function describe(step) {
  if (step.kind === 'coins') return `${step.amount} монет`;
  if (step.kind === 'power') return `${step.amount} очков силы`;
  if (step.kind === 'gems') return `${step.amount} гемов`;
  if (step.kind === 'hero') return 'боец ' + getHero(step.id).name;
  if (step.kind === 'mode') return step.name || modeUi(step.ids[0]).name;
  return boxType(step.size).name.toLowerCase();
}

function header() {
  const box = node('div', 'tr-head');

  const score = node('div', 'tr-score');
  const nums = node('span');
  nums.append(node('b', '', String(Profile.totalTrophies)), node('small', '', 'РЕКОРД ' + Profile.trophyBest));
  score.append(iconEl('trophy', 46), nums);

  /* Одна строка вместо абзаца про «общий счёт и рекорд»: игроку нужно знать,
     сколько осталось до следующего подарка, а правило подсчёта живёт
     в «Правилах». Считаем от рекорда — по нему этапы и открываются. */
  const best = Profile.trophyBest;
  const next = ROAD_STEPS.find((s) => s.at > best);
  const nextBox = node('div', 'tr-next');
  if (next) {
    const prevAt = [...ROAD_STEPS].reverse().find((s) => s.at <= best)?.at ?? 0;
    const label = node('div', 'tr-next-lab');
    label.append('До следующей награды: ', node('b', '', `${next.at - best} трофеев`), ' · ' + describe(next));
    const bar = node('div', 'tr-next-bar');
    const fill = node('i');
    fill.style.width = Math.max(4, ((best - prevAt) / (next.at - prevAt)) * 100) + '%';
    bar.appendChild(fill);
    nextBox.append(label, bar);
  }

  const acts = node('div', 'tr-acts');
  const ready = Profile.roadReady;
  if (ready) {
    const go = node('button', 'btn btn--gold btn--small tr-ready', `НАГРАД: ${ready}`);
    go.type = 'button';
    go.onclick = () => {
      Sfx.tap();
      const i = ROAD_STEPS.findIndex((s) => Profile.roadStatus(s.at) === 'ready');
      const scroll = document.querySelector('#trophyContent .tr-scroll');
      scroll.scrollTo({ left: Math.max(0, stopX(i) - scroll.clientWidth / 2), behavior: 'smooth' });
    };
    acts.appendChild(go);
  }
  const rules = node('button', 'btn btn--ghost btn--small', 'ПРАВИЛА');
  rules.type = 'button';
  rules.onclick = () => { Sfx.tap(); openRules(); };
  acts.appendChild(rules);

  box.append(score, nextBox, acts);
  return box;
}

/* ---------- лента ---------- */

/** Окружения вдоль пути: земля под лентой меняется по числу трофеев. Новое
    окружение — одна строка здесь; цвета — земля у этого окружения. Подписей
    у окружений нет: игрок видит перемену, а не читает «Пустыня с 100». */
const BIOMES = [
  { from: 0, ground: '#3fae58', props: ['bush', 'flower', 'flower', 'tuft'] },      // трава
  { from: 100, ground: '#d9b46d', props: ['cactus', 'rock', 'tuft'] },             // песок
  { from: 500, ground: '#dcecf7', props: ['pine', 'pine', 'mound', 'rock'] },      // снег
];

/** Окружение в точке ленты `x`: тот же стык, что и у цвета земли. */
function biomeAt(x) {
  let b = BIOMES[0];
  for (let i = 1; i < BIOMES.length; i++) {
    const at = ROAD_STEPS.findIndex((s) => s.at >= BIOMES[i].from);
    if (at >= 0 && x >= stopX(at) - STEP_W / 2) b = BIOMES[i];
  }
  return b;
}

/** Земля: перекрёстный переход между окружениями на стыке соседних этапов. */
function groundStyle(width) {
  const parts = [`${BIOMES[0].ground} 0px`];
  for (let i = 1; i < BIOMES.length; i++) {
    const at = ROAD_STEPS.findIndex((s) => s.at >= BIOMES[i].from);
    const x = at < 0 ? width : stopX(at) - STEP_W / 2;
    parts.push(`${BIOMES[i - 1].ground} ${x - 70}px`, `${BIOMES[i].ground} ${x + 70}px`);
  }
  const shade = 'linear-gradient(180deg, rgba(255,255,255,.14), rgba(0,0,0,.18))';
  return `${shade}, linear-gradient(90deg, ${parts.join(', ')})`;
}

/* ---------- убранство ---------- */

/** Детерминированный «случай»: убранство одно и то же при каждом открытии. */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

/** Небо: холмы у горизонта и облака. Тихий фон — наград он не перебивает. */
function sky(width) {
  const box = node('div', 'tr-sky');
  const r = rng(7);
  for (let x = -60; x < width; x += 150 + r() * 120) {
    const h = node('i', 'tr-hill');
    const w = 220 + r() * 160;
    h.style.cssText = `left:${x}px;width:${w}px;height:${44 + r() * 44}px;opacity:${(.55 + r() * .4).toFixed(2)}`;
    box.appendChild(h);
  }
  for (let x = 40; x < width; x += 220 + r() * 260) {
    const c = node('i', 'tr-cloud');
    const k = 0.7 + r() * 0.8;
    c.style.cssText = `left:${x}px;top:${10 + r() * 90}px;--k:${k.toFixed(2)}`;
    box.appendChild(c);
  }
  return box;
}

const PROPS = {
  bush: '<circle cx="9" cy="16" r="8" fill="#2f8f47"/><circle cx="19" cy="14" r="10" fill="#3aa356"/><circle cx="26" cy="18" r="6" fill="#2f8f47"/><circle cx="16" cy="9" r="3" fill="#6fd184" opacity=".7"/>',
  flower: '<path d="M16 30V14" stroke="#2b7a3d" stroke-width="3" stroke-linecap="round"/><g fill="#ffd23f"><circle cx="16" cy="7" r="4"/><circle cx="10" cy="12" r="4"/><circle cx="22" cy="12" r="4"/><circle cx="12" cy="18" r="0"/></g><circle cx="16" cy="11" r="3.6" fill="#ff6f91"/>',
  tuft: '<path d="M4 22l4-12 4 12M12 22l4-16 4 16M20 22l4-10 4 10" fill="#2f8f47"/>',
  cactus: '<rect x="12" y="4" width="9" height="28" rx="4.5" fill="#3f9d54"/><rect x="3" y="12" width="7" height="12" rx="3.5" fill="#3f9d54"/><rect x="21" y="9" width="7" height="12" rx="3.5" fill="#3f9d54"/><rect x="5" y="20" width="12" height="6" rx="3" fill="#3f9d54"/>',
  rock: '<path d="M2 24l5-12 10-4 10 6 3 10z" fill="#9aa5b1"/><path d="M7 12l10-4 4 8z" fill="#c1cad3"/>',
  pine: '<path d="M16 2l9 12h-5l8 10H4l8-10H7z" fill="#2c7a56"/><path d="M16 2l5 7h-10zM16 12l5.5 6h-11z" fill="#eef8ff"/><rect x="14" y="24" width="4" height="6" fill="#6b4a2b"/>',
  mound: '<path d="M0 22c4-14 22-14 30 0z" fill="#fff"/><path d="M5 18c4-6 14-6 18-1" fill="none" stroke="#bcd6ec" stroke-width="2"/>',
};

/** Кусты, цветы, кактусы и ёлки по земле под дорогой: тип — по окружению. */
function props(width) {
  const box = node('div', 'tr-props');
  const r = rng(31);
  for (let x = 30; x < width; x += 46 + r() * 70) {
    const list = biomeAt(x).props;
    const kind = list[Math.floor(r() * list.length)];
    const k = 0.8 + r() * 0.6;
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 32 32');
    el.setAttribute('class', 'tr-prop');
    el.style.cssText = `left:${x}px;bottom:${(2 + r() * 20).toFixed(0)}px;--k:${k.toFixed(2)}`;
    el.innerHTML = PROPS[kind];
    box.appendChild(el);
  }
  return box;
}

function track() {
  const scroll = node('div', 'tr-scroll');
  const lane = node('div', 'tr-track');
  const width = stopX(ROAD_STEPS.length - 1) + PAD;
  lane.style.width = width + 'px';

  lane.appendChild(sky(width));
  const ground = node('div', 'tr-ground');
  ground.style.background = groundStyle(width);
  lane.appendChild(ground);
  lane.appendChild(props(width));

  /* Сама дорога: прямая — контур и песок. Пройденное — по рекорду, как
     и сами этапы: текущий счёт может стоять позади рекорда, и маркер тогда
     честно окажется внутри пройденного. */
  const doneTo = trophyX(Profile.trophyBest);
  const line = (to) => `M0,60 L${to},60`;
  const road = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  road.setAttribute('class', 'tr-road');
  road.setAttribute('width', width);
  road.setAttribute('height', 120);
  road.innerHTML = `<path d="${line(width)}" class="tr-road-edge"/><path d="${line(width)}" class="tr-road-sand"/>` +
    (doneTo > 0 ? `<path d="${line(doneTo)}" class="tr-road-done"/>` : '');
  lane.appendChild(road);

  lane.appendChild(stop(-1, 0, Profile.trophyBest >= 0));
  ROAD_STEPS.forEach((step, i) => {
    lane.appendChild(stop(i, step.at, Profile.trophyBest >= step.at));
    lane.appendChild(column(step, i));
  });

  /* Игрок стоит на дороге в своём облике, а не абстрактным маркером. */
  const total = Profile.totalTrophies;
  const x = trophyX(total);
  const marker = node('div', 'tr-marker');
  marker.style.left = x + 'px';
  const cv = node('canvas');
  /* Кадр `lobby` с запасом над головой: в `full` обрезались шапки и антенны.
     Число трофеев рядом с игроком не пишем — оно и так в шапке страницы. */
  preview(cv, getHero(Profile.hero), 84, 112, 'lobby', false, { skin: Profile.skin(Profile.hero) });
  marker.append(cv);
  lane.appendChild(marker);

  scroll.appendChild(lane);
  return scroll;
}

/** Узел на дороге: число трофеев внутри него, у старта — кубок. */
function stop(i, at, reached) {
  const box = node('div', 'tr-stop' + (reached ? ' is-reached' : ''));
  const x = stopX(i);
  box.style.left = x + 'px';
  const dot = node('span', 'tr-node');
  if (i < 0) dot.appendChild(iconEl('trophy', 28, reached ? '#3a2b00' : '#cfe3f2'));
  else dot.textContent = String(at);
  box.appendChild(dot);
  return box;
}

/** Награда этапа: иконка на лёгком круге, подпись и, если готова, «Забрать». */
function column(step, i) {
  const status = Profile.roadStatus(step.at);
  const col = node('div', `tr-step is-${status}`);
  col.dataset.at = step.at;
  col.style.left = stopX(i) + 'px';

  const card = node('article', 'tr-card tr-card--' + step.kind);
  const face = faceOf(step);
  const art = node('div', 'tr-art');
  art.appendChild(roadArt(step));
  const cap = node('div', 'tr-cap');
  cap.append(node('b', 'tr-amount', face.title), node('small', 'tr-label', face.label));
  card.append(art, cap);
  if (status === 'claimed') card.appendChild(node('span', 'tr-check'));
  if (status === 'locked' && (step.kind === 'hero' || step.kind === 'mode')) {
    const lock = node('span', 'tr-lock');
    lock.appendChild(iconEl('lock', 22, '#cfe3f2'));
    card.appendChild(lock);
  }
  col.appendChild(card);

  if (status === 'ready') {
    const claim = node('button', 'btn btn--gold tr-claim', 'ЗАБРАТЬ');
    claim.type = 'button';
    claim.onclick = () => claimStep(step);
    col.appendChild(claim);
  }
  if (status === 'soon') col.appendChild(node('span', 'tr-soon', 'СКОРО В ИГРЕ'));
  return col;
}

/** Картинка награды на дороге — мельче, чем в окне «открылось»: на круге.
    Бойца рисуем живым спрайтом, как в лобби, а не портретом из сетки. */
function roadArt(step) {
  if (step.kind === 'coins') return iconEl('coin', 58);
  if (step.kind === 'power') return iconEl('power', 58);
  if (step.kind === 'gems') return iconEl('gems', 58);
  if (step.kind === 'hero') {
    /* Спрайт стоит на круге-подставке, а не вписан в рамку: канвас выше круга,
       поэтому шапка и антенна не режутся. */
    const cv = node('canvas');
    preview(cv, getHero(step.id), 108, 144, 'lobby');
    return cv;
  }
  if (step.kind === 'mode') return modeIcons(step, step.ids.length > 1 ? 32 : 60);
  return boxCanvas(step.size, 84, 70);
}

/* У набора режимов своего цвета в MODE_UI нет. Берём тёплый, общий для
   командных режимов этого этапа: красная зона, жёлтый сейф, оранжевый нокаут. */
const GROUP_COLOR = '#e0703a';

/** Значки режимов этапа в ряд: одиночный — один крупный, набор — по размеру `size`. */
function modeIcons(step, size) {
  const row = node('span', 'tr-modes');
  for (const id of step.ids) row.appendChild(iconEl(modeUi(id).icon, size));
  return row;
}

/** Как выглядит награда: картинка, крупная подпись, мелкая подпись, цвет. */
function faceOf(step) {
  if (step.kind === 'coins') {
    return { art: () => iconEl('coin', 84), title: String(step.amount), label: 'МОНЕТЫ' };
  }
  if (step.kind === 'power') {
    return { art: () => iconEl('power', 84), title: String(step.amount), label: 'ОЧКИ СИЛЫ' };
  }
  if (step.kind === 'gems') {
    return { art: () => iconEl('gems', 84), title: String(step.amount), label: 'ГЕМЫ' };
  }
  if (step.kind === 'hero') {
    const hero = getHero(step.id);
    const rarity = rarityOf(hero);
    return {
      /* Без своей подложки: карточка уже залита цветом редкости. */
      art: () => { const cv = node('canvas'); drawPortrait(cv, hero, 150, 118, false); return cv; },
      title: hero.name, label: 'БОЕЦ · ' + rarity.name.toUpperCase(), color: rarity.color,
    };
  }
  if (step.kind === 'mode' && step.ids.length > 1) {
    return {
      art: () => modeIcons(step, 44), title: step.name, label: 'НОВЫЕ РЕЖИМЫ', color: GROUP_COLOR,
      names: step.ids.map((id) => modeUi(id).name).join(' · '),
    };
  }
  if (step.kind === 'mode') {
    const ui = modeUi(step.ids[0]);
    return { art: () => modeIcons(step, 84), title: ui.name, label: 'НОВЫЙ РЕЖИМ', color: ui.color };
  }
  return { art: () => boxCanvas(step.size, 150, 124), title: boxType(step.size).name, label: 'НАГРАДА', color: boxLook(step.size).tile };
}

function claimStep(step) {
  const got = Profile.claimRoad(step.at);
  if (!got) return;
  /* Ящик уже начислен в claimRoad — экран только показывает, что выпало.
     Страница за ним перерисовывается сразу, а кошелёк — после закрытия,
     чтобы цифры в шапке не выдали содержимое раньше анимации. */
  if (got.loot) {
    refreshTrophyPage();
    openBox({ kind: step.size, loot: got.loot, onClose: () => { hooks.onClaim?.(); refreshTrophyPage(); } });
    return;
  }
  Sfx.cheer();
  hooks.onClaim?.();
  refreshTrophyPage();
  if (step.kind === 'hero' || step.kind === 'mode') openReveal(step);
}

/* ---------- прокрутка ---------- */

/**
 * Колесо листает ленту вбок, а мышь тащит её. Лента — единственное, что на
 * странице прокручивается, а вертикальной прокрутки у неё нет: без этого
 * колесо мыши, главный способ листать на компьютере, просто не работало бы.
 *
 * Перетаскивание начинается только после нескольких пикселей сдвига —
 * иначе любой клик по «Забрать» с дрожью руки превращался бы в рывок ленты
 * и терял нажатие.
 */
export function wireScroll(scroll) {
  scroll.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    scroll.scrollLeft += e.deltaY;
  }, { passive: false });

  let drag = null;
  scroll.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: scroll.scrollLeft, moved: false, id: e.pointerId };
  });
  scroll.addEventListener('pointermove', (e) => {
    if (!drag) return;
    /* Сцена масштабирована целиком (--ui-scale), а сдвиг мыши приходит
       в пикселях окна: переводим его в пиксели ленты. */
    const scale = scroll.getBoundingClientRect().width / scroll.offsetWidth || 1;
    const dx = (e.clientX - drag.x) / scale;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) { drag.moved = true; scroll.setPointerCapture(drag.id); scroll.classList.add('is-dragging'); }
    scroll.scrollLeft = drag.left - dx;
  });
  const end = () => {
    if (drag?.moved) {
      /* Отпускание после перетаскивания браузер всё равно считает кликом
         по тому, что под курсором. Глотаем ровно один такой клик — и только
         сразу после отпускания: если клика не случилось, висящий перехватчик
         съел бы следующее настоящее нажатие на «Забрать». */
      const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
      scroll.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => scroll.removeEventListener('click', swallow, { capture: true }), 0);
    }
    scroll.classList.remove('is-dragging');
    drag = null;
  };
  scroll.addEventListener('pointerup', end);
  scroll.addEventListener('pointercancel', end);
}

/* ---------- слои ---------- */

/**
 * Слой поверх страницы; закрывается кнопкой, кликом мимо и Escape. Общий для
 * страниц с лентой наград — пути трофеев и пасса, — отличаются они экраном.
 */
export function layer(title, content, actions, screenId = 's-trophies') {
  const screen = document.getElementById(screenId);
  screen.querySelector('.pf-picker')?.remove();
  const box = node('div', 'pf-picker');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);
  const panel = node('div', 'pf-picker-panel tr-layer');
  const close = () => box.remove();
  const row = node('div', 'pf-picker-actions');
  for (const [label, cls, act] of actions) {
    const b = node('button', 'btn ' + cls, label);
    b.type = 'button';
    b.onclick = () => { Sfx.tap(); close(); act?.(); };
    row.appendChild(b);
  }
  panel.append(node('h2', '', title), content, row);
  box.appendChild(panel);
  box.onclick = (e) => { if (e.target === box) close(); };
  box.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  screen.appendChild(box);
  row.querySelector('button')?.focus();
}

/** Открылся боец или режим — это событие, а не строчка в кошельке. */
function openReveal(step) {
  const face = faceOf(step);
  const art = node('div', 'tr-reveal');
  art.style.setProperty('--rc', face.color);
  const pic = node('div', 'tr-reveal-art');
  if (step.kind === 'hero') {
    const cv = node('canvas');
    drawPortrait(cv, getHero(step.id), 300, 220, false);
    pic.appendChild(cv);
  } else {
    pic.appendChild(modeIcons(step, step.ids.length > 1 ? 90 : 150));
  }
  art.append(pic, node('b', '', face.title), node('small', '', face.names || face.label));
  const actions = step.kind === 'hero' && hooks.openHero
    ? [['К БОЙЦУ', 'btn--green', () => hooks.openHero(step.id)], ['ОТЛИЧНО', 'btn--gold']]
    : [['ОТЛИЧНО', 'btn--gold']];
  const title = step.kind === 'hero' ? 'НОВЫЙ БОЕЦ!' : step.ids.length > 1 ? 'НОВЫЕ РЕЖИМЫ!' : 'НОВЫЙ РЕЖИМ!';
  layer(title, art, actions);
}

/** Таблица начисления — справка, а не часть пути, поэтому живёт в слое. */
function openRules() {
  const hero = getHero(Profile.hero);
  const band = trophyBand(Profile.trophies());
  const box = node('div', 'trophy-rules');
  box.innerHTML = `<p>Общий счёт — сумма трофеев всех бойцов. Этапы пути открываются по рекорду: поражения их не закрывают.</p><p>${hero.name} · ${Profile.trophies()} трофеев. Расчёт зависит от трофеев бойца перед матчем. Командные режимы: ничья 0. Столкновение: награда за место среди 10 участников; в парном место пары из пяти стоит как 1, 3, 5, 7 и 9 место. Полигон на трофеи не влияет.</p><div class="rules-scroll"><table><caption>Текущий диапазон выделен. Числа со знаком минус — потери.</caption><thead><tr><th scope="col">Трофеи бойца</th><th scope="col">3 на 3<br>победа</th><th scope="col">3 на 3<br>поражение</th>${TROPHY_BANDS[0].places.map((_, i) => `<th scope="col">${i + 1} место</th>`).join('')}</tr></thead><tbody>${TROPHY_BANDS.map((b) => `<tr class="${b === band ? 'active-band' : ''}"><th scope="row">${b.label}${b === band ? ' •' : ''}</th><td class="gain">${signedTrophies(b.gemWin)}</td><td class="loss">${signedTrophies(b.gemLoss)}</td>${b.places.map((n) => `<td class="${n < 0 ? 'loss' : n > 0 ? 'gain' : ''}">${signedTrophies(n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>До 100 трофеев потерь нет. С 750 победа приносит меньше, а поражение стоит больше. Серия побед добавляет трофеи сверху. Счёт бойца никогда не опускается ниже нуля.</p>`;
  layer('ПРАВИЛА НАЧИСЛЕНИЯ', box, [['ЗАКРЫТЬ', 'btn--ghost']]);
}
