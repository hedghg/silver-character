import { TH, rr, circ, ink } from '@as/render/theme.js';

/**
 * Мороз — облик C «Ледяной отшельник» из mockups/moroz-concepts.html.
 * Узнаётся по силуэту: остроконечный капюшон, кончик которого загибается
 * назад, и длинная белая борода, что ложится на воротник. Рисуется в тех же
 * локальных единицах, что drawHero (R = 16), и вызывается оттуда по ключам
 * skin — порядок слоёв общий для всех бойцов.
 *
 * Цвета одежды живут здесь, а не в цвете бойца: лёд `color` нужен ауре
 * и команде, а плащ и капюшон — сизые, как иней на камне.
 */

const TAU = Math.PI * 2;

const CLOTH = '#8fb0c8';
const CLOTH_DARK = '#5f7f98';
const CLOTH_LIGHT = '#cfe3f0';
const ROPE = '#c8a86a';
const ROPE_DARK = '#8d6f3c';
const BEARD = '#ffffff';
const BEARD_LINE = '#cfe3f0';
const ICE = '#dff6ff';
const WOOD = '#7a5a3c';

function icicle(ctx, x, y, len, lw) {
  ctx.fillStyle = ICE;
  ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x + 2, y); ctx.lineTo(x, y + len); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.5);
}

/* Снежинка без обводки: над капюшоном и на поле Стужи — один знак. */
function snowflake(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * r * 0.55, 0); ctx.lineTo(s * r * 0.8, -r * 0.25);
      ctx.moveTo(s * r * 0.55, 0); ctx.lineTo(s * r * 0.8, r * 0.25); ctx.stroke();
    }
  }
  ctx.restore();
}

/** Плащ в инее за спиной; колышется той же частотой, что общий плащ (3 рад/с). */
export function drawFrostCape(ctx, r, lw, t) {
  const w = Math.sin(t * 3) * 2.5;
  ctx.fillStyle = CLOTH_DARK;
  ctx.beginPath();
  ctx.moveTo(-r * 0.8, -r * 0.4); ctx.lineTo(r * 0.6, -r * 0.4);
  ctx.quadraticCurveTo(r * 0.4 + w, r * 0.9, -r * 0.2, r * 1.15);
  ctx.quadraticCurveTo(-r * 0.9 + w, r * 0.95, -r * 1.2, r * 0.2);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (const [x, y] of [[-0.9, 0.3], [-0.5, 0.75], [-0.2, 0.2], [0.2, 0.7], [-0.7, -0.1]]) {
    circ(ctx, r * x, r * y, 1.4); ctx.fill();
  }
}

/** Ряса с поясом-верёвкой: узел и свисающий конец — единственное тёплое пятно. */
export function drawFrostRobe(ctx, r, lw) {
  const path = () => rr(ctx, -r * 0.72, -r * 0.12, r * 1.44, r * 1.02, r * 0.5);
  ctx.save();
  path(); ctx.fillStyle = CLOTH; ctx.fill();
  ctx.save(); path(); ctx.clip();
  ctx.fillStyle = CLOTH_LIGHT; ctx.fillRect(-r, -r * 0.1, r * 2, 3);
  ctx.fillStyle = CLOTH_DARK; ctx.fillRect(-r, r * 0.7, r * 2, r);
  ctx.fillStyle = ROPE; ctx.fillRect(-r, r * 0.44, r * 2, r * 0.12);
  ctx.restore();
  path(); ink(ctx, lw);
  ctx.fillStyle = ROPE; circ(ctx, r * 0.24, r * 0.5, r * 0.1); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.strokeStyle = ROPE_DARK; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.24, r * 0.56); ctx.lineTo(r * 0.3, r * 0.82); ctx.stroke();
  // светлый ворот между головой и телом
  ctx.fillStyle = CLOTH_LIGHT; rr(ctx, -r * 0.46, -r * 0.3, r * 0.92, r * 0.26, 5); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.restore();
}

/**
 * Капюшон — позади лица: затылочный слой. Кончик загибается назад и вверх;
 * это то, что торчит над головой, и по нему Мороза узнают издалека.
 */
export function drawFrostHoodBack(ctx, hr, lw) {
  ctx.fillStyle = CLOTH;
  ctx.beginPath();
  ctx.moveTo(-hr * 1.24, hr * 0.56);
  ctx.quadraticCurveTo(-hr * 1.45, -hr * 1.0, -hr * 0.45, -hr * 1.45);
  ctx.quadraticCurveTo(-hr * 0.24, -hr * 2.1, -hr * 0.95, -hr * 2.35);
  ctx.quadraticCurveTo(hr * 0.55, -hr * 2.2, hr * 0.78, -hr * 1.15);
  ctx.quadraticCurveTo(hr * 1.45, -hr * 0.45, hr * 1.24, hr * 0.56);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = CLOTH_LIGHT;
  ctx.beginPath(); ctx.ellipse(-hr * 0.55, -hr * 1.22, hr * 0.32, hr * 0.15, -0.7, 0, TAU); ctx.fill();
}

