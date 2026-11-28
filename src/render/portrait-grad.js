import { kit } from '@as/render/portrait-kit.js';

/**
 * Портрет Града — бюст анфас робота-подрывника. Палитра та же, что
 * в render/demolisher.js: портрет обязан обещать того, кто выйдет на арену.
 *
 * Над головой — мигалка на каске: верх кадра занят значками карточки, но
 * кончик мигалки туда только заглядывает, как антенна у Вольта. Из-за
 * левого плеча торчат две бомбы из ящика — там, где у бюста воздух; они
 * говорят «артиллерия» раньше, чем прочитается лицо.
 */

const STEEL = '#7d8794';
const STEEL_DARK = '#4c5460';
const HAT = '#f0b92c';
const HAT_DARK = '#c48f12';
const HAZARD = '#23262b';
const SCREEN = '#1c2a33';
const GLOW = '#6fe0c0';
const BEACON = '#ff7a2a';
const CRATE = '#9a6b3c';
const FUSE = '#c9b48a';

export function drawGradPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* бомбы из ящика за левым плечом */
  k.box(CRATE, 14, 104, 40, 30, 4);
  for (const [x, y] of [[24, 98], [42, 92]]) {
    k.oval(HAZARD, x, y, 11, 11);
    k.oval('rgba(255,255,255,.25)', x - 3, y - 4, 3.5, 2.5, false);
    ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.quadraticCurveTo(x + 6, y - 20, x + 2, y - 26);
    ctx.strokeStyle = FUSE; ctx.lineWidth = 3; ctx.stroke();
  }

  /* плечи: сталь с косой полосой «осторожно» через грудь */
  const shoulders = () => {
    ctx.moveTo(25, 163); ctx.quadraticCurveTo(28, 114, 63, 112);
    ctx.lineTo(97, 112); ctx.quadraticCurveTo(135, 114, 138, 163);
    ctx.closePath();
  };
  k.shape(STEEL, shoulders);
  ctx.save();
  ctx.beginPath(); shoulders(); ctx.clip();
  ctx.save();
  ctx.translate(80, 142); ctx.rotate(-0.42);
  ctx.fillStyle = HAT; ctx.fillRect(-90, -9, 180, 18);
  ctx.fillStyle = HAZARD;
  for (let x = -90; x < 90; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 9); ctx.lineTo(x + 8, 9); ctx.lineTo(x + 16, -9); ctx.lineTo(x + 8, -9); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  k.shape(null, shoulders);
  k.box('#d6dbe0', 62, 104, 36, 11, 5);

  /* голова-блок с экраном; глаза — те же, что у всех бюстов */
  ctx.save();
  ctx.translate(80, 84);
  ctx.rotate(-0.04);
  k.box(STEEL, -36, -26, 72, 56, 18);
  k.oval('rgba(255,255,255,.2)', -16, -14, 12, 6, false);
  k.box(SCREEN, -27, -12, 54, 34, 10);
  for (const x of [-13, 13]) {
    k.oval('#ffffff', x, 3, 8, 9);
    k.oval('#16233a', x + 1.5, 4, 4.5, 5.5, false);
  }
  k.line(GLOW, [[-6, 17], [6, 17]], 3);

  /* каска: купол, поля и блик; мигалка сверху */
  k.oval('rgba(255,179,90,.35)', 0, -58, 17, 17, false);
  k.shape(BEACON, () => { ctx.arc(0, -48, 10, Math.PI, 0); ctx.closePath(); });
  k.box(STEEL_DARK, -12, -50, 24, 5, 2);
  k.shape(HAT, () => { ctx.ellipse(0, -22, 36, 26, 0, Math.PI, 0); ctx.closePath(); });
  k.box(HAT, -44, -26, 88, 10, 4);
  k.line(HAT_DARK, [[-40, -18], [40, -18]], 2);
  k.box('rgba(255,255,255,.4)', -3, -44, 6, 18, 2, false);
  ctx.restore();
}
