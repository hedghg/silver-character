import { TH, circ, shaft, snowflake } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/* Зоны супер-способностей в два слоя: живой круг по земле — под бойцами,
   знак и полоса времени — поверх них. Какой слой когда, решает renderer.js. */

/** '#rrggbb' + доля → строка rgba(); нужна для мягких заливок с растушёвкой. */
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Зоны супер-способностей: живой круг с бегущим пунктиром и пульсом внутри. */
export function drawZones(ctx, game, t) {
  for (const z of game.zones) {
    const fade = z.t / z.life > 0.8 ? (1 - z.t / z.life) / 0.2 : 1;
    ctx.save();
    /* Кислотная лужа рисуется без кольца: у неё нет чёткого края, за который
       «безопасно», это разлив, а не поле супера. Мягкая заливка с растушёвкой
       к краю плюс пузыри из drawAcidField — и никакой обводки. */
    if (z.icon === 'acid') {
      const grd = ctx.createRadialGradient(z.x, z.y, z.r * 0.1, z.x, z.y, z.r);
      grd.addColorStop(0, rgba(z.color, 0.34 * fade));
      grd.addColorStop(0.7, rgba(z.color, 0.2 * fade));
      grd.addColorStop(1, rgba(z.color, 0));
      ctx.fillStyle = grd;
      circ(ctx, z.x, z.y, z.r); ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.globalAlpha = 0.22 * fade;
    ctx.fillStyle = z.color;
    circ(ctx, z.x, z.y, z.r); ctx.fill();
    ctx.strokeStyle = z.color;
    ctx.globalAlpha = 0.75 * fade;
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = t * 40 * (z.friendly ? 1 : -1);
    circ(ctx, z.x, z.y, z.r); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.3 * fade;
    ctx.lineWidth = 3;
    circ(ctx, z.x, z.y, z.r * (0.3 + 0.65 * ((t * 0.7) % 1))); ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 *  Верхний слой зон: знак способности и полоса времени. Рисуется поверх
 *  бойцов — иначе тот, кто встал в зону, закрывает собой её же таймер.
 * ------------------------------------------------------------------ */

export function drawZoneFx(ctx, game, t) {
  for (const z of game.zones) {
    const k = z.t / z.life;
    const fade = k > 0.85 ? (1 - k) / 0.15 : 1;
    if (z.icon === 'snow') drawFrostField(ctx, z, t, fade);
    else if (z.icon === 'holy') drawHolyField(ctx, z, t, fade);
    else if (z.icon === 'acid') drawAcidField(ctx, z, t, fade);
    if (!z.noTimer) drawZoneTimer(ctx, z, k, fade);
  }
  ctx.globalAlpha = 1;
}

/**
 * Кольцо-таймер по краю зоны: заполняется по часовой от верха и показывает,
 * сколько супера осталось. Полное кольцо — зона гаснет прямо сейчас.
 */
function drawZoneTimer(ctx, z, k, fade) {
  const r = z.r + 11;
  const a0 = -Math.PI / 2;
  ctx.save();
  ctx.lineCap = 'round';

  ctx.globalAlpha = 0.3 * fade;
  ctx.strokeStyle = TH.outline;
  ctx.lineWidth = 7.5;
  circ(ctx, z.x, z.y, r); ctx.stroke();

  ctx.globalAlpha = 0.95 * fade;
  ctx.strokeStyle = z.color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(z.x, z.y, r, a0, a0 + Math.max(0.02, k) * TAU);
  ctx.stroke();

  // головка на конце — по ней видно, что полоса едет
  const a = a0 + k * TAU;
  ctx.fillStyle = '#ffffff';
  circ(ctx, z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, 4); ctx.fill();
  ctx.restore();
}

/** Кислотная лужа: пара пузырей, лениво всплывающих и лопающихся. Мелко и
 *  без таймера — таких луж за супер набегает дорожка, и каждая живёт секунду. */
function drawAcidField(ctx, z, t, fade) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const p = z.seed + i * 2.1;
    // пузырь всплывает: фаза гонит его вверх и раздувает, на верхе он лопается
    const ph = (t * 0.9 + p) % 1;
    const rad = z.r * (0.18 + 0.24 * i / 3);
    const bx = z.x + Math.cos(p * 5.3) * z.r * 0.4;
    const by = z.y + Math.sin(p * 3.1) * z.r * 0.3 - ph * z.r * 0.3;
    ctx.globalAlpha = 0.5 * fade * (1 - ph);
    ctx.fillStyle = '#eaffa0';
    circ(ctx, bx, by, rad * (0.5 + ph * 0.6)); ctx.fill();
  }
  ctx.restore();
}

/** «Стужа»: крупная снежинка в центре и мелочь, кружащая по полю. */
function drawFrostField(ctx, z, t, fade) {
  ctx.save();
  ctx.globalAlpha = 0.5 * fade;
  ctx.strokeStyle = '#eaf9ff';
  snowflake(ctx, z.x, z.y, z.r * 0.5, t * 0.3, 5.5);
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = '#ffffff';
  snowflake(ctx, z.x, z.y, z.r * 0.5, t * 0.3, 2);

  for (let i = 0; i < 7; i++) {
    const p = z.seed + i * 1.37;
    const a = p * 2.4 + t * (0.22 + (i % 3) * 0.07);
    const rad = z.r * (0.38 + ((i * 0.13 + p) % 1) * 0.55);
    const x = z.x + Math.cos(a) * rad;
    const y = z.y + Math.sin(a) * rad * 0.85 + Math.sin(t * 1.5 + p) * 4;
    ctx.globalAlpha = 0.6 * fade;
    ctx.strokeStyle = '#ffffff';
    snowflake(ctx, x, y, 6 + (i % 3) * 2.5, p - t * 0.7, 1.8);
  }
  ctx.restore();
}

/** «Родник»: мягкий столб света сверху и искры, поднимающиеся с земли. */
function drawHolyField(ctx, z, t, fade) {
  const pulse = 0.78 + Math.sin(t * 2.2) * 0.22;
  const top = z.y - 640, bot = z.y + z.r * 0.4;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // столб гасим градиентом с обоих концов: сплошная заливка обрывалась
  // ровной чертой поперёк зоны и читалась как край какой-то плашки
  ctx.globalAlpha = fade * pulse;
  /* Столб нарочно едва заметен: плотный, он заливал светом бойцов в поле
     и в драке читался как помеха, а не как зона. Где поле — говорят искры
     и таймер, столб только подсказывает, откуда оно. */
  ctx.fillStyle = beamGrad(ctx, top, bot, '234,255,216', 0.1);
  shaft(ctx, z.x, top, bot, z.r * 0.85, z.r * 0.45);
  ctx.fill();
  ctx.fillStyle = beamGrad(ctx, top, bot, '255,255,255', 0.11);
  shaft(ctx, z.x, top, bot, z.r * 0.26, z.r * 0.12);
  ctx.fill();
  ctx.restore();

  ctx.save();
  for (let i = 0; i < 9; i++) {
    const p = (z.seed * 0.37 + i * 0.611) % 1;
    const ph = (t * 0.5 + p) % 1;
    const a = (z.seed + i * 2.1) * 3.1;
    const rad = z.r * (0.2 + ((i * 0.17 + p) % 1) * 0.7);
    ctx.globalAlpha = (1 - ph) * 0.85 * fade;
    ctx.fillStyle = '#eaffd8';
    circ(ctx, z.x + Math.cos(a) * rad, z.y + Math.sin(a) * rad * 0.8 - ph * 66,
         3.4 * (1 - ph * 0.55));
    ctx.fill();
  }
  ctx.restore();
}

/** Вертикальный градиент столба света: прозрачный вверху, яркий в теле, гаснет к земле. */
function beamGrad(ctx, top, bot, rgb, a) {
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(' + rgb + ',0)');
  g.addColorStop(0.55, 'rgba(' + rgb + ',' + a + ')');
  g.addColorStop(0.86, 'rgba(' + rgb + ',' + a + ')');
  g.addColorStop(1, 'rgba(' + rgb + ',0)');
  return g;
}
