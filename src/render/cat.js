import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Детали кота-матроса (Коржик). Облик выбран по макету
 * mockups/korzhik-preview.html: бескозырка и тельняшка юнги, противень кока.
 * Облики B и C оттуда же стали скинами (heroes/skins.js) и нарисованы внизу
 * файла; макет остаётся эталоном для них.
 *
 * Все размеры — в тех же локальных единицах, что и в render/hero.js
 * (R = 16), и внутри тех же контуров торса и головы: другой костюм не
 * меняет ни видимых габаритов бойца, ни точки, откуда вылетает снаряд.
 */

const NAVY = '#1f3556';
const STRIPE = '#c4621c';   // тёмные полосы на рыжей шерсти
const MUZZLE = '#fff3e2';

/* ---------------- коржик ---------------- */
function scallopPath(ctx, x, y, rad, rot, n = 10) {
  ctx.beginPath();
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const k = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos((n / 2) * a)), 0.55);
    const px = x + Math.cos(a + rot) * rad * k, py = y + Math.sin(a + rot) * rad * k;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Фигурный коржик — и на противне, и в полёте. */
export function drawCookie(ctx, x, y, rad, rot, lw) {
  scallopPath(ctx, x, y, rad, rot); ctx.fillStyle = '#e39a3f'; ctx.fill(); ink(ctx, lw);
  scallopPath(ctx, x, y, rad * 0.8, rot); ctx.fillStyle = '#f2b75a'; ctx.fill();
  ctx.fillStyle = '#f8c874';
  ctx.beginPath(); ctx.ellipse(x - rad * 0.12, y - rad * 0.18, rad * 0.46, rad * 0.34, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.ellipse(x - rad * 0.3, y - rad * 0.38, rad * 0.16, rad * 0.08, -0.6, 0, Math.PI * 2); ctx.fill();
}

/* ---------------- хвост: вместо аксессуара за спиной ---------------- */
export function drawTail(ctx, R, col, lw, t, moving, stripe = STRIPE) {
  const sw = Math.sin(t * (moving ? 9 : 2.6)) * R * 0.2;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.45, R * 0.55);
    ctx.bezierCurveTo(-R * 1.35, R * 0.62, -R * 1.4 + sw * 0.3, -R * 0.05, -R * 1.05 + sw, -R * 0.6);
  };
  ctx.lineCap = 'round';
  path(); ctx.strokeStyle = TH.outline; ctx.lineWidth = R * 0.36 + lw * 2; ctx.stroke();
  path(); ctx.strokeStyle = col; ctx.lineWidth = R * 0.36; ctx.stroke();
  ctx.strokeStyle = stripe; ctx.lineWidth = R * 0.1;
  for (const [x, y] of [[-R * 1.18, R * 0.42], [-R * 1.3, R * 0.02]]) {
    ctx.beginPath(); ctx.moveTo(x - R * 0.14, y - R * 0.05); ctx.lineTo(x + R * 0.14, y + R * 0.05); ctx.stroke();
  }
  ctx.fillStyle = stripe; circ(ctx, -R * 1.05 + sw, -R * 0.6, R * 0.2); ctx.fill(); ink(ctx, lw * 0.8);
}

/* ---------------- тельняшка ---------------- */
function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

export function drawVest(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = '#f7f5ef'; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = NAVY;
  for (let y = -R * 0.02; y < R * 0.45; y += R * 0.2) ctx.fillRect(-R, y, R * 2, R * 0.09);
  ctx.fillRect(-R, R * 0.48, R * 2, R);
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-R, R * 0.46, R * 2, R * 0.12);
  ctx.fillStyle = '#ffd23f'; rr(ctx, -R * 0.1, R * 0.44, R * 0.2, R * 0.16, 1); ctx.fill();
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // эмблема Убийцы — на штанах, полосы тельняшки её бы съели
  const x = face * R * 0.36, y = R * 0.72, s = R * 0.12;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.55, y + s * 0.9); ctx.lineTo(x, y + s * 0.45); ctx.lineTo(x - s * 0.55, y + s * 0.9);
  ctx.closePath(); ctx.fill();
}

