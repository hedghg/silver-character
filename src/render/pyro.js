import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Града «Пиротехник» (heroes/skins.js): праздничный конус со звёздами и
 * бенгальским огнём, жилет с рядом ракет, связка ракет за спиной и тот же
 * барабанный миномёт, раскрашенный как салютная установка. Размеры — в тех
 * же локальных единицах, что drawHero (R = 16), и внутри тех же контуров
 * торса и головы: скин не меняет ни габарита, ни точки, откуда летит бомба.
 *
 * Голова-блок и экранное лицо Града остаются: стальная голова под
 * конусом — главный признак бойца. Бомба с фитилём, летящая на цель, тоже
 * та же; салютными у скина становятся искры и цвет фитиля (render/flair.js,
 * `firework`), а не её форма.
 */

const RED = '#d6453a';
const BLUE = '#3a7dd6';
const YELLOW = '#f2c744';
const GREEN = '#5acb6a';
const VEST = '#ece6d6';   // белая эмаль, а не тёмная ткань: робот-салют ярче базового Града

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Жилет: тёмная ткань, ряд ракет-патронов поперёк груди и жёлтый шнур. */
export function drawRocketVest(ctx, R, lw) {
  torsoPath(ctx, R);
  ctx.fillStyle = VEST; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = shade(VEST, 0.82); ctx.fillRect(-R, R * 0.55, R * 2, R);
  const cols = [RED, YELLOW, BLUE, GREEN];
  for (let i = 0; i < 4; i++) {
    const x = -R * 0.45 + i * R * 0.3;
    ctx.fillStyle = cols[i]; rr(ctx, x - R * 0.09, R * 0.0, R * 0.18, R * 0.46, R * 0.07); ctx.fill(); ink(ctx, lw * 0.55);
    ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.moveTo(x - R * 0.09, R * 0.02); ctx.lineTo(x, -R * 0.12); ctx.lineTo(x + R * 0.09, R * 0.02); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
}

/**
 * Праздничный конус: полосатый, со звёздами и бенгальским огнём на макушке.
 * Искры мигают в такт — SWAY.hat.partyCone в hero.js отвечает за ту же частоту.
 */
export function drawPartyCone(ctx, hr, lw, t) {
  const base = -hr * 0.62;
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(-hr * 0.72, base); ctx.lineTo(0, base - hr * 1.5); ctx.lineTo(hr * 0.72, base); ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-hr * 0.72, base); ctx.lineTo(0, base - hr * 1.5); ctx.lineTo(hr * 0.72, base); ctx.closePath(); ctx.clip();
  ctx.fillStyle = YELLOW;
  for (const [y, h] of [[0.3, 0.14], [0.7, 0.14]]) ctx.fillRect(-hr, base - hr * y - hr * h / 2 - hr * 0.1, hr * 2, hr * h);
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of [[-0.25, 0.5], [0.2, 0.2], [0.05, 0.95]]) { circ(ctx, hr * x, base - hr * y, hr * 0.07); ctx.fill(); }
  ctx.restore();
  // помпон-козырёк — резинка под подбородок не нужна, ободок хватает
  ctx.fillStyle = BLUE; ctx.fillRect(-hr * 0.72, base - hr * 0.02, hr * 1.44, hr * 0.14);
  // бенгальский огонь: палочка и мигающие лучики
  const tipX = 0, tipY = base - hr * 1.5;
  ctx.strokeStyle = TH.metalDark; ctx.lineWidth = lw * 0.7;
  ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(tipX, tipY - hr * 0.3); ctx.stroke();
  const blink = 0.6 + 0.4 * Math.sin(t * 5);
  ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = lw * 0.5; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, l = hr * (0.22 + 0.12 * ((i + Math.round(t * 5)) % 2)) * blink;
    ctx.beginPath(); ctx.moveTo(tipX, tipY - hr * 0.3); ctx.lineTo(tipX + Math.cos(a) * l, tipY - hr * 0.3 + Math.sin(a) * l); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; circ(ctx, tipX, tipY - hr * 0.3, hr * 0.06); ctx.fill();
}

/** Связка ракет за спиной вместо ящика с бомбами: три ракеты, каждая своего цвета, с фитилями. */
export function drawRocketRack(ctx, R, lw) {
  ctx.fillStyle = '#7a5a3c'; rr(ctx, -R * 1.18, -R * 0.1, R * 1.05, R * 0.9, 3); ctx.fill(); ink(ctx, lw);
  for (const [i, col] of [RED, YELLOW, BLUE].entries()) {
    const x = -R * 0.98 + i * R * 0.32, y = -R * 0.18 - (i === 1 ? 5 : 0);
    ctx.fillStyle = col; rr(ctx, x - R * 0.12, y - R * 0.2, R * 0.24, R * 0.72, R * 0.1); ctx.fill(); ink(ctx, lw * 0.7);
    ctx.fillStyle = '#f4f1e8';
    ctx.beginPath(); ctx.moveTo(x - R * 0.12, y - R * 0.18); ctx.lineTo(x, y - R * 0.46); ctx.lineTo(x + R * 0.12, y - R * 0.18); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);
  }
  ctx.strokeStyle = TH.metalDark; ctx.lineWidth = lw * 0.7;
  ctx.beginPath(); ctx.moveTo(-R * 1.18, R * 0.2); ctx.lineTo(-R * 0.13, R * 0.2); ctx.stroke();
}

/**
 * Салютная установка: тот же барабан и тот же ствол, что у миномёта Града
 * (`drumLauncher`), но барабан раскрашен долями, а на срезе — звезда. Длина и
 * толщина совпадают с базовым.
 */
export function drawFireworkLauncher(ctx, R, lw) {
  ctx.fillStyle = '#4a5260'; rr(ctx, R * 0.55, -6, R * 0.95, 12, 4); ctx.fill(); ink(ctx, lw);
  // кольца на стволе
  for (const [x, col] of [[0.75, RED], [0.98, YELLOW], [1.2, BLUE]]) { ctx.fillStyle = col; ctx.fillRect(R * x, -6, R * 0.1, 12); }
  ctx.fillStyle = '#2d333b'; rr(ctx, R * 1.38, -7.5, 6, 15, 3); ctx.fill(); ink(ctx, lw * 0.8);
  // барабан: шесть долей разных цветов
  const cols = [RED, YELLOW, GREEN, BLUE, RED, YELLOW];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = cols[i];
    ctx.beginPath(); ctx.moveTo(R * 0.42, 0); ctx.arc(R * 0.42, 0, R * 0.52, (i / 6) * TAU, ((i + 1) / 6) * TAU); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(R * 0.42, 0, R * 0.52, 0, TAU); ink(ctx, lw);
  ctx.fillStyle = '#2d333b'; circ(ctx, R * 0.42, 0, R * 0.12); ctx.fill();
  // звезда на срезе
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, rad = i % 2 ? 2.4 : 5;
    const x = R * 1.62 + Math.cos(a) * rad, y = Math.sin(a) * rad;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);
}
