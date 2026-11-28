import { TH, rr, circ } from '@as/render/theme.js';
import { HUD, blockX, matchClock, teamBadge, teamBar } from '@as/render/scorebar.js';
import { clamp, TAU } from '@as/core/math.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult } from '@as/modes/teams.js';
import { TEAMS } from '@as/modes/gemgrab.js';

const MATCH = 180;
const CAPTURE = 60;
const RESPAWN = 5;
const INVUL = 2;
const RADIUS = 3.33 * 48;
const LEAD = 0.12;              // отрыв по шкале, с которого команда «ведёт»
const HOLD_EXTRA = 4 * 48;      // насколько дальше края зоны ведущий готов выйти

const center = (list) => ({
  x: list.reduce((s, o) => s + o.x, 0) / list.length,
  y: list.reduce((s, o) => s + o.y, 0) / list.length,
});


/** Контроль точки: обе команды копят свою шкалу независимо и одновременно. */
export class HotZone {
  constructor(game) {
    this.id = 'hotzone';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    const marks = game.map.marks('zone');
    this.zones = (marks.length ? marks : [{ x: game.map.pxW / 2, y: game.map.pxH / 2 }]).map((p) => ({
      x: p.x, y: p.y, r: RADIUS, progress: [0, 0], occupied: [false, false],
    }));
    this.spawns = [[], []];
    this.left = MATCH;
    this.teams = [{ progress: 0 }, { progress: 0 }];
    this.lone = [null, null];  // id одиночки при раскладке «двое и один», см. packZone
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);
    spawnTeams(game, this.spawns, { heroId, level, trophies });
  }

  inSafe() { return true; }
  respawnLeft(b) { return Math.max(0, RESPAWN - b.deathT); }

  update(dt) {
    if (this.game.pending) return;
    for (const z of this.zones) {
      z.occupied = [false, false];
      for (const b of this.game.brawlers) {
        if (!b.alive || b.team == null) continue;
        if ((b.x - z.x) ** 2 + (b.y - z.y) ** 2 <= z.r * z.r) z.occupied[b.team] = true;
      }
      for (let team = 0; team < 2; team++) {
        if (z.occupied[team] && z.progress[team] < 1) z.progress[team] = Math.min(1, z.progress[team] + dt / CAPTURE);
      }
    }

    for (let team = 0; team < 2; team++) {
      this.teams[team].progress = this.zones.reduce((sum, z) => sum + z.progress[team], 0) / this.zones.length;
    }
    const won = [0, 1].filter((team) => this.teams[team].progress >= 1);
    if (won.length) { this.end(won.length === 2 ? -1 : won[0]); return; }

    for (const b of this.game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT < RESPAWN) continue;
      const own = this.spawns[b.team]?.length ? this.spawns[b.team] : this.game.map.spawns;
      const p = own[b.id % own.length] || { x: this.game.map.pxW / 2, y: this.game.map.pxH / 2 };
      this.game.respawn(b, p.x, p.y, INVUL);
    }

    this.left -= dt;
    if (this.left <= 0) {
      const a = this.teams[0].progress, b = this.teams[1].progress;
      this.end(Math.abs(a - b) < 0.0001 ? -1 : (a > b ? 0 : 1));
    }
  }

  end(winner) {
    this.winner = winner;
    this.game.endMatch(1.4);
  }

  resultFor(b) {
    const pc = (n) => Math.round(n * 100) + '%';
    return teamResult(b, this.winner, (mine, theirs) =>
      'Контроль ' + pc(this.teams[mine].progress) + ' : ' + pc(this.teams[theirs].progress) +
      ' · убийств: ' + (b?.kills ?? 0));
  }

  onCrateBroken() {}

  /**
   * Куда идёт боец: двое — в ближнюю к середине тройки незаполненную зону,
   * один — в дальнюю. Раньше зоны раздавались по бойцу на каждую, и тройка
   * воевала в трёх местах сразу, теряя бойцов по одному: в записи враг выбивал
   * их поодиночке. Вместе они выигрывают перестрелку у пришедшего одного.
   * Ожидание союзников и «не лезть, если врагов больше» пробовали — команда
   * стоит и проигрывает контроль зон (27–34% против прежней).
   */
  packZone(b) {
    const crew = this.game.brawlers.filter((o) => o.team === b.team && o.alive);
    /* Бот в ещё не взятой зоне остаётся в ней. Раньше зону выбирали по
       середине тройки вместе с игроком, и стоило человеку отойти, как
       середина смещалась, и боты бросали точку вслед за ним — шкала вставала. */
    const here = this.zones.find((z) => z.progress[b.team] < 1 &&
      (b.x - z.x) ** 2 + (b.y - z.y) ** 2 <= z.r * z.r);
    if (here) return here;
    const mates = crew.filter((o) => o.bot);
    const c = center(mates.length ? mates : crew.length ? crew : [b]);
    const open = this.zones.filter((z) => z.progress[b.team] < 1);
    const list = (open.length ? open : this.zones).slice()
      .sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y));
    if (list.length < 2 || crew.length < 3) return list[0];
    /* Двое и один: две зоны разом за минуту, а одиночка на своей дальней
       зоне встречает врага реже, чем середина карты. Одиночку назначаем
       один раз и держим, пока жив, — иначе роли скачут при каждом шаге. */
    const far = list[list.length - 1];
    const lone = this.lone[b.team];
    let id = crew.some((o) => o.id === lone) ? lone : null;
    if (id == null) {
      const d2 = (o) => (o.x - far.x) ** 2 + (o.y - far.y) ** 2;
      id = crew.slice().sort((p, q) => d2(p) - d2(q))[0].id;
      this.lone[b.team] = id;
    }
    return b.id === id ? far : list[0];
  }

  /**
   * Ведёт ли команда бойца: шкала впереди заметно или числом бойцов живых
   * больше при не худшей шкале. Пока ведёт, боты не гонятся за врагом
   * далеко от зоны (`hold`), а давят от стен рядом с ней: преимущество
   * набирается счётом, и терять его в погоне за убийством незачем.
   */
  lead(b) {
    const mine = this.teams[b.team].progress, theirs = this.teams[1 - b.team].progress;
    if (mine - theirs >= LEAD) return true;
    const alive = (t) => this.game.brawlers.filter((o) => o.team === t && o.alive).length;
    return mine >= theirs && alive(b.team) > alive(1 - b.team);
  }

  botPlan(b) {
    const home = this.spawns[b.team]?.[1] || this.spawns[b.team]?.[0];
    const best = this.zones.length > 1 ? this.packZone(b) : this.zones[0];
    const inside = (b.x - best.x) ** 2 + (b.y - best.y) ** 2 <= best.r * best.r;
    return {
      home: home || best,
      goal: { x: best.x, y: best.y, stopAt: best.r * 0.48 },
      goalWhy: best.occupied[b.team] ? 'держит зону' : 'захватывает зону',
      /* Пока боец идёт к кругу, зона важнее встречного врага: иначе тройка
         завязнет в перестрелке на полпути и шкала не сдвинется. Внутри круга
         правило обратное. Раньше `objectiveFirst` стоял всегда, и бот,
         дошедший до точки, переставал видеть смысл стрелять: шестеро стояли
         в одном круге и молча набивали проценты. */
      objectiveFirst: !inside,
      duelFirst: true,
      hold: this.lead(b) ? { x: best.x, y: best.y, r: best.r + HOLD_EXTRA } : null,
      /* Зато драться он должен здесь же, не сходя с точки: `lure` тянет его
         обратно в круг так же, как в «Захвате» тянет кристалл под ногами. */
      lure: inside ? { x: best.x, y: best.y } : null,
    };
  }

  drawFloor(ctx, t) {
    for (const z of this.zones) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#48aaff';
      circ(ctx, z.x, z.y, z.r); ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#81d9ff';
      ctx.lineWidth = 7;
      circ(ctx, z.x, z.y, z.r); ctx.stroke();
      ctx.globalAlpha = 0.24 + Math.sin(t * 2) * 0.05;
      circ(ctx, z.x, z.y, z.r * 0.58); ctx.fill();

      for (let team = 0; team < 2; team++) {
        ctx.strokeStyle = TEAMS[this.game.side(team)].color;
        ctx.globalAlpha = z.occupied[team] ? 1 : 0.7;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r + 10 + team * 12, -Math.PI / 2,
          -Math.PI / 2 + Math.max(0.015, z.progress[team]) * TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawZone() {}

  drawHud(ctx, w) {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let team = 0; team < 2; team++) {
      const i = this.game.side(team);   // своя слева и синяя, в какой бы команде мира ни была
      const side = i === 1;
      const p = clamp(this.teams[team].progress, 0, 1);
      const bx = blockX(w, side, HUD.icon);
      teamBadge(ctx, bx, TEAMS[i].color, 'hotzone');
      teamBar(ctx, {
        x: side ? bx - 10 - HUD.bar : bx + HUD.icon + 10,
        y: HUD.top + 8, w: HUD.bar, h: HUD.barH, side,
        color: TEAMS[i].color, k: p, text: Math.round(p * 100) + '%',
      });
    }
    matchClock(ctx, w / 2, this.left);
    ctx.restore();
  }
}
