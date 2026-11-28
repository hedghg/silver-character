import { dist2 } from '@as/core/math.js';
import { circleBlocked } from '@as/world/collision.js';
import { giveCube, canPickUp } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';

const ARM_TIME = 0.45;      // пока куб «летит», его нельзя подобрать
const MAGNET = 34;          // радиус подбора сверх радиуса бойца

export function spawnCube(game, x, y, vx = 0, vy = 0) {
  game.pickups.push({
    x, y, px: x, py: y,
    vx, vy,
    r: 12,
    t: 0,
    alive: true,
  });
}

export function updatePickups(game, dt) {
  const map = game.map;
  for (const p of game.pickups) {
    p.px = p.x; p.py = p.y;
    p.t += dt;

    if (Math.abs(p.vx) + Math.abs(p.vy) > 1) {
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (!circleBlocked(map, nx, p.y, p.r)) p.x = nx;
      else p.vx *= -0.4;
      if (!circleBlocked(map, p.x, ny, p.r)) p.y = ny;
      else p.vy *= -0.4;
      p.vx *= 0.88; p.vy *= 0.88;
    }

    if (p.t < ARM_TIME) continue;
    // куб — ближайшему, а не первому по номеру в массиве
    let taker = null, bestD = Infinity;
    for (const b of game.brawlers) {
      if (!canPickUp(b)) continue;
      const rad = b.r + MAGNET;
      const d = dist2(p.x, p.y, b.x, b.y);
      if (d > rad * rad || d >= bestD) continue;
      taker = b; bestD = d;
    }
    if (taker) {
      p.alive = false;
      giveCube(taker, game);
      game.onCubePicked(taker);
    }
  }

  game.pickups = prune(game.pickups, (p) => p.alive);
}
