import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Тина — облик C4 «из топи» из mockups/bulka-owner-concepts.html. Всё
 * рисуется в тех же локальных единицах, что и drawHero (R = 16), и
 * вызывается оттуда по ключам skin — порядок слоёв общий для всех бойцов.
 *
 * Сланец, мята, пробка и бледные боты — те же, что у Нилла (render/nile.js):
 * это их общая Болотная артель, и родство читается по материалу, а не по
 * силуэту. Силуэт у неё свой — широкий низкий конус и две косы.
 */

const TAU = Math.PI * 2;

const SLATE = '#5b7783';     // шляпа — войлок Нилла
const SLATE_D = '#3d555f';
const MINT = '#bfe3c4';      // заплата — общая нота артели
const WEED = '#6f9a3c';      // тина с полей и ряска на подоле
const CORK = '#c8925a';
const STICK = '#41565f';     // шест — то же тёмное дерево, что черенок метлы Нилла
const DRESS = '#557f7a';     // плащ рядом с Ниллом, но не его цвет
const DRESS_D = '#3b5c58';
const NET = 'rgba(198, 214, 216, .92)';
const NET_LINE = '#6b8580';
const ROPE = '#c8a86a';
const ROPE_D = '#9d8452';
const FROG = '#8fcf5a';
const BLUSH = 'rgba(255, 96, 96, .34)';
const CATTAIL = '#7a4a2a';

/**
 * Голова-яйцо: верх круглый, к подбородку уже. У всех бойцов голова — круг,
 * а тут лицо с кругом выходило детским и простоватым рядом с широкой
 * шляпой; яйцо мягче и взрослее. Высота та же, что у круга, — убор садится
 * как у всех.
 */
export function eggHead(ctx, r) {
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.bezierCurveTo(r, r * 0.52, r * 0.46, r * 1.02, 0, r * 1.02);
  ctx.bezierCurveTo(-r * 0.46, r * 1.02, -r, r * 0.52, -r, 0);
  ctx.closePath();
}

