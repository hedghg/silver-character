/**
 * Сетевой матч на стороне клиента: зеркало мира, которое живёт снимками
 * сервера, и ввод, который уходит на сервер (четвёртый и пятый этапы,
 * docs/plans/network.md).
 *
 * Зеркало — обычный `Game` того же режима на той же карте. Его `update`
 * не зовётся: бой считает сервер, а здесь только рисуют, звучат и шлют
 * руки. Поэтому рисовальщик, HUD и экран результата работают с ним как
 * с обычным матчем и о сети не знают.
 *
 * Одно исключение — ноги своего бойца. Ждать сервера с ними — значит
 * отставать на пинг: при 120 мс боец трогается заметно позже клавиши.
 * Поэтому свой боец ходит сразу, тем же шагом, что и на сервере
 * (`walkBrawler`), а снимок его только поправляет: на своё место из
 * снимка переигрываются кадры, которые сервер ещё не учёл. Рывок и прыжок —
 * тоже ноги: свой боец проходит их сам тем же `updateDash`/`updateJump`.
 * Второе — своя атака и супер: снаряды вылетают сразу, призраками, а сервер
 * их подтверждает (net/shots.js). Урон, толчки — только с сервера.
 *
 * Снимки из сети идут через буфер (`hear`): интернет приносит их неровно —
 * то пачкой, то с дыркой, — и чужие бойцы, показанные в миг прихода,
 * дёргались бы на каждой неровности. Буфер показывает мир чуть в прошлом,
 * на своих часах, ровно по снимку в 1/30 секунды, и держит запас на
 * столько, насколько неровна связь именно сейчас.
 */
import { Game } from '@as/game.js';
import { applyWorld, patch } from '@as/net/snapshot.js';
import { playEvents } from '@as/net/events.js';
import { readIntent } from '@as/core/intent.js';
import { walkBrawler, faceBrawler, walksFreely, updateDash, updateJump } from '@as/entities/brawler.js';
import { lerp } from '@as/core/math.js';
import { circleBlocked } from '@as/world/collision.js';
import { T } from '@as/world/tilemap.js';
import { Sfx } from '@as/core/audio.js';
import { PIN_SHOW } from '@as/render/hero.js';
import { NetLog } from '@as/net/netlog.js';
import { carried } from '@as/net/protocol.js';
import { makeShots, predictShot, flyShots, settleShots, earlyHits, owedHp, stepDash, stepJump, freshDash, sandbox, holdCrates } from '@as/net/shots.js';

/* Снимок приходит каждый второй шаг сервера (server/match.js, SNAP_EVERY). */
const SNAP_STEPS = 2;
const SNAP_DT = SNAP_STEPS / 60;
const DT = 1 / 60;
/* Поправку от снимка боец проходит не рывком, а плавно: расхождение
   тает в e раз за 1/TIGHT секунды. Быстрее — видно дрожь, медленнее —
   боец долго «доплывает» после упора в чужую стену. */
const TIGHT = 12;
/* Расхождение больше этого — не ошибка предсказания, а телепорт
   (возрождение, смена раунда): туда боец переносится сразу. */
const JUMP = 96;
/*
 * Неучтённых кадров больше LAG_MAX (полторы секунды) — связь такая, что
 * угадывать свой ход вперёд уже вредно: каждая поправка — десятки пикселей.
 * Боец тогда идёт по снимкам, как под толчком, а на экране — «слабая связь»;
 * угадывание возвращается, когда неучтённых снова меньше LAG_OK. История
 * при этом не обрезается: переиграть её придётся целиком, а обрезанная
 * давала то самое — в бою с 11 секундами тишины (журнал 24.09) предел 90
 * кадров стоил 26 поправок и 14 телепортов за 10 секунд. KEEP — только
 * чтобы долгая потеря связи не копила память без конца.
 */
const LAG_MAX = 90;
const LAG_OK = 45;
const KEEP = 600;
/* Поправка больше этого — событие в журнал сети: столько видно глазом. */
const LOG_FIX = 6;
/* Боец сдвинулся между снимками дальше этого — это телепорт (возрождение,
   смена раунда), и через пол-карты он не проплывает. */
const TELEPORT = 160;
/*
 * Чужие бойцы в дырке между снимками. Буфер пустеет, часы показа уходят
 * дальше последнего снимка, и без этого все чужие замирают до следующего.
 * У игрока из журнала 27.09 так было 28–36 раз за бой: дырки по 110–135 мс
 * приходят раз в пару секунд, а запас буфера к этому времени сходит
 * до 75–100. Поэтому в дырке клиент ведёт их дальше по последней скорости,
 * не дольше COAST шагов и не в стену, а когда снимок придёт, разница между
 * угаданным и настоящим тает так же, как поправка своего бойца (`drift`).
 * Это только рисование: мир, попадания и видимость — по снимкам, как были.
 */
const COAST = 6;             // 100 мс
/*
 * Буфер снимков. Время в нём — в шагах сервера (1/60 с). Смещение прихода
 * снимка (часы клиента минус номер шага) у самого быстрого снимка — чистая
 * дорога, у остальных к ней прибавлена неровность. Мир показывается
 * с запасом на неровность (95-я доля за последние секунды) плюс MARGIN:
 * меньше — чужие бойцы замирают, ожидая опоздавший снимок, больше — всё,
 * кроме своих ног, видно позже.
 *
 * Одной 95-й доли мало: дырка в 180 мс раз в пару секунд — это пара
 * снимков из сотни, и доля её не видит. У B из журнала 24.09 чужие бойцы
 * из-за этого замирали раз в две секунды. Поэтому запас ещё и помнит
 * самое позднее опоздание (`peak`): поднимается до него сразу, а опускается
 * на HOLD_FALL шагов в секунду — дырка в 200 мс забывается за десять
 * секунд. Связь с редкими дырками так и живёт с запасом на дырку, а после
 * одиночного всплеска запас сам сходит обратно.
 */
