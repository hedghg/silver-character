import { shade } from '@as/render/theme.js';
import { kit, O, TAU } from '@as/render/portrait-kit.js';

/**
 * Портрет Коржика — «из-за борта». Единственный портрет не в позе бюста:
 * кот выглядывает из-за корабельного борта с коржиком в зубах. Выбран из трёх
 * набросков в mockups/korzhik-portraits.html (остальные два оставлены там).
 *
 * Рамка та же 160×160, что у `drawPortraitArt`, и нижняя треть нарочно занята
 * доской борта: в сетке её всё равно закрывает плашка с именем, и под плашку
 * уходит доска, а не лицо.
 */

const STRIPE = '#c4621c';
const MUZZLE = '#fff3e2';
const PINK = '#ffb3bf';
const NAVY = '#1f3556';

export function drawCatPortrait(ctx, hero) {
  const col = hero.color;
  const k = kit(ctx);

  // кончик хвоста над бортом — единственное, что выдаёт кота сбоку
  ctx.beginPath(); ctx.moveTo(14, 132); ctx.bezierCurveTo(8, 108, 22, 100, 12, 82);
  ctx.strokeStyle = O; ctx.lineWidth = 14; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.stroke();
  k.oval(STRIPE, 12, 82, 5.5, 5.5);

  // голова крупно и низко: уши прижаты, зрачки во весь глаз — охотник в засаде
  ctx.save(); ctx.translate(78, 98); ctx.scale(1.18, 1.18); ctx.rotate(-0.06);
  head(k, col);
  ctx.save(); ctx.translate(-2, -24); ctx.rotate(0.12); ctx.scale(0.9, 0.9);
  beskozyrka(k);
  ctx.restore();
  cookie(k, 11, 22, 9, 0.6);   // прикушен сбоку
  ctx.restore();

  /* Борт: доска, канат по верху и шляпки гвоздей. По горизонтали доска уезжает
     далеко за кадр 160×160 — карточка шире, чем высока (260×200 в сетке),
     кадр вписывается в неё по высоте, и доска ровно по ширине кадра
     обрывалась бы, не дойдя до края. Лишнее обрезает канва карточки. */
  const OUT = 200;
  k.shape('#8a5a33', () => ctx.roundRect(-OUT, 128, 160 + OUT * 2, 40, 6));
  k.shape('#b07a48', () => ctx.roundRect(-OUT, 128, 160 + OUT * 2, 9, 4), false);
  k.line('#6e4526', [[-OUT, 150], [160 + OUT, 148]], 2.5);
  for (const x of [22, 138]) k.oval('#3a2a20', x, 143, 2.6, 2.6, false);
  ctx.beginPath();
  for (let x = -OUT; x <= 160 + OUT; x += 12) { ctx.moveTo(x, 127); ctx.quadraticCurveTo(x + 6, 133, x + 12, 127); }
  ctx.strokeStyle = O; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#e8d2a0'; ctx.lineWidth = 3; ctx.stroke();

  // лапы вцепились в борт, когти поверх каната
  paw(k, col, 44, 126, -0.1);
  paw(k, col, 114, 124, 0.12);
}

/** Фигурный край — тот же, что у коржика в бою (render/cat.js). */
function scallop(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU;
    const m = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos(5 * a)), 0.55);
    const px = x + Math.cos(a + rot) * r * m, py = y + Math.sin(a + rot) * r * m;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function cookie(k, x, y, r, rot) {
  const { ctx } = k;
  scallop(ctx, x, y, r, rot); ctx.fillStyle = '#e39a3f'; ctx.fill();
  ctx.strokeStyle = O; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineWidth = 3;
  scallop(ctx, x, y, r * 0.78, rot); ctx.fillStyle = '#f2b75a'; ctx.fill();
  k.oval('rgba(255,255,255,.5)', x - r * 0.3, y - r * 0.32, r * 0.2, r * 0.1, false, -0.6);
  for (const [dx, dy] of [[0.2, 0.1], [-0.15, 0.3], [0.05, -0.2]]) k.oval('#b8692a', x + dx * r, y + dy * r, r * 0.07, r * 0.07, false);
}