/** Маленькая Булька-«пассажир»: глаза-бугорки и кусок спины. */
function frogPeek(ctx, x, y, s, lw) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = FROG;
  ctx.beginPath(); ctx.ellipse(0, 2, 11, 6, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw / s);
  for (const ex of [-5, 5]) {
    ctx.fillStyle = FROG; circ(ctx, ex, -3, 4); ctx.fill(); ink(ctx, lw * 0.8 / s);
    ctx.fillStyle = '#fff'; circ(ctx, ex + 0.5, -3, 2.4); ctx.fill();
    ctx.fillStyle = TH.outline; circ(ctx, ex + 1, -2.6, 1.2); ctx.fill();
    ctx.fillStyle = shade(FROG, 0.9);
    ctx.beginPath(); ctx.arc(ex + 0.5, -3, 2.6, Math.PI, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/**
 * Моток верёвки на спине и Булька за ним — торчат глаза и макушка. На полях
 * шляпы Булька спорила с полоской здоровья над головой, на плече висела
 * в воздухе; моток даёт ей опору. Она сзади, поэтому рисуется раньше мотка.
 * empty — Булька брошена: моток пустой, и противник видит, что Супер
 * уже на арене.
 */
export function drawCoilFrog(ctx, r, lw, empty) {
  ctx.save(); ctx.translate(-r * 0.5, 0);
  const cx = -r * 0.42, cy = r * 0.26, rx = r * 0.5, ry = r * 0.4;
  if (!empty) frogPeek(ctx, cx + r * 0.04, cy - ry + r * 0.02, 0.6, lw);
  ctx.fillStyle = ROPE;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.strokeStyle = ROPE_D; ctx.lineWidth = lw * 0.5;
  for (const k of [0.72, 0.46]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, TAU); ctx.stroke();
  }
  ctx.fillStyle = shade(ROPE_D, 0.8);
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.22, ry * 0.2, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/**
 * Плащ, вымокший до колен, и рыбацкая сеть накидкой на плечах. Сеть светлая,
 * как боты Нилла: она отделяет голову от тёмного плаща — без светлого пятна
 * между ними фигура сливалась в одну массу. Габарит торса тот же, что у всех.
 */
export function drawNetCape(ctx, r, lw, face) {
  const path = () => rr(ctx, -r * 0.72, -r * 0.12, r * 1.44, r * 1.02, r * 0.5);
  path(); ctx.fillStyle = DRESS; ctx.fill();
  ctx.save(); path(); ctx.clip();
  ctx.strokeStyle = shade(DRESS, 0.72); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, -r * 0.14); ctx.lineTo(0, r); ctx.stroke();
  /* мокрый низ: граница — неровная линия воды, на мокром налипла ряска */
  ctx.fillStyle = DRESS_D;
  ctx.beginPath(); ctx.moveTo(-r, r * 0.52);
  for (let i = 0; i <= 8; i++) ctx.lineTo(-r + i * r * 0.25, r * (0.5 + (i & 1 ? 0.08 : -0.02)));
  ctx.lineTo(r, r); ctx.lineTo(-r, r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = WEED;
  for (const [x, y] of [[-0.46, 0.7], [-0.36, 0.78], [0.3, 0.66], [0.5, 0.76], [0.08, 0.82]]) { circ(ctx, x * r, y * r, r * 0.05); ctx.fill(); }
  ctx.restore();
  path(); ink(ctx, lw);

  /* сеть: край фестонами, как провисшие ячейки */
  const cape = () => {
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.1);
    ctx.quadraticCurveTo(0, -r * 0.34, r * 0.8, -r * 0.1);
    for (let i = 0; i < 5; i++) {
      const x0 = r * 0.8 - i * r * 0.32;
      ctx.quadraticCurveTo(x0 - r * 0.16, r * (0.44 - Math.abs(i - 2) * 0.06), x0 - r * 0.32, r * (0.2 - Math.abs(i - 1.5) * 0.04));
    }
    ctx.closePath();
  };
  cape(); ctx.fillStyle = NET; ctx.fill();
  ctx.save(); cape(); ctx.clip();
  ctx.strokeStyle = NET_LINE; ctx.lineWidth = lw * 0.3;
  for (let k = -2; k <= 2; k += 0.2) {
    ctx.beginPath(); ctx.moveTo(k * r, -r * 0.4); ctx.lineTo(k * r + r * 0.8, r * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(k * r, -r * 0.4); ctx.lineTo(k * r - r * 0.8, r * 0.5); ctx.stroke();
  }
  ctx.restore();
  cape(); ink(ctx, lw * 0.6);
  /* пробковый поплавок — той же пробки, что флакон на весах Нилла */
  ctx.fillStyle = CORK;
  ctx.beginPath(); ctx.ellipse(-face * r * 0.42, r * 0.3, r * 0.1, r * 0.14, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.fillStyle = MINT; ctx.fillRect(-face * r * 0.42 - r * 0.1, r * 0.27, r * 0.2, r * 0.05);
}

/**
 * Волосы за головой и две косы на плечи: без видимых волос под широкой
 * шляпой не читалось, что это девушка. Косы переплетены светлыми прядями
 * и перевязаны мятным.
 */
export function drawBraids(ctx, r, lw, t, hair) {
  const light = shade(hair, 1.3);
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.14, r * 1.04, r * 0.98, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8);
  const sw = Math.sin(t * 2.4) * r * 0.03;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i & 1 ? light : hair;
      circ(ctx, s * r * (0.84 + i * 0.03) + sw * i, r * (0.36 + i * 0.24), r * (0.22 - i * 0.025)); ctx.fill(); ink(ctx, lw * 0.55);
    }
    ctx.fillStyle = MINT; circ(ctx, s * r * 0.96 + sw * 4, r * 1.24, r * 0.1); ctx.fill(); ink(ctx, lw * 0.45);
  }
}

/**
 * Лицо на языке ростера (drawEyes в render/hero.js): круглый белый глаз,
 * зрачок-точка к прицелу, маленький блик, рот — короткая линия. Первая
 * попытка с радужкой, двумя бликами и открытым ртом выпадала из ряда —
 * мультяшнее всех соседей, а прищур читался скукой. От ростера отличают
 * только одна ресничка во внешнем углу и румянец: этого хватает, чтобы
 * читалась девушка. Бровей и веснушек нет — это приметы Трубика.
 */