const TICK_MS = 1000 / 60;
const ARRIVALS = 120;          // снимков в окне оценки — четыре секунды
const MARGIN = 1.5;
const HOLD_FALL = 1.2;         // шагов запаса в секунду
const DELAY_MAX = 12;          // 200 мс: дальше лучше замереть, чем отстать
/* Часы показа догоняют нужный запас плавно, не быстрее ±10% хода —
   ускорение на глаз не видно, прыжок был бы. Разошлись больше чем на
   RESYNC шагов (вкладка спала) — переставляются сразу. */
const DRIFT = 0.1;
const RESYNC = 30;
/*
 * Снимков к показу за раз больше этого — вкладка спала или связь стояла,
 * и пришла пачка. Показывать каждый — это полный разбор мира и переигровка
 * своего хода на каждый: после паузы их сотни, и страница фризила по
 * четверть секунды несколько раз подряд (журнал 24.09). Такие снимки только
 * прикладываются друг к другу, а показывается последний. Их эффекты не
 * играются — того, чего человек не видел, играть незачем, — но подтверждения
 * своих выстрелов и попаданий из них учитываются.
 */
const FLOOD = 6;
/*
 * Номер кадра идёт по времени, а не по тикам. Свёрнутая вкладка тиков не
 * делает, фриз теряет всё сверх четверти секунды (core/loop.js), и счёт
 * кадров отставал бы от мира на всю паузу. Сервер ставит кадр n в шаг
 * n + запас (server/match.js): отставшие номера для него — «кадры вдруг идут
 * на пять секунд дольше», и к новому расписанию он полз по три шага в
 * секунду — полторы минуты без запаса, по 12 пропусков и догонов в секунду
 * до конца боя (журнал 24.09). Поэтому номер перескакивает ровно на столько
 * шагов, сколько выбросил цикл (`lost`): для сервера это просто кадры,
 * которых не было. Угадывать потерю по часам нельзя: цикл после фриза
 * догоняет по пять шагов за кадр, и такой догон часы приняли бы за потерю.
 */
const PAUSED = 30;   // перескок длиннее — событие в журнал
const now = () => performance.now();
/* Поля своего бойца, которые решают руки, а не сервер: куда смотрит
   прицел и идёт ли боец. Снимок привозит их с опозданием на пинг, и
   прицел дёргался бы назад, — поэтому после снимка они остаются свои. */
/* Выбывший из столкновения становится зрителем через столько же,
   через сколько у себя кончается матч (modes/showdown.js, checkEnd): смерть
   успевает доиграть, и только потом камера уходит к другим. */
const OUT_DELAY = 1.1;
const HANDS = ['aim', 'aimDist', 'aiming', 'superAiming', 'superPrimed', 'facing', 'moveX', 'moveY', 'walkT', 'moving'];

/**
 * `go` — сообщение о начале боя: режим, зерно и номер своего бойца.
 * `map` — рабочая копия той же встроенной карты, что у сервера.
 * `send(msg)` — отправка на сервер. `live()` — есть ли связь: без неё
 * мир стоит на последнем снимке, а свой боец не уходит от него вперёд.
 * `benched()` — сервер отдал бойца боту за бездействие (protocol.js, AFK):
 * ввод не шлётся, свой боец идёт по снимкам, пока человек не вернётся.
 * `lost()` — сколько шагов выбросил игровой цикл (core/loop.js): на столько
 * перескакивают номера кадров.
 * `ping(c)` — послать серверу `ping` с меткой `c`; ответ `pong` отдаётся
 * в `game.pong`. Шлётся раз в секунду из тика боя, а не таймером: кончился
 * бой — кончился и замер. Без `ping` пинг не меряется (проверки).
 */
