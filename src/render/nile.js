import { TH, rr, circ, ink } from '@as/render/theme.js';

/**
 * Облик Нилла — болотного торговца из макета mockups/nile-concepts.html.
 * Части нарисованы в тех же локальных единицах, что и render/hero.js (R = 16),
 * внутри тех же контуров головы и торса: костюм не меняет ни габаритов бойца,
 * ни точки, откуда летит стакан. Подключаются по именам в skin, как у Ауриса
 * и Финна: hat 'witch', eyes 'weepy', acc 'broomSlung', wpn 'scaleBeam',
 * boots 'pale'.
 *
 * Узнают Нилла по силуэту, а не по цвету: шляпа шире плеч и надвинута на
 * по краям лица свисают тёмные потёки, коромысло весов лежит поперёк живота,
 * а мятные прутья метлы торчат из-за спины. Голова и торс остаются
 * цвета героя (холодный сланец, см. heroes/nile.js) — по нему же красится
 * команда.
 */

const HAT = '#5b7783';      // холодный сланец — фиксированный, как китель Финна
const HAT_D = '#3d555f';    // изнанка полей и складка у тульи
const PATCH = '#bfe3c4';    // мятная заплата — единственное светлое пятно на шляпе
const DRIP = '#1b2c33';     // потёки — продолжение тени под полями, тем же тоном
const GLINT = '#dff3e4';    // глаза в тени — два бледных огонька
const CORD = '#2c3f47';     // шнуры и коромысло весов
const PAN = '#4a636d';      // чашка весов: тусклый металл, не латунь
const GLASS_C = '#cfeadd';  // цвет снаряда heartBottle — флакон на весах ему в тон
const CORK = '#c8925a';
const BRISTLE = '#a8d98c';  // прутья метлы мятные, а не соломенные
const BRISTLE_D = '#6f9f5c';
const STICK = '#41565f';
// ночной скин: серебристо-фиолетовая метла вместо мятной, под цвет плаща
const MOON_BROOM = { bristle: '#c9cdf0', bristleD: '#8c92c8', stick: '#2a2f55' };
const MINT_BROOM = { bristle: BRISTLE, bristleD: BRISTLE_D, stick: STICK };
export const BOOT = '#c6d6d8';    // бледные боты — светлый низ силуэта, как на концепте

/* ---------------- шляпа ---------------- */
/**
 * Поля шире плеч и надвинуты до самых глаз: лицо от них всё время в тени, и
 * это главный признак Нилла на расстоянии. По краям поля провисают ещё ниже —
 * оттого вид усталый, а не парадный. Тулья клонится вбок и заканчивается
 * крючком, смотрящим вниз; на ней крупная мятная заплата, стекающая к полям,
 * и вторая, помельче, уже на самих полях.
 */
export function drawWitchHat(ctx, r, lw) {
  // тулья: рисуется первой, поля лягут поверх её основания
  ctx.fillStyle = HAT;
  ctx.beginPath();
  ctx.moveTo(-r * 0.88, -r * 0.62);
  ctx.quadraticCurveTo(-r * 0.80, -r * 1.68, r * 0.26, -r * 1.98);
  ctx.quadraticCurveTo(r * 1.06, -r * 2.22, r * 1.24, -r * 1.72);
  ctx.quadraticCurveTo(r * 1.28, -r * 1.28, r * 0.98, -r * 1.18);   // крючок смотрит вниз
  ctx.quadraticCurveTo(r * 0.98, -r * 1.56, r * 0.62, -r * 1.52);
  ctx.quadraticCurveTo(r * 0.52, -r * 1.06, r * 0.92, -r * 0.54);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);

  // крупная заплата на тулье: нарочно кривая, будто пришита наспех
  ctx.fillStyle = PATCH;
  ctx.beginPath();
  ctx.moveTo(-r * 0.40, -r * 1.42);
  ctx.bezierCurveTo(-r * 0.16, -r * 1.90, r * 0.52, -r * 1.78, r * 0.42, -r * 1.36);
  ctx.bezierCurveTo(r * 0.34, -r * 1.10, r * 0.02, -r * 0.96, -r * 0.20, -r * 1.18);
  ctx.bezierCurveTo(-r * 0.34, -r * 1.30, -r * 0.52, -r * 1.26, -r * 0.40, -r * 1.42);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);

  // складка у основания тульи — тень от полей
  ctx.fillStyle = HAT_D;
  rr(ctx, -r * 0.76, -r * 0.88, r * 1.56, r * 0.34, r * 0.16); ctx.fill();

  /* Поля широкие и провисающие, но сидят выше бровей: надвинутые до глаз, они
     съедали лицо целиком — от бойца оставалась тёмная клякса под шляпой.
     Тень под полями и потёки теперь обрамляют лицо, а не закрывают его. */
  ctx.fillStyle = HAT;
  ctx.beginPath();
  ctx.moveTo(-r * 1.78, -r * 0.10);
  ctx.quadraticCurveTo(-r * 0.90, -r * 0.72, 0, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.90, -r * 0.72, r * 1.78, -r * 0.10);
  ctx.quadraticCurveTo(r * 0.85, r * 0.08, 0, -r * 0.22);
  ctx.quadraticCurveTo(-r * 0.85, r * 0.08, -r * 1.78, -r * 0.10);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);

  // мятное пятно уже на полях — то же, что стекло с тульи
  ctx.fillStyle = PATCH;
  ctx.beginPath(); ctx.ellipse(-r * 1.02, -r * 0.36, r * 0.30, r * 0.17, -0.24, 0, Math.PI * 2);
  ctx.fill(); ink(ctx, lw * 0.45);
}

