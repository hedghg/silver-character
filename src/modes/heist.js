import { TH, rr, circ, ink } from '@as/render/theme.js';
import { HUD, blockX, matchClock, teamBadge, teamBar } from '@as/render/scorebar.js';
import { clamp } from '@as/core/math.js';
import { DEFAULT_TROPHIES } from '@as/progression/matchmaking.js';
import { splitSpawns, spawnTeams, teamResult } from '@as/modes/teams.js';
import { applyKnockback } from '@as/entities/brawler.js';
import { TEAMS } from '@as/modes/gemgrab.js';
import { powerMul } from '@as/progression/levels.js';
import { createTactics, updateTactics, tacticPlan } from '@as/modes/heisttactics.js';

const MATCH = 150;
const RESPAWN = 5;
const INVUL = 2;
const SAFE_BASE_HP = 12000;
const SAFE_R = 38;
const SAFE_HIT_R = 28;
const SAFE_SHIELD = 3;
const SAFE_BLAST_R = 4 * 48;
const SAFE_KNOCK = 760;
const SAFE_DESIGN = 0;
/* Полоска шире бойцовой: деления на четверти должны читаться, а сейф и сам
   шире бойца. Поднята над верхом корпуса (он на 49 px выше центра). */
const BAR_W = 112;
const BAR_H = 15;
const BAR_LIFT = 49 + 24;

export const SAFE_DESIGNS = [
  { name: '1. Лазурный сейф', note: 'Высокий светло-голубой корпус с выпуклой дверцей и золотым замком.' },
  { name: '2. Бронекапсула', note: 'Тяжёлая классическая дверь с болтами и массивной рамой.' },
  { name: '3. Энергосфера', note: 'Круглый технологичный сейф с защищённым светящимся ядром.' },
  { name: '4. Полевой бастион', note: 'Угловатый армейский контейнер с усиленными рёбрами.' },
];


/** Ограбление: две тройки одновременно защищают свой сейф и ломают чужой. */
export class Heist {
  constructor(game) {
    this.id = 'heist';
    this.winner = null;     // команда-победитель, -1 — ничья; по нему итог у каждого свой (resultFor)
    this.game = game;
    this.left = MATCH;
    this.spawns = [[], []];
    const m = game.map;
    const own = m.marks('safe1')[0] || { x: m.pxW / 2, y: m.pxH - m.ts * 4.5 };
    const enemy = m.marks('safe2')[0] || { x: m.pxW / 2, y: m.ts * 4.5 };
    this.objectives = [this.makeSafe(0, own), this.makeSafe(1, enemy)];
  }

  makeSafe(team, p) {
    return {
      objective: true, kind: 'safe', team, name: 'СЕЙФ',
      x: p.x, y: p.y, r: SAFE_R, hitR: SAFE_HIT_R,
      vx: 0, vy: 0, inBush: false, exposeT: 0,
      maxHp: SAFE_BASE_HP, hp: SAFE_BASE_HP,
      alive: true, invulT: 0, hitFlash: 0, nextShield: 0.75,
    };
  }

  spawn(heroId, level = 1, trophies = DEFAULT_TROPHIES) {
    const game = this.game;
    this.spawns = splitSpawns(game.map);
    /* Точек нет вовсе — у своего сейфа: там команде и место. */
    spawnTeams(game, this.spawns, {
      heroId, level, trophies,
      fallback: (team) => this.objectives[team],
      each: (b, i) => { b.heistLane = i - 1; },
    });

    /* Урон бойцов растёт вместе с уровнем силы. Здоровье сейфа растёт по той
       же шкале: берётся средний `powerMul` всех шестерых, поэтому темп
       режима одинаков и на первом уровне, и на девятом. База 12 000 взята
       из замера на ботах с тактиками: при 30 000 сейф за 2:30 не ломался
       почти никогда, при 15 000 на картах без второй дорожки ломался в
       четверти матчей, при 12 000 — примерно в половине на всех четырёх,
       а средний матч идёт около двух минут. */
    const mul = game.brawlers.reduce((sum, b) => sum + powerMul(b.level), 0) / game.brawlers.length;
    const hp = Math.round(SAFE_BASE_HP * mul);
    for (const safe of this.objectives) safe.hp = safe.maxHp = hp;
    this.tactics = createTactics(this);
  }

