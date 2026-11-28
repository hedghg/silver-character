import { angDiff, fxRnd, TAU } from '@as/core/math.js';
import { T } from '@as/world/tilemap.js';
import { wallClear } from '@as/world/collision.js';
import { CUBE_HP, capsuleHit, damageBrawler, damageMul, healBrawler, healMul, isFoe } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';

const FADE = 0.22;   // сколько ещё видно облако после того, как фронт дошёл до края

/**
 * Волна: облако, расходящееся конусом ОТ бойца к краю дальности.
 * Это не мгновенный удар — фронт идёт с конечной скоростью, так что издалека
 * от волны успеваешь отойти, а вблизи уже нет. Проходит насквозь всё:
 * и бойцов, и ящики, каждому достаётся ровно один раз и тем слабее,
 * чем дальше от бойца его накрыло.
 *
 * Та же волна служит горном Трубика. Отличия — опции:
 *   heal     — союзникам на пути, каждому раз за волну (0 — своих не трогает);
 *   self     — лечить ли и самого трубящего (Супер: общий сбор — это и он);
 *   wind     — вдох перед сигналом: волна уже есть, но стоит у бойца и никого
 *              не задевает. Умер на вдохе — сигнала не было;
 *   instant  — фронт сразу на краю: весь конус накрыт в первый же шаг, а
 *              расходящиеся дуги рендер дорисовывает уже для глаза;
 *   walls    — false: стены волну не останавливают;
 *   visual   — 'horn' рисует звуковые дуги с нотами вместо морозного облака;
 *   band     — полуширина прямой полосы в px: волна идёт не конусом, а полосой
 *              постоянной ширины (Огоньки Тины). spread тогда не нужен.
 * `dmg: 0` значит «врагов не трогает вовсе» — ни бойцов, ни ящиков: Супер
 * горна только лечит, и ломать им ящики было бы бесплатным бонусом.
 * `healFor(t, heal)` — сколько досталось именно этому союзнику (Полный горн),
 * `onHeal(game, t)` — что ещё случается с вылеченным (Боевой марш),
 * `healCharge` — доля заряда супера за вернувшееся здоровье: лекарю, который
 * только лечит, иначе нечем копить Супер.
 */
export function spawnWave(game, owner, ang, o) {
  const n = o.blobs ?? 9;
  const blobs = [];
  for (let i = 0; i < n; i++) {
    blobs.push({
      k: n === 1 ? 0 : (i / (n - 1)) * 2 - 1,   // положение поперёк конуса, от -1 до 1
      lag: fxRnd(0, 22),                          // отставание от фронта — край рваный
      r: fxRnd(0.8, 1.1),
      spin: fxRnd(TAU),
    });
  }
  const band = o.band ?? 0;
  game.waves.push({
    x: owner.x, y: owner.y, ang,
    spread: o.spread ?? 0, range: o.range, speed: o.speed,
    band,
    lanes: band ? bandLanes(game.map, owner.x, owner.y, ang, band, o.range) : null,
    d: 0, fade: 1, fadeT: 0,
    fadeLen: o.fade ?? FADE,   // горн гаснет дольше облака: ноты успевают всплыть
    dmg: (o.dmg ?? 500) * damageMul(owner),
    near: o.near ?? 0.45,   // до этой доли дальности урон полный
    far: o.far ?? 0.7,      // и падает до этой доли на самом краю
    charge: o.charge ?? 1,
    heal: (o.heal ?? 0) * healMul(owner),
    self: !!o.self,
    healFor: o.healFor ?? null,
    onHeal: o.onHeal ?? null,
    healCharge: o.healCharge ?? 0,
    wind: o.wind ?? 0, windMax: o.wind ?? 0,
    instant: !!o.instant,
    walls: o.walls ?? true,
    visual: o.visual ?? 'mist',
    big: !!o.big,
    color: o.color ?? owner.color,
    mist: o.mist ?? o.color ?? owner.color,
    owner,
    hit: new Set(), crateHit: new Set(),
    blobs,
  });
}

/* Дорожки полосы: сколько по каждой можно пройти до стены. Считается раз
   при выстреле: стены за полсекунды полёта не меняются.

   Строй держат два центральных огонька (средние дорожки, CORE): упёрся
   в стену хоть один из них — гаснет весь строй, и прицел кончается там же
   (bandStop). Крайние огоньки гаснут поодиночке, а остальные летят дальше
   и бьют в полную силу. Так из-за угла стены драться можно — краем полосы,
   — но не так, как раньше, когда мимо угла пролетала вся полоса, кроме
   одного огонька. Урон по числу долетевших огоньков не делится: удар
   должен бить одинаково, куда бы ни пришёлся, поэтому режется длина.

   Дорожка, что начинается за стеной сбоку от бойца, не рождается вовсе:
   иначе Тина, идущая вдоль стены, стреляла бы вдоль неё в упор, потому
   что край полосы уже лежит в стене. */
