import { kit, O } from '@as/render/portrait-kit.js';

/**
 * Портрет Тины — бюст анфас под широкой сланцевой шляпой, шест с фонарём
 * наискось через грудь. Шест прячет тело (рук не рисуем), а фонарь светит
 * у правого края ниже глаз — тем же приёмом, что горн Трубика. Над левым
 * плечом из мотка верёвки выглядывает Булька: в сетке по ней одной видно,
 * что это боец с компаньоном.
 *
 * Шляпа шире головы, но ниже половины кадра: вид под полями, съевший лицо
 * Нилла в миниатюре, здесь не повторяем (docs/portraits.md). Палитра та же,
 * что в render/ferry.js: портрет обязан обещать ту, что выйдет на арену.
 */

const SKIN = '#f2c29b';
const HAIR = '#7a8a50';
const HAIR_L = '#9fb468';
const SLATE = '#5b7783';
const SLATE_L = '#61808b';   // тулья чуть светлее полей, как в бою
const SLATE_D = '#3d555f';
const MINT = '#bfe3c4';
const WEED = '#6f9a3c';
const DRESS = '#557f7a';
const NET = '#c6d6d8';
const NET_LINE = '#6b8580';
const CORK = '#c8925a';
const ROPE = '#c8a86a';
const ROPE_D = '#9d8452';
const FROG = '#8fcf5a';
const STICK = '#41565f';
const MOUTH = '#5a1f2a';