  get introHint() { return 'ЗАЩИТИ СЕЙФ'; }
  inSafe() { return true; }
  respawnLeft(b) { return Math.max(0, RESPAWN - b.deathT); }

  respawnPoint(b) {
    const pool = this.spawns[b.team] || [];
    return pool[(b.heistLane || 0) + 1] || pool[b.id % Math.max(1, pool.length)] || this.objectives[b.team];
  }

  update(dt) {
    if (this.game.pending) return;
    for (const safe of this.objectives) {
      safe.invulT = Math.max(0, safe.invulT - dt);
      safe.hitFlash = Math.max(0, safe.hitFlash - dt);
    }

    const dead = this.objectives.filter((safe) => !safe.alive);
    if (dead.length) {
      this.end(dead.length === 2 ? -1 : 1 - dead[0].team);
      return;
    }

    for (const b of this.game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT < RESPAWN) continue;
      const p = this.respawnPoint(b);
      this.game.respawn(b, p.x, p.y, INVUL);
    }

    this.left -= dt;
    if (this.tactics) updateTactics(this.tactics, dt);
    if (this.left > 0) return;
    const ratios = this.objectives.map((safe) => safe.hp / safe.maxHp);
    this.end(Math.abs(ratios[0] - ratios[1]) < 0.00001 ? -1 : (ratios[0] > ratios[1] ? 0 : 1));
  }

  /** Пороговый удар обрезается ровно на 75/50/25%: один огромный супер не
   * может перепрыгнуть защиту, ради которой порог существует. */
  damageObjective(safe, dmg, src) {
    if (!safe.alive || safe.invulT > 0) return 0;
    const floor = safe.nextShield > 0 ? safe.maxHp * safe.nextShield : 0;
    const before = safe.hp;
    safe.hp = Math.max(floor, safe.hp - dmg);
    const taken = before - safe.hp;
    if (taken <= 0) return 0;

    safe.hitFlash = 0.18;
    if (src) { src.combatT = 0; src.safeDmg += taken; }
    this.game.fx.floater(safe.x, safe.y - BAR_LIFT - 30, '-' + Math.round(taken), TH.dmgText, 21);
    this.game.onHit(safe, taken, src);

    if (safe.nextShield > 0 && safe.hp <= floor + 0.001) {
      safe.nextShield -= 0.25;
      safe.invulT = SAFE_SHIELD;
      this.shieldBurst(safe);
    }
    if (safe.hp <= 0) { safe.hp = 0; safe.alive = false; }
    return taken;
  }

  shieldBurst(safe) {
    this.game.fx.ring(safe.x, safe.y, '#d9f5ff', safe.r, SAFE_BLAST_R, 0.55);
    this.game.cues.teamBurst(safe.team, safe.x, safe.y, 24, 300, 0.65);
    for (const b of this.game.targets()) {
      if (!b.alive || b.team === safe.team) continue;
      const dx = b.x - safe.x, dy = b.y - safe.y;
      const d = Math.hypot(dx, dy);
      if (d > SAFE_BLAST_R + b.r) continue;
      const nx = d > 0.001 ? dx / d : 1, ny = d > 0.001 ? dy / d : 0;
      applyKnockback(b, nx, ny, SAFE_KNOCK);
    }
  }

  end(winner) {
    this.winner = winner;
    this.game.endMatch(1.4);
  }

  /* Сейф команды — под её номером: расстановка кладёт их по порядку команд. */
  resultFor(b) {
    const pc = (safe) => Math.round(clamp(safe.hp / safe.maxHp, 0, 1) * 100) + '%';
    return teamResult(b, this.winner, (mine, theirs) =>
      'Сейфы ' + pc(this.objectives[mine]) + ' : ' + pc(this.objectives[theirs]) +
      ' · убийств: ' + (b?.kills ?? 0));
  }

  onCrateBroken() {}

  /** Куда идёт бот, решает тактика его тройки (heisttactics.js). */
  botPlan(b) {
    return this.tactics ? tacticPlan(this.tactics, b) : {};
  }

  drawFloor(ctx, t) {
    for (const safe of this.objectives) {
      ctx.save();
      ctx.globalAlpha = 0.18 + Math.sin(t * 2 + safe.team) * 0.025;
      const color = TEAMS[this.game.side(safe.team)].color;
      ctx.fillStyle = color;
      circ(ctx, safe.x, safe.y, safe.r * 1.65); ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      circ(ctx, safe.x, safe.y, safe.r * 1.5); ctx.stroke();
      ctx.restore();
    }
  }

  drawObjects(ctx, t) {
    for (const safe of this.objectives) drawSafeDesign(ctx, safe, t, SAFE_DESIGN, TEAMS[this.game.side(safe.team)].color);
  }

  /**
   * Полоска над сейфом — как у бойцов и ящиков, но с делениями на четверти:
   * каждое деление — порог, на котором включится щит. По ним видно, сколько
   * ещё бить до следующей передышки защиты, а не только сколько осталось.
   * Рисуется после кустов и до полосок бойцов: боец теперь проходит сквозь
   * сейф, и его собственная полоска не должна тонуть под сейфовой.
   */
  drawBars(ctx, t) {
    const own = this.game.player ? this.game.player.team : 0;
    for (const safe of this.objectives) {
      if (!safe.alive) continue;
      const k = clamp(safe.hp / safe.maxHp, 0, 1);
      const x = safe.x - BAR_W / 2, top = safe.y - BAR_LIFT;
      ctx.save();
      ctx.fillStyle = TH.hpBack;
      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2); ctx.fill();

      ctx.save();
      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2); ctx.clip();
      ctx.fillStyle = safe.team === own ? TH.hpTeam : TH.hpEnemy;
      ctx.fillRect(x, top, BAR_W * k, BAR_H);
      if (safe.invulT > 0) {
        ctx.globalAlpha = 0.45 + Math.sin(t * 10) * 0.15;
        ctx.fillStyle = '#ecfbff';
        ctx.fillRect(x, top, BAR_W * k, BAR_H);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = TH.outline;
      for (const q of [0.25, 0.5, 0.75]) ctx.fillRect(x + BAR_W * q - 1.5, top, 3, BAR_H);
      ctx.restore();

      rr(ctx, x, top, BAR_W, BAR_H, BAR_H / 2);
      if (safe.invulT > 0) { ctx.strokeStyle = '#ecfbff'; ctx.lineWidth = 3; ctx.stroke(); }
      else ink(ctx, 2.6);

      /* Число над полоской, а не в ней, как у бойца: в середине оно закрыло
         бы деление на 50%, а деления здесь важнее цифры. */
      ctx.font = 'bold 14px ' + TH.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = TH.outline;
      const text = String(Math.ceil(safe.hp));
      ctx.strokeText(text, safe.x, top - 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, safe.x, top - 5);
      ctx.restore();
    }
  }

  drawZone() {}

  drawHud(ctx, w) {
    ctx.save();
    for (let team = 0; team < 2; team++) {
      const i = this.game.side(team);   // свой сейф слева, в какой бы команде мира ни был
      const side = i === 1;
      const safe = this.objectives[team];
      const bx = blockX(w, side, HUD.icon);
      teamBadge(ctx, bx, TEAMS[i].color, 'safe');
      teamBar(ctx, {
        x: side ? bx - 10 - HUD.bar : bx + HUD.icon + 10,
        y: HUD.top + 8, w: HUD.bar, h: HUD.barH, side,
        color: i === 0 ? '#54d8f2' : '#ff5d68', k: safe.hp / safe.maxHp,
        text: Math.round(clamp(safe.hp / safe.maxHp, 0, 1) * 100) + '%',
      });
      if (safe.invulT > 0) {
        ctx.fillStyle = '#d9f5ff';
        ctx.font = 'bold 15px ' + TH.font;
        ctx.textAlign = side ? 'right' : 'left';
        ctx.fillText('ЩИТ ' + safe.invulT.toFixed(1), side ? bx : bx + HUD.icon, HUD.top + 77);
      }
    }
    matchClock(ctx, w / 2, this.left);
    ctx.restore();
  }

  /* Где на этом краю кончается табло, для ленты выбываний (render/killfeed.js):
     под значком неуязвимого сейфа — отсчёт щита. */
  feedTop(side) {
    const team = this.game.side(0) === side ? 0 : 1;
    return this.objectives[team].invulT > 0 ? HUD.top + 88 : null;
  }
}

