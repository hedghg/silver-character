import { Fx } from '@as/render/fx.js';
import { Showdown, Duo } from '@as/modes/showdown.js';
import { GemGrab } from '@as/modes/gemgrab.js';
import { Training } from '@as/modes/training.js';
import { Tutorial } from '@as/modes/tutorial.js';
import { Dev } from '@as/modes/dev.js';
import { Drill } from '@as/modes/drill.js';
import { AzureBall } from '@as/modes/azureball.js';
import { Knockout } from '@as/modes/knockout.js';
import { HotZone } from '@as/modes/hotzone.js';
import { Heist } from '@as/modes/heist.js';
import { Promotion } from '@as/modes/promotion.js';
import { makeBrawler, applyBrawler, healMul, isFoe, unstick, superRangeOf, superUsable, REGEN_DELAY } from '@as/entities/brawler.js';
import { STAR_LEVEL, starPowerOf, starPowersOf } from '@as/progression/starpowers.js';
import { skinOf, lookOf, botSkin } from '@as/heroes/skins.js';
import { updateBullets } from '@as/entities/projectile.js';
import { updateBeams } from '@as/entities/beam.js';
import { updateSweeps } from '@as/entities/sweep.js';
import { updateChains } from '@as/entities/chain.js';
import { updateWaves } from '@as/entities/wave.js';
import { updateDiscs } from '@as/entities/disc.js';
import { updateCheckers } from '@as/entities/checker.js';
import { updatePickups } from '@as/entities/pickup.js';
import { updateGems } from '@as/entities/gem.js';
import { updateZones, healSpot } from '@as/entities/zone.js';
import { updateOrbs } from '@as/entities/orb.js';
import { updatePets } from '@as/entities/pet.js';
import { thinkBot, makeBot } from '@as/ai/bot.js';
import { say } from '@as/ai/chatter.js';
import { DEFAULT_TROPHIES, botHasStar } from '@as/progression/matchmaking.js';
import { hidden, SIGHT_X, SIGHT_Y } from '@as/ai/perception.js';
import { dist, dist2 } from '@as/core/math.js';
import { newSeed, streamOf } from '@as/core/rng.js';
import { Sfx } from '@as/core/audio.js';
import { Replay } from '@as/core/replay.js';
import { readIntent, IDLE } from '@as/core/intent.js';
import { screenCues } from '@as/core/cues.js';
import { lineOfSight } from '@as/world/collision.js';

/* Внешность боец берёт у своего класса — так по силуэту сразу видно, кто перед тобой.
   Отличаются бойцы никами, они и подписаны над полоской здоровья. */
/* Короче TAP — это клик (авто-прицел), дольше — наведение вручную. */
const TAP = 0.16;

const MODES = {
  showdown: Showdown,
  duo: Duo,          // парное столкновение
  gems: GemGrab,
  ball: AzureBall,
  hotzone: HotZone,
  heist: Heist,
  promotion: Promotion,
  knockout: Knockout,
  training: Training,
  tutorial: Tutorial,   // первые шаги при первом входе
  dev: Dev,          // полигон разработчика, см. modes/dev.js
  drill: Drill,      // сценарные комнаты для записи игры, см. modes/drill.js
};

/* Пауза перед боем. Нужна не для красоты: за эти секунды успеваешь понять,
   кто рядом с тобой стоит и куда бежать, а не разбираешься в этом уже на бегу. */
const INTRO = 3;