export function makeNetGame({ go, map, input, cam, send, live = () => true, benched = () => false, lost = () => 0, clock = now, ping = null }) {
  const game = new Game({ map, input, cam, mode: go.mode, seed: go.seed });
  /* До первого снимка рисовать нечего. Отсчёт перед боем тоже приходит
     снимком, так что «приготовься» у всех начинается одновременно. */
  game.net = {
    seat: go.seat,
    last: null,          // прошлый показанный снимок
    ahead: null,         // последний пришедший снимок: к нему прикладывается разница (hear)
    hurt: new Map(),     // номер бойца → шаг сервера, до которого его здоровье — из ahead (hurtAhead)
    age: 0,              // сколько секунд назад пришёл последний снимок
    ready: false,
    n: 0,                // номер последнего отправленного кадра: шаги по часам (PAUSED)
    lost: Math.floor(lost()),   // выброшенные циклом шаги, уже учтённые в номере
    ack: 0,              // номер последнего кадра, который учёл сервер
    behind: 0,           // на сколько шагов кадры после ack могут прожиться раньше (server/match.js, behindOf)
    still: 0,            // шагов после снимка, которые мир ещё стоит (stillSteps)
    sent: [],            // отправленные и ещё не учтённые: {n, mx, my, dash}
    walking: false,      // свой боец сейчас ходит сам, а не по снимкам
    off: { x: 0, y: 0 }, // поправка, которую боец ещё не прошёл
    drift: new Map(),    // номер чужого бойца → непройденная разница после дырки (coast)
    hands: { superCancelled: false },   // память ввода между тиками (Game.steer)
    tickAlpha: 0,        // доля шага клиента — рисовальщик ставит перед кадром
    result: null,        // свой итог матча, снятый в миг его конца
    outT: -1,            // до перехода в зрители (выбыл из битвы); 0 — уже перешёл
    watching: false,     // выбыл и смотрит бой дальше, пока тот идёт без него
    watch: null,         // id бойца, за которым идёт камера зрителя
    left: false,         // зритель ушёл к итогу, не дожидаясь конца боя
    heard: false,        // звук итога уже сыгран: при выбывании, а не в конце боя
    stalled: false,      // связь оборвалась, идёт переподключение (net/link.js)
    benched: false,      // бойца ведёт бот: человек отошёл (AFK)
    laggy: false,        // неучтённых кадров слишком много — свой ход не угадывается (LAG_MAX)
    shownK: 0,           // шаг сервера последнего показанного снимка
    buf: [],             // пришедшие и ещё не показанные снимки (hear)
    play: null,          // часы показа в шагах сервера; null — снимки без буфера
    arrivals: [],        // смещения прихода снимков, окно ARRIVALS
    delay: MARGIN,       // запас буфера, шагов
    base: null,          // смещение прихода самого быстрого снимка в окне
    peak: 0,             // самое позднее опоздание снимка, медленно забываемое (HOLD_FALL)
    heardAt: 0,          // когда пришёл прошлый снимок, мс — для журнала
    pingT: 0,            // секунд до следующего пинга
    dry: false,          // буфер пуст, и мир стоит на последнем снимке
    shots: makeShots(),  // предсказанные выстрелы и их пули-призраки
    carry: null,         // клик, ещё ждущий выстрела: {release, left}
    land: null,          // что случится при посадке своего прыжка: в снимке функций нет
    pins: new Map(),     // номер бойца → {srv, at}: его пин по часам сервера и по своим (restampPins)
    myPin: null,         // свой пин, показанный сразу и ещё не вернувшийся снимком: {id, at}
  };

  /**
   * Снимок и события того же шага. Разница прикладывается к прошлому
   * снимку; сокет не теряет и не переставляет сообщения, так что прошлый
   * у клиента тот же, от которого считал сервер.
   */
  game.receive = (msg) => {
    const net = game.net;
    const snap = msg.snap ?? msg.full ?? patch(net.last, msg.d ?? undefined);
    net.last = snap;
    /* Мимо hear (проверки кладут снимки прямо сюда) пришедший и есть показанный. */
    if (!msg.snap) net.ahead = snap;
    if (typeof msg.a === 'number') net.ack = msg.a;
    net.behind = msg.b || 0;
    const wasOver = !!game.finished;
    const before = mySide(game);
    const was = net.ready ? places(game) : null;
    const coasted = net.ready && overrun(net) > 0 ? game.brawlers.map((b, i) => coast(game, i)) : null;
    applyWorld(game, holdCrates(game, snap, clock()));
    hurtAhead(game, msg.k);
    owedHp(game, clock());
    net.still = stillSteps(game);
    seeAsMe(game);
    restampPins(game, clock() / 1000);
    ownResult(game);
    stretch(game, was);
    reconcile(game, before);
    playEvents(game, settleShots(game, msg.ev, msg.a, clock()));
    net.age = 0;
    net.ready = true;
    if (typeof msg.k === 'number') net.shownK = msg.k;
    if (coasted) settleDrift(game, coasted);
    /* Итог матча озвучивает экран: в мире сервера этот звук сыграл бы
       только его `player`, а победа у каждого своя. */
    if (!wasOver && game.finished) {
      announce(game);
      NetLog.end(game.finished);
    }
  };

  /** Ответ на свой `ping`: время туда и обратно — в журнал. */
  game.pong = (msg) => {
    if (typeof msg.c === 'number') NetLog.ping(clock() - msg.c);
  };

  /**
   * Снимок из сети — в буфер; показывается он в `update`, когда до него
   * дойдут часы показа. Здесь только то, что зависит от мига прихода:
   * отклик своего ввода и неровность связи. `size` — длина сообщения
   * в символах, для журнала: упираемся ли в канал.
   */
  game.hear = (msg, size = 0) => {
    const net = game.net;
    const at = clock();
    if (net.heardAt) NetLog.snap(at - net.heardAt, size);
    net.heardAt = at;
    if (msg.s) NetLog.server(msg.s);
    if (typeof msg.a === 'number') {
      const mine = net.sent.find((x) => x.n === msg.a);
      if (mine?.at != null) { NetLog.rtt(at - mine.at); mine.at = null; }
    }
    const off = at / TICK_MS - msg.k;
    net.arrivals.push(off);
    if (net.arrivals.length > ARRIVALS) net.arrivals.shift();
    /* Здесь, а не в playOut: после дырки снимки приходят пачкой, и самый
       опоздавший — первый в ней, а не последний. */
    if (net.base != null) net.peak = Math.max(net.peak, off - net.base);
    /* Разница прикладывается в миг прихода, а не показа: здоровье задетых
       своим ударом нужно из последнего пришедшего снимка (hurtAhead). */
    const snap = msg.full ?? patch(net.ahead, msg.d ?? undefined);
    net.ahead = snap;
    let ev = msg.ev;
    if (net.ready && ev?.length) {
      const early = earlyHits(game, ev, at);
      ev = early.rest;
      playEvents(game, early.now);
      for (const i of early.hurt) net.hurt.set(i, msg.k);
      /* Полоска — вместе с цифрой, а не со следующим показанным снимком. */
      if (early.hurt.length) hurtAhead(game, net.shownK);
    }
    msg = { ...msg, snap, ev };
    /* Первый снимок — сразу: до него рисовать нечего, и с него часы показа
       начинают идти. */
    if (net.play == null) {
      net.play = msg.k;
      game.receive(msg);
      return;
    }
    net.buf.push(msg);
  };

  /**
   * Тик клиента, 60 Гц: снять ввод, отправить, сделать свой шаг, прожить
   * эффекты. Ввод шлётся каждый тик, даже мёртвым: отпускание, сделанное
   * во время смерти, иначе выстрелило бы после возрождения — так же, как у себя.
   */
  game.update = (dt) => {
    const net = game.net;
    net.age += dt;
    NetLog.tick(dt);
    /* Чистый пинг — отдельно от `rtt`: тот смешивает дорогу с очередью
       ввода на сервере, и что из них виновато, приходилось выводить
       косвенно (журнал 24.09). Сервер отвечает на ping сразу, мимо матча. */
    if (ping && (net.pingT -= dt) <= 0) {
      net.pingT = 1;
      ping(clock());
    }
    if (net.play != null) playOut(game, dt, clock());
    const me = game.player;
    /* Без связи ходить своему бойцу незачем: сервер этих шагов не увидит,
       а вернувшись, клиент получит новое зеркало (ui/netroom.js). */
    net.stalled = !live();
    net.benched = benched();
    if (net.stalled || net.benched) net.walking = false;
    if (me && !game.finished && !net.stalled && !net.benched) {
      const f = readIntent(input, cam, me);
      const t = clock();
      const gone = Math.floor(lost()) - net.lost;
      if (gone > 0) {
        net.lost += gone;
        net.n += gone;
        if (gone > PAUSED) NetLog.event('pause', { ticks: gone });
      }
      net.n++;
      send({ t: 'in', f, n: net.n, v: viewTick(net) });
      net.sent.push({ n: net.n, mx: f.mx, my: f.my, at: t });
      if (net.sent.length > KEEP) net.sent.shift();
      const laggy = net.sent.length > (net.laggy ? LAG_OK : LAG_MAX);
      if (laggy !== net.laggy) NetLog.event(laggy ? 'laggy' : 'steady', { unacked: net.sent.length });
      net.laggy = laggy;
      /* Невыполненный клик ждёт, как у сервера (CLICK_WAIT): шлётся кадр
         как есть, а у себя клик повторяется, пока не выстрелит. */
      net.carry = carried(net.carry, f);
      const g = net.carry && f.release == null ? { ...f, release: net.carry.release } : f;
      /* Прицел и его подсветка — по тем же правилам, что у сервера: Game.steer
         только пишет поля бойца, мира не трогает. */
      game.steer(me, net.hands, g);
      faceBrawler(me);
      net.walking = feet(game, me);
      if (net.walking) {
        me.px = me.x; me.py = me.y;
        if (me.jump) stepJump(game, me, dt * pace(game), clock());
        else if (me.dash) stepDash(game, me, dt * pace(game), clock());
        else walkBrawler(me, game.map, dt * pace(game));
      }
      if (!me.jump) net.land = null;
      /* Рывок из атаки начнётся с этого кадра — его помнит кадр, чтобы
         переиграть, пока сервер кадр не учёл. */
      /* Со слабой связью своё не угадывается: выстрел ушёл бы из места,
         где бойца на сервере нет. */
      const pred = net.laggy ? null : predictShot(game, me, net.n, clock());
      if (pred?.dash) net.sent[net.sent.length - 1].dash = pred.dash;
      if (pred?.jump) {
        net.sent[net.sent.length - 1].jump = pred.jump;
        net.land = pred.jump.onLand;
      }
      if (net.carry && (pred || !me.alive || --net.carry.left <= 0)) net.carry = null;
    }
    flyShots(game, dt, clock());
    /* Выбыл раньше конца матча — дальше смотрит бой зрителем: сервер
       объявит конец, только когда в игре останется один или выбудут все
       люди, а уйти к итогу раньше можно самому (`leave`). Проигрыш звучит
       сейчас, в миг выбывания, а не минутой позже на экране итога. */
    if (net.outT > 0 && (net.outT -= dt) <= 0) {
      net.outT = 0;
      if (!game.finished) {
        net.watching = true;
        announce(game);
        seeAsMe(game);
      }
    }
    const k = Math.exp(-TIGHT * dt);
    net.off.x *= k; net.off.y *= k;
    for (const [i, d] of net.drift) {
      d.x *= k; d.y *= k;
      if (Math.abs(d.x) + Math.abs(d.y) < 0.05) net.drift.delete(i);
    }
    game.fx.update(dt);
    const lead = game.spectator || me;
    if (lead) cam.follow(lead.x, lead.y, game.map);
    Sfx.listen(cam.x, cam.y);
    const sh = game.fx.shake;
    cam.shakeX = Math.sin(game.time * 42) * sh;
    cam.shakeY = Math.cos(game.time * 37) * sh * 0.65;
  };

  /**
   * Доля пути между двумя последними показанными снимками — для рисования.
   * С буфером она идёт по часам показа, без буфера — по времени с прихода
   * снимка. Долю шага клиента сюда не прибавить: снимок показывается
   * в шаг клиента, и кадр между шагами то забегал бы за последний
   * показанный снимок, то нет, — чужие бойцы шли бы через раз.
   */
  game.netAlpha = () => {
    const net = game.net;
    if (net.play == null) return Math.min(1, net.age / SNAP_DT);
    return Math.max(0, Math.min(1, (net.play - net.shownK) / SNAP_STEPS));
  };

  /**
   * Свой пин: серверу — сообщением, над головой — сразу, не дожидаясь,
   * пока он вернётся снимком: пин — реакция, и через пинг она уже
   * не к месту. Сервер может и отказать (откат, боец уже выбыл) — тогда
   * пин просто провисит своё один раз, как и показанный.
   */
  game.net.pin = (id) => {
    const me = game.player;
    if (!me?.alive || game.finished) return false;
    const at = clock() / 1000;
    me.pin = { id, at };
    game.net.myPin = { id, at };
    send({ t: 'pin', id });
    return true;
  };

  /** Зритель уходит к своему итогу, не дожидаясь, пока доиграют остальные. */
  game.net.leave = () => {
    const net = game.net;
    if (!net.watching || game.finished) return;
    net.left = true;
    net.watching = false;
    game.finished = net.result;
  };

  /**
   * Где рисовать бойца, если не там, куда его ведёт общее сглаживание.
   * Свой боец, пока ходит сам, шагает раз в тик клиента, а не раз в снимок:
   * его доля — доля тика, и к ней прибавляется непройденная поправка.
   * Остальных — null: они текут от снимка к снимку.
   */
  game.net.place = (b) => {
    const net = game.net;
    /* Пуля-призрак летит раз в тик клиента, как и свой боец. */
    if (b.pred) return { x: lerp(b.px, b.x, net.tickAlpha), y: lerp(b.py, b.y, net.tickAlpha) };
    if (b !== game.player) {
      const i = game.brawlers.indexOf(b);
      return i < 0 ? null : coast(game, i);
    }
    /* Свой боец идёт по снимкам (рывок, толчок), но поправка от перехода
       ещё тает — иначе он прыгнул бы назад, к месту на сервере. */
    if (!net.walking && !net.off.x && !net.off.y) return null;
    const a = net.walking ? net.tickAlpha : game.netAlpha();
    return { x: lerp(b.px, b.x, a) + net.off.x, y: lerp(b.py, b.y, a) + net.off.y };
  };
  return game;
}

