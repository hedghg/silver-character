import { TH, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Робина «Лесник» (heroes/skins.js): та же служба, но не на башне, а в
 * королевском лесу. Шапка с красным пером, кожаная жилетка поверх зелёной
 * куртки, перевязь с подсумками, плащ из листьев с колчаном и длинный лук
 * с настоящей стрелой. Размеры — в локальных единицах drawHero (R = 16),
 * внутри тех же контуров торса и головы: габарита и точки выстрела скин
 * не меняет.
 *
 * Цвет читается на траве за счёт красного пера, кремовой рубахи и коричневой
 * кожи: одна зелень сливалась бы с полем, как сливалась прежняя версия скина.
 * Образцы — mockups/sentinel-preview.html.
 */

const GREEN = '#3f6b45';
const GREEN_DARK = '#27452e';
const GREEN_DEEP = '#1c3321';
const LEAF = '#7aa24a';
const LEAF_LIGHT = '#a9c95f';
const AUTUMN = '#d9a441';
const LEATHER = '#a2703d';
const LEATHER_DARK = '#5e3d22';
const SHIRT = '#eee3c2';
const FEATHER = '#e8e1c8';
const RED = '#d8473b';
const RED_DARK = '#9a2b25';
const BOW = '#b57a3e';
const BOW_DARK = '#6d4421';
const BRASS = '#e2b64a';
const STEEL = '#cfd6dd';
const STEEL_DARK = '#7d8794';

/** Лист для шеренг плаща и наплечника: эллипс с жилкой, повёрнутый по ходу ряда. */
function leaf(ctx, x, y, rx, ry, rot, fill, lw) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill();
  if (lw) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ink(ctx, lw); }
  ctx.strokeStyle = 'rgba(28,51,33,.55)'; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(rot) * rx * 0.8, y - Math.sin(rot) * rx * 0.8);
  ctx.lineTo(x + Math.cos(rot) * rx * 0.8, y + Math.sin(rot) * rx * 0.8);
  ctx.stroke();
}

/**
 * Куртка лесника: зелёные рукава и подол с зубцами-листьями, кожаная жилетка
 * с вырезом на кремовой рубахе, шнуровка, перевязь с подсумком, пояс с
 * латунной пряжкой и нож. На плечах — листовой наплечник.
 */
