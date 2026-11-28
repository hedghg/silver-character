import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Финна «Глубинный» (heroes/skins.js): водолазный скафандр, медный шлем
 * с иллюминатором и помпа с шлангом за спиной. Всё в тех же локальных
 * единицах, что drawHero (R = 16), и внутри тех же контуров торса и головы:
 * скин не меняет ни габарита, ни точки, откуда бьёт якорь.
 *
 * Лицо Финна остаётся видно через стекло — седая борода и есть его опознавательный
 * знак. Шлем рисуется кольцом вокруг головы, а не колпаком поверх лица, поэтому
 * и в толпе, и в меню Финн читается Финном в латунной оправе.
 */

const BRASS = '#c98f3a';
const BRASS_LIGHT = '#f0c566';
const BRASS_DARK = '#7d5418';
const SUIT = '#2f6b63';
const SUIT_DARK = '#1f4944';
const LEAD = '#5a6670';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Скафандр: прорезиненная ткань, медный воротник, свинцовый пояс и манометр. */
export function drawDiveSuit(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = SUIT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = SUIT_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);
  // складки на груди — ткань, а не броня
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = lw * 0.5;
  for (const y of [R * 0.1, R * 0.26]) { ctx.beginPath(); ctx.moveTo(-R * 0.6, y); ctx.quadraticCurveTo(0, y + R * 0.1, R * 0.6, y); ctx.stroke(); }
  // свинцовый пояс с грузами
  ctx.fillStyle = shade(BRASS, 0.7); ctx.fillRect(-R, R * 0.44, R * 2, R * 0.14);
  ctx.fillStyle = LEAD;
  for (const x of [-0.5, -0.17, 0.17, 0.5]) { rr(ctx, x * R - R * 0.1, R * 0.5, R * 0.2, R * 0.26, 2); ctx.fill(); }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);

  // манометр на груди со стороны взгляда
  const x = face * R * 0.34, y = R * 0.22;
  ctx.fillStyle = BRASS; circ(ctx, x, y, R * 0.17); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = '#f3f7f4'; circ(ctx, x, y, R * 0.11); ctx.fill();
  ctx.strokeStyle = '#d6453a'; ctx.lineWidth = lw * 0.45;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R * 0.07, y - R * 0.05); ctx.stroke();
}

/**
 * Водолазные очки, сдвинутые на лоб, вместо шлема: шлем закрывал и лицо, и
 * волосы, и Финн в нём не читался человеком. Теперь голова открыта — седая
 * шевелюра и борода — а водолаза выдают латунные очки на ремешке.
 */
export function drawDiverGoggles(ctx, r, lw) {
  const y = -r * 0.66;
  // ремешок поперёк лба
  ctx.fillStyle = '#2f353c';
  ctx.beginPath(); ctx.moveTo(-r * 1.0, y - r * 0.12); ctx.quadraticCurveTo(0, y - r * 0.34, r * 1.0, y - r * 0.12);
  ctx.lineTo(r * 1.0, y + r * 0.1); ctx.quadraticCurveTo(0, y - r * 0.12, -r * 1.0, y + r * 0.1);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7);
  for (const s of [-1, 1]) {
    const x = s * r * 0.38;
    ctx.fillStyle = BRASS; circ(ctx, x, y - r * 0.06, r * 0.27); ctx.fill(); ink(ctx, lw * 0.8);
    ctx.fillStyle = 'rgba(150,220,235,.85)'; circ(ctx, x, y - r * 0.06, r * 0.18); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; circ(ctx, x - r * 0.06, y - r * 0.12, r * 0.05); ctx.fill();
    ctx.strokeStyle = BRASS_LIGHT; ctx.lineWidth = lw * 0.45;
    ctx.beginPath(); ctx.arc(x, y - r * 0.06, r * 0.24, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
  }
  ctx.fillStyle = BRASS_DARK; rr(ctx, -r * 0.12, y - r * 0.12, r * 0.24, r * 0.12, 2); ctx.fill(); ink(ctx, lw * 0.5);
}

/**
 * Помпа за спиной вместо бухты каната: латунный цилиндр с вентилем и виток
 * шланга, уходящий к штуцеру на шлеме. Вылет за плечо тот же, что у бухты.
 */
export function drawAirPump(ctx, R, lw, t) {
  ctx.save();
  ctx.translate(-R * 0.95, -R * 0.02);
  const sway = Math.sin(t * 2.4) * 0.8;
  // шланг: петля вверх, к шлему
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -R * 0.4); ctx.bezierCurveTo(-R * 0.6, -R * 0.8 + sway, -R * 0.2, -R * 0.9, R * 0.5, -R * 0.62); ctx.stroke();
  ctx.strokeStyle = '#7a8a64'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.4); ctx.bezierCurveTo(-R * 0.6, -R * 0.8 + sway, -R * 0.2, -R * 0.9, R * 0.5, -R * 0.62); ctx.stroke();
  // цилиндр
  ctx.fillStyle = BRASS; rr(ctx, -R * 0.28, -R * 0.48, R * 0.56, R * 1.12, R * 0.26); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.fillStyle = 'rgba(255,255,255,.4)'; rr(ctx, -R * 0.16, -R * 0.34, R * 0.1, R * 0.8, R * 0.05); ctx.fill();
  ctx.fillStyle = BRASS_DARK; ctx.fillRect(-R * 0.28, R * 0.1, R * 0.56, R * 0.1);
  // вентиль
  ctx.fillStyle = '#d6453a'; circ(ctx, 0, -R * 0.56, R * 0.12); ctx.fill(); ink(ctx, lw * 0.55);
  ctx.restore();
}
