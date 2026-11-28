import { kit, spark } from '@as/render/portrait-kit.js';

/**
 * Портрет Мороза — бюст ледяного отшельника анфас. Палитра та же, что
 * в render/hermit.js: портрет обещает того, кто выйдет на арену.
 *
 * Капюшон шире головы, кончик загибается назад — верх кадра занят значками
 * карточки, поэтому кончик туда только заглядывает. Из-за правого плеча
 * торчит посох с ледяной друзой: он говорит «Мороз» раньше, чем прочитается
 * лицо. Борода ложится на плечи и уходит под плашку с именем.
 */

const CLOTH = '#8fb0c8';
const CLOTH_DARK = '#5f7f98';
const CLOTH_LIGHT = '#cfe3f0';
const SKIN = '#eec6a8';
const BEARD = '#ffffff';
const ICE = '#dff6ff';
const WOOD = '#7a5a3c';

export function drawHermitPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* посох за правым плечом: древко наискось, друза над плечом */
  k.line('#142438', [[112, 170], [128, 60]], 9);
  k.line(WOOD, [[112, 170], [128, 60]], 5);
  ctx.save();
  const g = ctx.createRadialGradient(130, 50, 0, 130, 50, 24);
  g.addColorStop(0, 'rgba(159,228,255,.75)'); g.addColorStop(1, 'rgba(159,228,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(130, 50, 24, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  for (const [a, l] of [[-2.2, 16], [-1.55, 22], [-0.9, 16]]) {
    k.save(129, 58, a);
    k.poly(ICE, [[0, -5], [l, 0], [0, 5]]);
    k.restore();
  }
  spark(k, 146, 34, 5, '#ffffff');

  /* плечи: сизая ряса с плащом */
  const shoulders = () => {
    ctx.moveTo(24, 163); ctx.quadraticCurveTo(28, 116, 62, 112);
    ctx.lineTo(98, 112); ctx.quadraticCurveTo(134, 116, 138, 163);
    ctx.closePath();
  };
  k.shape(CLOTH_DARK, shoulders);
  k.poly(CLOTH, [[50, 116], [110, 116], [104, 163], [56, 163]], false);
  k.shape(null, shoulders);
  for (const [x, y] of [[40, 138], [120, 132], [46, 152], [116, 150]]) k.oval('rgba(255,255,255,.6)', x, y, 2, 2, false);

  ctx.save();
  ctx.translate(80, 82);

  /* капюшон за головой, кончик загнут назад и вверх */
  k.shape(CLOTH, () => {
    ctx.moveTo(-44, 26);
    ctx.quadraticCurveTo(-52, -36, -16, -52);
    ctx.quadraticCurveTo(-8, -72, -34, -80);
    ctx.quadraticCurveTo(18, -76, 28, -40);
    ctx.quadraticCurveTo(52, -16, 44, 26);
    ctx.closePath();
  });
  k.oval(CLOTH_LIGHT, -20, -44, 11, 5, false, -0.7);

  /* лицо: круг кожи, тень кромки капюшона, глаза ростера, белые брови */
  k.oval(SKIN, 0, 0, 33, 34);
  k.oval('rgba(255,255,255,.2)', -11, -14, 13, 7, false, -0.5);
  k.shape(CLOTH_DARK, () => ctx.ellipse(0, -24, 34, 12, 0, Math.PI, 0));
  k.oval('rgba(255,96,96,.34)', -20, 9, 6, 3.5, false);
  k.oval('rgba(255,96,96,.34)', 20, 9, 6, 3.5, false);
  for (const x of [-12, 12]) {
    k.oval('#ffffff', x, -1, 8, 9);
    k.oval('#16233a', x + 1.5, 0, 4.5, 5.5, false);
    k.oval('#ffffff', x, -3, 1.4, 1.4, false);
  }
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(s * 12, -3, 11, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.strokeStyle = BEARD; ctx.lineWidth = 5; ctx.stroke(); ctx.lineWidth = 3;
  }

  /* борода до плашки с сосульками */
  k.shape(BEARD, () => {
    ctx.moveTo(-29, 9);
    ctx.quadraticCurveTo(-26, 46, 0, 60);
    ctx.quadraticCurveTo(26, 46, 29, 9);
    ctx.quadraticCurveTo(13, 17, 0, 14);
    ctx.quadraticCurveTo(-13, 17, -29, 9);
    ctx.closePath();
  });
  for (const x of [-9, 0, 9]) k.line('#cfe3f0', [[x, 24], [x * 0.6, 46]], 1.5);
  for (const [x, y, l] of [[-16, 32, 9], [17, 31, 8]]) k.poly(ICE, [[x - 2.5, y], [x + 2.5, y], [x, y + l]], true, 1.5);
  ctx.restore();
}
