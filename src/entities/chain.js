import { dist } from '@as/core/math.js';
import { moveCircle } from '@as/world/collision.js';
import { damageBrawler, damageMul, hitDist2, isFoe } from '@as/entities/brawler.js';
import { prune } from '@as/core/list.js';

/**
 * Цепь с крюком — Супер Финна «На буксир». Крюк летит по прямой; попал во
 * врага — цепь натягивается (`stun`), потом тянет его к Финну и отпускает
 * вплотную, внутри дуги замаха. Не попал — Супер потрачен.
 *
 * Притянутый **прикован, но не оглушён**: пока цепь натягивается и тянет, он
 * не может шагнуть сам (`rootT`), зато целится и стреляет. Раньше он ходил
 * всё это время, и стоило ему пятиться или стоять у стены — шаг назад съедал
 * запас цепи (`tow`), и до Финна он не доезжал: супер «не притягивал». Теперь
 * дорога у цепи вся своя, а у цели остаётся ответ огнём. Поэтому здесь не
 * `startDash`: рывок отбирает и управление, а этот Супер отбирать его не
 * должен. Вся его цена в том, что выдернутого надо добить самому, вблизи
 * и на виду, пока его команда идёт выручать.
 *
 * Сам Финн с места не сходит и неуязвимым не становится — тянет он, а не его.
 *
 * Урона у крюка по умолчанию нет: цена супера — потраченный заряд, награда —
 * выдернутый из строя враг, а не сама цифра. Урон ему возвращает звёздная
 * сила, и она же — единственная причина, по которой `dmg` здесь ещё есть.
 *
 * o: { speed, range, dmg, charge, pull, caught, stun, r, onHook(…), onRelease(…) }
 */
export function fireChain(game, owner, ang, o = {}) {
  const off = owner.r + 4;
  game.chains.push({
    owner, ang,
    x: owner.x + Math.cos(ang) * off,
    y: owner.y + Math.sin(ang) * off,
    speed: o.speed ?? 1000,
    range: o.range ?? 336,
    traveled: 0,
    r: o.r ?? 10,
    dmg: (o.dmg ?? 0) * damageMul(owner),
    charge: o.charge ?? 0.25,
    pull: o.pull ?? 450,        // скорость буксировки, px/с
    caught: o.caught ?? 65,     // на каком расстоянии от Финна цепь отпускает
    stun: o.stun ?? 0,          // сколько цель стоит прикованной, прежде чем её потянут
    onHook: o.onHook || null,      // что случится в момент попадания (звёздная сила)
    onRelease: o.onRelease || null, // …и когда буксировка кончилась, чем бы она ни кончилась
    tow: 0,                     // сколько цепи цели ещё осталось проехать, см. hook()
    target: null,
    ox: 0, oy: 0,               // где крюк сидит относительно центра цели
    state: 'fly',
    t: 0,
    done: false,
  });
}

/* Дольше этого не тянем ни при каких обстоятельствах. Само собой это уже
   не срабатывает — дорогу ограничивает запас цепи (см. hook), и полная
   буксировка укладывается в секунду, — но цель могло унести прыжком или
   вытолкнуть из-под цепи, и висеть на ней вечно она не должна. */
const MAX_PULL = 2.6;
const SPARK = '#cfd8e2';

export function updateChains(game, dt) {
  if (!game.chains.length) return;
  for (const c of game.chains) {
    if (c.done) continue;
    if (!c.owner.alive) { c.done = true; continue; }
    if (c.state === 'fly') flyStep(game, c, dt);
    else pullStep(game, c, dt);
  }
  game.chains = prune(game.chains, (c) => !c.done);
}

/** Полёт крюка: шагами меньше собственного радиуса, иначе он перепрыгнет цель. */
function flyStep(game, c, dt) {
  const map = game.map;
  const full = c.speed * dt;
  const steps = Math.max(1, Math.ceil(full / (c.r * 1.6)));
  const sx = (Math.cos(c.ang) * full) / steps, sy = (Math.sin(c.ang) * full) / steps;

  for (let i = 0; i < steps; i++) {
    c.x += sx; c.y += sy;
    c.traveled += full / steps;

    const cx = Math.floor(c.x / map.ts), cy = Math.floor(c.y / map.ts);
    if (map.blocksBullet(cx, cy)) {   // стены и ящики крюк останавливают
      game.fx.burst(c.x, c.y, SPARK, 6, 140, 0.3);
      c.done = true;
      return;
    }

    for (const t of game.targets()) {
      if (!t.alive || !isFoe(c.owner, t)) continue;
      if (t.jump) continue;           // он в воздухе, цеплять там нечего
      const rad = t.hitR + c.r;
      if (hitDist2(t, c.x, c.y) > rad * rad) continue;
      hook(game, c, t);
      return;
    }

    if (c.traveled >= c.range) {
      game.fx.burst(c.x, c.y, SPARK, 5, 120, 0.28);
      c.done = true;
      return;
    }
  }
}