/* ---------------- голова ---------------- */
export function drawEars(ctx, r, col, lw) {
  for (const s of [-1, 1]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(s * r * 0.22, -r * 0.84); ctx.lineTo(s * r * 0.9, -r * 1.16); ctx.lineTo(s * r * 0.9, -r * 0.34);
    ctx.closePath(); ctx.fill(); ink(ctx, lw);
    ctx.fillStyle = '#ffb3bf';
    ctx.beginPath();
    ctx.moveTo(s * r * 0.42, -r * 0.8); ctx.lineTo(s * r * 0.8, -r * 0.99); ctx.lineTo(s * r * 0.79, -r * 0.54);
    ctx.closePath(); ctx.fill();
  }
}

export function drawCatFace(ctx, r, lw, pdx, pdy, stripe = STRIPE, muzzle = MUZZLE) {
  ctx.strokeStyle = stripe; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
  for (const s of [-1, 1]) for (const y of [-r * 0.05, r * 0.16]) {
    ctx.beginPath(); ctx.moveTo(s * r * 0.97, y); ctx.lineTo(s * r * 0.74, y + r * 0.04); ctx.stroke();
  }
  ctx.fillStyle = muzzle;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.19, r * 0.44, r * 0.26, r * 0.2, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(0, r * 0.6, r * 0.17, r * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  // зелёные глаза с вертикальным зрачком — косятся на прицел, как у всех
  /* Взгляд приходит в пикселях, рассчитанных на обычную голову. Глаз кота
     мельче, и без ограничения радужка со зрачком уезжали за белок. Сдвиг
     режем так, чтобы радужка всегда оставалась внутри глаза. */
  const ey = -r * 0.06, ex = r * 0.36;
  const eyeR = r * 0.28, irisR = r * 0.17;
  const room = eyeR - irisR - lw * 0.4;
  const len = Math.hypot(pdx, pdy);
  const k = len > room ? room / len : 1;
  const lx = pdx * k, ly = pdy * k;
  for (const s of [-1, 1]) {
    ctx.fillStyle = TH.eyeWhite; circ(ctx, s * ex, ey, eyeR); ctx.fill(); ink(ctx, lw * 0.8);
    ctx.save(); circ(ctx, s * ex, ey, eyeR); ctx.clip();
    ctx.fillStyle = '#86cf45'; circ(ctx, s * ex + lx, ey + ly, irisR); ctx.fill();
    ctx.fillStyle = TH.pupil;
    ctx.beginPath(); ctx.ellipse(s * ex + lx, ey + ly, r * 0.05, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; circ(ctx, s * ex - r * 0.07 + lx * 0.5, ey - r * 0.09 + ly * 0.5, r * 0.05); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ff8fa3';
  ctx.beginPath(); ctx.moveTo(-r * 0.11, r * 0.27); ctx.lineTo(r * 0.11, r * 0.27); ctx.lineTo(0, r * 0.4); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.5);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.5;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.4); ctx.quadraticCurveTo(-r * 0.06, r * 0.54, -r * 0.18, r * 0.48);
  ctx.moveTo(0, r * 0.4); ctx.quadraticCurveTo(r * 0.06, r * 0.54, r * 0.18, r * 0.48);
  ctx.stroke();
  ctx.lineWidth = lw * 0.42;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.42, r * 0.38); ctx.lineTo(s * r * 0.98, r * 0.3);
    ctx.moveTo(s * r * 0.42, r * 0.48); ctx.lineTo(s * r * 0.96, r * 0.52);
    ctx.stroke();
  }
}

