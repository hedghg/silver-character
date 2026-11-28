import { kit, O } from '@as/render/portrait-kit.js';

/**
 * Портрет Трубика — бюст анфас с горном наперевес. Горн идёт наискось через
 * грудь от левого нижнего угла к правому плечу: он и прячет тело (рук из
 * толстых линий рисовать не приходится), и остаётся главным признаком даже
 * в 110 px. Раструб держится ниже уровня глаз и не крупнее половины головы —
 * иначе предмет на переднем плане спорил бы с лицом.
 *
 * Палитра та же, что в render/trubik.js: портрет обязан обещать того, кто
 * выйдет на арену. Латунь горна — это и цвет бойца, поэтому горн рисуется
 * цветом героя, а кожа, волосы и одежда — своими.
 */

const SKIN = '#f2c29b';
const HAIR = '#d8622a';
const CLOTH = '#2f6fb0';
const SHIRT = '#efe3c8';
const VEST = '#6f8a3c';
const VEST_D = '#55702c';
const PATCHES = ['#c9543f', '#3f7fb5', '#e0b43a'];
const BROW = '#6b4226';
const MOUTH = '#5a1f2a';
const FLAGS = ['#e63946', '#ffd23f', '#3a86ff'];

export function drawTrubikPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);
  const brass = hero.color;

  // флажок из вещмешка торчит над левым плечом — там, где у бюста воздух
  k.line(O, [[30, 118], [22, 60]], 7);
  k.line('#8d6f3c', [[30, 118], [22, 60]], 3.5);
  k.poly(FLAGS[0], [[22, 60], [2, 68], [23, 78]]);

  /* плечи: рубаха посередине, жилетка клином, заплаты со строчкой */
  k.shape(SHIRT, () => {
    ctx.moveTo(25, 163); ctx.quadraticCurveTo(28, 112, 63, 110);
    ctx.lineTo(97, 110); ctx.quadraticCurveTo(135, 112, 138, 163);
    ctx.closePath();
  });
  k.poly(VEST, [[25, 163], [28, 124], [52, 111], [66, 112], [74, 163]]);
  k.poly(VEST, [[138, 163], [134, 124], [110, 111], [96, 112], [88, 163]]);
  k.line(VEST_D, [[40, 128], [36, 150]], 4);
  patch(k, 42, 132, 18, 15, PATCHES[1], -0.12);
  patch(k, 108, 128, 16, 14, PATCHES[2], 0.15);

  /* Голова: сначала вихры из-под банданы — голова закроет их середину.
     Короткие и у висков: длинные пряди по бокам в анфас читались ушами. */
  k.poly(HAIR, [[52, 64], [42, 68], [46, 76], [40, 84], [52, 86]]);
  k.poly(HAIR, [[108, 64], [118, 68], [114, 76], [120, 84], [108, 86]]);

  ctx.save();
  ctx.translate(80, 82);
  ctx.rotate(-0.05);
  k.oval(SKIN, 0, 0, 34, 35);
  k.oval('rgba(255,255,255,.22)', -12, -14, 12, 8, false);

  // румянец и веснушки: без них телесная кожа в карточке тоже восковая
  k.oval('rgba(255,96,96,.3)', -21, 12, 7, 4, false);
  k.oval('rgba(255,96,96,.3)', 21, 12, 7, 4, false);
  for (const s of [-1, 1]) {
    for (const [x, y] of [[16, 10], [22, 7], [20, 15]]) k.oval('#c98d6a', s * x, y, 1.6, 1.6, false);
  }

  /* глаза и высокие брови дугой — на них держится весёлое лицо */
  for (const x of [-13, 13]) {
    k.oval('#ffffff', x, 1, 8, 9);
    k.oval('#16233a', x + 2, 2, 4.5, 5.5, false);
    k.oval('#ffffff', x + 0.5, -0.5, 1.6, 1.6, false);
    ctx.beginPath(); ctx.arc(x, 3, 12, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.strokeStyle = BROW; ctx.lineWidth = 4; ctx.stroke(); ctx.lineWidth = 3;
  }

  /* улыбка с щербинкой между передними зубами */
  k.shape(MOUTH, () => {
    ctx.moveTo(-13, 12); ctx.quadraticCurveTo(0, 34, 13, 12); ctx.closePath();
  });
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.quadraticCurveTo(0, 34, 13, 12); ctx.closePath(); ctx.clip();
  k.oval('#ff8fa3', 0, 22, 7, 4, false);
  k.box('#ffffff', -10, 11, 9, 4, 1, false);
  k.box('#ffffff', 1, 11, 9, 4, 1, false);
  ctx.restore();

  /* чуб и прядь у виска — поверх лба, но под банданой */
  k.shape(HAIR, () => {
    ctx.moveTo(-8, -16); ctx.quadraticCurveTo(-9, -6, 1, -3);
    ctx.quadraticCurveTo(-2, -9, 7, -16); ctx.closePath();
  });
  k.poly(HAIR, [[24, -16], [34, -16], [32, -5], [28, -10], [26, -6]]);

  /* бандана: хвосты узла сбоку, купол до середины лба, белый горох */
  k.poly(CLOTH, [[-30, -17], [-50, -10], [-45, -3]]);
  k.poly(CLOTH, [[-30, -15], [-46, 2], [-38, 5]]);
  const cap = () => ctx.ellipse(0, -15, 35, 24, 0, Math.PI, 0);
  k.shape(CLOTH, () => { cap(); ctx.closePath(); });
  ctx.save();
  ctx.beginPath(); cap(); ctx.closePath(); ctx.clip();
  for (const [x, y] of [[-21, -21], [-7, -30], [9, -22], [22, -27], [-3, -18], [2, -37], [26, -18], [-25, -28]]) {
    k.oval('#ffffff', x, y, 2.6, 2.6, false);
  }
  ctx.restore();
  k.oval(CLOTH, -31, -16, 5, 5);
  ctx.restore();

  /* Горн наперевес: прямая трубка наискось через грудь и раструб у правого
     края, ниже уровня глаз. Петлю трубки, как в бою, здесь не рисуем: в
     миниатюре кольцо поперёк груди читалось лассо, а не горном. Флажки
     висят со шнурка под трубкой. */
  ctx.save();
  ctx.translate(28, 158);
  ctx.rotate(-0.36);
  k.line(O, [[0, 0], [86, 0]], 13);
  k.line(brass, [[0, 0], [86, 0]], 7.5);
  k.line('rgba(255,255,255,.5)', [[8, -2], [80, -2]], 2);
  k.box('#8f7026', -9, -5.5, 13, 11, 3);
  k.shape(brass, () => {
    ctx.moveTo(82, -6); ctx.quadraticCurveTo(104, -6, 118, -27);
    ctx.lineTo(118, 27); ctx.quadraticCurveTo(104, 6, 82, 6); ctx.closePath();
  });
  k.oval('#8f7026', 118, 0, 7, 27);
  k.line('rgba(255,255,255,.6)', [[88, -4], [112, -20]], 3);
  ctx.beginPath(); ctx.moveTo(14, 6); ctx.quadraticCurveTo(42, 20, 70, 6);
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 3;
  FLAGS.forEach((c, i) => {
    const x = 24 + i * 19, y = 10 + Math.sin(((i + 0.5) / 3) * Math.PI) * 5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.36);
    k.poly(c, [[-6, 0], [6, 0], [0, 17]], true, 2.5);
    ctx.restore();
  });
  ctx.restore();
}

function patch(k, x, y, w, h, col, rot) {
  const { ctx } = k;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot);
  k.box(col, -w / 2, -h / 2, w, h, 1.5, true);
  ctx.setLineDash([2, 2]);
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.2;
  ctx.strokeRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5);
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.restore();
}
