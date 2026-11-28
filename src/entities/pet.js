import { makeBrawler, applyBrawler, damageBrawler, creditOf, isFoe, hitDist2, unstick, CUBE_DMG, CUBE_HP } from '@as/entities/brawler.js';
import { objectiveTargets, damageObjective } from '@as/entities/objective.js';
import { pathDir } from '@as/ai/navgrid.js';
import { canSee } from '@as/ai/perception.js';
import { lineOfSight } from '@as/world/collision.js';
import { normalize } from '@as/core/math.js';

/**
 * Компаньон — существо, которое вызывает супер и которое дерётся само.
 *
 * Это тот же объект, что боец (`makeBrawler`): инерция, скольжение вдоль стен,
 * здоровье, урон через `damageBrawler`, кусты через `hidden()` — всё общее.
 * Но лежит он в `game.pets`, а не в `game.brawlers`: он не участник матча
 * (см. `Game.targets()`). Отличают его поле `pet` и ссылка на хозяина `owner`.
 *
 * Мозга у него нет, и нарочно: он не уклоняется, не отходит, не держит
 * дистанцию — идёт к ближайшему видимому врагу и бьёт. Его сила в том, что
 * он работает даже у того, кто ещё не умеет целиться; хитрость ему не нужна,
 * а предсказуемость даёт противнику честный шанс его сбить.
 *
 * Числа — в `stats` героя-хозяина: `petHp`, `petDmg`, `petRate` (секунд
 * между ударами), `petReach` (дотягивается до кромки хитбокса, px),
 * `petSpeed` (по шкале `heroes/speed.js`), `petWake` (сколько секунд
 * вырастает на месте, прежде чем пойти).
 */

/* Ближе этого к хозяину не подходит: компаньон, трущийся о ноги, закрывает
   хозяина от пуль, которые тому и предназначались, и мешает его видеть. */
const FOLLOW = 72;
/* За своей целью держится, пока она не дальше другой на эту фору: иначе
   двое врагов на равном расстоянии дёргали бы его туда-сюда каждый кадр. */
const STICK = 60;
/* Первый удар — не сразу по касанию, а через долю темпа: иначе компаньон,
   вызванный вплотную к врагу, бил бы в тот же кадр, что появился. */
const FIRST_HIT = 0.5;

/**
 * Вызвать компаньона в точку (x, y). Прежний компаньон этого хозяина
 * исчезает: у одного хозяина — один.
 *
 * Сила снимается в момент вызова: уровень и кубы хозяина. Кубы, поднятые
 * позже, достанутся уже следующему компаньону — так проще и честно: сила
 * видна в миг вызова и не меняется у противника на глазах.
 */
export function summonPet(game, owner, x, y) {
  for (const p of game.pets) if (p.owner === owner) p.alive = false;
  game.pets = game.pets.filter((p) => p.alive);

  const s = owner.hero.stats;
  // Жабий гоп: быстрее и чаще — снимается вместе с остальной силой
  const zeal = owner.starPower === 'zeal';
  const hero = petHero(owner.hero, zeal);
  const pet = makeBrawler({
    id: -1, hero, x, y, level: owner.level,
    name: s.petName || hero.name, team: owner.team, ally: owner.ally,
  });
  pet.pet = true;
  pet.owner = owner;
  // кубы хозяина — тем же шагом, что у бойца (giveCube), но без роста фигуры:
  // хитбокс общий для всех, и у компаньона тоже. Уровень — плавный (levelMul),
  // а не округление урона хозяйской атаки: petDmg — своё число, не её доля
  pet.dmgMul = pet.levelMul * (1 + CUBE_DMG * owner.cubes);
  pet.maxHp = pet.hp = Math.round(pet.baseHp * (1 + CUBE_HP * owner.cubes));
  pet.aim = owner.aim;
  pet.strikeCd = zeal ? s.petRate / (1 + s.zealRate) : s.petRate;
  /* Появление (petWake): компаньон вырастает на месте и стоит. Упавшая
     жаба, сразу рванувшая к врагу, не давала понять, где она и что это;
     пауза даёт врагу увидеть её и решить — бить или отходить. Бить её
     можно и сейчас: стоит она честно, на виду. */
  pet.wake = pet.wakeMax = s.petWake ?? 0;
  pet.fireCd = pet.wake + pet.strikeCd * FIRST_HIT;
  pet.target = null;
  unstick(game.map, pet);
  pet.px = pet.x; pet.py = pet.y;
  game.pets.push(pet);
  game.fx.ring(pet.x, pet.y, owner.color, 8, 80, 0.4);
  game.fx.burst(pet.x, pet.y, owner.color, 14, 200, 0.45);
  return pet;
}

/* «Герой» компаньона: ровно то, что `makeBrawler` и `applyBrawler` читают
   у бойца. Патронов и супера нет — удар считает `updatePets`, а не курок.
   Скорость читается из героя каждый шаг, поэтому у прыткого компаньона
   свой «герой», а не правка общего. */
