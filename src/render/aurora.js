import { rr, circ, ink } from '@as/render/theme.js';

/**
 * Скин Мороза «Северное сияние» (heroes/skins.js): ледяной венец вместо
 * капюшона, ночная ряса с полосой сияния, плащ-лента и посох с кольцом.
 * Размеры — в тех же локальных единицах, что drawHero (R = 16), и внутри тех
 * же контуров торса и головы: скин не меняет ни габарита, ни точки, откуда
 * летит диск.
 *
 * Борода Мороза остаётся (лицо `hermit` общее с базовым): без капюшона она
 * видна целиком и есть главный признак. Сияние — единственный новый цвет,
 * зелёно-фиолетовый переход; диск за посохом подхватывает те же два цвета
 * (render/flair.js, `aurora`), а лёд в самой друзе остаётся голубым.
 */

const NIGHT = '#243a5c';
const NIGHT_DARK = '#16253d';
const GREEN = '#6dffc4';
const VIOLET = '#a98bff';
const ICE = '#dff6ff';
const WOOD = '#6a4f3a';

/** Лента сияния: градиент зелёный → фиолетовый поперёк заданной полосы. */
function ribbon(x0, y0, x1, y1, ctx) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, GREEN); g.addColorStop(1, VIOLET);
  return g;
}

/** Ряса: ночная синева, лента сияния наискось через грудь и узкий пояс. */
export function drawAuroraRobe(ctx, R, lw) {
  const path = () => rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5);
  path(); ctx.fillStyle = NIGHT; ctx.fill();
  ctx.save(); path(); ctx.clip();
  ctx.fillStyle = NIGHT_DARK; ctx.fillRect(-R, R * 0.62, R * 2, R);
  ctx.fillStyle = ribbon(-R * 0.7, -R * 0.1, R * 0.7, R * 0.5, ctx);
  ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.moveTo(-R * 0.8, R * 0.05); ctx.lineTo(-R * 0.8, R * 0.3); ctx.lineTo(R * 0.8, R * 0.7); ctx.lineTo(R * 0.8, R * 0.42); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  // звёзды на ткани
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  for (const [x, y] of [[-0.45, 0.62], [0.2, 0.78], [-0.1, 0.0], [0.5, -0.02]]) { circ(ctx, R * x, R * y, 1.1); ctx.fill(); }
  ctx.restore();
  path(); ink(ctx, lw);
}

/**
 * Ледяной венец: пять зубцов-сосулек над макушкой, плавающая над ними
 * лента сияния. Венец сидит на голой голове — капюшона нет, и борода Мороза
 * остаётся видна целиком.
 */
export function drawAuroraCrown(ctx, hr, lw, t) {
  const base = -hr * 0.72;
  ctx.fillStyle = '#b6e8ff';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.82, base + hr * 0.1);
  for (let i = 0; i < 5; i++) {
    const x0 = -hr * 0.82 + (i / 5) * hr * 1.64, x1 = -hr * 0.82 + ((i + 1) / 5) * hr * 1.64;
    const h = hr * (i === 2 ? 0.95 : i % 2 ? 0.5 : 0.7);
    ctx.lineTo((x0 + x1) / 2, base - h);
    ctx.lineTo(x1, base + hr * 0.1);
  }
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.beginPath(); ctx.moveTo(-hr * 0.1, base - hr * 0.1); ctx.lineTo(0, base - hr * 0.8); ctx.lineTo(hr * 0.1, base - hr * 0.1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fcbf0'; ctx.fillRect(-hr * 0.82, base + hr * 0.02, hr * 1.64, hr * 0.14);
  // лента над венцом: бежит волной
  const ph = t * 2;
  ctx.strokeStyle = ribbon(-hr, 0, hr, 0, ctx); ctx.lineWidth = lw * 1.1; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const x = -hr * 1.0 + (i / 8) * hr * 2.0, y = base - hr * 1.28 + Math.sin(ph + i * 0.9) * hr * 0.12;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke(); ctx.globalAlpha = 1;
}

/**
 * Плащ: тот же силуэт, что у плаща базового Мороза (hermit.js), — один цельный
 * подол за спиной. Прежний, с двумя языками внизу, выглядел оторванным от
 * бойца и читался как два крыла. Сияние теперь не отдельная фигура, а кайма
 * по подолу и тонкая полоса поперёк: плащ остаётся тканью.
 */
export function drawAuroraCape(ctx, R, lw, t) {
  const w = Math.sin(t * 3) * 2.5;
  const hem = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.8, -R * 0.4); ctx.lineTo(R * 0.6, -R * 0.4);
    ctx.quadraticCurveTo(R * 0.4 + w, R * 0.9, -R * 0.2, R * 1.15);
    ctx.quadraticCurveTo(-R * 0.9 + w, R * 0.95, -R * 1.2, R * 0.2);
    ctx.closePath();
  };
  hem(); ctx.fillStyle = NIGHT_DARK; ctx.fill();
  ctx.save(); hem(); ctx.clip();
  // кайма сияния по нижнему краю и узкая лента наискось
  ctx.fillStyle = ribbon(-R * 1.2, R * 0.6, R * 0.6, R * 1.2, ctx);
  ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.moveTo(-R * 1.4, R * 0.78 + w * 0.3); ctx.quadraticCurveTo(-R * 0.3, R * 1.18, R * 0.7, R * 0.72); ctx.lineTo(R * 0.7, R * 1.4); ctx.lineTo(-R * 1.4, R * 1.4); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.moveTo(-R * 0.9, R * 0.05); ctx.lineTo(-R * 0.9, R * 0.2); ctx.lineTo(R * 0.5, R * 0.45); ctx.lineTo(R * 0.5, R * 0.3); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  for (const [x, y] of [[-0.9, 0.3], [-0.5, 0.6], [-0.2, 0.1], [0.2, 0.55]]) { circ(ctx, R * x, R * y, 1.2); ctx.fill(); }
  ctx.restore();
  hem(); ink(ctx, lw);
}

/** Посох: длинное древко и кольцо с кристаллом внутри. Друза та же, что на диске. */
export function drawAuroraStaff(ctx, r, lw) {
  ctx.fillStyle = WOOD; rr(ctx, r * 0.15, -3.5, r * 1.1, 7, 3.5); ctx.fill(); ink(ctx, lw * 0.85);
  /* Сияние вокруг кольца — лёгкая дымка, а не пятно: плотное закрывало
     кристалл и самого бойца позади посоха. */
  const g = ctx.createRadialGradient(r * 1.55, 0, 6, r * 1.55, 0, 15);
  g.addColorStop(0, 'rgba(160,255,214,.22)'); g.addColorStop(1, 'rgba(169,139,255,0)');
  ctx.fillStyle = g; circ(ctx, r * 1.55, 0, 15); ctx.fill();
  ctx.strokeStyle = ribbon(r * 1.2, -8, r * 1.9, 8, ctx); ctx.lineWidth = lw * 1.4;
  circ(ctx, r * 1.55, 0, 8); ctx.stroke();
  for (const [a, l] of [[-0.55, 9], [0, 13], [0.55, 9]]) {
    ctx.save(); ctx.translate(r * 1.55, 0); ctx.rotate(a);
    ctx.fillStyle = ICE;
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(l, 0); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
    ctx.restore();
  }
}