/** Четыре корпуса используют одну игровую геометрию: дизайн не меняет урон. */
export function drawSafeDesign(ctx, safe, t, design = 0, color = TEAMS[safe.team]?.color || '#4ec3ff') {
  const flash = safe.hitFlash > 0;
  ctx.save();
  ctx.translate(safe.x, safe.y);

  if (design === 0) drawWhiteModule(ctx, color, flash);
  else if (design === 1) drawArmorCapsule(ctx, color, flash);
  else if (design === 2) drawEnergyCore(ctx, color, flash, t);
  else drawFieldBastion(ctx, color, flash);

  drawSafeState(ctx, safe, t);
  ctx.restore();
}

function safeShadow(ctx, w, y = 31) {
  ctx.fillStyle = 'rgba(0,0,0,.24)';
  ctx.beginPath(); ctx.ellipse(0, y, w, 18, 0, 0, Math.PI * 2); ctx.fill();
}

function drawWhiteModule(ctx, color, flash) {
  safeShadow(ctx, 47, 43);

  // Высокий цельный корпус делает сейф узнаваемым даже за бойцами и эффектами.
  ctx.fillStyle = flash ? '#ffffff' : '#83c8f3';
  rr(ctx, -34, -49, 68, 86, 12); ctx.fill(); ink(ctx, 5);
  ctx.fillStyle = flash ? '#ffffff' : '#bfe7ff';
  rr(ctx, -28, -44, 55, 75, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  rr(ctx, -22, -39, 13, 65, 6); ctx.fill();

  // Нижняя дверца чуть шире корпуса, как на референсе.
  ctx.fillStyle = flash ? '#ffffff' : '#72b9e9';
  rr(ctx, -38, 1, 76, 43, 11); ctx.fill(); ink(ctx, 5);
  ctx.fillStyle = flash ? '#ffffff' : '#a8d9f7';
  rr(ctx, -31, 6, 60, 31, 7); ctx.fill(); ink(ctx, 2.5);
  ctx.fillStyle = 'rgba(255,255,255,.36)';
  rr(ctx, -25, 10, 10, 21, 4); ctx.fill();

  // Боковые петли сохраняют командный акцент, не перекрашивая весь сейф.
  ctx.fillStyle = color;
  rr(ctx, 31, 8, 10, 13, 4); ctx.fill(); ink(ctx, 2.5);
  rr(ctx, 31, 27, 10, 10, 4); ctx.fill(); ink(ctx, 2.5);

  ctx.fillStyle = '#e5a82e'; circ(ctx, 0, 28, 13); ctx.fill(); ink(ctx, 3.5);
  ctx.fillStyle = '#ffc956'; circ(ctx, -2, 25, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.42)'; circ(ctx, -5, 21, 3); ctx.fill();
  ctx.fillStyle = '#9c681b'; rr(ctx, -2.5, 26, 5, 9, 2.5); ctx.fill();
}

function drawArmorCapsule(ctx, color, flash) {
  safeShadow(ctx, 50);
  ctx.fillStyle = flash ? '#ffffff' : '#4c5663';
  rr(ctx, -43, -38, 86, 76, 15); ctx.fill(); ink(ctx, 5);
  ctx.fillStyle = flash ? '#ffffff' : '#737f8e';
  rr(ctx, -35, -30, 70, 57, 11); ctx.fill(); ink(ctx, 4);
  ctx.fillStyle = color; rr(ctx, -25, -21, 50, 40, 8); ctx.fill(); ink(ctx, 4);
  ctx.fillStyle = '#f0d06a'; circ(ctx, 0, 0, 10); ctx.fill(); ink(ctx, 3);
  ctx.fillStyle = '#39414d'; rr(ctx, -3, -2, 6, 15, 3); ctx.fill();
  for (const x of [-31, 31]) {
    ctx.fillStyle = '#aeb7c1'; circ(ctx, x, -26, 4); ctx.fill();
    circ(ctx, x, 25, 4); ctx.fill();
  }
}

function drawEnergyCore(ctx, color, flash, t) {
  safeShadow(ctx, 47, 32);
  ctx.fillStyle = flash ? '#ffffff' : '#303a47';
  circ(ctx, 0, 0, 43); ctx.fill(); ink(ctx, 5);
  ctx.fillStyle = '#687786'; circ(ctx, 0, 0, 34); ctx.fill(); ink(ctx, 4);
  ctx.globalAlpha = 0.28 + Math.sin(t * 4) * 0.06;
  ctx.fillStyle = color; circ(ctx, 0, 0, 28); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.setLineDash([12, 9]);
  ctx.lineDashOffset = -t * 24; circ(ctx, 0, 0, 25); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#dffaff'; circ(ctx, 0, 0, 13); ctx.fill(); ink(ctx, 3.5);
  ctx.fillStyle = '#31404a'; rr(ctx, -3, -2, 6, 14, 3); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    ctx.fillStyle = '#aebbc4'; circ(ctx, Math.cos(a) * 34, Math.sin(a) * 34, 4); ctx.fill();
  }
}

