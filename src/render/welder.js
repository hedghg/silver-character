import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Ампера «Сварщик» (heroes/skins.js): поднятая маска, кожаный фартук
 * с подпалинами, два баллона за спиной и тот же дробовик, только с горелкой
 * вместо витков. Размеры — в тех же локальных единицах, что drawHero (R = 16),
 * и внутри тех же контуров торса и головы: скин не меняет ни габарита, ни
 * точки, откуда бьёт картечь.
 *
 * Лицо Ампера остаётся открытым — маска поднята на лоб, как у сварщика в
 * перекуре, а не опущена: его простое лицо и есть его узнаваемость. Искры
 * дроби (render/flair.js, `weld`) оранжевые из тех же соображений: раскалённый
 * металл — единственный яркий цвет в облике.
 */

const LEATHER = '#8a5a34';
const LEATHER_DARK = '#5e3b20';
const MASK = '#3b4350';
const GLASS = '#1d2a33';
const SPARK = '#ffb347';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Фартук: тёмная рубаха, кожаный нагрудник с лямкой, подпалины и заклёпки. */
export function drawWeldApron(ctx, R, lw) {
  torsoPath(ctx, R);
  ctx.fillStyle = '#5a6068'; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  // нагрудник: узкий сверху, шире к поясу
  ctx.fillStyle = LEATHER;
  ctx.beginPath(); ctx.moveTo(-R * 0.34, -R * 0.14); ctx.lineTo(R * 0.34, -R * 0.14); ctx.lineTo(R * 0.62, R * 0.95); ctx.lineTo(-R * 0.62, R * 0.95); ctx.closePath(); ctx.fill();
  ctx.fillStyle = LEATHER_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);
  // подпалины
  ctx.fillStyle = 'rgba(30,20,14,.5)';
  for (const [x, y, r] of [[-0.25, 0.2, 0.1], [0.2, 0.1, 0.07], [0.12, 0.38, 0.09]]) { circ(ctx, R * x, R * y, R * r); ctx.fill(); }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // заклёпки на лямках
  ctx.fillStyle = TH.metal;
  for (const x of [-0.34, 0.34]) { circ(ctx, R * x, -R * 0.06, R * 0.05); ctx.fill(); }
  // карман с отвёрткой
  ctx.strokeStyle = LEATHER_DARK; ctx.lineWidth = lw * 0.6;
  rr(ctx, -R * 0.2, R * 0.28, R * 0.4, R * 0.22, 2); ctx.stroke();
  ctx.fillStyle = '#d6453a'; ctx.fillRect(R * 0.05, R * 0.18, R * 0.07, R * 0.15);
}

/**
 * Поднятая маска: тёмный купол над лбом и откинутое стекло. Бандана
 * остаётся под ней узкой полосой — по ней Ампера узнают и в таком наряде.
 */
export function drawWeldMask(ctx, r, lw) {
  // бандана-подшлемник
  ctx.fillStyle = '#d6453a';
  ctx.beginPath(); ctx.arc(0, 0, r * 1.04, Math.PI * 1.08, Math.PI * 1.92); ctx.arc(0, 0, r * 0.84, Math.PI * 1.92, Math.PI * 1.08, true); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.8);
  // купол
  ctx.fillStyle = MASK;
  ctx.beginPath(); ctx.ellipse(0, -r * 1.02, r * 0.98, r * 0.66, 0, Math.PI, TAU); ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = shade(MASK, 1.4); ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 1.35, r * 0.36, r * 0.14, -0.3, 0, TAU); ctx.fill();
  // откинутое стекло — плоский козырёк надо лбом
  ctx.fillStyle = GLASS;
  rr(ctx, -r * 0.8, -r * 1.12, r * 1.6, r * 0.34, r * 0.1); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = 'rgba(255,170,70,.55)';
  rr(ctx, -r * 0.62, -r * 1.07, r * 0.6, r * 0.09, 2); ctx.fill();
  // шарниры
  ctx.fillStyle = TH.metal;
  for (const s of [-1, 1]) { circ(ctx, s * r * 0.84, -r * 0.95, r * 0.08); ctx.fill(); ink(ctx, lw * 0.5); }
}