export class Game {
  constructor({ map, input, cam, mode = 'showdown', seed = newSeed() }) {
    this.map = map;
    this.input = input;
    this.cam = cam;
    /* Вся случайность матча растёт из этого зерна (core/rng.js): одно и то же
       зерно при одном и том же вводе — тот же бой. Потоки раздельные, чтобы
       бросок в одном не сдвигал другие: лишний бросок при расстановке не
       меняет характер ботов, а решение бота — разлёт кристаллов. Свой
       поток есть и у каждого бота, см. botRng. Режим создаётся ниже и уже
       может ими пользоваться. */
    this.seed = seed >>> 0;
    this.rng = {
      spawn: streamOf(this.seed, 'spawn'),    // кто где стоит, ники, уровни, силы
      combat: streamOf(this.seed, 'combat'),  // что и куда падает, чья сторона
      bots: streamOf(this.seed, 'bots'),      // потоки ботов и решения команд
    };
    this.fx = new Fx();
    /* Звук, встряска и то, что видно только своим, — всё, что зависит от
       того, кто смотрит (core/cues.js). Сервер подменяет это записью. */
    this.cues = screenCues(this);
    this.mode = new (MODES[mode] || Showdown)(this);

    this.brawlers = [];
    /* Компаньоны — тот же объект, что боец, но не участники матча: мест не
       занимают, кристаллов не носят, в результат не попадают. Отдельный
       список исключает их из всего этого сразу; туда, где нужна цель
       удара, их добавляет targets(). */
    this.pets = [];
    this.bullets = [];
    this.beams = [];
    this.sweeps = [];              // поворотные лучи (атака Ауриса и Финна)
    this.chains = [];              // цепи с крюком (Супер Финна)
    this.discs = [];               // ледяные диски (атака Мороза)
    this.checkers = [];            // шашки Алисы: лежащие и летящие к ней
    this.waves = [];
    this.pickups = [];
    this.gems = [];
    this.zones = [];
    this.orbs = [];
    /* Два разных вопроса, которые раньше решал один `player`.
       `player` — чей это экран: за ним ходит камера, ему рисуется HUD, его
       слышно громче всех, ему пишется результат. Им же управляет устройство
       за этим экраном, если матч не смотрят со стороны.
       `pilots` — остальные бойцы, которыми управляют люди, а не боты: второй
       игрок за той же клавиатурой, а потом — игроки по сети. Своё устройство
       сюда не входит, иначе каждый тест, подставляющий `player` руками,
       должен был бы помнить ещё и про пилота. */
    this.player = null;
    this.pilots = [];
    /* Отмотка попадания (server/rewind.js): где цель была на экране у того,
       кто бьёт. Её ставит только сервер матча; у себя и в проверках экрана
       с опозданием нет, и удар бьёт по живой цели (`seen`). */
    this.rewind = null;
    this.time = 0;
    this.finished = null;   // итог для player: { win, title, text, draw?, place? }, см. resultFor
    this.pending = null;    // результат, который покажем после короткой паузы
    this.finishT = -1;
    this.slowMo = 0;
    /* Отсчёт до начала боя. Режим может его отменить: полигону разработчика
       ждать нечего и некого, а три секунды между «поставил болванку» и
       «попробовал» превращают подбор числа в ожидание. */
    this.intro = this.mode.intro ?? INTRO;
    this.hold = 0;                 // пауза внутри матча: гол, объявление
    this.seat = { superCancelled: false };   // состояние ввода своего экрана, см. steer
    this.watch = false;            // матч смотрят со стороны, а не играют
    this.superSeen = new Set();    // у кого супер уже набран — по этому ловится момент «набрался»
  }

  /**
   * Расстановку целиком отдаём режиму: он один знает, кто с кем и сколько их.
   *
   * `level` — уровень силы, с которым игрок вышел в бой. Тот же уровень
   * получают и боты: подбор соперников по силе — это подбор соперников,
   * а не поблажка. Прокачка даёт не преимущество над ботом, а рост самих
   * чисел, за которым тянется и сложность, — иначе к девятому уровню
   * матч превращался бы в тир, и качать стало бы незачем.
   *
   * `watch` — матч без игрока: за место игрока думает такой же бот, а ввод
   * не читается вовсе. Нужен, чтобы посмотреть на карту в движении — где
   * бойцы ходят, где стоят, куда никто не заходит. Отдельного «мира без
   * игрока» для этого заводить не пришлось бы дорого: камера, HUD и половина
   * режимов держатся за `game.player`, и убирать его — значит трогать всё.
   *
   * `starPower` — звёздная сила игрока. Раздаётся здесь, после расстановки,
   * а не в каждом режиме: кто сколько стоит и где, режим решает сам, а силы
   * у всех режимов одни и те же.
   *
   * `skin` — облик игрока (heroes/skins.js), раздаётся там же и так же.
   */
  spawn(heroId, { watch = false, level = 1, starPower = '', trophies = DEFAULT_TROPHIES, skin = '' } = {}) {
    this.mode.spawn(heroId, level, trophies);
    this.equipStarPowers(starPower);
    this.dressUp(skin);
    if (!watch || !this.player) return;
    this.watch = true;
    const p = this.player;
    p.name = 'ТЕСТ';
    p.bot = makeBot(0.75, this.botRng());
    p.bot.lastX = p.x; p.bot.lastY = p.y;
  }

