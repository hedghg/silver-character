import { TH, circ, ink } from '@as/render/theme.js';

/**
 * Алиса — по рисунку автора: волосы наполовину чёрные, наполовину белые
 * (по просьбе автора собраны в два хвоста), объёмная клетчатая куртка
 * нараспашку, белый топ, чёрные шорты, тяжёлые ботинки и подсумок с шашками на поясе. Фигура
 * своя целиком, как у Миры: клетку куртки и двухцветные волосы общие
 * слои drawHero не умеют, а печь ради одного бойца новые слои атласа
 * дороже, чем рисовать её вживую.
 *
 * Меняется только рисунок: габариты BODY_R/HIT_R у неё общие.
 * Все размеры — в локальных единицах бойца (R = 16), как в render/hero.js.
 */

const R = 16;
const TAU = Math.PI * 2;

/* Палитра. Чёрное — не чистое: на тёмной плитке чистый чёрный сливался бы
   с обводкой, и силуэт куртки пропадал. Белое — тёплое, как у Миры: чистое
   белое на траве читается бликом. */
const DARK = '#2a2630';
const SKIN = '#f6dccb';
const TOP = '#fbfaf6';
const BOOT = '#25222a';
const SOLE = '#5a5560';
const BLUSH = 'rgba(255, 110, 130, .26)';

/* Светлая половина облика: волосы, клетки куртки, полоски на рукавах. В эпическом
   скине «Червонная дама» (heroes/skins.js, `body: 'redJacket'`) белое заменено
   красным — тёмная половина та же, и куртка читается красно-чёрной шашечной
   доской. Набор выбирается в начале кадра; кадр рисуется синхронно. */
const LIGHTS = {
  base: { LIGHT: '#efece6', LIGHT_D: '#c9c4bb' },
  red: { LIGHT: '#e0505e', LIGHT_D: '#a8323e' },
};
let { LIGHT, LIGHT_D } = LIGHTS.base;
let RED = false;
const GOLD = '#f0c449';
const GOLD_L = '#ffe9a0';

/* Шашка: верх, бок и бороздка. Свои для белой и чёрной. */
const PIECE = {
  white: { top: '#f4f1ea', side: '#c9c3b8', groove: '#d8d2c6' },
  black: { top: '#3a3542', side: '#1f1b25', groove: '#55505e' },
  red: { top: '#e0505e', side: '#8e2230', groove: '#f08a94' },
};

/* Мерки фигуры. size — чуть крупнее соседей, но куртка уже, чем была: при
   широких плечах и тонких ногах фигура читалась «шкафом на спичках»,
   поэтому плечи сужены, а ноги стали толще и длиннее (подол выше). head — голова чуть меньше
   общей: волосы и так раздвигают её силуэт (docs/portraits.md, «Крупнее
   соседей»). */
const F = {
  size: 1.05, head: 0.94,
  sh: 0.5, hem: 0.46, hemY: 0.5,
  legX: 0.2, legY: 0.98,
  handX: 0.3, handY: 0.3, handR: 0.21, handFwd: 0.5,
};

/* ------------------------------------------------------------- шашки */

/**
 * Шашка сверху и чуть сбоку: овал верха, полоса бока, бороздка по кругу.
 * mode: 'floor' — лежит; 'king' — дамка (летит к Алисе): корона и
 * светящийся ободок; 'stack' — лежит дамкой («В дамки»): две шашки
 * друг на друге с короной. squash — сплющенность овала (в полёте шашка
 * кувыркается, и овал дышит).
 */
