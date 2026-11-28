import { shade } from '@as/render/theme.js';
import { drawCatPortrait } from '@as/render/portrait-cat.js';
import { drawAmperePortrait } from '@as/render/portrait-ampere.js';
import { drawNilePortrait } from '@as/render/portrait-nile.js';
import { drawTrubikPortrait } from '@as/render/portrait-trubik.js';
import { drawFerryPortrait } from '@as/render/portrait-ferry.js';
import { drawMiraPortrait } from '@as/render/portrait-mira.js';
import { drawAlicePortrait } from '@as/render/portrait-alice.js';
import { drawSentinelPortrait } from '@as/render/portrait-sentinel.js';
import { drawGradPortrait } from '@as/render/portrait-grad.js';
import { drawHermitPortrait } from '@as/render/portrait-hermit.js';

/** Отдельная композиция для карточек: крупное лицо и простые силуэты
 * читаются в миниатюре лучше, чем увеличенная боевая модель с оружием. */
export function drawPortraitArt(ctx, hero) {
  /* Портреты-сцены живут в своих файлах: кот не бюст вовсе, а у Ампера
     бюст обвешан деталями. Как такие рисовать — docs/portraits.md. */
  if (hero.skin.eyes === 'cat') { drawCatPortrait(ctx, hero); return; }
  if (hero.id === 'damage') { drawAmperePortrait(ctx, hero); return; }
  if (hero.id === 'nile') { drawNilePortrait(ctx, hero); return; }
  if (hero.id === 'trubik') { drawTrubikPortrait(ctx, hero); return; }
  if (hero.id === 'ferry') { drawFerryPortrait(ctx, hero); return; }
  if (hero.id === 'mira') { drawMiraPortrait(ctx, hero); return; }
  if (hero.id === 'alice') { drawAlicePortrait(ctx, hero); return; }
  if (hero.id === 'sentinel') { drawSentinelPortrait(ctx, hero); return; }
  if (hero.id === 'artillery') { drawGradPortrait(ctx, hero); return; }
  if (hero.id === 'control') { drawHermitPortrait(ctx, hero); return; }
  const col = hero.color;
  const dark = shade(col, 0.48);
  const light = shade(col, 1.25);
  const outline = '#142438';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  function shape(color, draw, stroke = true) {
    ctx.beginPath();
    draw();
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = outline; ctx.stroke(); }
  }
  function poly(color, points, stroke = true) {
    shape(color, () => {
      ctx.moveTo(...points[0]);
      for (const p of points.slice(1)) ctx.lineTo(...p);
      ctx.closePath();
    }, stroke);
  }
  function oval(color, x, y, rx, ry, stroke = true) {
    shape(color, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), stroke);
  }
  function box(color, x, y, w, h, r = 5) {
    shape(color, () => ctx.roundRect(x, y, w, h, r));
  }
  function line(color, points, width = 3) {
    ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const p of points.slice(1)) ctx.lineTo(...p);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.lineWidth = 3;
  }

  // Общая рамка 160×160 оставляет макушке запас под значки карточки.
  if (hero.skin.acc === 'cape') {
    poly(dark, [[49, 95], [111, 95], [139, 164], [21, 164]]);
  }
  if (hero.skin.acc === 'backpack') box('#425468', 34, 91, 92, 56, 13);
  // рюкзак паломника шире плеч: из-за них он и должен торчать, как в бою
  if (hero.skin.acc === 'pilgrimPack') {
    box('#8a6440', 22, 86, 116, 66, 15);
    box('#6b4a2f', 22, 84, 116, 20, 10);
  }
  if (hero.skin.acc === 'capacitor') {
    box('#293d52', 27, 97, 31, 52, 7);
    box('#76ecff', 35, 110, 13, 24, 3);
    box('#fff36b', 36, 90, 11, 11, 3);
  }
  /* Цельная ряса Ауриса: белая целиком, без тёмных плеч формы.
     Бушлат Финна — по тому же правилу: в бою он синий, а не в цвет бойца,
     и портрет обязан обещать того, кто выйдет на арену. */
  const robe = hero.skin.body === 'robe';
  const coat = hero.skin.body === 'peacoat';
  shape(robe ? '#ddd8c2' : coat ? '#1a3350' : dark, () => {
    ctx.moveTo(25, 163); ctx.quadraticCurveTo(28, 112, 63, 110);
    ctx.lineTo(97, 110); ctx.quadraticCurveTo(135, 112, 138, 163);
    ctx.closePath();
  });
  poly(robe ? '#f4f1e3' : coat ? '#27476b' : col, [[55, 115], [80, 128], [105, 115], [115, 164], [44, 164]]);
  if (!robe && !coat) line(light, [[44, 133], [39, 153]], 5);
  if (coat) {
    // погоны и тельняшка в вырезе — те же две детали, что и у боевой модели
    poly('#f2efe6', [[63, 120], [80, 150], [97, 120], [92, 164], [68, 164]], false);
    for (let y = 126; y < 164; y += 11) line('#27476b', [[64, y], [96, y]], 5);
    box('#ffd23f', 26, 110, 32, 14, 6);
    box('#ffd23f', 102, 110, 32, 14, 6);
  }
  if (hero.id === 'tank') {
    box('#8b9caf', 22, 116, 32, 28, 10);
    box('#8b9caf', 108, 116, 32, 28, 10);
    line('#dce9ef', [[29, 123], [44, 123]]);
    line('#dce9ef', [[116, 123], [130, 123]]);
  }

  ctx.save();
  ctx.translate(80, 80);
  ctx.rotate(hero.id === 'assassin' ? -0.10 : hero.id === 'support' ? 0.08 : -0.045);
  if (hero.skin.hat === 'hood') {
    shape(dark, () => {
      /* Капюшон обнимает голову широкой дугой. Высокая макушка и длинный
         нижний клин делали силуэт похожим на вытянутый колпак. */
      ctx.moveTo(-43, 22);
      ctx.bezierCurveTo(-46, -21, -27, -41, 0, -44);
      ctx.bezierCurveTo(27, -41, 46, -21, 43, 22);
      ctx.quadraticCurveTo(24, 34, 0, 36);
      ctx.quadraticCurveTo(-24, 34, -43, 22);
      ctx.closePath();
    });
  }
  oval(col, 0, 5, 34, 35);
  oval(light, -14, -9, 12, 9, false);

  switch (hero.skin.eyes) {
    case 'goggles':
      line('#694d38', [[-34, 3], [34, 3]], 9);
      for (const x of [-16, 16]) {
        oval('#d8eef7', x, 3, 15, 14);
        oval('#4385a5', x + 3, 5, 7, 8, false);
        line('#ffffff', [[x - 6, -1], [x - 1, -6]], 4);
      }
      break;
    case 'mask':
      poly(outline, [[-33, -9], [0, -2], [33, -9], [29, 17], [-29, 17]]);
      poly('#eefaff', [[-25, -1], [-6, 4], [-10, 10], [-23, 9]], false);
      poly('#eefaff', [[6, 4], [25, -1], [23, 9], [10, 10]], false);
      break;
    case 'happy':
      for (const x of [-14, 14]) line(outline, [[x - 7, 5], [x, 0], [x + 7, 5]], 4);
      break;
    case 'captain':
      // глаза обычные, а брови седые: тёмные терялись под козырьком
      for (const x of [-14, 14]) {
        oval('#fff8eb', x, 4, 10, 10);
        oval(outline, x + 3, 5, 4, 6, false);
      }
      line('#f4f8fa', [[-26, -10], [-7, -4]], 5);
      line('#f4f8fa', [[7, -4], [26, -10]], 5);
      break;
    default:
      for (const x of [-14, 14]) {
        oval('#fff8eb', x, 4, 10, 10);
        oval(outline, x + 3, 5, 4, 6, false);
      }
      line(outline, [[-26, -10], [-7, -4]], 5);
      line(outline, [[7, -4], [26, -10]], 5);
  }
  if (robe) {
    oval('rgba(255,120,140,.45)', -22, 16, 6, 4, false);
    oval('rgba(255,120,140,.45)', 22, 16, 6, 4, false);
  }
  if (hero.id === 'assassin') poly(dark, [[-27, 19], [27, 19], [0, 38]]);
  else if (hero.skin.eyes === 'captain') {
    /* Борода занимает тот же слот, что у остальных рот: нижняя треть лица.
       Вниз она не доходит до плашки с именем — та съела бы клин целиком. */
    shape('#f4f8fa', () => {
      ctx.moveTo(-32, -6);
      ctx.quadraticCurveTo(-38, 24, -20, 40);
      ctx.quadraticCurveTo(-10, 47, 0, 47);
      ctx.quadraticCurveTo(10, 47, 20, 40);
      ctx.quadraticCurveTo(38, 24, 32, -6);
      ctx.quadraticCurveTo(26, 11, 17, 14);
      ctx.quadraticCurveTo(7, 15, 2, 22);
      ctx.lineTo(-2, 22);
      ctx.quadraticCurveTo(-7, 15, -17, 14);
      ctx.quadraticCurveTo(-26, 11, -32, -6);
      ctx.closePath();
    });
    box(outline, -7, 22, 14, 5, 2.5);
  } else line(outline, [[-8, 24], [2, 27], [12, 22]], 3);

  switch (hero.skin.hat) {
    case 'cap':
      shape(dark, () => {
        ctx.moveTo(-34, -15); ctx.bezierCurveTo(-39, -52, 30, -53, 34, -17); ctx.closePath();
      });
      poly(col, [[-37, -17], [25, -20], [48, -9], [1, -8]]);
      poly('#fff1b8', [[-2, -39], [-12, -25], [-4, -25], [-7, -16], [9, -31], [1, -31]], false);
      break;
    case 'helmet':
      shape('#94a7b8', () => {
        ctx.moveTo(-37, -12); ctx.bezierCurveTo(-43, -53, 39, -54, 37, -12); ctx.closePath();
      });
      box('#53677e', -40, -17, 80, 11, 4);
      box(hero.id === 'tank' ? col : '#ffc866', -6, -45, 12, 29, 4);
      line('#dce9ef', [[-29, -27], [-22, -35]], 4);
      break;
    case 'haloGlow':
    case 'halo':
      oval('#ffe187', 0, -45, 29, 8);
      oval('#4d6144', 0, -46, 20, 3, false);
      break;
    case 'captainCap':
      /* Тулья приплюснутая, а козырёк кончается выше бровей — ровно те же два
         правила, что и у боевой фуражки в render/captain.js. */
      shape('#27476b', () => {
        ctx.moveTo(-35, -20); ctx.bezierCurveTo(-40, -50, 40, -50, 35, -20); ctx.closePath();
      });
      box('#16283f', -37, -25, 74, 12, 5);
      poly('#16233a', [[-32, -21], [24, -24], [46, -14], [2, -13]]);
      line('#ffd23f', [[8, -16], [36, -14]], 2.5);
      oval('#ffd23f', 0, -19, 5, 5);
      oval('#8a6a12', 0, -19, 2, 2, false);
      break;
    case 'bandana':
      // та же бандана, что в бою: хвосты узла, купол до бровей, гогглы на лбу
      poly('#2a5a8a', [[-28, -14], [-52, -8], [-47, 8], [-30, -3]]);
      poly('#2a5a8a', [[-28, -20], [-47, -22], [-46, -8], [-30, -10]]);
      shape('#3a78b5', () => {
        ctx.moveTo(-34, -9); ctx.bezierCurveTo(-40, -48, 40, -48, 34, -9);
        ctx.quadraticCurveTo(0, -2, -34, -9); ctx.closePath();
      });
      oval('#2a5a8a', -31, -12, 7, 7);
      for (const [x, y] of [[-18, -13], [4, -12], [24, -14]]) oval('#a9d2f5', x, y, 3, 3, false);
      line('#694d38', [[-31, -24], [32, -27]], 6);
      for (const x of [-5, 16]) {
        oval('#cfe9ff', x, -26, 7, 7);
        line('#ffffff', [[x - 3, -28], [x - 1, -31]], 3);
      }
      line(outline, [[8, -35], [12, -50]], 4);
      oval('#ff6464', 13, -54, 7, 7);
      oval('#ffe0ca', 11, -56, 2, 2, false);
      break;
  }
  ctx.restore();

  // Эмблемы и аксессуары различают героев даже при одинаковом головном уборе.
  oval(outline, 81, 143, 12, 12);
  if (hero.id === 'support') {
    line('#a7ffba', [[81, 136], [81, 150]], 4);
    line('#a7ffba', [[74, 143], [88, 143]], 4);
  } else if (hero.id === 'tank') poly('#ffb7a0', [[74, 136], [88, 136], [86, 146], [81, 151], [76, 146]], false);
  else if (hero.id === 'assassin') poly('#c8b5ff', [[81, 134], [87, 148], [81, 145], [75, 148]], false);
  else if (hero.cls === 'Убийца') poly('#ffd9a8', [[81, 134], [87, 148], [81, 145], [75, 148]], false);
  else poly('#ffe8a3', [[83, 134], [74, 144], [81, 144], [78, 152], [88, 140], [81, 140]], false);
}
