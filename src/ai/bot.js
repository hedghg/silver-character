import { angDiff, clamp, dist, normalize, TAU } from '@as/core/math.js';
import { pathDir } from '@as/ai/navgrid.js';
import { makeChatter, updateChatter } from '@as/ai/chatter.js';
import { createRng } from '@as/core/rng.js';
import { T } from '@as/world/tilemap.js';
import { bodyClear, circleBlocked, lineOfSight, walkClear } from '@as/world/collision.js';
import { healSpot } from '@as/entities/zone.js';
import { ricochetPath } from '@as/entities/projectile.js';
import { HIT_R, healMul, superRangeOf } from '@as/entities/brawler.js';
import {
  BUSH_SIGHT, SIGHT_X, SIGHT_Y, blindGuess, canSee, foeDry, humanAim, lookAt, makeAim, makeSight, spareSleeper, updateSight,
} from '@as/ai/perception.js';

/**
 * Бот.
 *
 * Задача была не «сделать сильного противника» — сильного сделать легко, он
 * читает массив бойцов и стреляет без промаха. Задача была сделать противника,
 * который **играет теми же средствами, что и человек**, и по тем же правилам
 * ошибается. Отсюда четыре опоры:
 *
 * 1. **Видит столько же.** Всё знание о мире идёт через `perception.js`:
 *    кадр 1200×675 вокруг себя и кусты. Стены взгляд не закрывают — игрок
 *    сверху тоже видит, что за ними; они решают только, долетит ли выстрел.
 *    Ничего сверх того, что было бы на экране у игрока на его месте.
 * 2. **Узнаёт не сразу и забывает.** Врага надо заметить (0.2–0.6 с), а
 *    потерянного из виду он какое-то время помнит и идёт туда, где тот был.
 * 3. **Целится рукой, а не формулой.** Прицел едет к цели с конечной
 *    скоростью, с плавающей ошибкой и с неточным упреждением. Выстрел уходит,
 *    только когда ствол действительно смотрит куда надо.
 * 4. **Решает редко.** Раз в 0.1–0.35 с, а между решениями держится принятого.
 *    Это и снимает роботизированное дёрганье, и добавляет естественную
 *    заторможенность: бот не отменяет свой манёвр в тот же кадр, когда
 *    обстановка изменилась.
 *
 * Плюс характер: агрессия, жадность до объекта, порог паники, любовь к суперу.
 * Шестеро ботов в матче — шесть разных игроков, а не один в шести телах.
 *
 * Состояния: escape (яд) · retreat/hide (низкое здоровье) · kite (кончились
 * патроны) · fight · hunt (цель пропала) · push (цель режима) · roam.
 */

/* Состояния, в которых бот идёт к далёкой точке, а не дерётся. Только
   в них имеет смысл искать обход: в бою маршрут задаёт противник. */
const TRAVEL = new Set(['escape', 'hide', 'retreat', 'hunt', 'push']);

/* Сколько бот может топтаться на месте, прежде чем за дорогу возьмётся поиск
   пути. Секунда — примерно столько же живой игрок тычется в угол, прежде чем
   сообразить, что надо обойти. */
const STUCK_PATH = 1.0;

/* За сколько секунд с заряженным супером бот доходит от «жду случая» до
   «хоть во что-нибудь». Мишень — живой игрок: он держит полную полоску
   две с половиной секунды, бот держал шесть. */
const SUPER_PATIENCE = 5;

/* Состояния, в которых бот стреляет по тому, кого видит. Отход (retreat) —
   наравне с боем: см. «отход с огнём» в act(). А вот hide сюда не входит,
   и это не забывчивость. Выстрел обнуляет `combatT`, то есть откладывает
   восстановление ещё на три секунды; отстреливающийся из укрытия бот не
   лечится вовсе и сидит за стеной до конца матча. Ушёл за стену — значит
   решил выйти из боя; подошли вплотную — сработает `cornered`, и он
   развернётся по-настоящему, а не будет отстреливаться из угла.
   Исключение одно и только у взрослых ботов — дорога до укрытия, пока враг
   ещё достаёт: там лечения нет всё равно (см. firesAnyway). */
const SHOOTS_BACK = new Set(['fight', 'retreat']);

/* Состояния, в которых бот идёт по своим делам, но по врагу, до которого
   долетит пуля, всё равно стреляет — если играет «по-взрослому» (см.
   TACTICS_FROM). Раньше в них он не стрелял вовсе: шёл к цели режима мимо врага
   в дальности и получал очередь в бок без ответа. Живой игрок стреляет на
   ходу всегда — ноги заняты делом, руки свободны. На стенде команда, которая
   так делает, выигрывала у прежней «Горячую зону» и AzureBall почти в
   четырёх матчах из пяти. */
/* Состояния, в которых бот уходит от врага: взгляд остаётся на нём. */
const LOOK_BACK = new Set(['retreat', 'hide', 'escape']);
const ON_THE_MOVE = new Set(['push', 'hunt', 'escape', 'roam']);

/* Навык, с которого включаются взрослые приёмы: стрельба на ходу и из
   укрытия, добивание вместо отхода, позднее отступление, уклонение от пуль.
   До TACTICS_FROM их нет вовсе — это верх обучающей ступени подбора
   (progression/matchmaking.js), и новичковые боты остаются теми же, что были.
   К TACTICS_FULL приёмы в ходу всегда. Между ними бот пользуется ими через
   раз: так и играет середина лестницы — умеет, но не всегда вспоминает. */
const TACTICS_FROM = 0.30;
const TACTICS_FULL = 0.65;
const tacticsOf = (skill) => clamp((skill - TACTICS_FROM) / (TACTICS_FULL - TACTICS_FROM), 0, 1);

/* Насколько взрослый бот позже выходит из боя: пороги отхода и лечения
   умножаются на (1 − HOLD_ON). Порог отхода подбирали по живому игроку,
   и бот честно уходил на тех же 40–60% здоровья — но уходил спиной под
   огнём, и больше половины его смертей случалось в первую секунду отхода.
   Человек на том же здоровье ещё выигрывает размен, потому что стреляет
   лучше, чем бегает. Четверть — это отход на 30–50%: на стенде это лучшее
   из проверенного, дальше выигрыш кончается. */
const HOLD_ON = 0.25;

/* Сколько прицел остаётся на враге после того, как стрелять стало нельзя. */
const DUEL_REACH = 1.0;
const AIM_HOLD = 0.35;

const STATES = {
  escape: 'бежит из зоны',
  retreat: 'отступает',
  hide: 'сидит в укрытии',
  kite: 'разрывает дистанцию',
  fight: 'дерётся',
  hunt: 'ищет пропавшего',
  push: 'идёт к цели режима',
  roam: 'бродит',
};

export const stateName = (s) => STATES[s] || s;

export function makeBot(skill, rng) {
  /* Поток бота обязателен: без него бот молча брал бы общий Math.random, и
     повторяемость матча зависела бы от того, откуда бота создали. */
  if (!rng) throw new Error('makeBot: нужен поток случайности бота — game.botRng()');
  return {
    skill,
    tactics: tacticsOf(skill),     // взрослые приёмы, 0..1 — см. TACTICS_FROM
    sharp: false,                  // пользуется ли ими в этом решении
    /* Броски взрослых приёмов — своим потоком, выведенным из зерна бота без
       единого броска из него. Иначе каждое «вспомнил ли» сдвигало бы дрожь
       руки, и точность ботов гуляла бы от правок тактики. */
    tacticsRng: createRng(rng.seed ^ 0x7ac71c5),
    glanceRng: createRng(rng.seed ^ 0x61a9ce3),   // взгляды по дороге — свой поток, см. glance
    rng,                           // свой поток: броски бота не сдвигают соседей
    /* Характер. Это не «уровни сложности», а разные привычки: один лезет
       вперёд и умирает, другой висит на дистанции и ничего не собирает. */
    aggression: rng.rnd(0.75, 1.3),    // насколько близко держится в бою
    greed: rng.rnd(0.5, 1.5),          // насколько отвлекается на объект
    superBias: rng.rnd(0.5, 1.5),      // как охотно тратит супер
    /* Доля здоровья, на которой начинает отступать. Мишень — живой игрок:
       он выходит из боя на 61% здоровья, а бот держался до 37% и умирал
       там, где человек давно ушёл лечиться. Дрались до последнего не из
       храбрости — просто порог стоял вдвое ниже человеческого. */
    panic: rng.rnd(0.38, 0.65),
    tick: rng.rnd(0.10, 0.22) * (1.7 - skill),   // как часто передумывает

    sight: makeSight(skill, rng),
    aim: makeAim(skill, rng),

    /* Насколько бот доверяет кустам. Заросли не броня: сквозь них летит всё,
       и тот, кто знает, где ты сидишь, спокойно тебя оттуда выбьет. Осторожный
       уходит за стену, беспечный отсиживается в листве. */
    coverSense: rng.rnd(0.35, 1.0) * (0.6 + skill * 0.7),

    state: 'roam', why: 'старт', stateT: 0,
    thinkT: 0,
    plan: {},                      // что подсказал режим на последнем решении
    move: { x: 0, y: 0 },
    goal: null,                    // куда идёт прямо сейчас — для отладки
    shootGoal: false,              // цель надо расстрелять (ящик)
    holdFireT: 0,                  // пауза перед первым выстрелом по новой цели
    strafe: rng.chance(0.5) ? 1 : -1, strafeT: 0,
    pressT: 0, pressAny: false,
    stillT: 0,                     // стоит на месте после супера, пока тот работает — см. botStill
    bounce: null,                  // рикошетный выстрел по врагу {ang, bounced} — см. bounceAim
    wander: { x: 0, y: 0, t: 0 },
    cover: null, coverT: 0,        // куда прятаться и когда пересчитать
    foeAimT: 0,                    // сколько ещё прицел держится на враге после последнего «можно стрелять»
    peek: null, peekT: 0,          // куда выглянуть из-за стены и когда можно снова — см. peekSpot
    angle: null, angleT: 0,        // угол, из-за которого бот стреляет, — см. anglePost
    reload: false,                 // выпустил магазин и ждёт RELOAD_TO патронов — см. anglePost
    ducking: false,                // шагнул за угол перезаряжаться и не высовывается
    kiteCover: false, kiteSpot: null, kiteT: 0,   // стена, за которую уходит без патронов
    blind: null, blindT: 0,        // куда бросать вслепую, когда цель пропала
    glanceT: 0, glanceNext: 3, glanceAt: null,   // оглянуться по дороге — см. glance
    superHoldT: 0,
    superReadyT: 0,        // сколько уже ходит с заряженным — см. SUPER_PATIENCE
    superSpot: null,               // куда бросить лечащий супер, если решил
    danger: null, dangerT: 0,      // от чего отходим (бомба, ледяное поле)
    detour: false,                 // идёт в обход стен, а не напрямую
    stuckT: 0, lastX: 0, lastY: 0,
    rubT: 0,                       // сколько топчется на месте — см. steer и STUCK_PATH
    avoidT: 0, avoidX: 0, avoidY: 0,
    log: [],                       // последние переходы — для отладки
    /* Пины. Болтливость намеренно не зависит от навыка: играть и трепаться —
       разные умения, и молчаливый сильный игрок встречается не реже. Пины —
       косметика и бросаются из её потока, а не из потока бота.

       Новые черты из `rng` дописываются в конец. Черты — это подряд взятые
       броски потока бота, и поле в середине сдвинуло бы всё, что берётся
       после него: у измеряемых в тестах ботов менялся бы характер, и проценты
       попаданий гуляли бы от правок, к прицелу отношения не имевших. */
    chatter: makeChatter(),
  };
}