/**
 * Пины из снимка — на свои часы. Время пина сервер ставит по своим часам
 * (так его понимают боты), а облачко рисуется по часам клиента, и сравнивать
 * их нельзя: у двух машин разный отсчёт. Поэтому клиент помнит, какой пин
 * бойца уже видел, и новый — с другим серверным временем — стартует в миг
 * прихода. Пины, висевшие до первого снимка (переподключение посреди боя),
 * не показываются вовсе: сколько им лет, неизвестно. Свой пин уже показан
 * при нажатии (`net.pin`) и вернувшимся снимком не всплывает второй раз.
 */
function restampPins(game, now) {
  const net = game.net;
  game.brawlers.forEach((b, i) => {
    if (!b.pin) { net.pins.delete(i); return; }
    let seen = net.pins.get(i);
    if (!seen || seen.srv !== b.pin.at) {
      const mine = b === game.player && net.myPin?.id === b.pin.id ? net.myPin : null;
      seen = { srv: b.pin.at, at: mine ? mine.at : net.ready ? now : -Infinity };
      if (mine) net.myPin = null;
      net.pins.set(i, seen);
    }
    b.pin = { id: b.pin.id, at: seen.at };
  });
  /* Свой пин, до которого снимок ещё не дошёл (или который сервер не
     принял), снимок затёр бы прежним `pin` — он возвращается поверх,
     пока не кончится его показ, и дальше не ждётся. */
  const me = game.player;
  if (net.myPin && me && now - net.myPin.at < PIN_SHOW) me.pin = { ...net.myPin };
  else net.myPin = null;
}