  /**
   * Звёздные силы на бойцов. Игроку — выбранная, если она у его бойца есть
   * и уровень до неё дорос. Боту девятого уровня — случайная из сил его
   * бойца, но не каждому: силу покупают отдельно от прокачки, и свежий
   * девятый уровень чаще всего ещё без неё (`botHasStar`).
   * Ниже девятого уровня случайных чисел здесь не тратится вовсе: матчи, на
   * которых сверены эталоны, от сил не сдвигаются.
   */
  equipStarPowers(starPower) {
    for (const b of this.brawlers) {
      if (b.level < STAR_LEVEL) continue;
      if (b.isPlayer) {
        b.starPower = starPowerOf(b.hero, starPower) ? starPower : '';
        continue;
      }
      const list = starPowersOf(b.hero);
      if (!b.bot || !list.length || !botHasStar(this.rng.spawn)) continue;
      b.starPower = this.rng.spawn.pick(list).id;
    }
  }

  /**
   * Скины на бойцов — после расстановки, как и силы: режимам об обликах
   * знать незачем. Игроку — выбранный, если это скин его бойца; ботам —
   * `botSkin`, хешем от зерна, а не из потоков мира: облик не должен
   * сдвинуть ни одного случайного числа боя. Бойцы при этом только
   * переодеваются — ни одно число в них не меняется.
   */
  dressUp(skin) {
    for (const b of this.brawlers) {
      const id = b.isPlayer ? skin : b.bot ? botSkin(b.hero.id, this.seed, b.id) : '';
      if (!skinOf(b.hero.id, id)) continue;
      b.skinId = id;
      b.skin = lookOf(b.hero, id);
    }
  }

  /**
   * Собственный поток для мозга нового бота. Отщеплён от общего, поэтому у
   * каждого бота свои броски: бот, который чаще передумывает, не сдвигает
   * прицел соседу. Зовётся в порядке появления ботов — порядок и держит
   * повторяемость.
   */
  botRng() { return this.rng.bots.fork(); }

  addBrawler(o) {
    const b = makeBrawler({ id: this.brawlers.length, ...o });
    if (b.bot) { b.bot.lastX = b.x; b.bot.lastY = b.y; }
    this.brawlers.push(b);
    if (b.isPlayer) this.player = b;
    return b;
  }

  /**
   * Всё, во что можно попасть: бойцы плюс компаньоны. Звать там, где нужна
   * цель удара, а не участник матча — для мест, зон, кристаллов и результата
   * остаётся `brawlers`. Решения ботов (кого преследовать, от кого отходить)
   * тоже на `brawlers`: компаньон для бота цель только по особому правилу.
   *
   * Без компаньонов отдаём сам список, а не копию: снаряд спрашивает это
   * каждый шаг, и на сотне пуль лишний массив за шаг был бы чистым мусором.
   */
  /**
   * Отдать бойца человеку. `read` каждый тик возвращает кадр намерений
   * (core/intent.js) — откуда он берётся, миру всё равно: соседняя клавиатура,
   * сеть или сценарий теста. Бот при этом снимается, иначе оба тянули бы
   * одного бойца в разные стороны.
   */
  addPilot(b, read) {
    const pilot = { b, read, superCancelled: false };
    b.bot = null;
    b.wantFire = false; b.wantSuper = false;
    this.pilots.push(pilot);
    return pilot;
  }

  /**
   * Человек ушёл — бойца забирает бот, и матч продолжается без дыры в составе.
   * Навык тот же, что у наблюдаемого матча: средний, без поблажек и без
   * злости. Бот берёт свой поток случайности, как любой новый бот.
   */
  dropPilot(b) {
    const i = this.pilots.findIndex((pl) => pl.b === b);
    if (i < 0) return;
    this.pilots.splice(i, 1);
    b.bot = makeBot(0.75, this.botRng());
    b.bot.lastX = b.x; b.bot.lastY = b.y;
    b.aiming = false; b.superPrimed = false; b.superAiming = false;
  }

  /**
   * Бойцы в руках людей. У себя это свой экран и пилоты рядом с ним; на
   * сервере (`input: null`) — только пилоты: `player` там — хозяин комнаты,
   * и если он ушёл, его бойца ведёт бот. Столкновение по этому списку
   * решает, не пора ли кончать матч: выбыли все люди — смотреть некому.
   */
  people() {
    const list = this.pilots.map((pl) => pl.b);
    if (this.input && this.player && !list.includes(this.player)) list.unshift(this.player);
    return list;
  }

  targets() {
    return this.pets.length ? this.brawlers.concat(this.pets) : this.brawlers;
  }

  /**
   * Фигура цели, по которой бьёт `owner`: там, где она была у него на
   * экране. У человека по сети чужие бойцы на экране в прошлом — на путь
   * снимка и запас буфера, — и целится он туда (server/rewind.js). Отдаётся
   * только форма для проверки попадания ({x, y, hitR, objective}); урон,
   * толчок и вспышка — по самой цели, где она сейчас. Без отмотки — сама цель.
   */
  seen(owner, t) {
    return this.rewind ? this.rewind.at(owner, t) : t;
  }

