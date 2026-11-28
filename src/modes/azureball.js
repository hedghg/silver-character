import { TH, rr, circ, ink } from '@as/render/theme.js';
import { HUD, blockX, matchClock, teamBadge } from '@as/render/scorebar.js';
import { clamp, dist2, TAU } from '@as/core/math.js';
import { circleBlocked, lineOfSight } from '@as/world/collision.js';
import { T } from '@as/world/tilemap.js';
import { canPickUp } from '@as/entities/brawler.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult, openSpot } from '@as/modes/teams.js';
import { TEAMS } from '@as/modes/gemgrab.js';
import { canSee, SIGHT_X, SIGHT_Y } from '@as/ai/perception.js';

const MATCH = 150;
const OVERTIME = 60;
const WIN_GOALS = 2;
const RESPAWN = 5;
const INVUL = 2;
const CHEER = 2.4;      // сколько держится кадр после гола
const BALL_R = 14;
/* О стены мяч бьётся меньшим кругом, чем нарисован. С полным радиусом
   в проём шириной в тайл (48) проходил только мяч, пущенный с точностью
   до десяти пикселей, — а по картинке щель выглядит широкой. Касание
   бойцом считается по-прежнему по BALL_R: подобрать мяч не стало труднее. */
const BALL_WALL_R = 8;
/* Двадцать тайлов в секунду было много: мяч пересекал поле быстрее, чем
   глаз успевал за ним, и принять пас было почти нельзя. */
const KICK_SPEED = 760;
const KICK_RANGE = 7 * 48;
const SUPER_RANGE = 11 * 48;
/* Сколько клеток вширь и вглубь от метки ворот вообще осматриваем: карман
   больше этого — уже не ворота, а часть поля. */
const GOAL_MAX = 3;
/* Что остаётся от пути мяча после удара о стену. Скорость мяча привязана
   к остатку пути, поэтому одно это число задаёт и потерю на отскоке. */
const BOUNCE_KEEP = 0.66;
const MIN_ROLL = 110;   // медленнее мяч не ползёт — иначе последний тайл длится вечно
/* Игра ботов. Расстояния — в тайлах. Когда ворота рашат с мячом, защитник
   встаёт от линии ворот на 3–6 тайлах: ближе — сам загоняет мяч в карман,
   дальше — пускает удар мимо. Рашем считается носитель-соперник ближе
   RUSH_DIST к воротам и на нашей половине. */
const POST_MIN = 3;
const POST_MAX = 6;
const POST_LEASH = 2;       // от стойки в бою не дальше
const RUSH_DIST = 13;
/* Пас: сколько носитель смотрит перед ним, на сколько получатель должен быть
   ближе к чужим воротам, ближе какого расстояния до соперника — «под давлением»,
   и как близко от линии паса соперник её перехватит. */
const PASS_LOOK = 0.35;     // секунд
const PASS_GAIN = 3;
const PASS_MIN = 3;
const PASS_PRESSURE = 4;
const PASS_WATCH = 2.5;
const PASS_LANE = 30;       // px
const SHOT_LANE = 36;       // px: ближе к линии удара соперник перехватит мяч
const PASS_HOLD = 1;        // секунд держит выбранного получателя

/** Расстояние от точки до отрезка — по нему решают, перехватят ли пас. */
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
const STEP = 8;         // шаг пути не длиннее восьмушки тайла: иначе быстрый мяч проскакивает стену

/**
 * Один шаг пути мяча: сдвиг на d вдоль (ux, uy) с отскоком от стен по осям.
 * Общий у полёта и у прицела — поэтому линия прицела ломается о стену ровно
 * там же, где потом сломается путь мяча, а не рисует прямую сквозь стену.
 */
function stepBall(map, s, d) {
  let dx = s.ux * d, dy = s.uy * d, hit = false;
  if (!circleBlocked(map, s.x + dx, s.y, BALL_WALL_R)) s.x += dx;
  else { s.ux = -s.ux; dx = 0; hit = true; }
  if (!circleBlocked(map, s.x, s.y + dy, BALL_WALL_R)) s.y += dy;
  else { s.uy = -s.uy; dy = 0; hit = true; }
  s.travel -= Math.hypot(dx, dy);
  if (hit) s.travel *= BOUNCE_KEEP;
  return hit;
}


/** Футбольный режим: мяч заменяет обычную атаку, пока он у бойца. */
export class AzureBall {
  constructor(game) {
    this.id = 'ball';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    const m = game.map;
    this.center = { x: m.pxW / 2, y: m.pxH / 2 };
    this.goals = [
      this.goalAt(m.marks('goal1')[0], m.pxH - m.ts * 1.5),
      this.goalAt(m.marks('goal2')[0], m.ts * 1.5),
    ];
    this.spawns = [[], []];
    this.score = [0, 0];
    this.left = MATCH;
    this.overtime = false;
    this.cheer = null;      // кто и когда забил — для надписи и паузы
    this.pass = null;       // кому носитель собрался отдать — см. passTarget
    this.ball = this.newBall();
  }