export function thinkBot(b, game, dt) {
  const ai = b.bot;
  b.wantFire = false;
  ai.stateT += dt;
  ai.thinkT -= dt;
  ai.holdFireT -= dt;
  ai.dangerT -= dt;
  ai.strafeT -= dt;
  ai.pressT -= dt;
  ai.stillT -= dt;
  ai.wander.t -= dt;
  ai.avoidT -= dt;
  ai.coverT -= dt;
  ai.peekT -= dt;
  ai.blindT -= dt;
  ai.angleT -= dt;
  ai.kiteT -= dt;
  if (b.superCharge < b.superNeed) { ai.superHoldT = ai.rng.rnd(0.15, 1.1) / ai.superBias; ai.superReadyT = 0; }
  else { ai.superHoldT -= dt; ai.superReadyT += dt; }

  const scan = ai.thinkT <= 0;
  updateSight(b, game, dt, ai.plan.focus || null, scan);
  /* Пин живёт в реальном времени, как и у игрока: облачко над головой не
     должно замирать на паузе после гола. Чужие облачка бот высматривает
     той же редкой оглядкой, что и противников. */
  updateChatter(b, game, dt, scan, performance.now() / 1000);

  /* Решения принимаются редко, между ними бот держится принятого. Заодно это
     единственное место, где спрашивают режим: перебирать карту в поисках
     ящика шестьдесят раз в секунду незачем. */
  if (ai.thinkT <= 0) {
    ai.thinkT = ai.tick;
    ai.plan = game.mode.botPlan ? game.mode.botPlan(b) : {};
    decide(b, game, ai, ai.plan);
  }

  act(b, game, ai, ai.plan, dt);
}

/* ------------------------------------------------------------- решение */

