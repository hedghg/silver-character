import { kit, spark, O, TAU } from '@as/render/portrait-kit.js';

/**
 * Портрет Ампера — «громкий опыт». Из биографии: в мастерской он отвечал
 * за то, чтобы опыты громко заканчивались. Дым за спиной, копоть, съехавшая
 * бандана, треснувшее стекло очков, погнутая искрящая антенна, глаза-спирали
 * и улыбка без зуба. Выбран из набросков в mockups/volt-ampere-portraits.html.
 *
 * Композиция — обычный бюст в той же точке (80, 80), что и у остальных:
 * характер здесь в деталях, а не в позе, поэтому пропорции не разъезжаются.
 */
export function drawAmperePortrait(ctx, hero) {
  const col = hero.color;
  const k = kit(ctx, col);

  // дым клубами за спиной
  for (const [x, y, r, c] of [[30, 58, 24, '#8d97a3'], [132, 48, 26, '#8d97a3'], [52, 30, 20, '#b8c0c8'], [110, 22, 22, '#b8c0c8'], [82, 16, 18, '#cfd5da']]) {
    k.oval(c, x, y, r, r * 0.85);
  }

  // рюкзак и куртка — как у бюста
  k.box('#425468', 34, 91, 92, 56, 13);
  k.shape(k.dark, () => {
    ctx.moveTo(25, 163); ctx.quadraticCurveTo(28, 112, 63, 110);
    ctx.lineTo(97, 110); ctx.quadraticCurveTo(135, 112, 138, 163); ctx.closePath();
  });
  k.poly(col, [[55, 115], [80, 128], [105, 115], [115, 164], [44, 164]]);
  k.line(k.light, [[44, 133], [39, 153]], 5);
  k.oval('rgba(40,36,44,.45)', 60, 140, 10, 6, false, 0.4);
  k.oval('rgba(40,36,44,.45)', 108, 132, 8, 5, false, -0.3);
  k.oval(O, 81, 143, 12, 12);
  k.poly('#ffe8a3', [[83, 134], [74, 144], [81, 144], [78, 152], [88, 140], [81, 140]], false);

  k.save(80, 84, 0.1);
  k.oval(col, 0, 5, 34, 35);
  k.oval(k.light, -14, -9, 12, 9, false);
  for (const [x, y, rx, ry] of [[-18, 20, 9, 6], [16, -4, 7, 5], [22, 24, 6, 4]]) k.oval('rgba(40,36,44,.5)', x, y, rx, ry, false);
  // оглушённые глаза-спирали
  for (const x of [-14, 14]) {
    k.oval('#fff8eb', x, 4, 10, 10);
    ctx.beginPath();
    for (let a = 0; a < TAU * 2.2; a += 0.2) { const r = a * 1.1; ctx.lineTo(x + Math.cos(a) * r, 4 + Math.sin(a) * r); }
    ctx.strokeStyle = O; ctx.lineWidth = 1.8; ctx.stroke(); ctx.lineWidth = 3;
  }
  // улыбка с выбитым зубом
  k.shape('#ffffff', () => ctx.roundRect(-13, 20, 26, 9, 4), true, 2.5);
  k.box('#5a1f2c', 1, 20, 6, 6, 1, false);
  k.line(O, [[-5, 20], [-5, 29]], 1.6);
  bandana(k);
  goggles(k);
  antenna(k);
  k.restore();

  // кашляет колечками дыма
  k.oval('#cfd5da', 118, 116, 7, 5);
  k.oval('#cfd5da', 130, 106, 5, 4);
}

/** Та же бандана, что у бюста, но съехавшая набок. */
function bandana(k) {
  const { ctx } = k;
  k.save(0, 0, 0.32);
  k.poly('#2a5a8a', [[-28, -14], [-52, -8], [-47, 8], [-30, -3]]);
  k.poly('#2a5a8a', [[-28, -20], [-47, -22], [-46, -8], [-30, -10]]);
  k.shape('#3a78b5', () => {
    ctx.moveTo(-34, -9); ctx.bezierCurveTo(-40, -48, 40, -48, 34, -9);
    ctx.quadraticCurveTo(0, -2, -34, -9); ctx.closePath();
  });
  k.oval('#2a5a8a', -31, -12, 7, 7);
  for (const [x, y] of [[-18, -13], [4, -12], [24, -14]]) k.oval('#a9d2f5', x, y, 3, 3, false);
  k.restore();
}

/** Очки на лбу, правое стекло треснуло. */
function goggles(k) {
  k.line('#694d38', [[-31, -24], [32, -27]], 6);
  for (const x of [-5, 16]) {
    k.oval('#cfe9ff', x, -26, 7, 7);
    k.line('#ffffff', [[x - 3, -28], [x - 1, -31]], 3);
  }
  k.line(O, [[12, -32], [17, -26], [14, -22], [20, -20]], 1.6);
}

/** Антенна погнута зигзагом, шарик искрит. */
function antenna(k) {
  const pts = [[8, -35], [2, -44], [14, -50], [6, -58]];
  k.line(O, pts, 4);
  const [x, y] = pts[pts.length - 1];
  k.oval('#ff6464', x + 1, y - 4, 7, 7);
  k.oval('#ffe0ca', x - 1, y - 6, 2, 2, false);
  spark(k, x + 12, y - 12, 6);
  spark(k, x - 10, y - 14, 4);
}
