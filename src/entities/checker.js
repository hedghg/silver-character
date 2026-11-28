import { damageBrawler, hitDist2, isFoe, slowBrawler } from '@as/entities/brawler.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';
import { prune } from '@as/core/list.js';

/* Дольше этого шашка к Алисе не летит — как диск Мороза: хозяйка, бегущая
   от своей шашки быстрее, чем та разгоняется, бывает только в теории, но
   вечный снаряд в мире хуже потерянного. */
const BACK_LIFE = 2.5;

/* Сколько шагов назад по курсу ищется свободное место, если шашка упёрлась
   в стену или ящик: снаряд гаснет уже внутри клетки, а лежать там нельзя. */
const BACK_STEP = 4;
const BACK_TRIES = 12;

/**
 * Шашки Алисы: брошенные мимо остаются лежать, супер зовёт их обратно.
 *
 * Шашка живёт в одном списке `game.checkers` в двух состояниях:
 *   'floor' — лежит, никого не бьёт и никому не мешает; её видят все,
 *             и в этом весь расчёт — враг видит раскладку и может
 *             не вставать на линию между шашкой и Алисой;
 *   'back'  — летит к Алисе, разгоняясь, и бьёт каждого врага на пути
 *             по разу. Летит в ту точку, где Алиса сейчас, а не где была:
 *             двигаясь, она ведёт линии возврата через врагов.
 *
 * Обратно шашка идёт сквозь стены и ящики: раскладка, брошенная до того,
 * как Алиса ушла за угол, должна сработать, а не рассыпаться о кирпич.
 * Раньше стена шашку разбивала — но тогда при броске, который теперь
 * всегда оставляет шашку, супер зависел бы от карты сильнее, чем от
 * расстановки. Укрытие от супера остаётся только в виде расстояния: дальше
 * `reach` шашки не слышат зов.
 *
 * Список — по порядку появления: старая шашка всегда раньше новой, и лимит
 * снимает первую же лежащую.
 */

/**
 * Положить шашку. Упавшая о стену ищет место шагом назад по курсу полёта
 * `ang`. `o`: `white` — цвет, `cap` — сколько её шашек может лежать сразу,
 * `crownAt` — через сколько секунд лежания шашка становится дамкой (без
 * звёздной силы — Infinity), `r` — радиус.
 */
export function dropChecker(game, owner, x, y, ang, o) {
  const map = game.map;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let i = 0; i < BACK_TRIES && map.blocksBullet(Math.floor(x / map.ts), Math.floor(y / map.ts)); i++) {
    x -= dx * BACK_STEP; y -= dy * BACK_STEP;
  }
  const c = {
    x, y, px: x, py: y,
    owner,
    white: !!o.white,
    r: o.r ?? 12,
    state: 'floor',
    t: 0,                       // сколько пролежала; у летящей — сколько летит
    crownAt: o.crownAt ?? Infinity,
    v: 0, dmg: 0, slow: 0, slowMul: 1,
    hit: null,
    spin: 0,
    alive: true,
  };
  game.checkers.push(c);
  // седьмая вытесняет самую старую лежащую — летящие к Алисе уже не на доске
  const mine = game.checkers.filter((k) => k.alive && k.owner === owner && k.state === 'floor');
  for (let i = 0; i < mine.length - o.cap; i++) {
    mine[i].alive = false;
    game.fx.burst(mine[i].x, mine[i].y, mine[i].white ? '#f4f1ea' : '#3a3542', 4, 70, 0.25);
  }
  game.fx.burst(x, y, c.white ? '#f4f1ea' : '#3a3542', 4, 80, 0.22);
  game.cues.checker(x, y);
  return c;
}

/** Лежащие шашки бойца, до которых дотянется супер: в `reach` от него. */
export function floorCheckers(game, owner, reach) {
  return game.checkers.filter((c) => c.alive && c.owner === owner && c.state === 'floor'
    && (c.x - owner.x) ** 2 + (c.y - owner.y) ** 2 <= reach * reach);
}

