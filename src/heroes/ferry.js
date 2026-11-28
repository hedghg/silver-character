import { spawnWave } from '@as/entities/wave.js';
import { spawnOrb, lobSpot } from '@as/entities/orb.js';
import { summonPet } from '@as/entities/pet.js';
import { capsuleHit, damageBrawler, damageMul, isFoe } from '@as/entities/brawler.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';
import { SPEED } from '@as/heroes/speed.js';

/* Огоньки: прямая полоса, а не конус. Ширина не растёт с расстоянием —
   вблизи она так же широка, как вдали, и новичку не надо ловить ни угол,
   ни упреждение: достаточно повернуться в сторону врага. Насквозь проходит
   бойцов и ящики, стены гасят её по дорожкам (entities/wave.js). Фронт
   идёт 8 тайлов/с — медленнее стакана Нилла, быстрее горна Трубика:
   с края дальности от огоньков ещё можно шагнуть в сторону. */
const LIGHTS = { range: 240, band: 36, speed: 384 };   // 5 тайлов, полоса 1.5 тайла

/* Бросок Бульки: навесом, как бомба Града, — стены ему не мешают. Фитиля
   нет: Булька начинает драться, едва приземлилась. Время полёта растёт
   с дальностью от fly до flyFar (stats), и летит она нарочно неспешно:
   жабу, упавшую рядом, враг должен успеть увидеть в воздухе и отойти. */
/* Радиус — круг прицела и удара Барабульки. 48 — тайл: при 34 падать
   «прямо на врага» надо было почти в точку, и сила, обещающая урон
   гарантированно, на деле мазала по любому, кто сделал шаг. */
const TOSS = { radius: 48 };
/* Бот и бросок (botSuper). flee — px/с, с которыми враг удаляется от Тины,
   чтобы считаться уходящим: меньше — это страф, а не бегство. ahead — сколько
   ещё секунд пути закладывать сверх полёта и появления; margin — насколько
   точка броска должна опережать врага, когда жаба упадёт. press — ближе
   этого Тине уже нужна Булька-танк: три тайла, как CORNERED у ботов. */
const BOT = { retoss: 0.35, flee: 45, ahead: 0.3, margin: 24, press: 150 };
const flight = (d, range, fly, flyFar) => fly + (flyFar - fly) * Math.min(1, d / range);
/**
 * Боец-новичок с компаньоном (docs/roster.md, компаньон — docs/combat.md).
 * Всё в нём прощает неточность: атака — широкая полоса, которой не надо
 * целиться в угол, а Супер работает при любом броске — Булька сама найдёт,
 * кого бить. Играть ею — значит держать врага на средней дистанции, пока
 * Булька лезет к нему вплотную.
 *
 * Вторая участница Болотной артели после Нилла: облик C4 «из топи» из
 * mockups/bulka-owner-concepts.html, нарисована в render/ferry.js.
 */