const heroes = new WeakMap();
export function petHero(owner, zeal) {
  let pair = heroes.get(owner);
  if (!pair) heroes.set(owner, pair = {});
  const key = zeal ? 'zeal' : 'plain';
  if (pair[key]) return pair[key];
  const s = owner.stats;
  const h = {
    id: owner.id + ':pet',
    name: 'КОМПАНЬОН',
    color: owner.color,
    // облик зверя — у хозяина (petLook): render/pet.js рисует по нему
    skin: { look: owner.petLook },
    stats: { hp: s.petHp, speed: s.petSpeed * (zeal ? 1 + s.zealSpeed : 1), ammo: 0, reload: 1, fireCd: 0, superNeed: Infinity },
    attack() {}, onSuper() {},
  };
  pair[key] = h;
  return h;
}

export function updatePets(game, dt) {
  if (!game.pets.length) return;
  for (const p of game.pets) {
    if (!p.alive) continue;
    if (p.wake > 0) {
      p.wake = Math.max(0, p.wake - dt);
      p.moveX = p.moveY = 0;
      applyBrawler(p, game, dt);
      continue;
    }
    think(p, game);
    applyBrawler(p, game, dt);
    strike(p, game);
  }
  game.pets = game.pets.filter((p) => p.alive);
}

/** Кого бить и куда идти. */
function think(p, game) {
  const t = pickTarget(p, game);
  p.target = t;
  let gx, gy, near;
  if (t) {
    gx = t.x; gy = t.y;
    near = reaches(p, t, game.map);
  } else if (p.owner.alive) {
    gx = p.owner.x; gy = p.owner.y;
    near = Math.hypot(gx - p.x, gy - p.y) <= FOLLOW;
  } else {
    // хозяин мёртв — туда, где он появится: вернувшись, он найдёт компаньона рядом
    gx = p.owner.homeX; gy = p.owner.homeY;
    near = Math.hypot(gx - p.x, gy - p.y) <= FOLLOW;
  }

  if (t || !near) p.aim = Math.atan2(gy - p.y, gx - p.x);
  if (near) { p.moveX = p.moveY = 0; return; }
  /* Путь по той же сетке, что у ботов. В одном тайле с целью сетка молчит —
     оттуда уже по прямой. */
  const d = pathDir(game.map, p.x, p.y, gx, gy) || normalize(gx - p.x, gy - p.y);
  p.moveX = d.x; p.moveY = d.y;
}

/**
 * Ближайший видимый враг: боец, чужой компаньон или цель режима (сейф).
 * Видит он по общему правилу (`canSee` → `hidden`): в кустах не видит, как все.
 */
function pickTarget(p, game) {
  let best = null, bestD = Infinity;
  const consider = (o) => {
    let d = Math.hypot(o.x - p.x, o.y - p.y);
    if (o === p.target) d -= STICK;
    if (d < bestD) { bestD = d; best = o; }
  };
  for (const o of game.targets()) {
    if (isFoe(p, o) && canSee(p, o, game.map)) consider(o);
  }
  for (const o of objectiveTargets(game, p.owner)) {
    if (canSee(p, o, game.map)) consider(o);
  }
  return best;
}

/**
 * Дотягивается ли удар: до кромки фигуры, и не через стену. Стена здесь,
 * а не только в самом ударе: иначе компаньон, упёршийся в тонкую стену
 * рядом с врагом, счёл бы, что дошёл, встал бы и не бил никогда.
 */
function reaches(p, t, map) {
  const reach = p.owner.hero.stats.petReach + t.hitR;
  const d2 = t.objective
    ? (t.x - p.x) ** 2 + (t.y - p.y) ** 2
    : hitDist2(t, p.x, p.y);
  return d2 <= reach * reach && lineOfSight(map, p.x, p.y, t.x, t.y);
}

function strike(p, game) {
  const t = p.target;
  if (!t || !t.alive || p.fireCd > 0 || !reaches(p, t, game.map)) return;
  const s = p.owner.hero.stats;
  p.fireCd = p.strikeCd;
  p.recoil = 1;
  p.combatT = 0;
  const dmg = s.petDmg * p.dmgMul;
  // урон — от имени компаньона: хозяину идёт зачёт, но не заряд (см. damageBrawler)
  if (!t.objective) damageBrawler(t, dmg, game, p, 0);
  else {
    /* Сейф считает бьющего «в бою» — пусть это будет компаньон, а не хозяин:
       хозяин вдали от сейфа должен лечиться. Зачёт в задание — хозяину. */
    const taken = damageObjective(t, dmg, game, p);
    const credit = creditOf(p, game);
    if (credit) credit.safeDmg += taken;
  }
  game.fx.burst(t.x, t.y, p.color, 8, 180, 0.3);
}