  /**
   * Возвращение убитого в строй — только там, где режим это позволяет.
   * Первые invul секунд он неуязвим: точка возрождения известна всем,
   * и без этой пары секунд её можно было бы просто держать под прицелом.
   *
   * Заряд супера смерть не сжигает. Раньше сжигала, и это наказывало дважды:
   * ты и так потерял позицию, кристаллы и пять секунд, а сверху терял то,
   * что копил весь бой. Хуже того, копится заряд уроном — и выгоднее было
   * отсидеться в углу с полным супером, чем разменяться в драке. Теперь
   * набранное остаётся при бойце, и в бой он возвращается с тем же козырем,
   * с которым из него вышел.
   */
  respawn(b, x, y, invul = 0) {
    b.alive = true;
    b.hp = b.maxHp;
    b.x = x; b.y = y;
    b.homeX = x; b.homeY = y;
    /* Точку возрождения режимы считают формулой от ворот и зон, а карты
       рисуются руками, и формула иногда указывает в стену. Боец, возникший
       внутри стены, оттуда уже не выйдет — поэтому проверяем здесь, один раз
       на все режимы, а не в каждой формуле по отдельности. */
    unstick(this.map, b);
    b.px = b.x; b.py = b.y;
    b.mvx = b.mvy = 0; b.vx = b.vy = 0;
    b.ammo = b.ammoMax; b.reloadT = 0; b.fireCd = 0;
    b.superCdT = 0;   // пауза после супера смертью снимается, сам заряд — нет
    b.castT = 0; b.dash = null; b.jump = null; b.knockT = 0; b.sleepT = 0; b.doubleMove = false;
    b.slowT = 0; b.rootT = 0; b.hasteT = 0; b.guardT = 0; b.shield = 0; b.hitFlash = 0; b.deathT = 0;
    b.invulT = invul;
    b.combatT = REGEN_DELAY;
    b.pending.length = 0;
    b.wantFire = false; b.wantSuper = false;
    this.fx.ring(x, y, b.ally ? '#7ee06a' : '#ff8a6a', 6, 90, 0.4);
    this.fx.burst(x, y, b.color, 12, 180, 0.45);
  }

  aliveCount() {
    let n = 0;
    for (const b of this.brawlers) if (b.alive) n++;
    return n;
  }

  /**
   * Видит ли игрок этого бойца прямо сейчас. Спрашивают и рисовальщик, и
   * эффекты: всплывающая надпись над тем, кого игрок видеть не должен, выдаёт
   * его не хуже нарисованного силуэта. Правило берётся то же самое, что у
   * ботов (`hidden` из ai/perception.js), — второй проверки видимости в
   * проекте быть не должно.
   *
   * Мёртвый смотрит матч глазами напарника: прятаться уже не от кого.
   */
  seenByPlayer(b) {
    const me = this.spectator || this.player;
    if (!me || !me.alive || b === me || !isFoe(me, b)) return true;
    return !hidden(b, me.x, me.y);
  }

  /** Свой ли это боец для игрока — по нему решают, показывать ли лечение. */
  alliedToPlayer(b) {
    const me = this.spectator || this.player;
    return !!me && !isFoe(me, b);
  }