  /**
   * Ворота по метке.
   *
   * Ширина и глубина не записаны числом в коде, а меряются по карте: ворота
   * этого режима — карман, вырезанный в стене, и сколько он занимает, знает
   * карта. Поэтому своя арена из редактора получает свои ворота, а не чужой
   * размер, растянутый поверх неё.
   *
   * Метка стоит в **устье** кармана, у самого поля. Линия ворот проходит по
   * ней: всё, что глубже, — уже гол, и мяч не может проскочить створ за кадр,
   * как проскакивал узкую полоску.
   */
  goalAt(mark, fallbackY) {
    const m = this.game.map, ts = m.ts;
    if (!mark) {
      // карта без меток: играем как на плоской, вся полоса у края — ворота
      const dir = fallbackY > m.pxH / 2 ? 1 : -1;
      return { x: m.pxW / 2, y: fallbackY, cy: Math.floor(fallbackY / ts), dir,
        halfW: (GOAL_MAX * 2 + 1) * ts / 2, depth: ts };
    }
    const dir = mark.y > m.pxH / 2 ? 1 : -1;
    const free = (cx, cy) => !m.solid(cx, cy);
    let l = 0, r = 0, deep = 0;
    while (l < GOAL_MAX && free(mark.cx - l - 1, mark.cy)) l++;
    while (r < GOAL_MAX && free(mark.cx + r + 1, mark.cy)) r++;
    while (deep < GOAL_MAX && free(mark.cx, mark.cy + (deep + 1) * dir)) deep++;
    return {
      x: mark.x + (r - l) * ts / 2,
      y: mark.y,
      cy: mark.cy,
      dir,
      halfW: (l + r + 1) * ts / 2,
      depth: (deep + 1) * ts,
    };
  }

