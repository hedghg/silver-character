import { HERO_LIST } from '@as/heroes/index.js';
import { streakOutcome } from '@as/progression/trophies.js';
import { matchStats, score } from '@as/progression/matchstats.js';
import { epicSkinOf } from '@as/heroes/skins.js';

/**
 * Мастерство: долгая шкала каждого бойца отдельно. Растёт только вверх —
 * поражение очков не отнимает, — и ничего не меняет в бою: это память о том,
 * сколько и как хорошо ты играл именно этим бойцом.
 *
 * Шкала и награды повторяют Brawl Stars образца 2023–2025: девять уровней
 * (бронза, серебро, золото по три), уровень достигается набором очков, а
 * награда за него забирается кнопкой, как этап Trophy Road. Чистые функции
 * без документа и хранилища — профиль (ui/profile.js) только складывает их
 * результат в сохранение.
 */

/** Очки, при которых достигается уровень 1..9. До первого порога уровня нет. */
export const MASTERY_AT = [300, 800, 1500, 2600, 4000, 5800, 10300, 16800, 24800];
export const MASTERY_MAX = MASTERY_AT.length;
export const MASTERY_CAP = MASTERY_AT[MASTERY_MAX - 1];

export const MASTERY_NAMES = [
  'БРОНЗА I', 'БРОНЗА II', 'БРОНЗА III',
  'СЕРЕБРО I', 'СЕРЕБРО II', 'СЕРЕБРО III',
  'ЗОЛОТО I', 'ЗОЛОТО II', 'ЗОЛОТО III',
];
export const MASTERY_METALS = ['bronze', 'bronze', 'bronze', 'silver', 'silver', 'silver', 'gold', 'gold', 'gold'];
const ROMAN = ['I', 'II', 'III'];
export const masteryRoman = (level) => ROMAN[(level - 1) % 3] || '';
export const masteryName = (level) => MASTERY_NAMES[level - 1] || 'БЕЗ УРОВНЯ';
export const masteryMetal = (level) => MASTERY_METALS[level - 1] || 'none';

const clamp = (points) => Math.min(MASTERY_CAP, Math.max(0, Number.isFinite(points) ? Math.floor(points) : 0));

/** Достигнутый уровень, 0..9. */
export function masteryLevel(points) {
  const p = clamp(points);
  return MASTERY_AT.filter((at) => p >= at).length;
}

/** Путь до следующего уровня, 0..1; на вершине — 1. */
export function masteryFill(points) {
  const p = clamp(points);
  const level = masteryLevel(p);
  if (level >= MASTERY_MAX) return 1;
  const from = level === 0 ? 0 : MASTERY_AT[level - 1];
  return (p - from) / (MASTERY_AT[level] - from);
}

/* ---- очки за матч ---- */

/**
 * Сколько стоит победа бойцу с `trophies` трофеев. Чем выше трофеи, тем
 * быстрее едет шкала: высокие трофеи говорят, что боец сыгран хорошо, и
 * мастерство должно за ними поспевать, а не зависеть от того, сколько раз
 * игрок нажал «в бой». Мерка подобрана так, чтобы безупречный путь с нуля
 * до 35 ранга (1250 трофеев, около 78 побед подряд с серией) закончился
 * вблизи Золота I — «боец почти освоен», до титула остаётся доигрывать.
 * Единственное место, где скорость шкалы можно крутить; проверка в
 * tools/mastery.mjs следит, что мерка не уехала от этой цели.
 */
export const WIN_BASE = 70;
export const WIN_PER_TROPHY = 0.1;
export const winPoints = (trophies = 0) => Math.round(WIN_BASE + WIN_PER_TROPHY * Math.max(0, Number(trophies) || 0));

/** Доля очков по исходу: победа и первая четвёрка, ничья и середина, поражение. */
export const OUTCOME_SHARE = { win: 1, keep: 0.8, loss: 0.5 };

/** Прибавка «Лучшему игроку» победившей команды. */
export const STAR_BONUS = 0.3;

/**
 * Какая часть от среднего вклада матча нужна, чтобы очки засчитались. Порог
 * не даёт копить мастерство, стоя на респауне: оригинал требует минимум урона
 * за матч, а у нас урон разный по классам, поэтому мерка — средний по матчу
 * (урон, лечение и урон по сейфу вместе).
 */
export const ACTIVITY_SHARE = 0.4;

/**
 * Очки за матч. `trophies` — трофеи бойца до матча; `outcome` — 'win' | 'keep'
 * | 'loss' из `streakOutcome`, один на серию побед и на мастерство:
 * «победа» в Столкновении — первая четвёрка и там, и там. `star` — «Лучший
 * игрок», `active` — порог вклада пройден.
 */
export function masteryGain({ trophies = 0, outcome = 'keep', star = false, active = true } = {}) {
  if (!active) return 0;
  const base = winPoints(trophies);
  const share = OUTCOME_SHARE[outcome] ?? OUTCOME_SHARE.keep;
  return Math.max(1, Math.round(base * share * (star ? 1 + STAR_BONUS : 1)));
}

/**
 * Что матч говорит о вкладе игрока: «Лучший игрок» и прошёл ли порог. Решает
 * тот же `matchStats`, что рисует экран результата, — звезда в мастерстве и
 * «ЛУЧШИЙ ИГРОК» на экране не могут разойтись.
 *
 * В сетевом бою у зеркала нет чужого урона (снимок его не несёт), и все
 * очки вклада нули. Тогда порога нет, а звезды не бывает: выбирать лучшего
 * из нулей значило бы раздавать её первому в списке.
 */