  update(dt) {
    if (this.finished) { this.fx.update(dt); return; }

    /* Пока идёт отсчёт, мир живёт, но никто не двигается и не стреляет:
       бойцы дышат на месте, камера стоит, таймеры режима не тикают. */
    if (this.intro > 0) {
      this.intro -= dt;
      /* Отсчёт кончился — матч начался, и кто-то обязательно поздоровается.
         Делают это боты сами, каждый по своей болтливости и со своей
         задержкой, так что здороваются не хором. */
      if (this.intro <= 0) for (const b of this.brawlers) if (b.bot) say(b, 'start');
      this.readPlayerInput();
      for (const b of this.brawlers) {
        b.moveX = b.moveY = 0; b.mvx = b.mvy = 0;
        b.wantFire = false; b.wantSuper = false;
      }
      for (const b of this.brawlers) applyBrawler(b, this, dt);
      this.fx.update(dt);
      this.cam.follow((this.spectator || this.player).x, (this.spectator || this.player).y, this.map);
      Sfx.listen(this.cam.x, this.cam.y);
      return;
    }

    /* Пауза посреди матча: мир замер, управление отнято, но режим продолжает
       считать своё — так «Гол!» держит кадр на пару секунд, не останавливая
       того, кто эту паузу и завёл. Отличие от вступительного отсчёта в этом
       и только в этом. */
    if (this.hold > 0) {
      this.hold -= dt;
      this.readPlayerInput();
      for (const b of this.brawlers) {
        b.moveX = b.moveY = 0; b.mvx = b.mvy = 0;
        b.wantFire = false; b.wantSuper = false;
      }
      // Между раундами Нокаута даже отложенные атаки не должны менять итог.
      if (this.mode.id !== 'knockout') {
        for (const b of this.brawlers) applyBrawler(b, this, dt);
      }
      this.mode.update(dt);
      this.fx.update(dt);
      this.cam.follow((this.spectator || this.player).x, (this.spectator || this.player).y, this.map);
      Sfx.listen(this.cam.x, this.cam.y);
      return;
    }

    this.time += dt;

    // отложенный показ результата — на игровом таймере, не на setTimeout
    if (this.finishT > 0) {
      this.finishT -= dt;
      if (this.finishT <= 0) {
        this.finished = this.pending;
        if (this.finished.win) Sfx.win(); else Sfx.lose();
        return;
      }
    }

    // замедление времени в момент смерти игрока
    if (this.slowMo > 0) { this.slowMo -= dt; dt *= 0.35; }

    this.readPlayerInput();

    for (const b of this.brawlers) {
      if (b.bot && b.alive) thinkBot(b, this, dt);
    }
    for (const b of this.brawlers) applyBrawler(b, this, dt);
    updatePets(this, dt);
    this.watchSuperReady();

    updateBullets(this, dt);
    updateBeams(this, dt);
    updateSweeps(this, dt);
    updateChains(this, dt);
    updateWaves(this, dt);
    updateDiscs(this, dt);
    updateCheckers(this, dt);
    updatePickups(this, dt);
    updateGems(this, dt);
    updateOrbs(this, dt);
    updateZones(this, dt);
    this.mode.update(dt);
    this.fx.update(dt);

    this.cam.follow((this.spectator || this.player).x, (this.spectator || this.player).y, this.map);
    /* Уши стоят там же, где камера, то есть на самом игроке: громкость и
       панорама любого звука считаются от неё. */
    Sfx.listen(this.cam.x, this.cam.y);
    const sh = this.fx.shake;
    /* Плавная волна не режет глаз как случайный скачок координат каждый кадр.
       Амплитуда уже отфильтрована в Fx и приходит только от игрока. */
    this.cam.shakeX = Math.sin(this.time * 42) * sh;
    this.cam.shakeY = Math.cos(this.time * 37) * sh * 0.65;

    /* Запись живой игры (L) — последней строкой: мир уже досчитан, и в кадр
       попадает то, что игрок увидит, а не промежуточное состояние. Во
       вступительном отсчёте и на паузе её нет намеренно — там никто не играет,
       и эти секунды только портили бы статистику стояния на месте. */
    Replay.tick(this);
  }

  /**
   * Момент, когда супер набрался, — единственное событие, которого нет ни у кого
   * в коде: заряд копится понемногу в damageBrawler, и «готово» нигде не
   * происходит. Ловим его сравнением с прошлым кадром — у каждого бойца, а не
   * только у игрока: на сервере игрока нет, а клиентов несколько. Слышно это
   * только своему экрану (cues.superReady): ботам подсказка не нужна, а звук
   * на десять бойцов был бы трещоткой.
   */
  watchSuperReady() {
    for (const b of this.brawlers) {
      const ready = b.alive && b.superCdT <= 0 && b.superCharge >= b.superNeed && superUsable(this, b);
      if (!ready) { this.superSeen.delete(b); continue; }
      if (this.superSeen.has(b)) continue;
      this.superSeen.add(b);
      this.cues.superReady(b);
    }
  }

  /**
   * Матч кончился — режим решил, кто победил, и запомнил это у себя.
   * Показываем итог после короткой паузы.
   *
   * Сам итог мир хранит только для `player`: это итог своего экрана. Но
   * считает его режим для любого бойца (`resultFor`) — по сети людей
   * несколько, и у каждого свой итог: своя команда, своё место, свои
   * кристаллы. Клиент сетевого боя спрашивает его для себя сам (net/client.js).
   * Итог снимается в миг конца, а не в миг показа: подобранное и убитое
   * в паузе перед экраном результата в строку уже не попадает.
   */
  endMatch(delay = 1.2) {
    if (this.finished || this.finishT > 0) return;
    const result = this.resultFor(this.player);
    Replay.finish(this, result);
    this.pending = result;
    this.finishT = delay;
  }

