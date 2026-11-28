/**
 * Значок ранга бойца. Материал меняется вместе с границами шкалы: дерево,
 * серебро, золото, алмаз, мифический обсидиан в огне и чёрный на тридцать
 * пятом. Материал читается издалека и без цифры — по нему видно, насколько
 * боец наигран, даже в мелкой карточке на главном экране.
 *
 * Рисуется в квадрате 120×120, щит — ровно по центру: значок стоит в строке
 * рядом с полоской трофеев, и смещённый вниз щит выглядел бы провалившимся.
 * Украшения старших материалов (крылья, пламя, корона, лучи) выходят за щит,
 * поэтому квадрат с запасом, а обводка щита не упирается в край канваса.
 */

import { svgOf } from '@as/ui/vector.js';

const INK = '#0b1a26';
const FONT = "'Russo One', 'Rubik', sans-serif";

export const RANK_TIERS = [
  { from: 1, id: 'wood', name: 'Деревянный', top: '#d99a5b', bottom: '#7a4722', bevel: '#f3c28d' },
  { from: 10, id: 'silver', name: 'Серебряный', top: '#f4f8fb', bottom: '#7f8e9d', bevel: '#ffffff' },
  { from: 20, id: 'gold', name: 'Золотой', top: '#ffe98a', bottom: '#d18a12', bevel: '#fff6c4' },
  { from: 25, id: 'diamond', name: 'Алмазный', top: '#c9f7ff', bottom: '#2a9fd6', bevel: '#ffffff' },
  /* После алмаза камня дороже нет, поэтому тридцатые — уже не материал,
     а стихия: пурпурный обсидиан в огне. */
  { from: 30, id: 'mythic', name: 'Мифический', top: '#e05cff', bottom: '#3d1070', bevel: '#ffb3f5' },
  /* Тридцать пятый — вершина шкалы. Он почти чёрный и единственный живой:
     по тёмно-фиолетовому щиту бежит перелив, и значок узнаётся не по цвету,
     которого у него почти нет, а по движению. */
  { from: 35, id: 'black', name: 'Чёрный', top: '#3a1466', bottom: '#07020f', bevel: '#c89bff' },
];

export const rankTier = (rank) => [...RANK_TIERS].reverse().find((t) => rank >= t.from) || RANK_TIERS[0];

/* Щит — вытянутый шестиугольник, центр в (60, 60). */
const SHIELD = [[60, 16], [96, 32], [96, 80], [60, 104], [24, 80], [24, 32]];

function shieldPath(ctx, k = 1) {
  ctx.beginPath();
  SHIELD.forEach(([x, y], i) => {
    const px = 60 + (x - 60) * k, py = 60 + (y - 60) * k;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  });
  ctx.closePath();
}

function outline(ctx, lw) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function fillInk(ctx, fill, lw = 5) {
  ctx.fillStyle = fill;
  ctx.fill();
  outline(ctx, lw);
}

/* ---- украшения позади щита ---- */

function wings(ctx, fill) {
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(60 + side * 30, 42);
    ctx.lineTo(60 + side * 56, 28);
    ctx.lineTo(60 + side * 50, 48);
    ctx.lineTo(60 + side * 58, 54);
    ctx.lineTo(60 + side * 46, 70);
    ctx.lineTo(60 + side * 30, 68);
    ctx.closePath();
    fillInk(ctx, fill, 5);
  }
}

function flames(ctx) {
  const tongues = [[60, 2, 14], [38, 8, 12], [82, 8, 12], [18, 24, 10], [102, 24, 10]];
  for (const [x, y, w] of tongues) {
    ctx.beginPath();
    ctx.moveTo(x - w, 46);
    ctx.quadraticCurveTo(x - w * 1.1, y + 16, x, y);
    ctx.quadraticCurveTo(x + w * 1.1, y + 16, x + w, 46);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y, 0, 46);
    g.addColorStop(0, '#ffe36b');
    g.addColorStop(0.5, '#ff6fb5');
    g.addColorStop(1, '#8a2be2');
    fillInk(ctx, g, 5);
  }
}

