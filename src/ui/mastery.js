import { getHero } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';
import { drawIcon } from '@as/ui/cosmetics.js';
import { canvasOf } from '@as/ui/lobby.js';
import { wireScroll } from '@as/ui/road.js';
import { masteryBadge } from '@as/ui/masterybadge.js';
import { preview, dropDeadPreviews } from '@as/ui/previews.js';
import {
  MASTERY_AT, MASTERY_MAX, masteryLevel, masteryFill, masteryName, rewardOf, masteryIconId, masteryTitleId, titleText,
} from '@as/progression/mastery.js';

/**
 * Страница мастерства бойца: слева он сам, справа лента из девяти уровней —
 * награда, значок и очки, при которых уровень открывается. Раскладка по
 * референсу оригинала; лента листается колесом и перетаскиванием так же,
 * как Trophy Road (`wireScroll` оттуда же).
 *
 * Страница собирается заново после каждого «Забрать»: меняются сразу
 * кошелёк, счётчик готовых наград и сама карточка. Позиция ленты
 * при этом сохраняется.
 */

const COL = 190;     // шаг ленты: карточка 160 и воздух между соседями
const PAD = 100;     // поля по краям, чтобы первый и последний уровень не липли к краю

/** Центр столбца уровня `level`; нулевой — виртуальный старт на шаг левее первого. */
const centerX = (level) => PAD + (level - 0.5) * COL;

/** Где на ленте стоит счёт `points`: между соседними уровнями — пропорционально. */
function pointsX(points) {
  const level = masteryLevel(points);
  if (level >= MASTERY_MAX) return centerX(MASTERY_MAX);
  return centerX(level) + masteryFill(points) * COL;
}

let state = { heroId: null, onClaim: null };

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * `open` — страницу открыли, а не пересобрали после «Забрать»: тогда лента
 * встаёт на первую готовую награду, а если таких нет — на ближайший
 * неполученный уровень.
 */
export function refreshMasteryPage({ heroId, onClaim, open = false } = {}) {
  const root = document.getElementById('masteryContent');
  if (!root) return;
  if (heroId) state.heroId = heroId;
  if (onClaim) state.onClaim = onClaim;
  const id = state.heroId;
  if (!id) return;
  const hero = getHero(id);
  const keep = root.querySelector('.ms-scroll')?.scrollLeft ?? 0;

  dropDeadPreviews();
  const stage = node('canvas', 'ms-stage-art');
  /* Въезд только при открытии страницы: после «Забрать» страница собирается
     заново, и повторять въезд на каждом нажатии значило бы дёргать глаз. */
  root.className = open ? 'ms is-enter' : 'ms';
  root.style.setProperty('--rc', rarityOf(hero).color);
  root.replaceChildren(stagePanel(hero, stage), main(hero));
  preview(stage, hero, 340, 440, 'lobby', false, { skin: Profile.skin(id) });

  const scroll = root.querySelector('.ms-scroll');
  wireScroll(scroll);
  if (!open) { scroll.scrollLeft = keep; return; }
  const ready = firstReady(id);
  const target = ready ?? Math.min(MASTERY_MAX, masteryLevel(Profile.mastery(id)) + 1);
  scroll.scrollLeft = Math.max(0, centerX(target) - scroll.clientWidth / 2);
}

function firstReady(id) {
  for (let level = 1; level <= MASTERY_MAX; level++) if (Profile.masteryStatus(id, level) === 'ready') return level;
  return null;
}

function stagePanel(hero, canvas) {
  const box = node('section', 'ms-hero');
  const level = Profile.masteryLevel(hero.id);
  box.append(canvas, node('b', 'ms-hero-name', hero.name));
  const tier = node('div', 'ms-hero-tier');
  tier.append(masteryBadge(level, 44), node('span', '', masteryName(level)));
  box.appendChild(tier);
  return box;
}

function main(hero) {
  const id = hero.id;
  const points = Profile.mastery(id);
  const level = masteryLevel(points);
  const box = node('section', 'ms-main');

  const head = node('div', 'ms-head');
  head.appendChild(masteryBadge(level, 76));
  const name = node('div', 'ms-title');
  name.append(node('small', '', 'МАСТЕРСТВО'), node('b', '', hero.name), node('em', '', masteryName(level)));
  head.append(name);

  const ready = Profile.masteryReady(id);
  if (ready) {
    const go = node('button', 'btn btn--gold btn--small ms-ready', `НАГРАД: ${ready}`);
    go.type = 'button';
    go.onclick = () => {
      Sfx.tap();
      const scroll = document.querySelector('#masteryContent .ms-scroll');
      scroll.scrollTo({ left: Math.max(0, centerX(firstReady(id)) - scroll.clientWidth / 2), behavior: 'smooth' });
    };
    head.appendChild(go);
  }
  box.append(head, track(hero, points), node('p', 'ms-note',
    'Очки даёт каждый бой этим бойцом: чем больше у него трофеев, тем больше очков. Победа и первая четвёрка — полностью, «Лучшему игроку» победившей команды — на треть больше. Очки не отнимаются.'));
  return box;
}

