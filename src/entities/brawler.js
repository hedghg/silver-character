import { clamp, dist2, fxRandom, TAU } from '@as/core/math.js';
import { moveCircle, circleBlocked } from '@as/world/collision.js';
import { T } from '@as/world/tilemap.js';
import { TH } from '@as/render/theme.js';
import { spawnCube } from '@as/entities/pickup.js';
import { clampLevel, levelScale, statAt, HP_STEP, DMG_STEP } from '@as/progression/levels.js';
import { damageObjective, objectiveTargets } from '@as/entities/objective.js';
import { skinOf, lookOf } from '@as/heroes/skins.js';

/* Габариты у всех одинаковые, и это не упрощение, а правило.
   Пока танк был толще убийцы, один и тот же проём в тайл шириной для одного
   существовал, а для другого нет: класс определял, какими маршрутами по карте
   тебе вообще можно ходить. Карту приходилось бы рисовать под самого крупного,
   и вся разница в габаритах пропадала бы всё равно — только вместе с проёмами.
   Поэтому корпус и хитбокс общие: карта одинаково проходима для всех,
   а прицел одинаково честен. Разница между классами живёт в цифрах и силуэте,
   а не в том, кто куда протискивается. */
export const BODY_R = 20;   // столкновения со стенами: в проём 48 px входит любой
export const HIT_R = 17;    // по нему считаются попадания

/* Боец нарисован выше своей точки: (x, y) приходится на шею, а голова висит
   над ней (render/hero.js, масштаб BODY_R / R = 1.25). Хитбокс-круг вокруг
   точки оставлял верхние ~20 px головы неуязвимыми: сверху и снизу этого не
   видно, а по горизонтали пуля проходила сквозь голову и летела дальше — тот
   самый прицел, ради честности которого габариты сделаны общими, врал.
   Поэтому фигура — не круг, а капсула: отрезок от (x, y − HEAD_UP) до (x, y)
   с тем же радиусом HIT_R. По ширине (±17) он совпадает с головой, по высоте
   покрывает −37…+17. Урона за голову нет: это середина фигуры по ширине,
   а не бонусная зона, и клик, и боты целятся всё так же в (x, y). */
export const HEAD_UP = 20;

/* Насколько высоко торчит голова именно у этой цели. Кубы силы растят hitR,
   и голову надо растить тем же множителем, иначе у бойца с десятью кубами
   она вылезла бы из капсулы. У цели режима (сейф) головы нет вовсе. */
const headUp = (t) => (t.objective ? 0 : HEAD_UP * (t.hitR / HIT_R));

/**
 * Квадрат расстояния от точки до фигуры цели — общий для всех попаданий
 * точкой: пуля, крюк, корпус в рывке. У бойца это расстояние до капсулы
 * (вертикального отрезка над точкой), у цели режима — до самой точки: круг,
 * как и было. Разрыва-«талии», как у двух кругов, тут нет — фигура одна.
 */
export function hitDist2(t, x, y) {
  const up = headUp(t);
  return dist2(x, y, t.x, up ? clamp(y, t.y - up, t.y) : t.y);
}

/**
 * Ближайшая к прямой точка капсулы — для луча, который бьёт вдоль линии
 * (ox, oy) + s·(dx, dy), направление единичное. Перпендикуляр к линии вдоль
 * вертикального отрезка меняется линейно по y, так что достаточно найти y, где
 * он обнуляется, и прижать к отрезку. Дальше по этой точке луч считает свои
 * «вдоль» и «поперёк», как считал по центру. У цели режима — её точка.
 */
export function capsuleAim(t, ox, oy, dx, dy) {
  const up = headUp(t);
  if (!up) return { x: t.x, y: t.y };
  const y0 = t.y - up, y1 = t.y;
  const cy = Math.abs(dx) > 1e-6 ? clamp(oy + ((t.x - ox) * dy) / dx, y0, y1) : clamp(oy, y0, y1);
  return { x: t.x, y: cy };
}

/**
 * Задета ли капсула угловой атакой — волной или взмахом. cb(x, y) проверяет
 * один конец фигуры; попал хоть шея, хоть макушка — попал. Концы капсулы
 * (два круга радиуса hitR в 20 px друг от друга) перекрываются, поэтому по
 * углу между ними разрыва нет: «талия», из-за которой два круга не годятся
 * для пули, здесь не мешает — она поперёк луча, а не по дуге. У цели режима
 * конец один, головы у неё нет.
 */
export function capsuleHit(t, cb) {
  if (cb(t.x, t.y)) return true;
  const up = headUp(t);
  return up ? cb(t.x, t.y - up) : false;
}

export const CUBE_DMG = 0.10;   // +10% урона за куб силы
export const CUBE_HP = 0.10;    // +10% максимального здоровья за куб

/* Разгон и торможение, px/с². Мгновенной смены направления в игре нет:
   скорость — это вектор, который дотягивается до желаемого с постоянным темпом.
   Отсюда бесплатно берётся вся нужная асимметрия — развернуться на 180° стоит
   вдвое дороже, чем повернуть на 90°, и в разы дороже, чем поправить курс,
   — и не нужно ни особых случаев, ни таймеров разворота.

   При 120 px/с полный разворот занимает 240/900 ≈ 0.27 с, поворот на 90° — 0.19 с,
   старт с места — 0.13 с. Этого хватает, чтобы разгон чувствовался весом,
   но не настолько, чтобы нельзя было уйти с линии выстрела.
   Класс может утяжелить себе поворот через stats.accel — так сделана Артиллерия. */
export const ACCEL = 900;
export const BRAKE = 1500;   // отпустил клавиши — тормозим заметно резче, чем разворачиваемся

/* Куст прячет целиком — но только пока сидящий в нём молчит. Выстрел и
   полученный урон выдают его на секунду с небольшим: заросли скрывают того,
   кто там сидит, а не того, кто оттуда работает. Без этого куст с дальнобойным
   бойцом внутри становился бы позицией, из которой можно стрелять, ничем не
   рискуя, — и единственным ответом на неё было бы не подходить вообще. */
export const EXPOSE_SHOT = 1.1;
export const EXPOSE_HIT = 0.7;

/** Выдать бойца, где бы он ни прятался, на t секунд. */
export function expose(b, t) {
  if (t > b.exposeT) b.exposeT = t;
}

/* Белая вспышка попавшего — сколько секунд. Клиент по сети ставит её
   своему попаданию сам, не дожидаясь сервера (net/shots.js), — той же длины. */
export const HIT_FLASH = 0.18;

export const REGEN_DELAY = 3.0;   // сек вне боя до начала восстановления
export const REGEN_TICK = 1.0;    // порции идут раз в секунду
export const REGEN_AMOUNT = 0.10; // доля максимального здоровья за одну порцию