function decide(b, game, ai, plan) {
  const s = ai.sight;
  const st = b.hero.stats;
  /* Доля здоровья — сразу поделённая на выдержку взрослого бота: все пороги
     ниже (отход, «ещё не отлечился») сдвигаются вместе, см. HOLD_ON. */
  const hp = b.hp / b.maxHp / (1 - HOLD_ON * ai.tactics);
  /* Вспомнит ли бот в этом решении взрослые приёмы. Бросок только у тех, кто
     их вообще знает: новичковые боты не тратят ни одного лишнего числа. */
  ai.sharp = ai.tactics > 0 && ai.tacticsRng.chance(ai.tactics);
  const foe = s.target;
  const seen = !!foe && s.seen;
  /* Видеть и достать — разные вещи. Цель за стеной видна, но пуля в неё
     не долетит; бросающему через стены это всё равно. */
  const direct = seen && (b.hero.blindFire || lineOfSight(game.map, b.x, b.y, foe.x, foe.y));
  /* Звёзды Миры отскакивают от стен: враг за углом для неё не «за стеной»,
     а цель, у которой есть путь. И дальше — отскок не запасной вариант, а
     основной приём: после него звезда шире и бьёт сильнее. */
  ai.bounce = seen && ai.sharp && !foe.pet ? bounceAim(b, game, foe, direct) : null;
  const clear = direct || !!ai.bounce;
  const d = foe ? dist(b.x, b.y, foe.x, foe.y) : Infinity;
  const inFight = b.combatT < 3;
  /* У цели, по его счёту, пусто — её можно брать, пока не накапало. */
  const dry = ai.sharp && clear && foeDry(b) && b.ammo >= 1;
  if (b.ammo < 1) ai.reload = true;
  else if (b.ammo >= Math.min(RELOAD_TO, b.ammoMax)) ai.reload = false;
  ai.ducking = false;               // ставит только бой из-за угла, см. anglePost

  // от чего надо отойти прямо сейчас (лежащая бомба, чужое поле)
  ai.danger = findDanger(b, game);
  if (ai.danger && ai.dangerT <= 0) {
    // заметить опасность — тоже удача: слабый бот половину бомб проспит
    ai.dangerT = ai.rng.chance(0.35 + ai.skill * 0.6) ? 0 : ai.rng.rnd(0.5, 1.2);
  }

  /* Дуэль по дороге к цели: враг на виду, достаёт и стоит в радиусе выстрела.
     Цель режима не убегает, а этот враг стреляет по дороге. */
  const duel = !!plan.duelFirst && clear && d < st.range * DUEL_REACH &&
               reachable(game.map, foe, b);

  let next = 'roam', why = '';

  if (plan.escape) {
    next = 'escape'; why = 'вне безопасной зоны';
  } else if (hp < ai.panic && cornered(b, foe, clear, d)) {
    /* Загнанный дерётся. Раненый бот раньше уходил лечиться от кого угодно,
       включая того, кто стоит в двух шагах и стреляет ему в спину: отход
       на такой дистанции не спасает, он только отдаёт ход. Живой игрок в
       этот момент разворачивается — он всё равно не убежит, а вдвоём на
       низком здоровье выигрывает тот, кто выстрелил. Порог — своя рабочая
       дистанция: пока враг дальше неё, отход ещё имеет смысл. */
    next = 'fight'; why = 'некуда отходить, ' + foe.name + ' в трёх шагах';
  } else if (hp < ai.panic && ai.sharp && winningTrade(b, foe, clear, d, dry)) {
    next = 'fight'; why = (dry ? 'у ' + foe.name + ' пусто, ' : '') + 'добивает ' + foe.name;
  } else if (hp < ai.panic && ((seen && reachable(game.map, foe, b)) || inFight)) {
    /* Здоровья мало — уходим в укрытие. Куст годится, только пока про тебя
       не знают: если по нему уже прилетает, листва не спасёт, и бот идёт
       за стену.

       Прятаться стоит от того, кто достаёт. Стены больше не закрывают взгляд,
       и раненый боец теперь видит противников за полкарты — но убегать от
       того, чья пуля упирается в стену, значит бросать своё дело из-за
       картинки. В Ограблении именно на этом атакующий уходил лечиться от
       защитника, стоящего за стеной сейфа, и сейф оставался цел. */
    takeCover(b, game, ai, blown(b, ai));
    next = ai.cover ? 'hide' : 'retreat';
    why = 'здоровья ' + Math.round(hp * 100) + '%' + (ai.cover ? ' · ' + coverTo(ai.cover) : '');
  } else if (ai.state === 'hide' && blown(b, ai) && ai.stateT > 0.3) {
    // сидел в кустах, и по кустам начали попадать — надо за стену
    takeCover(b, game, ai, true, true);
    next = ai.cover ? 'hide' : 'retreat';
    why = 'куст простреливают';
  } else if (ai.state === 'hide' && hp < 0.8 && !(seen && reachable(game.map, foe, b))) {
    // врага за стеной видно, но пока он не достаёт — лечиться это не мешает
    takeCover(b, game, ai, blown(b, ai));
    next = 'hide'; why = 'лечится' + (ai.cover ? ' ' + coverIn(ai.cover) : '');
  } else if ((ai.state === 'retreat' || ai.state === 'hide') && hp < 0.6) {
    next = ai.state; why = 'ещё не отлечился';
  } else if (b.ammo < 1 && seen && d < st.range * 1.3 && !finishing(b, ai, foe) &&
             (reachable(game.map, foe, b) || (ai.state === 'kite' && ai.kiteCover))) {
    /* Бежать без патронов стоит от того, кто достаёт; из-за стены — перезарядиться
       на месте. Ушедший без патронов за стену и есть «из-за стены»: он там и стоит,
       а не выходит в бой пустым, как только стена закрыла линию. */
    next = 'kite'; why = 'нет патронов';
  } else if (plan.objectiveFirst && plan.goal && !duel) {
    next = 'push'; why = plan.goalWhy || 'цель режима';
  } else if (seen && !clear && !reachable(game.map, foe, b) && plan.goal && !plan.goalSoft) {
    /* Видно, но не достать — и он тебя тоже. Стены больше не закрывают взгляд,
       и без этой ветки бот бросал дело при виде любого противника за стеной:
       доля боя выросла с 19% до 32% матча за счёт похода к цели, время у
       чужого сейфа упало на треть, а ломался сейф вдвое реже. Живой игрок так
       не делает — он видит того, за кем стена, и продолжает бить сейф.
       Как только линия откроется хоть в одну сторону, начнётся обычный бой. */
    next = 'push'; why = foe.name + ' за стеной, дело важнее';
  } else if (seen) {
    next = 'fight'; why = clear ? 'вижу ' + foe.name : foe.name + ' за стеной';
  } else if (plan.hold && ai.sharp && plan.goal && !inHold(b, plan.hold)) {
    /* Преимущество набрано: погоня за потерянным врагом уводит от зоны, а
       зона и есть то, что держит счёт. Возвращаемся к ней. */
    next = 'push'; why = 'преимущество, за врагом не уходит';
  } else if (foe && s.lostT < s.memory) {
    /* Потерянного из виду можно поискать, а можно и плюнуть — как повезёт.
       Но если он пропал в пределах броска (в кусте, за краем кадра), а ты
       умеешь кидать через стены, то выбора тут нет: это и есть твоя работа. */
    const canLob = b.hero.blindFire && s.lostT < BLIND_MEM &&
                   dist(b.x, b.y, s.lastX, s.lastY) < st.range * 0.95;
    next = canLob || ai.state === 'hunt' || ai.rng.chance(0.55 + ai.aggression * 0.2) ? 'hunt' : 'push';
    why = canLob ? 'кидает вслепую за ' + foe.name
                 : 'потерял ' + foe.name + ' ' + s.lostT.toFixed(1) + ' с назад';
  } else if (plan.goal) {
    next = 'push'; why = plan.goalWhy || 'цель режима';
  } else {
    next = 'roam'; why = 'делать нечего';
  }

  setState(ai, next, why, game.time);

  // ---- куда двигаться в этом состоянии
  const to = foe ? normalize(foe.x - b.x, foe.y - b.y) : { x: 0, y: 0 };
  let mx = 0, my = 0;
  let detour = TRAVEL.has(ai.state);
  ai.goal = null;
  ai.shootGoal = false;

  switch (ai.state) {
    case 'escape': {
      ai.goal = plan.escape;
      const g = normalize(plan.escape.x - b.x, plan.escape.y - b.y);
      mx = g.x; my = g.y;
      break;
    }
    case 'hide': {
      ai.goal = ai.cover;
      const peek = peekSpot(b, game, ai, foe, seen, d);
      const to2 = peek || ai.cover;
      const gap = to2 ? dist(b.x, b.y, to2.x, to2.y) : 0;
      if (to2 && gap > (peek ? 14 : 26)) {
        ai.goal = to2;
        const g = normalize(to2.x - b.x, to2.y - b.y);
        mx = g.x; my = g.y;
      }
      break;
    }
    case 'retreat': {
      const away = awayFromFoes(b, game);
      const home = plan.home ? normalize(plan.home.x - b.x, plan.home.y - b.y) : { x: 0, y: 0 };
      mx = away.x * 0.7 + home.x * 0.5;
      my = away.y * 0.7 + home.y * 0.5;
      ai.goal = plan.home || null;
      break;
    }
    case 'kite': {
      mx = -to.x; my = -to.y;
      /* Без патронов взрослый не пятится по открытому, а уходит за ближнюю
         стену: пятясь, он остаётся мишенью всю перезарядку, а за стеной
         пережидает её даром. */
      ai.kiteCover = false;
      if (!ai.sharp) break;
      if (ai.kiteT <= 0) {
        ai.kiteT = ai.tacticsRng.rnd(0.4, 0.8);
        ai.kiteSpot = coverNear(b, game, threatPoints(b, game), KITE_COVER);
      }
      const c = ai.kiteSpot;
      if (!c) break;
      ai.kiteCover = true;
      ai.goal = c;
      detour = true;
      ai.why += ' · перезаряжается за стеной';
      if (dist(b.x, b.y, c.x, c.y) > 14) {
        const g = normalize(c.x - b.x, c.y - b.y);
        mx = g.x; my = g.y;
      } else { mx = 0; my = 0; }
      break;
    }
    case 'fight': {
      const backline = b.hero.botStyle === 'backline';
      const weave = b.hero.botStyle === 'weave';
      /* Характер по-прежнему слегка меняет дистанцию Стрелка, но не превращает
         одного из них в танка: его рабочая полоса всегда у края дальности. */
      const rangeBias = backline ? 1 + (ai.aggression - 1) * 0.12
        : weave ? 1 + (ai.aggression - 1) * 0.20 : ai.aggression;
      const want = st.botRange * rangeBias;
      if (ai.strafeT <= 0) {
        /* Человек держит один ход треть секунды, бот держал полторы. Чаще
           0.3–0.8 с уже вредит: руки не успевают за прицелом (стенд 46%). */
        ai.strafeT = weave ? ai.rng.rnd(0.45, 0.9) : ai.rng.rnd(0.4, 1.1);
        if (weave || ai.rng.chance(0.6)) ai.strafe = -ai.strafe;
      }
      /* Нажим: после рывка в слабого врага (`press` у броска супера) бот
         идёт добивать, а не возвращает дистанцию. Без этого стрелок откатывал
         назад на ту же дальность, откуда катился, и рывок пропадал зря. Только
         пока враг и правда слабее: ожил или пришла подмога — обычный бой.
         Танк (`weave`) жмёт после любого своего супера: рывок Брана и крюк
         Финна кончаются вплотную к врагу, а «слишком близко — отойти» бот
         исполнял и тут: сделав всё, чтобы сблизиться, пятился. */
      const pressing = ai.pressT > 0 && (ai.pressAny || foe.hp / foe.maxHp < 0.6);
      const advanceAt = pressing ? 0.55 : backline ? 1.05 : 1.1;
      const retreatAt = pressing ? 0.25 : backline ? 0.9 : 0.62;
      /* Ни сходиться, ни разрывать по прямой человек не умеет: он и заходит,
         и отходит вполоборота, подрабатывая вбок. Бот раньше шёл на врага
         точно по линии, и это читалось сразу — в записи у него выходило
         52% движения в лоб против 35% у живого игрока, а страфа вдвое
         меньше. Бран (`weave`) забирал вбок сильнее всех и таким остаётся:
         его дальний огонь одновременно заряжает супер и не должен
         превращать заход в тир. */
      const side = weave ? 0.72 : 0.45;
      const fwd = Math.sqrt(1 - side * side);
      const tethered = !!plan.hold && ai.sharp && !inHold(b, plan.hold);
      if (d > want * advanceAt && tethered) {
        // на привязи: дальше от зоны не идёт, враг сам придёт под огонь
        const back = normalize(plan.hold.x - b.x, plan.hold.y - b.y);
        mx = back.x * 0.6 - to.y * ai.strafe * 0.5; my = back.y * 0.6 + to.x * ai.strafe * 0.5;
      } else if (d > want * advanceAt) {
        mx = to.x * fwd - to.y * ai.strafe * side;
        my = to.y * fwd + to.x * ai.strafe * side;
      } else if (d < want * retreatAt) {
        mx = -to.x * fwd - to.y * ai.strafe * side;
        my = -to.y * fwd + to.x * ai.strafe * side;
      } else { mx = -to.y * ai.strafe; my = to.x * ai.strafe; }

      /* Цель на виду, но за стеной, а пуля в стену не летит. Если у режима
         нет своей цели, бот заходит к ней в обход, как в походе; как только
         выйдет на линию, дальше решает обычный бой. С целью режима не
         обходит: гоняться вокруг стен за тем, кто в него не стреляет, —
         значит бросить сейф. На «Ограблении» такой обход вчетверо реже
         доводил дело до сломанного сейфа (tools/heist.mjs это ловит).
         Мягкая цель (центр Нокаута) — не дело, её ради обхода бросить можно. */
      if (!clear && d > want * retreatAt && (!plan.goal || plan.goalSoft)) {
        ai.goal = { x: foe.x, y: foe.y };
        mx = to.x; my = to.y;
        detour = true;
      }

      if (dry) {
        /* У цели пусто. Бьющего так же далеко, как ты, — брать сближением:
           ближе промахов меньше, а ответить ему нечем. Ближнего (Бран, Финн)
           — не подпускать, но и не бежать: стоять и стрелять, пока он пуст. */
        if (foe.hero.stats.range >= st.range * 0.8) {
          if (d > st.range * DRY_PUSH) {
            mx = to.x * fwd - to.y * ai.strafe * side;
            my = to.y * fwd + to.x * ai.strafe * side;
          }
        } else if (d < want * retreatAt) { mx = -to.y * ai.strafe; my = to.x * ai.strafe; }
        ai.why += ' · у ' + foe.name + ' пусто';
      } else if (ai.sharp && !foe.pet && !plan.hold && !plan.lure && plan.focus !== foe &&
                 !b.hero.blindFire && st.range >= CORNER_RANGE && d < foe.hero.stats.range * CORNER_THREAT) {
        /* Бой из-за угла. Сильный игрок не стоит в открытую: он стреляет от
           края стены и шагает за неё перезаряжаться, и размен идёт в его
           пользу — пока он пустой, его не видно.
           Только пока враг сам достаёт: от того, кто не дотягивается, углы
           не нужны, к нему надо идти. Иначе обе тройки садились по углам
           друг напротив друга, и в Ограблении на тесном доке до сейфа не
           доходил никто. И не тогда, когда рядом лежит объект (lure) или
           цель — тот, кого режим велит достать (focus, носитель кристаллов):
           угол отдаёт середину, и в «Захвате» стенд проигрывал 43%. */
        const post = anglePost(b, game, ai, foe, want);
        if (post) {
          const spot = ai.reload ? post.duck : post;
          const gap = dist(b.x, b.y, spot.x, spot.y);
          ai.ducking = ai.reload;
          ai.goal = spot;
          if (gap > (ai.reload ? 14 : ANGLE_SWAY)) {
            const g = normalize(spot.x - b.x, spot.y - b.y);
            mx = g.x; my = g.y;
          } else if (ai.reload) { mx = 0; my = 0; }
          else { mx = -to.y * ai.strafe * 0.5; my = to.x * ai.strafe * 0.5; }   // у угла не стоит столбом
          ai.why += ai.reload ? ' · перезарядка за углом' : ' · держит угол';
        }
      }

      /* Ведёт в счёте — давит, но от стены: место, где к тебе примыкает
         стена, а до врага простреливается. Вплотную к стене меньше углов, с
         которых по тебе бьют, и отойти за неё — один шаг. */
      if (plan.hold && ai.sharp && !b.hero.blindFire) {
        const post = wallPost(b, game.map, foe, want, plan.hold);
        if (post) {
          if (dist(b.x, b.y, post.x, post.y) > 12) {
            const g = normalize(post.x - b.x, post.y - b.y);
            mx = g.x; my = g.y;
            ai.goal = post;
          } else { mx *= 0.4; my *= 0.4; }
        }
      }

      /* Град работает из-за стены: раз бомбе она не мешает, а пуле мешает,
         лучшее место для него — там, откуда враг его не простреливает, но
         куда бросок ещё достаёт. Стоит он открыто — ищет такое место рядом.
         От другого Града стена не спасает, и искать её незачем. */
      if (b.hero.blindFire && !foe.hero.blindFire) {
        if (lineOfSight(game.map, foe.x, foe.y, b.x, b.y)) {
          /* Нет места, откуда бомба ещё достаёт: тогда просто за стену, хоть
             и дальше дальности, — открытая дуэль хуже. Враг сам подойдёт
             на бросок, а там уже работает обычный пост. */
          const post = lobPost(b, game.map, foe, st.range) ??
            walkable(coverNear(b, game, [foe], LOB_R), b, game.map) ??
            (d > st.range ? walkable(wallHug(b, game.map), b, game.map) : null);
          if (post) {
            const g = normalize(post.x - b.x, post.y - b.y);
            mx = g.x; my = g.y;
            ai.goal = post;
          } else if (d > st.range * 0.95 && d >= want * retreatAt && ai.stateT < LOB_WAIT) {
            mx = 0; my = 0;   // даже без стены в открытое поле навстречу не идёт: пусть враг идёт под бомбу
          }
        } else if (d < st.range * LOB_HOLD || ai.stateT < LOB_WAIT) {
          /* Уже за стеной — и стоит. Раньше, дойдя до укрытия, он продолжал
             страфить, как в открытом бою, выходил на линию, получал очередь,
             шёл назад — и дуэль выходила открытой, хотя стена была в двух
             шагах. Бомба достаёт и так. Отход от подошедшего вплотную
             остаётся (d < want·retreatAt) — там стена уже не спасает. Ждать
             вечно нельзя: если враг не идёт, через LOB_WAIT секунд боя
             обычное правило снова выводит Града к нему. */
          if (d >= want * retreatAt) { mx = 0; my = 0; }
        }
      }

      /* Клещи (последний враг в Нокауте): стрелять и страфить можно, но заходить
         надо со своей стороны кольца, а не вставать цепочкой за первым. Тянет
         слабее, чем сама драка, и только пока враг не слишком близко: от
         вплотную подошедшего всё равно отходят (retreatAt). */
      if (plan.pincer && !dry && d >= want * retreatAt) {
        const dp = dist(b.x, b.y, plan.pincer.x, plan.pincer.y);
        if (dp > 60) {
          const g = normalize(plan.pincer.x - b.x, plan.pincer.y - b.y);
          mx = mx * 0.5 + g.x * 0.9; my = my * 0.5 + g.y * 0.9;
          ai.goal = plan.pincer;
        }
      }

      /* Расстановка под супер (`botPost` героя): куда встать, чтобы лини
         возврата или броска легли через врага. Тянет слабее драки и не мешает
         отходу от вплотную подошедшего. Только заряженным и только если дойти
         напрямую: в бою обход не ищут. */
      if (b.hero.botPost && ai.sharp && !dry && d >= want * retreatAt) {
        const spot = b.hero.botPost(game, b, foe);
        if (spot && dist(b.x, b.y, spot.x, spot.y) > 50 && walkClear(game.map, b.x, b.y, spot.x, spot.y)) {
          const g = normalize(spot.x - b.x, spot.y - b.y);
          mx = mx * 0.5 + g.x * 0.9; my = my * 0.5 + g.y * 0.9;
          ai.goal = spot;
        }
      }

      /* Пост (вратарь AzureBall): драться можно, но от ворот не уходить.
         Чем дальше от стойки, тем сильнее тянет назад; вплотную загнанному
         (CORNERED) стойка не указ — отвечать надо тут. */
      if (plan.post && d > CORNERED) {
        const dp = dist(b.x, b.y, plan.post.x, plan.post.y);
        if (dp > plan.post.r) {
          const w = clamp((dp - plan.post.r) / (plan.post.r * 3), 0.35, 1);
          const back = normalize(plan.post.x - b.x, plan.post.y - b.y);
          mx = mx * (1 - w) + back.x * w; my = my * (1 - w) + back.y * w;
          ai.goal = plan.post;
        }
      }

      /* Объект важнее позиции: в «Захвате» бот, у которого кристалл лежит
         под ногами, сходит за ним прямо посреди перестрелки. Насколько
         охотно — зависит от жадности; осторожный не полезет. */
      const lureWeight = backline ? 0.2 : 0.7;
      /* Враг в рабочей полосе — сначала разорвать дистанцию, круг подождёт. */
      const crowded = plan.duelFirst && d < want * advanceAt;
      if (plan.lure && !crowded && ai.rng.chance(clamp(ai.greed * lureWeight, 0, 1))) {
        const g = normalize(plan.lure.x - b.x, plan.lure.y - b.y);
        mx = mx * 0.35 + g.x; my = my * 0.35 + g.y;
        ai.goal = plan.lure;
      }
      break;
    }
    case 'hunt': {
      ai.goal = { x: s.lastX, y: s.lastY };
      const dd = dist(b.x, b.y, s.lastX, s.lastY);
      /* Тому, кто бросает через стены, идти на последнее место незачем: он
         достаёт до него отсюда, а выходить из-за укрытия — только подставляться.
         Поэтому он останавливается на дистанции броска и работает по памяти. */
      if (b.hero.blindFire && dd < st.range * 0.85) {
        if (ai.strafeT <= 0) { ai.strafeT = ai.rng.rnd(0.6, 1.5); if (ai.rng.chance(0.4)) ai.strafe = -ai.strafe; }
        const n2 = normalize(s.lastX - b.x, s.lastY - b.y);
        mx = -n2.y * ai.strafe * 0.6; my = n2.x * ai.strafe * 0.6;
      } else {
        const g = normalize(s.lastX - b.x, s.lastY - b.y);
        mx = g.x; my = g.y;
      }
      break;
    }
    case 'push': {
      const g = plan.goal;
      ai.goal = g;
      if (g) {
        const dd = dist(b.x, b.y, g.x, g.y);
        const n = normalize(g.x - b.x, g.y - b.y);
        const stop = g.stopAt ?? 34;
        if (dd > stop) { mx = n.x; my = n.y; }
        ai.shootGoal = !!g.shoot && dd < 120;
      }
      break;
    }
    default: {
      /* Бродить — не значит идти в стену. Направление берётся случайно, но
         из тех, где впереди есть куда ступить: иначе бот полторы секунды
         честно давит в стену, ждёт, пока выйдет срок, и с тем же успехом
         тянет следующее число. На закрытых картах так пустели целые углы. */
      if (ai.wander.t <= 0) {
        let a = ai.rng.rnd(TAU);
        for (let i = 0; i < 4 && wallAhead(b, game.map, Math.cos(a), Math.sin(a)); i++) a = ai.rng.rnd(TAU);
        ai.wander = { x: Math.cos(a), y: Math.sin(a), t: ai.rng.rnd(1.0, 2.4) };
      } else if (wallAhead(b, game.map, ai.wander.x, ai.wander.y)) {
        ai.wander.t = 0;         // упёрся раньше срока — выбирать заново, а не стоять
      }
      mx = ai.wander.x; my = ai.wander.y;
    }
  }

  /* Обход стен. Прямая дорога — случай обычный и дешёвый, поэтому поле
     расстояний спрашиваем только когда её нет. Боевые состояния сюда не
     попадают нарочно: в перестрелке бот не идёт к точке, он держит дистанцию
     и страфит, и кратчайший путь там не при чём. Исключение одно — видимая
     цель за стеной, к которой бой сам решил зайти в обход (detour). */
  /* Топчется дольше порога — значит, реактивное правило не справилось, и
     дорогу дальше ищет поле расстояний, даже там, где обход «не положен»
     (в бою). Стоять у стены полминуты хуже любого лишнего обхода. */
  if (ai.goal && ai.rubT > STUCK_PATH) detour = true;
  if (ai.goal && detour) {
    const far = dist(b.x, b.y, ai.goal.x, ai.goal.y) > game.map.ts;
    if (far && (ai.rubT > STUCK_PATH || !bodyClear(game.map, b.r, b.x, b.y, ai.goal.x, ai.goal.y))) {
      const p = pathDir(game.map, b.x, b.y, ai.goal.x, ai.goal.y);
      if (p) { mx = p.x; my = p.y; ai.detour = true; }
      else ai.detour = false;
    } else ai.detour = false;
  } else ai.detour = false;

  /* Не ходить кучей со своими: двоих рядом накрывает одна очередь, а супер
     по площади — сразу обоих. Человек расходится сам, боты шли к одному
     кристаллу и одному углу след в след. Кроме обхода стен: там дорога
     одна, и толкаться на ней — значит застрять. */
  if (SPREADS.has(ai.state) && !ai.detour) {
    const sep = allySpread(b, game);
    mx += sep.x; my += sep.y;
  }

  // опасность перебивает манёвр — но только если бот успел её заметить
  if (ai.danger && ai.dangerT <= 0) {
    const g = normalize(b.x - ai.danger.x, b.y - ai.danger.y);
    mx = mx * 0.25 + g.x * 1.2;
    my = my * 0.25 + g.y * 1.2;
  }

  /* Супер, который тянется к самому бойцу (шашки Алисы летят к ней), ведут
     стоя: шашки идут в ту точку, где он сейчас, и каждый шаг в сторону уводит
     их линии мимо врага. Человек в этот момент замирает. */
  if (ai.stillT > 0) { mx = 0; my = 0; }
  const n = normalize(mx, my);
  ai.move.x = n.x; ai.move.y = n.y;

  /* ---- супер
     Нетерпение. Бот ждал идеального случая и ходил с заряженным супером
     по шесть секунд, человек тратит его через две с половиной: у живого
     игрока полная полоска жжёт руки. Чем дольше супер готов, тем ниже
     бот опускает планку — и тем охотнее пускает его не только в открытом
     бою. Ждать до идеального случая — это не осторожность, а скупость:
     супер, с которым умер, не стоит ничего. */
  const patience = Math.min(1, ai.superReadyT / SUPER_PATIENCE);
  const ready = b.superCharge >= b.superNeed && b.superCdT <= 0 && ai.superHoldT <= 0;
  if (b.hero.superAim?.heal) {
    ai.superSpot = ready ? pickHealSpot(b, game, ai, seen) : null;
    return;
  }
  /* Свой расчёт броска у героя, чей супер — не удар, а второй боец (Тина):
     куда и когда, решает он, а бот лишь доводит прицел до точки (act). */
  if (b.hero.botSuper) {
    const spot = ready && seen ? b.hero.botSuper(game, b, foe, { d, hp, patience }) : null;
    ai.superSpot = spot && ai.rng.chance(spot.want * ai.superBias) ? spot : null;
    return;
  }
  /* Кому можно тратить. В открытом бою — всегда, а с нетерпением ещё и
     тем, кто врага видит, но занят другим: человек в такой момент супер
     не приберегает, он его кидает. */
  const inFightNow = ai.state === 'fight' ||
    (patience > 0.5 && (ai.state === 'kite' || ai.state === 'hunt' || ai.state === 'push'));
  // супер на компаньона не тратят: его хозяин рядом и стоит этого супера больше
  /* Танк, который сближается супером, жмёт его с патроном в магазине: рывок
     Брана и крюк Финна кончаются вплотную, и пустой после них бот не бил,
     а уходил за стену перезаряжаться (`kite`) — ровно тогда, когда враг
     стоял перед ним. Загнанный с пустым магазином жмёт и так: терять нечего. */
  const loaded = b.hero.botStyle !== 'weave' || b.ammo >= 1 || hp < ai.panic;
  if (ready && loaded && inFightNow && seen && !foe.pet && d < (superRangeOf(b) ?? 320) * 0.95) {
    const finish = foe.hp / foe.maxHp < 0.45 ? 0.5 : 0;
    if (ai.rng.chance((0.22 + finish + patience * 0.45) * ai.superBias)) {
      b.wantSuper = true;
      if (b.hero.botStyle === 'weave') { ai.pressT = 2.5; ai.pressAny = true; }
    }
  }
}

