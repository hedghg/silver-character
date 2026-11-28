import { TH, rr, circ, ink } from '@as/render/theme.js';
import { HUD, blockX, matchClock, teamBadge, teamBar, hudText } from '@as/render/scorebar.js';
import { clamp } from '@as/core/math.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult } from '@as/modes/teams.js';
import { TEAMS } from '@as/modes/gemgrab.js';
import { powerMul } from '@as/progression/levels.js';
import { pathDir } from '@as/ai/navgrid.js';

const MATCH = 240;
const RESPAWN = 5;
const INVUL = 2;
const WIN = 2;                  // превращений для победы
const CHEER = 2.2;              // сколько держится кадр после превращения
/* Замер на ботах, по двенадцать матчей на карту, уже с боковыми маршрутами и
   зоной у базы: при 9 000 пешку брали по восемь раз за матч, и по очкам
   решался каждый четвёртый матч; при 12 000 — около 1–1.75 превращения за
   матч, средний матч 3:00–3:30 из четырёх минут, первое взятие на 30–35-й
   секунде (на прямом маршруте и без зоны у базы оно случалось на 15-й). */
const PAWN_BASE_HP = 15000;
/* Живьём пешку брали слишком часто, особенно у самой цели, где отбиться
   труднее всего, — поэтому 12 000 поднято до 15 000 и добавлены три вещи.
   Каждое взятие делает пешку жирнее на 20% (не больше трёх раз, в новом
   розыгрыше с нуля): повторные засады на одну и ту же пешку дорожают, а
   у команды, которой не везёт, остаётся шанс дойти. Вернувшаяся пешка бежит
   быстрее, пока не догонит место, где её взяли, — чтобы тройка успела
   вернуться и собраться, а не начинала путь заново. Пешка взявшей команды
   получает короткое слабое ускорение без щита: взятие даёт темп, но не
   снежный ком. Скорость, а не здоровье, потому что щит победителю
   усилил бы тех, кто и так выиграл бой. */
const TOUGH = 0.2;
const TOUGH_MAX = 3;
const CATCH_MUL = 1.5;
const CATCH_T = 12;             // потолок бега наверстывания, сек
const BOOST_MUL = 1.15;
const BOOST_T = 6;
const PAWN_R = 26;
const PAWN_HIT_R = 24;
/* Пешка ходит медленнее любого бойца: в шахматах она «шаг за шагом», а в бою
   это время, за которое успевают и собраться вокруг неё, и подойти к ней. Двух
   минут на путь через поле слишком много, десяти секунд мало, чтобы охрана
   что-то значила; 32 px/с вместе с боковым маршрутом даёт около сорока
   секунд на карте 37 рядов, если никто не мешает. */
const SPEED = 32;
const ESCORT_R = 5 * 48;        // охрана: свой живой боец не дальше этого
const GOAL_R = 1.6 * 48;        // дошла до клетки превращения
/* Взятая пешка возвращается на старт сама. Без возвращения матч решала бы
   первая же удачная засада: взял пешку — и соперник до конца матча идёт один. */
const FALL = 6;
const PAWN_INVUL = 2;
/* Пока пешка не отошла от базы, бить её нельзя. Без этого матч начинался с
   рывка охотника через центр на чужую пешку, а на маленьком поле выигрывает
   тот, кто быстрее сблизился, — танк и убийца, — и ни разбега, ни выбора. */
const SAFE_ZONE = 0.14;
/* Пешки идут по разным флангам, а не по прямой: по прямой они встречались
   в центре через шестнадцать секунд и всё решала первая драка. Боковая точка
   на середине пути уводит каждую на свой край, и места боя разнесены. */
const LANE_OFF = 5;
const BAR_W = 96;
const BAR_H = 14;
const BAR_LIFT = 58;
/* Дальше этой доли пути чужая пешка — угроза базе: бот-страж бросает своё
   дело и идёт её перехватывать. */
const DANGER = 0.5;

/**
 * «Превращение», 3 на 3.
 *
 * У каждой команды есть пешка: она идёт к чужой базе и, дойдя, становится
 * ферзём — это очко. Ходит она только пока рядом живой боец её команды, так
 * что двигать пешку — значит держаться вместе, а мешать ей — значит ловить
 * тройку на ходу. Удар по пешке — как по сейфу в Ограблении: бойцы,
 * снаряды, лучи и взрывы бьют её через `objectives`, режиму остаётся только
 * решить, что при этом происходит.
 *
 * Победа — два превращения. Время вышло — побеждает тот, у кого их больше,
 * а при равенстве — чья пешка зашла дальше.
 */
