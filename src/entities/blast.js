import { T } from '@as/world/tilemap.js';
import { TAU } from '@as/core/math.js';
import { applyKnockback, damageBrawler, damageMul, isFoe } from '@as/entities/brawler.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

/**
 * Взрыв: урон по площади в точке. Стен не замечает — он и не должен,
 * на нём стоит вся Артиллерия, которая бьёт из-за укрытий.
 *
 * Урон ровно двух видов, без всякого плавного затухания: в ядре (core) —
 * полный, дальше и до самого края (r) — пониженный. Это сделано нарочно:
 * посреди боя игрок должен уметь в уме сложить два-три попадания и понять,
 * добивает он или нет. С непрерывным падением урона от расстояния такой
 * счёт невозможен в принципе.
 *
 * `direct` — цель, в которую взрыв пришёл прямым попаданием снаряда: она
 * всегда в ядре. Снаряд попадает по капсуле (тело и голова над ним,
 * hitDist2), а взрыв меряет до центра тела, и стакан, угодивший в голову,
 * оказывался в 30+ px от центра — за ядром: прямое попадание било как
 * задевший край.
 *
 * o: { x, y, r, core, dmg, outerDmg, owner, direct, knock, charge, crateDmg, wallR, color }
 */
export function explode(game, o) {
  const map = game.map;
  const r = o.r ?? 60;
  const core = o.core ?? r;
  const mul = damageMul(o.owner);
  const full = (o.dmg ?? 500) * mul;
  const outer = (o.outerDmg ?? o.dmg ?? 500) * mul;

  /* Сколько врагов задето: возвращаем наружу, чтобы кит мог наградить сам
     факт попадания по площади, а не только по прямой цели (лечение «Взаимно»
     Нилла). Остальным вызвавшим число не мешает — они его просто не читают. */
  let hits = 0;
  for (const t of game.targets()) {
    if (!t.alive || !isFoe(o.owner, t)) continue;
    const at = game.seen(o.owner, t);
    const d = Math.hypot(at.x - o.x, at.y - o.y);
    // считаем до кромки хитбокса: крупному бойцу труднее оказаться «краем задет»
    const reach = t === o.direct ? 0 : Math.max(0, d - t.hitR);
    if (reach > r) continue;
    hits++;
    damageBrawler(t, reach <= core ? full : outer, game, o.owner, o.charge ?? 1);
    if (o.knock && d > 0.001) {
      applyKnockback(t, (at.x - o.x) / d, (at.y - o.y) / d, o.knock * (reach <= core ? 1 : 0.6));
    }
    game.fx.burst(t.x, t.y, o.color ?? '#ffd06b', 8, 190, 0.34);
  }
  for (const t of objectiveTargets(game, o.owner)) {
    const d = Math.hypot(t.x - o.x, t.y - o.y);
    const reach = Math.max(0, d - t.hitR);
    if (reach > r) continue;
    damageObjective(t, reach <= core ? full : outer, game, o.owner);
    game.fx.burst(t.x, t.y, o.color ?? '#ffd06b', 8, 190, 0.34);
  }

  // ящики и — если взрыв это умеет — стены
  const crateDmg = o.crateDmg ?? full;
  const wallR = o.wallR ?? 0;
  const reach = Math.max(r, wallR);
  const ts = map.ts;
  for (let cy = Math.floor((o.y - reach) / ts); cy <= Math.floor((o.y + reach) / ts); cy++) {
    for (let cx = Math.floor((o.x - reach) / ts); cx <= Math.floor((o.x + reach) / ts); cx++) {
      const c = map.center(cx, cy);
      const d = Math.hypot(c.x - o.x, c.y - o.y);
      const tile = map.get(cx, cy);
      if (tile === T.CRATE) {
        const broke = d <= r + ts * 0.35 && crateDmg > 0 && map.damageCrate(cx, cy, crateDmg);
        if (broke) game.onCrateDestroyed(cx, cy, o.owner, broke);
      } else if (tile === T.WALL && wallR > 0 && d <= wallR) {
        if (map.breakWall(cx, cy)) game.onWallDestroyed(cx, cy, o.owner);
      }
    }
  }

  blastFx(game, o.x, o.y, r, o.color ?? '#ffd06b', o.owner);
  return hits;
}

/** Картинка взрыва: вспышка, две волны, копоть и клубы по кругу. */
function blastFx(game, x, y, r, color, owner) {
  game.fx.flash(x, y, r * 0.95, color, 0.22);
  game.fx.ring(x, y, '#ffffff', r * 0.2, r * 0.9, 0.22);
  game.fx.ring(x, y, color, r * 0.3, r * 1.15, 0.42);
  game.fx.burst(x, y, color, 16, r * 4.5, 0.45);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    game.fx.mist(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, a, r * 1.1,
                 'rgba(70,62,58,.45)', r * 0.22);
  }
  game.cues.shake(Math.min(4, r * 0.03), owner);
}