/* ---------------- лицо ---------------- */
/**
 * Лица у Нилла почти нет — и это нарочно. Под полями лежит тень, а из неё
 * светятся два бледных прищура: уныние читается позой и потёками, а не
 * бровями и ртом. Рта нет вовсе — в тени его всё равно не разобрать, а
 * пририсованный «развеселил» бы весь силуэт.
 *
 * Потёки — те же слёзы, только загустевшие: тёмные нити свисают из-под полей
 * вдоль лица до самой груди и слегка качаются на ходу. Рисуются без клипа по
 * голове, поэтому выходят за её круг; голова рисуется после торса, так что
 * нити ложатся поверх кафтана, как на концепте.
 */
export function drawWeepyEyes(ctx, r, pdx, pdy, lw, t = 0) {
  /* Тень от полей ложится только на лоб и кончается над глазами: раньше она
     доходила до подбородка, и лица не было видно вовсе. Теперь она работает
     как козырёк — глаза светятся из-под него, а не тонут в нём. */
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(20,34,40,.55)';
  ctx.beginPath();
  ctx.moveTo(-r * 1.1, -r * 1.1);
  ctx.lineTo(r * 1.1, -r * 1.1);
  ctx.lineTo(r * 1.1, -r * 0.30);
  ctx.quadraticCurveTo(r * 0.5, -r * 0.10, 0, -r * 0.16);
  ctx.quadraticCurveTo(-r * 0.5, -r * 0.24, -r * 1.1, -r * 0.22);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // глаза: тяжёлые, усталые, но крупные — их должно быть видно с игровой дали
  const ex = r * 0.34, ey = r * 0.12, px = pdx * 0.5, py = pdy * 0.5;
  for (const s of [-1, 1]) {
    ctx.fillStyle = GLINT;
    ctx.beginPath(); ctx.ellipse(s * ex, ey, r * 0.24, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, lw * 0.6);
    ctx.fillStyle = TH.pupil;
    circ(ctx, s * ex + px, ey + r * 0.04 + py, r * 0.13); ctx.fill();
    // тяжёлое верхнее веко срезает глаз сверху — отсюда и весь унылый вид
    ctx.fillStyle = DRIP;
    ctx.beginPath();
    ctx.moveTo(s * (ex - r * 0.26), ey - r * 0.12);
    ctx.quadraticCurveTo(s * ex, ey - r * 0.34, s * (ex + r * 0.26), ey - r * 0.16);
    ctx.quadraticCurveTo(s * ex, ey - r * 0.06, s * (ex - r * 0.26), ey - r * 0.12);
    ctx.closePath(); ctx.fill();
  }

  /* Потёки — продолжение той же тени: широкие языки начинаются прямо под
     полями, сужаются книзу и кончаются каплей. Тонкими нитями с бусиной на
     конце они читались проволокой, а пятью ровными — решёткой; ширина и то,
     что они растут из тени, а не висят в воздухе, и делают их потёками.
     Висят они только по краям головы: прядь поперёк лица закрывала глаза,
     а вместе с ними и всё выражение.
     [x под полями, y старта, длина, увод в сторону, ширина у полей] */
  const DRIPS = [
    [-r * 0.92, -r * 0.22, r * 1.14, -r * 0.12, r * 0.20],
    [-r * 0.66, -r * 0.14, r * 0.70, -r * 0.05, r * 0.13],
    [r * 0.66, -r * 0.14, r * 0.66, r * 0.05, r * 0.13],
    [r * 0.90, -r * 0.20, r * 1.06, r * 0.11, r * 0.19],
  ];
  ctx.fillStyle = DRIP;
  for (const [dx, dy, len, bend, w] of DRIPS) {
    const sway = Math.sin(t * 1.6 + dx * 0.4) * r * 0.06;
    const tip = dx + bend + sway;
    ctx.beginPath();
    ctx.moveTo(dx - w, dy);
    ctx.quadraticCurveTo(dx - w * 0.7 + bend * 0.4, dy + len * 0.62, tip, dy + len);
    ctx.quadraticCurveTo(dx + w * 0.7 + bend * 0.4, dy + len * 0.62, dx + w, dy);
    ctx.closePath(); ctx.fill();
    circ(ctx, tip, dy + len, r * 0.055); ctx.fill();   // капля на конце
  }
}