export function drawChecker(ctx, x, y, r, white, mode = 'floor', lw = 2, squash = 0.62, red = false) {
  // `red` — эпический скин: белые шашки красные (одна сторона чёрная, другая красная)
  const p = white ? (red ? PIECE.red : PIECE.white) : PIECE.black;
  const ry = r * squash, side = r * 0.32;
  ctx.save();
  ctx.translate(x, y);
  if (mode === 'king') {
    // светящийся ободок — заметнее самой шашки: летящую дамку видят издалека
    ctx.fillStyle = 'rgba(255, 216, 107, .35)';
    ctx.beginPath(); ctx.ellipse(0, side * 0.5, r * 1.55, ry * 1.55 + side, 0, 0, TAU); ctx.fill();
  }
  const piece = (dy) => {
    ctx.fillStyle = p.side;
    ctx.beginPath();
    ctx.ellipse(0, dy + side, r, ry, 0, 0, Math.PI);
    ctx.lineTo(-r, dy);
    ctx.ellipse(0, dy, r, ry, 0, Math.PI, 0, true);
    ctx.closePath(); ctx.fill(); ink(ctx, lw);
    ctx.fillStyle = p.top;
    ctx.beginPath(); ctx.ellipse(0, dy, r, ry, 0, 0, TAU); ctx.fill(); ink(ctx, lw);
    ctx.strokeStyle = p.groove; ctx.lineWidth = Math.max(1, lw * 0.6);
    ctx.beginPath(); ctx.ellipse(0, dy, r * 0.64, ry * 0.64, 0, 0, TAU); ctx.stroke();
  };
  if (mode === 'stack') {
    piece(0);
    piece(-side * 1.1);
    crown(ctx, 0, -side * 1.1, r * 0.5, ry, lw);
  } else {
    piece(0);
    if (mode === 'king') {
      ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(1.4, lw * 0.9);
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, ry * 0.9, 0, 0, TAU); ctx.stroke();
      crown(ctx, 0, 0, r * 0.5, ry, lw);
    }
  }
  ctx.restore();
}

/* Корона дамки: три зубца, лежит на верху шашки (сплющена так же). */
function crown(ctx, x, y, w, ry, lw) {
  const h = ry * 0.75;
  ctx.save();
  ctx.translate(x, y + h * 0.2);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.lineTo(-w, -h * 0.9);
  ctx.lineTo(-w * 0.5, -h * 0.35);
  ctx.lineTo(0, -h * 1.15);
  ctx.lineTo(w * 0.5, -h * 0.35);
  ctx.lineTo(w, -h * 0.9);
  ctx.lineTo(w, 0);
  ctx.closePath(); ctx.fill(); ink(ctx, Math.max(1, lw * 0.6));
  ctx.fillStyle = GOLD_L;
  ctx.fillRect(-w * 0.75, -h * 0.28, w * 1.5, h * 0.16);
  ctx.restore();
}

/* ------------------------------------------------------------- фигура */

/* Двухцветная заливка: левая половина (в осях бойца) чёрная, правая белая.
   Обводка одна на весь контур, а шва посередине нет вовсе: с ним голова
   читалась двумя склеенными кусками. */
function split(ctx, path, lw) {
  path(); ctx.fillStyle = DARK; ctx.fill();
  ctx.save(); path(); ctx.clip();
  ctx.fillStyle = LIGHT; ctx.fillRect(0, -R * 4, R * 4, R * 8);
  ctx.restore();
  path(); ink(ctx, lw);
}

/* Короткое каре под хвостами: ровный срез, концы чуть подвёрнуты. */
function hairBob(ctx, hr, lw, t, len) {
  const sw = Math.sin(t * 2.3) * hr * 0.03;
  split(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-hr * 1.1, -hr * 0.1);
    ctx.quadraticCurveTo(-hr * 1.3, hr * len * 0.5, -hr * 1.2 + sw, hr * len);
    ctx.quadraticCurveTo(-hr * 0.6, hr * (len + 0.14), 0, hr * (len + 0.08));
    ctx.quadraticCurveTo(hr * 0.6, hr * (len + 0.14), hr * 1.2 + sw, hr * len);
    ctx.quadraticCurveTo(hr * 1.3, hr * len * 0.5, hr * 1.1, -hr * 0.1);
    ctx.arc(0, -hr * 0.08, hr * 1.1, 0, Math.PI, true);
    ctx.closePath();
  }, lw * 0.7);
}

/* Волосы за головой: два хвоста по бокам, левый чёрный, правый белый —
   раскраска ложится сама, без шва. Резинки обратных цветов, чтобы читались
   на своей пряди. Прежние растрёпанные пряди до плеч выбивались из аккуратной
   мультяшности ростера, а хвосты дают узнаваемый силуэт. */
