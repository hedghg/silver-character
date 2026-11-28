import { kit, O, spark } from '@as/render/portrait-kit.js';
import { drawStar } from '@as/render/mira.js';

/**
 * Портрет Миры — бюст анфас: кошачьи уши, наколка горничной с бантиками,
 * прямая чёлка и волосы, которые уходят за край кадра по обе стороны, —
 * в сетке её узнают по водопаду волос, как в бою. Звёздочка висит у правой
 * щеки ниже глаз, тем же приёмом, что фонарь Тины и горн Трубика: верх
 * кадра занят значками карточки (docs/portraits.md).
 *
 * Плечи узкие и покатые, как у фигуры в бою: портрет обязан обещать ту,
 * что выйдет на арену. Палитра та же, что в render/mira.js.
 */

const SKIN = '#f6dccb';
const HAIR = '#e4d6c6';
const HAIR_D = '#bfae9b';
const HAIR_L = '#f6ede2';
const DRESS = '#a9dcd6';
const WHITE = '#fbfaf6';
const EAR_IN = '#f2b8c2';
const LILAC = '#5a4b9a';
const SHOE = '#b7a6e0';

export function drawMiraPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* волосы за спиной — шире плеч и до самого низа кадра, чтобы их обрезала
     сама канва, а не край кадра */
  k.shape(HAIR, () => {
    ctx.moveTo(44, 70);
    ctx.bezierCurveTo(36, 110, 30, 150, 26, 190);
    ctx.lineTo(134, 190);
    ctx.bezierCurveTo(130, 150, 124, 110, 116, 70);
    ctx.arc(80, 72, 36, 0, Math.PI, true);
  });
  ctx.strokeStyle = HAIR_D; ctx.lineWidth = 2.2;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(80 + s * 30, 100); ctx.quadraticCurveTo(80 + s * 40, 140, 80 + s * 44, 180); ctx.stroke();
  }
  ctx.lineWidth = 3;

  /* плечи: мятный лиф покато от шеи, белый отложной воротник и брошь */
  k.shape(DRESS, () => {
    ctx.moveTo(66, 118);
    ctx.quadraticCurveTo(46, 120, 42, 150);
    ctx.lineTo(40, 175); ctx.lineTo(120, 175); ctx.lineTo(118, 150);
    ctx.quadraticCurveTo(114, 120, 94, 118);
    ctx.closePath();
  });
  for (const s of [-1, 1]) k.poly(WHITE, [[80, 116], [80 + s * 22, 120], [80 + s * 12, 138]], true, 2.5);
  k.oval(SHOE, 80, 128, 4.5, 4.5, false);

  /* уши — до головы, чтобы круг лица лёг на их основание */
  for (const s of [-1, 1]) {
    k.save(80 + s * 22, 52, s * 0.35);
    k.shape(HAIR, () => { ctx.moveTo(-11, 6); ctx.quadraticCurveTo(-4, -24, 0, -24); ctx.quadraticCurveTo(4, -24, 11, 6); ctx.closePath(); });
    k.shape(EAR_IN, () => { ctx.moveTo(-6, 3); ctx.quadraticCurveTo(0, -15, 6, 3); ctx.closePath(); }, false);
    k.restore();
  }

  // голова: мерка общего бюста — овал около 34×35 с центром у (80, 80)
  k.oval(SKIN, 80, 82, 33, 34);

  /* глаза: круглый белок и сиреневый зрачок под сонным веком-дугой */
  for (const s of [-1, 1]) {
    const x = 80 + s * 12, y = 86;
    k.oval('#ffffff', x, y, 9, 9);
    k.oval(LILAC, x, y + 1.5, 4.8, 4.8, false);
    k.oval('#ffffff', x - 1.5, y, 1.5, 1.5, false);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, 9, 9, 0, 0, Math.PI * 2); ctx.clip();
    k.shape(SKIN, () => { ctx.moveTo(x - 11, y - 11); ctx.lineTo(x + 11, y - 11); ctx.lineTo(x + 11, y - 5); ctx.quadraticCurveTo(x, y, x - 11, y - 5); ctx.closePath(); }, false);
    ctx.restore();
    k.line(O, [[x - 10, y - 5], [x, y - 1], [x + 10, y - 5]], 2.4);
    k.oval(null, x, y, 9, 9, true);
    k.line(O, [[x + s * 8, y - 5], [x + s * 13, y - 9]], 2.2);
  }
  ctx.fillStyle = 'rgba(255, 110, 130, .32)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(80 + s * 20, 97, 6, 3.4, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = O; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(77, 102); ctx.quadraticCurveTo(80.5, 105, 84, 102); ctx.stroke();
  ctx.lineWidth = 3;

  /* прямая чёлка «химэ» с парой прорезей и пряди вдоль щёк */
  k.shape(HAIR, () => {
    ctx.moveTo(47, 78);
    ctx.arc(80, 78, 33, Math.PI, 0);
    ctx.lineTo(112, 71);
    for (let i = 0; i < 5; i++) {
      const x = 112 - (i + 1) * 12.8;
      ctx.lineTo(x + 7, 71); ctx.lineTo(x + 6.4, 74); ctx.lineTo(x, 71);
    }
    ctx.closePath();
  });
  k.oval(HAIR_L, 66, 58, 7, 2, false, -0.3);
  for (const s of [-1, 1]) {
    k.shape(HAIR, () => {
      ctx.moveTo(80 + s * 33, 76);
      ctx.quadraticCurveTo(80 + s * 36, 100, 80 + s * 31, 118);
      ctx.lineTo(80 + s * 21, 112);
      ctx.quadraticCurveTo(80 + s * 24, 96, 80 + s * 20, 70);
      ctx.closePath();
    }, true, 2);
  }

  /* наколка горничной — широкая белая лента с фестонами и бантики у ушей */
  k.shape(WHITE, () => {
    ctx.arc(80, 88, 44, Math.PI * 1.27, Math.PI * 1.73);
    ctx.arc(80, 88, 33, Math.PI * 1.73, Math.PI * 1.27, true);
    ctx.closePath();
  }, true, 2.2);
  ctx.fillStyle = WHITE;
  for (let i = 0; i <= 5; i++) {
    const a = Math.PI * (1.3 + i * 0.08);
    ctx.beginPath(); ctx.arc(80 + Math.cos(a) * 43, 88 + Math.sin(a) * 43, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const s of [-1, 1]) {
    const bx = 80 + s * 22, by = 55;
    for (const q of [-1, 1]) k.poly(WHITE, [[bx, by], [bx + q * 10, by - 6], [bx + q * 10, by + 6]], true, 2);
    k.oval(DRESS, bx, by, 2.8, 2.8, false);
  }

  /* Звёздочка у правой щеки, ниже глаз, и искра над ней */
  drawStar(ctx, 126, 104, 17, 0.4, 'idle', 2.6);
  spark(k, 140, 84, 5, '#ffffff');
}