/**
 * Лечащий супер бросают не во врага, а туда, где он вернёт больше здоровья:
 * себе под ноги, раненому союзнику, в кучу своих. Порог — половина того, что
 * поле вылечит за жизнь: бросать его на царапину значит остаться без него,
 * когда станет по-настоящему нужно. Исключение — сам на грани и враг рядом:
 * тут уже не до экономии.
 */
function pickHealSpot(b, game, ai, seen) {
  const st = b.hero.stats;
  // сколько поле вылечит у этого бойца: и порог, и цена точки — с его уровнем
  const full = (st.superHealTotal ?? 0) * healMul(b);
  // горну нужна не точка, а направление: его выбирает сам боец
  const spot = b.hero.healAim ? b.hero.healAim(game, b)
    : healSpot(game, b, b.hero.superAim.radius, st.superRange ?? 240, full, SIGHT_X, SIGHT_Y);
  if (!spot) return null;
  const desperate = seen && b.hp / b.maxHp < ai.panic + 0.1;
  /* Планка того, что считается достойной целью, падает вместе с терпением:
     лекарь, берегущий поле до идеальной кучи раненых, не вылечит никого. */
  const patience = Math.min(1, ai.superReadyT / SUPER_PATIENCE);
  const need = full * (0.5 - patience * 0.3);
  if (spot.value < need && !(desperate && spot.value > 0)) return null;
  // решает не в тот же миг: характер и тут разный
  return ai.rng.chance((0.35 + patience * 0.4) * ai.superBias) ? spot : null;
}

/* Ближе этого отход перестаёт быть отходом. Три тайла — дистанция, с которой
   никто ни от кого не убегает: вся шкала скоростей укладывается в полтора
   десятка процентов, так что разорвать её ногами нельзя, и разворот спиной
   просто отдаёт очередь даром. Число общее для всех классов нарочно: убегает
   не герой, а ноги, и у стрелка они те же, что у танка. */
const CORNERED = 150;

/**
 * Зажали ли бота так, что бежать поздно. Нужны три вещи разом: врага видно
 * и до него долетит, он ближе трёх тайлов, и есть чем ответить. Без патрона
 * это не смелость, а смерть стоя.
 */
function cornered(b, foe, clear, d) {
  return !!foe && clear && b.ammo >= 1 && d < CORNERED;
}

/* Рикошет. Лучи — шагом в 3.5° по всему кругу; дальше — отскоки, ради
   которых и считаем: за первые два звезда растёт и бьёт сильнее (×1.25 и
   +5 px радиуса каждый), так что отражённая попадает чаще прямой и
   больнее. Поэтому и при чистой прямой отскок предпочтителен, если он
   доходит до врага не слишком поздно: LATE — сколько секунд полёта он
   готов отдать за прибавку, дальше цель успеет шагнуть. */
const BOUNCE_STEP = 0.06;
const BOUNCE_LATE = 0.6;
const BOUNCE_BLOCKED = 1.2;     // прямой нет — отскок единственный путь, и ждать полёта можно дольше
const BOUNCE_STILL = 120;       // px/с: медленнее — враг «стоит», и отражённая звезда его найдёт
const BOUNCE_MARGIN = 0.8;      // доля ширины попадания, которую бот считает «точно попал»

/**
 * Лучший выстрел с отскоком по врагу или null (боец без отскоков, враг не
 * достаётся ни одним путём, прямая лучше). Для каждого луча считается тот же
 * путь, что у прицела игрока (`ricochetPath`), и проверяется, пройдёт ли он
 * через место, куда враг успеет дойти к моменту, когда звезда там будет.
 * Выигрывает луч с большим числом прибавляющих отскоков, затем — с меньшим
 * промахом; прямой выстрел остаётся нулевым вариантом (`direct`).
 */
