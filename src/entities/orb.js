import { TH } from '@as/render/theme.js';
import { clamp, fxRandom } from '@as/core/math.js';
import { prune } from '@as/core/list.js';

/**
 * Брошенный снаряд: летит по дуге в точку и там срабатывает.
 * Сам по себе безобиден — ни урона, ни столкновений; всё, что он делает,
 * это откладывает эффект и показывает, где тот случится.
 *
 * Два кита стоят на нём и пользуются им по-разному.
 *
 * «Родник» Ауриса: шар срабатывает, едва коснувшись земли (fuse не задан).
 *
 * Бомба Артиллерии: она взрывается **всегда через fuse секунд после броска**,
 * сколько бы ни летела. Долетев, она просто ложится на землю и лежит остаток
 * фитиля. Отсюда весь размен класса: попадание нечем заблокировать — стены ему
 * не мешают, — но лежащую бомбу видно, и с неё можно уйти. Причём радиус её
 * взрыва не показан никому: уходить приходится на глаз, и чем ближе бросок,
 * тем дольше она лежит и тем больше времени на реакцию.
 *
 * Третий — бросок Бульки у Тины: `visual: 'frog'`, и на земле он сразу
 * становится компаньоном (onLand без фитиля).
 *
 * o: { x0, y0, x, y, time, fuse, arc, r, color, trail, spin, visual, style, owner, onLand }
 */
export function spawnOrb(game, o) {
  const x0 = o.x0, y0 = o.y0;
  const d = Math.hypot(o.x - x0, o.y - y0);
  const fly = o.time ?? Math.max(0.3, d / 620);
  game.orbs.push({
    x0, y0, tx: o.x, ty: o.y,
    x: x0, y: y0, px: x0, py: y0,
    h: 0, ph: 0,                            // подъём над землёй — только для картинки
    t: 0,
    fly,                                    // сколько летит
    fuse: Math.max(fly, o.fuse ?? fly),      // через сколько после броска сработает
    landed: false,
    arc: o.arc ?? Math.max(30, d * 0.5),
    r: o.r ?? 11,
    color: o.color ?? TH.accent,
    trail: o.trail ?? 'spark',              // 'spark' — искры, 'smoke' — дымный след
    spin: !!o.spin,
    visual: o.visual ?? null,                // 'frog' — рендер рисует летящую жабу
    style: o.style ?? null,                  // оттенок полёта от звёздной силы: 'hurl', 'zeal'
    trailT: 0,
    onLand: o.onLand || null,
    owner: o.owner || null,
    done: false,
  });
}

/**
 * Куда ляжет навесной снаряд. В отличие от zoneSpot, стены здесь ни при чём —
 * снаряд идёт над ними, в этом и смысл класса. Бросить можно куда угодно
 * в пределах дальности, себе под ноги в том числе.
 */
export function lobSpot(map, b, ang, maxRange) {
  const d = clamp(b.aimDist ?? maxRange, 0, maxRange);
  return {
    x: clamp(b.x + Math.cos(ang) * d, 4, map.pxW - 4),
    y: clamp(b.y + Math.sin(ang) * d, 4, map.pxH - 4),
  };
}

export function updateOrbs(game, dt) {
  if (!game.orbs.length) return;
  for (const o of game.orbs) {
    o.px = o.x; o.py = o.y; o.ph = o.h;
    o.t += dt;

    const k = Math.min(1, o.t / o.fly);
    o.x = o.x0 + (o.tx - o.x0) * k;
    o.y = o.y0 + (o.ty - o.y0) * k;
    o.h = Math.sin(k * Math.PI) * o.arc;

    if (!o.landed && k >= 1) {
      o.landed = true;
      game.fx.puff(o.x, o.y, fxRandom() * 6.28, 70);
      game.fx.puff(o.x, o.y, fxRandom() * 6.28, 70);
    }

    // след тянется только в полёте: лежащая бомба не дымит, она тикает
    if (!o.landed) {
      o.trailT -= dt;
      if (o.trailT <= 0) {
        o.trailT = 0.035;
        if (o.trail === 'smoke') {
          game.fx.mist(o.x, o.y - o.h, fxRandom() * 6.28, 14, 'rgba(48,44,42,.55)', 5);
        } else {
          game.fx.spark(o.x, o.y - o.h, o.color);
        }
      }
    }

    if (o.t >= o.fuse) {
      o.done = true;
      if (o.onLand) o.onLand(game, o);
    }
  }
  game.orbs = prune(game.orbs, (o) => !o.done);
}