export function drawFerryPortrait(ctx, hero) {
  const k = kit(ctx, hero.color);

  /* Моток за левым плечом и Булька за ним: рисуется первым, плечо ляжет
     поверх его низа. Глаза крупные — мельче 4 px в карточке не читается. */
  k.oval(FROG, 26, 98, 13, 8);
  for (const x of [19, 33]) {
    k.oval(FROG, x, 90, 6, 6);
    k.oval('#ffffff', x + 0.5, 90, 3.6, 3.6, false);
    k.oval(O, x + 1.2, 90.6, 1.9, 1.9, false);
  }
  k.oval(ROPE, 26, 114, 22, 16);
  ctx.strokeStyle = ROPE_D; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(26, 114, 14, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(26, 114, 7, 5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3;

  /* волосы за головой и косы на плечи — до плеч, плечи лягут на их верх */
  k.oval(HAIR, 80, 80, 38, 38);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      k.oval(i & 1 ? HAIR_L : HAIR, 80 + s * (33 + i * 1.5), 100 + i * 11, 9 - i, 9 - i);
    }
    k.oval(MINT, 80 + s * 39, 144, 4, 4);
  }

  /* плечи: плащ, сверху рыбацкая сеть с фестонами и пробковый поплавок */
  k.shape(DRESS, () => {
    ctx.moveTo(22, 163); ctx.quadraticCurveTo(26, 114, 62, 112);
    ctx.lineTo(98, 112); ctx.quadraticCurveTo(134, 114, 138, 163);
    ctx.closePath();
  });
  const cape = () => {
    ctx.moveTo(30, 132); ctx.quadraticCurveTo(40, 112, 64, 110);
    ctx.lineTo(96, 110); ctx.quadraticCurveTo(120, 112, 130, 132);
    for (let i = 0; i < 5; i++) {
      const x0 = 130 - i * 20;
      ctx.quadraticCurveTo(x0 - 10, 146 - Math.abs(i - 2) * 3, x0 - 20, 134);
    }
    ctx.closePath();
  };
  k.shape(NET, cape);
  ctx.save(); ctx.beginPath(); cape(); ctx.clip();
  ctx.strokeStyle = NET_LINE; ctx.lineWidth = 1.2;
  for (let x = -40; x < 200; x += 9) {
    ctx.beginPath(); ctx.moveTo(x, 104); ctx.lineTo(x + 40, 150); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 104); ctx.lineTo(x - 40, 150); ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.beginPath(); cape(); ctx.strokeStyle = O; ctx.stroke();
  k.oval(CORK, 50, 132, 5, 7);
  k.box(MINT, 45, 130, 10, 3, 1, false);

  /* голова-яйцо: уже к подбородку, как в бою */
  ctx.save();
  ctx.translate(80, 84);
  const r = 33;
  k.shape(SKIN, () => {
    ctx.moveTo(-r, 0);
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.bezierCurveTo(r, r * 0.52, r * 0.46, r * 1.02, 0, r * 1.02);
    ctx.bezierCurveTo(-r * 0.46, r * 1.02, -r, r * 0.52, -r, 0);
    ctx.closePath();
  });
  k.oval('rgba(255,255,255,.22)', -12, -14, 12, 8, false);

  // румянец: без него телесная кожа в карточке восковая
  k.oval('rgba(255,96,96,.32)', -19, 12, 7, 4, false);
  k.oval('rgba(255,96,96,.32)', 19, 12, 7, 4, false);

  /* глаза на языке ростера: белок, зрачок-точка, блик и одна ресничка
     во внешнем углу — ею и румянцем читается девушка, а не бровями */
  for (const s of [-1, 1]) {
    const x = s * 12;
    k.oval('#ffffff', x, 0, 8.5, 8.5);
    // зрачок меньше и ближе к центру: сдвинутый на 1.5 он ложился на обводку
    k.oval('#16233a', x + 0.8, 0.6, 3.8, 3.8, false);
    k.oval('#ffffff', x - 0.4, -1, 1.4, 1.4, false);
    k.line(O, [[s * 19, -6], [s * 23, -10]], 3);
  }
  ctx.beginPath(); ctx.moveTo(-6, 15); ctx.quadraticCurveTo(1, 21, 8, 14);
  ctx.strokeStyle = MOUTH; ctx.lineWidth = 3; ctx.stroke();

  /* чёлка с завитком набок */
  k.shape(HAIR, () => {
    ctx.moveTo(-32, -3);
    ctx.quadraticCurveTo(-30, -20, -10, -22);
    ctx.quadraticCurveTo(-7, -11, 5, -10);
    ctx.quadraticCurveTo(3, -15, 10, -21);
    ctx.quadraticCurveTo(28, -21, 32, -3);
    ctx.lineTo(30, -30); ctx.lineTo(-30, -30); ctx.closePath();
  });

  /* Шляпа. Тина свисает с полей по краям — лицо не закрывает. */
  ctx.save();
  ctx.translate(0, -26); ctx.rotate(-0.08);
  for (const [x, len] of [[-48, 17], [38, 13], [50, 9]]) {
    k.poly(WEED, [[x - 5, 2], [x - 4, len], [x - 1, len - 4], [x + 2, len + 1], [x + 5, 2]], true, 2);
  }
  k.shape(SLATE, () => {
    ctx.moveTo(-58, 4);
    ctx.quadraticCurveTo(-30, -16, 0, -15);
    ctx.quadraticCurveTo(30, -16, 58, 4);
    ctx.quadraticCurveTo(28, 11, 0, 9);
    ctx.quadraticCurveTo(-28, 11, -58, 4);
    ctx.closePath();
  });
  // рогоз за лентой — флажок над силуэтом
  k.line(O, [[-16, -4], [-33, -42]], 5);
  k.line('#5d7a34', [[-16, -4], [-33, -42]], 2);
  k.oval('#7a4a2a', -30, -35, 3.5, 8, true, -0.4);
  const cone = () => {
    ctx.moveTo(-30, 0);
    ctx.quadraticCurveTo(-13, -23, -1, -37);
    ctx.quadraticCurveTo(11, -47, 22, -39);    // крючок вниз, как у Нилла
    ctx.quadraticCurveTo(19, -34, 11, -34);
    ctx.quadraticCurveTo(16, -16, 30, 0);
    ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI);
    ctx.closePath();
  };
  k.shape(SLATE_L, cone, false);
  ctx.save(); ctx.beginPath(); cone(); ctx.clip();
  k.shape(SLATE_D, () => { ctx.ellipse(0, -2, 32, 10, 0, 0, Math.PI); ctx.lineTo(-32, -7); ctx.lineTo(32, -7); ctx.closePath(); }, false);
  ctx.restore();
  ctx.beginPath(); cone(); ctx.strokeStyle = O; ctx.stroke();
  // кривая мятная заплата
  k.shape(MINT, () => {
    ctx.moveTo(-14, -16);
    ctx.bezierCurveTo(-10, -28, 4, -26, 3, -16);
    ctx.bezierCurveTo(2, -10, -7, -10, -14, -16);
    ctx.closePath();
  }, true, 2);
  ctx.restore();
  ctx.restore();

  /* Шест наискось через грудь и фонарь у правого края, ниже глаз.
     Фонарь светится — это и цвет бойца, и то, откуда летят огоньки. */
  ctx.save();
  ctx.translate(24, 160);
  ctx.rotate(-0.42);
  k.line(O, [[0, 0], [104, 0]], 10);
  k.line(STICK, [[0, 0], [104, 0]], 5);
  k.box(MINT, 34, -6, 10, 12, 2);
  ctx.restore();
  const lx = 128, ly = 118;
  k.line(O, [[119, 117], [lx, ly - 12]], 2.5);
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 28);
  glow.addColorStop(0, 'rgba(214, 255, 170, .6)'); glow.addColorStop(1, 'rgba(214, 255, 170, 0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 28, 0, Math.PI * 2); ctx.fill();
  k.box('#3a4a44', lx - 9, ly - 14, 18, 5, 2);
  k.box('#e8ffc8', lx - 7, ly - 9, 14, 18, 3);
  k.oval(hero.color, lx, ly, 3.5, 4.5, false);
  k.box('#3a4a44', lx - 9, ly + 8, 18, 4, 2);
}
