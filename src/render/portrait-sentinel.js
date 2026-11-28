import { kit, O } from '@as/render/portrait-kit.js';

/**
 * Портрет Робина — бюст анфас: стальной шлем-сале с широким полем и
 * синим плюмажем, спокойный прямой взгляд, синий табард с золотой короной
 * поверх кольчуги и арбалет, поднятый у правого плеча. Арбалет приподнят
 * так же, как Звёздочка Миры и дамка Алисы: верх кадра занят значками
 * карточки, а оружие стоит сбоку от лица, не закрывая его (docs/portraits.md).
 *
 * Палитра та же, что в render/sentinel.js: портрет обещает того, кто выйдет
 * на арену. Взгляд ровный, брови не нахмурены — он не злится, а смотрит.
 */

const SKIN = '#e9bd96';
const STEEL = '#aab6c6';
const STEEL_DARK = '#6b7a90';
const TABARD = '#3d5fc4';
const TABARD_DARK = '#27407f';
const GOLD = '#f0c04a';
const WOOD = '#8a5a34';
const WOOD_DARK = '#5a3a22';

export function drawSentinelPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* плащ за спиной — тёмно-синие плечи шире табарда */
  k.shape('#2c3b66', () => {
    ctx.moveTo(60, 116);
    ctx.quadraticCurveTo(24, 118, 20, 156);
    ctx.lineTo(18, 180); ctx.lineTo(142, 180); ctx.lineTo(140, 156);
    ctx.quadraticCurveTo(136, 118, 100, 116);
    ctx.closePath();
  });

  /* кольчуга и табард: стальные плечи, синяя полоса по груди */
  k.shape(STEEL_DARK, () => {
    ctx.moveTo(58, 118);
    ctx.quadraticCurveTo(34, 120, 30, 150);
    ctx.lineTo(28, 180); ctx.lineTo(132, 180); ctx.lineTo(130, 150);
    ctx.quadraticCurveTo(126, 120, 102, 118);
    ctx.closePath();
  });
  k.shape(TABARD, () => {
    ctx.moveTo(62, 118); ctx.lineTo(98, 118); ctx.lineTo(104, 180); ctx.lineTo(56, 180); ctx.closePath();
  });
  k.line(TABARD_DARK, [[62, 122], [57, 180]], 2.5);
  k.line(TABARD_DARK, [[98, 122], [103, 180]], 2.5);
  // стальные наплечники
  for (const s of [-1, 1]) {
    k.shape(STEEL, () => { ctx.ellipse(80 + s * 40, 130, 14, 11, s * 0.3, Math.PI, Math.PI * 2); ctx.lineTo(80 + s * 54, 134); ctx.lineTo(80 + s * 26, 134); ctx.closePath(); });
  }
  // золотая корона на груди
  k.poly(GOLD, [[68, 164], [66, 148], [74, 156], [80, 144], [86, 156], [94, 148], [92, 164]], true, 2.5);

  /* шея и голова: мерка общего бюста — овал около 32×33 с центром у (80, 84) */
  k.shape(SKIN, () => ctx.roundRect(70, 108, 20, 14, 4));
  k.oval(SKIN, 80, 84, 32, 33);

  /* глаза языком ростера, взгляд ровный */
  for (const s of [-1, 1]) {
    const x = 80 + s * 12, y = 88;
    k.oval('#ffffff', x, y, 8.5, 8.5);
    k.oval('#1b2230', x, y + 1, 4.6, 4.6, false);
    k.oval('#ffffff', x - 1.6, y - 0.6, 1.6, 1.6, false);
  }
  ctx.strokeStyle = '#5a3a26'; ctx.lineWidth = 2.6;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(80 + s * 22, 77); ctx.lineTo(80 + s * 6, 78); ctx.stroke(); }
  ctx.strokeStyle = O; ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.moveTo(73, 105); ctx.quadraticCurveTo(80, 108, 87, 105); ctx.stroke();
  ctx.lineWidth = 3;

  /* шлем-сале: купол, гребень, широкое поле, заклёпки и плюмаж */
  k.shape(STEEL, () => {
    ctx.moveTo(44, 78);
    ctx.quadraticCurveTo(42, 36, 80, 33);
    ctx.quadraticCurveTo(118, 36, 116, 78);
    ctx.quadraticCurveTo(80, 64, 44, 78);
    ctx.closePath();
  });
  ctx.fillStyle = STEEL_DARK; ctx.fillRect(77, 34, 6, 32);
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.beginPath(); ctx.ellipse(62, 50, 6, 12, -0.4, 0, Math.PI * 2); ctx.fill();
  k.shape(STEEL_DARK, () => {
    ctx.moveTo(36, 78); ctx.quadraticCurveTo(80, 60, 124, 78);
    ctx.lineTo(120, 86); ctx.quadraticCurveTo(80, 70, 40, 86); ctx.closePath();
  });
  ctx.fillStyle = GOLD;
  for (const x of [48, 64, 80, 96, 112]) { ctx.beginPath(); ctx.arc(x, 76 + Math.abs(x - 80) * 0.06, 1.8, 0, Math.PI * 2); ctx.fill(); }
  k.shape(TABARD, () => {
    ctx.moveTo(100, 40); ctx.quadraticCurveTo(128, 24, 130, 56);
    ctx.quadraticCurveTo(118, 42, 104, 52); ctx.closePath();
  }, true, 2.5);

  /* арбалет, поднятый у правого плеча: ложе наискось, лук поперёк, болт вверх */
  ctx.save();
  ctx.translate(132, 126); ctx.rotate(-1.05);
  k.shape(WOOD, () => { ctx.moveTo(-30, -6); ctx.lineTo(34, -3); ctx.lineTo(34, 3); ctx.lineTo(-30, 8); ctx.closePath(); });
  ctx.fillStyle = WOOD_DARK; ctx.fillRect(-30, -1, 20, 3);
  ctx.strokeStyle = O; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(22, -26); ctx.quadraticCurveTo(46, 0, 22, 26); ctx.stroke();
  ctx.strokeStyle = STEEL_DARK; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(22, -26); ctx.quadraticCurveTo(46, 0, 22, 26); ctx.stroke();
  ctx.strokeStyle = O; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(22, -26); ctx.lineTo(12, 0); ctx.lineTo(22, 26); ctx.stroke();
  k.poly('#cfe0ff', [[42, 0], [30, -4], [30, 4]], true, 2);
  ctx.restore();
  // кулак на ложе
  k.oval(SKIN, 124, 138, 8, 7);
}