export class Promotion {
  constructor(game) {
    this.id = 'promotion';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    this.left = MATCH;
    this.spawns = [[], []];
    this.score = [0, 0];
    this.captured = [0, 0];   // сколько пешек соперника команда взяла
    this.cheer = null;        // кадр после превращения: { t, team }
    const m = game.map;
    /* Пешка команды стоит у метки своей базы, клетка превращения — у метки
       чужой: те же метки A/D, что у сейфов, чтобы редактору не требовались
       новые. Нет меток — берём середины краёв, и карта без разметки играется. */
    const own = m.marks('safe1')[0] || { x: m.pxW / 2, y: m.pxH - m.ts * 4.5 };
    const enemy = m.marks('safe2')[0] || { x: m.pxW / 2, y: m.ts * 4.5 };
    this.objectives = [this.makePawn(0, own, enemy), this.makePawn(1, enemy, own)];
    for (const p of this.objectives) this.routePawn(p);
  }

  /**
   * Боковая точка маршрута. Сторона зависит от команды и номера розыгрыша:
   * в одном розыгрыше пешки всегда на разных краях, а в следующем меняются,
   * чтобы ни одна команда не привыкала к «своему» флангу.
   */
  routePawn(p) {
    const m = this.game.map;
    const side = (p.team + this.score[0] + this.score[1]) % 2 ? 1 : -1;
    const cx = Math.floor((p.startX + side * LANE_OFF * m.ts) / m.ts);
    const cy = Math.floor((p.startY + p.goalY) / 2 / m.ts);
    for (let r = 0; r < 5; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !m.inside(cx + dx, cy + dy) || m.solid(cx + dx, cy + dy)) continue;
        p.via = { x: (cx + dx + 0.5) * m.ts, y: (cy + dy + 0.5) * m.ts };
        return;
      }
    }
    p.via = null;
  }

  /** Куда пешка идёт сейчас: боковая точка, пока не пройдена, потом цель. */
  aimOf(p) {
    return p.via || { x: p.goalX, y: p.goalY };
  }

  makePawn(team, start, goal) {
    return {
      objective: true, kind: 'pawn', team, name: 'ПЕШКА',
      x: start.x, y: start.y, r: PAWN_R, hitR: PAWN_HIT_R,
      vx: 0, vy: 0, inBush: false, exposeT: 0,
      maxHp: PAWN_BASE_HP, hp: PAWN_BASE_HP, baseHp: PAWN_BASE_HP,
      tough: 0, lostAt: 0, catchT: 0, boostT: 0,
      alive: true, invulT: 0, hitFlash: 0,
      startX: start.x, startY: start.y, goalX: goal.x, goalY: goal.y,
      progress: 0, fallT: 0, via: null,
      escorted: true, moving: false, stepT: 0,
    };
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);
    spawnTeams(game, this.spawns, {
      heroId, level, trophies,
      fallback: (team) => this.objectives[team],
      each: (b, i) => { b.pawnLane = i - 1; },
    });
    /* Здоровье пешки растёт вместе с уровнем силы, как у сейфа: темп режима
       не должен зависеть от того, кто сколько прокачал. */
    const mul = game.brawlers.reduce((sum, b) => sum + powerMul(b.level), 0) / game.brawlers.length;
    const hp = Math.round(PAWN_BASE_HP * mul);
    for (const p of this.objectives) p.hp = p.maxHp = p.baseHp = hp;
  }

  get introHint() { return 'ПРОВЕДИ ПЕШКУ'; }
  inSafe() { return true; }
  respawnLeft(b) { return Math.max(0, RESPAWN - b.deathT); }
  onCrateBroken() {}

  respawnPoint(b) {
    const pool = this.spawns[b.team] || [];
    return pool[(b.pawnLane || 0) + 1] || pool[b.id % Math.max(1, pool.length)] || this.objectives[b.team];
  }

  update(dt) {
    if (this.game.pending) return;
    if (this.cheer) return this.updateCheer(dt);

    for (const b of this.game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT < RESPAWN) continue;
      const p = this.respawnPoint(b);
      this.game.respawn(b, p.x, p.y, INVUL);
    }

    for (const p of this.objectives) {
      this.updatePawn(p, dt);
      if (this.cheer) return;
    }

    this.left -= dt;
    if (this.left > 0) return;
    if (this.score[0] !== this.score[1]) return this.end(this.score[0] > this.score[1] ? 0 : 1);
    const [a, b] = this.objectives.map((p) => p.progress);
    this.end(Math.abs(a - b) < 0.05 ? -1 : (a > b ? 0 : 1));
  }

  updatePawn(p, dt) {
    p.invulT = Math.max(0, p.invulT - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.moving = false;

    if (!p.alive) {
      p.fallT -= dt;
      if (p.fallT <= 0) this.resetPawn(p);
      return;
    }

    const near = (ESCORT_R + p.r) ** 2;
    p.escorted = this.game.brawlers.some((b) => b.alive && b.team === p.team &&
      (b.x - p.x) ** 2 + (b.y - p.y) ** 2 <= near);

    const dx = p.goalX - p.x, dy = p.goalY - p.y;
    const d = Math.hypot(dx, dy);
    p.progress = clamp(1 - d / Math.hypot(p.goalX - p.startX, p.goalY - p.startY), 0, 1);
    if (d <= GOAL_R) return this.promote(p);
    if (!p.escorted) return;

    /* Идёт по полю расстояний, как бот (ai/navgrid.js): ни одной карте не
       нужна разметка пути, достаточно двух меток. В клетке цели поля нет —
       остаток пути прямой. */
    if (p.via && Math.hypot(p.via.x - p.x, p.via.y - p.y) < this.game.map.ts) p.via = null;
    const aim = this.aimOf(p);
    const ax = aim.x - p.x, ay = aim.y - p.y, ad = Math.hypot(ax, ay) || 1;
    const dir = pathDir(this.game.map, p.x, p.y, aim.x, aim.y) || { x: ax / ad, y: ay / ad };
    /* Наверстывание кончается, как только пешка дошла до места взятия; ускорение
       взявшей команды тикает только на ходу, чтобы не сгорать у пешки без охраны. */
    let mul = 1;
    if (p.catchT > 0 && p.progress < p.lostAt) { mul = CATCH_MUL; p.catchT -= dt; } else p.catchT = 0;
    if (p.boostT > 0) { mul = Math.max(mul, BOOST_MUL); p.boostT -= dt; }
    p.x += dir.x * SPEED * mul * dt;
    p.y += dir.y * SPEED * mul * dt;
    p.moving = true;
    p.stepT += dt;
  }

  resetPawn(p) {
    p.x = p.startX; p.y = p.startY;
    p.maxHp = Math.round(p.baseHp * (1 + TOUGH * p.tough));
    p.hp = p.maxHp;
    p.alive = true;
    p.progress = 0;
    p.fallT = 0;
    p.invulT = PAWN_INVUL;
    this.routePawn(p);
  }

  /**
   * Удар по пешке. Порогов нет — это не сейф, который держит оборону: пешку
   * берут, и она возвращается на старт, потеряв пройденное.
   */
  damageObjective(p, dmg, src) {
    if (!p.alive || p.invulT > 0 || p.progress < SAFE_ZONE || this.cheer) return 0;
    const taken = Math.min(p.hp, dmg);
    if (taken <= 0) return 0;
    p.hp -= taken;
    p.hitFlash = 0.14;
    if (src) { src.combatT = 0; src.safeDmg += taken; }
    this.game.fx.floater(p.x, p.y - BAR_LIFT - 22, '-' + Math.round(taken), TH.dmgText, 20);
    this.game.onHit(p, taken, src);
    if (p.hp <= 0.001) this.capture(p);
    return taken;
  }

  /** Пешку взяли: пропадает, через FALL секунд встаёт на старт. */
  capture(p) {
    p.hp = 0;
    p.alive = false;
    p.moving = false;
    p.fallT = FALL;
    p.tough = Math.min(TOUGH_MAX, p.tough + 1);
    p.lostAt = p.progress;
    p.catchT = CATCH_T;
    const taker = this.objectives[1 - p.team];
    if (taker.alive) taker.boostT = BOOST_T;
    this.captured[1 - p.team]++;
    this.game.fx.ring(p.x, p.y, '#ffffff', p.r, 120, 0.5);
    this.game.cues.teamBurst(p.team, p.x, p.y, 22, 280, 0.6);
    this.game.fx.floater(p.x, p.y - 40, 'ПЕШКА ВЗЯТА', '#ffe57a', 24);
  }

  /** Дошла до клетки превращения: очко, кадр с надписью, потом новый розыгрыш. */
  promote(p) {
    this.score[p.team]++;
    this.cheer = { t: 0, team: p.team, won: this.score[p.team] >= WIN ? p.team : -1 };
    this.game.hold = CHEER;
    this.game.fx.ring(p.x, p.y, '#ffe57a', p.r, 190, 0.8);
    this.game.cues.teamBurst(p.team, p.x, p.y, 34, 340, 0.8);
    this.game.cues.teamRing(p.team, p.x, p.y, 10, 220, 0.5);
    this.game.cues.goal(p.team);
  }

  updateCheer(dt) {
    this.cheer.t += dt;
    // пауза держится ровно столько, сколько держится надпись
    this.game.hold = Math.max(this.game.hold, 0.05);
    if (this.cheer.t < CHEER) return;
    const won = this.cheer.won;
    this.cheer = null;
    this.game.hold = 0;
    if (won >= 0) this.end(won);
    else this.resetRound();
  }

  /**
   * Новый розыгрыш: обе пешки на старт, обе тройки на свои точки. Живой
   * с пешкой рядом не оставляют: тот, кто прошёл поле, получил бы фору на
   * следующем.
   */
  resetRound() {
    for (const p of this.objectives) { p.tough = 0; p.lostAt = 0; p.catchT = 0; p.boostT = 0; }
    for (const p of this.objectives) this.resetPawn(p);
    for (const p of this.objectives) p.invulT = 0;
    for (const b of this.game.brawlers) {
      const p = this.respawnPoint(b);
      this.game.respawn(b, p.x, p.y, 0);
    }
    for (const list of [this.game.bullets, this.game.beams, this.game.sweeps, this.game.waves, this.game.orbs, this.game.zones, this.game.pets]) list.length = 0;
    this.game.intro = 2.5;
  }

  end(winner) {
    this.winner = winner;
    this.game.endMatch(1.4);
  }

  resultFor(b) {
    return teamResult(b, this.winner, (mine, theirs) =>
      'Превращения ' + this.score[mine] + ' : ' + this.score[theirs] +
      ' · взято пешек: ' + this.captured[mine] + ' · убийств: ' + (b?.kills ?? 0));
  }

  /* ------------------------------------------------------------- боты */

  /**
   * Куда идёт бот. Роль у каждого из тройки своя и постоянная: крайний
   * слева — охотник за чужой пешкой, остальные ведут свою. Охотник встречает
   * чужую пешку на подходе, охрана идёт чуть впереди своей и не отпускает её
   * далеко (`hold`): пешка без охраны стоит, и один зашедший вперёд боец
   * останавливает всю команду. Когда чужая пешка прошла полпути, или своей
   * нет, у всех одна цель — чужая пешка: гнаться за убийствами позже поздно.
   */
  botPlan(b) {
    const own = this.objectives[b.team], foe = this.objectives[1 - b.team];
    const ts = this.game.map.ts;
    const range = b.hero.stats.botRange;
    const d2 = (p) => (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
    const hunter = (b.pawnLane || 0) === -1;
    const danger = foe.alive && foe.progress >= DANGER;

    if (foe.alive && (hunter || danger || !own.alive)) {
      return {
        home: own,
        goal: { x: foe.x, y: foe.y, stopAt: Math.max(72, range * 0.82) },
        goalWhy: danger ? 'перехватывает пешку' : 'охотится за пешкой',
        attack: foe,
        objectiveFirst: d2(foe) > (range * 0.9) ** 2,
      };
    }

    if (!own.alive) {
      // обе пешки взяты или чужая падает: ждём у старта своей
      return { home: own, goal: { x: own.startX, y: own.startY, stopAt: 60 }, goalWhy: 'ждёт пешку' };
    }

    /* Впереди пешки, а не на ней: поиск пути ведёт её той же дорогой, и охрана,
       идущая на пару клеток вперёд, первой встречает то, что стоит на пути. */
    const aim = this.aimOf(own);
    const dir = pathDir(this.game.map, own.x, own.y, aim.x, aim.y) || { x: 0, y: -1 };
    const ahead = { x: own.x + dir.x * 2 * ts, y: own.y + dir.y * 2 * ts };
    const away = d2(own) > (ESCORT_R * 0.9) ** 2;
    return {
      home: own,
      goal: { x: ahead.x, y: ahead.y, stopAt: 56 },
      goalWhy: away ? 'идёт к пешке' : 'ведёт пешку',
      attack: foe.alive && d2(foe) < (range * 0.8) ** 2 ? foe : null,
      objectiveFirst: away,
      hold: { x: own.x, y: own.y, r: ESCORT_R * 0.85 },
    };
  }

  /* ---------------------------------------------------------- рисунок */

  /** Клетки превращения и путь, который пешка проходит дальше. */
  drawFloor(ctx, t) {
    for (const p of this.objectives) {
      const color = TEAMS[this.game.side(p.team)].color;
      this.drawPath(ctx, p, color);
      drawPromotionSquare(ctx, p.goalX, p.goalY, color, t);
      if (p.team === (this.game.player?.team ?? 0) && p.alive) {
        ctx.save();
        ctx.globalAlpha = p.escorted ? 0.2 : 0.4;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 10]);
        ctx.lineDashOffset = -t * 14;
        circ(ctx, p.x, p.y, ESCORT_R); ctx.stroke();
        ctx.restore();
      }
    }
  }

  /** Пунктир от пешки до цели — по тому же полю расстояний, по которому она идёт. */
  drawPath(ctx, p, color) {
    if (!p.alive) return;
    const m = this.game.map;
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 16]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    let x = p.x, y = p.y;
    for (const aim of p.via ? [p.via, { x: p.goalX, y: p.goalY }] : [{ x: p.goalX, y: p.goalY }]) {
      for (let i = 0; i < 60 && Math.hypot(aim.x - x, aim.y - y) > m.ts; i++) {
        const dir = pathDir(m, x, y, aim.x, aim.y);
        if (!dir) break;
        x += dir.x * m.ts * 0.9; y += dir.y * m.ts * 0.9;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(aim.x, aim.y);
      x = aim.x; y = aim.y;
    }
    ctx.stroke();
    ctx.restore();
  }

  drawObjects(ctx, t) {
    for (const p of this.objectives) {
      const color = TEAMS[this.game.side(p.team)].color;
      if (!p.alive) { drawFallen(ctx, p, color, t); continue; }
      drawPawn(ctx, p.x, p.y - (p.moving ? Math.abs(Math.sin(p.stepT * 7)) * 5 : 0),
        color, p.hitFlash > 0, 1, p.invulT > 0 || p.progress < SAFE_ZONE ? t : null);
    }
  }

  drawBars(ctx, t) {
    const own = this.game.player ? this.game.player.team : 0;
    for (const p of this.objectives) {
      if (!p.alive) continue;
      const k = clamp(p.hp / p.maxHp, 0, 1);
      const x = p.x - BAR_W / 2, top = p.y - BAR_LIFT;
      ctx.save();
      ctx.fillStyle = TH.hpBack;
      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2); ctx.fill();
      ctx.save();
      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2); ctx.clip();
      ctx.fillStyle = p.team === own ? TH.hpTeam : TH.hpEnemy;
      ctx.fillRect(x, top, BAR_W * k, BAR_H);
      ctx.restore();
      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2); ink(ctx, 2.6);
      ctx.textAlign = 'center';
      /* Свою пешку без охраны подписываем: стоит она не потому, что сломалась,
         а потому что рядом никого, и без подсказки это не сразу понятно. */
      if (!p.escorted && p.team === own) hudText(ctx, 'НУЖНА ОХРАНА', p.x, top - 8, 14, '#ffe57a');
      else hudText(ctx, String(Math.ceil(p.hp)), p.x, top - 6, 14);
      ctx.restore();
    }
  }

  drawZone() {}

  drawHud(ctx, w, h) {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let team = 0; team < 2; team++) {
      const i = this.game.side(team);   // свои слева и синие, в какой бы команде мира ни были
      const side = i === 1;
      const p = this.objectives[team];
      const bx = blockX(w, side, HUD.icon);
      teamBadge(ctx, bx, TEAMS[i].color, 'pawn');
      /* Полоска — не счёт, а путь: сколько превращений уже есть плюс
         пройденная доля пешки. Деления — по превращениям. */
      teamBar(ctx, {
        x: side ? bx - 10 - HUD.bar : bx + HUD.icon + 10,
        y: HUD.top + 8, w: HUD.bar, h: HUD.barH, side, steps: WIN,
        color: i === 0 ? '#54d8f2' : '#ff5d68',
        k: (this.score[team] + (p.alive ? p.progress : 0)) / WIN,
        text: this.score[team] + ' / ' + WIN,
      });
      const note = !p.alive ? 'ПЕШКА ВЗЯТА ' + Math.ceil(p.fallT)
        : !p.escorted ? 'ЖДЁТ ОХРАНУ' : '';
      if (note) {
        ctx.textAlign = side ? 'right' : 'left';
        hudText(ctx, note, side ? bx : bx + HUD.icon, HUD.top + 77, 15, '#ffe57a');
      }
    }
    matchClock(ctx, w / 2, this.left);

    if (this.cheer) {
      const mine = this.cheer.team === (this.game.player?.team ?? 0);
      ctx.textAlign = 'center';
      hudText(ctx, mine ? 'ТВОЯ ПЕШКА СТАЛА ФЕРЗЁМ!' : 'ПЕШКА СОПЕРНИКА СТАЛА ФЕРЗЁМ', w / 2, h * 0.3, 40,
        mine ? '#ffe57a' : '#ffb0b0');
    }
    ctx.restore();
  }

  /* Где на этом краю кончается табло, для ленты выбываний: под подписью
     состояния пешки. */
  feedTop(side) {
    const team = this.game.side(0) === side ? 0 : 1;
    const p = this.objectives[team];
    return !p.alive || !p.escorted ? HUD.top + 88 : null;
  }
}