/**
 * «Я» в снимке — это «я» сервера: его `player` и чья команда своя.
 * Клиенту нужно своё: `isPlayer` у своего бойца, `ally` у своей команды,
 * своя камера после смерти. По ним рисуются полоски здоровья, подписи,
 * видимость в кустах и звук «моего» выстрела.
 */
export function seeAsMe(game) {
  const me = game.brawlers[game.net.seat] || null;
  game.player = me;
  const mine = (b) => b === me || (me && me.team != null && b.team === me.team);
  for (const b of game.brawlers) {
    b.isPlayer = b === me;
    b.ally = !!mine(b);
  }
  for (const p of game.pets) p.ally = !!mine(p.owner);
  game.spectator = game.mode.spectate?.(me) ?? null;
  const net = game.net;
  if (net.watching && !game.finished) {
    const cur = game.brawlers.find((b) => b.id === net.watch) || null;
    game.spectator = game.mode.watchFor?.(me, cur) ?? null;
    net.watch = game.spectator?.id ?? null;
  }
}

/* Звук итога — один раз: выбывший слышит проигрыш, когда выбыл, и конец
   боя, наступивший позже, его не повторяет. */
function announce(game) {
  const net = game.net, r = game.finished || net.result;
  if (net.heard || !r) return;
  net.heard = true;
  (r.win ? Sfx.win : Sfx.lose)();
}

/*
 * Итог в снимке — итог `player` сервера, то есть хозяина комнаты: у него
 * своя команда, свои кристаллы и своё место. Свой итог клиент считает сам
 * тем же `resultFor` по тому же зеркалу — состояние режима и бойцов едет
 * в снимке целиком. Снимается он в тот снимок, где сервер объявил конец
 * (`pending`), а не когда итог показывают: как и у сервера, подобранное
 * в паузе перед экраном результата в строку не попадает.
 *
 * В столкновении свой бой кончается раньше общего: выбыл — место
 * уже известно (`mode.isOut`), и ждать, пока доиграют остальные, незачем.
 * Тогда итог снимается в миг выбывания, через OUT_DELAY выбывший становится
 * зрителем, а экран итога показывается, когда кончится бой или когда он
 * уйдёт сам; снимки при этом идут дальше и свой итог не перебивают.
 */
function ownResult(game) {
  const net = game.net;
  if (!net.result && game.pending) net.result = game.resultFor(game.player);
  if (!net.result && game.mode.isOut?.(game.player)) {
    net.result = game.resultFor(game.player);
    net.outT = OUT_DELAY;
  }
  if (!net.result) return;
  game.pending = net.result;
  if (game.finished || net.left) {
    game.finished = net.result;
    net.watching = false;
  }
}

/* Замедление в момент смерти игрока сервер делает укороченным шагом
   (Game.update) — свои ноги должны замедлиться так же. */
const pace = (game) => (game.slowMo > 0 ? 0.35 : 1);

/*
 * Стоит ли мир в отсчёте или паузе, когда сервер возьмёт кадр `n`. Отсчёт
 * в снимке — на шаг, в который сервер взял кадр `ack`; кадр n он возьмёт
 * примерно на n − ack шагов позже. Раньше клиент ждал, пока конец отсчёта
 * придёт снимком, — на пинг и буфер позже сервера, который уже вёл бойца
 * по зажатой клавише, и в начале боя боец прыгал вперёд на 7–74 px
 * (журнал 24.09, событие `walk`).
 */
function waits(game, n) {
  return n - game.net.ack <= game.net.still;
}

/*
 * Сколько шагов после снимка мир ещё простоит. Не деление, а те же
 * вычитания, что у сервера (Game.update): три секунды минус 180 раз
 * по 1/60 — не ноль, а крошечный плюс, и сервер стоит лишний шаг.
 * Число в снимке точное до бита, так что повтор даёт тот же счёт.
 */