export function drawFerryFace(ctx, r, lw, dx, dy) {
  const ey = -r * 0.05, ex = r * 0.34;
  /* Взгляд приходит в пикселях, а глаз меряется от головы: на мелкой голове
     сдвиг 2.6 px выносил зрачок за белок, на обводку. Держим зрачок внутри —
     между краем зрачка и обводкой остаётся белая полоска. */
  const look = Math.hypot(dx, dy), most = r * 0.07;
  if (look > most) { dx *= most / look; dy *= most / look; }
  for (const s of [-1, 1]) {
    ctx.fillStyle = TH.eyeWhite; circ(ctx, s * ex, ey, r * 0.27); ctx.fill(); ink(ctx, lw * 0.8);
    ctx.fillStyle = TH.pupil; circ(ctx, s * ex + dx, ey + dy, r * 0.13); ctx.fill();
    ctx.fillStyle = '#fff'; circ(ctx, s * ex + dx - r * 0.04, ey + dy - r * 0.05, r * 0.035); ctx.fill();
    ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.75; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * (ex + r * 0.2), ey - r * 0.18); ctx.lineTo(s * (ex + r * 0.32), ey - r * 0.27); ctx.stroke();
  }
  /* румянец обязателен: без него телесная кожа на траве восковая */
  ctx.fillStyle = BLUSH;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.56, r * 0.3, r * 0.17, r * 0.1, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.18, r * 0.42); ctx.quadraticCurveTo(r * 0.03, r * 0.58, r * 0.24, r * 0.4); ctx.stroke();
}

/* Чёлка с завитком набок: без неё лоб под полями голый. */
function fringe(ctx, r, lw, hair) {
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.moveTo(-r * 0.98, -r * 0.08);
  ctx.quadraticCurveTo(-r * 0.9, -r * 0.6, -r * 0.3, -r * 0.66);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.34, r * 0.16, -r * 0.3);
  ctx.quadraticCurveTo(r * 0.08, -r * 0.46, r * 0.3, -r * 0.62);
  ctx.quadraticCurveTo(r * 0.86, -r * 0.62, r * 0.98, -r * 0.08);
  ctx.lineTo(r * 0.9, -r * 0.9); ctx.lineTo(-r * 0.9, -r * 0.9); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = shade(hair, 1.3);
  ctx.beginPath(); ctx.ellipse(-r * 0.5, -r * 0.5, r * 0.2, r * 0.06, -0.4, 0, TAU); ctx.fill();
}

/**
 * Шляпа: широкий низкий конус шире плеч — над головой у каждого в ростере
 * что-то торчит, а капюшон первого наброска облегал голову голым кругом.
 * Материал — войлок Нилла: сланец, провисшие поля, тулья крючком вниз,
 * кривая мятная заплата. С полей свисает тина — родня его потёкам, только
 * зелёная и короткая, лицо не закрывает. Соломенная шляпа того же силуэта
 * читалась фермершей, а не жительницей топи.
 */
