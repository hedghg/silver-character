import { TH, rr, circ, ink } from '@as/render/theme.js';
import { HUD, blockX, hudText, matchClock, teamBadge, teamBar } from '@as/render/scorebar.js';
import { clamp, dist2, TAU } from '@as/core/math.js';
import { spawnGem } from '@as/entities/gem.js';
import { canSee } from '@as/ai/perception.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult } from '@as/modes/teams.js';

export const NEED = 10;      // кристаллов на команду для победы
const HOLD = 15;             // сколько секунд их надо продержать
const MATCH = 180;           // длина матча
/* Тайминги — костяк режима, и они завязаны на дорогу от спавна до шахты.
   Она занимает около семи секунд, ровно столько же тикает шахта: первый
   кристалл лежит у неё под боком уже к тому моменту, как обе тройки добежали,
   а второй падает прямо у них на глазах. Дальше вся игра идёт по этому такту —
   каждые семь секунд появляется повод сойтись снова. */
const FIRST = 0;             // первый кристалл выходит сразу по свистку
const EVERY = 7;             // и дальше — раз в столько секунд
const SIDE = 144;            // на сколько кристалл отлетает от шахты, три тайла
const IN_PLAY = 20;          // больше кристаллов в игре шахта не выпускает
const RESPAWN = 5.0;         // столько ждёт убитый
const INVUL = 2.0;           // и столько неуязвим после возвращения
/* С какого чужого счёта боты идут отбивать кристаллы, не дожидаясь отсчёта:
   к десятому такая тройка дойдёт за пару выпадений. */
const CHASE_AT = 7;
/* Бот, несущий столько, в погоню не идёт — он и есть то, что надо беречь. */
const CARRY_SAFE = 4;

export const TEAMS = [
  { color: '#4ec3ff', name: 'СИНИЕ' },
  { color: '#ff6a6a', name: 'КРАСНЫЕ' },
];


/**
 * «Захват кристаллов», 3 на 3.
 *
 * Кристаллы растут из шахты в центре и лежат на земле, пока их не подобрали.
 * Команде нужно набрать десять и продержать пятнадцать секунд — и вся игра
 * идёт из этого одного правила. Набрав десятый, команда перестаёт хотеть боя:
 * ей выгодно разорвать дистанцию и досидеть. Отстающей, наоборот, драка
 * становится единственным выходом — кристаллы нельзя отобрать иначе, чем
 * убив того, кто их несёт.
 *
 * Поэтому носитель — не игрок с добычей, а мишень: всё, что он набрал,
 * вываливается на землю там, где его убили, и достаётся тому, кто первым дошёл.
 */
export class GemGrab {
  constructor(game) {
    this.id = 'gems';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    const m = game.map;
    /* Шахта стоит там, где её пометили на карте, а если не пометили — в
       центре поля. Второе годится ровно для симметричных арен, и до появления
       редактора других не было. */
    const mine = m.marks('mine')[0];
    this.mine = mine ? { x: mine.x, y: mine.y } : { x: m.pxW / 2, y: m.pxH / 2 };
    this.spawnT = FIRST;
    this.left = MATCH;
    this.side = game.rng.combat.chance(0.5) ? -1 : 1;   // с какой стороны выпадет первый
    /* Своя половина — та, где твои точки возрождения. Пока их не расставили,
       держим прежнее допущение (карта вытянута вверх-вниз): расстановка
       уточнит `home` в `spawn`, но `botPlan` не должен спотыкаться о пустоту,
       если его спросят раньше. */
    this.teams = [
      { gems: 0, hold: HOLD, home: { x: m.pxW / 2, y: m.pxH * 0.76 } },
      { gems: 0, hold: HOLD, home: { x: m.pxW / 2, y: m.pxH * 0.24 } },
    ];
    this.spawns = [[], []];
  }

