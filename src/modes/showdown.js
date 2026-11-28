import { TH, rr } from '@as/render/theme.js';
import { HUD } from '@as/render/scorebar.js';
import { clamp, lerp, TAU } from '@as/core/math.js';
import { MAX_LEVEL } from '@as/progression/levels.js';
import { damageBrawler, giveCube, resetCubes } from '@as/entities/brawler.js';
import { spawnCube } from '@as/entities/pickup.js';
import { getHero, HERO_LIST } from '@as/heroes/index.js';
import { T } from '@as/world/tilemap.js';
import { SIGHT_X, SIGHT_Y } from '@as/ai/perception.js';
import { DEFAULT_TROPHIES, botLevel, makeOpponent } from '@as/progression/matchmaking.js';
import { matchNames } from '@as/progression/matchnames.js';
import { circleBlocked } from '@as/world/collision.js';

const BOTS = 9;            // девять ботов плюс игрок
const FIRST_SHRINK = 35;   // сек до первого сжатия
const EVERY = 14;          // сек между сжатиями
const STEP_TILES = 3;      // на сколько тайлов ужимается каждая сторона
const MIN_TILES = 10;      // минимальный размер безопасной зоны
const TICK = 0.5;          // как часто капает урон вне зоны

/* Прочность ящика растёт со средним уровнем силы: на первом 3000, на
   девятом 5000. Урон бойцов тоже растёт с уровнем (×1.8 на девятом), и без
   этой поправки прокачанные вскрывали бы ящики вдвое быстрее — фарм
   превращался бы из спора за ящик в пробежку по карте. Растёт прочность
   медленнее урона нарочно: сильный состав всё же чуть быстрее набирает силу. */
const CRATE_HP_MIN = 3000;
const CRATE_HP_MAX = 5000;

/* Из убитого падает 1 + треть его кубов, но не больше пяти. Раньше выпадало
   всё накопленное плюс один, и один удачный размен в середине матча решал
   исход: убийца забирал чужой фарм целиком. Теперь охота на богатого выгодна,
   но собственные ящики остаются основным источником силы. */
const KILL_DROP_MAX = 5;
export const killDrop = (cubes) => Math.min(KILL_DROP_MAX, 1 + Math.floor(cubes / 3));

/* Насколько близко к середине зоны считается «пришёл». Не в точку: десять
   бойцов, сошедшихся в один пиксель, — это не бой, а куча. Шесть тайлов —
   примерно рабочая дистанция стрелка, то есть расстояние, с которого друг
   друга уже видно и есть за что драться. */
const MID_PULL = 288;
const CENTER_BIAS = 0.9;        // вес удалённости ящика от середины против удалённости от бота

/* Парное столкновение: пять пар. Павший возвращается, пока жив напарник, —
   через BACK секунд и с INVUL секундами неуязвимости: рядом с напарником
   может идти драка, и без неё он возникал бы прямо под чужие выстрелы. */
const PAIRS = 5;
const BACK = 15;
const INVUL = 3;
/* Напарники стоят рядом: полтора тайла — вплотную, но не друг в друге. */
const PAIR_GAP = 72;
/* Дальше этого бот идёт к напарнику, а не по своим делам: пара, которая
   разбрелась по карте, — это два одиночки, и смысл режима пропадает. */
const LEASH = 360;
/* Ближе этого к видимому врагу куб не повод бросать бой — им займётся
   `lure` по ходу перестрелки. Шесть тайлов: дальше можно и сбегать. */
const CUBE_DUEL = 288;

/** Прочность ящика при среднем уровне силы бойцов в матче. */
export function crateHpFor(avgLevel) {
  // не clampLevel: тот округляет, а средний уровень бывает дробным
  const k = (clamp(avgLevel, 1, MAX_LEVEL) - 1) / (MAX_LEVEL - 1);
  return Math.round(CRATE_HP_MIN + (CRATE_HP_MAX - CRATE_HP_MIN) * k);
}

/**
 * Столкновение: зона сжимается, последний оставшийся побеждает.
 *
 * Два вида. Одиночная — все против всех, команд нет (team null). Парная
 * (`duo`) — пять пар: павший возвращается в строй, пока жив напарник,
 * а кубы пара копит вместе. Остальные правила у них общие, поэтому это
 * один режим с флагом, а не два. «Участник» ниже — боец в одиночном
 * и пара в парной (`unitOf`).
 */