function bounceAim(b, game, foe, direct) {
  const st = b.hero.stats;
  if (!(st.bounces > 0)) return null;
  const map = game.map;
  const base = Math.atan2(foe.y - b.y, foe.x - b.x);
  const speed = st.bulletSpeed;
  let best = null;
  for (let k = 0; k * BOUNCE_STEP < TAU; k++) {
    const ang = base + k * BOUNCE_STEP;
    const pts = ricochetPath(map, b.x, b.y, ang, {
      from: b.r + 4, speed, range: st.range, r: st.aimWidth / 2, bounces: st.bounces,
      bounceRange: st.bounceRange, bounceGrow: st.bounceGrow, bounceBuffs: st.bounceBuffs,
    });
    let run = 0, bounced = 0;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len > 0) {
        /* Где будет враг, когда звезда подлетит к ближайшей к нему точке
           отрезка: одно приближение — время по прямой проекции. */
        const ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
        const along = clamp((foe.x - p.x) * ux + (foe.y - p.y) * uy, 0, len);
        const t = Math.min(BOUNCE_BLOCKED, (run + along) / speed);
        const fx = foe.x + foe.vx * t, fy = foe.y + foe.vy * t;
        const a2 = clamp((fx - p.x) * ux + (fy - p.y) * uy, 0, len);
        const miss = Math.hypot(p.x + ux * a2 - fx, p.y + uy * a2 - fy);
        const reachT = (run + a2) / speed;
        if (miss < (foe.hitR + p.r) * BOUNCE_MARGIN && (bounced === 0 || reachT <= (direct ? BOUNCE_LATE : BOUNCE_BLOCKED))) {
          const gain = Math.min(bounced, st.bounceBuffs ?? 2);
          if (!best || gain > best.gain || (gain === best.gain && miss < best.miss)) {
            best = { ang, bounced, gain, miss, reach: run + a2 };
          }
          break;
        }
      }
      run += len;
      if (q.bounce) bounced++;
    }
  }
  // прямой выстрел без отскоков — обычное дело, его не подменяем
  if (!best || best.bounced === 0) return null;
  /* С чистой прямой отскок берём, только если он даёт полную прибавку и враг
     почти стоит: по бегущему отражённая звезда летит дольше и мажет чаще
     прямой — на стенде «Мира против всех» отскок по бегущему при чистой
     прямой стоил около семи пунктов побед. */
  if (direct && !(best.gain >= 2 && Math.hypot(foe.vx, foe.vy) < BOUNCE_STILL)) return null;
  return best;
}

/** Точка для humanAim: на луче рикошета, на расстоянии до самого врага. */
function bounceTarget(b, foe, ric) {
  const d = dist(b.x, b.y, foe.x, foe.y);
  return {
    x: b.x + Math.cos(ric.ang) * d, y: b.y + Math.sin(ric.ang) * d,
    vx: 0, vy: 0, hitR: foe.hitR,
  };
}

/**
 * Дожимает ли танк врага после своего супера. Рывок Брана и крюк Финна
 * сводят бойцов вплотную, и если враг уже слабее, а магазин пуст, бежать
 * за стену — значит отпустить его лечиться: патрон придёт через секунду-две,
 * а враг без здоровья не уйдёт далеко. Только слабого и только вблизи.
 */
function finishing(b, ai, foe) {
  return ai.pressT > 0 && b.hero.botStyle === 'weave' && foe.hp / foe.maxHp < 0.4 &&
    dist(b.x, b.y, foe.x, foe.y) < CORNERED * 1.5;
}

/**
 * Выигрывается ли размен. Отход — это спина под огнём на всю дорогу до
 * укрытия, и почти все смерти ботов приходились на первую секунду после
 * того, как они разворачивались. Человек не уходит от того, кто слабее
 * его или уже почти мёртв: выстрел-другой решит дело быстрее любого отхода.
 */
function winningTrade(b, foe, clear, d, dry) {
  if (!foe || foe.pet || !clear || b.ammo < 1) return false;
  if (d > b.hero.stats.range * 0.95) return false;
  // пустой не ответит ещё секунду-полторы: уходить от него — отдавать размен
  return dry || foe.hp < b.hp * 0.8 || foe.hp / foe.maxHp < 0.3;
}

function setState(ai, next, why, time) {
  if (next === ai.state) { ai.why = why; return; }
  ai.log.push({ t: time, from: ai.state, to: next, why });
  if (ai.log.length > 10) ai.log.shift();
  ai.state = next;
  ai.why = why;
  ai.stateT = 0;
  ai.holdFireT = ai.sight.react * 0.5;   // на смене обстановки бот не стреляет мгновенно
}

/* ------------------------------------------------------- исполнение */

function act(b, game, ai, plan, dt) {
  const s = ai.sight;
  const foe = s.target;
  b.aimDist = 9999;
  const ahead = brittleAhead(b, game.map, ai.move);
  /* За углом на перезарядке не высовываются: выстрел по одному патрону
     не даёт магазину накопиться, и угол превращается в стояние в открытую.
     Подошли вплотную — отвечают. */
  const ducked = ai.ducking && !!foe && dist(b.x, b.y, foe.x, foe.y) > CORNERED;
  const shootNow = !!foe && s.seen && !ducked &&
    (SHOOTS_BACK.has(ai.state) || (ai.sharp && firesAnyway(b, game, ai, foe, ahead)));
  /* Прицел не прыгает между врагом и точкой пути каждый раз, когда «можно
     стрелять» мигнуло: после выстрела он ещё доли секунды остаётся на враге. */
  if (shootNow) ai.foeAimT = AIM_HOLD; else ai.foeAimT -= dt;
  const holdAim = ai.foeAimT > 0 && !ahead && !ai.shootGoal;

  if (ai.superSpot && b.superCharge >= b.superNeed) {
    /* Поле и Бульку кладут точно: прицел доводится до точки, и только потом бросок.
       Себе под ноги — сразу, угол там не при чём. */
    const sp = ai.superSpot;
    const d = dist(b.x, b.y, sp.x, sp.y);
    b.aim = d < b.r ? b.aim : lookAt(b, sp.x, sp.y, dt, false);
    b.aimDist = d;
    const want = Math.atan2(sp.y - b.y, sp.x - b.x);
    if (d < b.r || Math.abs(angDiff(b.aim, want)) < 0.12) {
      b.wantSuper = true;
      if (sp.press) { ai.pressT = sp.press; ai.pressAny = !!sp.pressAny; }
      if (b.hero.stats.botStill) ai.stillT = b.hero.stats.botStill;
      ai.superSpot = null;
    }
  } else if (plan.kick) {
    b.aim = lookAt(b, plan.kick.x, plan.kick.y, dt, false);
    b.aimDist = dist(b.x, b.y, plan.kick.x, plan.kick.y);
    const want = Math.atan2(plan.kick.y - b.y, plan.kick.x - b.x);
    if (Math.abs(angDiff(b.aim, want)) < 0.1 && ai.holdFireT <= 0) {
      if (plan.kick.super && b.superCharge >= b.superNeed) b.wantSuper = true;
      else if (b.ammo >= 1) b.wantFire = true;
    }
  } else if (ai.state === 'push' && plan.attack) {
    const r = humanAim(b, game, plan.attack, dt);
    b.aim = r.ang;
    b.aimDist = r.dist;
    const inRange = r.dist < b.hero.stats.range * 0.95;
    if (r.onTarget && inRange && ai.holdFireT <= 0 && b.ammo >= 1) b.wantFire = true;
  } else if (shootNow || (holdAim && foe && s.seen)) {
    /* Отход с огнём. Ноги в retreat и hide по-прежнему уносят бота из боя,
       но прицел при этом ведёт преследователя, и если выстрел долетит — он
       уходит. Раньше отступающий просто переставал стрелять: разворачивался
       и молча бежал, а догнавший добивал его без единого ответа. Это и
       выдавало бота вернее всего остального. Пока враг достаёт, бой не
       окончен, и молчать в нём — не тактика.

       Лечиться это не мешает: регенерация всё равно не включится, пока по
       бойцу стреляют, а как только преследователь отстанет или уйдёт за
       стену, `reach` перестанет пускать выстрел сам собой. */
    /* Рикошетный выстрел целится не во врага, а в точку на пути звезды:
       для прицела это цель на том же расстоянии, куда смотрит ствол. */
    const ric = ai.bounce;
    const r = humanAim(b, game, ric ? bounceTarget(b, foe, ric) : foe, dt);
    b.aim = r.ang;
    b.aimDist = r.dist;
    const inRange = r.dist < b.hero.stats.range * WARN_REACH || (!!ric && r.dist < ric.reach);
    // между решениями цель могла зайти за стену: пулю в кирпич не тратим
    const reach = b.hero.blindFire || !!ric || shotClear(game.map, b, foe);
    // спящего не будят зря: подождать конца сна или добить одним ударом
    const spare = spareSleeper(b, foe);
    if (shootNow && r.onTarget && inRange && reach && !spare && ai.holdFireT <= 0 && b.ammo >= 1) b.wantFire = true;
  } else if (foe && s.seen && ai.sharp && ai.state === 'hide' && !(b.inBush && !blown(b, ai))) {
    /* Укрытие не повод отворачиваться. Бот, ушедший за стену, смотрел на
       точку укрытия и разворачивал ствол к врагу только тогда, когда тот уже
       выходил на линию, — то есть терял на повороте ровно тот выстрел, ради
       которого стоило выглядывать. Человек за углом держит прицел на том, кто
       его гонит. Стрельбу это не открывает: пуля уходит только через
       firesAnyway и только пока враг сам достаёт бота. */
    const r = humanAim(b, game, foe, dt);
    b.aim = r.ang;
    b.aimDist = r.dist;
  } else if (ai.state === 'hunt') {
    if (!blindFire(b, game, ai, dt)) b.aim = lookAt(b, s.lastX, s.lastY, dt);
  } else if (ai.state === 'kite' && foe) {
    b.aim = lookAt(b, foe.x, foe.y, dt);
  } else if (LOOK_BACK.has(ai.state) && foe && s.lostT < s.memory) {
    /* Отступая, человек смотрит на того, от кого уходит, а не туда, куда
       бежит: ноги несут к укрытию, а мышь держит преследователя. Бот
       разворачивал прицел по ходу движения и встречал врага спиной. Если
       врага уже не видно — прицел на месте, где он был: оттуда и появится. */
    const at = s.seen ? foe : { x: s.lastX, y: s.lastY };
    b.aim = lookAt(b, at.x, at.y, dt);
  } else if (glance(b, game, ai, dt)) {
    // оглянулся по дороге — см. glance
  } else if (ahead) {
    b.aim = lookAt(b, ahead.x, ahead.y, dt, false);
    b.aimDist = dist(b.x, b.y, ahead.x, ahead.y);
    const want = Math.atan2(ahead.y - b.y, ahead.x - b.x);
    if (Math.abs(angDiff(b.aim, want)) < 0.2 && ai.holdFireT <= 0 && b.ammo >= 1) b.wantFire = true;
  } else if (ai.shootGoal && ai.goal) {
    b.aim = lookAt(b, ai.goal.x, ai.goal.y, dt);
    b.aimDist = dist(b.x, b.y, ai.goal.x, ai.goal.y);
    if (ai.holdFireT <= 0) b.wantFire = true;
  } else if (ai.goal) {
    b.aim = lookAt(b, ai.goal.x, ai.goal.y, dt);
  } else if (ai.move.x || ai.move.y) {
    b.aim = lookAt(b, b.x + ai.move.x * 100, b.y + ai.move.y * 100, dt);
  }

  steer(b, game, ai, dt);
}

/**
 * Взгляд по дороге. Идущий человек не смотрит строго вперёд по ходу: он
 * бросает взгляд туда, где видел врага, и по сторонам — на проходы, откуда
 * могут выйти. Бот смотрел только туда, куда идёт, и прицел плыл за
 * движением ровной линией, чего у живого игрока не бывает. Раз в две–пять
 * секунд — взгляд на полсекунды: на последнее место врага, пока оно свежо
 * (минуты не прошло), а иначе в сторону от курса. Только вне боя и без
 * цели в руках: прицел нужен стрельбе. Броски — из своего потока, а не
 * из потока бота или тактики: иначе каждый взгляд сдвигал бы дрожь руки
 * и «вспомнил ли приём», и эталоны гуляли бы от правок взгляда.
 *
 * Возвращает true, пока взгляд занят.
 */