function track(hero, points) {
  const scroll = node('div', 'ms-scroll');
  const lane = node('div', 'ms-track');
  lane.style.width = PAD * 2 + COL * MASTERY_MAX + 'px';

  const line = node('div', 'ms-line');
  const fill = node('i');
  fill.style.width = Math.max(0, pointsX(points)) + 'px';
  line.appendChild(fill);
  lane.appendChild(line);

  for (let level = 1; level <= MASTERY_MAX; level++) lane.appendChild(column(hero, level));
  lane.appendChild(here(points));
  scroll.appendChild(lane);
  return scroll;
}

/**
 * Сколько очков сейчас — текстом в рамке под полосой, со стрелкой на то место
 * полосы, до которого дошла заливка. Отдельная полоска в шапке читалась
 * второй копией той же шкалы; здесь число стоит там, где его ищут глазами.
 */
function here(points) {
  const x = Math.max(0, pointsX(points));
  const next = MASTERY_AT[masteryLevel(points)];
  const wrap = node('div', 'ms-here');
  wrap.style.left = x + 'px';
  // у левого края рамка не должна вылезать за ленту, а стрелка остаётся на своём месте
  wrap.style.setProperty('--shift', Math.max(0, 96 - x) + 'px');
  wrap.appendChild(node('span', 'ms-here-box', next ? `${points} / ${next}` : `${points} · МАКСИМУМ`));
  return wrap;
}

function column(hero, level) {
  const id = hero.id;
  const status = Profile.masteryStatus(id, level);
  const col = node('div', `ms-step is-${status}`);
  col.style.left = centerX(level) + 'px';
  col.dataset.level = level;
  col.style.setProperty('--i', level);   // порядок въезда слева направо

  const card = node('article', 'ms-card');
  card.append(art(hero, level), node('small', 'ms-label', labelOf(level, id)));
  if (status === 'claimed') card.appendChild(node('span', 'ms-check'));
  col.appendChild(card);

  if (status === 'ready') {
    const claim = node('button', 'btn btn--gold ms-claim', 'ЗАБРАТЬ');
    claim.type = 'button';
    claim.onclick = () => claimLevel(hero, level);
    col.appendChild(claim);
  }

  const mark = node('div', 'ms-mark');
  mark.append(masteryBadge(level, 58), node('small', '', String(MASTERY_AT[level - 1])));
  col.appendChild(mark);
  return col;
}

function claimLevel(hero, level) {
  if (!Profile.claimMastery(hero.id, level)) return;
  Sfx.cheer();
  state.onClaim?.();
  refreshMasteryPage();
}

function labelOf(level, heroId) {
  const kinds = rewardOf(level, heroId).map((it) => it.kind);
  if (kinds.includes('soon')) return 'СКОРО: СКИН';
  if (kinds.includes('skin')) return 'ЭПИЧЕСКИЙ СКИН';
  if (kinds.includes('icon')) return 'ИКОНКА ПРОФИЛЯ';
  if (kinds.includes('title')) return 'ТИТУЛ';
  if (kinds.length > 1) return 'НАБОР';
  return kinds[0] === 'power' ? 'ОЧКИ СИЛЫ' : kinds[0] === 'gems' ? 'ГЕМЫ' : 'МОНЕТЫ';
}

/** Картинка награды: ресурсы крупно с числом, иконка — сама иконка, титул — его слово. */
function art(hero, level) {
  const box = node('div', 'ms-art');
  const list = rewardOf(level, hero.id);
  const single = list.length === 1;
  for (const it of list) {
    if (it.kind === 'soon') {
      /* Скин этого бойца ещё не нарисован: карточка занимает место на ленте, но забирать нечего. */
      box.appendChild(node('b', 'ms-soon', 'СКИН'));
    } else if (it.kind === 'skin') {
      /* Боец в этом скине, живой: награда — облик, и по цифрам его не показать.
         Кадр `lobby` с запасом над головой: кивер и медвежья шапка выше обычного. */
      const view = node('canvas', 'ms-skin-art');
      preview(view, hero, 150, 118, 'lobby', false, { skin: it.id });
      box.appendChild(view);
    } else if (it.kind === 'icon') {
      box.appendChild(canvasOf(96, 96, (ctx) => drawIcon(ctx, masteryIconId(hero.id), 0, 0, 96)));
    } else if (it.kind === 'title') {
      box.appendChild(node('b', 'ms-title-word', titleText(masteryTitleId(hero.id))));
    } else {
      const cell = node('span', 'ms-gift');
      cell.append(iconEl(it.kind === 'power' ? 'power' : it.kind === 'gems' ? 'gems' : 'coin', single ? 78 : 48), node('b', '', String(it.amount)));
      box.appendChild(cell);
    }
  }
  return box;
}