function hairBack(ctx, hr, lw, t) {
  hairBob(ctx, hr, lw, t, 0.5);
  for (const s of [-1, 1]) {
    const sw = Math.sin(t * 2.6 + s) * hr * 0.12;
    split(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(s * hr * 0.86, -hr * 0.7);
      ctx.bezierCurveTo(s * hr * 1.7, -hr * 0.8, s * hr * 1.95 + sw, hr * 0.2, s * hr * 1.5 + sw * 1.4, hr * 1.5);
      ctx.bezierCurveTo(s * hr * 1.28 + sw, hr * 1.0, s * hr * 1.1, hr * 0.1, s * hr * 0.84, -hr * 0.36);
      ctx.closePath();
    }, lw * 0.7);
    ctx.fillStyle = s < 0 ? LIGHT : DARK;
    ctx.save(); ctx.translate(s * hr * 0.98, -hr * 0.52); ctx.rotate(s * 0.5);
    ctx.beginPath(); ctx.roundRect(-hr * 0.1, -hr * 0.2, hr * 0.2, hr * 0.4, hr * 0.06); ctx.fill(); ink(ctx, lw * 0.55);
    ctx.restore();
  }
}

/* Нога: голая кожа, на одной — ремешок на бедре, и тяжёлый ботинок
   шире ноги, с подошвой: ботинки на рисунке — половина её силуэта. */
function leg(ctx, lw, strap) {
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.roundRect(-R * 0.17, -R * 0.5, R * 0.34, R * 0.58, 4); ctx.fill(); ink(ctx, lw * 0.7);
  if (strap) { ctx.fillStyle = DARK; ctx.fillRect(-R * 0.17, -R * 0.2, R * 0.34, R * 0.07); }
  ctx.fillStyle = BOOT;
  ctx.beginPath(); ctx.roundRect(-R * 0.24, -R * 0.06, R * 0.48, R * 0.3, 5); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.fillStyle = SOLE; ctx.fillRect(-R * 0.22, R * 0.16, R * 0.44, R * 0.05);
}

/* Контур куртки: плечи широкие и мягкие (объёмная куртка), к подолу
   чуть уже — прямоугольник оверсайза, а не трапеция платья. */
function jacket(ctx) {
  const sh = R * F.sh, hem = R * F.hem, top = -R * 0.3, hy = R * F.hemY;
  ctx.beginPath();
  ctx.moveTo(-R * 0.2, top);
  ctx.quadraticCurveTo(-sh * 0.95, top - R * 0.02, -sh, top + R * 0.22);
  ctx.lineTo(-hem, hy);
  ctx.lineTo(hem, hy);
  ctx.lineTo(sh, top + R * 0.22);
  ctx.quadraticCurveTo(sh * 0.95, top - R * 0.02, R * 0.2, top);
  ctx.closePath();
}

/* Клетка куртки: тёмная основа, светлые клетки шахматкой. Клетка крупная —
   мельче 3 px на экране она сливается в серое, и куртка теряет смысл. */
function checks(ctx, x0, y0, w, h, cell) {
  ctx.fillStyle = LIGHT;
  for (let j = 0; j * cell < h; j++) {
    for (let i = 0; i * cell < w; i++) {
      if ((i + j) % 2) continue;
      ctx.fillRect(x0 + i * cell, y0 + j * cell, cell, cell);
    }
  }
}

/* Шорты, полоска голого живота, белый топ в распахе куртки, сама куртка
   в клетку, пояс с пряжкой и подсумок на бедре. */
function torso(ctx, lw) {
  ctx.fillStyle = DARK;
  ctx.beginPath(); ctx.roundRect(-R * 0.34, R * 0.26, R * 0.68, R * 0.4, 4); ctx.fill(); ink(ctx, lw * 0.8);

  ctx.fillStyle = SKIN; ctx.fillRect(-R * 0.22, R * 0.18, R * 0.44, R * 0.16);
  ctx.fillStyle = TOP;
  ctx.beginPath(); ctx.roundRect(-R * 0.24, -R * 0.3, R * 0.48, R * 0.5, 3); ctx.fill();

  jacket(ctx);
  ctx.fillStyle = DARK; ctx.fill();
  ctx.save(); jacket(ctx); ctx.clip();
  checks(ctx, -R, -R * 0.42, R * 2, R * 1.1, R * 0.2);
  ctx.restore();
  // распах: средняя полоса куртки открыта до подола
  ctx.save(); jacket(ctx); ctx.clip();
  ctx.fillStyle = TOP; ctx.fillRect(-R * 0.17, -R * 0.32, R * 0.34, R * 0.52);
  ctx.fillStyle = SKIN; ctx.fillRect(-R * 0.17, R * 0.2, R * 0.34, R * 0.14);
  ctx.fillStyle = DARK; ctx.fillRect(-R * 0.17, R * 0.3, R * 0.34, R * 0.3);
  ctx.restore();
  jacket(ctx); ink(ctx, lw * 0.9);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.6;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * R * 0.17, -R * 0.28); ctx.lineTo(s * R * 0.17, R * F.hemY); ctx.stroke();
  }
  // пояс с пряжкой
  ctx.fillStyle = '#16131a'; ctx.fillRect(-R * 0.17, R * 0.29, R * 0.34, R * 0.07);
  ctx.strokeStyle = '#b9b4c0'; ctx.lineWidth = lw * 0.45; ctx.strokeRect(-R * 0.05, R * 0.28, R * 0.1, R * 0.09);
  // подсумок с шашками на правом бедре — светлый, в клетку: читается и на чёрном
  ctx.save();
  ctx.translate(R * 0.36, R * 0.5);
  ctx.fillStyle = DARK; ctx.beginPath(); ctx.roundRect(-R * 0.13, -R * 0.12, R * 0.26, R * 0.26, 3); ctx.fill();
  ctx.save(); ctx.clip(); checks(ctx, -R * 0.13, -R * 0.12, R * 0.26, R * 0.26, R * 0.13); ctx.restore();
  ctx.beginPath(); ctx.roundRect(-R * 0.13, -R * 0.12, R * 0.26, R * 0.26, 3); ink(ctx, lw * 0.6);
  ctx.restore();
  if (RED) queenCollar(ctx, lw);
}