  /**
   * Команда `team` глазами экрана: 0 — своя, 1 — чужая. Цвета и табло
   * режимов рисуются по нему, а не по номеру команды в мире: своя команда
   * у каждого синяя и слева на табло. По сети свой боец бывает и в команде 1
   * (server/match.js); у себя и на сервере `player` в команде 0, и это
   * тождество. Без команд (Столкновение) — null.
   */
  side(team) {
    if (team == null) return team;
    return team === (this.player?.team ?? 0) ? 0 : 1;
  }

  /** Итог матча глазами бойца `b`: { win, draw?, place?, title, text }. */
  resultFor(b) {
    return this.mode.resultFor(b);
  }

  /**
   * Ввод всех, кем управляют люди, — раз за тик. Свой экран читает устройство,
   * пилоты — каждый свой источник; дальше и те и другие идут через один `steer`,
   * поэтому сетевой игрок целится и стреляет по тем же правилам, что и тот,
   * кто сидит за клавиатурой. Тесты, которые ведут бойца сами, подменяют этот
   * метод пустым — так ни устройство, ни пилоты их не перебивают.
   *
   * Без устройства (`input: null`) мир на сервере: там экрана нет, и все
   * люди, включая того, чей боец считается `player`, — пилоты.
   */
  readPlayerInput() {
    if (!this.watch && this.player && this.input) {
      this.steer(this.player, this.seat, readIntent(this.input, this.cam, this.player));
    }
    for (const pl of this.pilots) this.steer(pl.b, pl, pl.read() || IDLE);
  }

  /**
   * Кадр намерений → поля бойца, которые читает `applyBrawler`. Здесь всё,
   * для чего нужен мир: автонаведение, лечащий супер, предел дальности.
   * `seat` — то, что ввод помнит между тиками (погашенный супер), у каждого
   * управляющего своё.
   */
  steer(p, seat, f) {
    if (!p.alive) {
      p.moveX = p.moveY = 0;
      p.wantFire = false; p.aiming = false;
      p.superPrimed = false; p.superAiming = false;
      return;
    }

    p.moveX = f.mx; p.moveY = f.my;

    /* Палец задаёт не точку, а направление и силу отклонения: полное
       отклонение — предел дальности того, чем сейчас целятся. Так зона
       супера ложится туда же, куда её положила бы мышь на той же дистанции. */
    p.aim = f.aim;
    if (f.reach != null) {
      const st = p.hero.stats;
      const reach = f.superHeld ? (superRangeOf(p) ?? st.range) : st.range;
      p.aimDist = f.reach * reach;
    } else {
      p.aimDist = f.dist;
    }

    /* Shift (или пробел) только выбирает супер: одного модификатора мало, чтобы
       закрывать бой телеграфом. Короткий клик ЛКМ даёт автонаведение, а после
       порога удержания раскрывается ручной прицел; пуск остаётся на отпускании. */
    const superHeld = f.superHeld;
    if (!superHeld) seat.superCancelled = false;
    else if (f.cancel) seat.superCancelled = true;
    p.superPrimed = superHeld && !seat.superCancelled && !p.dash
      && p.superCharge >= p.superNeed && superUsable(this, p);

    const manual = f.hold >= TAP;   // ЛКМ держат — целимся руками
    p.superAiming = p.superPrimed && manual;

    /* Пока держат клавишу супера, ЛКМ принадлежит суперу и только ему.
       Раньше сюда заходили лишь при заряженном супере, и первый же клик,
       потративший заряд, выбивал игрока из ветки: следующий клик — а при
       быстром двойном нажатии он приходит тем же движением — уходил в
       обычную атаку. Со стороны это выглядело так, будто супер не сработал
       вовсе. Теперь незаряженный супер просто ничего не делает. */
    if (superHeld && !seat.superCancelled && !p.dash) {
      p.wantFire = false;
      p.aiming = false;
      if (f.release != null && p.superPrimed) {
        // клик — супер уходит в ближайшего врага, зажатие — точно по курсору
        const objective = f.release < TAP && this.mode.autoAim ? this.mode.autoAim(p, true) : null;
        const quick = !objective && f.release < TAP;
        /* Лечащий супер кликом во врага не летит: он ложится туда, где вернёт
           больше здоровья своим, а если лечить некого — себе под ноги. */
        const heal = quick && p.hero.superAim?.heal;
        const foe = quick && !heal ? this.nearestTarget(p, superRangeOf(p) ?? 320) : null;
        /* Поле кладётся в точку, а сигнал горна — по направлению: у кого
           прицел не круг, тот сам знает, куда ему выгоднее (hero.healAim). */
        const mend = heal ? ((p.hero.healAim ? p.hero.healAim(this, p)
          : healSpot(this, p, p.hero.superAim.radius, p.hero.stats.superRange, (p.hero.stats.superHealTotal ?? 0) * healMul(p), SIGHT_X, SIGHT_Y)) || p) : null;
        const target = objective || foe || mend;
        if (target) {
          // лечить некого, кроме себя, — направление остаётся тем, куда смотрел
          if (target !== p) p.aim = Math.atan2(target.y - p.y, target.x - p.x);
          p.aimDist = Math.hypot(target.x - p.x, target.y - p.y);
        }
        p.wantSuper = true;
        p.superPrimed = false;
        p.superAiming = false;
      }
      return;
    }

    /* Выстрел уходит на отпускании, а не на нажатии: пока ЛКМ зажата, видно дальность
       и можно спокойно довести прицел. Короткий клик стреляет так же, но сам наводится
       на ближайшего врага — зажимать ради этого не нужно. */
    p.aiming = manual;
    p.wantFire = false;
    if (f.release != null) {
      const objective = f.release < TAP && this.mode.autoAim ? this.mode.autoAim(p, false) : null;
      const foe = !objective && f.release < TAP ? this.nearestTarget(p, p.hero.stats.range) : null;
      const target = objective || foe;
      if (target) {
        p.aim = Math.atan2(target.y - p.y, target.x - p.x);
        // навесу мало угла: ему нужно ещё и расстояние, иначе снаряд ляжет
        // не в цель, а туда, где в этот момент случайно висел курсор
        p.aimDist = Math.hypot(target.x - p.x, target.y - p.y);
      }
      // сколько держали кнопку — полигон по этому отличает клик от зажатия,
      // а до попадания эта величина иначе не доживает: снаряд о ней не знает
      p.shotHeld = f.release;
      p.wantFire = true;
    }
  }