export class Showdown {
  constructor(game, { duo = false } = {}) {
    this.id = duo ? 'duo' : 'showdown';
    this.duo = duo;
    /* Все против всех: карточки перед боем и экран итога строятся не по
       командам, хотя пары для мира — команды. */
    this.ffa = true;
    this.game = game;
    const m = game.map;
    this.safe = { x0: 0, y0: 0, x1: m.pxW, y1: m.pxH };
    this.target = { ...this.safe };
    this.timer = FIRST_SHRINK;
    this.step = 0;
    this.shrinking = false;
    this.zoneT = new Map();
    /* Место каждого выбывшего участника, снятое в миг, когда он выбыл. По
       нему итог у каждого свой (resultFor): по сети людей несколько, и
       выбывают они в разное время. */
    this.places = new Map();
    /* Кто кого убил последним — для выбывшего, который смотрит бой дальше
       (watchFor): камера идёт за его убийцей, а не на пустое место. */
    this.slayers = new Map();
  }

  get nextShrinkIn() { return this.timer; }

  /** Участник, за которого боец играет: он сам или его пара. */
  unitOf(b) { return this.duo ? b.team : b.id; }

  /* Участники, которые ещё в игре. Мёртвый из живой пары не выбыл: он
     вернётся, пока второй жив, — а когда пали оба, возвращать его уже
     не к кому. Поэтому «в игре» — это ровно «есть живой боец». */
  standing() {
    const set = new Set();
    for (const b of this.game.brawlers) if (b.alive) set.add(this.unitOf(b));
    return set;
  }

  /** Выбыл ли боец насовсем: его участника больше нет в игре. */
  isOut(b) {
    return !!b && !this.standing().has(this.unitOf(b));
  }

  /** Живой напарник бойца, если он есть. */
  mateOf(b) {
    if (!this.duo || !b) return null;
    return this.game.brawlers.find((o) => o !== b && o.alive && o.team === b.team) || null;
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    if (this.duo) this.spawnPairs(heroId, level, trophies);
    else this.spawnSolo(heroId, level, trophies);
    const game = this.game;
    const avgLevel = game.brawlers.reduce((sum, b) => sum + b.level, 0) / game.brawlers.length;
    game.map.setCrateMax(crateHpFor(avgLevel));
    game.cam.follow(game.player.x, game.player.y, game.map);
  }

  /** Игрок и боты по точкам спавна карты, команд нет — team остаётся null. */
  spawnSolo(heroId, level, trophies) {
    const game = this.game;
    const rng = game.rng.spawn;
    const points = rng.shuffle([...game.map.spawns]);
    /* Ники матча — из общего пула (progression/matchnames.js), свои у каждого боя.
       Пул уже перемешан своим зерном, перетасовка лишь раздаёт его по бойцам. */
    const names = rng.shuffle(matchNames(12));

    const p0 = points.pop();
    game.addBrawler({ hero: getHero(heroId), x: p0.x, y: p0.y, isPlayer: true, name: 'ТЫ', level });
    for (let i = 0; i < BOTS; i++) {
      const p = points.pop();
      game.addBrawler({
        hero: rng.pick(HERO_LIST), x: p.x, y: p.y,
        name: names[i % names.length],
        /* Уровень бота — из подбора: целятся по трофеям, а прокачка игрока
           только держит разрыв в двух уровнях (progression/matchmaking.js). */
        level: botLevel(trophies, level, rng),
        bot: makeOpponent(trophies, game.botRng()),
      });
    }
  }

  /**
   * Пять пар. Точки те же, что у одиночного, но из десяти берутся пять самых
   * далёких друг от друга: пар вдвое меньше, и разнести их можно шире, чем
   * десять одиночек. Напарник встаёт вплотную к своей точке — пара начинает
   * бой вместе. Игрок — в паре 0.
   */
  spawnPairs(heroId, level, trophies) {
    const game = this.game;
    const rng = game.rng.spawn;
    const bases = rng.shuffle(spread(rng.shuffle([...game.map.spawns]), PAIRS));
    const names = rng.shuffle(matchNames(12));
    let n = 0;
    for (let team = 0; team < PAIRS; team++) {
      const p = bases[team % bases.length];
      const q = beside(game.map, p.x, p.y);
      for (const [i, at] of [p, q].entries()) {
        if (team === 0 && i === 0) {
          game.addBrawler({ hero: getHero(heroId), x: at.x, y: at.y, isPlayer: true, name: 'ТЫ', level, team, ally: true });
          continue;
        }
        game.addBrawler({
          hero: rng.pick(HERO_LIST), x: at.x, y: at.y, team, ally: team === 0,
          name: names[n++ % names.length],
          level: botLevel(trophies, level, rng),
          bot: makeOpponent(trophies, game.botRng()),
        });
      }
    }
  }