function stillSteps(game) {
  let n = 0;
  for (let v = Math.max(game.intro || 0, game.hold || 0); v > 0; v -= DT) n++;
  return n;
}

/* Ведёт ли клиент своего бойца сам в кадре `n`: ходит (walksFreely),
   несётся в рывке или летит в прыжке. Ни рывок, ни прыжок от целей не
   зависят — где они кончатся, клиент знает сам; кроме рывка сквозь стены:
   их ломает только сервер. Отсчёт и паузу решает `waits` по номеру кадра,
   а не walksFreely по снимку — поэтому ему мир без них. */
function drives(game, b, n) {
  const world = waits(game, n) ? game : { finished: game.finished };
  if (!b?.dash && !b?.jump) return walksFreely(world, b);
  if (b.dash?.breakWalls) return false;
  return walksFreely(world, { ...b, dash: null, jump: null });
}

/* Ведёт ли клиент своего бойца прямо сейчас: может (drives) и связь это
   позволяет — не отошёл, не оборвалась и неучтённых не слишком много. */
function feet(game, b, n = game.net.n) {
  const net = game.net;
  return !net.laggy && !net.benched && !net.stalled && drives(game, b, n);
}

/* Свой боец до снимка: где он был на экране (без поправки), шёл ли сам
   и что решили руки. */
function mySide(game) {
  const me = game.player, net = game.net;
  if (!me || !me.alive || !net.ready) return null;
  const hands = {};
  for (const k of HANDS) hands[k] = me[k];
  return { x: me.x, y: me.y, px: me.px, py: me.py, hp: me.hp, walking: net.walking, hands };
}

/*
 * Что со своим бойцом в снимке могло разойтись с угаданным: замедление,
 * ускорение, замах, скольжение метлы, свежий урон, ящик. Клиент узнаёт
 * о них снимком, а неучтённые кадры до этого прошёл без них — поправка на
 * их путь. В журнале 25.09 поправки по 13–30 px шли при ровной связи рядом
 * с перестрелками, а отчего — было не понять; метка при событии `fix`
 * говорит это прямо.
 *
 * В журнале 27.09 все поправки пришли без метки, зато сериями: по 15 px
 * в каждом снимке треть секунды подряд. Это был свой ящик, разбитый
 * клиентом раньше сервера, — переигровка шла сквозь место, где у сервера
 * он ещё стоял; теперь он стоит и в переигровке (standCrates). Остался
 * чужой, уже разбитый сервером: он стоит у клиента, пока до него не дойдёт
 * показ. `crate` — рядом есть ящик, который у клиента не такой, как будет
 * у сервера.
 */
function fixCause(game, me, before) {
  const why = [];
  if (me.slowT > 0) why.push('slow');
  if (me.hasteT > 0) why.push('haste');
  if (me.castT > 0) why.push('cast');
  if (me.sleepT > 0) why.push('sleep');
  if (me.slipAccel != null) why.push('slip');
  if (me.hp < before.hp) why.push('hit');
  if (crateNear(game, me.x, me.y) || crateNear(game, before.x, before.y)) why.push('crate');
  return why.join(' ');
}

/* Путь неучтённых кадров — десятки пикселей, отсюда и две клетки вокруг. */
const CRATE_NEAR = 2;

function crateNear(game, x, y) {
  const map = game.map, broken = game.net.shots.broken, ahead = game.net.ahead?.map?.tiles;
  const cx = Math.floor(x / map.ts), cy = Math.floor(y / map.ts);
  for (let ty = cy - CRATE_NEAR; ty <= cy + CRATE_NEAR; ty++) {
    for (let tx = cx - CRATE_NEAR; tx <= cx + CRATE_NEAR; tx++) {
      if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) continue;
      const i = map.idx(tx, ty);
      if (broken.some((e) => e.i === i)) return true;
      if (ahead && ahead[i] !== map.tiles[i]) return true;
    }
  }
  return false;
}

/*
 * Свой разбитый ящик в переигровке. Клиент ломает его в миг удара, раньше
 * сервера (holdCrates), и снимок ложится в зеркало уже без него. Но
 * неучтённые кадры до удара сервер проживёт, когда ящик у него ещё стоит,
 * а переигровка шла сквозь пустое место — и кто давил в ящик, пока его
 * бил, получал поправку на каждом снимке до серверного удара. На стенде:
 * полторы поправки на ящик по 10–15 px при пинге 140 мс и до 30 px при 300,
 * как сериями в журнале 27.09. Поэтому на переигровку ящик возвращается
 * и снимается после шага того кадра, в который клиент его разбил, — как
 * у сервера: шаг, потом снаряды.
 */
function standCrates(game) {
  const map = game.map, ack = game.net.ack;
  const held = game.net.shots.broken.filter((e) => e.n > ack && map.tiles[e.i] !== T.CRATE);
  for (const e of held) map.tiles[e.i] = T.CRATE;
  return {
    after(n) {
      for (let k = held.length - 1; k >= 0; k--) {
        if (held[k].n > n) continue;
        map.tiles[held[k].i] = T.FLOOR;
        held.splice(k, 1);
      }
    },
  };
}

/**
 * Сверка своего бойца со снимком. Снимок — правда на момент, когда сервер
 * взял кадр номер `ack`; всё, что отправлено после, сервер ещё не видел.
 * Эти кадры переигрываются тем же шагом поверх места из снимка — и боец
 * оказывается там, где сервер его увидит через пинг. Сервер проживает
 * каждый кадр ровно один раз (server/match.js), поэтому верное предсказание
 * даёт то самое место, где боец и так стоял; неверное (упёрся в чужой ящик,
 * попал под замедление) — разница уходит в поправку и тает за доли секунды,
 * а не прыгает.
 *
 * Рывок переигрывается так же, как шаги: с того места и остатка рывка, что
 * в снимке, а рывок из атаки, начатый в ещё неучтённом кадре, — с этого
 * кадра. Не угадал (патрона на сервере не было) — сервер кадр учтёт, рывка
 * в переигровке не станет, и боец вернётся через ту же поправку.
 *
 * Прыжок переигрывается так же, только посадки в снимке нет (функций там
 * не бывает) — её помнит клиент с предсказанного супера (`net.land`).
 *
 * Толчок и рывок сквозь стены боец проходит по снимкам. Переход
 * туда — это прыжок с предсказанного места на серверное, позади на путь
 * неучтённых кадров; переход обратно — прыжок вперёд. Оба уходят в ту же
 * поправку. Кадры, неучтённые к концу прыжка, сервер пройдёт уже ногами —
 * поэтому они переигрываются и тогда, когда боец только что шёл по снимкам.
 */