  /**
   * Ближайший видимый противник в радиусе — цель авто-атаки.
   * Упреждения нет: бьём туда, где враг стоит сейчас. Поэтому клик выручает
   * в ближнем бою и почти бесполезен на длинной дистанции — так и задумано.
   *
   * Прямая видимость здесь спрашивается не ради зрения (за стену сверху видно
   * и так), а ради того, долетит ли выстрел: пуля в стену не цель. Навесу
   * стена не помеха, поэтому бросающему через стены её не проверяем.
   */
  nearestTarget(from, radius) {
    const lob = !!from.hero.blindFire;
    let best = null, bestD = radius * radius;
    for (const o of this.targets()) {
      if (!o.alive || !isFoe(from, o)) continue;   // по своим и своему компаньону не наводимся
      const d2 = dist2(from.x, from.y, o.x, o.y);
      if (d2 >= bestD) continue;
      if (hidden(o, from.x, from.y)) continue;               // в кустах не видно
      if (!lob && !lineOfSight(this.map, from.x, from.y, o.x, o.y)) continue;
      best = o; bestD = d2;
    }
    for (const o of this.mode.objectives || []) {
      if (!o.alive || !isFoe(from, o)) continue;
      const d2 = dist2(from.x, from.y, o.x, o.y);
      if (d2 >= bestD) continue;
      if (!lob && !lineOfSight(this.map, from.x, from.y, o.x, o.y)) continue;
      best = o; bestD = d2;
    }
    return best;
  }

  /* ---- события мира: сюда сходятся и эффекты, и звук ---- */
  onShot(b) {
    this.cues.shake(0.8, b);
    if (b.isPlayer) {
      Replay.event(this, 'shot', { aim: Math.round(b.aim * 1000), d: Math.round(b.aimDist), held: +(b.shotHeld ?? 0).toFixed(2), ammo: b.ammo });
    }
    this.cues.shot(b);
    if (this.mode.onShot) this.mode.onShot(b);
  }

  onSuper(b) {
    if (b.isPlayer) Replay.event(this, 'super', { aim: Math.round(b.aim * 1000), d: Math.round(b.aimDist) });
    this.fx.ring(b.x, b.y, '#ffe57a', b.r, b.r + 90, 0.4);
    this.cues.superFire(b.x, b.y, b, b.hero.id);
    if (this.mode.onSuper) this.mode.onSuper(b);
  }