/**
 * Лицо — общий язык ростера: белый круглый глаз, зрачок к прицелу, блик.
 * Своё — ехидная полуулыбка, поднятая к одному углу рта: «ты уже проиграл,
 * просто ещё не заметил». Больше в лице ничего нового нет.
 */
function face(ctx, hr, lw, pdx, pdy, t) {
  const ey = -hr * 0.0, ex = hr * 0.34;
  const look = Math.hypot(pdx, pdy), most = hr * 0.08;
  if (look > most) { pdx *= most / look; pdy *= most / look; }
  const blink = Math.max(0, Math.sin(t * 1.1 + 1.3) - 0.96) / 0.04;
  for (const s of [-1, 1]) {
    const x = s * ex;
    if (blink > 0.5) {
      ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - hr * 0.2, ey); ctx.lineTo(x + hr * 0.2, ey); ctx.stroke();
      continue;
    }
    ctx.fillStyle = TH.eyeWhite; circ(ctx, x, ey, hr * 0.26); ctx.fill();
    ctx.fillStyle = DARK; circ(ctx, x + pdx, ey + pdy + hr * 0.02, hr * 0.13); ctx.fill();
    ctx.fillStyle = '#fff'; circ(ctx, x + pdx - hr * 0.04, ey + pdy - hr * 0.02, hr * 0.04); ctx.fill();
    circ(ctx, x, ey, hr * 0.26); ink(ctx, lw * 0.6);
  }
  ctx.fillStyle = BLUSH;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * hr * 0.56, hr * 0.32, hr * 0.15, hr * 0.08, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.55; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.12, hr * 0.44);
  ctx.quadraticCurveTo(hr * 0.04, hr * 0.52, hr * 0.16, hr * 0.38);
  ctx.stroke();
}

/* Чёлка: гладкая шапка и косой срез над глазами, без вихров. */
function fringe(ctx, hr) {
  ctx.beginPath();
  ctx.moveTo(-hr * 1.04, hr * 0.1);
  ctx.quadraticCurveTo(-hr * 1.12, -hr * 1.0, 0, -hr * 1.1);
  ctx.quadraticCurveTo(hr * 1.12, -hr * 1.0, hr * 1.04, hr * 0.05);
  ctx.lineTo(hr * 0.9, -hr * 0.28);
  ctx.quadraticCurveTo(hr * 0.5, -hr * 0.55, hr * 0.06, -hr * 0.46);
  ctx.quadraticCurveTo(-hr * 0.45, -hr * 0.42, -hr * 0.9, hr * 0.0);
  ctx.closePath();
}

function head(ctx, hr, lw, pdx, pdy, t) {
  ctx.fillStyle = SKIN; circ(ctx, 0, 0, hr); ctx.fill(); ink(ctx, lw);
  face(ctx, hr, lw, pdx, pdy, t);
  split(ctx, () => fringe(ctx, hr), lw * 0.75);
  // блик на белой стороне и на тёмной — разной силы: белые волосы и так светлые
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath(); ctx.ellipse(-hr * 0.5, -hr * 0.66, hr * 0.2, hr * 0.06, -0.4, 0, TAU); ctx.fill();
  ctx.fillStyle = LIGHT_D;
  ctx.beginPath(); ctx.ellipse(hr * 0.5, -hr * 0.66, hr * 0.18, hr * 0.05, 0.4, 0, TAU); ctx.fill();
  frontLocks(ctx, hr, lw);
  if (RED) queenCrown(ctx, hr, lw);
}