export function makeBrawler(o) {
  const s = o.hero.stats;
  /* Уровень силы поднимает урон, здоровье и лечение способностями. В stats —
     числа девятого уровня, и уровень их только уменьшает (progression/levels.js).
     `baseHp` уже с ним, а множители уровня остаются полями (`applyLevel`),
     чтобы кубы силы умножались на уровень, а не затирали его. */
  const level = clampLevel(o.level ?? 1);
  const hp = statAt(s.hp, level, HP_STEP);
  const b = {
    id: o.id,
    hero: o.hero,
    level,
    /* Выбранная звёздная сила или пустая строка. Ставит её игра после
       расстановки (Game.spawn): режимам о силах знать незачем. */
    starPower: '',
    name: o.name || o.hero.name,
    color: o.color || o.hero.color,
    /* Скин — id облика (heroes/skins.js) или пустая строка. Бой его не
       читает вовсе: он нужен рисовалке и карточкам, а числа у бойца те же
       при любом облике. `o.skin` — поля облика напрямую, для компаньона. */
    skinId: skinOf(o.hero.id, o.skinId) ? o.skinId : '',
    skin: { ...lookOf(o.hero, o.skinId), ...(o.skin || {}) },
    isPlayer: !!o.isPlayer,
    bot: o.bot || null,
    team: o.team ?? null,        // null — режим без команд, все против всех
    ally: o.ally ?? !!o.isPlayer,   // «за нас» — по этому раскрашены полоски здоровья
    gems: 0,                     // кристаллы в режиме «Захват»

    x: o.x, y: o.y, px: o.x, py: o.y,
    /* Где он последний раз появился. Точку возрождения режим считает в миг
       возрождения, заранее её не узнать; последняя — лучшая догадка, и к ней
       идёт компаньон, пока хозяин мёртв. */
    homeX: o.x, homeY: o.y,
    vx: 0, vy: 0,                                // фактическое смещение за кадр: по нему боты берут упреждение
    mvx: 0, mvy: 0,                               // скорость ходьбы: набирается и гасится не мгновенно
    r: BODY_R,                                    // столкновения со стенами
    hitR: HIT_R,                                  // попадания пуль
    combatT: REGEN_DELAY, regenT: REGEN_TICK, regenerating: false,

    baseHp: hp, maxHp: hp, hp,
    dmgMul: 1, cubes: 0, kills: 0, deaths: 0,
    /* Счётчики матча для заданий: сколько урона нанёс бойцам, сколько
       здоровья вернул способностями, сколько снял с сейфа. Регенерация
       в `healed` не входит — её не делают, она случается сама. */
    dealt: 0, healed: 0, safeDmg: 0,

    ammo: s.ammo, ammoMax: s.ammo, reloadT: 0, fireCd: 0,
    superCharge: 0, superNeed: s.superNeed, superCdT: 0,

    aim: -Math.PI / 2, facing: 1,
    lookAt: null,                                 // куда смотрит вместо прицела (замах); null — как обычно
    aimDist: 9999,                                // до курсора: по нему ставится зона супера
    moveX: 0, moveY: 0, wantFire: false, wantSuper: false,
    moving: false, walkT: 0, recoil: 0,
    aiming: false, superPrimed: false, superAiming: false, // выбран супер и раскрыт его прицел
    shotHeld: 0,                                  // сколько держали ЛКМ на последнем выстреле
    sinceShot: 0,                                 // секунд с последней атаки — по нему копят силы вроде Конденсатора

    hitFlash: 0, slowT: 0, slowMul: SLOW_MUL, inBush: false,
    rootT: 0,                                     // прикован: стоит на месте, но целится и стреляет (крюк Финна)
    exposeT: 0,                                   // сколько ещё секунд его видно даже в кусте
    invulT: 0,                                    // неуязвимость после возвращения в строй
    dash: null,                                   // активный рывок, см. startDash
    jump: null,                                   // прыжок через стены, см. startJump
    guardT: 0, guard: 0,                          // временная броня, см. addGuard
    shield: 0,                                    // щит поверх здоровья, см. damageBrawler
    castT: 0, castSlow: 1, castArmor: 0,          // замах перед тяжёлым ударом, см. startCast
    knockVX: 0, knockVY: 0, knockT: 0,            // отбрасывание
    sleepT: 0, sleepWake: 0, sleepBonus: 0,       // сон, см. sleepBrawler
    markT: 0, markBy: -1,                         // засечка Робина, см. markBrawler
    buffT: 0, buffMul: 1,                         // временный бонус к урону
    hasteT: 0, hasteMul: 1, hasteKind: '',        // временное ускорение, см. addHaste
    slipAccel: null, slipBrake: null,             // временная инерция: разгон/торможение сверх stats (метла Нилла)
    pending: [],                                  // отложенные действия, см. schedule
    alive: true, place: 0, deathT: 0,
  };
  applyLevel(b);
  return b;
}

/**
 * Множители уровня — от чисел героя. Урон атаки и супера круглый на каждом
 * уровне (`statAt`), а бьют они через общий `damageMul`, который умножают
 * шесть видов снарядов. Поэтому уровень квантуется не в момент попадания,
 * а один раз, здесь: `levelDmg` — отношение круглого урона атаки к числу
 * из stats, `superFix` — поправка, которая делает круглым и урон супера
 * (`superDmgOf`). Всё прочее — лечение, урон компаньона — растёт плавно,
 * через `levelMul`; числа звёздных сил от уровня не растут вовсе (`starMul`). Отдельная функция, а не кусок
 * `makeBrawler`: dev-полигон правит stats живьём и пересчитывает их.
 */
export function applyLevel(b) {
  const s = b.hero.stats;
  const level = b.level;
  b.levelMul = levelScale(level);
  b.levelDmg = s.dmg ? statAt(s.dmg, level, DMG_STEP) / s.dmg : b.levelMul;
  b.superFix = s.superDmg ? statAt(s.superDmg, level, DMG_STEP) / s.superDmg / b.levelDmg : 1;
  applyCubes(b);
}

/**
 * Урон супера, заданного числом `stats.superDmg`, — в тех же единицах, что
 * `o.dmg` у снарядов: его ещё умножит `damageMul`. Поправка `superFix`
 * нужна, чтобы и супер на любом уровне был круглым, а не нёс отношение,
 * снятое с основной атаки.
 */
export function superDmgOf(b) {
  return b.hero.stats.superDmg * b.superFix;
}

/**
 * Запускает рывок: боец летит по направлению ang, сбивая встречных
 * и (при crateDmg / breakWalls) вынося ящики и стены. Управление на это время отключается.
 */