function reconcile(game, before) {
  const net = game.net, me = game.player;
  while (net.sent.length && net.sent[0].n <= net.ack) net.sent.shift();
  if (!me || !before) {
    net.walking = false;
    net.off.x = net.off.y = 0;
    return;
  }
  const free = feet(game, me);
  if (free) {
    const dt = DT * pace(game);
    /* Эффекты переигранного рывка — в никуда: их уже сыграл живой шаг. */
    const quiet = sandbox(game, [], false);
    const walls = standCrates(game);
    for (const s of net.sent) {
      /* Кадр, который сервер проживёт ещё в отсчёте: стоит, и разгон
         сброшен, как у сервера. */
      if (waits(game, s.n)) { me.mvx = me.mvy = 0; continue; }
      me.moveX = s.mx; me.moveY = s.my;
      if (me.jump) updateJump(me, quiet, dt);
      else if (me.dash) updateDash(me, quiet, dt);
      else walkBrawler(me, game.map, dt);
      /* Как у сервера: шаг, потом атака, и рывок с прыжком — со следующего шага. */
      if (s.dash && !me.dash) me.dash = freshDash(s.dash);
      if (s.jump && !me.jump) me.jump = { ...s.jump };
      walls.after(s.n);
    }
    walls.after(Infinity);
    /* Прыжок из снимка приходит без посадки — её помнит клиент. */
    if (me.jump && !me.jump.onLand) me.jump.onLand = net.land;
    for (const k of HANDS) me[k] = before.hands[k];
  }
  /* Боец и до снимка, и после идёт по снимкам: картинка и так течёт от
     прошлого снимка к нынешнему (stretch), поправка не нужна. */
  if (!free && !before.walking) return;
  const dx = before.x - me.x, dy = before.y - me.y;
  /* Картинка не должна дёрнуться: прошлый шаг на экране тот же, а куда
     сдвинулось место — забирает поправка. */
  const step = free && before.walking;
  me.px = me.x - (step ? before.x - before.px : 0);
  me.py = me.y - (step ? before.y - before.py : 0);
  net.off.x += dx;
  net.off.y += dy;
  net.walking = free;
  const d = Math.hypot(dx, dy);
  if (Math.hypot(net.off.x, net.off.y) > JUMP) {
    net.off.x = net.off.y = 0;
    NetLog.event('teleport', { px: Math.round(d) });
    return;
  }
  if (free && before.walking) {
    NetLog.fix(d);
    if (d > LOG_FIX) {
      const why = fixCause(game, me, before);
      NetLog.event('fix', { px: Math.round(d * 10) / 10, unacked: net.sent.length, ...(why && { why }) });
    }
  } else if (d > LOG_FIX) {
    NetLog.event(free ? 'walk' : 'driven', { px: Math.round(d * 10) / 10 });
  }
}

/*
 * Свою цифру урона клиент играет в миг прихода снимка (earlyHits), а
 * показ дойдёт до этого снимка только через запас буфера. Полоска задетого
 * бойца всё это время показывала бы здоровье до удара — поэтому, пока
 * показ не дошёл до шага последнего своего удара, здоровье и щит берутся
 * из последнего пришедшего снимка. Только вниз: лечение, пришедшее раньше
 * показа, подождёт вместе с остальным миром.
 */
function hurtAhead(game, k) {
  const net = game.net;
  for (const [i, until] of net.hurt) {
    if (typeof k !== 'number' || k >= until) { net.hurt.delete(i); continue; }
    const b = game.brawlers[i], s = net.ahead?.brawlers?.[i];
    if (!b || !s) continue;
    if (typeof s.hp === 'number' && s.hp < b.hp) b.hp = s.hp;
    if (typeof s.shield === 'number' && s.shield < (b.shield ?? 0)) b.shield = s.shield;
  }
}

/* Где стояли бойцы и мяч до снимка — от этого места их и вести к новому. */
function places(game) {
  return {
    brawlers: game.brawlers.map((b) => ({ x: b.x, y: b.y })),
    ball: game.mode.ball ? { x: game.mode.ball.x, y: game.mode.ball.y } : null,
  };
}

/*
 * Сглаживание. Рисовальщик ведёт всё подвижное от (px, py) к (x, y) долей
 * alpha. Бойцы и мяч ведутся от того места, где были в прошлом снимке, — оно
 * у клиента есть. Сервер бывает и пропустит шаг человека, и догонит его
 * двумя (server/match.js); место шагом раньше, растянутое на промежуток
 * между снимками, тогда дёргалось бы, а прошлое место — всегда то, что было
 * на экране. Снаряды и кристаллы клиент пересоздаёт каждым снимком: им —
 * место шагом раньше, растянутое на весь промежуток. Телепорт (возрождение)
 * у сервера — это px, равный x; у бойца — сдвиг дальше TELEPORT: через
 * пол-карты ничего не проплывает.
 */
