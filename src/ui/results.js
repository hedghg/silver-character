import { matchStats } from '@as/progression/matchstats.js';
import { iconEl } from '@as/ui/icons.js';
import { modeUi } from '@as/ui/modeui.js';
import { Sfx } from '@as/core/audio.js';

/**
 * Экран результата. Два кадра, как у референса:
 *
 *   1. команда — свои слева на синем, соперники справа на красном, под каждым
 *      убийства, смерти и урон, у лучших титул, у одного «Лучший игрок»;
 *   2. ранг — твой боец крупно в центре, трофеи и серия сверху слева, лесенка
 *      ранга под ними, прогресс заданий внизу слева.
 *
 * В Столкновении и на полигоне команды нет, и экран открывается сразу
 * вторым кадром.
 *
 * Переход между кадрами — не смена экрана, а один и тот же экран в другом
 * состоянии (класс `is-rank`): свои уезжают влево, красная половина — вправо,
 * а твой боец остаётся тем же живым превью и переезжает из своего слота
 * в центр. Потому он и лежит отдельно от слотов: элемент, который исчезает
 * вместе со слотом, переехать не может.
 *
 * Раскладка — абсолютными координатами в кадре 1200×675. Кадр не резиновый
 * (см. #stage), поэтому место бойца в обоих состояниях известно заранее,
 * и переезд — это переход между двумя числами, а не замер DOM.
 */

const ALLY = { w: 220, hero: 195, h: 260, x0: 12, gap: 8, top: 148, card: 412 };
const FOE = { w: 146, hero: 135, h: 180, x0: 732, gap: 6, top: 196, card: 376 };
const BIG = { w: 300, h: 400, x: 450, y: 118 };

/**
 * `onRank` — зовётся, когда открылся кадр ранга: с него начинается
 * анимация значка и полоски (ui/resultrank.js).
 * `me` — { name } из профиля: бой зовёт игрока по имени героя, а экран
 * должен звать его так же, как карточки перед боем. `preview(canvas, hero,
 * w, h, pose)` — живое превью из меню: кадр анимации один на всё меню.
 */
export function showResults({ game, me, preview, onRank }) {
  const root = document.getElementById('s-result');
  const f = game.finished;
  const { rows, solo } = matchStats(game);
  const mine = rows.find((r) => r.me);
  if (mine) mine.name = me.name;

  root.classList.remove('is-rank', 'is-solo', 'win', 'lose', 'draw');
  root.classList.add(f.draw ? 'draw' : f.win ? 'win' : 'lose');

  const title = document.getElementById('resTitle');
  title.textContent = solo && f.place ? 'РАНГ: ' + f.place : f.title;
  const mode = document.getElementById('resMode');
  const ui = modeUi(game.mode.id);
  mode.replaceChildren(iconEl(ui.icon, 34), document.createTextNode(ui.name));

  const team = document.getElementById('resTeam');
  team.replaceChildren();
  const hero = document.getElementById('resHero');
  hero.replaceChildren();

  /* Канвас бойца каждый раз новый: старый вместе со своим превью уходит из
     документа, и меню его забывает само. */
  const big = document.createElement('canvas');
  hero.appendChild(big);
  if (mine) preview(big, mine.hero, BIG.w, BIG.h, { phase: 0, skin: mine.skin });

  document.getElementById('resMe').replaceChildren(...(mine ? meCard(mine) : []));

  if (solo || !mine) {
    root.classList.add('is-solo');
    jump(hero, BIG.x, BIG.y, 1);
    /* Второй кадр включаем через кадр: класс, выставленный в тот же миг,
       когда экран перестал быть display:none, переходов не запускает,
       и карточка с наградой просто стояли бы на месте. */
    requestAnimationFrame(() => requestAnimationFrame(() => { root.classList.add('is-rank'); onRank?.(); }));
    return;
  }

  /* Игрок — в середине своих, как на карточках перед боем: взгляд после
     въезда падает туда первым. */
  const friends = rows.filter((r) => r.ally);
  friends.splice(Math.floor(friends.length / 2), 0, mine);
  const foes = rows.filter((r) => !r.me && !r.ally);

  friends.forEach((r, i) => {
    const x = ALLY.x0 + i * (ALLY.w + ALLY.gap);
    team.appendChild(slot(r, x, ALLY, 'ally', i, preview));
    if (r.me) jump(hero, x + (ALLY.w - ALLY.hero) / 2, ALLY.top, ALLY.hero / BIG.w);
  });
  foes.forEach((r, i) => {
    const x = FOE.x0 + i * (FOE.w + FOE.gap);
    team.appendChild(slot(r, x, FOE, 'foe', i, preview));
  });

  const next = document.getElementById('resNext');
  next.onclick = () => {
    if (root.classList.contains('is-rank')) return;
    Sfx.tap();
    root.classList.add('is-rank');
    place(hero, BIG.x, BIG.y, 1);
    onRank?.();
  };
}

