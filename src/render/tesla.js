import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Вольта «Тесла» (heroes/skins.js): цилиндр с медной катушкой, фрак
 * изобретателя, коробка-катушка за спиной и разрядник-«жезл». Размеры — в тех
 * же локальных единицах, что drawHero (R = 16), и внутри тех же контуров
 * торса и головы: скин не меняет ни габарита, ни точки, откуда вылетает разряд.
 *
 * Очки Вольта остаются на лице (`eyes: 'goggles'` общий с базовым), так что
 * в толпе он читается Вольтом в другой шляпе. Цвет разряда у скина фиолетовый
 * (render/flair.js, `tesla`), поэтому остальные детали держат тот же сине-медный
 * ряд: медь, ночная синева и единственный яркий пурпур в самом ядре.
 */

const COAT = '#2a3a66';
const COAT_DARK = '#1b2748';
const COPPER = '#d9843a';
const COPPER_DARK = '#8a4a1e';
const GLOW = '#c9a8ff';
const HAT = '#232b44';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Фрак: ночная синева, белая манишка клином, медные пуговицы и жёлтая молния на отвороте. */
export function drawTailcoat(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = COAT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = COAT_DARK; ctx.fillRect(-R, R * 0.48, R * 2, R);
  // манишка клином
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath(); ctx.moveTo(-R * 0.2, -R * 0.14); ctx.lineTo(R * 0.2, -R * 0.14); ctx.lineTo(0, R * 0.52); ctx.closePath(); ctx.fill();
  // медные пуговицы
  ctx.fillStyle = COPPER;
  for (let i = 0; i < 3; i++) { circ(ctx, 0, R * (0.1 + i * 0.16), R * 0.045); ctx.fill(); }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // молния на отвороте со стороны взгляда
  ctx.fillStyle = '#ffe44d';
  const x = face * R * 0.42, y = R * 0.04;
  ctx.beginPath();
  ctx.moveTo(x + R * 0.06, y - R * 0.1); ctx.lineTo(x - R * 0.1, y + R * 0.1); ctx.lineTo(x - R * 0.01, y + R * 0.1);
  ctx.lineTo(x - R * 0.07, y + R * 0.3); ctx.lineTo(x + R * 0.12, y + R * 0.04); ctx.lineTo(x + R * 0.02, y + R * 0.04);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);
}

/**
 * Цилиндр с катушкой: тёмный, высокий, с медным ободом и витками меди
 * вокруг тульи. Сверху светящаяся бусина — искра между витками. Поля
 * узкие, чтобы шляпа не закрывала очки.
 */
export function drawTeslaTop(ctx, r, lw) {
  const top = -r;
  ctx.fillStyle = HAT;
  rr(ctx, -r * 0.62, top - r * 0.92, r * 1.24, r * 1.04, r * 0.1); ctx.fill(); ink(ctx, lw);
  // медные витки
  ctx.strokeStyle = COPPER; ctx.lineWidth = lw * 0.8; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const y = top - r * (0.2 + i * 0.2);
    ctx.beginPath(); ctx.moveTo(-r * 0.6, y); ctx.quadraticCurveTo(0, y + r * 0.12, r * 0.6, y); ctx.stroke();
  }
  // поля и ободок
  ctx.fillStyle = shade(HAT, 0.8);
  ctx.beginPath(); ctx.ellipse(0, top + r * 0.12, r * 0.98, r * 0.2, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = COPPER; ctx.fillRect(-r * 0.62, top - r * 0.02, r * 1.24, r * 0.12);
  // искра на макушке
  ctx.fillStyle = GLOW; circ(ctx, 0, top - r * 1.0, r * 0.14); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = '#ffffff'; circ(ctx, -r * 0.03, top - r * 1.03, r * 0.05); ctx.fill();
}

/** Коробка-катушка за спиной: медный стержень со светящейся сферой над плечом. */
export function drawTeslaPack(ctx, R, lw, t) {
  ctx.save();
  ctx.translate(-R * 0.9, 0);
  ctx.fillStyle = COAT_DARK; rr(ctx, -R * 0.3, -R * 0.15, R * 0.6, R * 0.9, R * 0.12); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.strokeStyle = COPPER; ctx.lineWidth = lw * 0.6;
  for (const y of [0.05, 0.25, 0.45]) { ctx.beginPath(); ctx.moveTo(-R * 0.24, R * y); ctx.lineTo(R * 0.24, R * y); ctx.stroke(); }
  // стержень и сфера; она мерцает в такт, как заряд
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.6;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.15); ctx.lineTo(0, -R * 0.78); ctx.stroke();
  ctx.strokeStyle = COPPER; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.15); ctx.lineTo(0, -R * 0.78); ctx.stroke();
  const pulse = 0.75 + 0.25 * Math.sin(t * 4);
  ctx.globalAlpha = 0.35 * pulse; ctx.fillStyle = GLOW; circ(ctx, 0, -R * 0.9, R * 0.34); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = GLOW; circ(ctx, 0, -R * 0.9, R * 0.18); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = '#ffffff'; circ(ctx, -R * 0.05, -R * 0.95, R * 0.06); ctx.fill();
  ctx.restore();
}

/**
 * Разрядник-«жезл»: медная катушка на рукояти, три зубца и пурпурное ядро.
 * От базового разрядника отличается металлом и ядром, а силуэт — раздвоенный
 * наконечник и светящаяся середина — тот же: в лобби он читается тем же оружием.
 */
export function drawCoilRod(ctx, r, lw) {
  ctx.fillStyle = '#64452f';
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -2.8); ctx.lineTo(r * 0.48, -4.5);
  ctx.lineTo(r * 0.58, 3.8); ctx.lineTo(r * 0.28, 8.5);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.8);

  ctx.fillStyle = COPPER;
  rr(ctx, r * 0.38, -7.2, r * 0.86, 14.4, 5); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = COPPER_DARK; ctx.lineWidth = lw * 0.55;
  for (let i = 0; i < 5; i++) { const x = r * (0.5 + i * 0.15); ctx.beginPath(); ctx.moveTo(x, -6.4); ctx.lineTo(x + 1.2, 6.4); ctx.stroke(); }

  ctx.fillStyle = GLOW; circ(ctx, r * 1.32, 0, 4.8); ctx.fill(); ink(ctx, lw * 0.58);
  ctx.fillStyle = '#ffffff'; circ(ctx, r * 1.3, -1.2, 1.9); ctx.fill();

  ctx.fillStyle = TH.metalDark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 1.2, s * 2.6); ctx.lineTo(r * 1.74, s * 7.1); ctx.lineTo(r * 1.85, s * 4.3); ctx.lineTo(r * 1.35, s * 0.8);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.72);
  }
  ctx.strokeStyle = GLOW; ctx.lineWidth = lw * 0.65;
  ctx.beginPath();
  ctx.moveTo(r * 1.78, -4.2); ctx.lineTo(r * 1.66, -1.5); ctx.lineTo(r * 1.85, 0.2); ctx.lineTo(r * 1.66, 2.0); ctx.lineTo(r * 1.78, 4.2);
  ctx.stroke();
}
