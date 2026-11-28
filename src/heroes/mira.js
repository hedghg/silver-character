import { fireBullet } from '@as/entities/projectile.js';
import { spawnOrb, lobSpot } from '@as/entities/orb.js';
import { capsuleHit, isFoe, sleepBrawler, deepAsleep, schedule } from '@as/entities/brawler.js';
import { lineOfSight } from '@as/world/collision.js';
import { hidden } from '@as/ai/perception.js';
import { SPEED } from '@as/heroes/speed.js';

/* Звёздочки-снаряды: очередь из четырёх, по одной через GAP, все по одной
   линии. Летят 11 тайлов/с, прямо — на 7 тайлов, а отразившись хоть раз,
   весь путь — до 11. Весь путь ≤ 12.5 тайла — правило дальности держится,
   и отскок складывает его внутрь обзора.

   Очередь вместо одной Звёздочки — потому что одна узкая звезда на шесть
   тайлов почти не попадала прямо, а рикошет разыгрывался редко: Мира без
   стены оставалась без урона. Четыре звезды по четверти урона бьют
   ровнее — пара дошла, пара мимо, — а в сумме залп на пятую часть
   сильнее прежней звезды.

   Отскакивают звёзды сколько угодно: путь кончает длина, а не счётчик.
   Счётчик был, и в узком месте звезда гасла о стену, хотя долететь
   успевала бы. Прибавка же — только за первые два отскока (buffs): ×1.25
   урона и +5 px радиуса за каждый (12 → 17 → 22). Ширина — чтобы
   в рикошет попадали: после излома звезда летит ещё полсекунды, и цель
   успевает сойти с линии. Без потолка прибавки коридор в два тайла
   умножал бы залп вчетверо одним удачным углом. */
const STAR = { range: 336, bounceRange: 528, speed: 528, r: 12, bounces: Infinity, buffs: 2, bounceMul: 1.25, grow: 5 };
const STARS = 4;
const GAP = 0.08;

/* Колыбельная: Звёздочка летит сама, неспешно и видно для всех — 0.55 с
   на любую дистанцию, над стенами. Облако — 1.6 тайла: накрыть двоих можно,
   если они стоят кучей, но не всю команду. back — через сколько после
   посадки Звёздочка возвращается в руку: пока её нет, у Миры пустая
   ладонь, и противник видит, что супер потрачен. */
const DUST = { r: 77, fly: 0.55, back: 1.0 };

/* Бот и Колыбельная (botSuper). press — ближе этого враг уже нырнул к Мире;
   guard — насколько близко враг к её союзнику, чтобы считаться нырнувшим
   к нему; lead — на сколько секунд вперёд бот ведёт точку броска. */
const BOT = { press: 150, guard: 110, lead: 0.35 };

/**
 * Первая легендарная. Контроль, который **выключает**: Мороз замедляет,
 * Нилл держит место кляксой, а Мира забирает врага из драки совсем — на пару
 * секунд он не ходит и не стреляет. Главный ответ ныряльщикам: Коржику после
 * Абордажа, Сайласу после рывка, Брану после Разгона.
 *
 * Легендарная не силой, а тем, сколько надо держать в голове: атака бьёт
 * больнее, чем дальше путь по стенам, а сон ломается первым же ударом —
 * команда должна решить, кто и когда бьёт спящего.
 *
 * Младшая горничная королевской обсерватории (группа «Королевский двор»,
 * CONCEPTS.md). Облик — строение А «покатые плечи» из
 * mockups/mira-concepts.html, нарисована в render/mira.js.
 */
