import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Скин Брана «Пожарный» (heroes/skins.js): каска с гребнем, боёвка со
 * светоотражающими полосами, баллон за спиной. Всё в тех же локальных
 * единицах, что drawHero (R = 16), и внутри тех же контуров торса и головы:
 * скин не меняет ни габарита, ни точки, откуда бьёт дробовик.
 *
 * Красное у базового Брана — лицо и форма. У пожарного лицо естественного
 * тона, и красное уходит на каску: узнаётся он по ней и по баллону, а цвет
 * бойца `color` остаётся ауре и эффектам.
 */

const HELMET = '#d63a2f';
const BRASS = '#e8b84a';
const COAT = '#2c3e57';
const COAT_DARK = '#1f2d40';
const REFLECT = '#d9f04a';     // светоотражающая полоса: жёлто-лимонная, видна на тёмном
const SILVER = '#dfe6ea';
const TANK = '#c9d2d8';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Боёвка: тёмная куртка, две полосы-отражателя и эмблема Танка на штанине. */
export function drawFireCoat(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = COAT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = COAT_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);
  /* Полоса — лимонная с серебряной серединой, как на настоящей боёвке.
     Две штуки: одна терялась под головой и читалась ремнём. */
  for (const y of [R * 0.12, R * 0.36]) {
    ctx.fillStyle = REFLECT; ctx.fillRect(-R, y, R * 2, R * 0.12);
    ctx.fillStyle = SILVER; ctx.fillRect(-R, y + R * 0.04, R * 2, R * 0.04);
  }
  // застёжка по центру — без неё куртка читалась свитером
  ctx.fillStyle = shade(COAT, 0.7); ctx.fillRect(-R * 0.03, -R * 0.12, R * 0.06, R * 0.62);
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);

  const x = face * R * 0.34, y = R * 0.74, s = R * 0.12;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.85, y - s * 0.5); ctx.lineTo(x + s * 0.85, y + s * 0.3);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.85, y + s * 0.3); ctx.lineTo(x - s * 0.85, y - s * 0.5);
  ctx.closePath(); ctx.fill();
}

/**
 * Каска с гребнем и длинным задним полем. Заднее поле спускается к шее —
 * это и отличает пожарную каску от строительной сверху. Козырёк спереди
 * короткий и выше бровей: сердитый взгляд Брана — половина его лица.
 */
export function drawFireHelmet(ctx, r, lw) {
  const top = -r;
  // заднее поле: сзади — это −x, кадр уже отзеркален по взгляду
  ctx.fillStyle = shade(HELMET, 0.78);
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, top + 4);
  ctx.quadraticCurveTo(-r * 1.25, top + 7, -r * 1.2, top + r * 0.95);
  ctx.lineTo(-r * 0.86, top + r * 0.9);
  ctx.quadraticCurveTo(-r * 0.9, top + 9, -r * 0.4, top + 6);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);

  const dome = () => { ctx.beginPath(); ctx.arc(0, top + 5, r * 0.94, Math.PI, 0); ctx.closePath(); };
  ctx.fillStyle = HELMET; dome(); ctx.fill(); ink(ctx, lw);
  ctx.save(); dome(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, top - 3, r * 0.4, r * 0.16, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // гребень поперёк купола — его видно даже в толпе
  ctx.fillStyle = shade(HELMET, 1.18);
  rr(ctx, -r * 0.1, top - r * 0.62, r * 0.2, r * 0.8, r * 0.1); ctx.fill(); ink(ctx, lw * 0.7);

  // козырёк и кант
  ctx.fillStyle = shade(HELMET, 0.62);
  ctx.beginPath(); ctx.ellipse(r * 0.4, top + 5.5, r * 0.78, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw * 0.8);

  // латунный щиток-герб спереди
  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(r * 0.14, top - 2); ctx.lineTo(r * 0.5, top - 2); ctx.lineTo(r * 0.46, top + 3.5);
  ctx.lineTo(r * 0.32, top + 5.5); ctx.lineTo(r * 0.18, top + 3.5); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.55);
  ctx.fillStyle = shade(BRASS, 0.6); circ(ctx, r * 0.32, top + 1.4, 1.2); ctx.fill();
}

/**
 * Баллон дыхательного аппарата за спиной вместо наплечников: вылет за
 * плечо тот же, что у рюкзака Ампера, а стоячий цилиндр с вентилем
 * узнаётся со спины.
 */
export function drawAirTank(ctx, R, lw) {
  ctx.save();
  /* Сдвинут за край головы и торса: ближе к середине их силуэт закрывал
     баллон почти целиком, и сзади Бран читался без него. */
  ctx.translate(-R * 0.9, -R * 0.05);
  ctx.fillStyle = TANK; rr(ctx, -R * 0.26, -R * 0.62, R * 0.52, R * 1.3, R * 0.26); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.fillStyle = 'rgba(255,255,255,.45)'; rr(ctx, -R * 0.15, -R * 0.46, R * 0.1, R * 0.9, R * 0.05); ctx.fill();
  ctx.fillStyle = REFLECT; ctx.fillRect(-R * 0.26, R * 0.18, R * 0.52, R * 0.1);
  ctx.fillStyle = TH.metalDark; rr(ctx, -R * 0.1, -R * 0.82, R * 0.2, R * 0.24, 2); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = HELMET; circ(ctx, 0, -R * 0.86, R * 0.1); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.restore();
}