/** Бескозырка набекрень, с лентами и золотыми буквами на околыше. */
export function drawBeskozyrka(ctx, r, lw) {
  const top = -r;
  ctx.save();
  ctx.translate(0, top); ctx.rotate(-0.2); ctx.translate(0, -top);
  ctx.fillStyle = NAVY;
  for (const [x0, x1, y1] of [[0.5, 1.02, 17], [0.7, 1.3, 13]]) {
    ctx.beginPath();
    ctx.moveTo(r * x0, top + 2); ctx.lineTo(r * x0 + 3.5, top + 2);
    ctx.lineTo(r * x1 + 2, top + y1); ctx.lineTo(r * x1 - 0.5, top + y1 - 2.5); ctx.lineTo(r * x1 - 3, top + y1);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  }
  ctx.fillStyle = NAVY; rr(ctx, -r * 0.8, top - 1.5, r * 1.6, 7, 3); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = '#ffd23f';
  for (let i = -2; i <= 2; i++) { rr(ctx, i * r * 0.18 - 1.1, top + 1, 2.2, 2.2, 1); ctx.fill(); }
  ctx.fillStyle = '#f7f7f2';
  ctx.beginPath(); ctx.ellipse(0, top - 4, r * 1.0, r * 0.36, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = '#dfe4e8';
  ctx.beginPath(); ctx.ellipse(r * 0.1, top - 3, r * 0.5, r * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = NAVY; circ(ctx, r * 0.1, top - 3.5, 1.6); ctx.fill();
  ctx.restore();
}

/* ---------------- противень ---------------- */
export function drawTray(ctx, r, lw) {
  ctx.fillStyle = '#8a95a1'; rr(ctx, r * 0.4, -r * 0.72, r * 1.3, r * 1.44, 3.5); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = '#b8c2cc'; rr(ctx, r * 0.5, -r * 0.6, r * 1.1, r * 1.2, 2.5); ctx.fill();
  ctx.fillStyle = '#6f7a86'; rr(ctx, r * 0.1, -r * 0.14, r * 0.34, r * 0.28, 2); ctx.fill(); ink(ctx, lw * 0.6);
  // горка коржиков, сваленных как попало: нижние рисуются первыми, верхние налезают
  for (const [x, y, k, rot] of TRAY_PILE) drawCookie(ctx, r * x, r * y, r * k, rot, lw * 0.5);
}

/* Горка на противне: [x, y, радиус, поворот] в долях r. Числа заданы, а не
   случайны: иначе горка перемешивалась бы каждый кадр. */
const TRAY_PILE = [
  [0.78, 0.36, 0.22, 0.4],
  [1.34, 0.4, 0.2, 1.9],
  [1.3, -0.4, 0.21, 2.6],
  [0.8, -0.3, 0.2, 0.9],
  [1.08, 0.12, 0.23, 1.3],
  [1.2, -0.12, 0.21, 0.2],
  [0.92, -0.02, 0.2, 2.2],
];

/** Светлые подушечки на лапах — лапы у кота того же цвета, что и голова. */
export function drawPawPad(ctx, x, y, R, muzzle = MUZZLE) {
  ctx.fillStyle = muzzle; circ(ctx, x, y, R * 0.1); ctx.fill();
}

/** Ступни — рыжие лапы, а не тёмные штанины, как у остальных. */
export const pawColor = (col) => shade(col, 0.8);

/* ---------------- скины (heroes/skins.js) ---------------- */

/* Эмблема Убийцы: у всех костюмов кота она на штанах или на дождевике —
   на груди её съели бы полосы, гюйс и застёжки. */
function emblem(ctx, x, y, s) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.55, y + s * 0.9); ctx.lineTo(x, y + s * 0.45); ctx.lineTo(x - s * 0.55, y + s * 0.9);
  ctx.closePath(); ctx.fill();
}

/** Кок: белая рубаха и синий гюйс с двумя полосками на плечах, красный узел. */
export function drawCollar(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = '#f4f1ea'; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = NAVY; ctx.fillRect(-R, R * 0.5, R * 2, R);
  ctx.fillStyle = '#2b5a93';
  rr(ctx, -R * 0.8, -R * 0.3, R * 1.6, R * 0.52, R * 0.12); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = R * 0.05;
  for (const d of [0.08, 0.18]) {
    ctx.beginPath(); ctx.moveTo(-R * 0.8, R * (0.22 - d)); ctx.lineTo(R * 0.8, R * (0.22 - d)); ctx.stroke();
  }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  ctx.fillStyle = '#e0455e';
  ctx.beginPath(); ctx.moveTo(-R * 0.2, R * 0.18); ctx.lineTo(R * 0.2, R * 0.18); ctx.lineTo(0, R * 0.52); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.6);
  circ(ctx, 0, R * 0.2, R * 0.11); ctx.fill(); ink(ctx, lw * 0.6);
  emblem(ctx, face * R * 0.4, R * 0.72, R * 0.11);
}