function glance(b, game, ai, dt) {
  if (!GLANCE_STATES.has(ai.state) || ai.shootGoal) { ai.glanceT = 0; return false; }
  ai.glanceNext -= dt;
  if (ai.glanceT > 0) ai.glanceT -= dt;
  else if (ai.glanceNext <= 0) {
    const r = ai.glanceRng, s = ai.sight;
    ai.glanceNext = r.rnd(2, 5);
    ai.glanceT = r.rnd(0.35, 0.8);
    if (s.target && s.lostT < 60 && r.chance(0.6)) ai.glanceAt = { x: s.lastX, y: s.lastY };
    else {
      const ang = Math.atan2(ai.move.y, ai.move.x) + (r.chance(0.5) ? 1 : -1) * r.rnd(0.9, 1.7);
      ai.glanceAt = { x: b.x + Math.cos(ang) * 200, y: b.y + Math.sin(ang) * 200 };
    }
  }
  if (ai.glanceT <= 0 || !ai.glanceAt) return false;
  b.aim = lookAt(b, ai.glanceAt.x, ai.glanceAt.y, dt);
  return true;
}
const GLANCE_STATES = new Set(['push', 'roam', 'hunt']);

/**
 * Стреляет ли взрослый бот там, где раньше молчал: по дороге к цели режима
 * (ON_THE_MOVE) и из `hide`.
 *
 * Про `hide` правило было «ушёл за стену — вышел из боя», и держалось оно на
 * том, что выстрел откладывает лечение. Но укрытие, которое враг ещё
 * простреливает, — не укрытие: пока бот до него идёт, лечения нет всё
 * равно, а молча он просто подставляет спину. Больше половины смертей ботов
 * приходилось именно на эту дорогу. Поэтому стреляет он, только пока враг
 * и сам его достаёт: дошёл до стены — `reachable` замолкает, и лечение идёт
 * как раньше. В нетронутом кусте не стреляет: выстрел его выдаст.
 *
 * Ящик по курсу и расстрел цели режима важнее: их выстрел решает, пройдёт
 * ли бот дальше.
 */
function firesAnyway(b, game, ai, foe, ahead) {
  if (ai.state !== 'hide' && (!ON_THE_MOVE.has(ai.state) || ahead || ai.shootGoal)) return false;
  if (foe.pet || (b.inBush && !blown(b, ai))) return false;
  return dist(b.x, b.y, foe.x, foe.y) < b.hero.stats.range * 0.95 &&
    (b.hero.blindFire || shotClear(game.map, b, foe)) && reachable(game.map, foe, b);
}

/* Сколько секунд бот стоит на выглянутой позиции и как часто выглядывает.
   Секунда — выстрел-два: дольше — уже не выглянул, а вышел в бой, на здоровье
   ниже порога паники. Пауза между вылазками не даёт превратить укрытие
   в перестрелку с разбега. */
const PEEK_TIME = 0.9;
const PEEK_COOLDOWN = [1.2, 2.4];
const PEEK_R = 3;          // в тайлах: дальше от стены не выходит — выглянуть, а не выйти

/**
 * Куда шагнуть из-за стены, чтобы ответить тому, кто напирает.
 *
 * Отходящий человек не просто прячется: пока враг лезет за ним, он выглядывает,
 * выпускает пару пуль и уходит обратно — и лезущий раз за разом получает по
 * лбу и останавливается, а не бежит вдогонку по пустому коридору. Бот же,
 * дойдя до стены, стоял неподвижно и ждал, пока его достанут: в записях
 * клатчей он стоял на месте 64% времени против 8% у человека и стрелял по
 * видимому врагу вдвое реже.
 *
 * Выглянуть можно, только когда бот уже добрался до укрытия (дорога до него —
 * отход с огнём, см. firesAnyway), враг в дальности, есть патрон и здоровья
 * хватит на пару ответных выстрелов. Точка — ближайшая к боту клетка, откуда
 * выстрел долетит: так вылазка короткая, и назад — шаг. Возвращает точку
 * или null; пока она активна, бот идёт в неё, а по истечении времени
 * возвращается в укрытие сам (обычным движением `hide`).
 */
function peekSpot(b, game, ai, foe, seen, d) {
  const now = game.time;
  if (ai.peek) {
    if (now < ai.peek.until && b.ammo >= 1 && foe && seen) return ai.peek;
    ai.peek = null;
    ai.peekT = ai.tacticsRng.rnd(PEEK_COOLDOWN[0], PEEK_COOLDOWN[1]);
    return null;
  }
  if (!ai.sharp || ai.peekT > 0 || !ai.cover || !foe || !seen || foe.pet) return null;
  if (b.ammo < 1 || b.hp / b.maxHp < 0.12) return null;
  if (d > b.hero.stats.range * 0.9) return null;
  if (dist(b.x, b.y, ai.cover.x, ai.cover.y) > 40) return null;       // ещё идёт в укрытие
  if (b.inBush && !blown(b, ai)) return null;
  const map = game.map, ts = map.ts;
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - PEEK_R; cy <= cy0 + PEEK_R; cy++) {
    for (let cx = cx0 - PEEK_R; cx <= cx0 + PEEK_R; cx++) {
      const tile = map.get(cx, cy);
      if (tile !== T.FLOOR && tile !== T.BUSH) continue;
      const p = map.center(cx, cy);
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd >= bestD || dist(p.x, p.y, foe.x, foe.y) > b.hero.stats.range * 0.9) continue;
      if (!b.hero.blindFire && !shotClear(map, p, foe)) continue;
      best = p; bestD = dd;
    }
  }
  if (!best) { ai.peekT = 0.4; return null; }
  ai.peek = { x: best.x, y: best.y, until: now + PEEK_TIME };
  return ai.peek;
}

/**
 * Бросок вслепую.
 *
 * За стеной бот цель видит и бьёт прямо, как в открытую, — вслепую бросают
 * туда, где цель пропала по-настоящему: в куст или за край кадра. Человек,
 * играющий Артиллерией, так и делает: враг нырнул в траву — бомба летит
 * в траву. Раньше бот так не умел и ждал, пока цель снова покажется, то есть
 * не пользовался главным свойством своего класса.
 *
 * Честность держится на том, что бот кидает не в цель, а **в свою догадку**:
 * в место, где он видел врага, поправленное на его тогдашний курс и на
 * растущий со временем разброс. Догадка живёт около секунды — за это время
 * можно высыпать пару бомб в одну точку, как и делают люди, — а потом берётся
 * новая, уже кривее. Иногда бот не бросает вовсе: не всякий станет тратить
 * патроны наугад.
 *
 * Возвращает true, если бомба нашлась куда бросить (тогда прицел занят ею).
 */
function blindFire(b, game, ai, dt) {
  const s = ai.sight;
  const lob = b.hero.blindFire;
  if (!lob && b.ammo < 2) return false;
  if (!s.target || s.lostT > (lob ? BLIND_MEM : SNAP_MEM)) return false;
  // добросить надо до того места, где его видели, — иначе гадать не о чем
  if (dist(b.x, b.y, s.lastX, s.lastY) > b.hero.stats.range * 0.95) { ai.blind = null; return false; }

  if (ai.blindT <= 0) {
    ai.blindT = ai.rng.rnd(0.5, 1.1);
    ai.blind = ai.rng.chance(0.45 + ai.aggression * 0.35) ? blindGuess(b) : null;
  }
  const g = ai.blind;
  if (!g) return false;

  const d = dist(b.x, b.y, g.x, g.y);
  if (d > b.hero.stats.range * 0.95) return false;
  if (!lob && !shotClear(game.map, b, g)) return false;      // пуля, в отличие от бомбы, стену не облетит

  b.aim = lookAt(b, g.x, g.y, dt, false);
  b.aimDist = d;
  const want = Math.atan2(g.y - b.y, g.x - b.x);
  if (Math.abs(angDiff(b.aim, want)) < 0.09 && ai.holdFireT <= 0 && b.ammo >= 1) {
    b.wantFire = true;
  }
  return true;
}

/**
 * Хрупкое препятствие прямо по курсу — центр его клетки или null.
 *
 * Поиск пути считает хрупкое проходимым (см. ai/navgrid.js), и без этого бот
 * приходил бы к нему и тёрся, как о стену. Человек в том же месте делает один
 * выстрел и идёт дальше — ровно это и делает бот. Смотрим на корпус вперёд и
 * по обоим его краям: задетый боком черепок держит так же, как стоящий в лоб.
 */
function brittleAhead(b, map, move) {
  if (!move.x && !move.y) return null;
  const reach = b.r + map.ts * 0.45;
  for (const side of [0, 0.7, -0.7]) {
    const x = b.x + move.x * reach - move.y * b.r * side;
    const y = b.y + move.y * reach + move.x * b.r * side;
    const cx = Math.floor(x / map.ts), cy = Math.floor(y / map.ts);
    if (map.get(cx, cy) === T.CRATE && map.brittle(cx, cy)) return map.center(cx, cy);
  }
  return null;
}

/* Насколько вперёд бот смотрит на летящие в него пули, с. Дальше этого
   пуля ещё не угроза: до неё успеет смениться всё, включая его собственный
   курс. */
const DODGE_LOOK = 0.8;
/* Запас к промаху, px: пуля, проходящая в полкорпуса от края, для человека
   всё равно «летит в меня». */
const DODGE_MARGIN = 10;

/* Шанс заметить пулю и шагнуть с её линии у бота с полными взрослыми
   приёмами. До единицы не доходит нарочно: даже хороший игрок смотрит
   не только на пули. */
const DODGE = 0.8;

/**
 * Уклонение от летящей пули. Пулю видно так же, как и человеку, — в кадре,
 * и так же, как человек, бот замечает её не сразу: реакция та же, что на
 * нового врага. Решение про каждую пулю принимается один раз — иначе бросок
 * «заметил» перебрасывался бы каждый кадр и срабатывал почти всегда.
 *
 * Возвращает направление шага или null. Шаг — поперёк курса пули, в ту
 * сторону, где бот уже стоит от её линии: так уходить короче всего.
 */
function dodgeDir(b, game, ai) {
  const chance = DODGE * ai.tactics;
  if (!chance || !game.bullets.length) return null;
  ai.noticed ??= new WeakMap();
  let best = null, bestT = DODGE_LOOK;
  for (const s of game.bullets) {
    if (!s.alive || !s.owner || s.owner === b) continue;
    if (s.owner.team != null && s.owner.team === b.team) continue;
    const px = b.x - s.x, py = b.y - s.y;
    if (Math.abs(px) > SIGHT_X || Math.abs(py) > SIGHT_Y) continue;
    const v2 = s.vx * s.vx + s.vy * s.vy;
    if (!v2) continue;
    const t = (px * s.vx + py * s.vy) / v2;
    if (t <= 0 || t > bestT) continue;
    if (t * Math.sqrt(v2) > s.range - s.traveled + b.hitR) continue;
    const ox = px - s.vx * t, oy = py - s.vy * t;
    if (ox * ox + oy * oy > (b.hitR + s.r + DODGE_MARGIN) ** 2) continue;
    if (!lineOfSight(game.map, s.x, s.y, b.x, b.y)) continue;   // в стену и уткнётся
    let seen = ai.noticed.get(s);
    if (!seen) { seen = { t: game.time, take: ai.tacticsRng.chance(chance) }; ai.noticed.set(s, seen); }
    if (!seen.take || game.time - seen.t < ai.sight.react * 0.6) continue;
    best = { s, ox, oy }; bestT = t;
  }
  if (!best) return null;
  const sp = Math.hypot(best.s.vx, best.s.vy);
  const nx = -best.s.vy / sp, ny = best.s.vx / sp;
  let side = nx * best.ox + ny * best.oy;
  side = Math.abs(side) > 2 ? Math.sign(side) : ai.strafe;
  if (wallAhead(b, game.map, nx * side, ny * side)) side = -side;
  if (wallAhead(b, game.map, nx * side, ny * side)) return null;
  return { x: nx * side, y: ny * side };
}

