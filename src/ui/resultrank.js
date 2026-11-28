import { iconEl } from '@as/ui/icons.js';
import { Profile } from '@as/ui/profile.js';
import { platform } from '@as/platform/index.js';
import { plaqueDue, PLAQUE_COINS } from '@as/progression/adrewards.js';
import { Sfx } from '@as/core/audio.js';
import { rankBadge, RANK_TIERS } from '@as/ui/rankbadge.js';
import { heroRank, rankFill, RANK_STEPS, signedTrophies } from '@as/progression/trophies.js';
import { masteryBadge } from '@as/ui/masterybadge.js';
import { MASTERY_AT, MASTERY_MAX, masteryFill, STAR_BONUS } from '@as/progression/mastery.js';

/**
 * Награда за матч на втором кадре результата: сколько трофеев дал бой, серия
 * побед и лесенка ранга — значок и полоска до следующего ранга. Звука нет
 * нарочно: результат идёт поверх музыки меню, и ещё один сигнал спорил бы с ней.
 *
 * Значок и полоска стартуют с состояния ДО боя и приезжают в состояние ПОСЛЕ
 * (`play`), поэтому строятся заранее, а играют, когда кадр уже на месте.
 * Трофеи до боя восстанавливаются из награды: `heroTrophies` — уже после,
 * `trophies` — сколько дал бой (а не «сколько хотел дать»: у нуля поражение
 * не уводит в минус, и разность честная).
 */

const BADGE = 84;   // значок ранга; значок мастерства в окошке справа такой же
const TOP_RANK = RANK_STEPS.length;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

/** Порог, к которому идёт полоска на этом ранге; на вершине шкалы его нет. */
const goalOf = (rank) => RANK_STEPS[rank];

const numText = (t, rank) => (goalOf(rank) === undefined ? String(t) : `${t}/${goalOf(rank)}`);

/** Плавное число: полоска и счёт бегут вместе, и цифра не отстаёт от заливки. */
function tween(from, to, ms, set) {
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      set(Math.round(from + (to - from) * (1 - (1 - k) * (1 - k))));
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}

/** Ряд «+трофеи» и серия побед. */
function buildGain(reward) {
  const box = document.getElementById('resGain');
  box.replaceChildren();
  const base = reward.trophies - (reward.streakBonus || 0);
  const chip = node('div', 'res-chip' + (base < 0 ? ' is-loss' : ''));
  chip.append(iconEl('trophy', 34), node('b', '', signedTrophies(base)));
  box.appendChild(chip);

  const lost = !reward.streakBonus && reward.streakLost >= 2;
  if (!reward.streakBonus && !lost) return;
  const streak = node('div', 'res-streak' + (lost ? ' is-lost' : ''));
  const flame = node('span', 'res-flame');
  flame.append(iconEl('fire', 58), node('b', '', String(lost ? reward.streakLost : reward.streak)));
  streak.append(flame, node('span', 'res-ribbon', lost ? 'СЕРИЯ ПРЕРВАНА' : 'СЕРИЯ ПОБЕД'));
  if (!lost) {
    const bonus = node('span', 'res-streak-bonus');
    bonus.append(iconEl('trophy', 30), node('b', '', signedTrophies(reward.streakBonus)));
    streak.appendChild(bonus);
  }
  box.appendChild(streak);
  if (lost) box.appendChild(saveButton(reward, streak));
}

/**
 * Видео за награду: вернуть серию, прерванную поражением. Только в бою с ботами
 * (в сетевом серию считает сервер) и только там, где есть видео. Спасается
 * лишь серия — потерянные трофеи остаются, так что это не отмена поражения.
 */