/** Клетка превращения: шашечная плитка с короной, цвета команды, чья пешка идёт сюда. */
function drawPromotionSquare(ctx, x, y, color, t) {
  ctx.save();
  ctx.translate(x, y);
  const s = 24;
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * s - s, cy = Math.floor(i / 2) * s - s;
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = (i + Math.floor(i / 2)) % 2 ? '#ffffff' : color;
    ctx.fillRect(cx, cy, s, s);
  }
  ctx.globalAlpha = 0.55 + Math.sin(t * 3) * 0.12;
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(-s, -s, s * 2, s * 2);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#ffe57a';
  ctx.beginPath();
  ctx.moveTo(-14, 8); ctx.lineTo(-16, -8); ctx.lineTo(-7, -1); ctx.lineTo(0, -12);
  ctx.lineTo(7, -1); ctx.lineTo(16, -8); ctx.lineTo(14, 8); ctx.closePath();
  ctx.fill(); ink(ctx, 3);
  ctx.restore();
}

/** Взятая пешка: на месте старта — прозрачная фигура и отсчёт возвращения. */
function drawFallen(ctx, p, color) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  drawPawn(ctx, p.startX, p.startY, color, false, 1, null);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  hudText(ctx, String(Math.max(1, Math.ceil(p.fallT))), p.startX, p.startY + 6, 22);
  ctx.restore();
}

