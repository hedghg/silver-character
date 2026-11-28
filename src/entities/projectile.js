import { T } from '@as/world/tilemap.js';
import { applyKnockback, damageBrawler, damageMul, healBrawler, hitDist2, isFoe, slowBrawler, starMul } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

export function fireBullet(game, owner, ang, o = {}) {
  const speed = o.speed ?? 900;
  const r = o.r ?? 9;
  const off = muzzle(game.map, owner.x, owner.y, ang, owner.r + 4, o.bounces);
  const b = {
    x: owner.x + Math.cos(ang) * off,
    y: owner.y + Math.sin(ang) * off,
    px: 0, py: 0,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    ang,
    r,
    dmg: (o.dmg ?? 400) * damageMul(owner),
    range: o.range ?? 600,
    traveled: 0,
    owner,
    color: o.color ?? owner.color,
    visual: o.visual ?? 'bullet',  // форма меняется отдельно от радиуса попадания
    trailT: 0, trailN: 0,
    phase: owner.id * 1.37 + game.time * 4.1,
    charge: o.charge ?? 1,     // множитель заряда супера за нанесённый урон
    lifesteal: o.lifesteal ?? 0,   // доля урона, которая вернётся стрелку здоровьем
    slow: o.slow ?? 0,             // на сколько секунд попадание замедляет цель
    knock: o.knock ?? 0,           // сила отбрасывания при попадании
    crateDmg: o.crateDmg ?? 0,     // отдельный урон по ящикам, если он не равен обычному
    /* Заряд за попадание вблизи: до nearDist пролёта заряд × nearCharge,
       к farDist множитель плавно сходит к единице. Урон от дистанции не
       зависит — дорожает только супер, так что «бить в упор» награждается
       темпом, а не лишней цифрой. */
    nearCharge: o.nearCharge ?? 1,
    nearDist: o.nearDist ?? 0,
    farDist: o.farDist ?? 0,
    breakWalls: !!o.breakWalls,    // сносит стену, в которую попал, и гаснет сам
    /* Что случится, когда снаряд гаснет — обо что угодно: врага, стену или
       край дальности. Отсюда снаряд, который «разбивается при падении», даёт
       осколки по площади, где бы он ни кончился (стакан Нилла). По умолчанию
       никакого: обычная пуля просто исчезает. */
    onImpact: o.onImpact ?? null,
    /* Общий на все снаряды одного выстрела: клетки, которые этот выстрел уже
       снёс. Для его же снарядов они остаются преградой — иначе вторая дробина
       в том же кадре влетала бы в пролом, выбитый первой, и залп проходил бы
       сквозь стену, которая должна его остановить. */
    volley: o.volley ?? null,
    /* Множитель урона по конкретному бойцу — решается в момент попадания,
       а не выстрела: так связка снарядов может считать, кто из неё куда
       попал (Полная тарелка Коржика). */
    hitMul: o.hitMul ?? null,
    /* Кого снаряд не задевает: выпущенный с места чужого удара (перескок
       Звёздочки) родится вплотную к тому, по кому уже ударили. */
    spare: o.spare ?? null,
    /* Сквозной снаряд (шашка Алисы): боец не гасит его, а попадает под удар
       один раз и остаётся позади. hits — кого уже задело. Гаснет он, как
       обычный, о стену, ящик, сейф и край дальности. */
    pierce: !!o.pierce,
    hits: o.pierce ? new Set() : null,
    /* Лечение союзнику, сквозь которого пролетел сквозной снаряд (Тёплый
       свет Ауриса): раз на снаряд. Только с pierce — обычная пуля союзника
       не замечает. Сила — как у взмаха: растёт от кубов, но не от уровня. */
    mend: o.pierce ? (o.mend ?? 0) * starMul(owner) : 0,
    /* Рикошет (Звёздочка Миры): сколько ещё раз снаряд отразится от стены,
       во сколько раз вырастет урон за каждый отскок, на сколько пикселей
       раздастся радиус и докуда он летит, отразившись хоть раз, — весь
       путь, а не остаток. bounceBuffs — сколько первых отскоков дают
       прибавку: отражаться снаряд может и дальше, но уже без роста. Ящик
       не отражает: его снаряд бьёт и гаснет, как обычная пуля. ang0 — угол выстрела: по нему сетевой клиент узнаёт
       свою пулю и после отскока. */
    bounces: o.bounces ?? 0,
    bounceBuffs: o.bounceBuffs ?? Infinity,
    bounceMul: o.bounceMul ?? 1,
    bounceGrow: o.bounceGrow ?? 0,
    bounceRange: o.bounceRange ?? 0,
    bounced: 0,
    ang0: ang,
    alive: true,
  };
  b.px = b.x; b.py = b.y;
  game.bullets.push(b);
  return b;
}

/**
 * Отскок от стены, если снаряд его умеет, — общий для сервера и сетевого
 * клиента (net/shots.js): свою пулю клиент ведёт сам и обязан отразить
 * её так же. Снаряд только что шагнул на (sx, sy) и оказался в клетке
 * `cx, cy`. Стенка, которую он пересёк, определяется по осям: если
 * блокирует шаг только по x — отражается x, только по y — y, углом в угол —
 * обе. Снаряд возвращается на прежнее место, так что в стене он не бывает.
 * Возвращает true, если отразился.
 */