export function drawJerkin(ctx, R, lw, face) {
  const path = () => rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5);
  path(); ctx.fillStyle = GREEN; ctx.fill();
  ctx.save(); path(); ctx.clip();
  // кремовая рубаха в вырезе жилетки
  ctx.fillStyle = SHIRT;
  ctx.beginPath(); ctx.moveTo(-R * 0.34, -R * 0.14); ctx.lineTo(R * 0.34, -R * 0.14); ctx.lineTo(0, R * 0.42); ctx.closePath(); ctx.fill();
  // кожаная жилетка: две полы с вырезом клином
  ctx.fillStyle = LEATHER;
  ctx.beginPath();
  ctx.moveTo(-R * 0.52, -R * 0.14); ctx.lineTo(-R * 0.3, -R * 0.14); ctx.lineTo(0, R * 0.42);
  ctx.lineTo(R * 0.3, -R * 0.14); ctx.lineTo(R * 0.52, -R * 0.14);
  ctx.lineTo(R * 0.52, R * 0.95); ctx.lineTo(-R * 0.52, R * 0.95); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = LEATHER_DARK; ctx.lineWidth = lw * 0.5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-R * 0.3, -R * 0.14); ctx.lineTo(0, R * 0.42); ctx.lineTo(R * 0.3, -R * 0.14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-R * 0.52, -R * 0.14); ctx.lineTo(-R * 0.52, R * 0.95); ctx.moveTo(R * 0.52, -R * 0.14); ctx.lineTo(R * 0.52, R * 0.95); ctx.stroke();
  // шнуровка поперёк выреза
  ctx.strokeStyle = LEATHER_DARK; ctx.lineWidth = lw * 0.45; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const y = R * (0.04 + i * 0.12), hw = R * (0.2 - i * 0.055);
    ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(hw, y + R * 0.06); ctx.moveTo(hw, y); ctx.lineTo(-hw, y + R * 0.06); ctx.stroke();
  }
  // подол: тёмно-зелёная юбка с зубцами-листьями, торчит из-под жилетки
  ctx.fillStyle = GREEN_DARK;
  ctx.beginPath(); ctx.moveTo(-R, R * 0.66);
  for (let i = 0; i <= 6; i++) {
    const x = -R + i * R / 3;
    ctx.lineTo(x, R * 0.66); ctx.lineTo(x + R / 6, R * 0.82); ctx.lineTo(x + R / 3, R * 0.66);
  }
  ctx.lineTo(R, R * 1.1); ctx.lineTo(-R, R * 1.1); ctx.closePath(); ctx.fill();
  // перевязь наискось от плеча к бедру с латунными заклёпками
  ctx.strokeStyle = LEATHER_DARK; ctx.lineWidth = lw * 1.2; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-R * 0.6, -R * 0.12); ctx.lineTo(R * 0.58, R * 0.56); ctx.stroke();
  ctx.fillStyle = BRASS;
  for (const k of [0.18, 0.42, 0.66]) { circ(ctx, -R * 0.6 + R * 1.18 * k, -R * 0.12 + R * 0.68 * k, R * 0.045); ctx.fill(); }
  // пояс и пряжка со стороны взгляда
  ctx.fillStyle = LEATHER_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R * 0.12);
  ctx.fillStyle = BRASS; rr(ctx, face * R * 0.14 - R * 0.11, R * 0.45, R * 0.22, R * 0.22, 2); ctx.fill();
  // подсумок на боку, нож на другом
  ctx.fillStyle = LEATHER; rr(ctx, -face * R * 0.52 - R * 0.13, R * 0.54, R * 0.26, R * 0.26, 2); ctx.fill();
  ctx.fillStyle = BRASS; circ(ctx, -face * R * 0.52, R * 0.62, R * 0.04); ctx.fill();
  ctx.fillStyle = STEEL; rr(ctx, face * R * 0.46 - R * 0.04, R * 0.5, R * 0.08, R * 0.32, 1); ctx.fill();
  ctx.restore();
  path(); ink(ctx, lw);
  // листовой воротник и наплечники: ряд листьев внахлёст вокруг шеи, три на каждом плече
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) / 2;
    leaf(ctx, u * R * 0.5, -R * 0.1 + Math.abs(u) * R * 0.1, R * 0.2, R * 0.1, u * 0.5 + Math.PI / 2 * 0.0, i % 2 ? LEAF_LIGHT : LEAF, lw * 0.5);
  }
  for (const s of [-1, 1]) {
    leaf(ctx, s * R * 0.7, R * 0.08, R * 0.3, R * 0.14, s * 0.55 + 0.35, GREEN_DARK, lw * 0.5);
    leaf(ctx, s * R * 0.68, -R * 0.02, R * 0.28, R * 0.13, s * 0.25, LEAF, lw * 0.5);
    leaf(ctx, s * R * 0.58, -R * 0.12, R * 0.23, R * 0.11, -s * 0.1, LEAF_LIGHT, lw * 0.5);
  }
}

/**
 * Шапка с загнутым полем и пером: тёмно-зелёный колпак с острым концом,
 * кожаный ремешок с латунным листом и два пера — красное длинное и кремовое
 * короткое. Перья торчат назад-вверх, чтобы читаться сверху.
 */
