import { TH, circ, shaft } from '@as/render/theme.js';
import { fxRnd, TAU } from '@as/core/math.js';
import { drawLabel, labelStyle } from '@as/render/label.js';

/* Стили всплывающих чисел — по одному на кегль и цвет: их всего несколько,
   а стиль несёт ключ кэша подписей (render/label.js). */
const floatStyles = new Map();
function floatStyle(size, color) {
  const k = size + color;
  let st = floatStyles.get(k);
  if (!st) {
    st = labelStyle({ font: 'bold ' + size + 'px ' + TH.font, fill: color, stroke: TH.outline, width: 5 });
    floatStyles.set(k, st);
  }
  return st;
}

/** Частицы, всплывающие цифры, расходящиеся кольца, столбы света и тряска экрана. */
export class Fx {
  constructor() {
    this.parts = [];
    this.floats = [];
    this.rings = [];
    this.ghosts = [];
    this.beacons = [];
    this.flashes = [];
    this.shake = 0;
    this.hurt = 0;     // малиновая заливка кадра от урона по себе, 0..1 (render/hud.js)
  }

  burst(x, y, color, n = 8, spd = 180, life = 0.4) {
    for (let i = 0; i < n; i++) {
      const a = fxRnd(TAU), v = spd * fxRnd(0.35, 1);
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: fxRnd(2.5, 5.5), color, t: 0, life: life * fxRnd(0.7, 1.25),
      });
    }
  }

  /** Одиночная искорка, летящая вверх — для регенерации здоровья. */
  spark(x, y, color) {
    this.parts.push({
      x, y, vx: fxRnd(-14, 14), vy: fxRnd(-70, -40), rise: true,
      r: fxRnd(2.5, 4), color, t: 0, life: 0.75,
    });
  }

  /**
   * Искра, слетающаяся к точке извне: по ней читается накопление —
   * «Разряд» Стрелка собирает такие полсекунды, прежде чем ударить.
   */
  charge(x, y, color, radius = 46) {
    const a = fxRnd(TAU), d = radius * fxRnd(0.75, 1.4);
    const life = fxRnd(0.14, 0.26);
    this.parts.push({
      x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
      vx: (-Math.cos(a) * d) / life, vy: (-Math.sin(a) * d) / life,
      free: true,                       // без трения, чтобы искра дошла ровно до центра
      r: fxRnd(1.8, 3.6), color, t: 0, life,
    });
  }

  /** Короткая россыпь у ствола: электрический выстрел начинается искрами. */
  electricMuzzle(x, y, ang, color) {
    const spread = [-0.62, -0.28, 0, 0.28, 0.62];
    for (let i = 0; i < spread.length; i++) {
      const a = ang + spread[i];
      const v = 85 + i * 12;
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        free: true, r: i === 2 ? 2.2 : 1.6,
        color: i % 2 ? '#ffffff' : color, t: 0, life: 0.12 + i * 0.012,
      });
    }
  }

  /** Редкая микроскопическая искра за летящей молнией. Без случайности:
      декоративный след не должен менять зерно симуляции и поведение ботов. */
  electricTrail(x, y, ang, color, n) {
    const side = n % 2 ? 1 : -1;
    const sway = 4 + (n % 3) * 1.5;
    this.parts.push({
      x: x - Math.cos(ang) * 8 - Math.sin(ang) * sway * side,
      y: y - Math.sin(ang) * 8 + Math.cos(ang) * sway * side,
      vx: -Math.cos(ang) * 24 - Math.sin(ang) * 12 * side,
      vy: -Math.sin(ang) * 24 + Math.cos(ang) * 12 * side,
      free: true, r: 1.2 + (n % 2) * 0.35,
      color: n % 3 ? color : '#ffffff', t: 0, life: 0.16 + (n % 3) * 0.035,
    });
  }

  /** Хвост святого сгустка: золотые, белые и мятные искры, оседающие за ним,
      и редкая крупная пылинка света. Без случайности — как electricTrail. */
  holyTrail(x, y, ang, color, n) {
    const side = n % 2 ? 1 : -1;
    const kind = n % 3;
    const sway = 3 + (n % 4) * 2.5;
    this.parts.push({
      x: x - Math.cos(ang) * (10 + kind * 4) - Math.sin(ang) * sway * side,
      y: y - Math.sin(ang) * (10 + kind * 4) + Math.cos(ang) * sway * side,
      vx: -Math.cos(ang) * 30 - Math.sin(ang) * 20 * side,
      vy: -Math.sin(ang) * 30 + Math.cos(ang) * 20 * side - 14,
      free: true, r: kind === 0 ? 3.4 : 1.7 + (n % 2) * 0.5,
      color: kind === 0 ? color : kind === 1 ? '#ffffff' : '#8bffd0',
      t: 0, life: kind === 0 ? 0.34 : 0.22 + (n % 2) * 0.06,
    });
  }

  /** Полупрозрачный силуэт бойца — след рывка, рисуется под персонажами. */
  ghost(x, y, r, color) {
    this.ghosts.push({ x, y, r, color, t: 0, life: 0.32 });
  }

  /** Клуб пыли, летящий в сторону ang и быстро тормозящий. */
  puff(x, y, ang, spd = 150) {
    const v = spd * fxRnd(0.5, 1);
    this.parts.push({
      x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v * 0.6,
      r: fxRnd(4, 9), color: 'rgba(228,238,220,.85)', t: 0, life: fxRnd(0.25, 0.45),
    });
  }

  /**
   * Мягкое облако дыма: расползается и тает — морозный выдох «Контроля».
   * size — базовый радиус клуба: облако должно оставаться в пределах конуса,
   * иначе атака выглядит шире, чем бьёт.
   */
  mist(x, y, ang, spd = 60, color = 'rgba(190,230,255,.8)', size = 13) {
    const v = spd * fxRnd(0.4, 1);
    this.parts.push({
      x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
      r: size * fxRnd(0.7, 1.15), grow: true, color, t: 0, life: fxRnd(0.3, 0.5),
    });
  }

  /**
   * Залитая вспышка: белое ядро в цветном ореоле, гаснет за доли секунды.
   * Ей взрыв набирает вес — одними кольцами он читается пусто.
   */
  flash(x, y, r, color, life = 0.2) {
    this.flashes.push({ x, y, r, color, t: 0, life });
  }

  ring(x, y, color, r0, r1, life = 0.35) {
    this.rings.push({ x, y, color, r0, r1, t: 0, life });
  }

  /**
   * Столб света, падающий с небес в точку: кончик за треть жизни спускается
   * сверху, потом луч вспыхивает пятном на земле и гаснет. Рисуется поверх
   * бойцов — свет идёт сверху, ему нечем закрываться.
   */
  beacon(x, y, color, r, life = 0.9, glow = 1) {
    this.beacons.push({ x, y, color, r, t: 0, life, glow });
  }

  floater(x, y, text, color, size = 22) {
    this.floats.push({ x: x + fxRnd(-6, 6), y, text, color, size, t: 0, life: 0.85 });
  }

  addShake(v) {
    /* Камера должна подчёркивать собственный удар, а не превращать весь бой
       в дрожащую картинку. Новый толчок заменяет слабый вместо сложения всех
       событий кадра: очередь чужих взрывов больше не раскачивает обзор. */
    this.shake = Math.min(8, Math.max(this.shake, v));
  }

  /**
   * Урон по себе заливает кадр малиновым. Удары складываются, а не заменяют
   * друг друга, как толчок камеры: очередь из пяти мелких попаданий должна
   * ощущаться сильнее одного — ради этого вспышка и заведена.
   */
  addHurt(v) {
    this.hurt = Math.min(1, this.hurt + v);
  }

  update(dt) {
    for (const p of this.parts) {
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.rise && !p.free) { p.vx *= 0.90; p.vy *= 0.90; }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);

    for (const f of this.floats) { f.t += dt; f.y -= 42 * dt; }
    this.floats = this.floats.filter((f) => f.t < f.life);

    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.life);

    for (const g of this.ghosts) g.t += dt;
    this.ghosts = this.ghosts.filter((g) => g.t < g.life);

    for (const s of this.beacons) s.t += dt;
    this.beacons = this.beacons.filter((s) => s.t < s.life);

    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter((f) => f.t < f.life);

    // к 0.75 с остаётся около половины, к полутора — пятая часть, как в жанре
    this.hurt *= Math.pow(0.35, dt);
    if (this.hurt < 0.01) this.hurt = 0;

    this.shake *= Math.pow(0.00012, dt);
    if (this.shake < 0.15) this.shake = 0;
  }

  /** Слой под персонажами: следы рывка не должны перекрывать бойцов. */
  drawUnder(ctx) {
    for (const g of this.ghosts) {
      const k = g.t / g.life;
      ctx.globalAlpha = 0.45 * (1 - k);
      ctx.fillStyle = g.color;
      circ(ctx, g.x, g.y, g.r * (1 - k * 0.25));
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx) {
    this.drawBeacons(ctx);

    for (const f of this.flashes) {
      const k = f.t / f.life;
      const r = f.r * (0.55 + k * 0.55);
      ctx.globalAlpha = (1 - k) * 0.55;
      ctx.fillStyle = f.color;
      circ(ctx, f.x, f.y, r); ctx.fill();
      ctx.globalAlpha = (1 - k) * (1 - k) * 0.9;
      ctx.fillStyle = '#ffffff';
      circ(ctx, f.x, f.y, r * 0.55); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const r of this.rings) {
      const k = r.t / r.life;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 5 * (1 - k) + 1;
      circ(ctx, r.x, r.y, r.r0 + (r.r1 - r.r0) * k);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const p of this.parts) {
      const k = p.t / p.life;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.color;
      circ(ctx, p.x, p.y, p.grow ? p.r * (0.45 + k * 0.85) : p.r * (1 - k * 0.6));
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const f of this.floats) {
      const k = f.t / f.life;
      ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      drawLabel(ctx, f.text, f.x, f.y, floatStyle(f.size, f.color));
    }
    ctx.globalAlpha = 1;
  }

  /** Луч с небес: оболочка, белое ядро внутри и разрастающееся пятно на земле. */
  drawBeacons(ctx) {
    if (!this.beacons.length) return;
    const H = 900;   // «небо» заведомо выше кадра, откуда бы ни смотрела камера
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.beacons) {
      const k = s.t / s.life;
      const drop = Math.min(1, k / 0.3);                 // кончик спускается сверху
      const fade = (k < 0.45 ? 1 : Math.max(0, (1 - k) / 0.55)) * s.glow;
      const bottom = s.y - H * (1 - drop);

      // ореол
      ctx.globalAlpha = 0.3 * fade;
      ctx.fillStyle = s.color;
      shaft(ctx, s.x, s.y - H, bottom, s.r * 1.7, s.r * 0.85);
      ctx.fill();
      // тело луча
      ctx.globalAlpha = 0.55 * fade;
      ctx.fillStyle = s.color;
      shaft(ctx, s.x, s.y - H, bottom, s.r * 0.85, s.r * 0.42);
      ctx.fill();
      // белое ядро
      ctx.globalAlpha = 0.95 * fade;
      ctx.fillStyle = '#ffffff';
      shaft(ctx, s.x, s.y - H, bottom, s.r * 0.34, s.r * 0.16);
      ctx.fill();

      // кончик, пока он ещё едет вниз, и вспышка на земле, когда доехал
      if (drop < 1) {
        ctx.globalAlpha = 0.9 * fade;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(s.x, bottom, s.r * 0.5, s.r * 0.16, 0, 0, TAU);
        ctx.fill();
      } else {
        const g = 0.9 + (k - 0.3) * 1.1;
        ctx.globalAlpha = 0.55 * fade;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.r * g, s.r * 0.44 * g, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.7 * fade;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.r * 0.55 * g, s.r * 0.24 * g, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
