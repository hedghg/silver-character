import { T } from '@as/world/tilemap.js';
import { damageBrawler, damageMul, hitDist2, isFoe, slowBrawler } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

/* Дольше этого диск домой не летит: хозяин, убегающий от своего диска
   быстрее, чем тот разгоняется, бывает только в теории, но вечный снаряд
   в мире хуже потерянного. */
const BACK_LIFE = 2.5;

/**
 * Ледяной диск (атака Мороза): летит до края дальности, тормозя, и
 * возвращается к бросившему, разгоняясь. Проходит сквозь бойцов и каждого
 * задевает ровно раз в каждую сторону — отсюда вся читаемость урона:
 * задел — dmg, задел дважды — два dmg, других чисел не бывает.
 *
 * Туда диск разворачивают стена и ящик (ящик ещё и получает урон): от
 * стены бросают, как бумеранг, к себе. Обратно стена его разбивает:
 * хозяин ушёл за угол — диск за ним сквозь стену не летит и никого по
 * ту сторону не задевает.
 *
 * Опции: `range`, `out` (секунд до края), `hold` (пауза на краю),
 * `accel`/`vmax` обратного пути, `bumpV` — скорость отскока от стены,
 * `r`, `dmg`, `slow`/`slowMul` — что вешает обратный проход (по умолчанию
 * ничего: у Мороза это звёздная сила); `slowedMul` — множитель по уже замедленным
 * (Хрупкий лёд); `color`.
 */
export function spawnDisc(game, owner, ang, o) {
  const off = owner.r * 0.6;
  const x = owner.x + Math.cos(ang) * off, y = owner.y + Math.sin(ang) * off;
  const d = {
    x, y, px: x, py: y,
    x0: x, y0: y,
    ang, dx: Math.cos(ang), dy: Math.sin(ang),
    range: o.range, outT: o.out, hold: o.hold ?? 0,
    accel: o.accel, vmax: o.vmax,
    phase: 'out', t: 0, reach: o.range, v: 0,
    r: o.r ?? 13,
    dmg: (o.dmg ?? 800) * damageMul(owner),
    slow: o.slow ?? 0,
    slowMul: o.slowMul,
    slowedMul: o.slowedMul ?? 1,
    bumpV: o.bumpV ?? 0,
    color: o.color ?? owner.color,
    spin: 0,
    owner,
    hitOut: new Set(), hitBack: new Set(), crateHit: new Set(),
    alive: true,
  };
  game.discs.push(d);
  return d;
}

/* Разлёт с торможением: быстро от руки, почти стоя на краю. */
const outDist = (d) => {
  const k = Math.min(1, d.t / d.outT);
  return d.reach * (1 - (1 - k) * (1 - k));
};

export function updateDiscs(game, dt) {
  if (!game.discs.length) return;
  for (const d of game.discs) {
    if (!d.alive) continue;
    d.px = d.x; d.py = d.y;
    d.spin += dt * (d.phase === 'out' ? 16 : 20);
    if (!d.owner.alive) { shatter(game, d); continue; }
    d.t += dt;

    let tx, ty;
    if (d.phase === 'out') {
      const dist = outDist(d);
      tx = d.x0 + d.dx * dist; ty = d.y0 + d.dy * dist;
      if (d.t >= d.outT + d.hold) { d.phase = 'back'; d.t = 0; }
    } else {
      d.v = Math.min(d.vmax, d.v + d.accel * dt);
      const hx = d.owner.x - d.x, hy = d.owner.y - d.y;
      const len = Math.hypot(hx, hy);
      if (len <= d.owner.r || d.t > BACK_LIFE) { d.alive = false; continue; }   // поймал
      const step = Math.min(len, d.v * dt);
      tx = d.x + (hx / len) * step; ty = d.y + (hy / len) * step;
    }
    sweep(game, d, tx, ty);
  }
  game.discs = prune(game.discs, (d) => d.alive);
}

/* Путь за шаг — мелкими отрезками: быстрый диск у руки иначе проскакивал
   бы и стену, и цель. */
function sweep(game, d, tx, ty) {
  const map = game.map;
  const fx = d.x, fy = d.y;
  const n = Math.max(1, Math.ceil(Math.hypot(tx - fx, ty - fy) / (d.r * 0.8)));
  for (let i = 1; i <= n; i++) {
    const x = fx + ((tx - fx) * i) / n, y = fy + ((ty - fy) * i) / n;
    const cx = Math.floor(x / map.ts), cy = Math.floor(y / map.ts);
    if (map.blocksBullet(cx, cy)) {
      if (d.phase === 'back') { shatter(game, d); return; }
      bump(game, d, cx, cy);
      return;
    }
    d.x = x; d.y = y;
    strike(game, d);
  }
}

/* Упёрся на пути туда: ящик получает урон, диск разворачивается с места. */
function bump(game, d, cx, cy) {
  const map = game.map;
  const key = cy * map.w + cx;
  if (map.get(cx, cy) === T.CRATE && !d.crateHit.has(key)) {
    d.crateHit.add(key);
    const broke = map.damageCrate(cx, cy, d.dmg);
    if (broke) game.onCrateDestroyed(cx, cy, d.owner, broke);
  }
  game.fx.burst(d.x, d.y, d.color, 5, 120, 0.25);
  d.phase = 'back'; d.t = 0; d.v = d.bumpV;
}

function shatter(game, d) {
  game.fx.burst(d.x, d.y, d.color, 7, 140, 0.3);
  d.alive = false;
}

function strike(game, d) {
  const back = d.phase === 'back';
  const hit = back ? d.hitBack : d.hitOut;
  for (const t of game.targets()) {
    if (!t.alive || hit.has(t) || !isFoe(d.owner, t)) continue;
    const rad = t.hitR + d.r;
    if (hitDist2(game.seen(d.owner, t), d.x, d.y) > rad * rad) continue;
    hit.add(t);
    // замедлен ли — до своего же замедления: обратный проход не усиливает сам себя
    const mul = t.slowT > 0 ? d.slowedMul : 1;
    damageBrawler(t, d.dmg * mul, game, d.owner, 1);
    if (back && d.slow) slowBrawler(t, d.slow, d.slowMul);
    game.fx.burst(t.x, t.y, d.color, 8, 170, 0.3);
  }
  for (const t of objectiveTargets(game, d.owner)) {
    if (hit.has(t)) continue;
    const rad = t.hitR + d.r;
    if (hitDist2(t, d.x, d.y) > rad * rad) continue;
    hit.add(t);
    damageObjective(t, d.dmg, game, d.owner);
    game.fx.burst(t.x, t.y, d.color, 8, 170, 0.3);
  }
}
