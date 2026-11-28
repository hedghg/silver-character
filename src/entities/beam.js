import { T } from '@as/world/tilemap.js';
import { capsuleAim, damageBrawler, damageMul, healBrawler, healMul, applyKnockback, isFoe, slowBrawler } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

/**
 * Луч. Геометрию считаем в момент выстрела, а урон наносим по мере того,
 * как кончик луча дотягивается до цели: при speed он вырастает от бойца
 * к конечной точке за доли секунды, и за это время из-под него можно выйти.
 * Без speed луч бьёт всю линию сразу.
 *
 * windup — фаза накопления перед выстрелом: линия уже проложена и видна всем
 * на карте, но урона в ней ещё нет. Это и есть «предупреждение» тяжёлого
 * супера: с готовой линии можно сойти, пока она не выстрелила.
 *
 * o: { range, width, dmg, color, speed, windup, shake, pierce, pierceCrates,
 *      throughWalls, knock, slow, charge, crateDmg, healPerHit, visual, life }
 */
export function fireBeam(game, owner, ang, o = {}) {
  const map = game.map;
  const range = o.range ?? 400;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const dmg = (o.dmg ?? 500) * damageMul(owner);

  /* Докуда достаёт. Сквозной луч не замечает ничего, обычный упирается
     в первую стену, а ящики либо останавливают его, либо он идёт насквозь. */
  let len = range;
  if (!o.throughWalls) {
    for (let d = owner.r; d < range; d += 6) {
      const t = map.get(Math.floor((owner.x + dx * d) / map.ts),
                        Math.floor((owner.y + dy * d) / map.ts));
      if (t === T.WALL || (t === T.CRATE && !o.pierceCrates)) { len = d; break; }
    }
  }

  game.beams.push({
    x: owner.x, y: owner.y, ang, dx, dy, len,
    hw: (o.width ?? 20) / 2,
    speed: o.speed ?? 0,
    tip: o.speed ? 0 : len,
    swept: 0,                       // докуда уже посчитан урон
    wind: o.windup ?? 0,            // сколько всего копится перед выстрелом
    windT: o.windup ?? 0,           // сколько копить осталось
    shake: o.shake ?? 0,            // тряска в момент самого разряда
    sparkT: 0,
    dmg, crateDmg: o.crateDmg ?? dmg,
    charge: o.charge ?? 1,
    healPerHit: (o.healPerHit ?? 0) * healMul(owner),
    knock: o.knock ?? 0,
    slow: o.slow ?? 0,              // на сколько секунд замедляет задетых
    pierce: !!o.pierce,
    owner, color: o.color ?? owner.color,
    visual: o.visual ?? 'beam',
    hit: new Set(), crateHit: new Set(),
    grown: false, t: 0, life: o.life ?? 0.24,
  });
}

export function updateBeams(game, dt) {
  if (!game.beams.length) return;
  for (const b of game.beams) {
    /* Накопление: геометрия зафиксирована, урона ещё нет — только искры
       у ствола и телеграф на всю длину, чтобы цель успела уйти с линии. */
    if (b.windT > 0) {
      b.windT -= dt;
      b.sparkT -= dt;
      if (b.sparkT <= 0) {
        b.sparkT = 0.025;
        game.fx.charge(b.x, b.y, b.color, b.hw * 3.4);
        game.fx.charge(b.x, b.y, '#ffffff', b.hw * 4.2);
      }
      if (b.windT <= 0) {
        game.fx.ring(b.x, b.y, b.color, b.hw * 1.2, b.hw * 6, 0.3);
        if (b.shake) game.cues.shake(Math.min(5, b.shake * 0.55), b.owner);
      }
      continue;
    }
    if (!b.grown) {
      if (b.speed) b.tip = Math.min(b.len, b.tip + b.speed * dt);
      sweep(game, b);
      if (b.tip >= b.len) b.grown = true;
    } else {
      b.t += dt;
    }
  }
  game.beams = prune(game.beams, (b) => b.t < b.life);
}

/** Урон по всему, что кончик луча прошёл с прошлого кадра. */
function sweep(game, b) {
  const from = b.swept, to = b.tip;
  if (to <= from) return;
  const map = game.map;

  /* Считаем «вдоль» и «поперёк» не до точки цели, а до ближайшей к лучу точки
     её капсулы: голова, торчащая над точкой, теперь тоже под лучом. */
  const reaches = (t) => {
    const p = capsuleAim(t, b.x, b.y, b.dx, b.dy);
    const rx = p.x - b.x, ry = p.y - b.y;
    const along = rx * b.dx + ry * b.dy;
    if (along < from - t.hitR || along > to + t.hitR) return null;
    if (Math.abs(rx * b.dy - ry * b.dx) > b.hw + t.hitR) return null;
    return along;
  };

  const hits = [];
  for (const t of game.targets()) {
    if (!t.alive || !isFoe(b.owner, t) || b.hit.has(t)) continue;
    const along = reaches(game.seen(b.owner, t));
    if (along !== null) hits.push({ t, along });
  }
  for (const t of objectiveTargets(game, b.owner)) {
    if (b.hit.has(t)) continue;
    const along = reaches(t);
    if (along !== null) hits.push({ t, along });
  }
  hits.sort((p, q) => p.along - q.along);

  for (const h of hits) {
    b.hit.add(h.t);
    // щит тоже здоровье: удар, целиком ушедший в чужой щит, — всё равно попадание
    const hpBefore = h.t.hp + (h.t.shield ?? 0);
    if (h.t.objective) damageObjective(h.t, b.dmg, game, b.owner);
    else damageBrawler(h.t, b.dmg, game, b.owner, b.charge);
    /* Фиксированное лечение считается за реально задетого врага, а не за
       геометрическое пересечение: щит возрождения не должен кормить владельца. */
    if (!h.t.objective && b.healPerHit && h.t.hp + (h.t.shield ?? 0) < hpBefore) {
      const spill = healBrawler(b.owner, b.healPerHit, game);
      if (spill > 0) b.owner.hero.overheal?.(game, b.owner, spill);
    }
    if (!h.t.objective && b.knock) applyKnockback(h.t, b.dx, b.dy, b.knock);
    if (!h.t.objective && b.slow) {
      slowBrawler(h.t, b.slow);
      game.fx.ring(h.t.x, h.t.y, '#9fe9ff', h.t.r, h.t.r * 2.2, 0.35);
    }
    game.fx.burst(h.t.x, h.t.y, b.color, 9, 190, 0.32);
    if (!b.pierce) { b.len = b.tip = Math.max(0, h.along); break; }
  }

  // ящики на пройденном куске
  if (b.crateDmg > 0) {
    const steps = Math.max(1, Math.ceil((to - from) / 10));
    for (let s = 0; s <= steps; s++) {
      const d = from + ((to + 4 - from) * s) / steps;
      const cx = Math.floor((b.x + b.dx * d) / map.ts);
      const cy = Math.floor((b.y + b.dy * d) / map.ts);
      if (map.get(cx, cy) !== T.CRATE) continue;
      const key = cy * map.w + cx;
      if (b.crateHit.has(key)) continue;
      b.crateHit.add(key);
      const broke = map.damageCrate(cx, cy, b.crateDmg);
      if (broke) game.onCrateDestroyed(cx, cy, b.owner, broke);
    }
  }

  b.swept = b.tip;
}