  newBall() {
    return {
      x: this.center.x, y: this.center.y,
      px: this.center.x, py: this.center.y,
      vx: 0, vy: 0, r: BALL_R, travel: 0, range: 1,
      carrier: null, lock: 0, lastTouch: null, heldT: 0,
    };
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);
    spawnTeams(game, this.spawns, {
      heroId, level, trophies,
      each: (b, i, p) => {
        b.ballLane = i - 1;
        b.ballStart = { x: p.x, y: p.y };
      },
    });
  }

  inSafe() { return true; }
  get introHint() { return 'МЯЧ В ЦЕНТРЕ'; }
  respawnLeft(b) { return Math.max(0, RESPAWN - b.deathT); }

  /**
   * У режима две линии появления, и это его суть.
   *
   * Матч и каждый розыгрыш после гола начинаются у центра, с меток `1` и `2`:
   * обе тройки стоят вокруг мяча, и первый рывок решает, чей он. А убитый
   * возвращается **в свои ворота**, в глубину кармана: смерть отбрасывает
   * через всё поле, и пока бежишь обратно, за твоей спиной уже играют.
   */
  respawnPoint(b) {
    const g = this.goals[b.team];
    if (!g) return b.ballStart || this.center;
    const ts = this.game.map.ts;
    const lane = b.ballLane || 0;
    return { x: g.x + lane * ts * 1.35, y: g.y + g.dir * Math.max(0, g.depth - ts) };
  }

  update(dt) {
    if (this.game.pending) return;
    if (this.cheer) return this.updateCheer(dt);
    this.updateBall(dt);
    if (this.game.pending) return;
    for (const b of this.game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT >= RESPAWN) {
        const p = this.respawnPoint(b);
        this.game.respawn(b, p.x, p.y, INVUL);
      }
    }

    this.left -= dt;
    if (this.left > 0) return;
    if (this.score[0] !== this.score[1]) {
      this.end(this.score[0] > this.score[1] ? 0 : 1);
      return;
    }
    if (!this.overtime) {
      this.overtime = true;
      this.left = OVERTIME;
      this.clearOvertimeObstacles();
      this.game.fx.floater(this.center.x, this.center.y - 60, 'ДОПОЛНИТЕЛЬНОЕ ВРЕМЯ', '#ffe57a', 28);
      return;
    }
    this.end(-1);
  }

  /**
   * Пара секунд после гола: мяч лежит в воротах, все стоят, на экране имя
   * забившего. Часы матча в это время не идут — гол не должен съедать время
   * у проигрывающей стороны, а розыгрыш начинается только после надписи.
   */
  updateCheer(dt) {
    this.cheer.t += dt;
    // пауза держится ровно столько, сколько держится надпись
    this.game.hold = Math.max(this.game.hold, 0.05);
    if (this.cheer.t < CHEER) return;
    const won = this.cheer.won;
    this.cheer = null;
    if (won >= 0) this.end(won);
    else this.resetRound();
  }

  updateBall(dt) {
    const ball = this.ball;
    ball.px = ball.x; ball.py = ball.y;
    ball.lock = Math.max(0, ball.lock - dt);
    if (ball.carrier) {
      if (!ball.carrier.alive) this.dropBall(ball.carrier);
      else {
        ball.x = ball.carrier.x;
        ball.y = ball.carrier.y + ball.carrier.r * 0.62;
        ball.heldT += dt;
        this.checkGoal();
        return;
      }
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 1 && ball.travel > 0) this.rollBall(dt);
    else { ball.vx = 0; ball.vy = 0; ball.travel = 0; }
    if (this.checkGoal()) return;

    for (const b of this.game.brawlers) {
      if (!canPickUp(b) || (ball.lock > 0 && b === ball.lastTouch)) continue;
      const r = b.r + ball.r + 3;
      if (dist2(b.x, b.y, ball.x, ball.y) > r * r) continue;
      ball.carrier = b;
      ball.lastTouch = b;
      ball.vx = ball.vy = ball.travel = 0;
      ball.heldT = 0;
      this.game.cues.teamRing(b.team, b.x, b.y, 8, 48, 0.25);
      this.game.cues.ball(ball.x, ball.y, b);
      break;
    }
  }

  /**
   * Скорость мяча из остатка пути.
   *
   * Мяч не летит по прямой с постоянной скоростью и не встаёт как вкопанный,
   * когда путь кончился: он тормозит равномерно и останавливается ровно там,
   * куда его пнули. `v = v0·√(остаток/весь путь)` — это и есть постоянное
   * замедление, записанное через пройденное расстояние, а не через время.
   *
   * Побочно из этого получается и цена отскока: отскок съедает долю остатка
   * пути, а скорость послушно падает следом. Отбитый от дальней стены мяч
   * далеко не укатится, и подставить стену — приём, а не случайность.
   */
  ballSpeed() {
    const ball = this.ball;
    const k = clamp(ball.travel / Math.max(1, ball.range), 0, 1);
    return Math.max(MIN_ROLL, KICK_SPEED * Math.sqrt(k) * (ball.range > KICK_RANGE ? 1.18 : 1));
  }

  rollBall(dt) {
    const ball = this.ball;
    const map = this.game.map;
    let left = dt;
    while (left > 0 && ball.travel > 0) {
      const len = Math.hypot(ball.vx, ball.vy);
      if (len < 1) break;
      const speed = this.ballSpeed();
      const s = { x: ball.x, y: ball.y, ux: ball.vx / len, uy: ball.vy / len, travel: ball.travel };
      const stepT = Math.min(left, STEP / speed);
      const hit = stepBall(map, s, speed * stepT);
      ball.x = s.x; ball.y = s.y; ball.travel = s.travel;
      ball.vx = s.ux * speed; ball.vy = s.uy * speed;
      left -= stepT;
      if (hit) this.bounce(speed);
    }
    if (ball.travel <= 0) { ball.vx = 0; ball.vy = 0; ball.travel = 0; }
  }

  /**
   * Весь будущий путь мяча — изломанной линией, для прицела. Шаги те же,
   * что в полёте, только без времени: форма пути от скорости не зависит.
   * Обрывается в воротах — дальше мяч уже не летит, там гол.
   */
  tracePath(x, y, ang, range) {
    const map = this.game.map;
    const s = { x, y, ux: Math.cos(ang), uy: Math.sin(ang), travel: range };
    const pts = [{ x, y }];
    let guard = 4096;
    while (s.travel > 0 && guard-- > 0) {
      const hit = stepBall(map, s, Math.min(STEP, s.travel));
      if (this.goalOwnerAt(s.x, s.y) !== null) { pts.push({ x: s.x, y: s.y, goal: true }); return pts; }
      if (hit) pts.push({ x: s.x, y: s.y, bounce: true });
    }
    pts.push({ x: s.x, y: s.y });
    return pts;
  }

  /** Удар о стену: часть пути осталась в стене (это считает stepBall), остальное катится дальше. */
  bounce(speed) {
    const ball = this.ball;
    const power = clamp(speed / KICK_SPEED, 0, 1);
    this.game.fx.ring(ball.x, ball.y, '#ffffff', 4, 20 + power * 22, 0.18);
    this.game.cues.bounce(ball.x, ball.y, power);
  }

  /** Обычная атака с мячом становится ударом; патрон уже снят общей боевой системой. */
  onFire(b, ang) {
    if (this.ball.carrier !== b) return false;
    this.kick(b, ang, KICK_RANGE);
    return true;
  }

  /** Супер с мячом — дальний удар. Заряд вместо обычной способности снимает общий код. */
  onSuperFire(b, ang) {
    if (this.ball.carrier !== b) return false;
    this.kick(b, ang, SUPER_RANGE);
    return true;
  }

  kick(b, ang, range) {
    const ball = this.ball;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    ball.carrier = null;
    ball.lastTouch = b;
    ball.lock = 0.22;
    /* Мяч уходит из-под бойца, а не появляется в полутора радиусах впереди:
       прижатый к стене боец ставил мяч прямо в стену, и тот сразу отлетал
       назад, съев треть пути на отскоке. Путь меряется от бойца — так же
       меряет и прицел. Подобрать его обратно не даёт lock. */
    ball.x = b.x;
    ball.y = b.y;
    ball.px = ball.x; ball.py = ball.y;
    ball.travel = range;
    ball.range = range;
    const speed = this.ballSpeed();
    ball.vx = dx * speed;
    ball.vy = dy * speed;
    this.game.fx.ring(ball.x, ball.y, '#ffffff', 6, 42, 0.25);
    this.game.cues.kick(ball.x, ball.y, b, range > KICK_RANGE);
  }

  dropBall(b) {
    const ball = this.ball;
    if (ball.carrier !== b) return;
    ball.carrier = null;
    ball.x = b.x; ball.y = b.y;
    ball.px = ball.x; ball.py = ball.y;
    ball.vx = ball.vy = ball.travel = 0;
    ball.lock = 0.3;
  }

  onKill(b) { this.dropBall(b); }
  onCrateBroken() {}

  /** Гол — это пересечённая линия ворот, а не попадание в узкую полоску. */
  checkGoal() {
    const owner = this.goalOwnerAt(this.ball.x, this.ball.y);
    if (owner === null) return false;
    this.goal(1 - owner);
    return true;
  }

  /** Чьи ворота у точки (номер команды-хозяина) или null. */
  goalOwnerAt(x, y) {
    for (let owner = 0; owner < 2; owner++) {
      const g = this.goals[owner];
      if (Math.abs(x - g.x) > g.halfW) continue;
      if ((y - g.y) * g.dir < 0) continue;
      return owner;
    }
    return null;
  }

  /**
   * Гол. Розыгрыш не сбрасывается сразу: кадр держится `CHEER` секунд, чтобы
   * было видно, чем всё кончилось и чья это работа. Автор гола — тот, кто
   * последним трогал мяч; если он же его и завёл к себе, это автогол, и
   * надпись говорит правду, а не хвалит забившего.
   */
  goal(team) {
    this.score[team]++;
    const by = this.ball.lastTouch;
    const own = !!by && by.team !== team;
    this.cheer = {
      t: 0, team, own,
      name: by ? by.name : TEAMS[team].name,
      /* Кто забил — бойцом, а не флагом «это я»: «ты» у каждого экрана
         своё, и решает это надпись, когда её рисуют. */
      by: by || null,
      won: this.score[team] >= WIN_GOALS ? team : -1,
    };
    this.game.hold = CHEER;
    this.game.cues.teamRing(team, this.ball.x, this.ball.y, 10, 220, 0.5);
    this.game.cues.goal(team);
  }

  resetRound() {
    this.ball = this.newBall();
    for (const b of this.game.brawlers) {
      const p = b.ballStart || this.center;
      this.game.respawn(b, p.x, p.y, 0);
    }
    /* Компаньоны уходят вместе с розыгрышем, как в Нокауте: после гола все
       расходятся по своим точкам, и зверь, оставшийся у чужих ворот, давал бы
       фору в следующем розыгрыше — его ведь не пришлось вызывать заново. */
    for (const list of [this.game.bullets, this.game.beams, this.game.sweeps, this.game.waves, this.game.orbs, this.game.zones, this.game.pets]) list.length = 0;
    this.game.intro = 2.5;
  }

  /**
   * Овертайм расчищает поле, но не ворота: карманы вырезаны в стене, и без
   * этих стен забить стало бы некуда.
   */
  clearOvertimeObstacles() {
    const m = this.game.map;
    const rows = this.goals.map((g) => g.cy);
    const top = Math.min(...rows) + 1, bottom = Math.max(...rows) - 1;
    for (let cy = top; cy <= bottom; cy++) {
      for (let cx = 1; cx < m.w - 1; cx++) {
        const t = m.get(cx, cy);
        if (t === T.WALL || t === T.CRATE || t === T.BUSH) m.set(cx, cy, T.FLOOR);
      }
    }
  }

  end(winner) {
    this.winner = winner;
    this.game.endMatch(1.4);
  }

  resultFor(b) {
    return teamResult(b, this.winner, (mine, theirs) =>
      'Голы ' + this.score[mine] + ' : ' + this.score[theirs] + ' · убийств: ' + (b?.kills ?? 0));
  }

  autoAim(b) {
    if (this.ball.carrier !== b) return null;
    return this.goals[1 - b.team];
  }

  /**
   * Что бот знает про мяч. Раньше — одно: к мячу. Все шестеро бежали за ним
   * кучей, носитель вёл его к воротам по прямой, не замечая свободного
   * напарника, а свои ворота стояли пустыми: стоило мячу потеряться, и
   * соперник шёл на них вдвоём против одного добегающего.
   *
   * Теперь у тройки роли, и все они выводятся из одной картины на поле:
   * **носитель** бьёт, если достаёт, а иначе отдаёт пас тому, кто ближе
   * к чужим воротам; **вратарь** — один бот, ближайший к своим воротам, —
   * встаёт на линию «мяч — ворота» впереди кармана и не отходит от неё,
   * пока мяч не окажется рядом; **преследователь** за свободным мячом
   * тоже один (ближайший), остальные — опора: идут вперёд и в сторону от
   * носителя, чтобы ему было кому отдать, а при мяче у соперника — режут
   * линию между ним и воротами.
   */
  botPlan(b) {
    const ball = this.ball;
    const ownGoal = this.goals[b.team];
    const enemyGoal = this.goals[1 - b.team];
    const plan = { home: ownGoal };
    if (ball.carrier && ball.carrier.team !== b.team) plan.focus = ball.carrier;

    if (ball.carrier === b) return this.carrierPlan(b, plan, enemyGoal);

    const ts = this.game.map.ts;
    const mates = this.game.brawlers.filter((o) => o.alive && o.team === b.team && o !== b);
    const carrier = ball.carrier;
    const ours = !!carrier && carrier.team === b.team;
    /* Куда мяч покатится: подхватывать надо там, где он будет, а не там, где
       лежал, — пас идёт быстрее бегущего за ним. */
    const at = { x: ball.x + ball.vx * 0.35, y: ball.y + ball.vy * 0.35 };

    /* Рашат с мячом: враг несёт его к нашим воротам. Ближайший к воротам бот
       (кроме того, кто уже отбирает мяч) встаёт впереди кармана на линии
       «мяч — ворота» и держит её, а не бежит навстречу вслед за всеми: иначе
       носителю достаточно обогнуть одного погонщика и забить в пустые ворота.
       Постоянного вратаря нет — как только угроза прошла, роль пропадает. */
    const rush = !!carrier && !ours && this.rushing(carrier, ownGoal);
    const field = [b, ...mates];
    if (rush) {
      const bots = field.filter((o) => o.bot);
      const tackler = this.nearestTo(carrier, field);
      const guard = this.nearestTo(ownGoal, bots.filter((o) => o !== tackler)) || (bots.length === 1 ? bots[0] : null);
      if (guard === b) {
        const post = this.defensePost(ownGoal, carrier);
        plan.goal = { x: post.x, y: post.y, stopAt: 20 };
        plan.goalWhy = 'встаёт перед воротами';
        plan.post = { x: post.x, y: post.y, r: POST_LEASH * ts };
        return plan;
      }
    }

    // ---- свободный мяч: один преследователь, остальные не бросают позиции
    if (!carrier) {
      if (this.nearestTo(at, field) === b) {
        plan.goal = { x: at.x, y: at.y, stopAt: 4 };
        plan.goalWhy = 'подбирает мяч';
        plan.lure = { x: ball.x, y: ball.y };
        plan.objectiveFirst = true;
        return plan;
      }
      const spot = this.supportSpot(b, at, ownGoal);
      plan.goal = { x: spot.x, y: spot.y, stopAt: 60 };
      plan.goalWhy = 'страхует подбор';
      if (Math.hypot(ball.x - b.x, ball.y - b.y) < 4 * ts) plan.lure = { x: ball.x, y: ball.y };
      return plan;
    }

    if (ours) {
      const spot = this.supportSpot(b, carrier, ownGoal);
      plan.goal = { x: spot.x, y: spot.y, stopAt: 50 };
      plan.goalWhy = 'открывается под пас';
      return plan;
    }

    /* Мяч у соперника. Ближайший к нему идёт отбирать, остальные режут
       путь к воротам: встать на линии «носитель — ворота» полезнее, чем
       гнаться за ним всем вместе по пятам. */
    if (this.nearestTo(carrier, field) === b) {
      plan.goal = { x: carrier.x, y: carrier.y, stopAt: 50 };
      plan.goalWhy = 'отбирает мяч';
      return plan;
    }
    const cut = this.cutSpot(carrier, ownGoal);
    plan.goal = { x: cut.x, y: cut.y, stopAt: 40 };
    plan.goalWhy = 'режет путь к воротам';
    return plan;
  }

  /** Ближайший к точке из списка; null на пустом списке. */
  nearestTo(p, list) {
    let best = null, bestD = Infinity;
    for (const o of list) {
      const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  /**
   * Рашат ли наши ворота: носитель-соперник ближе к ним, чем к середине
   * поля, и уже в `RUSH_DIST` тайлах от кармана.
   */
  rushing(carrier, goal) {
    const d = Math.hypot(carrier.x - goal.x, carrier.y - goal.y);
    return d < RUSH_DIST * this.game.map.ts && d < Math.abs(goal.y - this.center.y);
  }

  /**
   * Где встать защитнику: на линии от центра своих ворот к носителю, впереди
   * кармана. Далеко враг — стоит глубже, близко — выходит навстречу и
   * закрывает угол. Боком не дальше края кармана и полтайла: защитник,
   * ушедший в угол поля, ворот уже не закрывает.
   */
  defensePost(goal, ball) {
    const ts = this.game.map.ts;
    const dx = ball.x - goal.x, dy = ball.y - goal.y;
    const len = Math.hypot(dx, dy) || 1;
    const out = clamp(len * 0.45, POST_MIN * ts, POST_MAX * ts);
    const reach = goal.halfW + ts * 1.5;
    const x = clamp(goal.x + dx / len * out, goal.x - reach, goal.x + reach);
    // от линии ворот — в поле, а не вдоль неё: даже если мяч сбоку, вратарь впереди кармана
    const y = goal.y - goal.dir * Math.max(ts * POST_MIN, Math.abs(dy / len * out));
    return this.openSpot(x, y);
  }

  /** Точка на линии «носитель — свои ворота», в пяти тайлах от носителя. */
  cutSpot(carrier, goal) {
    const dx = goal.x - carrier.x, dy = goal.y - carrier.y;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(len * 0.5, 5 * this.game.map.ts) / len;
    return this.openSpot(carrier.x + dx * k, carrier.y + dy * k);
  }

  /**
   * Куда встать, чтобы мяч могли отдать: впереди носителя в сторону чужих
   * ворот и сбоку от него. Сторона — по номеру в тройке: двое опор расходятся
   * в разные стороны, а не стоят друг за другом.
   */
  supportSpot(b, ref, ownGoal) {
    const m = this.game.map, ts = m.ts;
    const lane = b.ballLane || 0;
    const side = lane ? lane : (b.x < ref.x ? -1 : 1);   // средний встаёт со своей стороны от носителя
    const fwd = -ownGoal.dir;                       // «вперёд» — от своих ворот к чужим
    const x = clamp(ref.x + side * 4 * ts, ts * 2, m.pxW - ts * 2);
    const y = clamp(ref.y + fwd * 5 * ts, ts * 2, m.pxH - ts * 2);
    return this.openSpot(x, y);
  }

  openSpot(x, y) { return openSpot(this.game.map, x, y); }

  /**
   * Носитель: бьёт по воротам, если достаёт, иначе отдаёт пас, если есть кому,
   * иначе ведёт мяч сам. Пас — только по свободной линии и тому, кто ближе к
   * чужим воротам заметно, а не чуть-чуть: мяч, отданный на тот же уровень,
   * ничего не выигрывает. Решение держится секунду: бот, который каждые
   * десять долей секунды передумывает, кому отдать, не отдаёт никому.
   */
  carrierPlan(b, plan, enemyGoal) {
    const map = this.game.map, ball = this.ball;
    plan.goal = { x: enemyGoal.x, y: enemyGoal.y, stopAt: 44 };
    plan.goalWhy = 'ведёт мяч к воротам';
    plan.objectiveFirst = true;
    const d2 = dist2(b.x, b.y, enemyGoal.x, enemyGoal.y);
    /* Куда бить. Створ широкий, а вратарь один: человек целится в угол, где
       его нет, а не в центр, где он стоит. Перебираем три точки на линии
       ворот — центр и оба угла — и берём первую, на линии которой нет
       соперника: вратарь ловит мяч грудью, бить в него значит отдавать мяч.
       Пока свободной точки нет, носитель ищет пас или подходит ближе. */
    const foes = this.game.brawlers.filter((o) => o.alive && o.team !== b.team && canSee(b, o, map));
    let aimAt = null, open = false;
    if (d2 < SUPER_RANGE * SUPER_RANGE) {
      const reach = enemyGoal.halfW * 0.6;
      const mid = enemyGoal.x;
      // сначала дальний от ближайшего к воротам соперника угол: туда вратарь не успеет
      const guard = foes.reduce((m, o) => (!m || Math.hypot(o.x - mid, o.y - enemyGoal.y) < Math.hypot(m.x - mid, m.y - enemyGoal.y) ? o : m), null);
      const far = guard && guard.x > mid ? -1 : 1;
      for (const k of [far, 0, -far]) {
        const t = { x: mid + k * reach, y: enemyGoal.y };
        if (!lineOfSight(map, b.x, b.y, t.x, t.y)) continue;
        if (foes.some((o) => segDist(o, b, t) < SHOT_LANE)) continue;
        aimAt = t; open = true;
        break;
      }
    }
    if (open && d2 < KICK_RANGE * KICK_RANGE) {
      plan.kick = { x: aimAt.x, y: aimAt.y, super: false };
      return plan;
    }
    // реакция человека: принял мяч — осмотрелся, а потом уже отдаёт
    const pass = ball.heldT > PASS_LOOK ? this.passTarget(b, enemyGoal) : null;
    if (pass) {
      plan.kick = { x: pass.x, y: pass.y, super: false };
      plan.goalWhy = 'отдаёт пас ' + pass.mate.name;
      return plan;
    }
    if (open) plan.kick = { x: aimAt.x, y: aimAt.y, super: b.superCharge >= b.superNeed };
    return plan;
  }

  /**
   * Кому отдать: свой, который заметно ближе к чужим воротам, на свободной
   * линии и не под присмотром. Под давлением берёт и не такого выгодного:
   * лучше отдать, чем потерять. Возвращает { x, y, mate } — точка с упреждением
   * на ход получателя — или null.
   */
  passTarget(b, enemyGoal) {
    const game = this.game, map = game.map, ts = map.ts;
    const now = game.time;
    const foes = game.brawlers.filter((o) => o.alive && o.team !== b.team && canSee(b, o, map));
    const near = foes.reduce((m, o) => Math.min(m, Math.hypot(o.x - b.x, o.y - b.y)), Infinity);
    const pressed = near < PASS_PRESSURE * ts;
    const mine = Math.hypot(b.x - enemyGoal.x, b.y - enemyGoal.y);

    const evaluate = (mate) => {
      if (!mate.alive || mate === b || mate.team !== b.team) return null;
      if (Math.abs(mate.x - b.x) > SIGHT_X || Math.abs(mate.y - b.y) > SIGHT_Y) return null;
      const len = Math.hypot(mate.x - b.x, mate.y - b.y);
      if (len < PASS_MIN * ts || len > KICK_RANGE * 0.9) return null;
      const gain = mine - Math.hypot(mate.x - enemyGoal.x, mate.y - enemyGoal.y);
      // назад — только из-под давления
      if (gain < (pressed ? -ts : PASS_GAIN * ts)) return null;
      const lead = len / KICK_SPEED;
      const x = mate.x + (mate.vx || 0) * lead, y = mate.y + (mate.vy || 0) * lead;
      if (!lineOfSight(map, b.x, b.y, x, y)) return null;
      let watched = 0;
      for (const o of foes) {
        if (segDist(o, b, { x, y }) < PASS_LANE) return null;        // линию перехватят
        if (Math.hypot(o.x - x, o.y - y) < PASS_WATCH * ts) watched++;
      }
      if (watched && !pressed) return null;
      return { x, y, mate, score: gain - watched * 3 * ts - len * 0.25 };
    };

    const held = this.pass;
    if (held && held.by === b && held.until > now) {
      const keep = evaluate(held.to);
      if (keep) return keep;
    }
    let best = null;
    for (const mate of game.brawlers) {
      const r = evaluate(mate);
      if (r && (!best || r.score > best.score)) best = r;
    }
    this.pass = best ? { by: b, to: best.mate, until: now + PASS_HOLD } : null;
    return best;
  }

  drawFloor(ctx, t) {
    for (let team = 0; team < 2; team++) this.drawGoal(ctx, this.goals[team], team, t);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    circ(ctx, this.center.x, this.center.y, this.game.map.ts * 2.1); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(this.game.map.ts, this.center.y);
    ctx.lineTo(this.game.map.pxW - this.game.map.ts, this.center.y);
    ctx.stroke();
    ctx.restore();
  }

  /** Карман целиком: сетка внутри, линия ворот по устью. */
  drawGoal(ctx, g, team, t) {
    const ts = this.game.map.ts;
    const lineY = g.y - g.dir * ts / 2;              // где начинается карман
    const top = g.dir > 0 ? lineY : lineY - g.depth;
    const w = g.halfW * 2;
    ctx.save();
    ctx.translate(g.x, 0);
    const color = TEAMS[this.game.side(team)].color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.2 + Math.sin(t * 2) * 0.03;
    rr(ctx, -g.halfW, top, w, g.depth, 10); ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let x = -g.halfW + 16; x < g.halfW; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + g.depth); ctx.stroke();
    }
    for (let y = top + 16; y < top + g.depth; y += 24) {
      ctx.beginPath(); ctx.moveTo(-g.halfW, y); ctx.lineTo(g.halfW, y); ctx.stroke();
    }
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-g.halfW, lineY); ctx.lineTo(g.halfW, lineY); ctx.stroke();
    ctx.restore();
  }

  /**
   * «ЗАБИВАЕТ ГОЛ!» чуть выше центра. Надпись выпрыгивает: за первую пятую
   * секунды доезжает до своего размера, последние полсекунды тает — так она
   * читается как событие, а не как ещё одна строка интерфейса.
   */
  drawCheer(ctx, w, h) {
    const c = this.cheer;
    if (!c) return;
    const grow = clamp(c.t / 0.2, 0, 1);
    const scale = 0.72 + (1 - (1 - grow) ** 3) * 0.28;
    const fade = clamp((CHEER - c.t) / 0.5, 0, 1);
    const me = !!c.by && c.by === this.game.player;
    const side = this.game.side(c.team);
    // без автора (мяч никто не трогал) — «СИНИЕ»/«КРАСНЫЕ» глазами экрана, а не мира
    const who = me ? 'ТЫ' : (c.by ? c.name : TEAMS[side].name);
    const what = c.own ? 'ЗАБИВАЕТ В СВОИ!' : (me ? 'ЗАБИВАЕШЬ ГОЛ!' : 'ЗАБИВАЕТ ГОЛ!');
    ctx.save();
    ctx.textAlign = 'center';
    ctx.globalAlpha = grow * fade;
    ctx.translate(w / 2, h / 2 - 132);
    ctx.scale(scale, scale);
    // тёмный контур: надпись ложится поверх боя, а не поверх ровного фона
    ctx.strokeStyle = 'rgba(8,20,30,.85)';
    ctx.lineJoin = 'round';
    ctx.font = 'bold 56px ' + TH.font;
    ctx.lineWidth = 11;
    ctx.strokeText('ГОЛ!', 0, -12);
    ctx.fillStyle = c.own ? '#ffd23f' : TEAMS[side].color;
    ctx.fillText('ГОЛ!', 0, -12);
    ctx.font = 'bold 27px ' + TH.font;
    ctx.lineWidth = 7;
    ctx.strokeText(who + ' ' + what, 0, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(who + ' ' + what, 0, 26);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawZone(ctx) {
    const b = this.ball;
    const t = performance.now() / 1000;
    const x = b.x, y = b.y - (b.carrier ? 12 : 5 + Math.sin(t * 5) * 2);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x, b.y + 8, 15, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4f7f8';
    circ(ctx, x, y, BALL_R); ctx.fill(); ink(ctx, 3);
    ctx.fillStyle = '#263746';
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU - Math.PI / 2;
      circ(ctx, x + Math.cos(a) * 7, y + Math.sin(a) * 7, 3.4); ctx.fill();
    }
    circ(ctx, x, y, 3.8); ctx.fill();
    ctx.restore();
  }

  /**
   * Прицел удара — путь мяча целиком, с отскоками: без них не видно, пройдёт
   * ли мяч в проём и куда отлетит от стены, а это и есть половина приёмов.
   * Точки отскока отмечены кружками, конец пути — кольцом (в воротах —
   * цветом своей команды: гол будет).
   */
  drawAim(ctx, p) {
    if (!p?.alive || (!p.aiming && !p.superAiming) || this.ball.carrier !== p) return false;
    const range = p.superAiming ? SUPER_RANGE : KICK_RANGE;
    const pts = this.tracePath(p.x, p.y, p.aim, range);
    const end = pts[pts.length - 1];
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = p.ammo > 0 ? 0.8 : 0.3;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -performance.now() / 28;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const q of pts) if (q.bounce) { circ(ctx, q.x, q.y, 5); ctx.fill(); }
    if (end.goal) ctx.strokeStyle = TEAMS[this.game.side(p.team)].color;
    ctx.lineWidth = 3;
    circ(ctx, end.x, end.y, BALL_R); ctx.stroke();
    ctx.restore();
    return true;
  }

  drawHud(ctx, w, h) {
    const SCORE = 62;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let team = 0; team < 2; team++) {
      const i = this.game.side(team);   // свой счёт слева и синий, в какой бы команде мира ни был
      const side = i === 1;
      const bx = blockX(w, side, HUD.icon);
      teamBadge(ctx, bx, TEAMS[i].color, 'ball');
      const sx = side ? bx - 10 - SCORE : bx + HUD.icon + 10;
      ctx.fillStyle = TH.panel;
      rr(ctx, sx, HUD.top - 4, SCORE, HUD.icon + 8, 14); ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = TEAMS[i].color;
      ctx.font = 'bold 36px ' + TH.font;
      ctx.fillText(String(this.score[team]), sx + SCORE / 2, HUD.top + 38);
    }
    matchClock(ctx, w / 2, this.left, this.overtime ? 'ОВЕРТАЙМ' : null);
    ctx.restore();
    this.drawCheer(ctx, w, h);
  }
}