export default {
  id: 'mira',
  name: 'МИРА',
  cls: 'Контроль',
  rarity: 'legendary',
  /* Бледно-голубой Звёздочки, а не мятный платья: этим цветом красятся
     аура, команда в меню и вспышки — главное в Мире то, что летит из руки. */
  color: '#a9c8ff',
  /* Своя фигура целиком (render/mira.js): тонкий лиф, юбка трапецией, волосы
     до пят. eyes — ключ, по которому drawHero отдаёт бойца её рисунку. */
  skin: { eyes: 'mira', tone: '#f6dcc8', hair: '#f2e6d0' },

  desc: 'Младшая горничная королевской обсерватории. По ночам протирает линзы телескопа и записывает звёзды для придворного звездочёта, поэтому днём всё время хочет спать. Однажды в подол к ней упала живая звезда — Мира спрятала её от звездочёта. Звёздочка роняет крошечные звёзды, а Мира бросает их в тех, кто мешает спать.',
  attackName: 'ПОПРЫГУНЬЯ',
  attackDesc: 'Мира бросает очередь из четырёх звёзд, которые роняет Звёздочка. Звёзды отскакивают от стен, а после первого и второго отскока становятся больше и бьют сильнее. Ящики не отражают — их звезда бьёт и гаснет.',
  superName: 'КОЛЫБЕЛЬНАЯ',
  superDesc: 'Звёздочка сама летит над стенами и рассыпается сонной пылью. Враги в облаке засыпают: не ходят и не стреляют. Любой урон будит спящего почти сразу.',

  /* Одна сила — про её собственную точность, другая — про командную игру
     вокруг сна: так же разведены силы у Сайласа. */
  starPowers: [
    /* id прежний, от третьего отскока: под ним сила лежит в сохранениях
       игроков, и выбор не должен пропасть. Третий отскок убрали потому,
       что он не случался: на всех наших картах путь с тремя изломами до
       врага находился в двух случаях из четырёхсот. Перескок работает на
       любой карте — нужен только второй враг рядом. */
    {
      id: 'lucky', name: 'ЗВЁЗДНАЯ ЧЕХАРДА', icon: 'lucky',
      desc: 'Попав во врага, звезда перескакивает к ближайшему другому врагу в {hopTiles} тайлах и бьёт его с силой {hopMul%}.',
    },
    {
      id: 'starfall', name: 'ЗВЕЗДОПАД', icon: 'starfall',
      desc: 'Удар, который будит усыплённого Колыбельной, наносит на {+starfallMul%} больше урона.',
    },
  ],

  /* Прицел — путь звёзд целиком, с отскоками (render/aim.js): без него
     рикошет — лотерея, а с ним — приём. */
  aimShape: 'ricochet',
  superAim: { type: 'lob', radius: DUST.r, range: 288 },

  /* Баланс в тайлах (тайл = 48 px): скорость средняя, прямая дальность
     7 тайлов, с отскоками — до 11. Здоровья чуть больше Мороза: 6000 не
     хватало пережить ныряльщика до того, как сон его возьмёт. Урон — залп
     из четырёх звёзд (dmg — весь залп, за звезду dmg / pellets): Вольта
     (5800) кладёт с четырёх полных залпов, а отражёнными — с трёх, из-за
     угла. Супер копится примерно за пять полных залпов: сон стоит дороже
     урона, и прибавка залпа не должна его удешевить. */
  stats: {
    hp: 6600,
    speed: SPEED.med,
    ammo: 3,
    reload: 1.8,
    fireCd: 0.45,
    range: STAR.range,
    bounceRange: STAR.bounceRange,
    bounces: STAR.bounces,
    bounceBuffs: STAR.buffs,
    bounceMul: STAR.bounceMul,
    bounceGrow: STAR.grow,
    dmg: 1800,                 // залп; за звезду — dmg / pellets, 450
    pellets: STARS,
    aimWidth: STAR.r * 2,
    bulletSpeed: STAR.speed,   // по ней бот берёт упреждение
    superNeed: 100,
    superGain: 0.32,
    superCd: 3,
    botRange: 288,
    superRange: 288,           // 6 тайлов, как superAim.range
    dustR: DUST.r,
    dustFly: DUST.fly,
    sleep: 1.5,                // сон, с
    wake: 0.4,                 // сколько ещё спит, если ударили, с

    /* Звёздная чехарда: перескок к соседу. Три тайла — «стоят рядом»:
       пара, прикрывающая друг друга, или враг с Булькой. Половина силы —
       того удара, что пришёлся по первому, с отскоками и шириной: второй
       получает прибавку за разыгранную стену, но меньше того, в кого
       целились. */
    hopTiles: 3,
    hopMul: 0.5,

    /* Звездопад: +50% удару, который будит. Один тяжёлый удар по спящему
       снимает почти половину полоски — ради этого команда и ждёт, а не
       добивает сон очередью. */
    starfallMul: 0.5,
  },

  /* Пуста ли рука: Звёздочка улетела в Колыбельную и ещё не вернулась.
     Своего таймера у бойца нет — держит его этот хук. */
  tick(game, b, dt) {
    if (b.starOutT > 0) b.starOutT = Math.max(0, b.starOutT - dt);
  },

  /* Очередь по образцу Коржика (schedule): звёзды уходят из руки по одной,
     туда, куда смотрел прицел в момент нажатия, — очередь не ведут следом
     за мышью. Прыжок или сон очередь обрывают. */
  attack(game, b, ang) {
    const s = b.hero.stats;
    const throwStar = () => {
      if (!b.alive || b.jump || b.sleepT > 0) return;
      fireBullet(game, b, ang, {
        speed: s.bulletSpeed, range: s.range, r: STAR.r, dmg: s.dmg / s.pellets,
        bounces: s.bounces, bounceBuffs: s.bounceBuffs, bounceMul: s.bounceMul,
        bounceGrow: s.bounceGrow, bounceRange: s.bounceRange,
        color: '#cfe0ff', visual: 'star',
        onImpact: b.starPower === 'lucky' ? (g, x, y, hit, star) => hop(g, b, x, y, hit, star) : null,
      });
    };
    throwStar();
    for (let i = 1; i < s.pellets; i++) schedule(b, GAP * i, throwStar);
  },

  /**
   * Куда бот бросает Колыбельную, и бросает ли (ai/bot.js зовёт вместо
   * общего правила). Сон — не урон: тратить его на врага в другом конце
   * карты незачем, он ценен против того, кто лезет в драку:
   *   враг нырнул к Мире или она ранена — на него, почти наверняка;
   *   враг вплотную к её союзнику — на него же, защищая своего;
   *   в облако попадут двое — стоит того;
   *   иначе — с нетерпением, как у всех.
   * Спящего второй раз не усыпляют. Возвращает {x, y, want} или null.
   */
  botSuper(game, b, foe, { d, hp, patience }) {
    if (foe.pet || foe.sleepT > 0) return null;
    const s = b.hero.stats;
    const p = { x: foe.x + foe.vx * BOT.lead, y: foe.y + foe.vy * BOT.lead };
    if (Math.hypot(p.x - b.x, p.y - b.y) > s.superRange) return null;
    if (d < BOT.press || hp < 0.5) return { ...p, want: 0.85 };
    const guarded = game.brawlers.some((m) => m !== b && m.alive && !isFoe(b, m)
      && Math.hypot(m.x - foe.x, m.y - foe.y) < BOT.guard);
    if (guarded) return { ...p, want: 0.7 };
    const caught = game.brawlers.filter((t) => t.alive && isFoe(b, t) && !t.pet
      && Math.hypot(t.x - p.x, t.y - p.y) < s.dustR + t.hitR).length;
    if (caught >= 2) return { ...p, want: 0.75 };
    return { ...p, want: 0.12 + patience * 0.4 };
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const spot = lobSpot(game.map, b, ang, s.superRange);
    const d = Math.hypot(spot.x - b.x, spot.y - b.y);
    const bonus = b.starPower === 'starfall' ? s.starfallMul : 0;
    spawnOrb(game, {
      x0: b.x, y0: b.y - 8, x: spot.x, y: spot.y,
      time: s.dustFly, arc: 26 + d * 0.12,
      r: 12, color: '#cfe0ff', trail: 'spark', visual: 'star',
      owner: b,
      onLand(g, orb) { lullaby(g, b, orb.tx, orb.ty, bonus); },
    });
    b.starOutT = s.dustFly + DUST.back;
  },
};