export function drawRangerHat(ctx, r, lw) {
  const top = -r;
  // поле: широкий овал, светлее подкладкой к лицу
  ctx.fillStyle = GREEN_DARK;
  ctx.beginPath();
  ctx.moveTo(-r * 1.2, top + r * 0.6);
  ctx.quadraticCurveTo(0, top + r * 0.08, r * 1.2, top + r * 0.6);
  ctx.quadraticCurveTo(r * 0.6, top + r * 0.8, 0, top + r * 0.74);
  ctx.quadraticCurveTo(-r * 0.6, top + r * 0.8, -r * 1.2, top + r * 0.6);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // колпак: купол с загнутой назад макушкой
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, top + r * 0.56);
  ctx.quadraticCurveTo(-r * 0.95, top - r * 0.28, -r * 0.1, top - r * 0.62);
  ctx.quadraticCurveTo(r * 0.62, top - r * 0.9, r * 0.55, top - r * 0.5);
  ctx.quadraticCurveTo(r * 0.98, top - r * 0.2, r * 0.98, top + r * 0.56);
  ctx.quadraticCurveTo(0, top + r * 0.22, -r * 0.98, top + r * 0.56);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // блик на колпаке и складка
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath(); ctx.ellipse(-r * 0.4, top - r * 0.02, r * 0.18, r * 0.34, -0.5, 0, TAU); ctx.fill();
  // ремешок и латунный лист на нём
  ctx.fillStyle = LEATHER_DARK;
  ctx.beginPath(); ctx.moveTo(-r * 0.98, top + r * 0.5); ctx.quadraticCurveTo(0, top + r * 0.14, r * 0.98, top + r * 0.5);
  ctx.lineTo(r * 0.98, top + r * 0.62); ctx.quadraticCurveTo(0, top + r * 0.26, -r * 0.98, top + r * 0.62); ctx.closePath(); ctx.fill();
  leaf(ctx, r * 0.5, top + r * 0.28, r * 0.2, r * 0.1, -0.5, BRASS, lw * 0.4);
  // два пера: красное длинное и кремовое короче, за ним
  ctx.fillStyle = FEATHER;
  ctx.beginPath(); ctx.moveTo(r * 0.42, top + r * 0.3); ctx.quadraticCurveTo(r * 1.35, top - r * 0.5, r * 1.0, top - r * 1.0);
  ctx.quadraticCurveTo(r * 0.8, top - r * 0.3, r * 0.42, top + r * 0.3); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(r * 0.5, top + r * 0.3); ctx.quadraticCurveTo(r * 1.6, top - r * 0.2, r * 1.5, top - r * 1.08);
  ctx.quadraticCurveTo(r * 1.05, top - r * 0.4, r * 0.5, top + r * 0.3); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.strokeStyle = RED_DARK; ctx.lineWidth = lw * 0.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.52, top + r * 0.28); ctx.quadraticCurveTo(r * 1.25, top - r * 0.2, r * 1.46, top - r * 0.95); ctx.stroke();
}

/**
 * Плащ из листьев и колчан: три ряда листьев внахлёст, рваный подол, колчан
 * с четырьмя стрелами за плечом — красное и кремовое оперение торчит над ним.
 */
export function drawLeafCloak(ctx, R, lw, t) {
  ctx.save();
  ctx.translate(-R * 0.55, 0);
  const sway = Math.sin(t * 3) * 0.8;
  ctx.fillStyle = GREEN_DEEP;
  ctx.beginPath();
  ctx.moveTo(R * 0.1, -R * 0.24); ctx.quadraticCurveTo(-R * 0.7, -R * 0.1, -R * 0.62 + sway, R * 0.98);
  ctx.lineTo(R * 0.24, R * 0.84); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.9);
  // листья-чешуя: три ряда, к подолу крупнее и светлее; осенние вкрапления
  const fills = [GREEN, LEAF, LEAF_LIGHT, AUTUMN, LEAF];
  for (let row = 0; row < 3; row++) {
    const k = row / 2;
    const y = R * (0.18 + row * 0.3);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = R * 0.05 - u * R * (0.52 + k * 0.1) + sway * k * 0.9;
      leaf(ctx, x, y + u * R * 0.06, R * (0.15 + k * 0.03), R * 0.075, 0.9 - u * 0.6, fills[(row * 2 + i) % fills.length], lw * 0.35);
    }
  }
  // колчан: кожаный футляр под углом, четыре стрелы
  ctx.save(); ctx.rotate(-0.4);
  for (const [x, c] of [[-0.05, FEATHER], [0.05, RED], [0.15, FEATHER], [0.25, RED]]) {
    ctx.strokeStyle = LEATHER_DARK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(R * x, -R * 0.4); ctx.lineTo(R * x, -R * 0.62); ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(R * x, -R * 0.64); ctx.lineTo(R * (x - 0.07), -R * 0.92); ctx.lineTo(R * (x + 0.02), -R * 0.88); ctx.lineTo(R * (x + 0.08), -R * 0.94); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = LEATHER; rr(ctx, -R * 0.14, -R * 0.62, R * 0.46, R * 0.84, R * 0.1); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.fillStyle = LEATHER_DARK; ctx.fillRect(-R * 0.14, -R * 0.4, R * 0.46, R * 0.07);
  ctx.fillStyle = BRASS; circ(ctx, R * 0.09, -R * 0.22, R * 0.045); ctx.fill();
  ctx.restore();
  ctx.restore();
}