/** Движение с простым обходом препятствий: упёрся — идём вбок. */
function steer(b, game, ai, dt) {
  let mx = ai.move.x, my = ai.move.y;
  if (ai.avoidT > 0) { mx = ai.avoidX; my = ai.avoidY; }
  const dodge = dodgeDir(b, game, ai);
  if (dodge) {
    const n = normalize(mx * 0.3 + dodge.x, my * 0.3 + dodge.y);
    mx = n.x; my = n.y;
  }

  b.moveX = mx; b.moveY = my;

  ai.stuckT += dt;
  if (ai.stuckT >= 0.35) {
    const moved = dist(b.x, b.y, ai.lastX, ai.lastY);
    const wanted = Math.abs(mx) + Math.abs(my) > 0.05;
    /* Разворот тоже почти не сдвигает бойца с места — с инерцией он проходит
       через полную остановку. Без этой проверки бот принимал бы каждый свой
       разворот за упёртую стену и уходил вбок на ровном месте. */
    const turning = mx * b.mvx + my * b.mvy < 0;
    const rubbing = wanted && !turning && moved < 7;
    /* Сколько бот топчется подряд. Пока счётчик мал, хватает шага вбок;
       когда он перевалит за порог, реактивное правило признаётся проигравшим
       и за дорогу берётся поле расстояний (см. decide). */
    ai.rubT = rubbing ? ai.rubT + ai.stuckT : 0;
    if (rubbing && ai.avoidT <= 0) {
      /* Сторону выбираем от того, куда бот СОБИРАЛСЯ идти, а не от того,
         куда его увёл прошлый шаг вбок. Иначе отсчёт идёт от уже кривого
         направления, и бот принимается мерить перпендикуляр к перпендикуляру:
         в записи это выглядело как метание влево-вправо у одной и той же
         стены по восемьдесят секунд. */
      const s = freeSide(b, game.map, ai.move.x, ai.move.y);
      ai.avoidX = -ai.move.y * s; ai.avoidY = ai.move.x * s;
      ai.avoidT = 0.55;
    }
    ai.stuckT = 0;
    ai.lastX = b.x; ai.lastY = b.y;
  }
}

/* На сколько вперёд смотрит упёршийся боец, выбирая, в какую сторону сходить.
   Полтора корпуса: ближе — ещё не видно, свободна ли сторона, дальше — уже
   не про тот угол, о который он трётся. */
const PROBE = 60;

/**
 * В какую сторону сходить, упёршись: +1 или -1 поперёк хода.
 *
 * Раньше сторона бралась монеткой, и в половине случаев боец полсекунды
 * полз вдоль стены в тупик, разворачивался и снова тянул монетку. На П-образном
 * блоке это давало до двух с половиной секунд тёрки подряд. Теперь обе стороны
 * сперва прощупываются корпусом; монетка остаётся на случай, когда свободны
 * обе или ни одной, — там она и правда ничего не решает.
 */
/** Упрётся ли корпус, если шагнуть в эту сторону. */
const wallAhead = (b, map, mx, my) => circleBlocked(map, b.x + mx * PROBE, b.y + my * PROBE, b.r);

function freeSide(b, map, mx, my) {
  let open = 0;
  for (const s of [1, -1]) {
    const x = b.x + (-my * s) * PROBE, y = b.y + (mx * s) * PROBE;
    if (!circleBlocked(map, x, y, b.r)) open += s;
  }
  return open || (b.bot.rng.chance(0.5) ? 1 : -1);
}

/* ---------------------------------------------------------- укрытие */

/* Насколько дальше дальности бот уже стреляет по врагу в бою. Пуля до него
   не долетит, но человек так и делает: первый выстрел по появившемуся
   врагу уходит, когда до того ещё на десять процентов дальше, чем достаёт
   ствол, — предупредительный, чтобы враг не шёл в лоб. В записях из комнат
   реакция человека на перестрелку была секунда, бота — две с половиной, и
   почти всё это время (85%) враг был в кадре, но чуть дальше 0.95 дальности.
   Стенд: 50% → 53–54% при 1.05–1.5, дальше выигрыша нет; взята середина. */
const WARN_REACH = 1.15;
/* Сколько секунд после потери врага из виду стреляющий пулями стреляет туда, где
   его видели (бросающий бомбы — BLIND_MEM). Человек так и играет: враг нырнул
   в куст или за угол — очередь по месту. Дольше полусекунды это уже гадание
   впустую: стенд при 0.9 с проигрывал (49%), при 0.5 — нет (54%). */
const SNAP_MEM = 0.5;
const BLIND_MEM = 1.8;    // дольше этого догадка о месте врага не стоит патрона
const COVER_R = 320;      // дальше бот за укрытием не побежит — не добежит

/**
 * Простреливают ли куст, в котором он сидит. Заросли прячут, но не защищают:
 * если по нему прилетает, значит про него знают, и листва больше не работает.
 */
/** «за стену» / «в куст» — куда идёт. */
const coverTo = (c) => (c.kind === 'стена' ? 'за стену' : 'в куст');
/** «за стеной» / «в кусте» — где сидит. */
const coverIn = (c) => (c.kind === 'стена' ? 'за стеной' : 'в кусте');

function blown(b, ai) {
  return b.inBush && (b.combatT < 1.0 || b.exposeT > 0);
}

/** Пересчитать укрытие — но не чаще, чем раз в полсекунды: перебор дорогой. */
function takeCover(b, game, ai, wallOnly, force = false) {
  if (!force && ai.coverT > 0 && ai.cover) return;
  ai.coverT = ai.rng.rnd(0.4, 0.8);
  ai.cover = findCover(b, game, ai, wallOnly);
}

/**
 * Место, куда уйти с линии огня.
 *
 * Считается по двум разным вещам, и это важно различать:
 * **стена** — настоящее укрытие, за ней не достанут; **куст** — только
 * невидимость, и работает она, пока про тебя не знают и пока никто не подошёл
 * вплотную. Стена всегда предпочтительнее, а насколько бот вообще готов
 * довериться кусту — вопрос характера (coverSense).
 */
function findCover(b, game, ai, wallOnly) {
  const map = game.map, ts = map.ts;
  const threats = threatPoints(b, game);
  if (!threats.length) {
    const bush = nearestBush(map, b, 260);
    return bush ? { x: bush.x, y: bush.y, kind: 'куст' } : null;
  }

  const c = Math.ceil(COVER_R / ts);
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestScore = -Infinity;

  for (let cy = cy0 - c; cy <= cy0 + c; cy++) {
    for (let cx = cx0 - c; cx <= cx0 + c; cx++) {
      const tile = map.get(cx, cy);
      if (tile !== T.FLOOR && tile !== T.BUSH) continue;
      const p = map.center(cx, cy);
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd > COVER_R) continue;

      let near = Infinity, exposed = false;
      for (const th of threats) {
        near = Math.min(near, dist(th.x, th.y, p.x, p.y));
        if (!exposed && lineOfSight(map, th.x, th.y, p.x, p.y)) exposed = true;
      }

      let score, kind;
      if (!exposed) {
        score = 300; kind = 'стена';
      } else if (tile === T.BUSH && !wallOnly && near > BUSH_SIGHT + 70) {
        score = 300 * ai.coverSense; kind = 'куст';
      } else {
        continue;
      }
      score += Math.min(near, 460) * 0.30 - dd * 0.55;
      if (score > bestScore) { bestScore = score; best = { x: p.x, y: p.y, kind }; }
    }
  }
  return best;
}

const LANE = 10;           // полуширина коридора выстрела: пуля не точка

/**
 * Пройдёт ли выстрел: чистая линия по центру и по обоим краям коридора.
 * Одной центральной линии мало — цель, наполовину вышедшая из-за угла, уже
 * «на линии», а пуля ещё цепляет угол.
 */
function shotClear(map, b, o) {
  const dx = o.x - b.x, dy = o.y - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d * LANE, ny = dx / d * LANE;
  return lineOfSight(map, b.x, b.y, o.x, o.y) &&
    lineOfSight(map, b.x + nx, b.y + ny, o.x + nx, o.y + ny) &&
    lineOfSight(map, b.x - nx, b.y - ny, o.x - nx, o.y - ny);
}

/** Достаёт ли o до b своей атакой: навесу стена не мешает, пуле мешает. */
const reachable = (map, o, b) => !!o.hero.blindFire || lineOfSight(map, o.x, o.y, b.x, b.y);

const POST_R = 4;          // в тайлах: дальше позицию для броска не ищет — бой идёт сейчас

/* Бой из-за угла — у тех, кто бьёт хотя бы на пять тайлов: ближнему углы
   не помогают, ему надо дойти. Град свои места ищет сам (lobPost). */
const CORNER_RANGE = 240;
/* Сколько патронов бот копит за углом, прежде чем выглянуть снова. Два —
   это выстрел и запасной на промах; полный магазин ждать — отдать темп. */
const RELOAD_TO = 2;
/* Угол держат, пока враг ближе своей дальности с этим запасом — то есть достаёт. */
const CORNER_THREAT = 1.1;
/* На сколько бот отходит от точки у угла, покачиваясь, прежде чем вернуться. */
const ANGLE_SWAY = 40;
/* До какой доли дальности сближается с пустым противником. */
const DRY_PUSH = 0.65;
/* Дальше этого без патронов за стену не бегут — дольше бежать, чем перезаряжаться. */
const KITE_COVER = 3;
const LOB_R = 6;           // в тайлах: как далеко Град ищет стену для броска
const LOB_WAIT = 6;        // с: сколько он ждёт врага за стеной или у стены, прежде чем идти к нему
const LOB_HOLD = 1.1;      // доля дальности: за стеной и в пределах — Град стоит и бросает      // в тайлах
/* Как далеко от угла ищется клетка, куда нырнуть: два шага — ещё «за углом». */
const DUCK_R = 2;
const DUCK_COST = 2;
/* Запас укрытия: враг может шагнуть вбок на полтайла, а бот стоит не точно
   в центре клетки — он останавливается в 14 px от неё. */
const COVER_STEPS = [0, -30, 30];
const COVER_BODY = HIT_R + 14;
/* Ближе этого к своему место занято, и сам бот от него отходит: двоих
   рядом накрывает одна очередь и один супер по площади. */
const SPREAD = 90;
const SPREADS = new Set(['fight', 'push', 'hunt', 'roam', 'kite']);

/**
 * Угол, из-за которого можно драться: клетка, откуда выстрел до врага
 * долетает на рабочей дистанции, а в шаге от неё — клетка, которую ни один
 * видимый враг не простреливает. Первая — где стоять с патронами, вторая —
 * куда шагнуть без них. Ближайшая к боту в POST_R тайлах, в прямом шаге.
 *
 * Перебор недешёвый, поэтому ответ держится полсекунды, пока цель та же.
 */