export function startDash(b, ang, o) {
  b.dash = {
    dirX: Math.cos(ang), dirY: Math.sin(ang),
    speed: o.speed, t: o.time,
    remaining: o.distance ?? null,    // точная длина для регулируемых рывков
    dmg: o.dmg || 0, knock: o.knock || 0,
    charge: o.charge ?? 1,          // сколько заряда супера даёт урон от рывка
    crateDmg: o.crateDmg ?? 0,      // сколько урона рывок наносит ящикам на пути
    crateHit: new Set(),            // каждому ящику — один раз за рывок
    breakWalls: !!o.breakWalls,     // проламывать внутренние стены корпусом
    phase: !!o.phase,               // проходить сквозь ящики, не останавливаясь
    ghostT: 0, dustT: 0,            // таймеры следа и пыли
    hit: new Set(),
  };
}

/**
 * Прыжок в точку: боец летит по дуге над стенами, ящиками и водой и
 * приземляется ровно туда, куда показал прицел. Управление, стрельба и
 * отбрасывание на это время отключены — в воздухе ничего не поменять.
 *
 * Точку выбирает `jumpSpot` заранее, при старте, а не при посадке: место
 * приземления рисуется на земле весь полёт, и обещать оно должно то место,
 * куда боец действительно сядет.
 *
 * immune — в полёте урон не проходит вовсе (сила На четыре лапы).
 * onLand(game, b) — что случится при посадке.
 */
export function startJump(b, o) {
  b.jump = {
    x0: b.x, y0: b.y, tx: o.x, ty: o.y,
    t: 0, time: o.time, arc: o.arc ?? 60,
    h: 0, ph: 0,                      // высота над землёй — только для картинки
    immune: !!o.immune,
    onLand: o.onLand || null,
  };
  b.dash = null;
  b.knockT = 0;
  b.mvx = 0; b.mvy = 0;
}

/**
 * Куда сядет прыжок. Стены по дороге не важны, важна только сама точка:
 * в стене, ящике, воде или яме стоять нельзя, поэтому такая точка сдвигается
 * на ближайшее свободное место. Искать начинаем со стороны прыгающего — тот,
 * кто целился за край стены, скорее хотел встать перед ней, чем за ней.
 */
export function jumpSpot(map, b, ang, range) {
  const d = clamp(b.aimDist ?? range, 0, range);
  const x = clamp(b.x + Math.cos(ang) * d, b.r, map.pxW - b.r);
  const y = clamp(b.y + Math.sin(ang) * d, b.r, map.pxH - b.r);
  if (!circleBlocked(map, x, y, b.r)) return { x, y };
  const back = Math.atan2(b.y - y, b.x - x);
  for (let rad = 6; rad <= map.ts * 4; rad += 6) {
    for (let i = 0; i < 16; i++) {
      const a = back + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (TAU / 16);
      const nx = x + Math.cos(a) * rad, ny = y + Math.sin(a) * rad;
      if (!circleBlocked(map, nx, ny, b.r)) return { x: nx, y: ny };
    }
  }
  return { x: b.x, y: b.y };
}

/**
 * Скорострельность бойца: во сколько раз чаще он стреляет, чем написано
 * в `stats`. Обычно 1, но звёздная сила может это менять («Второе дыхание»
 * Брана), и тогда одно число обязано двигать и паузу между выстрелами,
 * и перезарядку: иначе «вдвое быстрее» упиралось бы в магазин и означало
 * совсем не то, что обещает карточка.
 */
export const fireRate = (b) => (b.hero.rate ? b.hero.rate(b) : 1);

/** Сколько сейчас идёт один патрон. Отсюда же его берут полоски перезарядки. */
export const reloadTime = (b) => b.hero.stats.reload / fireRate(b);

/** Временная броня: доля урона armor не проходит time секунд. */
export function addGuard(b, armor, time) {
  b.guard = armor;
  b.guardT = time;
}

/**
 * Замах: на time секунд боец вязнет (скорость × slow) и не может ни стрелять,
 * ни пускать второй супер. Это плата за тяжёлые способности, которые бьют
 * не сразу: пока идёт накопление, ты стоишь на виду и ничего не делаешь.
 *
 * armor — доля урона, которую боец на замахе не получает. Сама по себе
 * у замаха брони нет; её даёт звёздная сила (Заземление Вольта), и живёт
 * она ровно столько, сколько замах.
 */
export function startCast(b, time, slow = 0.15, armor = 0) {
  b.castT = time;
  b.castSlow = slow;
  b.castArmor = armor;
}

/**
 * Враги ли двое. В режиме без команд (team === null) врагами считаются все,
 * кроме самого себя; в командном — только чужие. Через одну эту проверку
 * проходит вся стрельба разом, поэтому «своих не задеть» не приходится
 * прописывать отдельно в каждом снаряде, луче и взрыве.
 */
export function isFoe(src, target) {
  if (!target) return false;
  if (!src) return true;              // урон от самого мира — по всем
  /* Компаньон — сторона своего хозяина. Без этого в столкновении, где
     команд нет, он был бы врагом собственному хозяину. */
  if (src.pet) src = src.owner;
  if (target.pet) target = target.owner;
  if (src === target) return false;
  if (src.team == null || target.team == null) return true;
  return src.team !== target.team;
}

/** Временный бонус к урону: множитель mul на time секунд. */
export function addDamageBuff(b, mul, time) {
  b.buffMul = mul;
  b.buffT = time;
}

/**
 * Временное ускорение: скорость × mul на time секунд. С замедлением
 * складывается умножением — ускоренный и замедленный идёт медленнее обычного,
 * но быстрее просто замедленного.
 */
export function addHaste(b, mul, time, kind = '') {
  /* Слабое ускорение не перебивает идущее сильное: Боевой марш Трубика,
     доставшийся Ниллу на метле, иначе срезал бы его 1.65 до 1.15. */
  if (b.hasteT > 0 && b.hasteMul > mul) return;
  b.hasteMul = mul;
  b.hasteT = time;
  b.hasteKind = kind;   // чем рисовать: '' — искры у ног, 'march' — шаг марша
}

/**
 * Дальность супера этого бойца. Обычно — `stats.superRange`, но звёздная
 * сила может её удлинить (Булька-Барабулька): тогда герой отвечает сам через
 * `hero.superReach(b)`. Один вход на всех — прицел, автонаведение, джойстик
 * и бот, — чтобы бот не бросал на старую дальность, а джойстик не обрезал новую.
 */
export function superRangeOf(b) {
  return b.hero.superReach?.(b) ?? b.hero.stats.superRange;
}