  inSafe(x, y) {
    const s = this.safe;
    return x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1;
  }

  shrink() {
    const m = this.game.map;
    const t = this.target;
    const cut = STEP_TILES * m.ts;
    const w = (t.x1 - t.x0) / m.ts, h = (t.y1 - t.y0) / m.ts;
    if (w <= MIN_TILES || h <= MIN_TILES) return false;
    t.x0 += cut; t.y0 += cut; t.x1 -= cut; t.y1 -= cut;
    this.step++;
    this.shrinking = true;
    return true;
  }

  update(dt) {
    const game = this.game;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.shrink();
      this.timer = EVERY;
    }

    // сжимаем плавно, а не рывком
    const k = 1 - Math.pow(0.02, dt);
    for (const key of ['x0', 'y0', 'x1', 'y1']) {
      this.safe[key] = lerp(this.safe[key], this.target[key], k);
    }

    // урон вне зоны, тиками, чтобы цифры не заливали экран
    const dps = 220 + this.step * 150;
    for (const b of game.targets()) {
      if (!b.alive) { this.zoneT.delete(b); continue; }
      if (this.inSafe(b.x, b.y)) { this.zoneT.set(b, 0); continue; }
      const acc = (this.zoneT.get(b) || 0) + dt;
      if (acc >= TICK) {
        this.zoneT.set(b, acc - TICK);
        damageBrawler(b, dps * TICK, game, null);
        game.fx.burst(b.x, b.y - b.r, TH.poisonEdge, 4, 90, 0.4);
        game.onPoison(b);
      } else {
        this.zoneT.set(b, acc);
      }
    }