export function ricochet(map, b, sx, sy, cx, cy) {
  if (!(b.bounces > 0) || map.get(cx, cy) !== T.WALL) return false;
  const ts = map.ts;
  const ox = b.x - sx, oy = b.y - sy;
  const wallX = map.get(cx, Math.floor(oy / ts)) === T.WALL;
  const wallY = map.get(Math.floor(ox / ts), cy) === T.WALL;
  const both = wallX === wallY;
  if (wallX || both) b.vx = -b.vx;
  if (wallY || both) b.vy = -b.vy;
  b.x = ox; b.y = oy;
  b.ang = Math.atan2(b.vy, b.vx);
  b.bounces--;
  b.bounced++;
  b.range = Math.max(b.range, b.bounceRange);
  if (b.bounced > b.bounceBuffs) return true;
  b.dmg *= b.bounceMul;
  b.crateDmg *= b.bounceMul;
  /* Шире с каждым отскоком. После отскока снаряд летит ещё полсекунды,
     и цель за это время уходит на два своих корпуса — прямой ширины на
     такой путь не хватало, и рикошет, верно разыгранный по прицелу,
     всё равно мазал. Раздаётся здесь, а не в полёте, — чтобы прицел
     (ricochetPath) и сетевой клиент видели ту же ширину. */
  b.r += b.bounceGrow;
  return true;
}

/**
 * На каком расстоянии от центра бойца рождается снаряд: у кромки корпуса.
 * Рикошетящему, если эта точка уже в стене (боец прижался к ней), — в
 * центре. Иначе отскок считался бы изнутри стены: обе оси «заблокированы»,
 * и снаряд разворачивался назад вместо зеркального отражения, а прицел,
 * считавший из центра, рисовал совсем другой путь.
 */
export function muzzle(map, x, y, ang, off, bounces) {
  if (!(bounces > 0)) return off;
  const cx = Math.floor((x + Math.cos(ang) * off) / map.ts);
  const cy = Math.floor((y + Math.sin(ang) * off) / map.ts);
  return map.get(cx, cy) === T.WALL ? 0 : off;
}

/* Шаг цикла (core/loop.js) — путь в прицеле шагает кадрами полёта. */
const FRAME = 1 / 60;

/**
 * Путь рикошетящего снаряда изломанной линией — для прицела и бота.
 * Повторяет полёт (updateBullets) шаг в шаг: то же место вылета (`muzzle`),
 * те же подшаги кадра, тот же `ricochet`. Раньше путь шагал ровно по 6 px из
 * центра бойца, а снаряд — по 8.8 px от кромки корпуса; у угла стены, где
 * решает, в какую клетку попал центр, такая разница разворачивала отскок в
 * другую сторону, и прицел врал. Точки отскока помечены `bounce`, упор в
 * ящик — `stop`; у каждой точки `r` — радиус снаряда на отрезке, который
 * она начинает (раздаётся с отскоком). Бойцов путь не видит: где снаряд в
 * кого-то попадёт, решает бой.
 */
export function ricochetPath(map, x, y, ang, o) {
  const off = muzzle(map, x, y, ang, o.from ?? 0, o.bounces);
  const b = {
    x: x + Math.cos(ang) * off, y: y + Math.sin(ang) * off,
    vx: Math.cos(ang) * o.speed, vy: Math.sin(ang) * o.speed, ang,
    bounces: o.bounces, bounceMul: 1, bounceRange: o.bounceRange, range: o.range,
    r: o.r, bounceGrow: o.bounceGrow ?? 0, bounceBuffs: o.bounceBuffs ?? Infinity,
    bounced: 0, dmg: 0, crateDmg: 0,
  };
  const pts = [{ x: b.x, y: b.y, r: b.r }];
  for (let traveled = 0; ;) {
    const full = o.speed * FRAME;
    const steps = Math.max(1, Math.ceil(full / (b.r * 1.6)));
    for (let s = 0; s < steps; s++) {
      const sx = (b.vx * FRAME) / steps, sy = (b.vy * FRAME) / steps;
      b.x += sx; b.y += sy;
      traveled += full / steps;
      const cx = Math.floor(b.x / map.ts), cy = Math.floor(b.y / map.ts);
      if (ricochet(map, b, sx, sy, cx, cy)) { pts.push({ x: b.x, y: b.y, r: b.r, bounce: true }); continue; }
      if (map.blocksBullet(cx, cy)) { pts.push({ x: b.x, y: b.y, r: b.r, stop: true }); return pts; }
      if (traveled >= b.range) { pts.push({ x: b.x, y: b.y, r: b.r }); return pts; }
    }
  }
}

/** Множитель заряда за попадание по тому, сколько снаряд успел пролететь. */
function nearMul(b) {
  if (b.nearCharge === 1 || b.traveled >= b.farDist) return 1;
  if (b.traveled <= b.nearDist) return b.nearCharge;
  const k = (b.traveled - b.nearDist) / (b.farDist - b.nearDist);
  return b.nearCharge + (1 - b.nearCharge) * k;
}