/** Итоговый множитель урона: кубы силы плюс временный бафф. */
export function damageMul(b) {
  return b.dmgMul * (b.buffT > 0 ? b.buffMul : 1);
}

/**
 * Множитель лечения способностью: уровень силы и кубы. Здоровье у всех
 * растёт и с тем, и с другим, и лечение без них возвращало бы всё меньшую
 * долю полоски: у лекаря сильнела бы только половина роли. Кубы берутся по
 * шагу здоровья (`CUBE_HP`), а не урона: лечение держит долю чужой полоски.
 * Кубы есть только в Столкновении, где поддержке и так тяжело, а Сайласу
 * рой с кубами помогает дотянуть размен. Временный бафф сюда не идёт — он
 * про урон. Вампиризм снарядов множитель не берёт — он считается от урона
 * и уже вырос вместе с ним.
 */
export function healMul(b) {
  return (b.levelMul ?? 1) * (1 + CUBE_HP * (b.cubes ?? 0));
}

/**
 * Множитель чисел звёздной силы — лечения и урона, что не идёт через
 * `damageMul`: только кубы. Сила открывается на последнем уровне, и расти
 * с уровнем ей некуда — числа в `stats` и так записаны для него. Кубы же
 * набираются в самом бою, и сила, которая от них не росла бы, к концу
 * Столкновения значила бы меньше всего остального в ките. Шаг куба один
 * и для урона, и для здоровья (`CUBE_DMG` = `CUBE_HP`), поэтому множитель
 * общий.
 */
export function starMul(b) {
  return 1 + CUBE_HP * (b.cubes ?? 0);
}

/** Отложенное действие через delay секунд — очередями стреляет «Убийца». */
export function schedule(b, delay, fn) {
  b.pending.push({ t: delay, fn });
}

/**
 * Сон (Колыбельная Миры): time секунд боец не ходит, не стреляет и не
 * пускает супер. Перезарядка идёт — спящий просыпается с тем, что успел
 * накопить, иначе сон отнимал бы ещё и следующую перестрелку.
 *
 * Любой урон будит: сон сразу сокращается до wake секунд — боец успевает
 * понять, что его бьют, но не ответить мгновенно. Поэтому усыплённого не
 * добивают очередью: первый удар по нему — выбор команды, а не бесплатный
 * тир. bonus — доля урона сверху для удара, который разбудит (Звездопад):
 * решается в момент усыпления, по силе того, кто усыпил.
 *
 * В прыжке не усыпить — боец в воздухе над облаком. Рывок сон обрывает:
 * спящий не несётся дальше по инерции. Возвращает true, если уснул.
 */
export function sleepBrawler(b, time, wake, bonus = 0) {
  if (!b.alive || b.jump || b.invulT > 0) return false;
  b.sleepT = Math.max(b.sleepT, time);
  b.sleepWake = wake;
  b.sleepBonus = bonus;
  b.dash = null;
  return true;
}

/**
 * Засечка (Робин): time секунд боец помечен тем, чей id — `by`. Урона и
 * помех метка не несёт сама — она лишь открывает счёт стрелку: его болты по
 * помеченному бьют сильнее (`markedBy`). Одна метка на бойца: новая
 * перекрывает чужую, а своя только продлевается — два Робина в матче не
 * должны складывать бонус на одной цели. Метка видна всем, и помеченному
 * тоже: скрытая она была бы нечестной.
 */
export function markBrawler(b, by, time) {
  if (!b.alive || b.pet) return false;
  const mine = b.markT > 0 && b.markBy === by.id;
  b.markBy = by.id;
  b.markT = mine ? Math.max(b.markT, time) : time;
  return true;
}

/** Помечен ли боец `b` этим стрелком прямо сейчас. */
export const markedBy = (b, by) => b.markT > 0 && b.markBy === by.id;

/** Спит ли крепко — так, что следующий удар его разбудит. */
export const deepAsleep = (b) => b.sleepT > b.sleepWake;

/**
 * Можно ли пустить супер прямо сейчас, если он заряжен. Почти всегда да;
 * `hero.canSuper` нужен тому, чей супер работает с тем, что уже лежит
 * в мире: Алисе без шашек на полу звать нечего, и заряд не должен уйти
 * впустую. Тот же ответ спрашивают кнопка супера, кольцо под бойцом
 * и звук «супер готов» — заряженный, но запертый супер не светится.
 */
export const superUsable = (game, b) => !b.hero.canSuper || b.hero.canSuper(game, b);

/** Импульс отбрасывания — от рывков, взрывов и супер-способностей. */
export function applyKnockback(b, dirX, dirY, power) {
  b.knockVX = dirX * power;
  b.knockVY = dirY * power;
  b.knockT = 0.18;
}