/** Дамка ли лежащая шашка: пролежала свои секунды (звёздная сила «В дамки»). */
export const crowned = (c) => c.t >= c.crownAt;

/**
 * Позвать шашки к хозяйке. `o`: `reach`, `dmg` — урон каждой (уже
 * с уровнем и кубами), `v0`/`accel`/`vmax` — разгон, `slow`/`slowMul` —
 * что вешает дамка (если 0 — ничего). Возвращает, сколько позвала.
 */
export function recallCheckers(game, owner, o) {
  const list = floorCheckers(game, owner, o.reach);
  for (const c of list) {
    c.slow = crowned(c) ? o.slow : 0;
    c.slowMul = o.slowMul;
    c.state = 'back';
    c.t = 0;
    c.v = o.v0;
    c.accel = o.accel;
    c.vmax = o.vmax;
    c.dmg = o.dmg;
    c.hit = new Set();
    game.fx.ring(c.x, c.y, '#ffd86b', c.r * 0.6, c.r * 2.2, 0.3);
  }
  return list.length;
}

export function updateCheckers(game, dt) {
  if (!game.checkers.length) return;
  for (const c of game.checkers) {
    if (!c.alive) continue;
    c.px = c.x; c.py = c.y;
    // партия кончилась вместе с хозяйкой: доска не ждёт её возвращения в строй
    if (!c.owner.alive) { c.alive = false; continue; }
    c.t += dt;
    if (c.state !== 'back') continue;
    c.spin += dt * 14;
    c.v = Math.min(c.vmax, c.v + c.accel * dt);
    const hx = c.owner.x - c.x, hy = c.owner.y - c.y;
    const len = Math.hypot(hx, hy);
    if (len <= c.owner.r || c.t > BACK_LIFE) { catchChecker(game, c); continue; }
    const step = Math.min(len, c.v * dt);
    sweep(game, c, c.x + (hx / len) * step, c.y + (hy / len) * step);
  }
  game.checkers = prune(game.checkers, (c) => c.alive);
}

/* Путь за шаг — мелкими отрезками: на полной скорости шашка иначе
   проскакивала бы цель. */
function sweep(game, c, tx, ty) {
  const fx = c.x, fy = c.y;
  const n = Math.max(1, Math.ceil(Math.hypot(tx - fx, ty - fy) / (c.r * 0.8)));
  for (let i = 1; i <= n; i++) {
    const x = fx + ((tx - fx) * i) / n, y = fy + ((ty - fy) * i) / n;
    c.x = x; c.y = y;
    strike(game, c);
  }
}

function catchChecker(game, c) {
  c.alive = false;
  game.fx.ring(c.owner.x, c.owner.y, '#ffd86b', c.owner.r * 0.4, c.owner.r * 1.1, 0.18);
}

/* Каждого врага шашка задевает раз за возвращение. Заряда супера возврат
   не даёт (chargeMul 0): шесть шашек сквозь врага иначе заряжали бы
   следующий супер, и раскладка кормила бы сама себя. */
function strike(game, c) {
  const owner = c.owner;
  for (const t of game.targets()) {
    if (!t.alive || c.hit.has(t) || !isFoe(owner, t)) continue;
    const rad = t.hitR + c.r;
    if (hitDist2(game.seen(owner, t), c.x, c.y) > rad * rad) continue;
    c.hit.add(t);
    damageBrawler(t, c.dmg, game, owner, 0);
    if (c.slow) slowBrawler(t, c.slow, c.slowMul);
    game.fx.burst(t.x, t.y, '#ffd86b', 8, 170, 0.3);
  }
  for (const t of objectiveTargets(game, owner)) {
    if (c.hit.has(t)) continue;
    const rad = t.hitR + c.r;
    if (hitDist2(t, c.x, c.y) > rad * rad) continue;
    c.hit.add(t);
    damageObjective(t, c.dmg, game, owner);
    game.fx.burst(t.x, t.y, '#ffd86b', 8, 170, 0.3);
  }
}