function hook(game, c, target) {
  c.target = target;
  c.state = 'pull';
  /* Крюк остаётся ровно там, где вошёл, и дальше едет вместе с целью.
     Прыжок в её центр в момент попадания читался рывком на полкорпуса —
     цепь дёргалась вперёд ровно тогда, когда должна была натянуться. */
  c.ox = c.x - target.x; c.oy = c.y - target.y;
  /* Сколько цепи цель может проехать. Считается один раз, от длины броска,
     и дальше только убывает.

     Без этого запаса буксировка кончалась только по расстоянию до Финна,
     а Финн в это время не стоит: шаг назад — и дистанция снова больше
     `caught`, тянуть можно опять. Отходя, он вёз пойманного через всю
     карту, пока не упрётся в потолок по времени. Супер при этом перестаёт
     быть «выдернул к себе под замах» и становится «уволок, куда хотел».

     Теперь цель проезжает ровно ту дорогу, которая была между ней и Финном
     в момент попадания, и ни пикселем больше: стоит Финн — доедет вплотную,
     пятится — доедет настолько, насколько он не пятился.

     Меряется расстояние между центрами, а не пройденный крюком путь: крюк
     вылетает из-за корпуса Финна и останавливается о край чужого, и этих
     полутора корпусов как раз хватало, чтобы цель вставала в 115 px вместо
     обещанных 65 — то есть у самой кромки замаха, а не под ним. */
  c.tow = Math.max(0, dist(c.owner.x, c.owner.y, target.x, target.y) - c.caught);
  if (c.dmg) damageBrawler(target, c.dmg, game, c.owner, c.charge);
  if (c.onHook) c.onHook(game, c.owner, target);
  game.fx.burst(target.x, target.y, SPARK, 12, 220, 0.35);
  game.fx.ring(target.x, target.y, SPARK, target.r * 0.5, target.r * 1.9, 0.3);
  game.cues.shake(3, c.owner, target);
}

/** Буксировка: цель едет к Финну по той же геометрии, что и обычная ходьба. */
function pullStep(game, c, dt) {
  const t = c.target, o = c.owner;
  c.t += dt;
  if (!t.alive || c.t > MAX_PULL) { release(game, c); return; }
  // прикован всё время цепи; чуть с запасом, чтобы таймер не мигнул между кадрами
  t.rootT = Math.max(t.rootT, 0.1);

  const d = dist(t.x, t.y, o.x, o.y);
  c.x = t.x + c.ox; c.y = t.y + c.oy;
  if (c.t < c.stun) return;      // цепь натягивается: цель уже не ходит, но ещё не едет
  if (d <= c.caught) { release(game, c); return; }

  const step = Math.min(c.pull * dt, d - c.caught, c.tow);
  if (step <= 0) { release(game, c); return; }
  c.tow -= step;
  const fromX = t.x, fromY = t.y;
  moveCircle(game.map, t, ((o.x - t.x) / d) * step, ((o.y - t.y) / d) * step);
  c.x = t.x + c.ox; c.y = t.y + c.oy;

  /* Упёрлись в стену — цепь рвётся. Тащить цель сквозь карту нельзя: крюк
     и так не летит через стены, и протаскивать за них было бы нечестно. */
  if (Math.hypot(t.x - fromX, t.y - fromY) < step * 0.35) {
    game.fx.burst(t.x, t.y, SPARK, 8, 180, 0.3);
    release(game, c);
  }
}

/**
 * Цепь отпустила — довезла, порвалась о стену или выдохлась по времени.
 * Награда за попадание считается отсюда, а не от самого попадания: тянуть
 * цель через полкарты Финн может секунду с лишним, и окно, начатое броском,
 * успевало бы кончиться раньше, чем приедет тот, ради кого оно давалось.
 */
function release(game, c) {
  c.done = true;
  if (c.onRelease) c.onRelease(game, c.owner, c.target);
}