export function applyBrawler(b, game, dt) {
  /* Кадр ввода человека по сети не пришёл к этому шагу (server/match.js):
     ногами боец шаг стоит, а не идёт по старому кадру. Флаг живёт один шаг. */
  const stall = b.stall;
  b.stall = false;
  if (!b.alive) return;
  b.px = b.x; b.py = b.y;

  const s = b.hero.stats;
  const map = game.map;

  /* Покадровый хук кита: почти никому не нужен, но у длящихся состояний другого
     места нет. Супер-состояние Нилла (метла) им и держится: пока оно идёт,
     капает кислота и не спадает инерция, а кончилось — само себя убирает.
     По образцу `hero.rate`/`hero.armor` — необязательный, у остальных его нет. */
  if (b.hero.tick) b.hero.tick(game, b, dt);

  b.fireCd = Math.max(0, b.fireCd - dt);
  b.sinceShot += dt;
  b.buffT = Math.max(0, b.buffT - dt);
  b.markT = Math.max(0, b.markT - dt);
  b.superCdT = Math.max(0, b.superCdT - dt);
  b.castT = Math.max(0, b.castT - dt);
  if (b.pending.length) {
    for (const q of b.pending) q.t -= dt;
    const due = b.pending.filter((q) => q.t <= 0);
    if (due.length) {
      b.pending = b.pending.filter((q) => q.t > 0);
      for (const q of due) q.fn();
    }
  }
  b.hitFlash = Math.max(0, b.hitFlash - dt);
  b.exposeT = Math.max(0, b.exposeT - dt);
  b.invulT = Math.max(0, b.invulT - dt);
  b.recoil = Math.max(0, b.recoil - dt * 5);
  b.slowT = Math.max(0, b.slowT - dt);
  b.rootT = Math.max(0, b.rootT - dt);
  b.hasteT = Math.max(0, b.hasteT - dt);
  b.guardT = Math.max(0, b.guardT - dt);
  const asleep = b.sleepT > 0;
  b.sleepT = Math.max(0, b.sleepT - dt);

  /* Перезарядка по одному патрону. `hero.holdReload` — необязательный: патрон
     бумеранга Мороза не начинает копиться, пока диск не вернулся. Пауза
     держит отсчёт на нуле: возврат диска запускает перезарядку целиком,
     а не доедает то, что успело набежать в полёте. */
  if (b.ammo < b.ammoMax && b.hero.holdReload?.(game, b)) {
    b.reloadT = 0;
  } else if (b.ammo < b.ammoMax) {
    b.reloadT += dt;
    if (b.reloadT >= reloadTime(b)) { b.reloadT = 0; b.ammo++; }
  } else {
    b.reloadT = 0;
  }

  // где стоим
  b.inBush = map.getWorld(b.x, b.y) === T.BUSH;

  // прыжок и рывок перекрывают обычное управление
  if (b.jump) {
    updateJump(b, game, dt);
  } else if (b.dash) {
    updateDash(b, game, dt);
  } else if (asleep) {
    // спящий стоит: разгон не копится, и проснувшись, он трогается с места
    b.mvx = 0; b.mvy = 0;
    b.moving = false;
  } else if (!stall) {
    walkBrawler(b, map, dt);
  }

  // отбрасывание действует поверх всего остального — кроме полёта
  if (b.knockT > 0 && !b.jump) {
    b.knockT -= dt;
    moveCircle(map, b, b.knockVX * dt, b.knockVY * dt);
    b.knockVX *= 0.86; b.knockVY *= 0.86;
  }
  // фактическая скорость — по ней боты берут упреждение при стрельбе
  b.vx = (b.x - b.px) / dt;
  b.vy = (b.y - b.py) / dt;

  faceBrawler(b);

  // выстрел (во время рывка и прыжка стрелять нельзя)
  if (b.wantFire && !asleep && !b.dash && !b.jump && b.castT <= 0 && b.ammo >= 1 && b.fireCd <= 0) {
    b.ammo--;
    b.fireCd = s.fireCd / fireRate(b);
    b.recoil = 1;
    b.combatT = 0;
    const handled = game.mode.onFire ? game.mode.onFire(b, b.aim) : false;
    if (!handled) b.hero.attack(game, b, b.aim);
    // после атаки: сама атака ещё должна увидеть, сколько копилось до неё
    b.sinceShot = 0;
    expose(b, EXPOSE_SHOT);
    if (!handled) game.onShot(b);
  }

  // супер
  if (b.wantSuper && !asleep && !b.jump && b.castT <= 0 && b.superCdT <= 0 && b.superCharge >= b.superNeed
      && superUsable(game, b)) {
    b.superCharge = 0;
    b.superCdT = s.superCd ?? 0;   // заряд уже копится, но повторить супер до конца паузы нельзя
    b.combatT = 0;
    const handled = game.mode.onSuperFire ? game.mode.onSuperFire(b, b.aim) : false;
    if (!handled) b.hero.onSuper(game, b, b.aim);
    expose(b, EXPOSE_SHOT);
    if (!handled) game.onSuper(b);
  }
  b.wantSuper = false;

  // восстановление здоровья вне боя — порциями раз в секунду
  b.combatT += dt;
  /* Компаньон не восстанавливается: он живёт до следующего супера, и
     отлечившийся в сторонке он стал бы вечным. Сбитый — должен остаться сбитым. */
  b.regenerating = !b.pet && b.combatT >= REGEN_DELAY && b.hp < b.maxHp;
  if (b.regenerating) {
    b.regenT += dt;
    if (b.regenT >= REGEN_TICK) {
      b.regenT = 0;
      const heal = Math.min(b.maxHp - b.hp, Math.round(b.maxHp * REGEN_AMOUNT));
      b.hp += heal;
      /* Восстановление вне боя больше ничем себя не выдаёт: ни цифрой, ни
         искрами. Оно у всех одинаковое и предсказуемое, сообщать о нём нечего,
         зато и то и другое всплывает над кустом и показывает, кто в нём сидит,
         — а весь смысл куста в том, что снаружи там никого нет.

         Своему игроку показываем: он и так знает, где стоит. Кто «свой»,
         решает экран (core/cues.js) — у каждого клиента он свой. */
      game.cues.regen(b);
    }
  } else if (b.combatT < REGEN_DELAY) {
    b.regenT = REGEN_TICK;   // после боя первая порция придёт сразу, как выйдем из него
  }
}

/**
 * Ходит ли боец в этот шаг обычным шагом, по своему вводу: не в рывке,
 * не в прыжке, не под отбрасыванием, и мир не держит всех на месте
 * (отсчёт, пауза после гола, итог). Только такой шаг сетевой клиент
 * делает сам, не дожидаясь сервера, и только такой сервер догоняет,
 * когда кадры пришли пачкой, — поэтому правило одно на обоих.
 */
export function walksFreely(game, b) {
  return !!b && b.alive && !b.jump && !b.dash && !(b.knockT > 0) && !(b.sleepT > 0)
    && !game.finished && !(game.intro > 0) && !(game.hold > 0);
}

/**
 * Может ли боец подобрать предмет: мяч, кристалл, куб. В рывке и прыжке —
 * нет: рывок Сайласа — его атака, рывок Брана и прыжок Коржика — супер,
 * и подобранный на пролёте мяч превращал удар в перехват через полполя.
 * Предмет остаётся лежать и достаётся тому, кто дойдёт до него ногами.
 */
export const canPickUp = (b) => !!b && b.alive && !b.jump && !b.dash;

/**
 * Обычный шаг ногами: разгон к желаемому курсу и движение со стенами.
 * Отдельно от applyBrawler, потому что сетевой клиент ходит своим бойцом
 * сам, не дожидаясь сервера (net/client.js), — и должен ходить ровно
 * так же, как сервер, иначе каждый снимок поправлял бы его.
 */
/* Замедление по умолчанию — скорость ×0.6: так замедляют снаряды и лучи.
   Сила у источника своя (Стужа держит мягче, ×0.75), поэтому множитель
   живёт на бойце рядом с таймером. */
export const SLOW_MUL = 0.6;

/**
 * Повесить замедление на time секунд со скоростью ×mul. Пока идёт прежнее,
 * держится сильнейшее из двух: иначе мягкое поле, в которое шагнул
 * замедленный пулей, снимало бы с него половину замедления.
 */
export function slowBrawler(b, time, mul = SLOW_MUL) {
  b.slowMul = b.slowT > 0 ? Math.min(b.slowMul ?? SLOW_MUL, mul) : mul;
  b.slowT = Math.max(b.slowT, time);
}