function drawFieldBastion(ctx, color, flash) {
  safeShadow(ctx, 53, 32);
  ctx.fillStyle = flash ? '#ffffff' : '#3f4a42';
  ctx.beginPath();
  ctx.moveTo(-48, -27); ctx.lineTo(-34, -40); ctx.lineTo(34, -40); ctx.lineTo(48, -27);
  ctx.lineTo(48, 29); ctx.lineTo(35, 40); ctx.lineTo(-35, 40); ctx.lineTo(-48, 29);
  ctx.closePath(); ctx.fill(); ink(ctx, 5);
  ctx.fillStyle = '#697769'; rr(ctx, -35, -28, 70, 56, 5); ctx.fill(); ink(ctx, 3.5);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-31, -23); ctx.lineTo(-18, -23); ctx.lineTo(18, 23);
  ctx.lineTo(31, 23); ctx.lineTo(31, 13); ctx.lineTo(-18, -23); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(31, -23); ctx.lineTo(18, -23); ctx.lineTo(-18, 23);
  ctx.lineTo(-31, 23); ctx.lineTo(-31, 13); ctx.lineTo(18, -23); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d7c267'; rr(ctx, -13, -14, 26, 28, 6); ctx.fill(); ink(ctx, 3.5);
  ctx.fillStyle = '#273129'; rr(ctx, -2.5, -4, 5, 13, 2.5); ctx.fill();
}

function drawSafeState(ctx, safe, t) {
  if (!safe.alive) {
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#20252c'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-25, -25); ctx.lineTo(8, 4); ctx.lineTo(-4, 31); ctx.stroke();
  }
  if (safe.invulT <= 0) return;
  ctx.globalAlpha = 0.18 + Math.sin(t * 10) * 0.06;
  ctx.fillStyle = '#d9f5ff'; circ(ctx, 0, 0, safe.r * 1.65); ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#ecfbff'; ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 45;
  circ(ctx, 0, 0, safe.r * 1.65); ctx.stroke();
  ctx.setLineDash([]);
}