function place(el, x, y, s) {
  el.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

/* Поставить без переезда. С прошлого матча боец стоит в центре, и без этого
   новый экран начинался бы с того, что он уползает из центра в свой слот. */
function jump(el, x, y, s) {
  el.style.transition = 'none';
  place(el, x, y, s);
  void el.offsetWidth;
  el.style.transition = '';
}

/** Слот: боец, тень под ним, карточка и подписи. Игрока в слоте нет — только место. */
function slot(row, x, L, side, i, preview) {
  const el = document.createElement('div');
  el.className = 'res-slot res-slot--' + side + (row.me ? ' is-me' : '') + (row.star ? ' is-star' : '');
  el.style.left = x + 'px';
  el.style.width = L.w + 'px';
  el.style.setProperty('--d', (0.08 + i * 0.07) + 's');

  if (row.star) {
    const glow = document.createElement('div');
    glow.className = 'res-glow';
    glow.style.top = L.top + 'px';
    glow.style.height = (L.card - L.top) + 'px';
    el.appendChild(glow);
  }

  const shadow = document.createElement('div');
  shadow.className = 'res-shadow';
  shadow.style.top = (L.top + L.h * 0.9) + 'px';
  el.appendChild(shadow);

  if (!row.me) {
    const cv = document.createElement('canvas');
    cv.className = 'res-figure';
    cv.style.top = L.top + 'px';
    cv.style.left = (L.w - L.hero) / 2 + 'px';
    el.appendChild(cv);
    preview(cv, row.hero, L.hero, L.h, { phase: row.id * 1.7, flip: side === 'foe', skin: row.skin });
  }

  const small = side === 'foe';
  const card = statCard(row, small);
  card.style.top = L.card + 'px';
  el.appendChild(card);

  if (row.star) {
    const star = document.createElement('div');
    star.className = 'res-star';
    star.textContent = 'ЛУЧШИЙ ИГРОК';
    star.style.top = (L.card - (small ? 22 : 30)) + 'px';
    el.appendChild(star);
  }
  if (row.title) {
    const t = document.createElement('div');
    t.className = 'res-title';
    t.textContent = row.title;
    t.style.top = (L.card + (small ? 94 : 128)) + 'px';
    el.appendChild(t);
  }
  return el;
}

/** Карточка: имя, убийства и смерти, урон. */
function statCard(row, small) {
  const card = document.createElement('div');
  card.className = 'res-card' + (small ? ' res-card--small' : '') + (row.me ? ' is-me' : '');

  const head = document.createElement('div');
  head.className = 'res-card-name';
  const name = document.createElement('span');
  name.textContent = row.name;
  head.appendChild(name);
  card.append(head, statRow(row, small), damageRow(row, small));
  return card;
}

function statRow(row, small) {
  const box = document.createElement('div');
  box.className = 'res-card-stats';
  for (const [icon, n, label] of [['takedown', row.kills, 'убийств'], ['death', row.deaths, 'смертей']]) {
    const cell = document.createElement('span');
    cell.title = label;
    const b = document.createElement('b');
    b.textContent = n;
    cell.append(iconEl(icon, small ? 22 : 32), b);
    box.appendChild(cell);
  }
  return box;
}

function damageRow(row, small) {
  const box = document.createElement('div');
  box.className = 'res-card-dmg';
  box.title = 'урон';
  const b = document.createElement('b');
  b.textContent = row.damage;
  box.append(iconEl('damage', small ? 20 : 28), b);
  return box;
}

/** Карточка второго кадра: та же, но крупнее, с бойцом под именем и титулом. */
function meCard(row) {
  const card = statCard(row, false);
  card.classList.add('res-card--big');
  const sub = document.createElement('div');
  sub.className = 'res-card-sub';
  sub.textContent = row.hero.name;
  card.children[0].after(sub);
  const out = [card];
  if (row.title) {
    const t = document.createElement('div');
    t.className = 'res-title';
    t.textContent = row.title;
    out.push(t);
  }
  return out;
}