/** Штормовой: тёмный дождевик целиком и две жёлтые застёжки-клыка. */
export function drawRaincoat(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = '#24466e'; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = '#1a3452'; ctx.fillRect(-R, R * 0.55, R * 2, R);
  // блик плаща со стороны взгляда: без него тёмный торс читался дырой
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(face > 0 ? -R * 0.55 : R * 0.41, -R * 0.1, R * 0.14, R);
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  ctx.fillStyle = '#ffcf3a';
  for (const y of [R * 0.08, R * 0.34]) { rr(ctx, -R * 0.14, y, R * 0.28, R * 0.1, 1.5); ctx.fill(); ink(ctx, lw * 0.45); }
  emblem(ctx, face * R * 0.42, R * 0.3, R * 0.12);
}

/** Белая матросская панамка набекрень, со строчкой по полям. */
export function drawDixie(ctx, r, lw) {
  const top = -r;
  ctx.save();
  ctx.translate(r * 0.12, top); ctx.rotate(0.3); ctx.translate(0, -top);
  ctx.fillStyle = '#f7f7f2';
  ctx.beginPath(); ctx.arc(0, top + 3, r * 0.6, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = '#cfd6dc'; ctx.lineWidth = lw * 0.45;
  ctx.beginPath(); ctx.moveTo(0, top + 3 - r * 0.58); ctx.lineTo(0, top + 2); ctx.stroke();
  ctx.fillStyle = '#ffffff'; rr(ctx, -r * 0.88, top, r * 1.76, 7.5, 3.7); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = '#b9c3cc'; ctx.lineWidth = lw * 0.35; ctx.setLineDash([2, 2]);
  ctx.beginPath(); ctx.moveTo(-r * 0.75, top + 3.8); ctx.lineTo(r * 0.75, top + 3.8); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Зюйдвестка: поля длиннее сзади, жёлтая изнанка и ремешок под подбородок. */
export function drawSouwester(ctx, r, lw) {
  const top = -r;
  ctx.save();
  ctx.translate(0, top); ctx.rotate(-0.1); ctx.translate(0, -top);
  ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(-r * 0.86, top + 6); ctx.quadraticCurveTo(-r * 0.95, r * 0.3, -r * 0.55, r * 0.72); ctx.stroke();
  ctx.fillStyle = '#24466e';
  ctx.beginPath(); ctx.ellipse(-r * 0.08, top + 5, r * 1.18, r * 0.34, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = '#ffcf3a';
  ctx.beginPath(); ctx.ellipse(-r * 0.08, top + 6.5, r * 1.02, r * 0.16, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#2d5683';
  ctx.beginPath(); ctx.arc(0, top + 3, r * 0.66, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = '#3d6c9e'; ctx.lineWidth = lw * 0.45;
  for (const a of [-0.45, 0.45]) {
    ctx.beginPath(); ctx.moveTo(0, top + 3 - r * 0.64); ctx.quadraticCurveTo(r * a, top - 2, r * a * 1.25, top + 3); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Плетёная корзинка с выпечкой. Вылет тот же, что у противня, — атака та же
 * и видна так же: коржики лежат сверху, откуда и полетят.
 */
export function drawBasket(ctx, r, lw) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 2.4;
  ctx.beginPath(); ctx.arc(r * 0.95, 0, r * 0.62, Math.PI * 0.65, Math.PI * 1.35); ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = lw * 1.1; ctx.stroke();
  const body = () => { ctx.beginPath(); ctx.ellipse(r * 1.05, 0, r * 0.48, r * 0.68, 0, 0, Math.PI * 2); };
  ctx.fillStyle = '#c28a4a'; body(); ctx.fill(); ink(ctx, lw);
  ctx.save();
  body(); ctx.clip();
  ctx.strokeStyle = '#9b6630'; ctx.lineWidth = lw * 0.4;
  for (let k = -1; k <= 1; k += 0.35) {
    ctx.beginPath(); ctx.moveTo(r * 0.5, r * k); ctx.lineTo(r * 1.6, r * (k + 0.4)); ctx.stroke();
  }
  ctx.restore();
  drawCookie(ctx, r * 1.2, -r * 0.28, r * 0.24, 0.4, lw * 0.5);
  drawCookie(ctx, r * 1.25, r * 0.22, r * 0.24, 1.2, lw * 0.5);
}