export function updateBullets(game, dt) {
  const map = game.map;
  for (const b of game.bullets) {
    if (!b.alive) continue;
    b.px = b.x; b.py = b.y;

    const full = Math.hypot(b.vx, b.vy) * dt;
    const steps = Math.max(1, Math.ceil(full / (b.r * 1.6)));

    for (let s = 0; s < steps; s++) {
      // шаг берётся из скорости заново: отскок посреди кадра её развернул
      const sx = (b.vx * dt) / steps, sy = (b.vy * dt) / steps;
      b.x += sx; b.y += sy;
      b.traveled += full / steps;

      const cx = Math.floor(b.x / map.ts), cy = Math.floor(b.y / map.ts);
      const cell = map.inside(cx, cy) ? map.idx(cx, cy) : -1;
      if (ricochet(map, b, sx, sy, cx, cy)) {
        game.fx.burst(b.x, b.y, b.color, 6, 140, 0.25);
        game.fx.ring(b.x, b.y, b.color, 4, 22, 0.2);
        game.cues.ricochet(b.x, b.y, b.bounced);
        continue;
      }
      if (map.blocksBullet(cx, cy) || b.volley?.has(cell)) {
        const tile = map.get(cx, cy);
        const broke = tile === T.CRATE && map.damageCrate(cx, cy, b.crateDmg || b.dmg);
        if (broke) {
          game.onCrateDestroyed(cx, cy, b.owner, broke);
          b.volley?.add(cell);
        }
        if (b.breakWalls && tile === T.WALL && map.breakWall(cx, cy)) {
          game.onWallDestroyed(cx, cy, b.owner);
          b.volley?.add(cell);
        }
        game.fx.burst(b.x, b.y, b.color, 5, 120, 0.28);
        if (b.onImpact) b.onImpact(game, b.x, b.y, null);
        b.alive = false;
        break;
      }

      if (b.mend) {
        for (const t of game.targets()) {
          if (!t.alive || t === b.owner || b.hits.has(t) || isFoe(b.owner, t)) continue;
          const rad = t.hitR + b.r;
          if (hitDist2(t, b.x, b.y) > rad * rad) continue;
          b.hits.add(t);
          healBrawler(t, b.mend, game, b.owner);
          game.fx.burst(t.x, t.y, '#8bffd0', 8, 170, 0.3);
        }
      }

      let hit = null;
      for (const t of game.targets()) {
        if (!t.alive || t === b.spare || b.hits?.has(t) || !isFoe(b.owner, t)) continue;
        const rad = t.hitR + b.r;
        if (hitDist2(game.seen(b.owner, t), b.x, b.y) <= rad * rad) { hit = t; break; }
      }
      if (!hit) {
        for (const t of objectiveTargets(game, b.owner)) {
          const rad = t.hitR + b.r;
          if (hitDist2(t, b.x, b.y) <= rad * rad) { hit = t; break; }
        }
      }
      if (hit) {
        const objective = !!hit.objective;
        if (objective) damageObjective(hit, b.dmg, game, b.owner);
        else damageBrawler(hit, b.hitMul ? b.dmg * b.hitMul(hit) : b.dmg, game, b.owner, b.charge * nearMul(b));
        if (!objective && b.lifesteal) healBrawler(b.owner, b.dmg * b.lifesteal, game);
        if (!objective && b.slow) slowBrawler(hit, b.slow);
        if (!objective && b.knock) applyKnockback(hit, Math.cos(b.ang), Math.sin(b.ang), b.knock);
        game.fx.burst(b.x, b.y, b.color, 7, 170, 0.32);
        // сквозной боец летит дальше; сейф, как и обычную цель, он не пробивает
        if (b.pierce && !objective) { b.hits.add(hit); continue; }
        if (b.onImpact) b.onImpact(game, b.x, b.y, hit, b);
        b.alive = false;
        break;
      }

      if (b.traveled >= b.range) {
        game.fx.burst(b.x, b.y, b.color, 3, 90, 0.22);
        if (b.onImpact) b.onImpact(game, b.x, b.y, null);
        b.alive = false;
        break;
      }
    }

    /* След — часть образа электрического снаряда, но не его геометрии.
       Частицы выпускаются по таймеру, а не на каждом подшаге коллизии: иначе
       их плотность зависела бы от радиуса и скорости пули. */
    if (b.alive && b.visual === 'holy') {
      b.trailT += dt;
      while (b.trailT >= 0.03) {
        b.trailT -= 0.03;
        game.fx.holyTrail(b.x, b.y, b.ang, b.color, b.trailN++);
      }
    }
    if (b.alive && b.visual === 'lightning') {
      b.trailT += dt;
      while (b.trailT >= 0.035) {
        b.trailT -= 0.035;
        game.fx.electricTrail(b.x, b.y, b.ang, b.color, b.trailN++);
      }
    }
  }

  game.bullets = prune(game.bullets, (b) => b.alive);
}