function anglePost(b, game, ai, foe, want) {
  if (ai.angleT > 0 && ai.angle?.foe === foe) return ai.angle.spot;
  ai.angleT = ai.tacticsRng.rnd(0.35, 0.6);
  const map = game.map, ts = map.ts, range = b.hero.stats.range;
  const threats = threatPoints(b, game);
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - POST_R; cy <= cy0 + POST_R; cy++) {
    for (let cx = cx0 - POST_R; cx <= cx0 + POST_R; cx++) {
      if (map.get(cx, cy) !== T.FLOOR) continue;
      const p = map.center(cx, cy);
      const df = dist(foe.x, foe.y, p.x, p.y);
      if (df > range * 0.9 || df < want * 0.7) continue;
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd >= bestD || crowded(b, game, p)) continue;
      if (!walkClear(map, b.x, b.y, p.x, p.y) || !shotClear(map, p, foe)) continue;
      const duck = duckNear(b, game, p, threats);
      if (!duck) continue;
      /* Дорога до укрытия идёт в открытую и с пустым магазином, поэтому
         она стоит дороже дороги до угла: край стены лучше дальнего угла. */
      const score = dd + dist(p.x, p.y, duck.x, duck.y) * DUCK_COST;
      if (score >= bestD) continue;
      best = { x: p.x, y: p.y, duck }; bestD = score;
    }
  }
  ai.angle = { foe, spot: best };
  return best;
}

/**
 * Ближайшая к точке p клетка в DUCK_R шагах, которую не простреливает ни
 * одна из угроз. Одной соседней мало: с запасом на шаг врага в сторону
 * (covered) соседняя клетка закрыта редко, и угол не находился вовсе.
 */
function duckNear(b, game, p, threats) {
  const map = game.map, ts = map.ts;
  const cx0 = Math.floor(p.x / ts), cy0 = Math.floor(p.y / ts);
  let best = null, bestD = Infinity;
  for (let oy = -DUCK_R; oy <= DUCK_R; oy++) {
    for (let ox = -DUCK_R; ox <= DUCK_R; ox++) {
      if (!ox && !oy) continue;
      const t = map.get(cx0 + ox, cy0 + oy);
      if (t !== T.FLOOR && t !== T.BUSH) continue;
      const q = map.center(cx0 + ox, cy0 + oy);
      const dq = dist(p.x, p.y, q.x, q.y);
      if (dq >= bestD || crowded(b, game, q)) continue;
      if (!walkClear(map, p.x, p.y, q.x, q.y) || !covered(map, threats, q)) continue;
      best = q; bestD = dq;
    }
  }
  return best;
}

/** Ближайшая клетка в r тайлах, которую не простреливает ни одна из угроз. */
function coverNear(b, game, threats, r) {
  if (!threats.length) return null;
  const map = game.map;
  const ts = map.ts;
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - r; cy <= cy0 + r; cy++) {
    for (let cx = cx0 - r; cx <= cx0 + r; cx++) {
      const t = map.get(cx, cy);
      if (t !== T.FLOOR && t !== T.BUSH) continue;
      const q = map.center(cx, cy);
      const dd = dist(b.x, b.y, q.x, q.y);
      if (dd >= bestD || dd > r * ts || crowded(b, game, q) || !covered(map, threats, q)) continue;
      best = q; bestD = dd;
    }
  }
  return best;
}

/**
 * Закрыта ли точка от всех угроз — с запасом на корпус. Одной линии в центр
 * мало: клетка, спрятанная ровно по центру, прячет бойца, только пока он
 * стоит в нём до пикселя, а шаг в сторону — и плечо уже на линии. Первая
 * версия угла так и сидела «за стеной» на виду у стрелка в 96% кадров
 * перезарядки. Запаса на один корпус тоже оказалось мало: бот вставал за
 * самый край стены, и живому игроку хватало шагнуть вбок, чтобы достать
 * его снова. Поэтому линии проверяются и от точек, куда враг дойдёт за
 * полшага в обе стороны.
 */
function covered(map, threats, q) {
  for (const th of threats) {
    const dx = q.x - th.x, dy = q.y - th.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = -dy / d, uy = dx / d;
    for (const sx of COVER_STEPS) {
      const ox = th.x + ux * sx, oy = th.y + uy * sx;
      if (lineOfSight(map, ox, oy, q.x, q.y) ||
          lineOfSight(map, ox, oy, q.x + ux * COVER_BODY, q.y + uy * COVER_BODY) ||
          lineOfSight(map, ox, oy, q.x - ux * COVER_BODY, q.y - uy * COVER_BODY)) return false;
    }
  }
  return true;
}

/** Есть ли свои у точки: стоит там кто-то или уже туда идёт. */
function crowded(b, game, p) {
  for (const o of game.brawlers) {
    if (o === b || !o.alive || o.team == null || o.team !== b.team) continue;
    if (dist(o.x, o.y, p.x, p.y) < SPREAD) return true;
    const g = o.bot?.goal;
    if (g && dist(g.x, g.y, p.x, p.y) < SPREAD) return true;
  }
  return false;
}

/** Куда шагнуть, чтобы разойтись со своими, стоящими ближе SPREAD. */
function allySpread(b, game) {
  let x = 0, y = 0;
  for (const o of game.brawlers) {
    if (o === b || !o.alive || o.team == null || o.team !== b.team) continue;
    const dx = b.x - o.x, dy = b.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d >= SPREAD || d < 1) continue;
    const k = (1 - d / SPREAD) * 1.5;
    x += dx / d * k; y += dy / d * k;
  }
  return { x, y };
}

/**
 * Место для Града: стена закрывает его от врага, а бросок до врага достаёт.
 * Ближайшее такое в нескольких тайлах и в прямом шаге; нет — null, и он
 * дерётся открыто.
 */
function lobPost(b, map, foe, range) {
  const ts = map.ts;
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - LOB_R; cy <= cy0 + LOB_R; cy++) {
    for (let cx = cx0 - LOB_R; cx <= cx0 + LOB_R; cx++) {
      if (map.get(cx, cy) !== T.FLOOR) continue;
      const p = map.center(cx, cy);
      const df = dist(foe.x, foe.y, p.x, p.y);
      // не в упор: вплотную к врагу стена его уже не спасает
      if (df > range * 0.9 || df < range * 0.4) continue;
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd >= bestD) continue;
      if (lineOfSight(map, foe.x, foe.y, p.x, p.y)) continue;
      // в бою обход не ищут (см. TRAVEL): годится только то, куда дойти напрямую
      if (!walkClear(map, b.x, b.y, p.x, p.y)) continue;
      best = { x: p.x, y: p.y }; bestD = dd;
    }
  }
  return best;
}

/**
 * Ближайшая клетка у стены в LOB_R тайлах: не укрытие от врага, а хотя бы
 * бок под стеной — с двух сторон уже не достанут, и отойти за неё шаг.
 */
function wallHug(b, map) {
  const ts = map.ts;
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - LOB_R; cy <= cy0 + LOB_R; cy++) {
    for (let cx = cx0 - LOB_R; cx <= cx0 + LOB_R; cx++) {
      if (map.get(cx, cy) !== T.FLOOR) continue;
      if (map.get(cx + 1, cy) !== T.WALL && map.get(cx - 1, cy) !== T.WALL &&
          map.get(cx, cy + 1) !== T.WALL && map.get(cx, cy - 1) !== T.WALL) continue;
      const p = map.center(cx, cy);
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd < bestD) { best = p; bestD = dd; }
    }
  }
  return bestD < 12 ? null : best;      // уже у стены — идти некуда
}

/** Точка, до которой можно дойти прямым шагом, иначе null: в бою обход не ищут. */
const walkable = (p, b, map) => (p && walkClear(map, b.x, b.y, p.x, p.y) ? p : null);

/** Внутри ли привязи: круга, за который преимущество не гонит. */
const inHold = (b, h) => (b.x - h.x) ** 2 + (b.y - h.y) ** 2 <= h.r * h.r;

/**
 * Позиция у стены для бойца с преимуществом: пол, к которому примыкает стена,
 * в круге привязи, с прямым выстрелом во врага и на рабочей дистанции.
 * Ближайшая из найденных; нет такой — null, и он дерётся как обычно.
 */
function wallPost(b, map, foe, want, hold) {
  const ts = map.ts;
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = Infinity;
  for (let cy = cy0 - POST_R; cy <= cy0 + POST_R; cy++) {
    for (let cx = cx0 - POST_R; cx <= cx0 + POST_R; cx++) {
      if (map.get(cx, cy) !== T.FLOOR) continue;
      if (map.get(cx + 1, cy) !== T.WALL && map.get(cx - 1, cy) !== T.WALL &&
          map.get(cx, cy + 1) !== T.WALL && map.get(cx, cy - 1) !== T.WALL) continue;
      const p = map.center(cx, cy);
      if (!inHold(p, hold)) continue;
      const df = dist(foe.x, foe.y, p.x, p.y);
      if (df > want * 1.15 || df < want * 0.55) continue;
      const dd = dist(b.x, b.y, p.x, p.y);
      if (dd >= bestD) continue;
      if (!shotClear(map, p, foe) || !walkClear(map, b.x, b.y, p.x, p.y)) continue;
      best = { x: p.x, y: p.y }; bestD = dd;
    }
  }
  return best;
}

/** Откуда по нему могут стрелять: все, кого видит, плюс место пропавшей цели. */
function threatPoints(b, game) {
  const out = [];
  for (const o of game.brawlers) {
    if (o === b || !o.alive) continue;
    if (o.team != null && o.team === b.team) continue;
    if (canSee(b, o, game.map)) out.push({ x: o.x, y: o.y });
  }
  const s = b.bot.sight;
  if (!out.length && s.target && s.lostT < s.memory) out.push({ x: s.lastX, y: s.lastY });
  return out;
}

/* ------------------------------------------------------------ мелочи */

/** Ближайшее место, с которого стоит уйти: лежащая бомба или чужое поле. */
function findDanger(b, game) {
  let best = null, bestD = 150;
  for (const o of game.orbs) {
    if (!o.landed || (o.owner && o.owner.team != null && o.owner.team === b.team)) continue;
    const d = dist(b.x, b.y, o.x, o.y);
    if (d < bestD) { bestD = d; best = { x: o.x, y: o.y, kind: 'бомба' }; }
  }
  for (const z of game.zones) {
    if (z.friendly || (z.owner && z.owner.team != null && z.owner.team === b.team)) continue;
    const d = dist(b.x, b.y, z.x, z.y);
    if (d < z.r + 20 && d < bestD) { bestD = d; best = { x: z.x, y: z.y, kind: 'поле' }; }
  }
  return best;
}

/** Куда отходить, чтобы разойтись со всеми, кого видно. */
function awayFromFoes(b, game) {
  let x = 0, y = 0;
  for (const o of game.brawlers) {
    if (o.team != null && o.team === b.team) continue;
    if (!canSee(b, o, game.map)) continue;
    const d = Math.max(40, dist(b.x, b.y, o.x, o.y));
    x += (b.x - o.x) / d; y += (b.y - o.y) / d;
  }
  return normalize(x, y);
}

/** Ближайший куст в радиусе — куда отсидеться. */
function nearestBush(map, b, radius) {
  const ts = map.ts;
  const c = Math.ceil(radius / ts);
  const cx0 = Math.floor(b.x / ts), cy0 = Math.floor(b.y / ts);
  let best = null, bestD = radius * radius;
  for (let cy = cy0 - c; cy <= cy0 + c; cy++) {
    for (let cx = cx0 - c; cx <= cx0 + c; cx++) {
      if (map.get(cx, cy) !== T.BUSH) continue;
      const p = map.center(cx, cy);
      const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2;
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best;
}

/** Ближайший ящик — цель режима «столкновение». Хрупкое не в счёт: в нём нет куба. */
export function nearestCrate(b, map) {
  let best = null, bestD = Infinity;
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      if (map.get(cx, cy) !== T.CRATE || map.brittle(cx, cy)) continue;
      const p = map.center(cx, cy);
      const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2;
      if (d < bestD) { bestD = d; best = { cx, cy, x: p.x, y: p.y }; }
    }
  }
  return best;
}
