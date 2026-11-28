import { getHero } from '@as/heroes/index.js';
import { makeBot } from '@as/ai/bot.js';
import { lineOfSight } from '@as/world/collision.js';
import { TH, rr, circ } from '@as/render/theme.js';

const TS = 48;
const GUN_DMG = 0.25;       // стреляющая болванка бьёт вчетверо слабее: это урок, а не казнь
const GUN_CD = 1.1;
const END_DELAY = 0.8;      // пауза между концом и возвратом в список комнат
const REACH_R = 1.2;        // радиус отметки, тайлов
const DUMMY_COLOR = '#8d97a6';
const WALKER_COLOR = '#7f9bb5';

/* Итог последней комнаты. Живёт вне матча: к моменту, когда список снова
   открывается, игры уже нет, а сказать «прошёл за 34 секунды» надо. */
export const drillResult = { last: null };

/**
 * Режим сценарных комнат (`drills/rooms.js`). Не режим в смысле игры: ни
 * трофеев, ни наград, — а стенд, на котором повторяется одна и та же ситуация.
 * Игрок в нём не возрождается: смерть — это конец комнаты, потому что
 * дальше играть уже нечего, а повторять её лучше с нуля, чем в полусобранном
 * состоянии.
 *
 * Причина такого узкого режима — в записи: все комнаты пишутся тем же
 * рекордером (`core/replay.js`), и сегмент помнит, из какой он комнаты.
 * Поэтому и бота можно пустить в ту же комнату и сравнить два ряда чисел.
 */
export class Drill {
  constructor(game) {
    this.id = 'drill';
    this.game = game;
    this.room = null;      // задаёт main.js до spawn: комнату знает тот, кто запускает бой
    this.intro = 1;        // короткий отсчёт: три секунды на каждую комнату утомляют
    this.t = 0;            // сколько идёт комната, без вступления
    this.foes = [];        // все враги комнаты, и уже вышедшие, и ещё нет
    this.queue = [];       // ждущие своего `at`
    this.done = false;
    this.pointIx = 0;      // какая отметка следующая (reach)
    this.holdT = 0;        // накоплено в круге (hold)
    this.result = null;
    this.level = 1;
  }

  spawn(heroId, level = 1) {
    const room = this.room;
    if (!room) throw new Error('Drill: комната не задана');
    this.level = level;
    const game = this.game;
    const me = room.me;
    const p = game.addBrawler({
      hero: getHero(heroId), x: (me.x ?? 3.5) * TS, y: (me.y ?? 3.5) * TS,
      isPlayer: true, name: 'ТЫ', team: 0, level,
    });
    if (me.hp != null) p.hp = Math.max(1, Math.round(p.maxHp * me.hp));
    if (me.ammo != null) p.ammo = me.ammo;
    if (me.super) { p.superCharge = p.superNeed; p.superCdT = 0; }
    /* Куда смотреть в начале: на первого врага, а если врагов нет — вправо.
       Прицел с первого кадра не должен показывать в стену. */
    const first = room.foes[0];
    p.aim = me.aim ?? (first ? Math.atan2(first.y - (me.y ?? 3.5), first.x - (me.x ?? 3.5)) : 0);

    for (const a of room.allies) this.addFighter(a, false);
    for (const f of room.foes) {
      if (f.at > 0) this.queue.push(f);
      else this.foes.push(this.addFighter(f, true));
    }
    game.cam.follow(p.x, p.y, game.map);
  }

  addFighter(spec, foe) {
    const game = this.game;
    const isBot = spec.kind === 'bot';
    const b = game.addBrawler({
      hero: getHero(spec.hero), x: spec.x * TS, y: spec.y * TS,
      name: isBot ? (foe ? 'БОТ' : 'СОЮЗНИК') : 'МИШЕНЬ',
      team: foe ? 1 : 0, ally: !foe,
      level: this.level,
      bot: isBot ? makeBot(spec.skill ?? 0.6, game.botRng()) : null,
      color: isBot ? undefined : spec.kind === 'strafe' ? WALKER_COLOR : DUMMY_COLOR,
    });
    if (spec.hp != null) b.hp = Math.max(1, Math.round(b.maxHp * spec.hp));
    b.drill = spec;
    b.drillT = 0;
    b.drillCd = 0;
    if (spec.kind === 'strafe' && spec.fire) b.dmgMul *= GUN_DMG;
    return b;
  }