/**
 * Длинный лук в осях прицела: S-образные плечи с загнутыми вперёд концами,
 * обмотанная рукоять, красные оголовки и тетива с наложенной стрелой — перо,
 * древко и широкий стальной наконечник. Как и арбалет у Робина, стрела на
 * месте всегда: число патронов показывает счётчик, а не картинка.
 */
export function drawLongbow(ctx, R, lw) {
  /* Рукоять — между рук. Руки стоят у начала осей оружия (hero.js), а дуга
     нарисована от нуля вперёд на 1.66 R, поэтому без сдвига лук висел в
     воздухе перед бойцом. Сдвиг ставит рукоять на ось прицела чуть впереди
     рук, а тетиву — к корпусу: так лучник держит натянутый лук. Лук
     крупнее прежнего (×1.2): на 85% он не читался с расстояния, а в полный
     рост закрывал лицо. Рукоять впереди рук на полшага, плечи выходят
     за голову и туловище и дают силуэт, узнаваемый издали. */
  ctx.save();
  ctx.translate(-R * 1.44, 0);
  ctx.scale(1.2, 1.2);
  const limb = (s) => {
    ctx.beginPath();
    ctx.moveTo(R * 1.34, s * R * 1.22);
    ctx.bezierCurveTo(R * 1.16, s * R * 0.98, R * 1.62, s * R * 0.62, R * 1.66, s * R * 0.12);
    ctx.lineTo(R * 1.66, 0);
  };
  const bow = (w, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of [-1, 1]) { limb(s); ctx.stroke(); }
  };
  bow(lw * 3.1, TH.outline);
  bow(lw * 1.9, BOW);
  bow(lw * 0.6, 'rgba(255,230,170,.55)');
  // оголовки на концах и резьба-листья у рукояти
  ctx.fillStyle = RED;
  for (const s of [-1, 1]) { circ(ctx, R * 1.34, s * R * 1.22, R * 0.1); ctx.fill(); ink(ctx, lw * 0.5); }
  for (const s of [-1, 1]) leaf(ctx, R * 1.5, s * R * 0.46, R * 0.11, R * 0.05, s * -0.9, LEAF, 0);
  // рукоять: кожаная обмотка с полосами
  ctx.fillStyle = LEATHER_DARK; rr(ctx, R * 1.54, -R * 0.24, R * 0.26, R * 0.48, 2); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.strokeStyle = LEATHER; ctx.lineWidth = lw * 0.5;
  for (const y of [-0.14, 0, 0.14]) { ctx.beginPath(); ctx.moveTo(R * 1.54, R * y); ctx.lineTo(R * 1.8, R * y + R * 0.05); ctx.stroke(); }
  // тетива, оттянутая к наложенной стреле
  ctx.strokeStyle = '#f2f2e6'; ctx.lineWidth = lw * 0.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(R * 1.34, -R * 1.22); ctx.lineTo(R * 0.78, 0); ctx.lineTo(R * 1.34, R * 1.22); ctx.stroke();
  // стрела: древко, оперение у тетивы и наконечник за рукоятью
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.9;
  ctx.beginPath(); ctx.moveTo(R * 0.8, 0); ctx.lineTo(R * 2.0, 0); ctx.stroke();
  ctx.strokeStyle = BOW; ctx.lineWidth = lw * 1.0;
  ctx.beginPath(); ctx.moveTo(R * 0.8, 0); ctx.lineTo(R * 2.0, 0); ctx.stroke();
  for (const [x, c] of [[0.84, RED], [0.98, FEATHER]]) {
    ctx.fillStyle = c;
    for (const sg of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(R * x, 0); ctx.lineTo(R * (x - 0.1), sg * R * 0.17); ctx.lineTo(R * (x + 0.2), sg * R * 0.1); ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = STEEL; ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.6;
  ctx.beginPath(); ctx.moveTo(R * 2.34, 0); ctx.lineTo(R * 1.98, -R * 0.15); ctx.lineTo(R * 2.06, 0); ctx.lineTo(R * 1.98, R * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/**
 * Стрела «Лесника» в полёте (оси — по курсу): тонкое древко с красным и
 * кремовым оперением, широкий стальной наконечник и зелёный отсвет. Рисуется
 * вместо болта Робина (render/shots.js), поэтому видно, что скин меняет
 * саму атаку; размер и попадание те же — b.r общий.
 */
export function drawArrowShot(ctx, b) {
  const len = b.r * 4.6;
  ctx.globalAlpha = 0.25; ctx.fillStyle = '#9cc45a';
  ctx.beginPath(); ctx.moveTo(-len * 1.5, 0); ctx.lineTo(-len * 0.4, -b.r * 0.5); ctx.lineTo(-len * 0.4, b.r * 0.5); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  ctx.strokeStyle = TH.outline; ctx.lineWidth = b.r * 0.55;
  ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.38, 0); ctx.stroke();
  ctx.strokeStyle = BOW; ctx.lineWidth = b.r * 0.3;
  ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.38, 0); ctx.stroke();
  // оперение: два пера разного цвета, одно за другим
  for (const [x, c] of [[-0.5, RED], [-0.34, FEATHER]]) {
    ctx.fillStyle = c; ctx.strokeStyle = TH.outline; ctx.lineWidth = 1.2;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(len * x, 0); ctx.lineTo(len * (x - 0.16), s * b.r * 0.72); ctx.lineTo(len * (x + 0.2), s * b.r * 0.5); ctx.lineTo(len * (x + 0.22), 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // широкий наконечник
  ctx.fillStyle = STEEL; ctx.strokeStyle = TH.outline; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(len * 0.72, 0); ctx.lineTo(len * 0.34, -b.r * 0.58); ctx.lineTo(len * 0.42, 0); ctx.lineTo(len * 0.34, b.r * 0.58); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = STEEL_DARK;
  ctx.beginPath(); ctx.moveTo(len * 0.72, 0); ctx.lineTo(len * 0.42, 0); ctx.lineTo(len * 0.34, b.r * 0.58); ctx.closePath(); ctx.fill();
}

/** Шлейф «Лесника»: листья, что кружатся за стрелой и тают; половина — осенние. */
export function leafTrail(ctx, b) {
  for (let i = 0; i < 7; i++) {
    const back = b.r * (1.8 + i * 1.5);
    if (back > b.traveled) break;
    const age = i / 7;
    const y = Math.sin(b.traveled * 0.08 + i * 2.2 + b.phase) * b.r * (0.5 + age * 0.9);
    ctx.globalAlpha = 0.95 * (1 - age);
    ctx.fillStyle = i % 3 === 0 ? AUTUMN : i % 2 ? '#9cc45a' : '#5f8f3a';
    ctx.beginPath(); ctx.ellipse(-back, y, b.r * 0.7, b.r * 0.34, b.traveled * 0.05 + i, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