/**
 * Короткие пряди спереди: по одной с каждой стороны лица, от виска до
 * скулы. Без них все волосы были позади головы и она выглядела париком,
 * надетым наоборот; пряди ложатся поверх лица и рамкой замыкают его.
 * Щёки с румянцем остаются открытыми — прядь только по краю.
 */
function frontLocks(ctx, hr, lw) {
  const end = 0.5;
  for (const s of [-1, 1]) {
    split(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(s * hr * 0.76, -hr * 0.6);
      ctx.quadraticCurveTo(s * hr * 1.1, -hr * 0.2, s * hr * 1.04, hr * end * 0.5);
      ctx.lineTo(s * hr * 1.02, hr * end);        // гладкая прядь с чуть скошенным концом
      ctx.lineTo(s * hr * 0.86, hr * end * 0.92);
      ctx.quadraticCurveTo(s * hr * 0.78, hr * end * 0.5, s * hr * 0.84, hr * 0.12);
      ctx.quadraticCurveTo(s * hr * 0.86, -hr * 0.3, s * hr * 0.76, -hr * 0.6);
      ctx.closePath();
    }, lw * 0.65);
  }
}

/**
 * Корона вместо шашки на макушке: небольшой золотой венец, чуть набок, с
 * красным камнем в середине. Сидит на боковой стороне макушки, между чёлкой и хвостом.
 */
function queenCrown(ctx, hr, lw) {
  ctx.save();
  ctx.translate(-hr * 0.42, -hr * 0.98); ctx.rotate(-0.28);
  const w = hr * 0.5, h = hr * 0.52;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(-w, 0); ctx.lineTo(-w, -h * 0.85); ctx.lineTo(-w * 0.5, -h * 0.3); ctx.lineTo(0, -h);
  ctx.lineTo(w * 0.5, -h * 0.3); ctx.lineTo(w, -h * 0.85); ctx.lineTo(w, 0); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.7);
  ctx.fillStyle = GOLD_L; ctx.fillRect(-w * 0.9, -h * 0.22, w * 1.8, h * 0.18);
  ctx.fillStyle = '#e0505e'; circ(ctx, 0, -h * 0.5, hr * 0.09); ctx.fill(); ink(ctx, lw * 0.4);
  ctx.restore();
}

/**
 * Мантия червонной дамы за спиной: красный бархат, по подолу чёрно-красная
 * шашечная кайма, и она шире и длиннее куртки — главное, что отличает скин
 * от простой перекраски куртки. Рисуется до ног и торса, чтобы выглядывать
 * из-за плеч и подола; колышется на ходу и в покое.
 */
function queenCape(ctx, lw, t) {
  const w = Math.sin(t * 2.2) * 1.4;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.62, -R * 0.34); ctx.lineTo(R * 0.62, -R * 0.34);
    ctx.quadraticCurveTo(R * 1.0 + w, R * 0.4, R * 0.86 + w, R * 1.12);
    ctx.lineTo(-R * 0.86 + w, R * 1.12);
    ctx.quadraticCurveTo(-R * 1.0 + w, R * 0.4, -R * 0.62, -R * 0.34);
    ctx.closePath();
  };
  shape(); ctx.fillStyle = '#b02c3c'; ctx.fill();
  ctx.save(); shape(); ctx.clip();
  // шашечная кайма по подолу
  const cell = R * 0.2, y0 = R * 0.92;
  for (let j = 0; j < 2; j++) {
    for (let i = -6; i < 6; i++) {
      ctx.fillStyle = (i + j) % 2 ? DARK : '#e0505e';
      ctx.fillRect(i * cell + w, y0 + j * cell, cell, cell);
    }
  }
  ctx.restore();
  shape(); ink(ctx, lw);
}

/* Горностаевый воротник и золотая пуговица-брошь: закрывают шею и стык
   мантии с курткой. Рисуется поверх куртки, в осях торса. */