export function walkBrawler(b, map, dt) {
  /* Прикованный не ходит, но и не оглушён: целиться и стрелять ему можно.
     Разгон гасим сразу, чтобы после цепи он не стартовал на прежней скорости. */
  if (b.rootT > 0) {
    b.mvx = 0; b.mvy = 0;
    b.moving = false;
    return;
  }
  const s = b.hero.stats;
  let speed = s.speed;
  if (b.slowT > 0) speed *= b.slowMul ?? SLOW_MUL;
  if (b.hasteT > 0) speed *= b.hasteMul;
  if (b.castT > 0) speed *= b.castSlow;   // на замахе с места почти не сдвинуться
  steerVelocity(b, s, speed, dt);

  const sp = Math.hypot(b.mvx, b.mvy);
  b.moving = sp > 6;
  if (b.moving) {
    const fromX = b.x, fromY = b.y;
    moveCircle(map, b, b.mvx * dt, b.mvy * dt);
    /* Скорость пересчитываем по тому, куда на самом деле сдвинулись: упёрлись
       в стену — составляющая «в стену» гасится сама, а та, что вдоль неё,
       остаётся. Иначе, отлипнув от стены, боец стартовал бы уже на полном ходу. */
    b.mvx = (b.x - fromX) / dt;
    b.mvy = (b.y - fromY) / dt;
    b.walkT += dt * (sp / 100);
  } else {
    b.walkT += dt * 1.2;
  }
}

/** Взгляд: влево/вправо с гистерезисом, чтобы голова не дёргалась. */
export function faceBrawler(b) {
  const fx = Math.cos(b.lookAt ?? b.aim);
  if (fx > 0.12) b.facing = 1;
  else if (fx < -0.12) b.facing = -1;
}

/**
 * Доводит вектор скорости до желаемого с постоянным темпом. Темп один и тот же
 * в любую сторону, поэтому цена манёвра сама получается пропорциональной тому,
 * насколько круто ты меняешь курс: подправить — почти даром, развернуться —
 * дороже всего, и по дороге приходится пройти через остановку.
 */
function steerVelocity(b, s, speed, dt) {
  const wantX = b.moveX * speed, wantY = b.moveY * speed;
  const held = Math.abs(b.moveX) + Math.abs(b.moveY) > 0.01;
  /* Инерция «на время»: пока боец скользит (метла Нилла), разгон и особенно
     торможение занижены — курс доводится до желаемого медленнее, и остановка
     с разворотом проходят юзом. Отдельного интегратора не нужно: та же
     формула, только с другим темпом. Нет скольжения — берутся числа кита. */
  const accel = b.slipAccel ?? s.accel ?? ACCEL;
  const brake = b.slipBrake ?? s.brake ?? BRAKE;
  const rate = (held ? accel : brake) * dt;

  const dvx = wantX - b.mvx, dvy = wantY - b.mvy;
  const dv = Math.hypot(dvx, dvy);
  if (dv <= rate || dv < 0.001) {
    b.mvx = wantX; b.mvy = wantY;
  } else {
    b.mvx += (dvx / dv) * rate;
    b.mvy += (dvy / dv) * rate;
  }
}

/** Шаг прыжка: по прямой над всем, что внизу, высота — только для картинки. */
/* Наружу — для сетевого клиента: свой прыжок он ведёт сам (net/client.js). */
export function updateJump(b, game, dt) {
  const j = b.jump;
  j.t += dt;
  j.ph = j.h;
  const k = Math.min(1, j.t / j.time);
  b.x = j.x0 + (j.tx - j.x0) * k;
  b.y = j.y0 + (j.ty - j.y0) * k;
  j.h = Math.sin(k * Math.PI) * j.arc;
  b.moving = false;
  if (k < 1) return;
  b.jump = null;
  if (j.onLand) j.onLand(game, b);
}

/** Шаг рывка: ломаем препятствие впереди, двигаемся и сбиваем встречных.
    Наружу — для сетевого клиента: свой рывок он ведёт сам (net/client.js). */