function saveButton(reward, streak) {
  if (!platform.ads.canReward || reward.given || !reward.heroId) return node('span');
  const b = node('button', 'btn btn--gold res-save', '▶ СПАСТИ СЕРИЮ');
  b.type = 'button';
  b.onclick = async () => {
    Sfx.tap();
    b.disabled = true;
    const ok = await platform.ads.rewarded();
    if (!ok || !Profile.restoreStreak(reward.heroId, reward.streakLost)) { b.disabled = false; return; }
    reward.streak = reward.streakLost;
    reward.streakLost = 0;
    streak.classList.remove('is-lost');
    streak.querySelector('.res-ribbon').textContent = 'СЕРИЯ СПАСЕНА';
    Sfx.cheer();
    b.remove();
  };
  return b;
}

/**
 * Каждый пятый матч в зачёт — небольшая плашка с видео за монеты. Её можно
 * закрыть крестиком: ни награда, ни следующий матч от этого не страдают.
 */
function buildPlaque(reward) {
  const box = document.getElementById('resPlaque');
  if (!box) return;
  box.replaceChildren();
  box.hidden = !(reward?.ranked && platform.ads.canReward && plaqueDue(Profile.matchesPlayed));
  if (box.hidden) return;
  const text = node('span', 'res-plaque-text');
  text.append(node('b', '', `+${PLAQUE_COINS} монет`), node('small', '', 'за короткое видео'));
  const go = node('button', 'btn btn--green res-plaque-go', '▶ СМОТРЕТЬ');
  go.type = 'button';
  go.onclick = async () => {
    Sfx.tap();
    go.disabled = true;
    const ok = await platform.ads.rewarded();
    if (!ok) { go.disabled = false; return; }
    Profile.grantCoins(PLAQUE_COINS);
    Sfx.cheer();
    box.hidden = true;
  };
  const skip = node('button', 'res-plaque-skip', '✕');
  skip.type = 'button';
  skip.setAttribute('aria-label', 'Пропустить');
  skip.onclick = () => { Sfx.tap(); box.hidden = true; };
  box.append(iconEl('coin', 34), text, go, skip);
}

/**
 * Собрать награду и вернуть `{ play }`. Для матча без трофеев (полигон,
 * тренировка) обе плашки прячутся и играть нечего.
 */
export function buildResultRank(reward) {
  const gain = document.getElementById('resGain');
  const ladder = document.getElementById('resLadder');
  ladder.replaceChildren();
  gain.hidden = ladder.hidden = !reward?.ranked;
  buildPlaque(reward);
  const mastery = buildMastery(reward);
  if (!reward?.ranked) { gain.replaceChildren(); return { play() {} }; }

  buildGain(reward);

  const after = reward.heroTrophies ?? 0;
  const before = Math.max(0, after - reward.trophies);
  /* Ранг не падает: «до» и «после» берём готовыми из профиля, а не из
     трофеев — проигрыш убавляет трофеи, но значок остаётся. */
  const r0 = reward.rankBefore ?? heroRank(before);
  const r1 = Math.max(r0, reward.heroRank ?? heroRank(after));

  const badge = node('div', 'res-badge');
  badge.appendChild(rankBadge(r0, BADGE));
  const bar = node('div', 'res-bar');
  const fill = node('i', 'res-bar-fill');
  const num = node('span', 'res-bar-num');
  const numB = node('b', '', numText(before, r0));
  num.append(iconEl('trophy', 24), numB);
  bar.append(fill, num);
  ladder.append(badge, bar);
  fill.style.width = rankFill(r0, before) * 100 + '%';

  const setBadge = (rank) => badge.replaceChildren(rankBadge(rank, BADGE));
  const live = () => badge.isConnected;

  /* Полоска едет к `p` (0..1) за `ms`; число — вместе с ней. */
  const run = async (fromT, toT, rank, p, ms) => {
    fill.style.transition = `width ${ms}ms cubic-bezier(.25,.8,.3,1)`;
    fill.style.width = p * 100 + '%';
    await tween(fromT, toT, ms, (v) => { numB.textContent = numText(v, rank); });
  };
  const snapFill = (p) => {
    fill.style.transition = 'none';
    fill.style.width = p * 100 + '%';
    void fill.offsetWidth;
  };

  let played = false;
  async function play() {
    if (played) return;
    played = true;
    await wait(reduced() ? 0 : 750);   // кадр ещё выезжает: его награда появляется последней
    if (!live()) return;
    mastery.play();   // мастерство едет параллельно с рангом, друг друга они не ждут

    if (reduced() || r0 === r1 && before === after) {
      snapFill(rankFill(r1, after));
      setBadge(r1);
      numB.textContent = numText(after, r1);
      return;
    }

    if (r1 === r0) {
      await run(before, after, r1, rankFill(r1, after), 700);
      return;
    }

    if (r1 > r0) {
      /* Вверх: полоска добегает до порога, значок растёт и белеет, на пике
         меняется на новый, а полоска начинается с остатка нового ранга. */
      const goal = goalOf(r0);
      await run(before, goal, r0, 1, 500);
      if (!live()) return;
      await ceremony(badge, r0, r1, setBadge);
      if (!live()) return;
      snapFill(0);
      numB.textContent = numText(goal, r1);
      await run(goal, after, r1, rankFill(r1, after), 600);
      return;
    }
  }

  return { play };
}

