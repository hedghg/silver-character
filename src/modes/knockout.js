import { TH } from '@as/render/theme.js';
import { hudText, matchClock, icon } from '@as/render/scorebar.js';
import { drawPortraitArt } from '@as/render/portrait-art.js';
import { makeBot } from '@as/ai/bot.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult, openSpot, TEAM_SIZE } from '@as/modes/teams.js';
import { canSee } from '@as/ai/perception.js';
import { TAU } from '@as/core/math.js';
import { damageBrawler } from '@as/entities/brawler.js';
import { Showdown } from '@as/modes/showdown.js';
import { TileMap, mapToJson } from '@as/world/tilemap.js';
import { forgetPaths } from '@as/ai/navgrid.js';

const SMOKE_AT = 30;
const CLOSE_AT = 75;
const BREAK = 3;
/* Сколько секунд раунда боты идут своими флангами, а не в общую точку, и
   как далеко полоса уходит от середины — доля ширины карты в боковой оси.
   Дальше полосы сходятся: яд к тридцатой секунде всё равно сгоняет всех. */
const FLANK_TIME = 14;
const FLANK_SPAN = 0.3;

/** Ничья расходует раунд: история ограничена тремя записями, а не числом побед. */
export class Knockout {
  constructor(game) {
    this.id = 'knockout';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    this.originalMap = mapToJson(game.map);
    this.spawns = [[], []];
    this.score = [0, 0];
    this.rounds = [];
    this.elapsed = 0;
    this.pause = 0;
    this.zoneT = new Map();
    this.safe = { x0: 0, y0: 0, x1: game.map.pxW, y1: game.map.pxH };
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);
    /* Полоса бота — по месту старта: тройка стоит слева направо, и тот, кто
       начал слева, идёт слева (laneOf). Точку помним, а не читаем с бойца:
       к середине раунда он уже где угодно. */
    spawnTeams(game, this.spawns, {
      heroId, level, trophies, namesPerTeam: TEAM_SIZE,
      each: (b, i, p) => { b.koStart = { x: p.x, y: p.y }; },
    });
  }


  inSafe(x, y) { return Showdown.prototype.inSafe.call(this, x, y); }
  drawZone(ctx, view) { if (this.elapsed > SMOKE_AT) Showdown.prototype.drawZone.call(this, ctx, view); }
  onCrateBroken() {}

  update(dt) {
    const g = this.game;
    if (g.pending) return;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        g.hold = 0;
        if (Math.max(...this.score) >= 2 || this.rounds.length >= 3) this.end();
        else this.resetRound();
      }
      return;
    }
    this.elapsed += dt;
    const k = Math.min(1, Math.max(0, (this.elapsed - SMOKE_AT) / (CLOSE_AT - SMOKE_AT)));
    const m = g.map;
    this.safe = { x0: m.pxW * k / 2, y0: m.pxH * k / 2, x1: m.pxW * (1 - k / 2), y1: m.pxH * (1 - k / 2) };
    // Победителя проверяем после всех тиков: одновременная гибель обеих троек даёт ничью.
    for (const b of g.targets()) {
      if (!b.alive || this.inSafe(b.x, b.y)) { this.zoneT.delete(b); continue; }
      let acc = (this.zoneT.get(b) || 0) + dt;
      while (acc >= 0.5 && b.alive) {
        acc -= 0.5;
        damageBrawler(b, b.maxHp * 0.16, g, null);
        g.onPoison(b);
      }
      this.zoneT.set(b, acc);
    }
    g.spectator = this.spectate(g.player);
    const alive = [0, 1].map(t => g.brawlers.some(b => b.alive && b.team === t));
    if (!alive[0] || !alive[1]) {
      const winner = !alive[0] && !alive[1] ? -1 : alive[0] ? 0 : 1;
      this.rounds.push(winner);
      if (winner >= 0) this.score[winner]++;
      this.pause = BREAK;
      g.hold = BREAK;
    }
  }

  resetRound() {
    const g = this.game;
    // Новая копия возвращает укрытия; старые пути, снаряды и компаньоны не переходят в следующий раунд.
    g.map = new TileMap(this.originalMap);
    forgetPaths();
    for (const key of ['bullets', 'beams', 'waves', 'orbs', 'zones', 'pickups', 'gems', 'pets']) g[key].length = 0;
    const indices = [0, 0];
    for (const b of g.brawlers) {
      const pool = this.spawns[b.team].length ? this.spawns[b.team] : g.map.spawns;
      const p = pool[indices[b.team]++ % pool.length] || g.map.center(1, 1);
      g.respawn(b, p.x, p.y);
      b.superAiming = false;
      /* Бот на новый раунд делается заново — состояние, цель и укрытие
         прошлого раунда к новой карте отношения не имеют. Навык при этом
         переносится: за той стороной все три раунда играют одни и те же
         шестеро, и меняться в силе посреди матча они не должны. */
      if (b.bot) b.bot = makeBot(b.bot.skill, b.bot.rng);   // поток тот же: бот тот же
    }
    this.elapsed = 0;
    this.zoneT.clear();
    this.safe = { x0: 0, y0: 0, x1: g.map.pxW, y1: g.map.pxH };
    g.spectator = null;
    g.intro = 3;
  }

  /**
   * Кого смотрит выбывший до конца раунда: живого из своей команды.
   * Методом, а не строкой в update: клиент сетевого матча спрашивает это
   * для своего бойца сам — сервер считает `spectator` только для одного.
   */
  spectate(b) {
    if (!b || b.alive) return null;
    return this.game.brawlers.find((o) => o.alive && o.team === b.team) || null;
  }

  end() {
    const [a, b] = this.score;
    this.winner = a === b ? -1 : (a > b ? 0 : 1);
    this.game.endMatch(0.2);
  }

  resultFor(b) {
    return teamResult(b, this.winner, (mine, theirs) =>
      'Нокаут · ' + this.score[mine] + ' : ' + this.score[theirs] + ' · раундов: ' + this.rounds.length);
  }

  /**
   * Раньше все шестеро шли в центр, и на картах, где обход с флангов выгоднее
   * лобовой, тройки сталкивались толпой посередине. Теперь у каждого бота
   * своя полоса — по тому, где он встал на старте, — и до первой встречи
   * он идёт по ней, а не в общую точку. А когда враг остался один, вся
   * тройка заходит к нему с разных сторон (`pincer`), а не стоит цепочкой
   * за первым: человек в таком раунде не добивает по очереди, а зажимает.
   *
   * Обе подсказки — только куда идти: видит бот врага или нет, по-прежнему
   * решает его зрение, а кто «последний», режим берёт из того, что видит
   * хоть один из тройки (союзники в одном кадре и говорят друг другу).
   */
  botPlan(b) {
    const g = this.game, map = g.map;
    const mid = { x: map.pxW / 2, y: map.pxH / 2 };
    const plan = { home: mid, goalSoft: true, escape: this.inSafe(b.x, b.y) ? null : mid };

    const mates = g.brawlers.filter((o) => o.team === b.team);
    const alive = mates.filter((o) => o.alive);
    const foes = g.brawlers.filter((o) => o.team !== b.team && o.alive);

    // ---- клещи: врагов меньше, чем нас, и кого-то из них видно
    if (foes.length && foes.length < alive.length) {
      const seen = foes.filter((f) => alive.some((o) => canSee(o, f, map)));
      const mine = b.bot.sight.target;
      const prey = seen.length ? this.nearestTo(b, seen) : (mine && mine.alive && mine.team !== b.team ? mine : null);
      if (prey) {
        const slot = this.pincerSpot(b, prey, alive);
        plan.goal = { x: slot.x, y: slot.y, stopAt: 40 };
        plan.goalWhy = foes.length === 1 ? 'зажимает ' + prey.name + ' с фланга' : 'заходит на ' + prey.name;
        plan.pincer = slot;
        plan.focus = prey;
        return plan;
      }
    }

    // ---- до встречи: каждый идёт своей полосой
    const lane = this.laneOf(b, mates);
    if (lane && this.elapsed < FLANK_TIME) {
      const f = this.flankSpot(b, lane);
      plan.goal = { x: f.x, y: f.y, stopAt: 96 };
      plan.goalWhy = (lane < 0 ? 'левым' : 'правым') + ' флангом';
      return plan;
    }

    // ---- потом сходятся к середине, но не в одну точку: каждый со своей стороны
    const f = lane ? this.flankSpot(b, lane, 0.35) : mid;
    plan.goal = { x: f.x, y: f.y, stopAt: 120 };
    plan.goalWhy = 'занимает центр';
    return plan;
  }

  nearestTo(p, list) {
    let best = null, bestD = Infinity;
    for (const o of list) {
      const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  /**
   * Ось «от своих к чужим» и полоса бойца: -1 слева, 1 справа, 0 — центр
   * (тогда флангом он не идёт). Полосу даёт место на старте: тройка встаёт
   * слева направо, и тот, кто начал слева, идёт слева. Всего живых меньше
   * трёх — флангов не делим: двое с одним врагом и так не толпа.
   */
  laneOf(b, mates) {
    if (mates.length < TEAM_SIZE || mates.some((o) => !o.koStart)) return 0;
    const side = this.sideAxis(b);
    const key = (o) => o.koStart.x * side.x + o.koStart.y * side.y;
    const order = [...mates].sort((p, q) => key(p) - key(q));
    const i = order.indexOf(b);
    return i === 0 ? -1 : i === order.length - 1 ? 1 : 0;
  }

  /** Единичный вектор поперёк линии «свои стартовые точки → чужие». */
  sideAxis(b) {
    const own = this.spawns[b.team], foe = this.spawns[1 - b.team];
    const c = (list) => list.length
      ? { x: list.reduce((s, p) => s + p.x, 0) / list.length, y: list.reduce((s, p) => s + p.y, 0) / list.length }
      : { x: this.game.map.pxW / 2, y: this.game.map.pxH / 2 };
    const a = c(own), f = c(foe);
    const dx = f.x - a.x, dy = f.y - a.y, len = Math.hypot(dx, dy) || 1;
    return { x: -dy / len, y: dx / len };
  }

  /** Точка на своей полосе: от середины вбок на долю ширины карты в той же оси. */
  flankSpot(b, lane, k = 1) {
    const map = this.game.map;
    const side = this.sideAxis(b);
    const span = (Math.abs(side.x) * map.pxW + Math.abs(side.y) * map.pxH) * FLANK_SPAN * k;
    return openSpot(map, map.pxW / 2 + side.x * lane * span, map.pxH / 2 + side.y * lane * span);
  }

  /**
   * Где встать, чтобы зажать врага: на кольце вокруг него, а места на кольце
   * раздаются поровну и от стороны, откуда идёт тройка. Каждый берёт то место
   * из свободных, что ближе к нему, — так никто не пересекает чужой путь.
   * Радиус — рабочая дистанция самого бойца: зажимают огнём, а не вплотную.
   */
  pincerSpot(b, prey, alive) {
    const map = this.game.map;
    const n = alive.length;
    const cx = alive.reduce((s, o) => s + o.x, 0) / n, cy = alive.reduce((s, o) => s + o.y, 0) / n;
    const base = Math.atan2(cy - prey.y, cx - prey.x);
    // места раздаём по порядку «от самого левого»: ближайший к месту берёт его жадно
    const spots = [];
    for (let i = 0; i < n; i++) spots.push(base + (i - (n - 1) / 2) * (TAU / (n + 0.4)));
    const order = [...alive].sort((p, q) => Math.atan2(p.y - prey.y, p.x - prey.x) - Math.atan2(q.y - prey.y, q.x - prey.x));
    const rank = order.indexOf(b);
    const ang = spots[Math.min(rank, spots.length - 1)];
    const r = Math.min(prey.hero.stats.range, b.hero.stats.range) * 0.8;
    return openSpot(map, prey.x + Math.cos(ang) * r, prey.y + Math.sin(ang) * r);
  }

  drawHud(ctx, w, h) {
    ctx.save();
    for (let team = 0; team < 2; team++) {
      const members = this.game.brawlers.filter(b => b.team === team);
      const own = this.game.side(team) === 0;   // своя тройка слева и синяя, в какой бы команде мира ни была
      members.forEach((b, i) => {
        const x = own ? 22 + i * 58 : w - 70 - i * 58;
        const teamColor = own ? '#268ddd' : '#e33646';
        ctx.fillStyle = own ? '#1968aa' : '#a92332'; ctx.fillRect(x - 3, 9, 54, 54);
        ctx.save(); ctx.beginPath(); ctx.rect(x, 12, 48, 48); ctx.clip();
        ctx.fillStyle = teamColor; ctx.fillRect(x, 12, 48, 48);
        // Приближаем бюст внутри рамки: лицо крупнее, лишние поля уходят под обрезку.
        ctx.translate(x - 6, 9); ctx.scale(60 / 160, 60 / 160);
        drawPortraitArt(ctx, b.hero); ctx.restore();
        if (!b.alive) {
          ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x, 12, 48, 48);
          ctx.strokeStyle = '#ff354c'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(x - 2, 62); ctx.lineTo(x + 50, 8); ctx.stroke();
        }
      });
    }
    // Масштабируем только часы Нокаута, сохраняя размер таймеров других режимов.
    ctx.save();
    ctx.translate(w / 2, 3); ctx.scale(0.78, 0.78);
    matchClock(ctx, 0, CLOSE_AT - this.elapsed);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const result = this.rounds[i] >= 0 ? this.game.side(this.rounds[i]) : this.rounds[i];
      const color = result === 0 ? '#39bcff' : result === 1 ? '#ff4766' : result === -1 ? '#f4d67c' : i === this.rounds.length ? '#fff' : '#66717e';
      icon(ctx, 'target', w / 2 - 48 + i * 34, 50, 28, color);
    }
    ctx.textAlign = 'center';
    if (this.pause > 0) {
      const last = this.rounds.at(-1);
      hudText(ctx, last < 0 ? 'НИЧЬЯ В РАУНДЕ' : last === 0 ? 'РАУНД ВЫИГРАН' : 'РАУНД ПРОИГРАН', w / 2, h / 2 - 68, 32);
    }
    ctx.restore();
  }
}