function queenCollar(ctx, lw) {
  ctx.fillStyle = '#fbfaf6';
  ctx.beginPath(); ctx.ellipse(0, -R * 0.3, R * 0.52, R * 0.17, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = DARK;
  for (const x of [-0.34, -0.14, 0.1, 0.32]) {
    ctx.beginPath(); ctx.moveTo(R * x, -R * 0.3); ctx.lineTo(R * (x + 0.05), -R * 0.22); ctx.lineTo(R * (x - 0.05), -R * 0.22); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = GOLD; circ(ctx, 0, -R * 0.08, R * 0.1); ctx.fill(); ink(ctx, lw * 0.6);
}

/* Рукав куртки вместо кисти — тёмная манжета со светлой полосой клетки
   и кулак из неё. Клетка целиком на манжете в бою рябила в серое. */
function hand(ctx, x, y, lw) {
  const r = R * F.handR;
  ctx.fillStyle = DARK; circ(ctx, x, y, r); ctx.fill();
  ctx.save(); circ(ctx, x, y, r); ctx.clip();
  ctx.fillStyle = LIGHT;
  ctx.fillRect(x - r, y - r * 0.35, r * 0.66, r * 0.5);
  ctx.fillRect(x + r * 0.33, y - r * 0.35, r * 0.66, r * 0.5);
  ctx.restore();
  circ(ctx, x, y, r); ink(ctx, lw * 0.85);
  ctx.fillStyle = SKIN; circ(ctx, x, y + r * 0.6, r * 0.45); ctx.fill(); ink(ctx, lw * 0.55);
}

/**
 * Алиса целиком — в осях бойца, уже сдвинутых и отмасштабированных drawHero.
 * В передней руке — шашка, пока есть чем бросать: пустой магазин видно
 * по пустой ладони, как пустую руку Миры без Звёздочки.
 */
export function drawAliceBody(ctx, b, t, look, step, lw0) {
  RED = b.skin.body === 'redJacket';
  ({ LIGHT, LIGHT_D } = RED ? LIGHTS.red : LIGHTS.base);
  const dir = { x: Math.cos(look), y: Math.sin(look) };
  const fc = dir.x < 0 ? -1 : 1;
  const hr = R * 0.88 * F.head;
  const hx = dir.x * 2.0, hy = -R * 0.98 + R * 0.88 * (1 - F.head) + dir.y * 1.6;

  ctx.save();
  ctx.translate(0, -(F.size - 1) * R);
  ctx.scale(F.size, F.size);
  const lw = lw0 / F.size;

  ctx.save(); ctx.translate(hx, hy); ctx.scale(fc, 1); hairBack(ctx, hr, lw, t); ctx.restore();
  if (RED) { ctx.save(); ctx.scale(fc, 1); queenCape(ctx, lw, t); ctx.restore(); }
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * R * F.legX, R * F.legY + s * step); leg(ctx, lw, s * fc < 0); ctx.restore();
  }
  ctx.save(); ctx.scale(fc, 1); torso(ctx, lw); ctx.restore();

  ctx.save(); ctx.translate(hx, hy); ctx.scale(fc, 1);
  head(ctx, hr, lw, dir.x * fc * 2.6, dir.y * 2.2, t);
  ctx.restore();

  const recoil = b.recoil * 3;
  /* Шашка зажата между двумя кулаками перед собой: одна рука с шашкой
     выглядела так, будто Алиса несёт её, а не бросает. Рисуется между
     рисунками рук, чтобы кулаки обхватывали её с боков. */
  const hands = [-1, 1].map((s) => ({
    x: dir.x * (R * F.handFwd - recoil) - dir.y * R * F.handX * s,
    y: dir.y * (R * F.handFwd - recoil) + dir.x * R * F.handX * s + R * F.handY,
  }));
  const back = hands[0].y <= hands[1].y ? 0 : 1;   // дальняя рука — под шашкой
  hand(ctx, hands[back].x, hands[back].y, lw);
  if (b.ammo >= 1) {
    drawChecker(ctx, (hands[0].x + hands[1].x) / 2, (hands[0].y + hands[1].y) / 2 - R * 0.04, R * 0.24,
      (b.checkerN ?? 0) % 2 === 1, 'floor', lw * 0.6, 0.62, b.skin.pieceKind === 'red');
  }
  hand(ctx, hands[1 - back].x, hands[1 - back].y, lw);

  if (b.hitFlash > 0) {
    ctx.globalAlpha *= Math.min(0.75, b.hitFlash * 4);
    ctx.fillStyle = '#ffffff';
    circ(ctx, hx, hy, hr); ctx.fill();
    jacket(ctx); ctx.fill();
  }
  ctx.restore();
}