/**
 * Окошко мастерства справа от бойца, как у референса: крупный значок уровня,
 * «+очки» боя и полоска до следующего уровня со значком-целью слева. Жёлтая
 * лента слева от полоски говорит, почему очков столько: «Лучший игрок»
 * (+30%), малый вклад (очки не засчитаны) или новый уровень. Полоска и
 * значок стартуют с состояния до боя; переход через уровень добегает до
 * края, значок меняется со вспышкой и полоска продолжается с остатка.
 * Награду за новый уровень окошко не забирает — это кнопка на странице
 * мастерства.
 */
function buildMastery(reward) {
  const box = document.getElementById('resMastery');
  box.replaceChildren();
  const m = reward?.mastery;
  box.hidden = !m;
  if (!m) return { play() {} };

  const badge = node('div', 'res-mbadge');
  badge.appendChild(masteryBadge(m.levelBefore, BADGE));
  const gainChip = node('b', 'res-mgain' + (m.gain ? '' : ' is-none'), m.gain ? '+' + m.gain : '+0');
  const row = node('div', 'res-mrow');
  const goal = node('div', 'res-mgoal');
  const setGoal = (level) => goal.replaceChildren(masteryBadge(Math.min(MASTERY_MAX, level + 1), 44));
  setGoal(m.levelBefore);
  const bar = node('div', 'res-mbar');
  const fill = node('i');
  const num = node('b', '');
  bar.append(fill, num);
  row.append(goal, bar);
  box.append(badge, gainChip, row);

  const tag = !m.active ? ['МАЛО УЧАСТИЯ', 'is-dim']
    : m.star ? [`ЛУЧШИЙ ИГРОК +${Math.round(STAR_BONUS * 100)}%`, '']
      : m.levelAfter > m.levelBefore ? ['НОВЫЙ УРОВЕНЬ', ''] : null;
  if (tag) box.appendChild(node('span', 'res-mtag ' + tag[1], tag[0]));

  const text = (points, level) => (MASTERY_AT[level] ? `${points} / ${MASTERY_AT[level]}` : String(points));
  num.textContent = text(m.before, m.levelBefore);
  fill.style.width = masteryFill(m.before) * 100 + '%';
  const snap = (p) => { fill.style.transition = 'none'; fill.style.width = p * 100 + '%'; void fill.offsetWidth; };
  const live = () => box.isConnected;

  let played = false;
  async function play() {
    if (played) return;
    played = true;
    if (reduced() || m.after === m.before) {
      snap(masteryFill(m.after));
      badge.replaceChildren(masteryBadge(m.levelAfter, BADGE));
      setGoal(m.levelAfter);
      num.textContent = text(m.after, m.levelAfter);
      return;
    }
    const run = async (from, to, level, p, ms) => {
      fill.style.transition = `width ${ms}ms cubic-bezier(.25,.8,.3,1)`;
      fill.style.width = p * 100 + '%';
      await tween(from, to, ms, (v) => { num.textContent = text(v, level); });
    };
    if (m.levelAfter === m.levelBefore) {
      await run(m.before, m.after, m.levelAfter, masteryFill(m.after), 700);
      return;
    }
    /* Через уровень: добежать до порога, сменить значок со вспышкой и
       продолжить с остатка. Пересечь можно и несколько порогов за бой
       (после долгого простоя награда в один матч не бывает такой большой,
       но запись сохранения вправе быть любой), поэтому берём финальный. */
    const edge = MASTERY_AT[m.levelBefore];
    await run(m.before, edge, m.levelBefore, 1, 450);
    if (!live()) return;
    await badge.animate([
      { transform: 'scale(1)', filter: 'none' },
      { transform: 'scale(1.5)', filter: 'brightness(3.2) saturate(.1)' },
    ], { duration: 400, easing: 'ease-in', fill: 'forwards' }).finished;
    badge.replaceChildren(masteryBadge(m.levelAfter, BADGE));
    setGoal(m.levelAfter);
    await badge.animate([
      { transform: 'scale(1.6)', filter: 'brightness(3.2) saturate(.1)' },
      { transform: 'scale(1)', filter: 'none' },
    ], { duration: 450, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'forwards' }).finished;
    badge.getAnimations().forEach((a) => a.cancel());
    if (!live()) return;
    snap(0);
    await run(edge, m.after, m.levelAfter, masteryFill(m.after), 500);
  }
  return { play };
}