export function updateDash(b, game, dt) {
  const d = b.dash;
  const map = game.map;
  d.t -= dt;
  b.moving = true;
  b.walkT += dt * 8;
  b.aim = Math.atan2(d.dirY, d.dirX);

  const step = Math.min(d.speed * dt, d.remaining ?? Infinity);
  if (d.remaining !== null) d.remaining -= step;

  /* Проверяем круг корпуса в следующей точке. Шаг рывка меньше тайла, поэтому
     стена не может проскочить между кадрами; внешнее кольцо breakWall не отдаёт. */
  if (d.breakWalls) {
    const nx = b.x + d.dirX * (step + 2), ny = b.y + d.dirY * (step + 2);
    const ts = map.ts;
    const c0 = Math.floor((nx - b.r) / ts), c1 = Math.floor((nx + b.r) / ts);
    const r0 = Math.floor((ny - b.r) / ts), r1 = Math.floor((ny + b.r) / ts);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        if (map.get(cx, cy) !== T.WALL) continue;
        const bx = cx * ts, by = cy * ts;
        const qx = clamp(nx, bx, bx + ts), qy = clamp(ny, by, by + ts);
        if ((nx - qx) ** 2 + (ny - qy) ** 2 >= b.r * b.r) continue;
        if (map.breakWall(cx, cy)) game.onWallDestroyed(cx, cy, b);
      }
    }
  }

  // бьём все ящики, которых коснёмся на следующем шаге, а не только тот,
  // что строго по курсу: иначе рывок вязнет в ящике, задетом краем корпуса
  if (d.crateDmg) {
    const nx = b.x + d.dirX * (step + 2), ny = b.y + d.dirY * (step + 2);
    const ts = map.ts;
    const c0 = Math.floor((nx - b.r) / ts), c1 = Math.floor((nx + b.r) / ts);
    const r0 = Math.floor((ny - b.r) / ts), r1 = Math.floor((ny + b.r) / ts);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        if (map.get(cx, cy) !== T.CRATE) continue;
        const key = cy * map.w + cx;
        if (d.crateHit.has(key)) continue;
        const bx = cx * ts, by = cy * ts;
        const qx = clamp(nx, bx, bx + ts), qy = clamp(ny, by, by + ts);
        if ((nx - qx) ** 2 + (ny - qy) ** 2 >= b.r * b.r) continue;
        d.crateHit.add(key);
        const broke = map.damageCrate(cx, cy, d.crateDmg * damageMul(b));
        if (broke) game.onCrateDestroyed(cx, cy, b, broke);
      }
    }
  }

  const fromX = b.x, fromY = b.y;
  moveCircle(map, b, d.dirX * step, d.dirY * step, d.phase);
  const moved = Math.hypot(b.x - fromX, b.y - fromY);

  // след из «призраков» и пыль из-под ног — чтобы рывок читался как рывок
  d.ghostT -= dt;
  if (d.ghostT <= 0 && moved > 1) {
    d.ghostT = 0.045;
    game.fx.ghost(fromX, fromY, b.r, b.color);
  }
  d.dustT -= dt;
  if (d.dustT <= 0) {
    d.dustT = 0.06;
    for (let i = 0; i < 3; i++) {
      const a = Math.atan2(-d.dirY, -d.dirX) + (fxRandom() - 0.5) * 1.1;
      game.fx.puff(b.x - d.dirX * b.r * 0.6, b.y + b.r * 0.5, a, 130);
    }
  }

  for (const o of game.targets()) {
    if (!o.alive || !isFoe(b, o) || d.hit.has(o)) continue;
    const rad = b.r + o.hitR;
    if (hitDist2(game.seen(b, o), b.x, b.y) > rad * rad) continue;   // корпус летит на цель — бьём по фигуре
    d.hit.add(o);
    if (d.knock) applyKnockback(o, d.dirX, d.dirY, d.knock);
    if (d.dmg) damageBrawler(o, d.dmg * damageMul(b), game, b, d.charge);
    game.fx.burst(o.x, o.y, b.color, 12, 240, 0.4);
    game.cues.shake(3, b);
  }

  for (const o of objectiveTargets(game, b)) {
    if (d.hit.has(o)) continue;
    const rad = b.r + o.hitR;
    if (hitDist2(o, b.x, b.y) > rad * rad) continue;   // у сейфа головы нет — тот же круг
    d.hit.add(o);
    if (d.dmg) damageObjective(o, d.dmg * damageMul(b), game, b);
    game.fx.burst(o.x, o.y, b.color, 12, 240, 0.4);
    game.cues.shake(3, b);
  }

  // упёрлись в стену или время вышло
  if (d.t <= 0 || (d.remaining !== null && d.remaining <= 0) || moved < step * 0.35) {
    if (moved < step * 0.35) {
      // удар о стену: пыль веером назад и кольцо от столкновения
      game.cues.shake(3.5, b);
      game.fx.ring(b.x + d.dirX * b.r, b.y + d.dirY * b.r, '#ffffff', 6, b.r * 2.2, 0.3);
      for (let i = 0; i < 10; i++) {
        const a = Math.atan2(-d.dirY, -d.dirX) + (fxRandom() - 0.5) * 2.2;
        game.fx.puff(b.x + d.dirX * b.r * 0.7, b.y, a, 220);
      }
    } else {
      game.fx.ring(b.x, b.y, b.color, b.r * 0.6, b.r * 1.9, 0.25);
    }
    if (d.phase) unstick(map, b, d.dirX, d.dirY);   // не застреваем внутри ящика
    // из рывка выходим уже на ходу в ту же сторону, но обычной скоростью,
    // иначе после него пришлось бы разгоняться с нуля
    b.mvx = d.dirX * b.hero.stats.speed;
    b.mvy = d.dirY * b.hero.stats.speed;
    b.dash = null;
  }
}

/**
 * Боец оказался внутри непроходимого — выталкиваем на ближайшее свободное место.
 *
 * Поводов два, и оба настоящие. Рывок сквозь ящики может кончиться внутри
 * ящика. И точка возрождения: режимы считают её геометрией от своих ворот и
 * зон, а карта рисуется руками — на «Параллельных» карман ворот оказался
 * мельче, чем считает режим, и убитый возвращался ровно в стену. Выбраться
 * оттуда нельзя ничем: поле расстояний из непроходимого тайла не строится,
 * шаг вбок упирается в ту же стену, и боец метался у стены до конца матча.
 * Вместо проверки каждой карты и каждой формулы — одно место, где такого
 * просто не бывает.
 */
export function unstick(map, b, dirX = 0, dirY = 0) {
  if (!circleBlocked(map, b.x, b.y, b.r)) return;
  if (dirX || dirY) {
    for (let d = 4; d <= 140; d += 4) {
      for (const s of [1, -1]) {
        const nx = b.x + dirX * d * s, ny = b.y + dirY * d * s;
        if (!circleBlocked(map, nx, ny, b.r)) { b.x = nx; b.y = ny; return; }
      }
    }
  }
  for (let d = 8; d <= 200; d += 8) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const nx = b.x + Math.cos(a) * d, ny = b.y + Math.sin(a) * d;
      if (!circleBlocked(map, nx, ny, b.r)) { b.x = nx; b.y = ny; return; }
    }
  }
}

/**
 * Кому засчитать урон и убийство от src. Компаньон бьёт от имени хозяина.
 * Но выбывший из столкновения свой матч уже закончил — место и награда
 * посчитаны, — и в его статистику ничего не идёт, даже если компаньон ещё
 * дерётся (`mode.isOut`: мёртвый там не вернётся). Мёртвый, который ещё
 * вернётся (напарник в парном столкновении жив), не выбыл — ему засчитывается.
 */
export function creditOf(src, game) {
  if (!src?.pet) return src;
  const o = src.owner;
  return o.alive || !game.mode.isOut?.(o) ? o : null;
}

/**
 * Заряд супера за нанесённый урон. Кубы усиления растят урон, но не скорость
 * набора: иначе тот, кто и так впереди по кубам, ещё и чаще пускает супер, и
 * отставший не догоняет никогда. Поэтому урон делится на множитель кубов —
 * в заряд идёт то, что было бы без них.
 *
 * У героев с `superHits` (Сайлас) заряд не зависит вообще ни от чего, что
 * растит урон: уровня силы, кубов, баффа. Обычный удар даёт ровно
 * `superNeed / superHits`, сколько бы он ни снёс; урон считается долей от
 * номинала атаки, так что рой (`charge`) и удар по щиту дают своё.
 */
function chargeOf(src, dmg, chargeMul) {
  const s = src.hero.stats;
  if (s.superHits) {
    const nominal = dmg / damageMul(src);
    return (nominal / s.dmg) * (src.superNeed / s.superHits) * chargeMul;
  }
  const withoutCubes = dmg / (1 + CUBE_DMG * (src.cubes ?? 0));
  return (withoutCubes / 28) * (s.superGain ?? 1) * chargeMul;
}

/** Остаток здоровья меньше этого — уже ноль (шум плавающей точки, не здоровье). */
const HP_EPS = 1e-6;

/**
 * chargeMul — доля заряда супера за этот урон: атака даёт 1, супер — сколько назначил его кит.
 *
 * src может быть компаньоном: тогда урон и убийство идут хозяину (creditOf),
 * но ни заряда, ни «в бою» хозяину это не даёт — компаньон дерётся сам, а
 * хозяин в это время может спокойно лечиться. Урон по компаньону тоже не
 * заряжает супер никому: сбивать его — чистая защита, а не кормушка.
 */