const LANES = 9;
const CORE = 0.25;   // средние дорожки (|k| ≤ CORE) — те, что под двумя центральными огоньками
function bandLanes(map, x, y, ang, band, range) {
  const lanes = laneReach(map, x, y, ang, band, range);
  const stop = coreStop(lanes, range);
  return lanes.map((l) => Math.min(l, stop));
}

function coreStop(lanes, range) {
  const core = lanes.filter((l, i) => l > 0 && Math.abs(laneK(i)) <= CORE + 1e-9);
  return Math.min(range, ...core);
}

const laneK = (i) => (i / (LANES - 1)) * 2 - 1;

/** Докуда долетит строй полосы: то же число, что у выстрела, — для прицела. */
export function bandStop(map, x, y, ang, band, range) {
  return coreStop(laneReach(map, x, y, ang, band, range), range);
}

function laneReach(map, x, y, ang, band, range) {
  const ax = Math.cos(ang), ay = Math.sin(ang);
  const nx = -ay, ny = ax;
  const lanes = [];
  for (let i = 0; i < LANES; i++) {
    const off = band * laneK(i);
    const sx = x + nx * off, sy = y + ny * off;
    // кромка за стеной сбоку от бойца не рождается вовсе
    if (!wallClear(map, x, y, sx, sy)) { lanes.push(0); continue; }
    let stop = range;
    for (let d = 0; d < range; d += 6) {
      if (map.get(Math.floor((sx + ax * d) / map.ts), Math.floor((sy + ay * d) / map.ts)) === T.WALL) { stop = d; break; }
    }
    lanes.push(stop);
  }
  return lanes;
}

/** Докуда дошла полоса на расстоянии perp поперёк от её оси. Нужна и рендеру. */
export function laneStop(w, perp) {
  const k = Math.max(-1, Math.min(1, perp / w.band));
  return w.lanes[Math.round(((k + 1) / 2) * (LANES - 1))];
}

/* Дошёл ли фронт до точки (x, y) с радиусом rad и попал ли он в конус. Вблизи
   цель занимает больший угол — иначе в упор конус бы мазал. Зовётся для обоих
   концов капсулы (см. capsuleHit), поэтому радиус приходит параметром.
   У полосы — прямоугольник: вдоль оси до фронта (или до стены на этой
   дорожке), поперёк — полуширина плюс радиус цели. */
function reaches(w, x, y, rad) {
  const dx = x - w.x, dy = y - w.y;
  if (w.band) {
    const ca = Math.cos(w.ang), sa = Math.sin(w.ang);
    const along = dx * ca + dy * sa, perp = dy * ca - dx * sa;
    if (along < -rad || Math.abs(perp) > w.band + rad) return false;
    return along - rad <= Math.min(w.d, laneStop(w, perp));
  }
  const d = Math.hypot(dx, dy);
  if (d > w.d + rad) return false;
  const half = w.spread + Math.atan2(rad, Math.max(28, d));
  return Math.abs(angDiff(w.ang, Math.atan2(dy, dx))) <= half;
}

/* near = 1 — спада нет вовсе: горн бьёт одинаково по всей дальности. Ветка
   нужна и для деления — иначе на самом краю вышло бы 0/0. */
const falloff = (w, d) =>
  d <= w.range * w.near || w.near >= 1
    ? 1
    : 1 - (1 - w.far) * ((d - w.range * w.near) / (w.range * (1 - w.near)));

