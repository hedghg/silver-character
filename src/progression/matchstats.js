import { isFoe } from '@as/entities/brawler.js';

/**
 * Итог матча по бойцам: что показать на экране результата.
 *
 * Считать здесь почти нечего — убийства, смерти, урон и лечение копит сам боец
 * по ходу боя. Этот модуль только решает, кому достаются титулы и «Лучший
 * игрок», и живёт отдельно от разметки ровно ради этого: правило выбора
 * проверяется в Node, без документа.
 */

/* Сколько стоит убийство в очках «Лучшего игрока», поверх урона, который ушёл
   на саму жертву. Урон за убийство уже засчитан, поэтому бонус — за то, что
   довёл дело до конца, и он заметно меньше полоски здоровья (3000–6400):
   иначе добивший одним выстрелом обгонял бы того, кто снял с цели всё
   остальное. */
export const KILL_BONUS = 1200;

/* Порядок важен: у бойца не больше одного титула, и первым проверяется то,
   что реже встречается и больше говорит о роли. Убийства — первыми, как у
   референса; лечение раньше урона, иначе лекарь, который ещё и стрелял,
   получал бы безликий «урон» вместо своего настоящего вклада. */
const TITLES = [
  { key: 'kills', text: 'Больше всех убийств' },
  { key: 'heal', text: 'Больше всех лечения' },
  { key: 'damage', text: 'Больше всех урона' },
  { key: 'safe', text: 'Больше всех по сейфу' },
];

/**
 * Строки для экрана результата, по одной на бойца, в порядке `game.brawlers`.
 * `star` — «Лучший игрок» из победившей команды; в ничьей выбираем из всех,
 * а в режиме без команд его нет вовсе: там итог уже сказан местом.
 */
export function matchStats(game) {
  const me = game.player;
  const rows = game.brawlers.map((b) => ({
    id: b.id,
    hero: b.hero,
    skin: b.skinId || '',   // облик — экрану результата, на итог не влияет
    name: b.name,
    team: b.team,
    me: b === me,
    ally: !!me && b !== me && !isFoe(me, b),
    kills: b.kills || 0,
    deaths: b.deaths || 0,
    damage: Math.round(b.dealt || 0),
    heal: Math.round(b.healed || 0),
    safe: Math.round(b.safeDmg || 0),
    title: null,
    star: false,
  }));

  for (const t of TITLES) {
    let best = null, tie = false;
    for (const r of rows) {
      if (r[t.key] <= 0) continue;
      if (!best || r[t.key] > best[t.key]) { best = r; tie = false; }
      else if (r[t.key] === best[t.key]) tie = true;
    }
    // титул на двоих — уже не титул: ничья его просто не выдаёт
    if (best && !tie && !best.title) best.title = t.text;
  }

  const f = game.finished;
  const solo = !me || me.team == null || !!game.mode.ffa;
  let star = null;
  if (!solo && f) {
    const pool = f.draw ? rows
      : rows.filter((r) => (r.me || r.ally) === !!f.win);
    for (const r of pool) {
      if (!star || score(r) > score(star)) star = r;
    }
    if (star) star.star = true;
  }
  return { rows, star, solo };
}

export const score = (r) => r.damage + r.heal + r.safe + r.kills * KILL_BONUS;