/* ---------------- весы в руках ---------------- */
/**
 * Коромысло аптекарских весов поперёк живота: справа пустая чашка, слева на
 * шнуре — то самое зелье-сердце. Знак торговца, тот же мотив, что роднит трио,
 * но никакого боевого бонуса за ним нет (см. память trio-is-cosmetic-only).
 * Рисуется в слоте оружия; в hero.js поворот на прицел отменяют, чтобы
 * коромысло держали ровно, как бы боец ни целился, — иначе чашки кувыркаются.
 */
export function drawScaleBeam(ctx, s, lw, t) {
  ctx.save();
  ctx.rotate(Math.sin(t * 2.2) * 0.05);   // коромысло чуть качается на ходу
  // само коромысло
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 1.05, 0); ctx.lineTo(s * 1.05, 0); ctx.stroke();
  ctx.strokeStyle = CORD; ctx.lineWidth = lw * 0.9;
  ctx.beginPath(); ctx.moveTo(-s * 1.05, 0); ctx.lineTo(s * 1.05, 0); ctx.stroke();

  // правое плечо: пустая чашка на двух шнурах
  ctx.strokeStyle = CORD; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(s * 1.0, 0); ctx.lineTo(s * 0.86, s * 0.52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 1.0, 0); ctx.lineTo(s * 1.14, s * 0.52); ctx.stroke();
  ctx.fillStyle = PAN;
  ctx.beginPath();
  ctx.moveTo(s * 0.80, s * 0.52); ctx.lineTo(s * 1.20, s * 0.52);
  ctx.lineTo(s * 1.08, s * 0.80); ctx.lineTo(s * 0.92, s * 0.80);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);

  // левое плечо: флакон висит вместо второй чашки — «взвешивает товар»
  ctx.strokeStyle = CORD; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(-s * 1.0, 0); ctx.lineTo(-s * 1.0, s * 0.34); ctx.stroke();
  ctx.save(); ctx.translate(-s * 1.0, s * 0.72); drawHeartFlask(ctx, s * 0.92, lw); ctx.restore();
  ctx.restore();
}

/* ---------------- флакон ---------------- */
/**
 * Зелье-сердце — тот же силуэт, что у снаряда heartBottle, и того же бледного
 * стекла: из него Нилл и «наливает» пустые стаканы. Висит на левом плече весов,
 * поэтому рисуется в уже сдвинутом контексте, центром в (0,0).
 */
export function drawHeartFlask(ctx, r, lw) {
  const s = r * 0.52;
  ctx.save();
  ctx.translate(0, -s * 0.2);
  const heart = () => {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.82);
    ctx.bezierCurveTo(-s * 1.05, s * 0.05, -s * 0.7, -s * 0.72, 0, -s * 0.2);
    ctx.bezierCurveTo(s * 0.7, -s * 0.72, s * 1.05, s * 0.05, 0, s * 0.82);
    ctx.closePath();
  };
  ctx.fillStyle = GLASS_C; heart(); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.save(); heart(); ctx.clip();
  ctx.fillStyle = 'rgba(122,196,158,.45)'; ctx.fillRect(-s, s * 0.2, s * 2, s);  // остаток на дне
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.1, s * 0.16, s * 0.3, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = GLASS_C; rr(ctx, -s * 0.14, -s * 0.55, s * 0.28, s * 0.3, s * 0.06); ctx.fill(); ink(ctx, lw * 0.6); // горлышко
  ctx.fillStyle = CORK; rr(ctx, -s * 0.17, -s * 0.72, s * 0.34, s * 0.22, s * 0.06); ctx.fill(); ink(ctx, lw * 0.6); // пробка
  ctx.restore();
}

