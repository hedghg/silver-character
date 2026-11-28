/**
 * Иконки интерфейса. Рисуются кодом, как и всё остальное в игре: эмодзи
 * выглядят по-разному в каждой системе и не подчиняются палитре, а эти
 * подчиняются — тот же тёмный контур и та же толщина, что у бойцов и тайлов.
 *
 * Каждая иконка описана в квадрате 100×100 и масштабируется под нужный размер.
 */

import { svgOf, svgUrl } from '@as/ui/vector.js';

const INK = '#0b1a26';

function ink(ctx, lw = 9) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Путь-многоугольник по списку точек. */
function poly(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** Заливка с обводкой — основной приём: сначала цвет, потом тёмный контур. */
function shape(ctx, fill, lw = 9) {
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, lw);
}

export const ICONS = {
  /* Стрелки баффа и нёрфа для новостей: плотные, с обводкой, зелёная вверх
     и красная вниз. Цвет закреплён за направлением, а не за темой. */
  up(ctx) {
    poly(ctx, [[50, 10], [88, 52], [64, 52], [64, 90], [36, 90], [36, 52], [12, 52]]);
    shape(ctx, '#3fd66b', 8);
  },
  down(ctx) {
    poly(ctx, [[50, 90], [88, 48], [64, 48], [64, 10], [36, 10], [36, 48], [12, 48]]);
    shape(ctx, '#ff4d4d', 8);
  },
  trophy(ctx) {
    poly(ctx, [[27, 17], [73, 17], [68, 53], [55, 65], [55, 79], [72, 79], [72, 89], [28, 89], [28, 79], [45, 79], [45, 65], [32, 53]]);
    shape(ctx, '#ffd23f', 7);
    for (const x of [12, 73]) {
      ctx.beginPath(); ctx.rect(x, 23, 15, 27); ink(ctx, 7);
    }
  },
  pass(ctx) {
    poly(ctx, [[10, 20], [90, 20], [90, 80], [10, 80]]); shape(ctx, '#ffd23f', 7);
    ctx.save(); ctx.translate(15, 15); ctx.scale(.65, .65); ICONS.brawlers(ctx, '#fff3b0'); ctx.restore();
    ctx.fillStyle = INK; ctx.fillRect(73, 30, 6, 12); ctx.fillRect(73, 52, 6, 18);
  },
  map(ctx) {
    poly(ctx, [[10, 24], [35, 12], [65, 25], [90, 14], [90, 77], [65, 89], [35, 76], [10, 88]]); shape(ctx, '#81d9cf', 7);
    poly(ctx, [[35, 12], [35, 76]], false); ink(ctx, 5);
    poly(ctx, [[65, 25], [65, 89]], false); ink(ctx, 5);
    poly(ctx, [[42, 62], [74, 27], [85, 38], [53, 73], [39, 77]]); shape(ctx, '#ffd23f', 5);
  },
  news(ctx) {
    ctx.beginPath(); ctx.rect(16, 14, 68, 74); shape(ctx, '#d6ecff', 7);
    ctx.fillStyle = '#3a9ce0'; ctx.fillRect(27, 27, 22, 23);
    for (const y of [29, 43, 61, 74]) {
      poly(ctx, [[y < 50 ? 58 : 28, y], [73, y]], false); ink(ctx, 5);
    }
  },
  /* --- навигация --- */
  back(ctx, c) {
    poly(ctx, [[64, 18], [30, 50], [64, 82]], false);
    ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 12; ctx.stroke();
  },
  home(ctx, c) {
    poly(ctx, [[50, 14], [88, 48], [78, 48], [78, 86], [22, 86], [22, 48], [12, 48]]);
    shape(ctx, c);
    ctx.fillStyle = INK;
    ctx.fillRect(41, 60, 18, 26);
  },
  menu(ctx, c) {
    for (const y of [25, 50, 75]) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(82, y);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = c;
      ctx.lineWidth = 9;
      ctx.stroke();
    }
  },

  /* --- разделы --- */
  brawlers(ctx, c) {
    // маска-череп: раздел про бойцов
    ctx.beginPath();
    ctx.moveTo(20, 46);
    ctx.bezierCurveTo(20, 16, 80, 16, 80, 46);
    ctx.bezierCurveTo(80, 66, 70, 70, 68, 78);
    ctx.lineTo(32, 78);
    ctx.bezierCurveTo(30, 70, 20, 66, 20, 46);
    ctx.closePath();
    shape(ctx, c);
    ctx.fillStyle = INK;
    circle(ctx, 37, 48, 9); ctx.fill();
    circle(ctx, 63, 48, 9); ctx.fill();
    ctx.fillRect(45, 62, 10, 10);
  },
  controls(ctx, c) {
    ctx.beginPath();
    ctx.moveTo(26, 34);
    ctx.lineTo(74, 34);
    ctx.bezierCurveTo(92, 34, 96, 74, 78, 74);
    ctx.bezierCurveTo(68, 74, 66, 62, 56, 62);
    ctx.lineTo(44, 62);
    ctx.bezierCurveTo(34, 62, 32, 74, 22, 74);
    ctx.bezierCurveTo(4, 74, 8, 34, 26, 34);
    ctx.closePath();
    shape(ctx, c);
    ctx.fillStyle = INK;
    ctx.fillRect(24, 44, 20, 7);
    ctx.fillRect(30, 38, 7, 20);
    circle(ctx, 70, 44, 5); ctx.fill();
    circle(ctx, 78, 52, 5); ctx.fill();
  },
  settings(ctx, c) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = a + Math.PI / 16;
      const d = a + Math.PI / 8 - Math.PI / 16;
      ctx.lineTo(50 + Math.cos(a - 0.16) * 32, 50 + Math.sin(a - 0.16) * 32);
      ctx.lineTo(50 + Math.cos(b) * 44, 50 + Math.sin(b) * 44);
      ctx.lineTo(50 + Math.cos(d) * 44, 50 + Math.sin(d) * 44);
      ctx.lineTo(50 + Math.cos(d + 0.16) * 32, 50 + Math.sin(d + 0.16) * 32);
    }
    ctx.closePath();
    shape(ctx, c, 8);
    circle(ctx, 50, 50, 14);
    ctx.fillStyle = INK; ctx.fill();
  },
  /* Сложенная втрое карта: прямоугольник со сгибами и точкой-меткой. Ровно
     то же, что игрок видит в превью арены, только в трёх линиях. */
  map(ctx, c) {
    poly(ctx, [[12, 26], [37, 14], [63, 26], [88, 14], [88, 74], [63, 86], [37, 74], [12, 86]]);
    shape(ctx, c);
    poly(ctx, [[37, 14], [37, 74]], false); ink(ctx, 7);
    poly(ctx, [[63, 26], [63, 86]], false); ink(ctx, 7);
  },
  target(ctx, c) {
    circle(ctx, 50, 50, 36); shape(ctx, c);
    circle(ctx, 50, 50, 20); ctx.fillStyle = '#fff'; ctx.fill(); ink(ctx, 7);
    circle(ctx, 50, 50, 8); ctx.fillStyle = INK; ctx.fill();
  },

  /* --- режимы --- */
  gem(ctx, c) {
    poly(ctx, [[50, 12], [84, 38], [70, 84], [30, 84], [16, 38]]);
    shape(ctx, c);
    ctx.globalAlpha = 0.45;
    poly(ctx, [[50, 12], [66, 40], [50, 84], [34, 40]]);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.globalAlpha = 1;
  },
  skull(ctx, c) {
    ICONS.brawlers(ctx, c);
  },
  /* Командный бой: тройка против тройки. Два цвета команд, а не череп —
     череп в профиле уже означает одиночное Столкновение, и победы
     «3 на 3» рядом с ним читались бы как то же самое. */
  versus(ctx) {
    for (const [y, fill] of [[14, '#ef5350'], [56, '#3a9ce0']]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.roundRect(10 + i * 28, y, 24, 30, 6);
        shape(ctx, fill, 7);
      }
    }
  },
  ball(ctx, c) {
    circle(ctx, 50, 50, 36); shape(ctx, '#f4f7f8', 8);
    circle(ctx, 50, 50, 10); ctx.fillStyle = c || INK; ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 - Math.PI / 2;
      circle(ctx, 50 + Math.cos(a) * 23, 50 + Math.sin(a) * 23, 7);
      ctx.fillStyle = INK; ctx.fill();
    }
  },
  hotzone(ctx, c) {
    circle(ctx, 50, 50, 38); shape(ctx, c, 8);
    circle(ctx, 50, 50, 24); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
    circle(ctx, 50, 50, 10); ctx.fillStyle = '#ffffff'; ctx.fill();
  },
  pawn(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.roundRect(20, 80, 60, 13, 6); ctx.fill(); ink(ctx, 7);
    ctx.beginPath();
    ctx.moveTo(27, 81); ctx.quadraticCurveTo(36, 58, 41, 48); ctx.lineTo(59, 48);
    ctx.quadraticCurveTo(64, 58, 73, 81); ctx.closePath(); ctx.fill(); ink(ctx, 7);
    ctx.beginPath(); ctx.roundRect(33, 40, 34, 11, 5); ctx.fill(); ink(ctx, 6);
    circle(ctx, 50, 27, 16); ctx.fill(); ink(ctx, 7);
  },
  safe(ctx, c) {
    ctx.beginPath();
    ctx.arc(50, 39, 21, Math.PI, 0);
    ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath();
    ctx.arc(50, 39, 21, Math.PI, 0);
    ctx.lineWidth = 7; ctx.strokeStyle = c; ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.roundRect(16, 36, 68, 49, 10); ctx.fill(); ink(ctx, 8);
    circle(ctx, 50, 59, 11); ctx.fillStyle = '#ffffff'; ctx.fill(); ink(ctx, 5);
    ctx.fillStyle = INK; ctx.fillRect(47, 58, 6, 15);
  },

  /* --- валюта --- */
  coin(ctx) {
    circle(ctx, 50, 50, 38); shape(ctx, '#ffc93c');
    circle(ctx, 50, 50, 27); ctx.fillStyle = '#ffe27a'; ctx.fill(); ink(ctx, 6);
    // звезду рисуем путём, а не текстом: шрифтовой глиф в каждой системе свой
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 8 : 19;
      ctx.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#c98a10'; ctx.fill();
  },
  power(ctx) {
    circle(ctx, 50, 50, 38); shape(ctx, '#ff5ea8');
    poly(ctx, [[56, 20], [32, 54], [46, 54], [42, 80], [68, 44], [52, 44]]);
    shape(ctx, '#fff6b0', 6);
  },
  /* Огонь серии побед: внешнее пламя и светлое ядро, как у всех иконок —
     заливка и общий контур. */
  fire(ctx) {
    ctx.beginPath();
    ctx.moveTo(50, 90);
    ctx.bezierCurveTo(24, 90, 14, 70, 20, 52);
    ctx.bezierCurveTo(24, 40, 32, 36, 34, 22);
    ctx.bezierCurveTo(44, 30, 46, 40, 44, 48);
    ctx.bezierCurveTo(52, 38, 56, 22, 52, 8);
    ctx.bezierCurveTo(72, 20, 86, 44, 82, 64);
    ctx.bezierCurveTo(80, 80, 68, 90, 50, 90);
    ctx.closePath();
    shape(ctx, '#ff7a1f', 8);
    ctx.beginPath();
    ctx.moveTo(50, 82);
    ctx.bezierCurveTo(38, 82, 34, 72, 38, 62);
    ctx.bezierCurveTo(42, 56, 48, 54, 50, 44);
    ctx.bezierCurveTo(60, 52, 66, 62, 64, 70);
    ctx.bezierCurveTo(62, 78, 56, 82, 50, 82);
    ctx.closePath();
    ctx.fillStyle = '#ffe066';
    ctx.fill();
  },
  /* Гем — зелёный, а не синий кристалл режима: валюта не должна путаться
     с тем, что собирают в Захвате кристаллов. */
  gems(ctx) {
    poly(ctx, [[30, 16], [70, 16], [88, 40], [50, 88], [12, 40]]);
    shape(ctx, '#3fd66b', 8);
    poly(ctx, [[30, 16], [40, 40], [50, 16], [60, 40], [70, 16]], false);
    ink(ctx, 5);
    poly(ctx, [[12, 40], [88, 40]], false); ink(ctx, 5);
    poly(ctx, [[40, 40], [50, 88], [60, 40]], false); ink(ctx, 5);
    ctx.globalAlpha = 0.5;
    poly(ctx, [[33, 20], [40, 37], [18, 37]]);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.globalAlpha = 1;
  },
  /* Опыт пасса — жетон с буквами, нарисованными отрезками: шрифтовой текст
     на канвасе в каждой системе свой. */
  xp(ctx) {
    ctx.beginPath(); ctx.roundRect(10, 20, 80, 60, 12); shape(ctx, '#e9eef5', 8);
    ctx.beginPath();
    ctx.moveTo(22, 36); ctx.lineTo(44, 64); ctx.moveTo(44, 36); ctx.lineTo(22, 64);
    ctx.moveTo(54, 64); ctx.lineTo(54, 36); ctx.lineTo(68, 36);
    ctx.quadraticCurveTo(80, 36, 80, 45); ctx.quadraticCurveTo(80, 54, 68, 54); ctx.lineTo(54, 54);
    ink(ctx, 8);
  },
  /* Удвоитель — жетон опыта с плашкой «×2». */
  doubler(ctx) {
    ctx.beginPath(); ctx.roundRect(8, 26, 70, 52, 10); shape(ctx, '#e9eef5', 7);
    ctx.beginPath();
    ctx.moveTo(20, 40); ctx.lineTo(38, 64); ctx.moveTo(38, 40); ctx.lineTo(20, 64);
    ink(ctx, 7);
    circle(ctx, 68, 32, 24); shape(ctx, '#ff5ea8', 7);
    ctx.beginPath();
    ctx.moveTo(58, 24); ctx.quadraticCurveTo(68, 14, 76, 22); ctx.quadraticCurveTo(80, 30, 58, 42); ctx.lineTo(78, 42);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  },

  /* Ящик — сундук с крышкой и замком. Цвет не берётся из `c`: у иконок-кнопок
     он белый, а белый сундук на белом значке пропал бы. */
  box(ctx) {
    ctx.beginPath(); ctx.roundRect(14, 42, 72, 44, 8); shape(ctx, '#a05cff', 8);
    ctx.beginPath(); ctx.roundRect(10, 22, 80, 26, 10); shape(ctx, '#c79bff', 8);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.rect(42, 22, 16, 64); ctx.fill(); ink(ctx, 5);
    ctx.beginPath(); ctx.roundRect(38, 40, 24, 22, 5); shape(ctx, '#ffd23f', 6);
    circle(ctx, 50, 51, 4); ctx.fillStyle = INK; ctx.fill();
  },

  /* --- итог матча: убийства, смерти, урон --- */
  /* Убийство — револьвер, а не череп: череп рядом означает смерти, и два
     черепа в одной строке спорили бы, какой из них чей. */
  takedown(ctx) {
    ctx.beginPath(); ctx.roundRect(30, 26, 60, 20, 6); shape(ctx, '#9fdcf0', 7);
    ctx.beginPath(); ctx.roundRect(24, 20, 26, 34, 8); shape(ctx, '#7cc4e0', 7);
    poly(ctx, [[26, 44], [48, 44], [40, 86], [14, 80]]); shape(ctx, '#a0582c', 7);
    ctx.beginPath(); ctx.arc(52, 56, 9, 0, Math.PI); ink(ctx, 6);
  },
  death(ctx) {
    ctx.beginPath(); ctx.roundRect(32, 56, 36, 28, 8); shape(ctx, '#f1eef0', 8);
    circle(ctx, 50, 44, 32); shape(ctx, '#f1eef0', 8);
    ctx.beginPath();
    for (const x of [36, 64]) {
      ctx.moveTo(x - 8, 36); ctx.lineTo(x + 8, 52);
      ctx.moveTo(x + 8, 36); ctx.lineTo(x - 8, 52);
    }
    ink(ctx, 7);
    ctx.beginPath(); ctx.moveTo(42, 72); ctx.lineTo(42, 84); ctx.moveTo(58, 72); ctx.lineTo(58, 84);
    ink(ctx, 5);
  },
  damage(ctx) {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + (i / 16) * Math.PI * 2;
      const r = i % 2 ? 22 : 42;
      ctx.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    ctx.closePath();
    shape(ctx, '#ff8a3d', 7);
    circle(ctx, 50, 50, 14); ctx.fillStyle = '#fff3b0'; ctx.fill();
  },

  /* --- мелочь --- */
  lock(ctx, c) {
    ctx.beginPath();
    ctx.arc(50, 42, 18, Math.PI, 0);
    ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath();
    ctx.arc(50, 42, 18, Math.PI, 0);
    ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.stroke();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(24, 44, 52, 42, 8) : ctx.rect(24, 44, 52, 42);
    shape(ctx, c);
    circle(ctx, 50, 65, 7); ctx.fillStyle = INK; ctx.fill();
  },
  sound(ctx, c) {
    poly(ctx, [[16, 40], [32, 40], [50, 22], [50, 78], [32, 60], [16, 60]]);
    shape(ctx, c);
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(56, 50, 14 + i * 13, -0.9, 0.9);
      ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.stroke();
    }
  },
  music(ctx, c) {
    poly(ctx, [[42, 74], [42, 22], [80, 14], [80, 64]], false);
    ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.stroke();
    for (const [x, y] of [[32, 74], [70, 64]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 14, 11, -0.25, 0, Math.PI * 2);
      shape(ctx, c, 8);
    }
  },
  plus(ctx, c) {
    poly(ctx, [[42, 18], [58, 18], [58, 42], [82, 42], [82, 58], [58, 58], [58, 82], [42, 82], [42, 58], [18, 58], [18, 42], [42, 42]]);
    shape(ctx, c);
  },
  minus(ctx, c) {
    ctx.beginPath();
    ctx.rect(18, 42, 64, 16);
    shape(ctx, c);
  },
  /* Во весь экран — четыре уголка рамки: так этот знак рисуют везде,
     и узнают его без подписи. */
  fullscreen(ctx, c) {
    for (const [x, y, sx, sy] of [[16, 16, 1, 1], [84, 16, -1, 1], [16, 84, 1, -1], [84, 84, -1, -1]]) {
      poly(ctx, [[x, y + sy * 28], [x, y], [x + sx * 28, y]], false);
      ctx.strokeStyle = INK; ctx.lineWidth = 17; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 9; ctx.stroke();
    }
  },
  /* Сенсорное управление — джойстик: основание и смещённая к краю кнопка. */
  touch(ctx, c) {
    circle(ctx, 50, 50, 38);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
    ink(ctx, 8);
    circle(ctx, 62, 40, 20);
    shape(ctx, c, 8);
  },
  play(ctx, c) {
    poly(ctx, [[30, 18], [84, 50], [30, 82]]);
    shape(ctx, c);
  },

  /* Строки характеристик на экране бойца: у каждой свой значок, чтобы
     плитки читались цветом и формой, а не только подписью. */
  heart(ctx, c) {
    ctx.beginPath();
    ctx.moveTo(50, 86);
    ctx.bezierCurveTo(14, 60, 10, 40, 16, 28);
    ctx.bezierCurveTo(24, 12, 44, 12, 50, 30);
    ctx.bezierCurveTo(56, 12, 76, 12, 84, 28);
    ctx.bezierCurveTo(90, 40, 86, 60, 50, 86);
    ctx.closePath();
    shape(ctx, c, 8);
  },
  speed(ctx, c) {
    poly(ctx, [[46, 16], [88, 50], [46, 84], [46, 64], [12, 64], [12, 36], [46, 36]]);
    shape(ctx, c, 8);
  },
  info(ctx, c) {
    circle(ctx, 50, 26, 10); ctx.fillStyle = c; ctx.fill();
    ctx.beginPath(); ctx.rect(40, 42, 20, 44); ctx.fillStyle = c; ctx.fill();
  },
  /* Часы смены карт: циферблат и стрелки на без четверти — читается как
     «сколько осталось», а не как будильник. */
  clock(ctx, c = '#ffd23f') {
    circle(ctx, 50, 52, 38); shape(ctx, c, 9);
    circle(ctx, 50, 52, 26); ctx.fillStyle = '#fff'; ctx.fill();
    poly(ctx, [[50, 34], [50, 52], [64, 60]], false); ink(ctx, 8);
  },

  /* Магазин — лоток с полосатым навесом: сумка или тележка читаются как
     «интернет-магазин», а навес — как лавка на ярмарке, что ближе игре. */
  shop(ctx) {
    ctx.beginPath(); ctx.rect(20, 46, 60, 40); shape(ctx, '#d6ecff', 7);
    ctx.beginPath(); ctx.rect(40, 60, 20, 26); shape(ctx, '#3a9ce0', 6);
    poly(ctx, [[12, 44], [20, 16], [80, 16], [88, 44]]);
    shape(ctx, '#e0455e', 7);
    ctx.fillStyle = '#ffffff';
    for (const [a, b] of [[32, 44], [56, 68]]) {
      poly(ctx, [[a - 12 + 20 * 0.3, 16], [a + 0.3 * 20, 16], [b, 44], [a, 44]]);
      ctx.fill();
    }
    poly(ctx, [[12, 44], [20, 16], [80, 16], [88, 44]]); ink(ctx, 7);
  },

  /* Звёздная сила: слот под неё на карточке бойца уже есть, самой
     способности пока нет. Значок нарисован заранее — по нему слот читается
     как «сюда что-то встанет», а не как пустое место. */
  star(ctx) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const r = i % 2 ? 17 : 40;
      ctx.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    ctx.closePath();
    shape(ctx, '#ffd23f', 8);
  },
};

/**
 * Готовая иконка — вектором (ui/vector.js), а не канвасом: меню растянуто
 * целиком (--ui-scale), и канвас на большом экране шёл пикселями. Рисунок
 * тот же, что ложится в холсты боя и ящиков.
 */
export function iconEl(name, size = 26, color = '#ffffff') {
  const el = svgOf(size, size, (ctx) => {
    ctx.scale(size / 100, size / 100);
    (ICONS[name] || ICONS.target)(ctx, color);
  });
  el.setAttribute('class', 'icon');
  return el;
}

/** Иконка как строка для innerHTML и <img> — data-URL того же вектора. */
export function iconUrl(name, size = 26, color = '#ffffff') {
  return svgUrl(size, size, (ctx) => {
    ctx.scale(size / 100, size / 100);
    (ICONS[name] || ICONS.target)(ctx, color);
  });
}
