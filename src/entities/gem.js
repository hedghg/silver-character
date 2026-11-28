import { dist2, fxRandom } from '@as/core/math.js';
import { canPickUp } from '@as/entities/brawler.js';
import { circleBlocked } from '@as/world/collision.js';
import { prune } from '@as/core/list.js';

const ARM = 0.5;     // пока кристалл разлетается, его нельзя подобрать
const MAGNET = 30;   // радиус подбора сверх радиуса бойца

/**
 * Кристалл на земле. Сам по себе он ничего не делает и никому не принадлежит:
 * его подбирает первый, кто дошёл. Всё напряжение режима держится на том,
 * что кристаллы копятся не в команде, а в кармане у конкретного бойца, —
 * и вываливаются оттуда, как только его убили.
 */
export function spawnGem(game, x, y, vx = 0, vy = 0) {
  game.gems.push({
    x, y, px: x, py: y,
    vx, vy,
    r: 11, t: 0,
    seed: fxRandom() * 6.28,
    alive: true,
  });
}

export function updateGems(game, dt) {
  if (!game.gems.length) return;
  const map = game.map;

  for (const g of game.gems) {
    g.px = g.x; g.py = g.y;
    g.t += dt;

    if (Math.abs(g.vx) + Math.abs(g.vy) > 1) {
      const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
      if (!circleBlocked(map, nx, g.y, g.r)) g.x = nx; else g.vx *= -0.4;
      if (!circleBlocked(map, g.x, ny, g.r)) g.y = ny; else g.vy *= -0.4;
      g.vx *= 0.87; g.vy *= 0.87;
    }

    if (g.t < ARM) continue;
    /* Кристалл достаётся ближайшему, а не первому в списке. Разница не
       косметическая: бойцы обновляются по порядку массива, то есть одна
       команда всегда стояла в нём раньше другой и в спорной ситуации
       забирала кристалл просто по номеру. */
    let taker = null, bestD = Infinity;
    for (const b of game.brawlers) {
      if (!canPickUp(b)) continue;
      const rad = b.r + MAGNET;
      const d = dist2(g.x, g.y, b.x, b.y);
      if (d > rad * rad || d >= bestD) continue;
      taker = b; bestD = d;
    }
    if (taker) {
      g.alive = false;
      taker.gems++;
      game.onGemPicked(taker);
    }
  }

  game.gems = prune(game.gems, (g) => g.alive);
}
