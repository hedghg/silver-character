import { TH, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Облик Робина (heroes/sentinel.js): дозорный Королевской стражи — стальной
 * шлем-сале, синий табард с золотой короной, плащ с вынесенной за спину
 * подзорной трубой и арбалет. Размеры — в тех же локальных единицах, что
 * drawHero (R = 16), и внутри тех же контуров торса и головы: габарита и точки,
 * откуда вылетает болт, это не меняет.
 *
 * Синее у Робина — табард и плюмаж, а не лицо: кожа естественного тона, шлем
 * стальной. Опознаётся он по шлему с широким задним полем и арбалету, а
 * не по цвету — как Бран по медвежьей шапке.
 */

const TABARD = '#3d5fc4';
const TABARD_DARK = '#27407f';
const STEEL = '#aab6c6';
const STEEL_DARK = '#6b7a90';
const GOLD = '#f0c04a';
const GOLD_DARK = '#94701a';
const WOOD = '#8a5a34';
const WOOD_DARK = '#5a3a22';
const CLOAK = '#2c3b66';
const CLOAK_DARK = '#1c2748';
const BOLT_LIGHT = '#cfe0ff';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Табард поверх кольчуги: синий, с золотой короной на груди и стальными наплечниками. */
export function drawGuardTabard(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = STEEL_DARK; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  // табард: синяя полоса по груди и подолу, кольчужные рукава по бокам остаются видны
  ctx.fillStyle = TABARD;
  ctx.beginPath();
  ctx.moveTo(-R * 0.46, -R * 0.14); ctx.lineTo(R * 0.46, -R * 0.14);
  ctx.lineTo(R * 0.52, R); ctx.lineTo(-R * 0.52, R); ctx.closePath(); ctx.fill();
  ctx.fillStyle = TABARD_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);
  // кожаный пояс с золотой пряжкой со стороны взгляда
  ctx.fillStyle = WOOD_DARK; ctx.fillRect(-R, R * 0.44, R * 2, R * 0.1);
  ctx.fillStyle = GOLD; rr(ctx, face * R * 0.1 - R * 0.1, R * 0.4, R * 0.2, R * 0.18, 2); ctx.fill();
  // корона на груди: три зубца над основанием
  const cy = R * 0.12;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(-R * 0.2, cy + R * 0.14); ctx.lineTo(-R * 0.22, cy - R * 0.1); ctx.lineTo(-R * 0.09, cy + R * 0.02);
  ctx.lineTo(0, cy - R * 0.14); ctx.lineTo(R * 0.09, cy + R * 0.02); ctx.lineTo(R * 0.22, cy - R * 0.1);
  ctx.lineTo(R * 0.2, cy + R * 0.14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = GOLD_DARK; ctx.fillRect(-R * 0.2, cy + R * 0.08, R * 0.4, R * 0.06);
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // стальные наплечники — полукруглые чаши на плечах
  for (const s of [-1, 1]) {
    ctx.fillStyle = STEEL;
    ctx.beginPath(); ctx.ellipse(s * R * 0.64, -R * 0.02, R * 0.2, R * 0.16, 0, Math.PI, TAU); ctx.fill();
    ctx.fillRect(s * R * 0.64 - R * 0.2, -R * 0.02, R * 0.4, R * 0.05);
    ctx.beginPath(); ctx.ellipse(s * R * 0.64, -R * 0.02, R * 0.2, R * 0.16, 0, Math.PI, TAU); ink(ctx, lw * 0.6);
  }
}

/**
 * Сале: стальной купол с широким полем сзади, лицо открыто целиком. Поле
 * отогнуто назад — в игровой проекции «голова сверху» оно читается как
 * козырёк за затылком, а не как шляпа. Плюмаж — синий, сбоку.
 */
export function drawSallet(ctx, r, lw) {
  const top = -r;
  const dome = () => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, top + r * 0.62);
    ctx.quadraticCurveTo(-r * 1.0, top - r * 0.5, 0, top - r * 0.62);
    ctx.quadraticCurveTo(r * 1.0, top - r * 0.5, r * 0.98, top + r * 0.62);
    ctx.quadraticCurveTo(0, top + r * 0.26, -r * 0.98, top + r * 0.62);
    ctx.closePath();
  };
  ctx.fillStyle = STEEL; dome(); ctx.fill(); ink(ctx, lw);
  ctx.save(); dome(); ctx.clip();
  // выпуклый гребень и блик — иначе купол читается плоским пятном
  ctx.fillStyle = STEEL_DARK; ctx.fillRect(-r * 0.07, top - r * 0.7, r * 0.14, r * 1.1);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(-r * 0.4, top - r * 0.1, r * 0.2, r * 0.36, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
  // широкое задне-боковое поле: полоса под куполом, шире головы
  ctx.fillStyle = STEEL_DARK;
  ctx.beginPath();
  ctx.moveTo(-r * 1.12, top + r * 0.6); ctx.quadraticCurveTo(0, top + r * 0.18, r * 1.12, top + r * 0.6);
  ctx.lineTo(r * 1.04, top + r * 0.76); ctx.quadraticCurveTo(0, top + r * 0.36, -r * 1.04, top + r * 0.76);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.8);
  // заклёпки по ободу
  ctx.fillStyle = GOLD;
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) { circ(ctx, r * x, top + r * (0.5 - Math.abs(x) * 0.12), 1.1); ctx.fill(); }
  // синий плюмаж сбоку
  ctx.fillStyle = TABARD;
  ctx.beginPath();
  ctx.moveTo(r * 0.5, top - r * 0.46); ctx.quadraticCurveTo(r * 1.1, top - r * 0.95, r * 1.12, top - r * 0.2);
  ctx.quadraticCurveTo(r * 0.8, top - r * 0.5, r * 0.5, top - r * 0.3); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
}