export function masteryContribution(game) {
  // награду считают и по урезанному итогу (проверки без мира) — вклад тогда неизвестен
  if (!game.player || !Array.isArray(game.brawlers)) return { star: false, active: true };
  const { rows, star } = matchStats(game);
  const mine = rows.find((r) => r.me);
  if (!mine) return { star: false, active: true };
  const all = rows.map(score);
  const total = all.reduce((sum, n) => sum + n, 0);
  if (total <= 0) return { star: false, active: true };
  const average = total / rows.length;
  return { star: !!star?.me && score(mine) > 0, active: score(mine) >= average * ACTIVITY_SHARE };
}

/** Исход матча для мастерства — тот же, что решает серию побед. */
export const masteryOutcome = (mode, finished) => streakOutcome(mode, finished);

/* ---- награды ---- */

/**
 * Что даёт каждый уровень (индекс = уровень − 1). Монеты, гемы и очки силы
 * идут бойцу, чьё это мастерство (гемы — в общий кошелёк); иконка и титул
 * открываются за последние два уровня — их у бойца ровно по одному. Золото I —
 * эпический скин бойца (`epicSkinOf`): не эксклюзив, его можно и купить, но
 * это единственный способ получить его за игру. Пока у бойца скина нет,
 * вместо него `soon`: карточка видна, забирать нечего, уровень не считается
 * «готовой наградой». Какой именно скин, зависит от бойца, поэтому в таблице
 * лежит только вид награды, а конкретный предмет даёт `rewardOf(level, heroId)`.
 */
export const MASTERY_REWARDS = [
  [{ kind: 'coins', amount: 500 }],
  [{ kind: 'power', amount: 250 }],
  [{ kind: 'gems', amount: 10 }],
  [{ kind: 'coins', amount: 1000 }],
  [{ kind: 'power', amount: 500 }],
  [{ kind: 'gems', amount: 25 }],
  [{ kind: 'skin' }],
  [{ kind: 'icon' }],
  [{ kind: 'title' }],
];

/**
 * Награда уровня. С `heroId` скин раскрывается в конкретный предмет бойца или,
 * если эпического скина у него ещё нет, в заглушку `soon`; без бойца остаётся
 * видом награды `skin`.
 */
export function rewardOf(level, heroId = null) {
  return (MASTERY_REWARDS[level - 1] || []).map((it) => {
    if (it.kind !== 'skin' || !heroId) return it;
    const skin = epicSkinOf(heroId);
    return skin ? { kind: 'skin', id: skin.id } : { kind: 'soon', what: 'skin' };
  });
}

/** Уровень, чья награда пока заглушка: нечего забирать. */
export const rewardIsSoon = (level, heroId = null) => rewardOf(level, heroId).every((it) => it.kind === 'soon');

/** Уровни, на которых выдаётся украшение. */
export const ICON_LEVEL = 8;
export const TITLE_LEVEL = 9;

/* ---- украшения ---- */

const ICON_PREFIX = 'mastery:';
const TITLE_PREFIX = 'title:';

export const masteryIconId = (heroId) => ICON_PREFIX + heroId;
export const masteryTitleId = (heroId) => TITLE_PREFIX + heroId;

const heroOf = (id, prefix) => (typeof id === 'string' && id.startsWith(prefix) ? id.slice(prefix.length) : null);

/** Боец, чья это иконка мастерства, или null, если id не оттуда или бойца нет. */
export function masteryIconHero(id) {
  const heroId = heroOf(id, ICON_PREFIX);
  return heroId && HERO_LIST.some((h) => h.id === heroId) ? heroId : null;
}

/** Боец, чей это титул. */
export function masteryTitleHero(id) {
  const heroId = heroOf(id, TITLE_PREFIX);
  return heroId && Object.hasOwn(TITLES, heroId) ? heroId : null;
}

/**
 * Титулы по бойцам. Короткие и с шуткой, без литературщины: игрок ставит
 * титул под ник ради вайба, и длинная фраза или пафос туда не пойдёт. Новый боец без титула остаётся без второго
 * украшения на золоте III (иконка у него будет), пока сюда не добавят строку;
 * проверка в tools/mastery.mjs напоминает об этом.
 */
export const TITLES = {
  damage: 'Искрящий',
  blaster: 'Шок-Контент',
  tank: 'Несокрушимый',
  support: 'Сияющий',
  control: 'Холодный',
  artillery: 'БА-БАХ!',
  assassin: 'Под Покровом Тьмы',
  ferry: 'Хозяйка Болот',
  mira: 'Звёздочка',
  finn: 'Иди Сюда',
  trubik: 'ПОДЪЁМ!',
  nile: 'Мастер Торга',
  korzhik: 'Мяу',
  alice: 'Мастер Партии',
  sentinel: 'Дозорный',
};

export const titleText = (id) => TITLES[masteryTitleHero(id)] || '';

/** Все украшения мастерства бойца, которых игрок мог бы достичь. */
export const masteryIcons = () => HERO_LIST.map((h) => masteryIconId(h.id));
export const masteryTitles = () => HERO_LIST.filter((h) => TITLES[h.id]).map((h) => masteryTitleId(h.id));

/** Уровень, на котором украшение открывается; null — это не украшение мастерства. */
export function unlockLevelOf(id) {
  if (masteryIconHero(id)) return ICON_LEVEL;
  if (masteryTitleHero(id)) return TITLE_LEVEL;
  return null;
}

/** Хозяин украшения мастерства — боец, чей это уровень. */
export const decorHero = (id) => masteryIconHero(id) || masteryTitleHero(id);

/** Есть ли украшение при забранных уровнях бойцов `claimed` (боец → [уровни]). */
export function decorOwned(id, claimed) {
  const heroId = decorHero(id);
  const level = unlockLevelOf(id);
  return !!heroId && !!level && !!claimed?.[heroId]?.includes(level);
}