export function updateWaves(game, dt) {
  if (!game.waves.length) return;
  const map = game.map;

  for (const w of game.waves) {
    /* Вдох: волна держится у бойца и идёт за ним. Убили на вдохе — сигнала
       не было, и волна гаснет, не пройдя ни шага. */
    if (w.wind > 0) {
      if (!w.owner.alive) { w.wind = 0; w.d = w.range; w.fade = 0; continue; }
      w.wind -= dt;
      w.x = w.owner.x; w.y = w.owner.y;
      if (w.wind > 0) continue;
    }
    if (w.d >= w.range) {
      w.fadeT += dt;
      w.fade = Math.max(0, 1 - w.fadeT / w.fadeLen);
      continue;
    }

    const prev = w.d;
    w.d = w.instant ? w.range : Math.min(w.range, w.d + w.speed * dt);

    // бойцы, до которых фронт дотянулся именно на этом шаге; урон падает
    // с дистанцией до центра, а сам охват считается по всей фигуре
    for (const t of game.targets()) {
      if (!t.alive || w.hit.has(t)) continue;
      const foe = isFoe(w.owner, t);
      if (foe ? w.dmg <= 0 : !mends(w, t)) continue;
      const at = game.seen(w.owner, t);
      if (!capsuleHit(at, (px, py) => reaches(w, px, py, t.hitR))) continue;
      // у полосы стены уже учтены по дорожкам (reaches)
      if (w.walls && !w.band && !wallClear(map, w.x, w.y, at.x, at.y)) continue;
      w.hit.add(t);
      if (foe) {
        damageBrawler(t, w.dmg * falloff(w, Math.hypot(at.x - w.x, at.y - w.y)), game, w.owner, w.charge);
        game.fx.burst(t.x, t.y, w.color, 9, 170, 0.32);
      } else {
        mend(game, w, t);
      }
    }
    if (w.dmg <= 0) continue;
    for (const t of objectiveTargets(game, w.owner)) {
      if (w.hit.has(t)) continue;
      if (!capsuleHit(t, (px, py) => reaches(w, px, py, t.hitR))) continue;
      if (!w.band && !wallClear(map, w.x, w.y, t.x, t.y)) continue;
      w.hit.add(t);
      damageObjective(t, w.dmg * falloff(w, Math.hypot(t.x - w.x, t.y - w.y)), game, w.owner);
      game.fx.burst(t.x, t.y, w.color, 9, 170, 0.32);
    }

    // ящики на пройденном куске: волна ломает их и идёт дальше
    const steps = Math.max(1, Math.ceil((w.d - prev) / 10));
    for (let i = -2; i <= 2; i++) {
      /* конус — пять лучей веером из бойца; полоса — пять параллельных
         дорожек, каждая до своей стены */
      const a = w.band ? w.ang : w.ang + (i / 2) * w.spread;
      const ax = Math.cos(a), ay = Math.sin(a);
      const off = w.band ? (i / 2) * w.band : 0;
      const ox = w.x - ay * off, oy = w.y + ax * off;
      const end = w.band ? Math.min(w.d, laneStop(w, off)) : w.d;
      for (let s = 0; s <= steps; s++) {
        const dd = prev + ((w.d - prev) * s) / steps;
        if (dd > end) break;
        const cx = Math.floor((ox + ax * dd) / map.ts);
        const cy = Math.floor((oy + ay * dd) / map.ts);
        if (map.get(cx, cy) === T.WALL) break;
        if (map.get(cx, cy) !== T.CRATE) continue;
        const key = cy * map.w + cx;
        if (w.crateHit.has(key)) continue;
        w.crateHit.add(key);
        const broke = map.damageCrate(cx, cy, w.dmg * falloff(w, dd));
        if (broke) game.onCrateDestroyed(cx, cy, w.owner, broke);
      }
    }

    /* Дымок на самом фронте — облако катится, а не висит на месте.
       Держим его внутри конуса и мелким: раньше шлейф расползался заметно
       шире полосы, по которой волна на самом деле бьёт, и атака выглядела
       сильнее, чем есть. */
    if (w.visual !== 'mist') continue;   // у горна вместо дымка дуги, их рисует рендер
    for (let i = 0; i < 2; i++) {
      const a = w.ang + fxRnd(-1, 1) * w.spread * 0.5;
      const d = Math.max(0, w.d - fxRnd(0, 22));
      const hw = Math.tan(w.spread) * d;        // реальная полуширина конуса здесь
      game.fx.mist(w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, a, 32, w.mist,
                   Math.min(13, 4 + hw * 0.18));
    }
  }

  game.waves = prune(game.waves, (w) => w.fade > 0);
}

/* Кого из своих волна лечит: живых союзников, а себя — только если просили.
   Лечение считается по фронту, как и урон, поэтому стоящий в конусе, но
   за стеной своё не получит — ровно как и враг за той же стеной (если волна
   вообще замечает стены, см. walls). */
function mends(w, t) {
  if (w.heal <= 0) return false;
  return t === w.owner ? w.self : true;
}

function mend(game, w, t) {
  const amount = w.healFor ? w.healFor(t, w.heal) : w.heal;
  const before = t.hp;
  healBrawler(t, amount, game, w.owner);
  const got = t.hp - before;
  /* Заряд — только за вернувшееся здоровье: иначе горн копил бы Супер,
     трубя в полных союзников, и лечение превратилось бы в бесплатный заряд. */
  if (w.healCharge > 0 && got > 0 && w.owner.alive) {
    const gain = (w.owner.hero.stats.superGain ?? 1) * w.healCharge;
    /* Лечение растёт от кубов вместе со здоровьем; на набор супера кубы
       не влияют (см. chargeOf в brawler.js), поэтому их вычитаем. */
    const flat = got / (1 + CUBE_HP * (w.owner.cubes ?? 0));
    w.owner.superCharge = Math.min(w.owner.superNeed, w.owner.superCharge + (flat / 28) * gain);
  }
  if (w.onHeal) w.onHeal(game, t, got);
  game.fx.burst(t.x, t.y, '#8bffd0', 8, 150, 0.3);
}
