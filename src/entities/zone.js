import { fxRandom } from '@as/core/math.js';
import { TH } from '@as/render/theme.js';
import { damageBrawler, healBrawler, healMul, isFoe, slowBrawler, SLOW_MUL, starMul } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

/* Экспортируется для экрана бойца: лечение поля записано за тик, а игроку
   понятнее «в секунду». Это частота по умолчанию: кислота Нилла бьёт
   часто и ровно, а «Родник» Ауриса и поле ядра Мороза задают свою, редкую
   (см. `tick`). */
export const TICK = 0.4;   // как часто зона применяет эффект

/**
 * Зона на земле: бьёт и замедляет чужих либо лечит владельца.
 * Один механизм на два супера — «Стужу» Контроля и «Родник» Поддержки.
 */
export function spawnZone(game, o) {
  // лечение растёт с уровнем владельца, как урон снарядов — при рождении
  const mend = o.owner ? healMul(o.owner) : 1;
  game.zones.push({
    x: o.x, y: o.y, r: o.r,
    life: o.life, t: 0, tickT: 0,
    dps: o.dps || 0,          // урона в секунду по чужим
    heal: (o.heal || 0) * mend,        // здоровья за тик владельцу
    heal0: (o.heal0 ?? o.heal ?? 0) * mend,   // первый тик, в момент появления: он может быть крупнее
    burn: (o.burn || 0) * (o.owner ? starMul(o.owner) : 1),   // урон чужим за тик лечащей зоны (звёздная сила — только кубы)
    tick: o.tick || TICK,
    pulses: 0,                // сколько тиков уже было — первый отличается
    /* Редкий тик падает ровно на исходе жизни (5 с по 1 с — это и 0, и 5),
       и из-за дробей шага он то случается, то нет. Поэтому число тиков
       своей частоты задано явно: сколько обещано, столько и будет. */
    maxPulses: o.tick ? Math.ceil(o.life / o.tick - 1e-6) : Infinity,
    slow: o.slow || 0,        // на сколько секунд вешает замедление
    slowMul: o.slowMul ?? SLOW_MUL,   // и насколько: скорость × slowMul
    friendly: !!o.friendly,
    color: o.color || TH.accent,
    icon: o.icon || null,     // чем зона подписана: 'snow' — стужа, 'holy' — родник, 'acid' — кислота
    /* Кольцо-таймер по краю нужно долгому супер-полю, где важно, сколько ему
       осталось. Дорожка из мелких луж (кислота Нилла) им бы только пестрела:
       луж много, живут они по секунде, и считать по каждой нечего. */
    noTimer: !!o.noTimer,
    seed: fxRandom() * 100,   // чтобы мелочь внутри зоны у каждой была своя
    owner: o.owner || null,
  });
}

/**
 * Куда ляжет зона: по прицелу, но не дальше maxRange, не внутрь стены
 * и ровно на той дистанции, на которой стоит курсор — чтобы её можно было
 * бросить и себе под ноги, и на предельную дальность.
 */
export function zoneSpot(map, b, ang, maxRange) {
  const want = Math.min(b.aimDist ?? maxRange, maxRange);
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let d = 0;
  for (let s = 8; s <= want; s += 8) {
    if (map.solid(Math.floor((b.x + dx * s) / map.ts), Math.floor((b.y + dy * s) / map.ts))) break;
    d = s;
  }
  return { x: b.x + dx * d, y: b.y + dy * d };
}

/**
 * Куда бросить лечащее поле. Кандидаты — сам бросающий и союзники, до которых
 * достаёт бросок; цена точки — сколько здоровья поле реально вернёт всем, кто
 * в неё попадёт, но не больше, чем оно вообще способно вылечить. Недостающее
 * сверх этого не считается: иначе полумёртвый танк перетягивал бы поле на
 * себя, даже когда рядом двое чуть раненых получили бы больше.
 *
 * Союзников знаем только в своём кадре — ровно тех, кого игрок видел бы на
 * экране. Возвращает { x, y, value } или null.
 */
export function healSpot(game, b, radius, range, full, frameX, frameY) {
  // сам бросающий — первым: при равной цене поле ложится себе под ноги
  const team = [b, ...game.brawlers.filter((t) => t !== b && t.alive && !isFoe(b, t)
    && Math.abs(t.x - b.x) <= frameX && Math.abs(t.y - b.y) <= frameY)];
  let best = null;
  for (const c of team) {
    const d = Math.hypot(c.x - b.x, c.y - b.y);
    if (d > range + radius * 0.5) continue;
    const k = d > range ? range / d : 1;          // не дотянуться — кладём на край броска
    const x = b.x + (c.x - b.x) * k, y = b.y + (c.y - b.y) * k;
    let value = 0;
    // берём с запасом внутрь: к приходу поля союзник успеет сделать шаг
    const inner = radius * 0.8;
    for (const t of team) {
      if ((t.x - x) ** 2 + (t.y - y) ** 2 > inner * inner) continue;
      value += Math.min(t.maxHp - t.hp, full);
    }
    if (!best || value > best.value) best = { x, y, value };
  }
  return best;
}

export function updateZones(game, dt) {
  for (const z of game.zones) {
    z.t += dt;
    z.tickT -= dt;
    if (z.tickT > 0 || z.pulses >= z.maxPulses) continue;
    z.tickT = z.tick;
    const first = z.pulses++ === 0;
    /* Редкий тик должен быть виден: иначе игрок стоит в поле и не понимает,
       сработало оно уже или ещё нет, и уходит за секунду до лечения. */
    if (z.tick > TICK && game.fx) {
      game.fx.ring(z.x, z.y, z.color, z.r * 0.3, z.r, 0.45);
    }

    for (const b of game.targets()) {
      if (!b.alive) continue;
      const rad = z.r + b.hitR;
      if ((b.x - z.x) ** 2 + (b.y - z.y) ** 2 > rad * rad) continue;

      if (z.friendly) {
        // «Родник» лечит и владельца, и его команду — он для этого и сделан
        if (!isFoe(z.owner, b)) healBrawler(b, first ? z.heal0 : z.heal, game, z.owner);
        else if (z.burn) damageBrawler(b, z.burn, game, z.owner, 0);
      } else if (isFoe(z.owner, b)) {
        if (z.dps) damageBrawler(b, z.dps * z.tick, game, z.owner, 0.2);
        if (z.slow) slowBrawler(b, z.slow, z.slowMul);
      }
    }
    if (!z.friendly && z.dps) {
      for (const o of objectiveTargets(game, z.owner)) {
        const rad = z.r + o.hitR;
        if ((o.x - z.x) ** 2 + (o.y - z.y) ** 2 <= rad * rad) {
          damageObjective(o, z.dps * z.tick, game, z.owner);
        }
      }
    }
  }
  game.zones = prune(game.zones, (z) => z.t < z.life);
}