/**
 * Шахматная пешка: круглая голова, воротник, колоколом тело и плинт. Цвет
 * команды — на всём теле: пешка должна читаться и издалека, и из толпы.
 */
export function drawPawn(ctx, x, y, color, flash = false, scale = 1, glowT = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,.26)';
  ctx.beginPath(); ctx.ellipse(0, 24, 26, 9, 0, 0, Math.PI * 2); ctx.fill();

  const fill = flash ? '#ffffff' : color;
  const lit = flash ? '#ffffff' : 'rgba(255,255,255,.4)';

  // плинт
  ctx.fillStyle = fill;
  rr(ctx, -22, 14, 44, 11, 5); ctx.fill(); ink(ctx, 4);
  // тело-колокол
  ctx.beginPath();
  ctx.moveTo(-17, 15); ctx.quadraticCurveTo(-11, -2, -7, -10);
  ctx.lineTo(7, -10); ctx.quadraticCurveTo(11, -2, 17, 15); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ink(ctx, 4);
  ctx.fillStyle = lit;
  ctx.beginPath(); ctx.moveTo(-11, 12); ctx.quadraticCurveTo(-7, 0, -4, -7); ctx.lineTo(-1, -7);
  ctx.quadraticCurveTo(-5, 2, -7, 12); ctx.closePath(); ctx.fill();
  // воротник
  ctx.fillStyle = fill;
  rr(ctx, -13, -14, 26, 8, 4); ctx.fill(); ink(ctx, 3.5);
  // голова
  circ(ctx, 0, -25, 11); ctx.fillStyle = fill; ctx.fill(); ink(ctx, 4);
  ctx.fillStyle = lit; circ(ctx, -4, -29, 3.5); ctx.fill();

  if (glowT !== null) {
    ctx.globalAlpha = 0.5 + Math.sin(glowT * 10) * 0.15;
    ctx.strokeStyle = '#ecfbff'; ctx.lineWidth = 4;
    circ(ctx, 0, -2, 34); ctx.stroke();
  }
  ctx.restore();
}