  /** Попадание по бойцу. Урон от самого мира (яд) сюда не идёт — у него свой звук. */
  onHit(target, dmg, src) {
    if (!src) return;
    /* Попадание и полученный урон пишутся порознь: для записи это разные
       события — первое говорит про меткость человека, второе про то, что
       он проглядел. Компаньонов в записи нет: она про бойцов, и ссылается
       на них по месту в составе, где компаньона нет. */
    const rec = !target.pet && !src.pet;
    if (rec && src.isPlayer) Replay.event(this, 'hit', { who: Replay.who(this, target), dmg: Math.round(dmg), d: Math.round(dist(src.x, src.y, target.x, target.y)) });
    else if (rec && target.isPlayer) Replay.event(this, 'hurt', { who: Replay.who(this, src), dmg: Math.round(dmg), d: Math.round(dist(src.x, src.y, target.x, target.y)) });
    /* Бьющий — для сетевого клиента: своё попадание он показывает в миг
       прихода снимка, а не после буфера (net/shots.js, earlyHits). */
    this.cues.hit(target.x, target.y, dmg, target, src);
    if (this.mode.onHit) this.mode.onHit(target, dmg, src);
  }

  /** Тик ядовитого кольца. Слышно только своё: чужое шипение — просто шум. */
  onPoison(b) {
    this.cues.poison(b);
  }

  onDeath(b, src) {
    if (b.isPlayer) Replay.event(this, 'death', { who: Replay.who(this, src) });
    else if (src?.isPlayer) Replay.event(this, 'kill', { who: Replay.who(this, b) });
    /* Живой матч шумит пинами, и молчащие боты выдавали себя вернее любой
       ошибки в прицеле. Кому и когда захочется ответить — решает ai/chatter.js. */
    if (b.bot) say(b, 'death');
    if (src?.bot && src !== b) say(src, 'kill');
    this.fx.floater(b.x, b.y - 40, b.name + ' выбыл', '#ffffff', 20);
    this.cues.death(b.x, b.y, b);
    this.cues.kill(b, src);
    if (this.mode.onDeath) this.mode.onDeath(b, src);
  }

  /** Что выпадает из убитого — кубы силы или кристаллы — решает режим. */
  onKill(b, src) {
    if (this.mode.onKill) this.mode.onKill(b, src);
  }

  /**
   * Разбит ящик или хрупкое препятствие (kind — что вернул `damageCrate`).
   * Хрупкое режиму не сообщается: награды за него нет, это просто открывшийся
   * проход. Зато слышно его так же — треск выдаёт того, кто прорубается.
   */
  onCrateDestroyed(cx, cy, src, kind = 'crate') {
    this.crateFx(cx, cy, src, kind);
    const c = this.map.center(cx, cy);
    if (kind !== 'brittle' && this.mode.onCrateBroken) this.mode.onCrateBroken(c.x, c.y, src);
  }

  /* Щепки, треск и толчок разбитого ящика — отдельно от награды: клиент
     по сети играет их сам, в миг своего удара (net/shots.js). */
  crateFx(cx, cy, src, kind) {
    const c = this.map.center(cx, cy);
    const brittle = kind === 'brittle';
    this.fx.burst(c.x, c.y, brittle ? '#efe6d2' : '#c98a3a', brittle ? 10 : 16, 200, 0.45);
    this.cues.shake(brittle ? 0.5 : 1.2, src);
    this.cues.crate(c.x, c.y);
  }

  /** Стену снёс только «Обвал» Артиллерии: укрытие перестало существовать насовсем. */
  onWallDestroyed(cx, cy, src) {
    const c = this.map.center(cx, cy);
    this.fx.burst(c.x, c.y, '#96714c', 20, 260, 0.6);
    this.fx.burst(c.x, c.y, 'rgba(120,110,100,.6)', 8, 120, 0.7);
    this.fx.ring(c.x, c.y, '#c9b08a', 8, this.map.ts * 1.1, 0.4);
    this.cues.shake(2, src);
    this.cues.wall(c.x, c.y);
  }

  onCubePicked(b) {
    this.cues.cube(b.x, b.y, b);
    if (this.mode.onCubePicked) this.mode.onCubePicked(b);
  }

  /** Засчитанный шаг обучения. Отдельный звук, а не чужой: смысл у него свой. */
  onStepDone() {
    this.cues.cheer();
  }

  onGemPicked(b) {
    this.fx.floater(b.x, b.y - b.r - 20, '+1 ◆', '#8be9ff', 22);
    this.fx.ring(b.x, b.y, '#8be9ff', b.r, b.r + 40, 0.3);
    this.cues.gem(b.x, b.y, b);
  }
}