function stretch(game, was) {
  const k = SNAP_STEPS;
  const back = (o) => {
    if (!o || typeof o.px !== 'number') return;
    o.px = o.x - (o.x - o.px) * k;
    o.py = o.y - (o.y - o.py) * k;
    if (typeof o.ph === 'number') o.ph = o.h - (o.h - o.ph) * k;
  };
  const from = (o, w) => {
    if (!o || !w) return back(o);
    const far = Math.hypot(o.x - w.x, o.y - w.y) > TELEPORT;
    o.px = far ? o.x : w.x;
    o.py = far ? o.y : w.y;
  };
  game.brawlers.forEach((b, i) => {
    if (b === game.player && game.net.walking) return;   // своего ведёт reconcile
    from(b, was?.brawlers[i]);
    if (b.jump) b.jump.ph = b.jump.h - (b.jump.h - b.jump.ph) * k;
  });
  for (const p of game.pets) back(p);
  for (const list of [game.bullets, game.gems, game.pickups, game.orbs]) for (const o of list) back(o);
  if (game.mode.ball) from(game.mode.ball, was?.ball);
}

/* На сколько шагов часы показа ушли дальше последнего снимка. */
function overrun(net) {
  return net.play == null ? 0 : net.play - net.shownK - SNAP_STEPS;
}

/*
 * Где рисовать чужого бойца номер `i`, если не там, куда ведёт общее
 * сглаживание, — или null. В дырке (COAST) — дальше по его последнему шагу
 * между снимками: stretch ставит px на место в прошлом снимке, и x − px —
 * ровно путь за SNAP_STEPS. Упрётся в стену — стоит у последнего снимка.
 * `drift` — с непройденной разницей после дырки.
 */
function coast(game, i, drift = true) {
  const net = game.net, b = game.brawlers[i];
  if (!b) return null;
  const d = drift ? net.drift.get(i) : null;
  const over = Math.min(COAST, overrun(net));
  if (!d && !(over > 0)) return null;
  const a = game.netAlpha();
  let x = lerp(b.px, b.x, a), y = lerp(b.py, b.y, a);
  if (over > 0 && b.alive) {
    const k = over / SNAP_STEPS;
    const nx = b.x + (b.x - b.px) * k, ny = b.y + (b.y - b.py) * k;
    if (!circleBlocked(game.map, nx, ny, b.r)) { x = nx; y = ny; }
  }
  return { x: x + (d?.x || 0), y: y + (d?.y || 0) };
}

/* Снимок пришёл, пока чужие шли дальше сами: где они были на экране минус
   где они теперь без разницы — эту разницу они и пройдут, тая. Телепорт
   (возрождение) не проплывает. */
function settleDrift(game, coasted) {
  const net = game.net;
  game.brawlers.forEach((b, i) => {
    const was = coasted[i];
    if (!was || b === game.player) return;
    const now = coast(game, i, false) ?? { x: lerp(b.px, b.x, game.netAlpha()), y: lerp(b.py, b.y, game.netAlpha()) };
    const dx = was.x - now.x, dy = was.y - now.y;
    if (Math.hypot(dx, dy) > TELEPORT) net.drift.delete(i);
    else net.drift.set(i, { x: dx, y: dy });
  });
}

/*
 * Часы показа. Запас — неровность прихода снимков за последние секунды;
 * часы идут чуть быстрее или медленнее, пока не встанут на нужный запас,
 * и показывают все снимки, до которых дошли.
 */
function playOut(game, dt, at) {
  const net = game.net;
  const arr = net.arrivals;
  if (arr.length) {
    let base = Infinity;
    for (const v of arr) base = Math.min(base, v);
    const spread = arr.map((v) => v - base).sort((a, b) => a - b);
    const jit = spread[Math.floor(spread.length * 0.95)] ?? 0;
    net.base = base;
    net.peak = Math.max(0, net.peak - dt * HOLD_FALL);
    net.delay = Math.min(DELAY_MAX, Math.max(jit, net.peak) + MARGIN);
    const err = at / TICK_MS - base - net.delay - net.play;
    if (Math.abs(err) > RESYNC) {
      net.play += err;
      NetLog.event('resync', { ticks: Math.round(err) });
    } else {
      net.play += dt * 60 * (1 + Math.max(-DRIFT, Math.min(DRIFT, err * 0.05)));
    }
    NetLog.state({ buf: net.delay * TICK_MS, jit: jit * TICK_MS, unacked: net.sent.length });
  }
  let due = 0;
  while (due < net.buf.length && net.buf[due].k <= net.play) due++;
  if (due > FLOOD) {
    NetLog.event('flood', { n: due });
    for (let i = 1; i < due; i++) skim(game, net.buf.shift(), at);
  }
  while (net.buf.length && net.buf[0].k <= net.play) game.receive(net.buf.shift());
  /* Часы ушли дальше последнего снимка, а нового нет — чужие бойцы стоят.
     Считается один раз на такую дырку. */
  const dry = !net.buf.length && net.play > net.shownK + SNAP_STEPS;
  if (dry && !net.dry) { NetLog.late(); NetLog.event('late', { buf: Math.round(net.delay * TICK_MS) }); }
  net.dry = dry;
}

/*
 * Какой шаг мира сейчас на экране — с ним уходит кадр, и по нему сервер
 * отматывает попадание (server/rewind.js). Чужие бойцы рисуются между двумя
 * последними снимками (`netAlpha`): доля 0 — прошлый снимок, 1 — последний.
 * Без буфера (часов показа нет) — последний снимок.
 */
function viewTick(net) {
  if (net.play == null) return net.shownK;
  return Math.round(Math.max(net.shownK - SNAP_STEPS, Math.min(net.shownK, net.play - SNAP_STEPS)) * 10) / 10;
}

/* Снимок из пачки (FLOOD), который не показывается: мир у клиента только
   запоминает его, чтобы следующая разница легла на верный прошлый снимок,
   а подтверждения своего — выстрелы, попадания — идут в счёт. */
function skim(game, msg, at) {
  const net = game.net;
  net.last = msg.snap ?? msg.full ?? patch(net.last, msg.d ?? undefined);
  if (typeof msg.a === 'number') net.ack = msg.a;
  net.behind = msg.b || 0;
  if (typeof msg.k === 'number') net.shownK = msg.k;
  settleShots(game, msg.ev, msg.a, at);
}