  update(dt) {
    if (this.done) return;
    const game = this.game;
    const room = this.room;
    this.t += dt;

    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.t < this.queue[i].at) continue;
      this.foes.push(this.addFighter(this.queue[i], true));
      this.queue.splice(i, 1);
    }
    this.script(dt);

    const p = game.player;
    if (!p.alive) return this.end(false, 'Ты выбыл');

    switch (room.goal) {
      case 'kill':
        if (!this.queue.length && this.foes.every((f) => !f.alive)) return this.end(true, 'Все враги побеждены');
        break;
      case 'reach': {
        const pt = room.points[this.pointIx];
        if (Math.hypot(p.x - pt.x * TS, p.y - pt.y * TS) < REACH_R * TS) this.pointIx++;
        if (this.pointIx >= room.points.length) return this.end(true, 'Все отметки пройдены');
        break;
      }
      case 'hold': {
        const s = room.spot;
        const inside = Math.hypot(p.x - s.x * TS, p.y - s.y * TS) < s.r * TS;
        this.holdT = inside ? this.holdT + dt : 0;
        if (this.holdT >= room.secs) return this.end(true, 'Простоял, сколько надо');
        break;
      }
      case 'time':
        if (this.t >= room.time) return this.end(true, 'Время вышло');
        return;
      case 'survive':
        if (this.t >= room.time) return this.end(true, 'Продержался');
        break;
    }
    if (this.t >= room.time) this.end(false, 'Время вышло');
  }

  /**
   * Болванки: смотрят на игрока, а ходящие ещё и ходят. Никакого ИИ — нужно,
   * чтобы движение было предсказуемым и не зависело от навыка бота.
   */
  script(dt) {
    const p = this.game.player;
    for (const b of this.game.brawlers) {
      const s = b.drill;
      if (!s || b.bot || !b.alive) continue;
      b.aim = Math.atan2(p.y - b.y, p.x - b.x);
      b.drillT += dt;
      if (s.kind !== 'strafe') continue;
      /* Знак синуса, а не сама волна: болванка меняет направление разом, как
         игрок на клавишах, а не плывёт плавно — плавное движение куда
         легче упреждать, и по нему ничего не измерить. */
      const dir = Math.sin((b.drillT * Math.PI * 2) / s.period) >= 0 ? 1 : -1;
      b.moveX = s.axis === 'x' ? dir : 0;
      b.moveY = s.axis === 'y' ? dir : 0;
      if (!s.fire) continue;
      b.drillCd -= dt;
      b.wantFire = false;
      if (b.drillCd <= 0 && lineOfSight(this.game.map, b.x, b.y, p.x, p.y)) {
        b.drillCd = GUN_CD;
        b.wantFire = true;
      }
    }
  }

  end(win, text) {
    if (this.done) return;
    this.done = true;
    const p = this.game.player;
    const fought = this.foes.length;
    this.result = {
      win, title: win ? 'КОМНАТА ПРОЙДЕНА' : 'КОМНАТА НЕ ПРОЙДЕНА',
      text: this.room.title + ' — ' + text + ' · ' + this.t.toFixed(0) + ' с',
      room: this.room.id, seconds: +this.t.toFixed(1),
      hp: Math.round((p.hp / p.maxHp) * 100), killed: this.foes.filter((f) => !f.alive).length, foes: fought,
    };
    drillResult.last = this.result;
    this.game.endMatch(END_DELAY);
  }

  resultFor() { return this.result || { win: false, title: 'КОМНАТА', text: '' }; }

  /**
   * Подсказка боту на месте игрока (`__rooms` и `tools/roomreport.mjs`).
   * Человеку она не нужна — он сам знает, куда идти. А боту без неё «пробежка»
   * означала бродить, где придётся, и в коридоре на сорок тайлов два
   * дальнобойных никогда не находили друг друга: сравнивать с человеком было
   * нечего. Цель комнаты у бота теперь та же, что и у человека: отметка,
   * круг или ближайший враг. Врагам и союзникам комнаты подсказок нет — они
   * ведут себя как в матче.
   */
  botPlan(b) {
    const room = this.room;
    if (!room || b !== this.game.player) return {};
    if (room.goal === 'reach') {
      const pt = room.points[Math.min(this.pointIx, room.points.length - 1)];
      return { goal: { x: pt.x * TS, y: pt.y * TS, stopAt: 20 }, goalWhy: 'идёт к отметке', objectiveFirst: true };
    }
    if (room.goal === 'hold') {
      return { goal: { x: room.spot.x * TS, y: room.spot.y * TS, stopAt: 20 }, goalWhy: 'встаёт в круг', objectiveFirst: true };
    }
    if (room.goal !== 'kill') return {};
    let near = null, nd = Infinity;
    for (const f of this.foes) {
      if (!f.alive || !this.game.brawlers.includes(f)) continue;
      const d = Math.hypot(f.x - b.x, f.y - b.y);
      if (d < nd) { nd = d; near = f; }
    }
    return near ? { goal: { x: near.x, y: near.y, stopAt: 200 }, goalWhy: 'идёт к ' + near.name, goalSoft: true } : {};
  }

  /* Умершим не воскресают: смерть — конец комнаты. */
  respawnLeft() { return 0; }

  onKill() {}

  /* ---------- отрисовка ---------- */

  /** Отметки лежат на земле: пройденные гаснут, следующая — ярче остальных. */
  drawFloor(ctx, t) {
    const room = this.room;
    const marks = room.goal === 'reach' ? room.points : room.goal === 'hold' ? [room.spot] : null;
    if (!marks) return;
    marks.forEach((m, i) => {
      if (room.goal === 'reach' && i < this.pointIx) return;
      const cur = room.goal !== 'reach' || i === this.pointIx;
      const r = (m.r ?? REACH_R) * TS;
      ctx.save();
      ctx.globalAlpha = cur ? 0.35 + Math.sin(t * 4) * 0.15 : 0.15;
      ctx.fillStyle = TH.superReady;
      circ(ctx, m.x * TS, m.y * TS, r * 0.7);
      ctx.fill();
      ctx.globalAlpha = cur ? 0.9 : 0.35;
      ctx.strokeStyle = TH.superReady;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 9]);
      ctx.lineDashOffset = -t * 40;
      circ(ctx, m.x * TS, m.y * TS, r);
      ctx.stroke();
      ctx.restore();
    });
  }

  drawZone() {}

  drawHud(ctx, w) {
    const room = this.room;
    ctx.save();
    ctx.textAlign = 'center';
    const bw = Math.min(w - 24, 780), bx = (w - bw) / 2;
    ctx.fillStyle = TH.panel;
    rr(ctx, bx, 12, bw, 78, 14); ctx.fill();

    const left = Math.max(0, room.time - this.t);
    ctx.fillStyle = '#9fb79a';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText('КОМНАТА · ' + room.title.toUpperCase() + ' · ' + Math.ceil(left) + ' с', w / 2, 34);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px ' + TH.font;
    ctx.fillText(this.progressText(), w / 2, 58);

    ctx.fillStyle = '#cfe0c0';
    ctx.font = '13px ' + TH.font;
    ctx.fillText(room.brief.length > 105 ? room.brief.slice(0, 102) + '…' : room.brief, w / 2, 80);
    ctx.restore();
  }

  progressText() {
    const room = this.room;
    switch (room.goal) {
      case 'kill': {
        const total = this.foes.length + this.queue.length;
        const dead = this.foes.filter((f) => !f.alive).length;
        return 'убито ' + dead + ' из ' + total;
      }
      case 'reach': return 'отметка ' + Math.min(this.pointIx + 1, room.points.length) + ' из ' + room.points.length;
      case 'hold': return 'в круге ' + this.holdT.toFixed(1) + ' из ' + room.secs + ' с';
      case 'survive': return 'продержись до конца времени';
      default: return 'без цели — веди себя как обычно';
    }
  }
}