/**
 * Смена значка. Чем выше новый ранг, тем дольше и крупнее: значок растёт
 * и белеет до чистого силуэта, на пике меняется одним кадром и оседает
 * обратно. На круглых материалах (10, 20, 25, 30, 35) добавляются круги
 * и лучи. Ранг только растёт, так что вниз значок не меняется никогда.
 */
async function ceremony(badge, from, to, setBadge) {
  const up = true;
  const k = to / TOP_RANK;
  const tierStep = RANK_TIERS.some((t) => t.from === to);
  const grow = up ? 650 + 900 * k : 450;
  const peak = up ? 1.35 + 0.75 * k : 0.85;
  const white = up ? 'brightness(3.4) saturate(.1)' : 'brightness(.45) saturate(.6)';

  await badge.animate([
    { transform: 'scale(1)', filter: 'none' },
    { transform: `scale(${peak})`, filter: white },
  ], { duration: grow, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).finished;

  setBadge(to);   // резкая смена: на белом силуэте шва не видно
  if (up) burst(badge, k, tierStep);

  await badge.animate([
    { transform: `scale(${peak * 1.06})`, filter: white },
    { transform: 'scale(1)', filter: 'none' },
  ], { duration: up ? 520 : 350, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'forwards' }).finished;
  badge.getAnimations().forEach((a) => a.cancel());
}

/** Круги и лучи от значка, число и размер — по высоте ранга. */
function burst(badge, k, tierStep) {
  const rings = 1 + (k > 0.3) + (k > 0.65) + (tierStep ? 1 : 0);
  for (let i = 0; i < rings; i++) {
    const ring = node('div', 'res-ring');
    badge.appendChild(ring);
    ring.animate([
      { transform: 'scale(.4)', opacity: 0.9 },
      { transform: `scale(${2.4 + k * 1.2})`, opacity: 0 },
    ], { duration: 700 + 100 * i + 300 * k, delay: 110 * i, easing: 'ease-out', fill: 'both' })
      .finished.then(() => ring.remove());
  }
  if (k < 0.25 && !tierStep) return;
  const rays = node('div', 'res-rays');
  badge.appendChild(rays);
  rays.animate([
    { transform: 'scale(.3) rotate(0deg)', opacity: 1 },
    { transform: `scale(${2 + k * 1.4}) rotate(${40 + k * 60}deg)`, opacity: 0 },
  ], { duration: 1000 + 700 * k, easing: 'ease-out', fill: 'both' }).finished.then(() => rays.remove());
}
