import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Скин Сайласа «Жнец» (heroes/skins.js): рваный капюшон с костяными
 * шипами, чёрная ряса с рёбрами и цепным поясом, лохмотья за спиной и серп.
 * Размеры — в тех же локальных единицах, что drawHero (R = 16), и внутри тех
 * же контуров торса и головы: скин не меняет ни габарита, ни точки, откуда
 * вылетают кинжалы.
 *
 * Маска Сайласа остаётся: капюшон повторяет вырез базового, так что лицо
 * в нём — те же прорези на тёмном. Меняются силуэт края и цвета: чёрный
 * с зелёным свечением по кромке, которое потом подхватывает рой кинжалов
 * (render/flair.js, `reaper`).
 */

const ROBE = '#1c1f26';
const ROBE_DARK = '#101217';
const BONE = '#e8e4d0';
const SOUL = '#8dffc8';

/** Рваный низ: ломаная вдоль нижней кромки, зубья через равные шаги. */
function tatter(ctx, x0, x1, y, depth, n) {
  for (let i = 1; i <= n; i++) {
    const x = x0 + (x1 - x0) * (i / n);
    const mid = x0 + (x1 - x0) * ((i - 0.5) / n);
    ctx.lineTo(mid, y + (i % 2 ? depth : depth * 0.35));
    ctx.lineTo(x, y);
  }
}

/** Ряса: чёрное сукно, дуги рёбер на груди, цепной пояс и рваная кромка. */
export function drawReaperRobe(ctx, R, lw) {
  ctx.fillStyle = ROBE;
  ctx.beginPath();
  ctx.moveTo(-R * 0.72, R * 0.4);
  ctx.quadraticCurveTo(-R * 0.76, -R * 0.12, -R * 0.4, -R * 0.12);
  ctx.lineTo(R * 0.4, -R * 0.12);
  ctx.quadraticCurveTo(R * 0.76, -R * 0.12, R * 0.72, R * 0.4);
  ctx.lineTo(R * 0.72, R * 0.78);
  tatter(ctx, R * 0.72, -R * 0.72, R * 0.78, R * 0.2, 6);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // рёбра: три дуги вниз от ключиц
  ctx.strokeStyle = BONE; ctx.lineWidth = lw * 0.75; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const y = R * (0.0 + i * 0.17), w = R * (0.5 - i * 0.07);
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.quadraticCurveTo(0, y + R * 0.1, w, y); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, -R * 0.06); ctx.lineTo(0, R * 0.46); ctx.stroke();
  // цепь вокруг пояса
  ctx.fillStyle = ROBE_DARK; ctx.fillRect(-R * 0.72, R * 0.5, R * 1.44, R * 0.1);
  ctx.fillStyle = TH.metal;
  for (let i = -3; i <= 3; i++) { circ(ctx, i * R * 0.2, R * 0.55, R * 0.06); ctx.fill(); }
}

/**
 * Капюшон в тех же гранях, что базовый, но с зубчатой кромкой, тремя
 * костяными шипами над макушкой и зелёной подсветкой по краю выреза.
 */
export function drawReaperHood(ctx, r, lw) {
  ctx.fillStyle = shade(ROBE, 0.9);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.27);
  ctx.lineTo(r * 0.48, -r * 1.16);
  ctx.quadraticCurveTo(r * 0.94, -r * 0.91, r * 1.07, -r * 0.05);
  ctx.bezierCurveTo(r * 1.10, r * 0.25, r * 1.02, r * 0.51, r * 0.84, r * 0.67);
  ctx.lineTo(r * 0.78, r * 0.9); ctx.lineTo(r * 0.68, r * 0.62); ctx.lineTo(r * 0.62, r * 0.88); ctx.lineTo(r * 0.58, r * 0.56);
  ctx.lineTo(r * 0.69, r * 0.30);
  ctx.bezierCurveTo(r * 0.76, -r * 0.20, r * 0.51, -r * 0.58, 0, -r * 0.68);
  ctx.bezierCurveTo(-r * 0.51, -r * 0.58, -r * 0.76, -r * 0.20, -r * 0.69, r * 0.30);
  ctx.lineTo(-r * 0.58, r * 0.56); ctx.lineTo(-r * 0.62, r * 0.88); ctx.lineTo(-r * 0.68, r * 0.62); ctx.lineTo(-r * 0.78, r * 0.9);
  ctx.lineTo(-r * 0.84, r * 0.67);
  ctx.bezierCurveTo(-r * 1.02, r * 0.51, -r * 1.10, r * 0.25, -r * 1.07, -r * 0.05);
  ctx.quadraticCurveTo(-r * 0.94, -r * 0.91, -r * 0.48, -r * 1.16);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  // зелёное свечение по кромке выреза: из-под капюшона светится не лицо, а душа
  ctx.strokeStyle = SOUL; ctx.lineWidth = lw * 0.5; ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(r * 0.69, r * 0.30);
  ctx.bezierCurveTo(r * 0.76, -r * 0.20, r * 0.51, -r * 0.58, 0, -r * 0.68);
  ctx.bezierCurveTo(-r * 0.51, -r * 0.58, -r * 0.76, -r * 0.20, -r * 0.69, r * 0.30);
  ctx.stroke(); ctx.globalAlpha = 1;
  // костяные шипы
  ctx.fillStyle = BONE;
  for (const [x, h, w] of [[-0.3, 0.42, 0.12], [0, 0.55, 0.14], [0.3, 0.42, 0.12]]) {
    const by = -r * (1.2 - Math.abs(x) * 0.32);
    ctx.beginPath(); ctx.moveTo(x * r - w * r, by); ctx.lineTo(x * r, by - h * r); ctx.lineTo(x * r + w * r, by); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.6);
  }
}

