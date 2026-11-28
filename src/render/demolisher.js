import { rr, circ, ink } from '@as/render/theme.js';

/**
 * Град — облик C из mockups/grad-concepts.html: робот-подрывник со стройки.
 * Облики A («Окопный 122») и B («Палубный автомат») оттуда же оставлены
 * на скины. Всё рисуется в тех же локальных единицах, что и drawHero
 * (R = 16), и вызывается оттуда по ключам skin — порядок слоёв общий
 * для всех бойцов.
 *
 * Узнаётся он силуэтом, а не краской: жёлтая каска с мигалкой торчит над
 * головой, ящик с бомбами — из-за плеча, барабан гранатомёта — в руках.
 * Сталь корпуса нейтральная, `color` бойца нужен только ауре и команде.
 */

const TAU = Math.PI * 2;

export const STEEL = '#7d8794';
export const STEEL_DARK = '#4c5460';
const STEEL_LIGHT = '#aab3bd';
const HAT = '#f0b92c';
const HAZARD_DARK = '#23262b';
const BEACON = '#ff7a2a';
const SCREEN = '#1c2a33';
const SCREEN_GLOW = '#6fe0c0';
const CRATE = '#9a6b3c';
const CRATE_DARK = '#7a522b';
const FUSE = '#c9b48a';

/* Мигалка на каске мигает с этой частотой (рад/с). Атлас печёт каску
   кадрами по ней же (SWAY.hat в render/hero.js) — числа обязаны совпадать. */
export const BEACON_W = 6;

/* Косые полосы «осторожно» в прямоугольнике — жёлтое с чёрным. */
function stripes(ctx, x, y, w, h, step = 7) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = HAT; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = HAZARD_DARK;
  for (let k = x - h; k < x + w + h; k += step * 2) {
    ctx.beginPath();
    ctx.moveTo(k, y + h); ctx.lineTo(k + step, y + h); ctx.lineTo(k + step + h, y); ctx.lineTo(k + h, y);
    ctx.fill();
  }
  ctx.restore();
}

/** Ящик за спиной, из него торчат три бомбы с запалами — та самая бомба боя. */
export function drawBombCrate(ctx, R, lw) {
  ctx.fillStyle = CRATE; rr(ctx, -R * 1.18, -R * 0.62, R * 1.05, R * 1.1, 3); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = CRATE_DARK; ctx.fillRect(-R * 1.18 + 2, -R * 0.2, R * 1.05 - 4, 2.5);
  for (let i = 0; i < 3; i++) {
    const x = -R * 0.98 + i * R * 0.32, y = -R * 0.78 - (i === 1 ? 4 : 0);
    ctx.fillStyle = HAZARD_DARK; circ(ctx, x, y, R * 0.2); ctx.fill(); ink(ctx, lw * 0.8);
    ctx.strokeStyle = FUSE; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - R * 0.2); ctx.quadraticCurveTo(x + 3, y - R * 0.4, x + 1, y - R * 0.5); ctx.stroke();
  }
}

/** Стальной корпус с косой полосой «осторожно» и светлым воротом под головой. */
export function drawHazardBody(ctx, R, lw) {
  const shape = () => rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5);
  ctx.save();
  ctx.fillStyle = STEEL; shape(); ctx.fill();
  ctx.save(); shape(); ctx.clip();
  ctx.save(); ctx.rotate(-0.5); stripes(ctx, -R * 1.2, R * 0.05, R * 2.4, R * 0.36); ctx.restore();
  ctx.fillStyle = STEEL_DARK; ctx.fillRect(-R, R * 0.62, R * 2, R);
  ctx.restore();
  shape(); ink(ctx, lw);
  // светлая полоса между головой и телом — как у всех в ростере
  ctx.fillStyle = '#d6dbe0'; rr(ctx, -R * 0.42, -R * 0.3, R * 0.84, R * 0.28, 4); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.restore();
}

/** Голова-блок вместо круга: путь, заливает и обводит drawFace. */
export function blockHead(ctx, hr) {
  rr(ctx, -hr * 0.92, -hr * 0.62, hr * 1.84, hr * 1.5, hr * 0.45);
}

/**
 * Лицо-экран. Глаза — общий язык ростера (белый круг, зрачок к прицелу),
 * только на тёмном стекле: так он робот, но смотрит так же, как соседи.
 */
export function drawScreenFace(ctx, hr, lw, pdx, pdy, eyeWhite, pupil, screen = SCREEN) {
  ctx.fillStyle = screen; rr(ctx, -hr * 0.74, -hr * 0.3, hr * 1.48, hr * 0.92, hr * 0.28); ctx.fill(); ink(ctx, lw * 0.9);
  const ey = hr * 0.1, ex = hr * 0.34;
  for (const s of [-1, 1]) {
    ctx.fillStyle = eyeWhite; circ(ctx, s * ex, ey, hr * 0.27); ctx.fill(); ink(ctx, lw * 0.8);
    ctx.fillStyle = pupil; circ(ctx, s * ex + pdx, ey + pdy, hr * 0.13); ctx.fill();
  }
  ctx.strokeStyle = SCREEN_GLOW; ctx.lineWidth = lw * 0.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-hr * 0.14, hr * 0.46); ctx.lineTo(hr * 0.14, hr * 0.46); ctx.stroke();
}

/** Каска с мигалкой. Мигалка — то, что торчит над головой и видно издалека. */
export function drawHardhat(ctx, hr, lw, t) {
  ctx.fillStyle = HAT;
  ctx.beginPath(); ctx.arc(0, -hr * 0.5, hr * 0.92, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw);
  rr(ctx, -hr * 1.12, -hr * 0.6, hr * 2.24, hr * 0.24, 4); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, -hr * 0.08, -hr * 1.36, hr * 0.16, hr * 0.8, 2); ctx.fill();
  const on = (Math.sin(t * BEACON_W) + 1) / 2;
  ctx.save();
  ctx.globalAlpha *= 0.25 + on * 0.35;
  ctx.fillStyle = '#ffb35a'; circ(ctx, 0, -hr * 1.62, hr * (0.45 + on * 0.15)); ctx.fill();
  ctx.restore();
  ctx.fillStyle = BEACON;
  ctx.beginPath(); ctx.arc(0, -hr * 1.42, hr * 0.3, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.fillStyle = STEEL_DARK; rr(ctx, -hr * 0.38, -hr * 1.46, hr * 0.76, hr * 0.12, 2); ctx.fill();
}

/** Барабанный гранатомёт в осях прицела: ствол вперёд, барабан у казны. */
export function drawDrumLauncher(ctx, R, lw) {
  ctx.fillStyle = STEEL_DARK; rr(ctx, R * 0.55, -6, R * 0.95, 12, 4); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = '#2d333b'; rr(ctx, R * 1.38, -7.5, 6, 15, 3); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = STEEL_LIGHT; circ(ctx, R * 0.42, 0, R * 0.52); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = STEEL_DARK;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU;
    circ(ctx, R * 0.42 + Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3, R * 0.09); ctx.fill();
  }
  ctx.fillStyle = HAT; circ(ctx, R * 0.42, 0, R * 0.1); ctx.fill();
}