/**
 * Плащ за спиной: тёмно-синее сукно и подзорная труба, пристёгнутая
 * по диагонали. Труба — главный опознавательный предмет дозорного: он
 * ею смотрит, а не целится.
 */
export function drawWatchCloak(ctx, R, lw, t) {
  ctx.save();
  ctx.translate(-R * 0.55, 0);
  const sway = Math.sin(t * 3) * 0.8;
  ctx.fillStyle = CLOAK;
  ctx.beginPath();
  ctx.moveTo(R * 0.1, -R * 0.24);
  ctx.quadraticCurveTo(-R * 0.6, -R * 0.1, -R * 0.55 + sway, R * 0.92);
  ctx.lineTo(R * 0.2, R * 0.8); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = CLOAK_DARK;
  ctx.beginPath(); ctx.moveTo(-R * 0.55 + sway, R * 0.92); ctx.lineTo(R * 0.2, R * 0.8); ctx.lineTo(R * 0.2, R * 0.62); ctx.lineTo(-R * 0.48 + sway, R * 0.74);
  ctx.closePath(); ctx.fill();
  // подзорная труба: три латунных колена, раструб вверх
  ctx.save();
  ctx.rotate(-0.55);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === 1 ? GOLD : GOLD_DARK;
    rr(ctx, -R * 0.22 + i * R * 0.19, -R * 0.78, R * 0.15, R * (0.18 + i * 0.04), 2); ctx.fill(); ink(ctx, lw * 0.5);
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Арбалет в осях прицела (острие вдоль +x): приклад у корпуса, ложе с
 * жёлобом, широкий стальной лук с оковкой и стремя впереди, натянутая
 * тетива, спусковая скоба и тяжёлый болт на жёлобе.
 * Болт на месте всегда: заряжен ли арбалет, показывает счётчик патронов,
 * а не картинка (рисовать болт по патронам значило бы печь оружие под
 * каждое число).
 */
export function drawCrossbow(ctx, R, lw) {
  // приклад: к корпусу, чуть вниз
  ctx.fillStyle = WOOD_DARK;
  ctx.beginPath();
  ctx.moveTo(-R * 0.1, -R * 0.2); ctx.lineTo(R * 0.55, -R * 0.2); ctx.lineTo(R * 0.55, R * 0.2); ctx.lineTo(-R * 0.1, R * 0.34);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // ложе
  ctx.fillStyle = WOOD;
  ctx.beginPath();
  ctx.moveTo(R * 0.5, -R * 0.2); ctx.lineTo(R * 1.95, -R * 0.14); ctx.lineTo(R * 1.95, R * 0.14); ctx.lineTo(R * 0.5, R * 0.22);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // жёлоб: тёмная полоса по оси, по ней идут болты
  ctx.fillStyle = WOOD_DARK; ctx.fillRect(R * 0.55, -R * 0.045, R * 1.38, R * 0.09);
  // лук: толстая стальная дуга с латунными оковками и жилой в середине
  const limb = (w) => { ctx.beginPath(); ctx.moveTo(R * 1.12, -R * 1.0); ctx.quadraticCurveTo(R * 1.7, -R * 0.05, R * 1.12, R * 1.0); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); };
  ctx.strokeStyle = TH.outline; limb(lw * 3.4);
  ctx.strokeStyle = STEEL_DARK; limb(lw * 2.2);
  ctx.strokeStyle = STEEL; ctx.globalAlpha = 0.7; limb(lw * 0.8); ctx.globalAlpha = 1;
  ctx.fillStyle = GOLD;
  for (const y of [-0.5, 0.5]) { rr(ctx, R * 1.5 - R * 0.07, R * y - R * 0.07, R * 0.17, R * 0.14, 2); ctx.fill(); ink(ctx, lw * 0.5); }
  // концы лука с зацепами для тетивы
  ctx.fillStyle = GOLD_DARK;
  for (const s of [-1, 1]) { circ(ctx, R * 1.12, s * R * 1.0, R * 0.11); ctx.fill(); ink(ctx, lw * 0.5); }
  // стремя впереди: кольцо, в которое ставят ногу при натяжке
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.5;
  ctx.beginPath(); ctx.ellipse(R * 1.98, 0, R * 0.2, R * 0.16, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = STEEL; ctx.lineWidth = lw * 0.8; ctx.stroke();
  // тетива, оттянутая к ореху
  ctx.strokeStyle = '#efe6cf'; ctx.lineWidth = lw * 0.7;
  ctx.beginPath(); ctx.moveTo(R * 1.12, -R * 1.0); ctx.lineTo(R * 0.85, 0); ctx.lineTo(R * 1.12, R * 1.0); ctx.stroke();
  // тяжёлый болт на жёлобе: толстое древко, стальное жало и перья
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 2.2;
  ctx.beginPath(); ctx.moveTo(R * 0.86, 0); ctx.lineTo(R * 1.9, 0); ctx.stroke();
  ctx.strokeStyle = WOOD_DARK; ctx.lineWidth = lw * 1.3;
  ctx.beginPath(); ctx.moveTo(R * 0.86, 0); ctx.lineTo(R * 1.9, 0); ctx.stroke();
  ctx.fillStyle = TABARD;
  for (const sg of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(R * 0.9, 0); ctx.lineTo(R * 0.8, sg * R * 0.14); ctx.lineTo(R * 1.08, sg * R * 0.1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = BOLT_LIGHT;
  ctx.beginPath(); ctx.moveTo(R * 2.25, 0); ctx.lineTo(R * 1.88, -R * 0.16); ctx.lineTo(R * 1.88, R * 0.16); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  // орех и спусковая скоба с латунной накладкой
  ctx.fillStyle = GOLD; rr(ctx, R * 0.62, -R * 0.14, R * 0.22, R * 0.34, 2); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.9;
  ctx.beginPath(); ctx.moveTo(R * 0.6, R * 0.22); ctx.quadraticCurveTo(R * 0.72, R * 0.5, R * 0.9, R * 0.22); ctx.stroke();
}

/** Болт в полёте (оси — по курсу): оперение, древко и стальное жало, за ним бледный след. */
export function drawBoltShot(ctx, b) {
  const len = b.r * 4.4;
  ctx.globalAlpha = 0.22; ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.moveTo(-len * 1.6, 0); ctx.lineTo(-len * 0.5, -b.r * 0.35); ctx.lineTo(-len * 0.5, b.r * 0.35); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = TH.outline; ctx.lineWidth = b.r * 0.62; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.35, 0); ctx.stroke();
  ctx.strokeStyle = WOOD_DARK; ctx.lineWidth = b.r * 0.4;
  ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.35, 0); ctx.stroke();
  ctx.fillStyle = TABARD;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(-len * 0.72, s * b.r * 0.7); ctx.lineTo(-len * 0.3, s * b.r * 0.4); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = BOLT_LIGHT; ctx.strokeStyle = TH.outline; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(len * 0.62, 0); ctx.lineTo(len * 0.3, -b.r * 0.5); ctx.lineTo(len * 0.3, b.r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
}

/**
 * Засечка над помеченным: прицельное кольцо с четырьмя засечками вокруг
 * бойца, вращается медленно. Последние секунды мигает — метка вот-вот
 * сойдёт, и ставить на неё уже нельзя. Видно всем одинаково, и помеченному
 * тоже: он должен знать, что на нём бонус. Рисуется в осях бойца.
 */
export function drawMark(ctx, R, markT, t) {
  const fade = markT < 0.9 ? (Math.sin(t * 22) > 0 ? 1 : 0.35) : 1;
  ctx.save();
  ctx.globalAlpha *= 0.9 * fade;
  ctx.translate(0, R * 0.3);
  ctx.rotate(t * 0.9);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? '#9fc0ff' : TH.outline;
    ctx.lineWidth = pass ? 2.2 : 4.2;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.5, 0, TAU); ctx.setLineDash([R * 0.9, R * 0.5]); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 1.3, Math.sin(a) * R * 1.3); ctx.lineTo(Math.cos(a) * R * 1.85, Math.sin(a) * R * 1.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}