export default {
  id: 'ferry',
  name: 'ТИНА',
  cls: 'Урон',
  rarity: 'rare',
  /* Свет фонаря, а не кожа и не сланец шляпы: этим цветом красятся аура,
     команда в меню и вспышка вызова Бульки. Сланец — цвет Нилла, и два
     бойца артели с одной аурой путались бы. */
  color: '#b6e05c',
  /* tone — кожа, hair — болотно-оливковые косы, head — голова-яйцо:
     уже к подбородку, мягче общего круга. Булька сидит за мотком верёвки
     на спине, пока её не бросили (frogOut, см. tick). */
  skin: {
    hat: 'swampHat', eyes: 'ferry', acc: 'coilFrog', wpn: 'lanternPole', body: 'netCape',
    boots: 'pale', tone: '#f2c29b', hair: '#7a8a50', head: 'egg',
  },
  petLook: 'toad',

  desc: 'Перевозчица с Болотной артели: возит через топь тех, кто заблудился, и светит им фонарём, в котором вместо свечи живут огоньки. Жаба Булька ездит у неё за спиной в мотке верёвки и терпеть не может, когда на хозяйку кричат.',
  attackName: 'ОГОНЬКИ',
  attackDesc: 'Тина взмахивает фонарём, и вперёд строем летят огоньки — широкой ровной полосой. Проходят сквозь врагов и ящики и задевают каждого по разу, стены их гасят.',
  superName: 'БУЛЬКА, ФАС!',
  superDesc: 'Тина бросает Бульку через стены. Жаба сама идёт к ближайшему врагу и бьёт языком, пока её не собьют или не бросят заново.',

  /* Обе силы про Бульку, потому что супер — это и есть Булька, а новичку
     сила нужна там, куда он смотрит. Разводит их то, за что платят.
     Барабулька платит сразу и гарантированно: удар о землю достаётся, даже
     если жабу тут же собьют. Гоп платит, пока Булька жива: быстрая жаба
     не даёт от себя уйти и бьёт чаще, её уже нельзя просто оставить
     за спиной, но и сбитая в первую секунду не принесёт ничего. */
  starPowers: [
    {
      id: 'barabulka', name: 'БУЛЬКА-БАРАБУЛЬКА', icon: 'barabulka',
      desc: 'Булька летит быстрее и на клетку дальше, а падая прямо на врага, наносит ему {hurlDmg} урона.',
    },
    {
      id: 'zeal', name: 'ЖАБИЙ ГОП', icon: 'zeal',
      desc: 'Булька бегает на {+zealSpeed%} быстрее и бьёт языком на {+zealRate%} чаще.',
    },
  ],

  /* 'band', а не 'line': длину прицела берёт тот же расчёт, что и строй
     огоньков, — куда показал прицел, туда и долетят (entities/wave.js). */
  aimShape: 'band',
  superAim: { type: 'lob', radius: TOSS.radius, range: 216 },

  /* Баланс в тайлах (тайл = 48 px): скорость средняя, дальность 5 тайлов —
     как у Трубика, бросок — 4.5: пяти хватало, чтобы уронить жабу на голову
     из безопасного далека, и Барабульке нечего было к этому прибавить. Урон — урон бойца класса «Урон», а не
     поддержки: 1260 было лишь на 5% выше горна Трубика (1200), и разница
     терялась совсем. 1800 кладёт Вольта (5800) с четырёх попаданий вместо
     пяти, оставаясь ниже бомбы Града — полосой-то попасть легче.
     Числа Бульки (pet*) снимаются с уровня и кубов Тины в момент броска
     (entities/pet.js). */
  stats: {
    hp: 6800,
    speed: SPEED.med,
    ammo: 3,
    reload: 1.6,
    fireCd: 0.5,
    range: LIGHTS.range,
    dmg: 1800,
    aimWidth: LIGHTS.band * 2,  // прицел — полоса ровно той ширины, в которой бьёт
    bulletSpeed: LIGHTS.speed,  // по ней бот берёт упреждение
    superNeed: 100,
    superGain: 0.8,
    superCd: 3,
    botRange: 210,
    superRange: 216,          // 4.5 тайла, как superAim.range
    tossFly: 0.45,            // полёт вплотную, с
    tossFlyFar: 0.75,         // полёт на всю дальность, с

    petName: 'БУЛЬКА',
    petHp: 5400,
    petDmg: 720,
    petRate: 0.8,             // секунд между ударами языком
    petReach: 24,
    /* Медленнее хозяйки: от быстрой жабы не уходил даже средний боец,
       и её приходилось только сбивать. Теперь от неё можно отступить —
       но тогда отступаешь и от Тины. */
    petSpeed: SPEED.slow,
    petWake: 0.4,             // вырастает на месте, прежде чем пойти (entities/pet.js)

    /* Булька-Барабулька: 5.5 тайла и почти вдвое быстрее — от дальней жабы
       с 0.75 с полёта уже не уйти пешком. Удар о землю 1000 на девятом
       уровне — треть обычного здоровья, но не больше огоньков: сила
       добавляет к броску попадание, а не заменяет им атаку. */
    hurlRange: 264,
    hurlFly: 0.25,
    hurlFlyFar: 0.45,
    hurlDmg: 1000,

    /* Жабий гоп: +15% — это 120 px/с, быстрее любого среднего бойца,
       но медленнее быстрых. Уйти от неё может только тот, кто и так
       быстрее, а не каждый, кто шагнул назад. Темп +30%: 720 за удар
       чаще на треть — от 900 до 1170 урона в секунду, пока она жива. */
    zealSpeed: 0.15,
    zealRate: 0.3,
  },

  /* Сидит ли Булька за спиной: пока она летит или бегает по арене, моток
     пустой. Своего таймера у бойца нет — флаг держит этот хук. */
  tick(game, b) {
    b.frogOut = game.pets.some((p) => p.owner === b && p.alive)
      || game.orbs.some((o) => o.owner === b && o.visual === 'frog');
  },

  attack(game, b, ang) {
    const s = b.hero.stats;
    spawnWave(game, b, ang, {
      range: s.range, band: LIGHTS.band, speed: s.bulletSpeed,
      dmg: s.dmg, near: 1, far: 1,
      color: '#d6ffaa', visual: 'wisps', fade: 0.3,
    });
  },

  superReach(b) {
    return b.starPower === 'barabulka' ? b.hero.stats.hurlRange : b.hero.stats.superRange;
  },

  /**
   * Куда бот бросает Бульку, и бросает ли вообще (ai/bot.js зовёт вместо
   * общего правила «цель в дальности — кидай»). Булька — не снаряд,
   * а второй боец, и бросок нужен по делу:
   *   враг уходит — наперёд, ему на дорогу: жаба встанет поперёк пути,
   *     а Тина догонит сзади;
   *   Тину давят — вплотную или она ранена: жаба идёт танком и отвлекает;
   *   Барабулька — добить: удар о землю снимает последние 1000;
   *   иначе — обычный бросок в бою, с нетерпением, как у всех.
   * Живая целая Булька уже работает: бросок её только сбросит на новое
   * место, поэтому бот ждёт, пока её почти собьют (RETOSS).
   * Возвращает точку и охоту {x, y, want} — долю шанса за решение.
   */
  botSuper(game, b, foe, { d, hp, patience }) {
    if (foe.pet) return null;
    const s = b.hero.stats;
    const hurl = b.starPower === 'barabulka';
    const range = hurl ? s.hurlRange : s.superRange;
    const own = game.pets.find((p) => p.owner === b && p.alive);
    if (own && own.hp > own.maxHp * BOT.retoss) return null;
    const fly = hurl ? flight(d, range, s.hurlFly, s.hurlFlyFar) : flight(d, range, s.tossFly, s.tossFlyFar);
    // где враг будет через t секунд, если не свернёт; упреждение боты берут так же (vx, vy)
    const at = (t) => ({ x: foe.x + foe.vx * t, y: foe.y + foe.vy * t });
    const reach = (p) => Math.hypot(p.x - b.x, p.y - b.y) <= range;

    const away = (foe.vx * (foe.x - b.x) + foe.vy * (foe.y - b.y)) / Math.max(1, d);
    if (away > BOT.flee) {
      // наперёд на столько, сколько Булька вырастает, и ещё шаг: враг сам придёт к ней
      let p = at(fly + s.petWake + BOT.ahead);
      const pd = Math.hypot(p.x - b.x, p.y - b.y);
      if (pd > range) p = { x: b.x + ((p.x - b.x) * range) / pd, y: b.y + ((p.y - b.y) * range) / pd };
      // не дальше броска — но всё ещё впереди него, когда жаба упадёт; иначе это бросок в спину
      const land = at(fly);
      const ahead = Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(land.x - b.x, land.y - b.y);
      if (ahead > BOT.margin) return { ...p, want: 0.8 };
    }
    const p = at(fly);
    if (!reach(p)) return null;
    if (d < BOT.press || hp < 0.5) return { ...p, want: 0.7 };
    if (hurl && foe.hp <= s.hurlDmg * damageMul(b)) return { ...p, want: 0.8 };
    return { ...p, want: 0.2 + patience * 0.45 };
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const hurl = b.starPower === 'barabulka';
    const range = hurl ? s.hurlRange : s.superRange;
    const spot = lobSpot(game.map, b, ang, range);
    const d = Math.hypot(spot.x - b.x, spot.y - b.y);
    // урон удара снимается в момент броска, как и сила самой Бульки
    const dmg = s.hurlDmg * damageMul(b);
    spawnOrb(game, {
      x0: b.x, y0: b.y - 8, x: spot.x, y: spot.y,
      time: hurl ? flight(d, range, s.hurlFly, s.hurlFlyFar) : flight(d, range, s.tossFly, s.tossFlyFar),
      arc: 50 + d * 0.3,
      r: 12, color: '#8fcf5a', trail: 'spark', visual: 'frog',
      style: hurl ? 'hurl' : b.starPower === 'zeal' ? 'zeal' : null,
      owner: b,
      onLand(g, orb) {
        if (hurl) slam(g, b, orb.tx, orb.ty, dmg);
        summonPet(g, b, orb.tx, orb.ty);
      },
    });
    b.frogOut = true;
  },
};

/* Удар Барабульки о землю: по всем врагам в круге прицела, по разу. Круг —
   тот, что показывал прицел: фигура врага должна в него зайти хоть краем.
   Заряд супера за него не идёт — это сам супер, а не атака. Сейф бьётся
   тоже: жаба не разбирает, на что падает. */
function slam(game, b, x, y, dmg) {
  const R = TOSS.radius;
  for (const t of game.targets()) {
    if (!t.alive || !isFoe(b, t)) continue;
    if (!capsuleHit(game.seen(b, t), (px, py) => (px - x) ** 2 + (py - y) ** 2 <= (R + t.hitR) ** 2)) continue;
    damageBrawler(t, dmg, game, b, 0);
  }
  for (const t of objectiveTargets(game, b)) {
    if (Math.hypot(t.x - x, t.y - y) <= R + t.hitR) damageObjective(t, dmg, game, b);
  }
  game.fx.ring(x, y, '#b6e05c', R, R * 2.2, 0.35);
  game.fx.burst(x, y, '#8fcf5a', 16, 240, 0.4);
  game.cues.shake(3, b);
}