/* ---------------- метла за спиной ---------------- */
/**
 * Метла при Нилле всегда, как на концепте: черенок наискось за спиной, мятные
 * прутья веером внизу-слева. Рисуется в слоте acc — позади тела, зеркалится
 * вместе с бойцом. Во время «Болотного порыва» её здесь нет: там она уезжает
 * под бойца (drawBroomMount), и две метлы разом читались бы как ошибка.
 */
export function drawBroomSlung(ctx, R, lw, t, moon = false) {
  const pal = moon ? MOON_BROOM : MINT_BROOM;
  ctx.save();
  ctx.rotate(Math.sin(t * 2.0) * 0.04);
  // черенок: из-за правого плеча вниз-влево
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(R * 0.62, -R * 0.72); ctx.lineTo(-R * 0.74, R * 0.86); ctx.stroke();
  ctx.strokeStyle = pal.stick; ctx.lineWidth = lw * 0.9;
  ctx.beginPath(); ctx.moveTo(R * 0.62, -R * 0.72); ctx.lineTo(-R * 0.74, R * 0.86); ctx.stroke();
  // прутья веером — продолжают черенок в ту же сторону
  ctx.save();
  ctx.translate(-R * 0.74, R * 0.86);
  ctx.rotate(Math.atan2(R * 1.58, -R * 1.36));
  drawBristles(ctx, R * 0.80, lw, pal);
  ctx.restore();
  ctx.restore();
}

/* Пучок прутьев: общий для метлы за спиной и метлы супера, чтобы мятный веер
   был одним и тем же предметом, а не двумя похожими. Растёт вдоль +X от (0,0). */
function drawBristles(ctx, len, lw, pal) {
  ctx.fillStyle = pal.bristle;
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.18);
  ctx.quadraticCurveTo(len * 0.55, -len * 0.26, len, -len * 0.44);
  ctx.quadraticCurveTo(len * 1.12, 0, len, len * 0.44);
  ctx.quadraticCurveTo(len * 0.55, len * 0.26, 0, len * 0.18);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.strokeStyle = pal.bristleD; ctx.lineWidth = lw * 0.4; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(len * 0.1, i * len * 0.1);
    ctx.lineTo(len * 0.9, i * len * 0.19);
    ctx.stroke();
  }
}

/* ---------------- метла под бойцом (супер) ---------------- */
/**
 * Та же метла, на которой Нилл летит в «Болотном порыве», только теперь под
 * ним: черенок вдоль хода рукоятью вперёд, мятные прутья веером позади.
 * Видна обеим сторонам — как искры ускорения: супер не должен красться.
 */
export function drawBroomMount(ctx, R, lw, face, t, moon = false) {
  const pal = moon ? MOON_BROOM : MINT_BROOM;
  ctx.save();
  ctx.scale(face, 1);
  const y = R * 0.64;
  // черенок с обводкой
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw + 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-R * 1.28, y + 2); ctx.lineTo(R * 1.12, y - 5); ctx.stroke();
  ctx.strokeStyle = pal.stick; ctx.lineWidth = lw + 0.5;
  ctx.beginPath(); ctx.moveTo(-R * 1.28, y + 2); ctx.lineTo(R * 1.12, y - 5); ctx.stroke();
  // прутья веером сзади — тот же пучок, что висит за спиной вне супера
  ctx.save(); ctx.translate(-R * 1.28, y + 2); ctx.rotate(Math.PI); drawBristles(ctx, R * 0.82, lw, pal); ctx.restore();
  // мятный выхлоп у прутьев
  const g = ctx.createRadialGradient(-R * 1.5, y, 0, -R * 1.5, y, R * 0.8);
  const glow = moon ? '201,205,240' : '182,232,79';
  g.addColorStop(0, `rgba(${glow},.5)`); g.addColorStop(1, `rgba(${glow},0)`);
  ctx.fillStyle = g; circ(ctx, -R * 1.5, y, R * 0.8); ctx.fill();
  ctx.restore();
}