function rays(ctx, t) {
  ctx.save();
  ctx.translate(60, 60);
  ctx.rotate(t * 0.25);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(-11, -30);
    ctx.lineTo(0, i % 2 ? -48 : -56);
    ctx.lineTo(11, -30);
    ctx.closePath();
    fillInk(ctx, i % 2 ? '#5b2a99' : '#2a0f4a', 3.5);
  }
  ctx.restore();
}

function crown(ctx) {
  ctx.beginPath();
  ctx.moveTo(38, 28);
  ctx.lineTo(36, 8);
  ctx.lineTo(49, 18);
  ctx.lineTo(60, 4);
  ctx.lineTo(71, 18);
  ctx.lineTo(84, 8);
  ctx.lineTo(82, 28);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 4, 0, 28);
  g.addColorStop(0, '#6d3bb8');
  g.addColorStop(1, '#1c0936');
  fillInk(ctx, g, 5);
  for (const [x, y] of [[36, 8], [60, 4], [84, 8]]) {
    ctx.beginPath();
    ctx.arc(x, y + 2, 4, 0, Math.PI * 2);
    fillInk(ctx, '#e7b8ff', 3);
  }
}

/* ---- фактура поверх щита ---- */

function grain(ctx) {
  ctx.strokeStyle = 'rgba(70, 34, 10, .45)';
  ctx.lineWidth = 3;
  for (const y of [38, 54, 72, 88]) {
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.bezierCurveTo(44, y - 7, 70, y + 7, 100, y - 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(78, 46, 6, 3, 0.3, 0, Math.PI * 2);
  ctx.stroke();
}

function rivets(ctx, fill) {
  for (const [x, y] of [[32, 40], [88, 40], [32, 76], [88, 76]]) {
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    fillInk(ctx, fill, 2.5);
  }
}

function facets(ctx, alpha = 0.55) {
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = 2.5;
  for (const [x, y] of SHIELD) {
    ctx.beginPath();
    ctx.moveTo(60, 60);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha / 2})`;
  ctx.beginPath();
  ctx.moveTo(60, 60); ctx.lineTo(60, 16); ctx.lineTo(24, 32);
  ctx.closePath();
  ctx.fill();
}

/* Перелив чёрного — два слоя, и у обоих нет шва, на котором цикл
   начинался бы заново рывком.
   Первый — мягкое свечение, которое «дышит» по синусу: оно непрерывно само.
   Второй — радужная полоса наискось. Она движется по диагонали от места,
   где целиком за щитом, до места, где целиком за ним с другой стороны,
   с разгоном и торможением, а потом стоит за краем паузу. Раньше полоса
   шла по кругу и в конце цикла была ещё на щите — отсюда и был обрыв. */
const SWEEP = 1.8;   // секунд идёт полоса
const REST = 1.6;    // секунд пауза за краем
const HALF = 36;     // полуширина полосы вдоль диагонали

function sheen(ctx, t) {
  const glow = 0.16 + 0.12 * Math.sin(t * 1.6);
  const r = ctx.createRadialGradient(60, 44, 4, 60, 60, 60);
  r.addColorStop(0, `rgba(190, 120, 255, ${glow})`);
  r.addColorStop(1, 'rgba(190, 120, 255, 0)');
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, 120, 120);

  const phase = (t % (SWEEP + REST)) / SWEEP;
  if (phase >= 1) return;
  const k = phase * phase * (3 - 2 * phase);   // плавный разгон и торможение
  /* Проекция щита на диагональ (x + y) / √2 лежит в пределах 28…141:
     полоса начинается и кончается на полуширину за этими краями. */
  const from = 28 - HALF - 4, to = 141 + HALF + 4;
  const c = from + (to - from) * k;
  const p0 = (c - HALF) / Math.SQRT2, p1 = (c + HALF) / Math.SQRT2;
  const g = ctx.createLinearGradient(p0, p0, p1, p1);
  g.addColorStop(0, 'rgba(160, 90, 255, 0)');
  g.addColorStop(0.3, 'rgba(160, 90, 255, .5)');
  g.addColorStop(0.5, 'rgba(255, 130, 235, .75)');
  g.addColorStop(0.7, 'rgba(110, 210, 255, .5)');
  g.addColorStop(1, 'rgba(110, 210, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 120, 120);
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 ? r * 0.3 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/** Нарисовать значок в квадрате size×size; `t` — секунды, для перелива чёрного. */
export function drawRankBadge(ctx, rank, size, t = 0) {
  const tier = rankTier(rank);
  ctx.save();
  ctx.scale(size / 120, size / 120);

  if (tier.id === 'gold') wings(ctx, '#ffd23f');
  if (tier.id === 'diamond') wings(ctx, '#9fe9ff');
  if (tier.id === 'mythic') flames(ctx);
  if (tier.id === 'black') rays(ctx, t);

  shieldPath(ctx);
  const g = ctx.createLinearGradient(0, 16, 0, 104);
  g.addColorStop(0, tier.top);
  g.addColorStop(1, tier.bottom);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  shieldPath(ctx);
  ctx.clip();
  if (tier.id === 'wood') grain(ctx);
  if (tier.id === 'diamond') facets(ctx);
  if (tier.id === 'black') { facets(ctx, 0.18); sheen(ctx, t); }
  ctx.restore();

  shieldPath(ctx);
  outline(ctx, 8);
  shieldPath(ctx, 0.8);
  ctx.strokeStyle = tier.bevel;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (tier.id === 'silver') rivets(ctx, '#dfe7ee');
  if (tier.id === 'wood') rivets(ctx, '#5a3518');
  if (tier.id === 'diamond') sparkle(ctx, 84, 30, 9);
  if (tier.id === 'mythic') sparkle(ctx, 86, 34, 7);
  if (tier.id === 'black') {
    crown(ctx);
    // искра мигает в такт переливу, чтобы значок жил и в мелком размере
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3);
    sparkle(ctx, 86, 36, 8);
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const num = String(rank);
  // у чёрного сверху корона — цифра чуть ниже, чтобы не упираться в неё
  const cy = tier.id === 'black' ? 66 : 62;
  ctx.font = `${num.length > 1 ? 40 : 46}px ${FONT}`;
  ctx.strokeStyle = INK; ctx.lineWidth = 10;
  ctx.strokeText(num, 60, cy);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(num, 60, cy);
  ctx.restore();
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Готовый значок — вектором (ui/vector.js): меню растянуто целиком
 * (--ui-scale), и канвас на большом экране шёл пикселями. Цифра — текст
 * внутри SVG, так что пришедший позже шрифт подхватится сам.
 *
 * Чёрный значок перерисовывается каждый кадр, пока он в документе.
 * Экраны меню пересобираются, и выброшенный значок сам останавливает свой
 * цикл; не вставленный за секунду — тоже, чтобы не крутиться вечно впустую.
 */
export function rankBadge(rank, size) {
  const svg = svgOf(size, size, (ctx) => drawRankBadge(ctx, rank, size, 0));
  svg.setAttribute('class', 'rank-badge');
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  title.textContent = `${rankTier(rank).name} ранг ${rank}`;

  if (rankTier(rank).id === 'black' && !reducedMotion()) {
    let seen = false;
    let waited = 0;
    const tick = (ms) => {
      if (svg.isConnected) seen = true;
      else if (seen || ++waited > 60) return;
      svg.repaint((ctx) => drawRankBadge(ctx, rank, size, ms / 1000));
      svg.prepend(title);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  svg.prepend(title);
  return svg;
}
