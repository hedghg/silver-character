/**
 * Мета: каких бойцов на какой карте берут те, кто выбирает головой.
 *
 * Раньше боты выбирали бойца жребием, и на «Двух трюмах» Сайлас с Коржиком,
 * которым там негде сблизиться, выходили так же часто, как Мороз или Тина.
 * Для соревновательных высоких трофеев это плохо: выбор бойца — часть
 * мастерства, и матч, где половина бойцов заведомо не на своей карте,
 * решается составом, а не игрой.
 *
 * Вес бойца — во сколько раз чаще его берут на этой карте, чем «в среднем»
 * (1 — не влияет). Пары — бойцы, которые хороши только вместе: вес
 * `paired` включается, когда напарник уже в тройке. Настраивается по
 * ощущениям игроков с записей и выкладывается сюда данными, без кода.
 * Карта, которой тут нет, выбирается жребием, как раньше.
 */
import { clamp } from '@as/core/math.js';
import { ROOKIE_TROPHIES } from '@as/progression/matchmaking.js';

export const MAP_META = {
  'Два трюма': {
    /* Открытая карта с двумя зонами: нужны дальний бой, контроль и урон по
       площади. Ближники (Сайлас, Коржик) и Ампер здесь не могут сблизиться. */
    weights: {
      control: 3, nile: 3, blaster: 3, ferry: 3, artillery: 3, support: 3, trubik: 2.5,
      tank: 0.5, finn: 0.5,
      damage: 0.15, assassin: 0.15, korzhik: 0.15, mira: 0.3,
    },
    /* Бран и Финн поодиночке слабы, но в паре с Трубиком хороши. */
    pairs: [
      { hero: 'tank', partner: 'trubik', weight: 3 },
      { hero: 'finn', partner: 'trubik', weight: 3 },
      { hero: 'trubik', partner: 'tank', weight: 4 },
      { hero: 'trubik', partner: 'finn', weight: 4 },
    ],
  },
};

/* Трофеи, с которых боты начинают разбираться в мете, и где разбираются
   полностью: новичок берёт кого попало, ветеран — по карте. */
const AWARE_FROM = ROOKIE_TROPHIES * 3;
const AWARE_FULL = 1000;

/** Насколько бот следует мете на этих трофеях, 0..1. */
export const metaAwareness = (trophies) =>
  clamp((trophies - AWARE_FROM) / (AWARE_FULL - AWARE_FROM), 0, 1);

/**
 * Боец для одного места в тройке. `team` — бойцы, уже взятые командой.
 * Вес смягчается степенью осведомлённости: при нуле все равны, при единице
 * вес полный. Без меты у карты или без осведомлённости — обычный жребий
 * (тот же один бросок, что и раньше, и эталоны сверены на нём).
 */
export function pickHero(rng, list, mapName, trophies, team) {
  const meta = MAP_META[mapName];
  const k = metaAwareness(trophies);
  if (!meta || k <= 0) return rng.pick(list);
  const ids = new Set(team.map((h) => h.id));
  const weight = (h) => {
    let w = meta.weights[h.id] ?? 1;
    for (const p of meta.pairs || []) if (p.hero === h.id && ids.has(p.partner)) w = Math.max(w, p.weight);
    return w ** k;
  };
  const total = list.reduce((s, h) => s + weight(h), 0);
  let r = rng.float() * total;
  for (const h of list) { r -= weight(h); if (r < 0) return h; }
  return list[list.length - 1];
}
