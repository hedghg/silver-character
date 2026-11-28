import { fxRandom } from '@as/core/math.js';
import { T } from '@as/world/tilemap.js';
import { lineOfSight } from '@as/world/collision.js';
import { capsuleHit, damageBrawler, damageMul, healBrawler, isFoe, starMul } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

/**
 * Поворотный луч: выходит из бойца у левого края конуса и за `time` секунд
 * проходит к правому. Задевает всё, над чем прошёл, — насквозь через бойцов,
 * но каждого только один раз за атаку, и союзника тоже (лечение звёздной
 * силы). Стены и ящики луч не пробивает: за укрытием цель в безопасности,
 * а ящик, в который он упёрся, получает урон — тоже один раз.
 *
 * Начало луча следует за бойцом: он уже выпущен, и отойти в сторону во время
 * взмаха не значит потерять атаку.
 *
 * `look` — на всю атаку взгляд бойца прибит туда, куда он целился в момент
 * нажатия (`owner.lookAt`). Это только картинка: целится и бьёт он всё так же
 * по `aim`. Без этого якорь уходил вверх, а Финн в тот же кадр смотрел вниз —
 * тяжёлую железку так не носят. Взгляд именно застывает, а не едет за
 * оружием: если вести его по дуге, то в кадре нажатия голова рывком
 * уходит на край сектора, и получается дёрганее, чем было без блокировки.
 *
 * `wind` — замах перед контактом: луч уже создан и уже рисуется, но `t` идёт
 * от минуса, и пока он отрицателен, луч никого не задевает и по дуге не
 * двигается. Это не пауза перед выстрелом, а видимая часть атаки: враг успеет
 * прочитать, откуда и куда придёт удар. Тяжёлому оружию нужен именно такой
 * занос, иначе вблизи попадание не разыгрывается, а просто случается.
 *
 * o: { spread, range, time, wind, look, dmg, mend, color, visual }
 */
export function fireSweep(game, owner, ang, o = {}) {
  const spread = o.spread ?? 0.45;
  game.sweeps.push({
    owner,
    a0: ang - spread, a1: ang + spread,
    prev: ang - spread, cur: ang - spread,
    range: o.range ?? 240,
    time: o.time ?? 0.28,
    wind: o.wind ?? 0,             // занос перед контактом, с
    look: o.look ?? false,         // разворачивать ли бойца за оружием
    fade: o.fade ?? 0.35,          // сколько гаснет след после взмаха
    dmg: (o.dmg ?? 500) * damageMul(owner),
    mend: (o.mend ?? 0) * starMul(owner),   // лечение союзнику за атаку (0 — силы нет); это сила — только кубы
    color: o.color ?? owner.color,
    visual: o.visual ?? 'wing',
    x: owner.x, y: owner.y,
    len: o.range ?? 240,           // докуда луч дотягивается сейчас — для картинки
    hit: new Set(), crateHit: new Set(),
    seed: fxRandom() * 100,
    t: -(o.wind ?? 0),
  });
}

/** Докуда луч идёт по углу ang, прежде чем упрётся в стену или ящик. */
function reach(map, x, y, ang, range) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let d = 8; d < range; d += 6) {
    const cx = Math.floor((x + dx * d) / map.ts), cy = Math.floor((y + dy * d) / map.ts);
    if (map.blocksBullet(cx, cy)) return { len: d, cx, cy };
  }
  return { len: range, cx: -1, cy: -1 };
}

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Попадает ли точка с радиусом rad в сектор, пройденный за кадр. */
function swept(s, x, y, rad) {
  const dx = x - s.x, dy = y - s.y;
  const d = Math.hypot(dx, dy);
  if (d > s.range + rad) return false;
  const tol = d > rad ? Math.asin(rad / d) : Math.PI;   // вплотную задевает при любом угле
  const a = angDiff(Math.atan2(dy, dx), s.a0);
  return a >= angDiff(s.prev, s.a0) - tol && a <= angDiff(s.cur, s.a0) + tol;
}

export function updateSweeps(game, dt) {
  if (!game.sweeps.length) return;
  const map = game.map;
  for (const s of game.sweeps) {
    s.t += dt;
    if (s.look) {
      const on = s.owner.alive && s.t < s.time;
      s.owner.lookAt = on ? (s.a0 + s.a1) / 2 : null;   // угол нажатия, он же середина дуги
    }
    /* Убили во время заноса — удара не было вовсе. Убили посреди взмаха —
       начатое доходит: якорь уже летит, и мёртвая рука его не остановит. */
    if (!s.owner.alive) {
      if (s.t < 0) { s.t = s.time + s.fade; continue; }
      s.t = Math.max(s.t, s.time);
    }
    if (s.t < 0) { s.x = s.owner.x; s.y = s.owner.y; continue; }
    if (s.t > s.time + dt) continue;   // взмах закончен, след только гаснет
    s.x = s.owner.x; s.y = s.owner.y;
    s.prev = s.cur;
    s.cur = s.a0 + (s.a1 - s.a0) * Math.min(1, s.t / s.time);

    for (const t of game.targets()) {
      if (!t.alive || t === s.owner || s.hit.has(t)) continue;
      const foe = isFoe(s.owner, t);
      if (!foe && !s.mend) continue;
      const at = game.seen(s.owner, t);
      if (!capsuleHit(at, (px, py) => swept(s, px, py, t.hitR))) continue;
      if (!lineOfSight(map, s.x, s.y, at.x, at.y)) continue;
      s.hit.add(t);
      if (foe) damageBrawler(t, s.dmg, game, s.owner);
      else healBrawler(t, s.mend, game, s.owner);
      game.fx.burst(t.x, t.y, foe ? '#fff3b0' : '#8bffd0', 8, 170, 0.3);
    }
    for (const o of objectiveTargets(game, s.owner)) {
      if (s.hit.has(o) || !capsuleHit(o, (px, py) => swept(s, px, py, o.hitR))) continue;
      if (!lineOfSight(map, s.x, s.y, o.x, o.y)) continue;
      s.hit.add(o);
      damageObjective(o, s.dmg, game, s.owner);
    }

    const r = reach(map, s.x, s.y, s.cur, s.range);
    s.len = r.len;
    if (r.cx >= 0 && map.get(r.cx, r.cy) === T.CRATE) {
      const key = r.cy * map.w + r.cx;
      if (!s.crateHit.has(key)) {
        s.crateHit.add(key);
        const broke = map.damageCrate(r.cx, r.cy, s.dmg);
        if (broke) game.onCrateDestroyed(r.cx, r.cy, s.owner, broke);
      }
    }
  }
  game.sweeps = prune(game.sweeps, (s) => s.t < s.time + s.fade);
}

export { reach as sweepReach };