/** Два баллона за спиной: красный ацетилен и синий кислород, шланг и вентили. */
export function drawGasTanks(ctx, R, lw) {
  ctx.save();
  ctx.translate(-R * 0.95, R * 0.02);
  for (const [dx, col] of [[-R * 0.12, '#d6453a'], [R * 0.2, '#3a7dd6']]) {
    ctx.fillStyle = col; rr(ctx, dx - R * 0.18, -R * 0.5, R * 0.36, R * 1.14, R * 0.16); ctx.fill(); ink(ctx, lw * 0.85);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, dx - R * 0.1, -R * 0.38, R * 0.07, R * 0.8, R * 0.03); ctx.fill();
    ctx.fillStyle = TH.metal; rr(ctx, dx - R * 0.08, -R * 0.62, R * 0.16, R * 0.16, 2); ctx.fill(); ink(ctx, lw * 0.5);
  }
  // шланг между вентилями и вниз к горелке
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-R * 0.12, -R * 0.58); ctx.bezierCurveTo(-R * 0.5, -R * 0.9, -R * 0.6, R * 0.2, -R * 0.35, R * 0.7); ctx.stroke();
  ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-R * 0.12, -R * 0.58); ctx.bezierCurveTo(-R * 0.5, -R * 0.9, -R * 0.6, R * 0.2, -R * 0.35, R * 0.7); ctx.stroke();
  ctx.restore();
}

/**
 * Дробовик с горелкой: то же ложе, ствол и цевьё, что у базового (`coilShotgun`),
 * но вместо медных витков — шланг и голубое пламя дежурки на дульном срезе.
 * Дробовик остаётся дробовиком: форма и длина совпадают с базовым.
 */
export function drawTorchGun(ctx, r, lw) {
  ctx.fillStyle = '#7a4a2c';
  ctx.beginPath();
  ctx.moveTo(-r * 0.02, -3.2); ctx.lineTo(r * 0.5, -4.8); ctx.lineTo(r * 0.6, 4.4); ctx.lineTo(r * 0.12, 8.6);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);

  ctx.fillStyle = '#5a4a3c';
  rr(ctx, r * 0.42, -5.6, r * 0.5, 10.4, 3); ctx.fill(); ink(ctx, lw);

  ctx.fillStyle = '#b0773a';
  rr(ctx, r * 0.86, -4.6, r * 1.02, 6.2, 2.5); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = '#9a6238';
  rr(ctx, r * 0.98, 1.2, r * 0.5, 5.2, 2.5); ctx.fill(); ink(ctx, lw * 0.7);
  // шланг от рукоятки к баллонам
  ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = lw * 0.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.5, -4.5); ctx.quadraticCurveTo(r * 0.1, -11, -r * 0.35, -8); ctx.stroke();
  // полосы нагрева на стволе
  ctx.strokeStyle = SPARK; ctx.lineWidth = lw * 0.55;
  for (const x of [1.14, 1.3, 1.46]) { ctx.beginPath(); ctx.moveTo(r * x - 1, -4.2); ctx.lineTo(r * x + 1, 0.8); ctx.stroke(); }

  ctx.fillStyle = TH.metalDark;
  rr(ctx, r * 1.82, -5.4, r * 0.18, 7.8, 2); ctx.fill(); ink(ctx, lw * 0.65);
  // дежурное пламя на срезе
  ctx.fillStyle = '#8fd8ff';
  ctx.beginPath(); ctx.moveTo(r * 2.02, -3.6); ctx.quadraticCurveTo(r * 2.34, -2.6, r * 2.3, -1.4); ctx.quadraticCurveTo(r * 2.34, -0.2, r * 2.02, 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; circ(ctx, r * 2.08, -1.6, 1.3); ctx.fill();
}
