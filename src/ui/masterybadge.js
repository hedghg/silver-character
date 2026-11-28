import { masteryMetal, masteryRoman } from '@as/progression/mastery.js';

/**
 * Значок уровня мастерства: восьмиконечная звезда цвета металла (бронза,
 * серебро, золото) с римской цифрой ступени. Уровня ещё нет — тусклая
 * заготовка без цифры: место под значок на шкале видно с первого боя.
 *
 * Рисуется в квадрате 100×100 и масштабируется под `size`; обводка и цифра
 * не зависят от размера, поэтому и в строке рядом с именем, и на карточке
 * награды значок читается одинаково.
 */

const INK = '#0b1a26';
const FONT = "'Russo One', 'Rubik', sans-serif";

const METALS = {
  bronze: { top: '#f3b27a', bottom: '#8a4a1e', shine: '#ffd9b3' },
  silver: { top: '#f4f8fb', bottom: '#7f8e9d', shine: '#ffffff' },
  gold: { top: '#ffe98a', bottom: '#d18a12', shine: '#fff6c4' },
  none: { top: '#5a6a7e', bottom: '#2a3748', shine: '#7d8da1' },
};

function starPath(ctx, cx, cy, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Нарисовать значок уровня `level` (0..9) в квадрат со стороной `size` в точке (x, y). */
export function drawMasteryBadge(ctx, level, x, y, size) {
  const m = METALS[masteryMetal(level)];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';

  starPath(ctx, 50, 52, 46, 33, 8);
  const g = ctx.createLinearGradient(0, 6, 0, 98);
  g.addColorStop(0, m.top);
  g.addColorStop(1, m.bottom);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();

  // блик: внутренняя звезда поменьше, светлее
  starPath(ctx, 50, 52, 33, 24, 8);
  ctx.strokeStyle = m.shine;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (level > 0) {
    ctx.font = `400 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.strokeText(masteryRoman(level), 50, 56);
    ctx.fillStyle = '#fff';
    ctx.fillText(masteryRoman(level), 50, 56);
  }
  ctx.restore();
}

/** Значок готовым канвасом: резкий на любом dpr, место в раскладке — `size` пикселей. */
export function masteryBadge(level, size = 64) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = size + 'px';
  cv.className = 'mastery-badge';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  drawMasteryBadge(ctx, level, 0, 0, size);
  return cv;
}