  /* ---------- расстановка ---------- */

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);

    /* Куда отступать: на полпути от шахты к своим точкам возрождения. Не к
       самим точкам — там уже спина к стене и никакого влияния на шахту, — а
       именно в свою половину. Раньше тут стояли доли высоты поля; они дают
       ровно то же самое, но только пока спавны строго сверху и снизу. */
    for (let i = 0; i < 2; i++) {
      const pts = this.spawns[i];
      if (!pts.length) continue;
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      this.teams[i].home = {
        x: (this.mine.x + cx) / 2,
        y: (this.mine.y + cy) / 2,
      };
    }

    spawnTeams(game, this.spawns, { heroId, level, trophies });
  }

  /** Куда вернуть убитого: своя точка, самая дальняя от живых чужих. */
  respawnPoint(b) {
    /* Пустой список — не «нет команды», а карта, на которой её точек не
       нарисовали. Пустым он остаётся до конца матча, поэтому проверять его
       надо здесь, а не только в расстановке. */
    const own = this.spawns[b.team];
    const pts = own && own.length ? own
      : (this.spawns[0].length ? this.spawns[0] : this.game.map.spawns);
    if (!pts.length) return { x: this.mine.x, y: this.mine.y };
    let best = pts[0], bestD = -1;
    for (const p of pts) {
      let d = Infinity;
      for (const o of this.game.brawlers) {
        if (!o.alive || o.team === b.team) continue;
        d = Math.min(d, dist2(p.x, p.y, o.x, o.y));
      }
      if (d > bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /* ---------- ход матча ---------- */

  inSafe() { return true; }

  update(dt) {
    const game = this.game;
    if (game.pending) return;   // результат уже объявлен — счёт замирает на экране

    // шахта роняет кристалл раз в EVERY секунд, пока их не слишком много
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = EVERY;
      /* Считаем и лежащие, и унесённые: иначе при вялой игре земля к концу
         матча покрывается кристаллами и десятку набирает случайный прохожий. */
      const inPlay = game.gems.length + this.teams[0].gems + this.teams[1].gems;
      if (inPlay < IN_PLAY) this.popGem();
    }

    // счёт: кристаллы считаются не у команды, а в карманах её бойцов
    this.teams[0].gems = 0;
    this.teams[1].gems = 0;
    for (const b of game.brawlers) {
      if (b.team != null && b.gems) this.teams[b.team].gems += b.gems;
    }

    // возвращение убитых
    for (const b of game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT >= RESPAWN) {
        const p = this.respawnPoint(b);
        game.respawn(b, p.x, p.y, INVUL);
      }
    }

    /* Отсчёт удержания. Он идёт у каждой команды свой и сбрасывается целиком,
       как только кристаллов стало меньше десяти: донести десятый мало,
       его ещё надо не отдать. */
    let winner = -1, both = false;
    for (let i = 0; i < 2; i++) {
      const t = this.teams[i];
      if (t.gems >= NEED) {
        const was = Math.ceil(t.hold);
        t.hold -= dt;
        if (t.hold > 0 && Math.ceil(t.hold) !== was) this.tick(i, Math.ceil(t.hold));
        if (t.hold <= 0) { if (winner >= 0) both = true; winner = i; }
      } else if (t.hold < HOLD) {
        this.game.cues.teamFloater(i, this.mine.x, this.mine.y - 40, 'ОТСЧЁТ СБРОШЕН', 22);
        t.hold = HOLD;
      }
    }
    if (winner >= 0) { this.end(both ? -1 : winner); return; }

    this.left -= dt;
    if (this.left <= 0) {
      const a = this.teams[0].gems, b = this.teams[1].gems;
      this.end(a === b ? -1 : (a > b ? 0 : 1));
    }
  }

  /** Обратный отсчёт вслух: последние пять секунд — каждую, до этого через пять. */
  tick(team, left) {
    if (left > 5 && left % 5 !== 0) return;
    this.game.cues.teamFloater(team, this.mine.x, this.mine.y - 26, String(left), 30);
  }

  /**
   * Кристалл не остаётся в шахте, а отлетает от неё — и стороны чередуются.
   * Из-за этого за ним всегда надо сделать несколько шагов в конкретную
   * сторону, а не просто стоять в центре; и обе тройки заранее знают, куда
   * упадёт следующий, — значит, к нему можно готовиться, а не бежать наугад.
   */
  popGem() {
    const x = this.mine.x + SIDE * this.side;
    const y = this.mine.y;
    this.side = -this.side;
    spawnGem(this.game, x, y, this.game.rng.combat.rnd(-40, 40), this.game.rng.combat.rnd(-40, 40));
    this.game.fx.ring(this.mine.x, this.mine.y, '#8be9ff', 6, 54, 0.35);
    this.game.fx.ring(x, y, '#8be9ff', 4, 40, 0.4);
    this.game.fx.burst(x, y, '#8be9ff', 8, 130, 0.45);
  }

  /** Куда упадёт следующий — это видно всем заранее. */
  nextSpot() {
    return { x: this.mine.x + SIDE * this.side, y: this.mine.y };
  }

  end(winner) {
    this.winner = winner;
    this.game.endMatch(1.4);
  }

  resultFor(b) {
    const t = this.teams;
    return teamResult(b, this.winner, (mine, theirs) =>
      'Кристаллы ' + t[mine].gems + ' : ' + t[theirs].gems +
      ' · у тебя: ' + (b?.gems ?? 0) + ' · убийств: ' + (b?.kills ?? 0));
  }

  /** Сколько убитому ещё ждать — по этому числу считает секунды и HUD. */
  respawnLeft(b) { return Math.max(0, RESPAWN - b.deathT); }

  get introHint() { return 'ДО ШАХТЫ СЕМЬ СЕКУНД'; }

  /* ---------- события ---------- */

  /** Убитый роняет всё, что нёс, прямо на месте — и это главный размен режима. */
  onKill(b) {
    const drop = b.gems;
    b.gems = 0;
    for (let i = 0; i < drop; i++) {
      const a = (i / drop) * TAU + this.game.rng.combat.float();
      spawnGem(this.game, b.x, b.y, Math.cos(a) * 120, Math.sin(a) * 120);
    }
    if (drop > 0) this.game.fx.floater(b.x, b.y - 52, '-' + drop + ' ◆', '#8be9ff', 26);
  }

  /** Ящики здесь — просто укрытие: кубов силы в командном режиме нет. */
  onCrateBroken() {}

  /* ---------- подсказки ботам ---------- */

  /**
   * Всё, что бот знает про режим, он получает отсюда — сам он про кристаллы
   * не знает ничего. Здесь же живёт вся командная игра: за кем гоняться,
   * кого прикрывать и когда переставать лезть вперёд.
   */
  botPlan(b) {
    const t = this.teams[b.team];
    const plan = { home: t.home };

    // чужой носитель — цель поважнее случайного встречного
    let theirs = null, ours = null;
    for (const o of this.game.brawlers) {
      if (!o.alive || !o.gems) continue;
      if (o.team !== b.team) { if (!theirs || o.gems > theirs.gems) theirs = o; }
      else if (o !== b) { if (!ours || o.gems > ours.gems) ours = o; }
    }
    if (theirs && theirs.gems >= 3) plan.focus = theirs;

    // кристалл под ногами стоит того, чтобы за ним сходить прямо из боя
    plan.lure = this.nearestGem(b, 320);

    if (t.gems >= NEED && ours && ours.gems > b.gems) {
      // счёт набран — держимся возле своего носителя, а не лезем вперёд
      plan.goal = { x: ours.x, y: ours.y, stopAt: 90 };
      plan.goalWhy = 'прикрывает ' + ours.name;
    } else if (t.gems >= NEED) {
      plan.goal = { x: t.home.x, y: t.home.y, stopAt: 80 };
      plan.goalWhy = 'держит счёт';
    } else if (this.mustChase(b, t, theirs)) {
      /* Чужая тройка набрала своё и отходит досиживать. Сидеть у шахты и
         собирать новые тут бесполезно: семь секунд на кристалл против
         пятнадцати секунд отсчёта — не догнать. Счёт у неё можно отобрать
         только убив носителя, и живой игрок в этот момент бежит за ним.
         Где носитель, бот знает, только пока видит его; не видит — идёт
         туда, куда отходят все, на чужую половину. */
      const foeHome = this.teams[1 - b.team].home;
      const see = theirs && canSee(b, theirs, this.game.map);
      const at = see ? theirs : foeHome;
      plan.goal = { x: at.x, y: at.y, stopAt: see ? b.hero.stats.range * 0.7 : 60 };
      plan.goalWhy = see ? 'догоняет ' + theirs.name + ' с кристаллами' : 'идёт отбивать кристаллы';
      plan.focus = theirs || plan.focus;
    } else {
      const gem = this.nearestGem(b, 1e6);
      if (gem) {
        plan.goal = { x: gem.x, y: gem.y, stopAt: 8 };
        plan.goalWhy = 'кристалл';
      } else {
        const n = this.nextSpot();
        plan.goal = { x: n.x, y: n.y, stopAt: 48 };
        plan.goalWhy = 'ждёт выпадения';
      }
    }
    return plan;
  }

  /**
   * Пора ли бросать шахту и идти за чужими кристаллами. Всегда — когда у них
   * тикает отсчёт. Раньше — когда они близко к десяти и впереди: к десятому
   * они дойдут быстрее, чем мы соберём своё. Свой крупный носитель не идёт:
   * лезть с кристаллами в чужую половину — нести их в подарок.
   */
  mustChase(b, t, theirs) {
    const foe = this.teams[1 - b.team];
    if (b.gems >= CARRY_SAFE) return false;
    if (foe.gems >= NEED) return true;
    return foe.gems >= CHASE_AT && foe.gems > t.gems && !!theirs && theirs.gems >= 3;
  }

  nearestGem(b, radius) {
    let best = null, bestD = radius * radius;
    for (const g of this.game.gems) {
      const d = dist2(b.x, b.y, g.x, g.y);
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  }

  /* ---------- отрисовка ---------- */

  /** Шахта: рисуется прямо по земле, под всем остальным. */
  drawFloor(ctx, t) {
    const { x, y } = this.mine;
    const k = 1 - clamp(this.spawnT / EVERY, 0, 1);

    ctx.save();
    // свечение вокруг: центр карты должен тянуть к себе взгляд с любого края
    ctx.globalAlpha = 0.2 + 0.08 * Math.sin(t * 2);
    ctx.fillStyle = '#8be9ff';
    circ(ctx, x, y, 74); ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#5b5570';
    circ(ctx, x, y, 54); ctx.fill(); ink(ctx, 4);
    ctx.fillStyle = '#332e47';
    circ(ctx, x, y, 42); ctx.fill();

    // друза: три кристалла, средний дышит — по нему видно, что шахта живая
    gemShape(ctx, x - 15, y + 6, 11, '#4ec3ff');
    gemShape(ctx, x + 15, y + 8, 9, '#4ec3ff');
    gemShape(ctx, x, y - 4 - Math.sin(t * 2) * 2, 15, '#8be9ff');

    // дуга созревания следующего кристалла
    ctx.strokeStyle = '#8be9ff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(x, y, 48, -Math.PI / 2, -Math.PI / 2 + k * TAU);
    ctx.stroke();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /**
   * Поверх мира — только метка следующего выпадения. Она нарочно рисуется
   * последней, поверх кустов и бойцов: это не деталь земли, а объявление,
   * и обеим тройкам она видна одинаково. Куда упадёт следующий, известно
   * заранее; спорным остаётся только то, кто туда успеет.
   */
  drawZone(ctx) {
    const n = this.nextSpot();
    const k = 1 - clamp(this.spawnT / EVERY, 0, 1);
    const t = performance.now() / 1000;

    ctx.save();
    ctx.globalAlpha = 0.2 + 0.3 * k;
    ctx.fillStyle = '#8be9ff';
    circ(ctx, n.x, n.y, 20 + (1 - k) * 10); ctx.fill();
    ctx.globalAlpha = 0.55 + 0.4 * k;
    ctx.strokeStyle = '#cdf3ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -t * 26;
    circ(ctx, n.x, n.y, 20 + (1 - k) * 10); ctx.stroke();
    ctx.setLineDash([]);
    // призрак кристалла в метке: чем ближе выпадение, тем он плотнее
    ctx.globalAlpha = 0.25 + 0.6 * k;
    gemShape(ctx, n.x, n.y - 2 - Math.sin(t * 4) * 2, 9, '#8be9ff');
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, w) {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let team = 0; team < 2; team++) {
      const t = this.teams[team];
      const i = this.game.side(team);   // своя слева и синяя, в какой бы команде мира ни была
      const side = i === 1;
      const bx = blockX(w, side, HUD.icon);
      teamBadge(ctx, bx, TEAMS[i].color, 'gem', String(t.gems));
      const barX = side ? bx - 10 - HUD.bar : bx + HUD.icon + 10;
      teamBar(ctx, {
        x: barX, y: HUD.top + 8, w: HUD.bar, h: HUD.barH, side,
        color: TEAMS[i].color, k: t.gems / NEED, steps: NEED,
      });
      // счёт набран — сверху над полоской тикает удержание
      if (t.gems >= NEED) {
        ctx.textAlign = side ? 'right' : 'left';
        hudText(ctx, 'УДЕРЖАНИЕ ' + Math.ceil(t.hold),
          side ? barX + HUD.bar : barX, HUD.top + 78, 18, TEAMS[i].color);
      }
    }
    matchClock(ctx, w / 2, this.left);
    ctx.restore();
  }

  /* Где на этом краю кончается табло, для ленты выбываний (render/killfeed.js):
     под полоской набравшей команды тикает «УДЕРЖАНИЕ». */
  feedTop(side) {
    const team = this.game.side(0) === side ? 0 : 1;
    return this.teams[team].gems >= NEED ? HUD.top + 88 : null;
  }
}

/** Гранёный кристалл — им рисуются и лежащие на земле, и значки в шахте. */
export function gemShape(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.72, y - r * 0.25);
  ctx.lineTo(x + r * 0.45, y + r * 0.85);
  ctx.lineTo(x - r * 0.45, y + r * 0.85);
  ctx.lineTo(x - r * 0.72, y - r * 0.25);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ink(ctx, Math.max(2, r * 0.34));
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.85);
  ctx.lineTo(x + r * 0.34, y - r * 0.15);
  ctx.lineTo(x, y + r * 0.6);
  ctx.closePath();
  ctx.fill();
}
