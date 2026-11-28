import { kit, O } from '@as/render/portrait-kit.js';
import { drawChecker } from '@as/render/alice.js';

/**
 * Портрет Алисы — бюст анфас, как на рисунке автора: растрёпанные волосы,
 * левая половина чёрная, правая белая; клетчатая куртка нараспашку
 * поверх белого топа и шашка в поднятой руке у правой щеки — тем же
 * приёмом, что Звёздочка Миры и фонарь Тины: верх кадра занят значками
 * карточки (docs/portraits.md). Руки целиком не рисуем — только кулак
 * из клетчатого рукава у края, ниже лица.
 *
 * Палитра та же, что в render/alice.js: портрет обещает ту, что выйдет
 * на арену.
 */

const SKIN = '#f6dccb';
const DARK = '#2a2630';
const LIGHT = '#efece6';
const TOP = '#fbfaf6';

/* Двухцветная заливка по вертикали x = 80: левая половина тёмная. */
function split(k, path, lw = 3) {
  const ctx = k.ctx;
  k.shape(DARK, path, false);
  ctx.save(); ctx.beginPath(); path(); ctx.clip();
  ctx.fillStyle = LIGHT; ctx.fillRect(80, 0, 120, 200);
  ctx.restore();
  k.shape(null, path, true, lw);
}

/* Клетка поверх уже залитой тёмной фигуры: светлые клетки шахматкой. */
function checks(ctx, path, cell) {
  ctx.save(); ctx.beginPath(); path(); ctx.clip();
  ctx.fillStyle = LIGHT;
  for (let j = 0; j < 12; j++) {
    for (let i = 0; i < 16; i++) {
      if ((i + j) % 2) continue;
      ctx.fillRect(i * cell, 100 + j * cell, cell, cell);
    }
  }
  ctx.restore();
}

export function drawAlicePortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* волосы за головой — растрёпанное каре до плеч, рваные концы */
  split(k, () => {
    ctx.moveTo(42, 82);
    ctx.quadraticCurveTo(34, 112, 38, 132);
    const tips = [[46, 124], [52, 138], [60, 126], [100, 126], [108, 138], [114, 124], [122, 132]];
    for (const [x, y] of tips) ctx.lineTo(x, y);
    ctx.quadraticCurveTo(126, 112, 118, 82);
    ctx.arc(80, 80, 38, 0, Math.PI, true);
    ctx.closePath();
  });

  /* плечи: объёмная куртка в клетку нараспашку, в распахе белый топ */
  const coat = () => {
    ctx.moveTo(60, 118);
    ctx.quadraticCurveTo(34, 118, 28, 150);
    ctx.lineTo(24, 180); ctx.lineTo(136, 180); ctx.lineTo(132, 150);
    ctx.quadraticCurveTo(126, 118, 100, 118);
    ctx.closePath();
  };
  k.shape(DARK, coat, false);
  checks(ctx, coat, 10);
  k.shape(null, coat);
  k.shape(TOP, () => { ctx.moveTo(66, 118); ctx.lineTo(94, 118); ctx.lineTo(97, 180); ctx.lineTo(63, 180); ctx.closePath(); });
  k.line(O, [[66, 120], [62, 180]], 2.5);
  k.line(O, [[94, 120], [98, 180]], 2.5);

  // голова: мерка общего бюста — овал около 34×35 с центром у (80, 80)
  k.oval(SKIN, 80, 84, 32, 33);

  /* глаза языком ростера: белок, тёмный зрачок, блик */
  for (const s of [-1, 1]) {
    const x = 80 + s * 12, y = 88;
    k.oval('#ffffff', x, y, 8.5, 8.5);
    k.oval(DARK, x, y + 1, 4.6, 4.6, false);
    k.oval('#ffffff', x - 1.6, y - 0.6, 1.6, 1.6, false);
  }
  ctx.fillStyle = 'rgba(255, 110, 130, .28)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(80 + s * 20, 99, 6, 3.2, 0, 0, Math.PI * 2); ctx.fill(); }
  /* ехидная полуулыбка — к одному углу рта */
  ctx.strokeStyle = O; ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.moveTo(75, 104); ctx.quadraticCurveTo(81, 108, 87, 101); ctx.stroke();
  ctx.lineWidth = 3;

  /* чёлка: рваная, две пряди торчат вверх; шов посередине */
  split(k, () => {
    ctx.moveTo(47, 92);
    ctx.quadraticCurveTo(42, 52, 74, 48);
    ctx.lineTo(77, 38); ctx.lineTo(84, 48); ctx.lineTo(93, 42);
    ctx.quadraticCurveTo(96, 49, 98, 50);
    ctx.quadraticCurveTo(118, 56, 113, 90);
    const edge = [[108, 76], [102, 70], [97, 78], [90, 69], [83, 76], [76, 68], [70, 77], [63, 70], [57, 80], [52, 88]];
    for (const [x, y] of edge) ctx.lineTo(x, y);
    ctx.closePath();
  });
  ctx.strokeStyle = '#4a4452'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(80, 49); ctx.lineTo(80, 70); ctx.stroke();
  ctx.lineWidth = 3;

  /* поднятый кулак из клетчатого рукава и шашка над ним, у правой щеки */
  const cuff = () => ctx.ellipse(128, 128, 13, 12, 0, 0, Math.PI * 2);
  k.shape(DARK, cuff, false);
  checks(ctx, cuff, 7);
  k.shape(null, cuff);
  k.oval(SKIN, 128, 116, 8, 7);
  drawChecker(ctx, 129, 104, 13, false, 'king', 2.6);
}