/* Звёздная чехарда: звезда, попавшая в бойца, перескакивает к ближайшему
   другому врагу. Цель выбирается честно: сквозь стену и ящик не прыгает,
   а в сидящего в кустах, которого сама Мира не видит, не прыгает тоже —
   та же `hidden()`, что у ботов и рендера. Иначе перескок выдавал бы
   спрятавшихся. Смотрит глазами Миры, а не с места удара: оттуда до
   любой цели перескока ближе, чем видно в куст, и прятать было бы некого. Прыжок
   один: перескок сам больше не прыгает. Мимо ли пролетит, решает полёт —
   это обычная пуля, просто выпущенная с места удара. */
function hop(game, b, x, y, hit, star) {
  if (!hit || hit.objective || !star) return;
  const s = b.hero.stats;
  const reach = s.hopTiles * game.map.ts;
  let to = null, best = Infinity;
  for (const t of game.targets()) {
    if (t === hit || !t.alive || !isFoe(b, t)) continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d > reach || d >= best || hidden(t, b.x, b.y)) continue;
    if (!lineOfSight(game.map, x, y, t.x, t.y)) continue;
    to = t; best = d;
  }
  if (!to) return;
  const next = fireBullet(game, b, Math.atan2(to.y - y, to.x - x), {
    speed: s.bulletSpeed, range: reach + to.hitR, r: star.r,
    /* Убитого пуля и так не задевает, а убитая Булька уже выбыла из списков,
       и ссылка на неё в снимке сети повисла бы. */
    color: '#f1e9ff', visual: 'star', spare: hit.alive ? hit : null,
  });
  // с места удара, а не от руки Миры; урон — доля того, что пришлось по первому
  next.x = next.px = x; next.y = next.py = y;
  next.dmg = star.dmg * s.hopMul;
  next.bounced = star.bounced;
  /* Своего выстрела у клиента для перескока нет — сервер родил его сам,
     и по углу его нельзя путать с копией предсказанной пули (net/shots.js). */
  next.hop = true;
}

/* Сонная пыль: засыпают враги, чья фигура хоть краем зашла в облако.
   Компаньоны не спят — у зверя нет ни хода, ни выстрела, которые сон бы
   забрал, он только встал бы столбом на месте. Урона нет, поэтому и заряда
   супера за это нет. */
function lullaby(game, b, x, y, bonus) {
  const s = b.hero.stats;
  const R = s.dustR;
  for (const t of game.brawlers) {
    if (!t.alive || !isFoe(b, t)) continue;
    if (!capsuleHit(game.seen(b, t), (px, py) => (px - x) ** 2 + (py - y) ** 2 <= (R + t.hitR) ** 2)) continue;
    // уже спит крепко — сон не продлевается: второй супер подряд не должен держать вечно
    if (deepAsleep(t)) continue;
    if (sleepBrawler(t, s.sleep, s.wake, bonus)) game.fx.ring(t.x, t.y, '#d9ccff', t.r * 0.6, t.r * 1.6, 0.4);
  }
  game.fx.ring(x, y, '#d9ccff', R * 0.3, R, 0.45);
  game.fx.ring(x, y, '#ffffff', R * 0.6, R * 1.15, 0.3);
  game.fx.burst(x, y, '#d9ccff', 22, 200, 0.6);
  game.cues.lullaby(x, y);
}