export function damageBrawler(target, dmg, game, src, chargeMul = 1) {
  if (!target.alive || dmg <= 0) return;
  if (src && !isFoe(src, target)) return;   // по своим не попадаем никогда
  if (target.invulT > 0) return;            // только что вернулся в строй
  if (target.jump?.immune) return;          // в прыжке На четыре лапы
  if (target.castT > 0 && target.castArmor) dmg *= 1 - target.castArmor;
  if (target.guardT > 0) dmg *= 1 - target.guard;
  /* Постоянная броня от звёздной силы. От `guard` отличается тем, что
     таймера у неё нет: условие силы боец проверяет сам и в тот самый миг,
     когда по нему бьют («Последний рубеж» Брана смотрит на остаток здоровья
     до этого удара, а не после). */
  if (target.hero.armor) dmg *= 1 - target.hero.armor(target);
  /* Удар будит спящего: крепкий сон кончается через sleepWake. Бьёт
     этот удар с прибавкой Звездопада, если её обещал сон. */
  if (target.sleepT > 0 && deepAsleep(target)) {
    dmg *= 1 + (target.sleepBonus ?? 0);
    target.sleepT = target.sleepWake;
  }
  const credit = creditOf(src, game);
  /* Щит принимает удар раньше здоровья, но для всех остальных это обычный
     урон: цифра над целью, заряд супера бьющему и задания считают его целиком.
     Иначе щит обесценивал бы чужой супер вдобавок к собственной задаче —
     съесть попадание. */
  const soak = Math.min(target.shield ?? 0, dmg);
  // урон сверх остатка здоровья — не урон; компаньон — не боец, задания его не считают
  if (credit && !target.pet) credit.dealt += Math.min(dmg, target.hp + soak);
  if (soak) target.shield -= soak;
  target.hp -= dmg - soak;
  target.hitFlash = HIT_FLASH;
  target.combatT = 0;                 // получил урон — регенерация обнуляется
  expose(target, EXPOSE_HIT);         // и куст его больше не прячет
  if (src) src.combatT = 0;           // нанёс урон — тоже считается боем
  game.cues.damage(target, dmg);
  game.cues.shake(2.2, target);
  game.onHit(target, dmg, src);

  const taken = target.hero.stats.superFromTaken;
  if (taken) {
    target.superCharge = Math.min(target.superNeed, target.superCharge + (dmg / 28) * taken);
  }
  if (src && src !== target && src.alive && !src.pet && !target.pet && chargeMul > 0) {
    src.superCharge = Math.min(src.superNeed, src.superCharge + chargeOf(src, dmg, chargeMul));
  }
  /* Не «<= 0», а с запасом на шум дробей: 1300 × 1.4 — это 1819.9999999999998,
     и десять тысяч четыреста здоровья, снятые по цифрам ровно в ноль, оставляли
     цель живой с 4e-13 — на полоске «1», хотя по расчёту она давно мертва. */
  if (target.hp <= HP_EPS) killBrawler(target, game, credit);
}

/**
 * Лечение способностью — супером Ауриса, вампиризмом, зоной. В отличие от
 * регенерации, эту цифру видеть стоит: по ней понятно, почему цель не падает,
 * и стоит ли давить дальше. Но показываем её только своей команде — иначе
 * чужой Аурис, вылечивший напарника из зарослей, выдаёт обоих.
 */
export function healBrawler(b, amount, game, healer = b) {
  if (!b.alive) return 0;
  const before = b.hp;
  b.hp = Math.min(b.maxHp, b.hp + amount);
  // в зачёт лекарю идёт только вернувшееся здоровье, а не лечение сверх полного
  if (healer) healer.healed += b.hp - before;
  if (b.hp - before >= 1) game.cues.healed(b, Math.round(b.hp - before));
  // то, что не влезло в полоску, — вызывающему: из него Сайлас делает щит
  return amount - (b.hp - before);
}

export function killBrawler(b, game, src) {
  if (!b.alive) return;
  b.alive = false;
  b.hp = 0;
  b.shield = 0;
  b.markT = 0;
  /* Компаньон не участник: мест не занимает, ничего не роняет, в убийства
     и смерти не идёт, режиму о нём знать незачем. Уходит только картинкой. */
  if (b.pet) {
    game.fx.burst(b.x, b.y, b.color, 16, 220, 0.5);
    game.fx.ring(b.x, b.y, b.color, b.r, 120);
    return;
  }
  b.deathT = 0;
  b.deaths++;   // для экрана результата: в режимах с возрождением смертей много
  b.place = game.aliveCount() + 1;

  // что именно выпадает из убитого, решает режим: кубы силы или кристаллы
  game.onKill(b, src);

  game.fx.burst(b.x, b.y, b.color, 22, 260, 0.6);
  game.fx.ring(b.x, b.y, b.color, b.r, 150);
  game.cues.shake(6, b);
  if (src && src !== b) {
    src.kills++;
    /* Хук кита на убийство — по образцу `hero.tick`: Жатва Сайласа. Убийца
       здесь уже тот, кому засчитано (creditOf), так что добивание компаньоном
       лечит хозяина, а выбывшего — нет: он мёртв, и лечение его не найдёт. */
    src.hero.onKill?.(game, src, b);
  }
  game.onDeath(b, src);
}

export function giveCube(b, game) {
  b.cubes++;
  applyCubes(b);
  b.hp = Math.min(b.maxHp, b.hp + b.baseHp * CUBE_HP);
  game.fx.floater(b.x, b.y - b.r - 14, 'КУБ СИЛЫ', TH.cube);
  game.fx.ring(b.x, b.y, TH.cube, b.r, 120);
}

/**
 * Кубы сгорели: боец снова такой, каким вышел в бой. Нужно парному столкновению —
 * вернувшийся в строй начинает счёт кубов заново (modes/showdown.js).
 * Здоровье не трогаем: его выставит возрождение, уже от нового предела.
 */
export function resetCubes(b) {
  b.cubes = 0;
  applyCubes(b);
}

/* Сила, запас здоровья и габарит — от числа кубов. */
function applyCubes(b) {
  b.dmgMul = b.levelDmg * (1 + CUBE_DMG * b.cubes);
  b.maxHp = Math.round(b.baseHp * (1 + CUBE_HP * b.cubes));
  const grow = 1 + Math.min(b.cubes, 10) * 0.012;
  b.r = BODY_R * grow;
  b.hitR = HIT_R * grow;
}

export const hpRatio = (b) => clamp(b.hp / b.maxHp, 0, 1);