/** Лохмотья за спиной: рваный плащ, внутри тёмно-зелёная подкладка. */
export function drawTatterCape(ctx, R, lw, t) {
  const w = Math.sin(t * 3) * 3;
  ctx.fillStyle = '#17352f';
  ctx.beginPath();
  ctx.moveTo(-R * 0.8, -R * 0.35); ctx.lineTo(R * 0.8, -R * 0.35);
  ctx.quadraticCurveTo(R * 0.6 + w, R * 0.8, R * 0.52 + w, R * 1.0);
  tatter(ctx, R * 0.52 + w, -R * 0.52 + w, R * 1.0, R * 0.26, 5);
  ctx.quadraticCurveTo(-R * 0.6 + w, R * 0.8, -R * 0.8, -R * 0.35);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = ROBE;
  ctx.beginPath();
  ctx.moveTo(-R * 0.62, -R * 0.35); ctx.lineTo(R * 0.62, -R * 0.35);
  ctx.quadraticCurveTo(R * 0.4 + w, R * 0.7, R * 0.3 + w, R * 0.86); ctx.lineTo(-R * 0.3 + w, R * 0.86);
  ctx.quadraticCurveTo(-R * 0.4 + w, R * 0.7, -R * 0.62, -R * 0.35);
  ctx.closePath(); ctx.fill();
}

/**
 * Коса вместо кинжала: короткое древко с костяным навершием, железная муфта
 * и клинок-полумесяц, загнутый вбок от древка, а не вперёд. Прежний «серп»
 * был плоским лезвием на палочке и читался недорисованным. Рука держит
 * древко у основания, клинок уходит вперёд-вбок за длину кинжала — рой
 * по-прежнему вылетает от кулака, а не от острия.
 */
export function drawSickle(ctx, r, lw) {
  // древко с обмоткой и костяным набалдашником
  ctx.fillStyle = '#4b3a2c'; rr(ctx, r * 0.02, -2.6, r * 1.05, 5.2, 2.4); ctx.fill(); ink(ctx, lw * 0.75);
  ctx.strokeStyle = '#2a1f17'; ctx.lineWidth = lw * 0.5;
  for (const x of [0.2, 0.34, 0.48]) { ctx.beginPath(); ctx.moveTo(r * x, -2.6); ctx.lineTo(r * x + 1.5, 2.6); ctx.stroke(); }
  ctx.fillStyle = BONE; circ(ctx, r * 0.02, 0, 3.6); ctx.fill(); ink(ctx, lw * 0.65);
  // муфта, в которую вставлен клинок
  ctx.fillStyle = '#5b6573'; rr(ctx, r * 0.98, -4.2, 4.6, 8.4, 2); ctx.fill(); ink(ctx, lw * 0.7);
  // клинок: широкий у основания, острый на конце, лезвие по внутренней дуге
  const blade = () => {
    ctx.beginPath();
    ctx.moveTo(r * 1.04, -3);
    ctx.bezierCurveTo(r * 1.62, -r * 0.02, r * 1.78, -r * 0.62, r * 1.5, -r * 1.12);
    ctx.bezierCurveTo(r * 1.5, -r * 0.62, r * 1.3, -r * 0.3, r * 1.04, 3);
    ctx.closePath();
  };
  blade(); ctx.fillStyle = '#dfe7f2'; ctx.fill(); ink(ctx, lw * 0.9);
  ctx.save(); blade(); ctx.clip();
  ctx.fillStyle = '#9fb0c4'; ctx.fillRect(r * 1.04, -r * 0.2, r * 0.9, r * 0.5);   // тень у основания
  ctx.restore();
  // зелёная душа вдоль лезвия и одна руна на плоскости
  ctx.strokeStyle = SOUL; ctx.lineWidth = lw * 0.55; ctx.globalAlpha = 0.85; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 1.34, -r * 0.22); ctx.bezierCurveTo(r * 1.5, -r * 0.5, r * 1.52, -r * 0.8, r * 1.46, -r * 1.02); ctx.stroke();
  ctx.fillStyle = SOUL; circ(ctx, r * 1.46, -r * 0.5, 1.5); ctx.fill();
  ctx.globalAlpha = 1;
}