    if (this.duo) this.respawnPairs(dt);
    game.spectator = this.spectate(game.player);
    this.checkEnd();
  }

  /**
   * Конец матча. Мир кончается, когда в игре остался один участник или
   * когда выбыли все люди: дальше боты доигрывали бы бой, которого никто
   * не смотрит. По сети людей несколько: выбывшему его экран показывает
   * итог сам (net/client.js), а мир идёт, пока в игре есть другие.
   */
  checkEnd() {
    const game = this.game;
    if (game.pending) return;
    const standing = this.standing();
    const people = game.people();
    if (people.length && !people.some((b) => standing.has(this.unitOf(b)))) {
      game.slowMo = 0.4;
      game.endMatch(1.1);
      return;
    }
    if (standing.size > 1) return;
    for (const b of game.brawlers) {
      if (b.alive) game.fx.floater(b.x, b.y - 60, 'ПОБЕДА!', '#ffe57a', 34);
    }
    game.endMatch(1.2);
  }

  /** Сколько ждать возвращения; 0 — если возвращаться не к кому. */
  respawnLeft(b) {
    return this.mateOf(b) ? Math.max(0, BACK - b.deathT) : 0;
  }

  /* Павший возвращается рядом с живым напарником и без кубов: счёт у него
     начинается заново (onCubePicked). */
  respawnPairs(dt) {
    const game = this.game;
    for (const b of game.brawlers) {
      if (b.alive) continue;
      const mate = this.mateOf(b);
      if (!mate) continue;
      b.deathT += dt;
      if (b.deathT < BACK) continue;
      const at = beside(game.map, mate.x, mate.y);
      resetCubes(b);
      game.respawn(b, at.x, at.y, INVUL);
    }
  }

  /**
   * Кого смотрит павший, пока ждёт возвращения, — живого напарника.
   * Методом: клиент сетевого матча спрашивает это для своего бойца сам.
   */
  spectate(b) {
    if (!b || b.alive) return null;
    return this.mateOf(b);
  }

  /**
   * Кого смотрит выбывший, пока бой идёт без него (по сети мир не кончается
   * с его выбыванием): сначала того, за кем уже идёт камера, пока тот жив;
   * павшего — сменяет его убийца, а если убил не боец (яд, или убийца тоже
   * пал) — ближайший живой. Так камера остаётся там, где дерутся, и не
   * прыгает по карте без причины.
   */
  watchFor(b, cur) {
    if (cur?.alive) return cur;
    const from = cur || b;
    if (!from) return null;
    const by = this.slayers.get(from);
    if (by?.alive) return by;
    let best = null, bd = Infinity;
    for (const o of this.game.brawlers) {
      if (!o.alive) continue;
      const d = (o.x - from.x) ** 2 + (o.y - from.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  /**
   * Итог — по месту участника. Выбывший получил место в миг, когда выбыл
   * (places), а оставшийся к концу матча — первый, если он один. Живой
   * среди живых бывает, только если матч кончился раньше, чем решился:
   * тогда он делит место с остальными уцелевшими.
   */
  resultFor(b) {
    const kills = b?.kills ?? 0, cubes = b?.cubes ?? 0;
    const standing = this.standing();
    const key = b ? this.unitOf(b) : null;
    const alive = standing.has(key);
    if (alive && standing.size === 1) {
      return { win: true, place: 1, title: 'ПОБЕДА!',
        text: (this.duo ? 'Ваша пара осталась последней.' : 'Ты остался последним.') +
          ' Убийств: ' + kills + ' · кубов силы: ' + cubes };
    }
    const place = alive ? standing.size : (this.places.get(key) ?? standing.size + 1);
    return { win: false, place,
      title: alive ? 'МЕСТО: ' + place : this.duo ? 'ПАРА ВЫБЫЛА' : 'ТЫ ВЫБЫЛ',
      text: 'Место: ' + place + ' · убийств: ' + kills + ' · кубов силы: ' + cubes };
  }

  /**
   * Место участник получает, когда у него не осталось ни одного живого
   * бойца: сколько участников ещё в игре, плюс один. В одиночном это то же
   * число, что `b.place`; в парной павший с живым напарником мест не берёт.
   */
  onDeath(b, src) {
    const by = src?.owner ?? src;   // убил компаньон — значит, его хозяин
    if (by && by !== b && this.game.brawlers.includes(by)) this.slayers.set(b, by);
    const key = this.unitOf(b);
    const standing = this.standing();
    if (!standing.has(key) && !this.places.has(key)) this.places.set(key, standing.size + 1);
    // конец ловится сразу, а не на следующем шаге режима: смерть бывает и вне его
    this.checkEnd();
  }

  /** Из убитого выпадает часть его кубов, см. killDrop. */
  onKill(b) {
    const drop = killDrop(b.cubes);
    for (let i = 0; i < drop; i++) {
      const a = (i / drop) * TAU + this.game.rng.combat.float();
      spawnCube(this.game, b.x, b.y, Math.cos(a) * 130, Math.sin(a) * 130);
    }
  }

  /* Кубы у пары общие: подобранный одним сразу достаётся обоим. Счёт при
     этом у каждого свой — вернувшийся в строй начинает с нуля и дальше
     растёт вместе с напарником, отставая ровно на то, что потерял. */
  onCubePicked(b) {
    const mate = this.mateOf(b);
    if (!mate) return;
    giveCube(mate, this.game);
    this.game.cues.cube(mate.x, mate.y, mate);
  }

  onCrateBroken(x, y) {
    const a = this.game.rng.combat.rnd(TAU);
    spawnCube(this.game, x, y, Math.cos(a) * 90, Math.sin(a) * 90);
  }

  /**
   * Что бот должен делать в столкновении: не влезать в яд, набить кубов
   * на ближайших ящиках, а набив — идти в середину зоны искать драку.
   * В паре — прежде всего держаться напарника.
   */
  botPlan(b) {
    const s = this.safe;
    const mid = { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 };
    const plan = { home: mid };
    if (!this.inSafe(b.x, b.y)) plan.escape = mid;

    /* Напарник далеко — сначала к нему: пара сильна тем, что она вместе,
       а ящики и середина подождут. */
    const mate = this.mateOf(b);
    if (mate && Math.hypot(b.x - mate.x, b.y - mate.y) > LEASH) {
      plan.goal = { x: mate.x, y: mate.y, stopAt: PAIR_GAP * 2 };
      plan.goalWhy = 'к напарнику';
      return plan;
    }

    /* Фарм не бесконечен. Живой игрок набирает кубы и идёт искать драку;
       бот же всегда получал целью ближайший ящик, а ящиков по углам хватает
       на весь матч — и середина карты пустовала, пока яд не сгонял туда всех
       разом. Ни на одной из трёх карт «столкновения» в центральной трети
       нет ни одного ящика, так что своим ходом бот там не оказывался вовсе.
       Сколько кубов считать достаточным — вопрос характера: жадный докапывает
       свой угол, наглый бросает ящики раньше. */
    /* Сколько кубов считать достаточным — раньше 1–4, и боты к концу матча
       ходили с четырьмя–шестью, пока у живого игрока их выходило за двадцать,
       а на полу лежали полтора десятка неподобранных. Игрок фармит, пока
       яд не прогонит с углов, а не до «хватит»; теперь и бот: порог растёт
       вместе с жадностью, а сжатие зоны (`step`) всё равно сгонит всех
       в середину — ящики на краю к тому времени уже в яду. */
    const enough = this.step >= 3 ? 0 : 4 + Math.round(b.bot.greed * 6);

    /* Куб на земле — лучше любого ящика: он уже готов, и его же заметит
       соперник. Ищется только в кадре бота (честность та же, что и у врага),
       и не дальше, чем стоит бежать за ним, не бросая напарника на поводке. */
    const cube = this.nearestCube(b, mate);
    if (cube) {
      plan.lure = cube;
      /* В бою кубом занимается `lure` (fight), а вне боя — цель режима: кто
         видит куб и не видит врага вблизи, идёт за ним, а не бродит к ящику. */
      const foe = b.bot.sight.target;
      const near = foe && b.bot.sight.seen && Math.hypot(b.x - foe.x, b.y - foe.y) < CUBE_DUEL;
      if (!near) {
        plan.goal = { x: cube.x, y: cube.y, stopAt: 6 };
        plan.goalWhy = 'куб силы';
        plan.objectiveFirst = true;
      }
      return plan;
    }
    /* Пара ищет ящик от середины между напарниками, а не каждый от себя.
       Иначе двое уходили к разным ящикам, упирались в поводок и метались
       между «к напарнику» и «к ящику», не вскрыв ни одного: ящик в закутке
       с дверью на дальней стороне стоит ближе по прямой, чем по дороге.
       Середина у обоих одна, поэтому и ящик у пары выходит общий. */
    const from = mate ? { x: (b.x + mate.x) / 2, y: (b.y + mate.y) / 2 } : b;
    const crate = b.cubes < enough ? this.pickCrate(from, mid) : null;
    if (crate) {
      plan.goal = { x: crate.x, y: crate.y, shoot: true, stopAt: 96 };
      plan.goalWhy = 'ящик';
    } else if (Math.hypot(b.x - mid.x, b.y - mid.y) > MID_PULL) {
      plan.goal = { x: mid.x, y: mid.y, stopAt: MID_PULL };
      plan.goalWhy = 'нафармился, идёт в середину';
    }
    return plan;
  }

  /**
   * Ящик для фарма: не просто ближайший, а с поправкой на середину карты.
   * Ближайший к себе ящик уводил ботов по углам, а драка и самые плотные
   * россыпи (у карт «Большая игра» и «Королевский лабиринт» в центре ящиков
   * больше трети) оставались игроку: он собирал там 20+ кубов, боты — 6.
   * Штраф за удалённость ящика от середины тянет выбор внутрь, но не
   * отменяет ближний ящик под ногами: он всё равно выигрывает у далёкого.
   */
  pickCrate(from, mid) {
    const map = this.game.map;
    let best = null, bestScore = Infinity;
    for (let cy = 0; cy < map.h; cy++) {
      for (let cx = 0; cx < map.w; cx++) {
        if (map.get(cx, cy) !== T.CRATE || map.brittle(cx, cy)) continue;
        const p = map.center(cx, cy);
        const score = Math.hypot(p.x - from.x, p.y - from.y) + CENTER_BIAS * Math.hypot(p.x - mid.x, p.y - mid.y);
        if (score < bestScore) { bestScore = score; best = { cx, cy, x: p.x, y: p.y }; }
      }
    }
    return best;
  }

  /**
   * Ближайший лежащий куб в кадре бота и в безопасной зоне. Куб, брошенный
   * убитым или выпавший из ящика, видят все одинаково, поэтому спрашиваем
   * тот же кадр, что и у зрения (`SIGHT_X/Y`), а не всю карту. Пара ходит
   * за кубом от середины между напарниками, как и за ящиком: кубы у неё
   * общие, и бежать за ним вдвоём в разные стороны незачем.
   */
  nearestCube(b, mate) {
    let best = null, bestD = Infinity;
    for (const p of this.game.pickups) {
      if (!p.alive || Math.abs(p.x - b.x) > SIGHT_X || Math.abs(p.y - b.y) > SIGHT_Y) continue;
      if (!this.inSafe(p.x, p.y)) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d >= bestD) continue;
      if (mate && Math.hypot(p.x - mate.x, p.y - mate.y) > LEASH * 1.6) continue;
      best = p; bestD = d;
    }
    return best;
  }

  drawZone(ctx, view) {
    const s = this.safe;
    const pad = 3000;
    ctx.fillStyle = TH.poison;
    // четыре полосы вокруг безопасного прямоугольника
    ctx.fillRect(view.x0 - pad, view.y0 - pad, (view.x1 - view.x0) + pad * 2, s.y0 - view.y0 + pad);
    ctx.fillRect(view.x0 - pad, s.y1, (view.x1 - view.x0) + pad * 2, view.y1 - s.y1 + pad);
    ctx.fillRect(view.x0 - pad, s.y0, s.x0 - view.x0 + pad, s.y1 - s.y0);
    ctx.fillRect(s.x1, s.y0, view.x1 - s.x1 + pad, s.y1 - s.y0);

    const pulse = 0.6 + Math.sin(performance.now() / 220) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = TH.poisonEdge;
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 16]);
    ctx.lineDashOffset = -performance.now() / 40;
    ctx.strokeRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, w) {
    const game = this.game;
    ctx.save();
    ctx.fillStyle = TH.panel;
    rr(ctx, w - 234, 20, 214, 76, 14); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px ' + TH.font;
    ctx.textAlign = 'left';
    ctx.fillText(this.duo ? 'ПАР: ' + this.standing().size : 'ЖИВЫХ: ' + game.aliveCount(), w - 216, 48);
    ctx.font = 'bold 17px ' + TH.font;
    const s = Math.max(0, Math.ceil(this.timer));
    const time = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (this.shrinking) {
      ctx.fillStyle = TH.poisonEdge;
      ctx.fillText('ЯД СЖИМАЕТСЯ: ' + time, w - 216, 76);
    } else {
      ctx.fillStyle = '#cfe0c0';
      ctx.fillText('ЯД ЧЕРЕЗ ' + time, w - 216, 76);
    }
    ctx.restore();
  }

  /* Для ленты выбываний (render/killfeed.js): справа панель «живых» до 96,
     а левый угол у Столкновения пуст — туда лента встаёт под самый край. */
  feedTop(side) {
    return side ? 106 : HUD.top;
  }
}

/** Парное столкновение: то же одиночное, только пятью парами. */
export class Duo extends Showdown {
  constructor(game) { super(game, { duo: true }); }
}

/* Из точек — n самых далёких друг от друга: первая берётся как есть,
   каждая следующая — та, до которой от уже взятых дальше всего. */
function spread(points, n) {
  const out = points.slice(0, 1);
  const rest = points.slice(1);
  while (out.length < n && rest.length) {
    let best = 0, bestD = -1;
    rest.forEach((p, i) => {
      const d = Math.min(...out.map((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2));
      if (d > bestD) { best = i; bestD = d; }
    });
    out.push(rest.splice(best, 1)[0]);
  }
  return out;
}

/* Свободное место рядом с точкой — для напарника. Сперва в сторону середины
   карты: пара встаёт лицом к бою, а не в угол за спиной. */
function beside(map, x, y) {
  const toMid = Math.atan2(map.pxH / 2 - y, map.pxW / 2 - x);
  for (const d of [PAIR_GAP, PAIR_GAP * 1.5, PAIR_GAP * 0.7]) {
    for (let i = 0; i < 8; i++) {
      const a = toMid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (TAU / 8);
      const nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d;
      if (!circleBlocked(map, nx, ny, 30)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}