/** Голова радиусом ~30: прижатые уши, полосатое «М» на лбу, круглые зрачки. */
function head(k, col) {
  for (const sx of [-1, 1]) {
    const b1 = [sx * 8, -22], tip = [sx * 46, -12], b2 = [sx * 29, 2];
    k.poly(col, [b1, tip, b2]);
    const cx = (b1[0] + tip[0] + b2[0]) / 3, cy = (b1[1] + tip[1] + b2[1]) / 3;
    const inn = (p) => [cx + (p[0] - cx) * 0.62, cy + (p[1] - cy) * 0.62];
    k.poly(PINK, [inn(b1), inn(tip), inn(b2)], false);
  }
  k.oval(col, 0, 6, 30, 31);
  k.oval(shade(col, 1.25), -12, -8, 10, 7, false, -0.4);
  for (const dx of [-7, 0, 7]) k.line(STRIPE, [[dx, -21], [dx * 0.75, -13]], 2.6);
  for (const sx of [-1, 1]) {
    k.line(STRIPE, [[sx * 29, 5], [sx * 22, 6]], 3);
    k.line(STRIPE, [[sx * 29, 11], [sx * 22, 12]], 3);
    const x = sx * 12, y = 4, r = 10.5;
    k.oval('#fff8eb', x, y, r, r);
    k.oval('#86cf45', x - 1, y + 1, r * 0.7, r * 0.7, false);
    k.oval(O, x - 1, y + 1, r * 0.46, r * 0.5, false);
    k.oval('#ffffff', x - 1 - r * 0.35, y + 1 - r * 0.35, r * 0.2, r * 0.2, false);
  }
  k.oval(MUZZLE, -6.5, 21, 8, 6.5, false);
  k.oval(MUZZLE, 6.5, 21, 8, 6.5, false);
  k.poly('#ff8fa3', [[-4, 14], [4, 14], [0, 19]], false);
  for (const sx of [-1, 1]) {
    k.line(O, [[sx * 13, 19], [sx * 37, 15]], 1.5);
    k.line(O, [[sx * 13, 23], [sx * 36, 26]], 1.5);
  }
}

/** Бескозырка, центр околыша в (0, 0); ленты свисают за правым ухом. */
function beskozyrka(k) {
  k.poly(NAVY, [[14, -2], [20, -2], [34, 24], [29, 20], [26, 26]]);
  k.poly(NAVY, [[22, -2], [28, -2], [46, 18], [41, 15], [38, 21]]);
  k.shape(NAVY, () => k.ctx.roundRect(-28, -5, 56, 12, 5));
  for (let i = -2; i <= 2; i++) k.oval('#ffd23f', i * 9, 1, 1.8, 1.8, false);
  k.oval('#f7f7f2', 0, -12, 36, 12);
  k.oval('#dfe4e8', 4, -10, 18, 5, false);
  k.oval(NAVY, 4, -11, 2.5, 2.5, false);
}

/** Лапа сверху: когти вниз поверх каната, пальцы и полоска. */
function paw(k, col, x, y, rot) {
  const { ctx } = k;
  const rx = 15, ry = 10;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  for (const px of [-0.5, -0.17, 0.17, 0.5]) {
    k.poly('#fdfaf0', [[px * rx - 2.6, ry * 0.7], [px * rx + 2.6, ry * 0.7], [px * rx + px * 3, ry + 8]], true, 2);
  }
  k.oval(col, 0, 0, rx, ry);
  for (const px of [-0.3, 0, 0.3]) k.line(O, [[px * rx, ry * 0.35], [px * rx, ry * 0.95]], 2);
  k.line(STRIPE, [[-rx * 0.5, -ry * 0.45], [-rx * 0.05, -ry * 0.6]], 3);
  ctx.restore();
}