export function drawSwampHat(ctx, r, lw, t, hair) {
  fringe(ctx, r, lw, hair);
  ctx.save(); ctx.translate(0, -r * 0.8); ctx.rotate(-0.1);
  /* тина — до полей, поля лягут на её верх; лоскуты широкие и рваные:
     тонкие нити с каплей читались булавками */
  ctx.fillStyle = WEED;
  for (const [x, len, ph] of [[-1.34, 0.56, 0], [1.06, 0.4, 2.1], [1.46, 0.3, 0.7]]) {
    const sw = Math.sin(t * 1.8 + ph) * r * 0.05;
    const w = r * 0.2, bot = r * (0.1 + len);
    ctx.beginPath(); ctx.moveTo(x * r - w, r * 0.04);
    ctx.quadraticCurveTo(x * r - w * 1.1 + sw, bot * 0.6, x * r - w * 0.5 + sw, bot);
    ctx.lineTo(x * r - w * 0.1 + sw, bot - r * 0.12);
    ctx.lineTo(x * r + w * 0.3 + sw, bot + r * 0.04);
    ctx.quadraticCurveTo(x * r + w * 0.9 + sw, bot * 0.5, x * r + w, r * 0.04);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.45);
  }
  ctx.beginPath(); ctx.moveTo(-r * 1.74, r * 0.12);
  ctx.quadraticCurveTo(-r * 0.9, -r * 0.5, 0, -r * 0.48);
  ctx.quadraticCurveTo(r * 0.9, -r * 0.5, r * 1.74, r * 0.12);
  ctx.quadraticCurveTo(r * 0.86, r * 0.34, 0, r * 0.26);
  ctx.quadraticCurveTo(-r * 0.86, r * 0.34, -r * 1.74, r * 0.12);
  ctx.closePath();
  ctx.fillStyle = SLATE; ctx.fill(); ink(ctx, lw);
  /* рогоз за лентой — ещё один флажок над силуэтом */
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(-r * 1.02, -r * 1.3); ctx.stroke();
  ctx.strokeStyle = '#5d7a34'; ctx.lineWidth = lw * 0.6; ctx.stroke();
  ctx.fillStyle = CATTAIL;
  ctx.beginPath(); ctx.ellipse(-r * 0.92, -r * 1.06, r * 0.1, r * 0.26, -0.4, 0, TAU); ctx.fill(); ink(ctx, lw * 0.5);
  const cone = () => {
    ctx.beginPath(); ctx.moveTo(-r * 0.92, 0);
    ctx.quadraticCurveTo(-r * 0.4, -r * 0.7, -r * 0.02, -r * 1.12);
    ctx.quadraticCurveTo(r * 0.34, -r * 1.42, r * 0.66, -r * 1.18);   // крючок вниз, как у Нилла
    ctx.quadraticCurveTo(r * 0.58, -r * 1.02, r * 0.34, -r * 1.02);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.5, r * 0.92, 0);
    ctx.ellipse(0, 0, r * 0.92, r * 0.24, 0, 0, Math.PI);
    ctx.closePath();
  };
  cone(); ctx.fillStyle = shade(SLATE, 1.06); ctx.fill();
  ctx.save(); cone(); ctx.clip();
  ctx.fillStyle = SLATE_D;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.06, r * 0.96, r * 0.3, 0, 0, Math.PI); ctx.lineTo(-r, -r * 0.2); ctx.lineTo(r, -r * 0.2); ctx.fill();
  ctx.restore();
  cone(); ink(ctx, lw);
  /* кривая заплата, пришитая наспех */
  ctx.fillStyle = MINT;
  ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.5);
  ctx.bezierCurveTo(-r * 0.3, -r * 0.84, r * 0.12, -r * 0.8, r * 0.1, -r * 0.5);
  ctx.bezierCurveTo(r * 0.06, -r * 0.3, -r * 0.2, -r * 0.3, -r * 0.42, -r * 0.5);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.strokeStyle = SLATE_D; ctx.lineWidth = lw * 0.35;
  for (const [x, y] of [[-0.3, -0.72], [0.02, -0.72], [-0.36, -0.42], [0, -0.4]]) {
    ctx.beginPath(); ctx.moveTo(x * r - r * 0.04, y * r); ctx.lineTo(x * r + r * 0.04, y * r); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Шест с фонарём на крюке. Шест длинный и идёт через фигуру, как метла
 * у Нилла: фонарь вынесен далеко вперёд и виден даже в куче бойцов, а огоньки
 * атаки вылетают как раз из него. face −1 — боец смотрит влево: кадр
 * отзеркален по вертикали, иначе фонарь висел бы вверх ногами.
 */
export function drawLanternPole(ctx, r, lw, t, face) {
  ctx.save();
  ctx.scale(1, face);
  ctx.lineCap = 'round';
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 5.6;
  ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(r * 1.7, 0);
  ctx.quadraticCurveTo(r * 2.0, 0, r * 1.98, r * 0.24); ctx.stroke();
  ctx.strokeStyle = STICK; ctx.lineWidth = 2.8; ctx.stroke();
  /* мятная тряпица, намотанная у хвата */
  ctx.fillStyle = MINT; rr(ctx, r * 0.36, -r * 0.14, r * 0.22, r * 0.28, 2); ctx.fill(); ink(ctx, lw * 0.45);
  ctx.translate(r * 1.98, r * 0.24); ctx.scale(1.25, 1.25);
  const lw2 = lw / 1.25;
  const lx = 0, ly = r * 0.28 + Math.sin(t * 3) * 0.8;
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw2 * 0.6;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(lx, ly - r * 0.36); ctx.stroke();
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 0.9);
  glow.addColorStop(0, 'rgba(214, 255, 170, .55)'); glow.addColorStop(1, 'rgba(214, 255, 170, 0)');
  ctx.fillStyle = glow; circ(ctx, lx, ly, r * 0.9); ctx.fill();
  ctx.fillStyle = '#3a4a44'; rr(ctx, lx - r * 0.22, ly - r * 0.36, r * 0.44, r * 0.1, 2); ctx.fill(); ink(ctx, lw2 * 0.5);
  ctx.fillStyle = '#e8ffc8'; rr(ctx, lx - r * 0.18, ly - r * 0.26, r * 0.36, r * 0.46, r * 0.08); ctx.fill(); ink(ctx, lw2 * 0.6);
  ctx.fillStyle = '#b6ff5c'; circ(ctx, lx, ly - r * 0.02, r * 0.1 + Math.sin(t * 5) * 0.4); ctx.fill();
  ctx.strokeStyle = '#3a4a44'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(lx, ly - r * 0.26); ctx.lineTo(lx, ly + r * 0.2); ctx.stroke();
  ctx.fillStyle = '#3a4a44'; rr(ctx, lx - r * 0.22, ly + r * 0.18, r * 0.44, r * 0.08, 2); ctx.fill();
  ctx.restore();
}