/**
 * Лицо поверх круга головы: глаза ростера, белые кустистые брови, румянец
 * от мороза и борода до воротника с двумя сосульками. Рта нет — его прячет
 * борода, а усы-дуга над ней читались бы вторым ртом.
 */
export function drawHermitFace(ctx, hr, lw, pdx, pdy) {
  ctx.fillStyle = 'rgba(255, 96, 96, .34)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * hr * 0.58, hr * 0.26, hr * 0.17, hr * 0.1, 0, 0, TAU); ctx.fill(); }
  const ey = -hr * 0.04;
  for (const s of [-1, 1]) {
    ctx.fillStyle = TH.eyeWhite; circ(ctx, s * hr * 0.33, ey, hr * 0.26); ctx.fill(); ink(ctx, lw * 0.75);
    ctx.fillStyle = TH.pupil; circ(ctx, s * hr * 0.33 + pdx * 0.6, ey + pdy * 0.6, hr * 0.13); ctx.fill();
    ctx.fillStyle = '#fff'; circ(ctx, s * hr * 0.33 + pdx * 0.6 - hr * 0.04, ey + pdy * 0.6 - hr * 0.05, hr * 0.035); ctx.fill();
  }
  ctx.strokeStyle = BEARD; ctx.lineWidth = lw * 1.8; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    // брови выше глаз: концами на глазу они читались тяжёлым веком, и взгляд засыпал
    ctx.beginPath(); ctx.arc(s * hr * 0.33, ey - hr * 0.16, hr * 0.32, -Math.PI * 0.8, -Math.PI * 0.2); ctx.stroke();
  }
  ctx.fillStyle = BEARD;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.8, hr * 0.26);
  ctx.quadraticCurveTo(-hr * 0.7, hr * 1.12, 0, hr * 1.46);
  ctx.quadraticCurveTo(hr * 0.7, hr * 1.12, hr * 0.8, hr * 0.26);
  ctx.quadraticCurveTo(hr * 0.35, hr * 0.46, 0, hr * 0.38);
  ctx.quadraticCurveTo(-hr * 0.35, hr * 0.46, -hr * 0.8, hr * 0.26);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.strokeStyle = BEARD_LINE; ctx.lineWidth = 1;
  for (const k of [-0.28, 0, 0.28]) {
    ctx.beginPath(); ctx.moveTo(hr * k, hr * 0.62); ctx.lineTo(hr * k * 0.6, hr * 1.18); ctx.stroke();
  }
  icicle(ctx, -hr * 0.44, hr * 0.92, hr * 0.24, lw);
  icicle(ctx, hr * 0.46, hr * 0.9, hr * 0.2, lw);
}

/**
 * Кромка капюшона над лбом и снежинка над кончиком. Снежинка кружит
 * одной частотой (2 рад/с): поворот — треть фазы, а у снежинки шесть лучей,
 * так что на стыке периода картинка та же, и кадры атласа идут без рывка.
 */
export function drawFrostHoodTop(ctx, hr, lw, t) {
  ctx.fillStyle = CLOTH_DARK;
  ctx.beginPath(); ctx.ellipse(0, -hr * 0.7, hr * 0.98, hr * 0.34, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.7;
  ctx.beginPath(); ctx.ellipse(0, -hr * 0.7, hr * 0.98, hr * 0.34, 0, Math.PI, 0); ctx.stroke();
  const ph = t * 2;
  snowflake(ctx, -hr * 0.85, -hr * 2.62 + Math.sin(ph) * 2, hr * 0.22, ph / 3);
}

/** Посох с ледяной друзой: три кристалла веером — те же, что летят диском. */
export function drawFrostStaff(ctx, r, lw) {
  ctx.fillStyle = WOOD; rr(ctx, r * 0.15, -3.5, r * 1.15, 7, 3.5); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.save();
  const g = ctx.createRadialGradient(r * 1.5, 0, 0, r * 1.5, 0, 17);
  g.addColorStop(0, 'rgba(159,228,255,.7)'); g.addColorStop(1, 'rgba(159,228,255,0)');
  ctx.fillStyle = g; circ(ctx, r * 1.5, 0, 17); ctx.fill();
  ctx.restore();
  for (const [a, l] of [[-0.55, 9], [0, 13], [0.55, 9]]) {
    ctx.save(); ctx.translate(r * 1.3, 0); ctx.rotate(a);
    ctx.fillStyle = ICE;
    ctx.beginPath(); ctx.moveTo(0, -3.5); ctx.lineTo(l, 0); ctx.lineTo(0, 3.5); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
    ctx.restore();
  }
}
