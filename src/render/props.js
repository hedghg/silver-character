import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Фигуры препятствий: чем в данной теме выглядит облик клетки.
 *
 * Облик меняет только картинку — по правилам кактус остаётся стеной, а забор
 * водой (см. LOOKS в world/tilemap.js).
 *
 * Фигура стоит прямо на полу, без своей плашки: плашка превращала кактус
 * в значок на квадратике и выдёргивала его из местности. Цену за это платит
 * размер — силуэт тянется почти на весь тайл. Заперт-то весь тайл, и узкий
 * кактус посреди голого песка врал бы, где упрётся пуля; чем ближе силуэт
 * к краям клетки, тем меньше этой лжи.
 *
 * Тени падают так же, как у стен, — вниз и вправо: иначе на одной арене
 * оказалось бы два солнца. Забор рисуется низким и сквозным: по нему должно
 * читаться «не пройти, но стрелять можно», поэтому земля между перекладинами
 * видна, а каждая перекладина отбрасывает свою тень.
 *
 * Все размеры — в долях тайла, как у кустов: фигуры одинаковы при любом ts.
 */

/** Постоянный для клетки разброс: карта не должна мерцать от кадра к кадру. */
const hash = (cx, cy) => ((cx * 73856093) ^ (cy * 19349663)) >>> 0;

/** Тот же сдвиг тени, что у стен в render/tiles.js. */
const SX = 0.08, SY = 0.13;

/** Тень у основания: пятно на земле, сдвинутое, как у стен. */
function ground(ctx, x, y, ts, w = 0.44) {
  ctx.fillStyle = TH.shadow;
  ctx.beginPath();
  ctx.ellipse(x + ts * (0.5 + SX), y + ts * 0.84, ts * w, ts * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
}

/* ---------------- роща ---------------- */

/** Гриб с красной шляпкой в белый горох — самая заметная точка поляны. */
function mushroom(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts, 0.4);
  const mx = x + ts * 0.5;
  ctx.fillStyle = '#f1e2c4';
  rr(ctx, mx - ts * 0.15, y + ts * 0.44, ts * 0.3, ts * 0.46, ts * 0.12); ctx.fill(); ink(ctx);
  ctx.fillStyle = th.post;
  ctx.beginPath();
  ctx.ellipse(mx, y + ts * 0.46, ts * 0.47, ts * 0.38, 0, Math.PI, 0);
  ctx.quadraticCurveTo(mx, y + ts * 0.62, mx - ts * 0.47, y + ts * 0.46);
  ctx.fill(); ink(ctx);
  ctx.fillStyle = '#fff4ec';
  const s = v & 1 ? 1 : -1;
  for (const [dx, dy, r] of [[-0.24, 0.3, 0.08], [0.14, 0.2, 0.09], [0.3, 0.38, 0.06], [-0.04, 0.42, 0.06]]) {
    circ(ctx, mx + ts * dx * s, y + ts * dy, ts * r); ctx.fill();
  }
}

/** Бочка сверху-сбоку: обручи и крышка с досками. */
function barrel(ctx, th, x, y, ts) {
  ground(ctx, x, y, ts);
  const bx = x + ts * 0.13, bw = ts * 0.74;
  ctx.fillStyle = th.prop;
  rr(ctx, bx, y + ts * 0.12, bw, ts * 0.78, ts * 0.18); ctx.fill(); ink(ctx);
  ctx.fillStyle = '#4b5058';
  for (const k of [0.34, 0.7]) ctx.fillRect(bx + 2, y + ts * k, bw - 4, ts * 0.08);
  ctx.fillStyle = shade(th.prop, 1.25);
  ctx.beginPath();
  ctx.ellipse(x + ts * 0.5, y + ts * 0.17, bw / 2 - 2, ts * 0.13, 0, 0, Math.PI * 2);
  ctx.fill(); ink(ctx, TH.ow * 0.7);
  ctx.strokeStyle = shade(th.prop, 0.7); ctx.lineWidth = ts * 0.03;
  ctx.beginPath();
  ctx.moveTo(x + ts * 0.38, y + ts * 0.07); ctx.lineTo(x + ts * 0.38, y + ts * 0.27);
  ctx.moveTo(x + ts * 0.62, y + ts * 0.07); ctx.lineTo(x + ts * 0.62, y + ts * 0.27);
  ctx.stroke();
}

/* ---------------- пустыня ---------------- */

/** Кактус с двумя руками и цветком: руки разведены почти на весь тайл. */
function cactus(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts, 0.42);
  const mx = x + ts * 0.5;
  const s = v & 1 ? 1 : -1;       // у соседних кактусов руки зеркально
  const arm = (side, top, h) => {
    const ax = side > 0 ? mx + ts * 0.29 : mx - ts * 0.45;
    rr(ctx, ax, y + ts * top, ts * 0.16, ts * h, ts * 0.08); ctx.fill(); ink(ctx);
  };
  ctx.fillStyle = th.post;
  arm(-s, 0.3, 0.38);
  arm(s, 0.16, 0.44);
  rr(ctx, mx - ts * 0.45, y + ts * 0.54, ts * 0.9, ts * 0.14, ts * 0.07); ctx.fill(); ink(ctx);
  // ствол поверх рук, чтобы стык закрылся
  rr(ctx, mx - ts * 0.18, y + ts * 0.08, ts * 0.36, ts * 0.84, ts * 0.18); ctx.fill(); ink(ctx);
  ctx.strokeStyle = shade(th.post, 0.72); ctx.lineWidth = ts * 0.03;
  ctx.beginPath();
  ctx.moveTo(mx - ts * 0.07, y + ts * 0.2); ctx.lineTo(mx - ts * 0.07, y + ts * 0.84);
  ctx.moveTo(mx + ts * 0.07, y + ts * 0.2); ctx.lineTo(mx + ts * 0.07, y + ts * 0.84);
  ctx.stroke();
  ctx.fillStyle = '#ff6fa6';
  circ(ctx, mx, y + ts * 0.09, ts * 0.09); ctx.fill(); ink(ctx, TH.ow * 0.6);
}

/** Глиняный кувшин: пузатый, с горлом и узором по плечу. */
function pot(ctx, th, x, y, ts) {
  ground(ctx, x, y, ts, 0.4);
  const mx = x + ts * 0.5;
  ctx.fillStyle = th.prop;
  circ(ctx, mx, y + ts * 0.56, ts * 0.38); ctx.fill(); ink(ctx);
  rr(ctx, mx - ts * 0.16, y + ts * 0.08, ts * 0.32, ts * 0.22, ts * 0.07); ctx.fill(); ink(ctx);
  ctx.fillStyle = '#3a2016';
  ctx.beginPath(); ctx.ellipse(mx, y + ts * 0.1, ts * 0.11, ts * 0.045, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f3d9a0'; ctx.lineWidth = ts * 0.05;
  ctx.beginPath();
  ctx.moveTo(mx - ts * 0.32, y + ts * 0.47);
  for (let i = 1; i <= 8; i++) ctx.lineTo(mx - ts * 0.32 + i * ts * 0.08, y + ts * (i & 1 ? 0.41 : 0.47));
  ctx.stroke();
}

/* ---------------- мерзлота ---------------- */

/** Друза ледяных кристаллов — родня большим кристаллам из шахты, только несъедобная. */
function crystal(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts);
  const shard = (sx, top, w, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(sx, y + top);
    ctx.lineTo(sx + w, y + top + w * 0.9);
    ctx.lineTo(sx + w * 0.8, y + ts * 0.88);
    ctx.lineTo(sx - w * 0.8, y + ts * 0.88);
    ctx.lineTo(sx - w, y + top + w * 0.9);
    ctx.closePath();
    ctx.fill(); ink(ctx);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.moveTo(sx, y + top + 3); ctx.lineTo(sx + w * 0.4, y + top + w); ctx.lineTo(sx, y + ts * 0.82);
    ctx.closePath(); ctx.fill();
  };
  const mx = x + ts * 0.5;
  const lean = v & 1 ? 1 : -1;
  shard(mx - ts * 0.26 * lean, ts * 0.24, ts * 0.16, shade(th.post, 0.85));
  shard(mx + ts * 0.26 * lean, ts * 0.34, ts * 0.14, shade(th.post, 0.9));
  shard(mx, ts * 0.02, ts * 0.2, th.post);
}

/** Снеговик: два кома, угольки, морковка и шарф — чтобы с первого взгляда не спутать с сугробом. */
function snowman(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts, 0.38);
  const mx = x + ts * 0.5;
  ctx.fillStyle = th.prop;
  circ(ctx, mx, y + ts * 0.62, ts * 0.33); ctx.fill(); ink(ctx);
  circ(ctx, mx, y + ts * 0.26, ts * 0.22); ctx.fill(); ink(ctx);
  ctx.fillStyle = v & 1 ? '#e0453e' : '#3d7be0';
  rr(ctx, mx - ts * 0.24, y + ts * 0.42, ts * 0.48, ts * 0.09, ts * 0.045); ctx.fill(); ink(ctx, TH.ow * 0.5);
  ctx.fillStyle = TH.outline;
  circ(ctx, mx - ts * 0.08, y + ts * 0.22, ts * 0.035); ctx.fill();
  circ(ctx, mx + ts * 0.08, y + ts * 0.22, ts * 0.035); ctx.fill();
  for (const k of [0.6, 0.74]) { circ(ctx, mx, y + ts * k, ts * 0.032); ctx.fill(); }
  ctx.fillStyle = '#ff8a2a';
  ctx.beginPath();
  ctx.moveTo(mx, y + ts * 0.26); ctx.lineTo(mx + ts * 0.18, y + ts * 0.29); ctx.lineTo(mx, y + ts * 0.32);
  ctx.closePath(); ctx.fill();
}

/* ---------------- хрупкое ---------------- */

/*
 * Хрупкое препятствие ломается с одного удара, и это должно читаться
 * с первого взгляда, иначе игрок обходит то, что мог просто прострелить.
 * Отсюда общие для всех тем приметы: оно низкое и мельче стен и фигур,
 * светлее их, с тонким контуром и трещиной. Полноростная тыква с жирной
 * обводкой в ряд из пяти читалась забором из стен — ровно тем, чем хрупкое
 * быть не должно. Ширину фигура сохраняет почти во всю клетку: пуля
 * упирается в клетку целиком, и узкая тыква врала бы, где преграда.
 *
 * Рядом стоящие одинаковые фигуры сливались в штамп, поэтому у каждой есть
 * вариант (v, 0..3): чуть другой размер, наклон, хвостик и сторона трещины.
 * Разница нарочно мелкая — ряд тыкв остаётся рядом одного и того же.
 */

/** Параметры варианта: масштаб, наклон, зеркало. Одинаковы для всех тем. */
const VARIANT = [
  { s: 1.04, tilt: 0.05, flip: 1 },
  { s: 0.96, tilt: -0.1, flip: -1 },
  { s: 1, tilt: 0.12, flip: -1 },
  { s: 0.92, tilt: -0.03, flip: 1 },
];

/** Трещина-молния. top — где начинается, в долях тайла от центра фигуры. */
function crack(ctx, ts, flip, top, len = 1) {
  ctx.strokeStyle = 'rgba(40,28,20,.6)';
  ctx.lineWidth = ts * 0.03;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ts * 0.06 * flip, ts * top);
  ctx.lineTo(ts * -0.03 * flip, ts * (top + 0.09 * len));
  ctx.lineTo(ts * 0.06 * flip, ts * (top + 0.16 * len));
  ctx.lineTo(ts * 0.01 * flip, ts * (top + 0.24 * len));
  ctx.stroke();
}

/** Тыква: приплюснутые дольки, хвостик набок и трещина по боку. */
function pumpkin(ctx, th, x, y, ts, v) {
  const { s, tilt, flip } = VARIANT[v];
  ground(ctx, x, y, ts, 0.38 * s);
  ctx.save();
  ctx.translate(x + ts * 0.5, y + ts * 0.62);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  const ow = TH.ow * 0.6;
  ctx.fillStyle = shade(th.brittle, 0.9);
  for (const dx of [-0.2, 0.2]) {
    ctx.beginPath(); ctx.ellipse(ts * dx, 0, ts * 0.21, ts * 0.22, 0, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, ow);
  }
  ctx.fillStyle = th.brittle;
  ctx.beginPath(); ctx.ellipse(0, 0, ts * 0.22, ts * 0.24, 0, 0, Math.PI * 2);
  ctx.fill(); ink(ctx, ow);
  // блик на средней дольке — по нему тыква круглая, а не плоский кружок
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath(); ctx.ellipse(-ts * 0.07, -ts * 0.09, ts * 0.06, ts * 0.035, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4f7d2a'; ctx.lineWidth = ts * 0.06; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -ts * 0.19);
  ctx.quadraticCurveTo(0, -ts * 0.29, ts * 0.07 * flip, -ts * 0.31);
  ctx.stroke();
  crack(ctx, ts, flip, -0.08, 0.8);
  ctx.restore();
}

/** Бычий череп: купол, сужающаяся морда, рога в стороны. Лежит на земле, а не стоит. */
function skull(ctx, th, x, y, ts, v, snow = false) {
  const { s, tilt, flip } = VARIANT[v];
  ground(ctx, x, y, ts, 0.34 * s);
  ctx.save();
  ctx.translate(x + ts * 0.5, y + ts * 0.58);
  ctx.rotate(tilt);
  ctx.scale(s * 0.9, s * 0.9);
  const ow = TH.ow * 0.6;
  // рог у варианта чуть короче с одной стороны — у настоящих черепов они не парные
  ctx.fillStyle = shade(th.brittle, 0.86);
  for (const side of [-1, 1]) {
    const tip = side === flip ? 0.44 : 0.4;
    ctx.beginPath();
    ctx.moveTo(side * ts * 0.18, -ts * 0.2);
    ctx.quadraticCurveTo(side * ts * 0.5, -ts * 0.18, side * ts * 0.52, -ts * tip);
    ctx.quadraticCurveTo(side * ts * 0.4, -ts * 0.26, side * ts * 0.2, -ts * 0.08);
    ctx.closePath();
    ctx.fill(); ink(ctx, ow);
  }
  ctx.fillStyle = th.brittle;
  ctx.beginPath();
  ctx.moveTo(-ts * 0.26, -ts * 0.08);
  ctx.bezierCurveTo(-ts * 0.3, -ts * 0.38, ts * 0.3, -ts * 0.38, ts * 0.26, -ts * 0.08);
  ctx.quadraticCurveTo(ts * 0.2, ts * 0.16, ts * 0.13, ts * 0.34);
  ctx.lineTo(-ts * 0.13, ts * 0.34);
  ctx.quadraticCurveTo(-ts * 0.2, ts * 0.16, -ts * 0.26, -ts * 0.08);
  ctx.fill(); ink(ctx, ow);
  if (snow) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, -ts * 0.26, ts * 0.18, ts * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = TH.outline;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * ts * 0.11, -ts * 0.05, ts * 0.07, ts * 0.085, 0, 0, Math.PI * 2); ctx.fill();
    circ(ctx, side * ts * 0.045, ts * 0.26, ts * 0.025); ctx.fill();
  }
  crack(ctx, ts, flip, -0.32);
  ctx.restore();
}

const frostSkull = (ctx, th, x, y, ts, v) => skull(ctx, th, x, y, ts, v, true);

/* ---------------- гавань ---------------- */

/**
 * Якорь стоит торчком, лапами вниз: веретено во всю высоту клетки, шток
 * и дуга рогов почти во всю ширину. Узкий якорь посреди настила врал бы,
 * где упрётся пуля, — как и узкий кактус.
 */
function anchor(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts, 0.42);
  const mx = x + ts * 0.5;
  const s = v & 1 ? 1 : -1;
  const w = ts * 0.12;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(mx, y + ts * 0.2); ctx.lineTo(mx, y + ts * 0.84);                           // веретено
    ctx.moveTo(mx - ts * 0.24, y + ts * 0.3); ctx.lineTo(mx + ts * 0.24, y + ts * 0.3);   // шток
    ctx.moveTo(mx - ts * 0.4, y + ts * 0.56);
    ctx.quadraticCurveTo(mx - ts * 0.34, y + ts * 0.86, mx, y + ts * 0.86);               // рога
    ctx.quadraticCurveTo(mx + ts * 0.34, y + ts * 0.86, mx + ts * 0.4, y + ts * 0.56);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = TH.outline; ctx.lineWidth = w + TH.ow * 2; ctx.stroke();
  // лапы на концах рогов — наконечники, по ним якорь не спутать с вилами
  ctx.fillStyle = th.post;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(mx + side * ts * 0.47, y + ts * 0.46);
    ctx.lineTo(mx + side * ts * 0.45, y + ts * 0.66);
    ctx.lineTo(mx + side * ts * 0.29, y + ts * 0.6);
    ctx.closePath();
    ctx.fill(); ink(ctx);
  }
  path(); ctx.strokeStyle = th.post; ctx.lineWidth = w; ctx.stroke();
  ctx.strokeStyle = shade(th.post, 1.6); ctx.lineWidth = w * 0.3;
  ctx.beginPath(); ctx.moveTo(mx - w * 0.2, y + ts * 0.36); ctx.lineTo(mx - w * 0.2, y + ts * 0.76); ctx.stroke();
  // рым наверху и канат, обмотанный вокруг веретена
  ctx.strokeStyle = TH.outline; ctx.lineWidth = w * 0.7 + TH.ow;
  circ(ctx, mx, y + ts * 0.12, ts * 0.08); ctx.stroke();
  ctx.strokeStyle = th.post; ctx.lineWidth = w * 0.7;
  circ(ctx, mx, y + ts * 0.12, ts * 0.08); ctx.stroke();
  const rope = () => {
    ctx.beginPath();
    ctx.moveTo(mx + s * ts * 0.05, y + ts * 0.17);
    ctx.bezierCurveTo(mx + s * ts * 0.3, y + ts * 0.28, mx - s * ts * 0.24, y + ts * 0.46, mx + s * ts * 0.06, y + ts * 0.56);
    ctx.quadraticCurveTo(mx + s * ts * 0.24, y + ts * 0.64, mx + s * ts * 0.2, y + ts * 0.74);
  };
  rope(); ctx.strokeStyle = TH.outline; ctx.lineWidth = ts * 0.07 + TH.ow * 0.8; ctx.stroke();
  rope(); ctx.strokeStyle = '#e8d4a2'; ctx.lineWidth = ts * 0.07; ctx.stroke();
}

/** Бухта каната: витки один в другом, свободный конец свисает набок. */
function coil(ctx, th, x, y, ts, v) {
  ground(ctx, x, y, ts, 0.44);
  const mx = x + ts * 0.5, my = y + ts * 0.52;
  const s = v & 1 ? 1 : -1;
  ctx.fillStyle = shade(th.prop, 0.62);
  ctx.beginPath(); ctx.ellipse(mx, my, ts * 0.46, ts * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx);
  // витки — от наружного к внутреннему, каждый светлее по верху: канат круглый
  for (const [rx, ry] of [[0.36, 0.3], [0.25, 0.2], [0.14, 0.11]]) {
    ctx.strokeStyle = shade(th.prop, 0.55); ctx.lineWidth = ts * 0.1;
    ctx.beginPath(); ctx.ellipse(mx, my, ts * rx, ts * ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = th.prop; ctx.lineWidth = ts * 0.07;
    ctx.beginPath(); ctx.ellipse(mx, my - ts * 0.012, ts * rx, ts * ry, 0, 0, Math.PI * 2); ctx.stroke();
    // свивка: косые насечки по витку
    ctx.strokeStyle = shade(th.prop, 0.68); ctx.lineWidth = ts * 0.016;
    ctx.beginPath();
    const n = Math.round(rx * 44);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = mx + Math.cos(a) * ts * rx, py = my - ts * 0.012 + Math.sin(a) * ts * ry;
      ctx.moveTo(px - ts * 0.022, py - ts * 0.022); ctx.lineTo(px + ts * 0.022, py + ts * 0.022);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#4a3420';
  ctx.beginPath(); ctx.ellipse(mx, my, ts * 0.05, ts * 0.04, 0, 0, Math.PI * 2); ctx.fill();
  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(mx + s * ts * 0.33, my + ts * 0.16);
    ctx.quadraticCurveTo(mx + s * ts * 0.52, my + ts * 0.28, mx + s * ts * 0.38, my + ts * 0.42);
  };
  ctx.lineCap = 'round';
  tail(); ctx.strokeStyle = TH.outline; ctx.lineWidth = ts * 0.08 + TH.ow; ctx.stroke();
  tail(); ctx.strokeStyle = th.prop; ctx.lineWidth = ts * 0.08; ctx.stroke();
}

/** Ракушка-гребешок: веер рёбер с волнистой кромкой. Лежит на настиле, как череп в песках. */
function shell(ctx, th, x, y, ts, v) {
  const { s, tilt, flip } = VARIANT[v];
  ground(ctx, x, y, ts, 0.36 * s);
  ctx.save();
  ctx.translate(x + ts * 0.5, y + ts * 0.74);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  const ow = TH.ow * 0.6;
  const R = ts * 0.46, n = 7;
  const a0 = Math.PI * 1.1, a1 = Math.PI * 1.9;
  // ушки у замка — по ним гребешок узнаётся, а не принимается за веер
  ctx.fillStyle = shade(th.brittle, 0.86);
  ctx.beginPath();
  ctx.moveTo(-ts * 0.17, ts * 0.02); ctx.lineTo(-ts * 0.13, -ts * 0.1);
  ctx.lineTo(ts * 0.13, -ts * 0.1); ctx.lineTo(ts * 0.17, ts * 0.02);
  ctx.closePath(); ctx.fill(); ink(ctx, ow);
  ctx.fillStyle = th.brittle;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(a0) * R, Math.sin(a0) * R);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, m = (a + b) / 2;
    ctx.quadraticCurveTo(Math.cos(m) * R * 1.12, Math.sin(m) * R * 1.12, Math.cos(b) * R, Math.sin(b) * R);
  }
  ctx.closePath();
  ctx.fill(); ink(ctx, ow);
  ctx.strokeStyle = shade(th.brittle, 0.78); ctx.lineWidth = ts * 0.025;
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n;
    ctx.moveTo(Math.cos(a) * ts * 0.08, Math.sin(a) * ts * 0.08);
    ctx.lineTo(Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.beginPath(); ctx.ellipse(-ts * 0.12 * flip, -ts * 0.28, ts * 0.07, ts * 0.035, -0.4 * flip, 0, Math.PI * 2); ctx.fill();
  crack(ctx, ts, flip, -0.38, 1.1);
  ctx.restore();
}

/* ---------------- сталь ---------------- */

/*
 * Сталь одна на все темы, и нарочно. Хрупкое по темам разное, потому что
 * вопрос к нему «сломается ли с удара» и так снят размером и трещиной. У стали
 * вопрос обратный — «пробьёт ли танк», — и ответ обязан узнаваться на любой
 * арене с первого взгляда, а не заново учиться в каждой теме. Серый металл
 * с крестом-распоркой не похож ни на камень, ни на дерево ни в одной из них.
 *
 * Блок полноростный, во весь тайл, как обычная стена: пуля упирается в клетку
 * целиком, и с виду сталь должна быть не меньше камня, который тоньше.
 */
const STEEL = '#7c889a', STEEL_TOP = '#a9b4c4', STEEL_DARK = '#4e5868';

function steel(ctx, th, x, y, ts) {
  ctx.fillStyle = TH.shadow;
  rr(ctx, x + ts * SX, y + ts * SY, ts, ts, ts * 0.12); ctx.fill();
  ctx.fillStyle = STEEL;
  rr(ctx, x, y, ts, ts, ts * 0.12); ctx.fill(); ink(ctx, TH.ow);
  // нижняя грань темнее: по ней блок читается кубом, а не плиткой на полу
  ctx.fillStyle = STEEL_DARK;
  rr(ctx, x + ts * 0.06, y + ts * 0.74, ts * 0.88, ts * 0.2, ts * 0.06); ctx.fill();
  ctx.fillStyle = STEEL_TOP;
  rr(ctx, x + ts * 0.1, y + ts * 0.08, ts * 0.8, ts * 0.64, ts * 0.08); ctx.fill();
  ink(ctx, TH.ow * 0.5);

  const x0 = x + ts * 0.24, x1 = x + ts * 0.76, y0 = y + ts * 0.18, y1 = y + ts * 0.62;
  ctx.lineCap = 'round';
  ctx.strokeStyle = STEEL_DARK; ctx.lineWidth = ts * 0.13;
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.moveTo(x1, y0); ctx.lineTo(x0, y1);
  ctx.stroke();
  ctx.strokeStyle = '#d6dde7'; ctx.lineWidth = ts * 0.05;
  ctx.beginPath();
  ctx.moveTo(x0, y0 - ts * 0.02); ctx.lineTo(x1, y1 - ts * 0.02);
  ctx.moveTo(x1, y0 - ts * 0.02); ctx.lineTo(x0, y1 - ts * 0.02);
  ctx.stroke();

  ctx.fillStyle = STEEL_DARK;
  for (const [dx, dy] of [[0.17, 0.15], [0.83, 0.15], [0.17, 0.65], [0.83, 0.65]]) {
    circ(ctx, x + ts * dx, y + ts * dy, ts * 0.035); ctx.fill();
  }
}

/* ---------------- коробка ---------------- */

/*
 * Коробка нарочно деревянная: светлые доски в тёмной рамке, а оттенок дерева
 * у каждой темы свой (terrain.js, BOX_WOOD). Осветлённая стена темы была первой
 * версией, и во дворце, где стена и так почти белая, она выходила белой. Дерево
 * читается «своим» на любой земле, а от
 * ящика коробка отличается размером (во весь тайл, ящик меньше), отсутствием
 * значка куба и тем, что ей нечего ломать.
 */
function box(ctx, th, x, y, ts) {
  const [WOOD, WOOD_LIGHT, WOOD_DARK, WOOD_FRAME] = th.boxWood;
  ctx.fillStyle = TH.shadow;
  rr(ctx, x + ts * SX, y + ts * SY, ts, ts, ts * 0.12); ctx.fill();
  ctx.fillStyle = WOOD_FRAME;
  rr(ctx, x, y, ts, ts, ts * 0.12); ctx.fill(); ink(ctx, TH.ow);
  // три горизонтальные доски; зазор между ними — тёмный шов
  const px = x + ts * 0.07, pw = ts * 0.86, ph = ts * 0.26;
  for (let i = 0; i < 3; i++) {
    const py = y + ts * 0.07 + i * (ph + ts * 0.04);
    ctx.fillStyle = i === 1 ? WOOD_LIGHT : WOOD;
    rr(ctx, px, py, pw, ph, ts * 0.04); ctx.fill();
    ctx.strokeStyle = WOOD_DARK; ctx.lineWidth = ts * 0.012; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + pw * (i === 1 ? 0.2 : 0.55), py + ph * 0.38); ctx.lineTo(px + pw * (i === 1 ? 0.5 : 0.8), py + ph * 0.38);
    ctx.stroke();
  }
  // гвозди по краям досок
  ctx.fillStyle = WOOD_FRAME;
  for (const [dx, dy] of [[0.13, 0.2], [0.87, 0.2], [0.13, 0.5], [0.87, 0.5], [0.13, 0.8], [0.87, 0.8]]) {
    circ(ctx, x + ts * dx, y + ts * dy, ts * 0.02); ctx.fill();
  }
}

/* ---------------- дворец ---------------- */

/* Розовое золото, белая отделка и сад — те же, что у фона дворца
   (render/backdrop-court.js): облик и фон — один двор. */
const TRIM = '#fff6fa', ROSEGOLD = '#e7a9b4', LEAF = '#3f8a5a';
const ROSES = ['#ff8fc0', '#ffc4dd', '#ffffff', '#e877ab'];

/** Тень под фигурой дворца: пятно пошире, чем у кактуса, — фигуры тут приземистые. */
function blob(ctx, x, y, rx, ry) {
  ctx.fillStyle = TH.shadow;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function starPath(ctx, x, y, R, r, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + i * Math.PI / 5, d = i & 1 ? r : R;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** Статуя-звезда на постаменте — звезда та же, что у Миры. */
function starStatue(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.86, ts * 0.34, ts * 0.12);
  ctx.fillStyle = th.post;
  rr(ctx, x + ts * 0.25, y + ts * 0.54, ts * 0.5, ts * 0.34, ts * 0.06); ctx.fill(); ink(ctx);
  ctx.fillStyle = shade(th.post, 1.2);
  rr(ctx, x + ts * 0.2, y + ts * 0.5, ts * 0.6, ts * 0.12, ts * 0.05); ctx.fill(); ink(ctx);
  const tilt = v & 1 ? 0.12 : -0.12;
  starPath(ctx, x + ts * 0.5, y + ts * 0.28, ts * 0.27, ts * 0.12, -Math.PI / 2 + tilt);
  ctx.fillStyle = '#ece6fb'; ctx.fill(); ink(ctx);
  starPath(ctx, x + ts * 0.47, y + ts * 0.26, ts * 0.12, ts * 0.05, -Math.PI / 2 + tilt);
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
}

/**
 * Подарок: коробка с белой лентой и большим бантом. Бант отличает её от
 * ящика с кубом — силуэт с «ушами» сверху не спутать с квадратом.
 */
function gift(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.88, ts * 0.4, ts * 0.12);
  const bx = x + ts * 0.14, by = y + ts * 0.3, bw = ts * 0.72, bh = ts * 0.56;
  ctx.fillStyle = th.prop;
  rr(ctx, bx, by, bw, bh, ts * 0.06); ctx.fill();
  ctx.fillStyle = shade(th.prop, 0.84); ctx.fillRect(bx + bw * 0.74, by + 2, bw * 0.26 - 2, bh - 4);
  rr(ctx, bx, by, bw, bh, ts * 0.06); ink(ctx);
  // крышка шире коробки
  ctx.fillStyle = shade(th.prop, 1.12);
  rr(ctx, bx - ts * 0.04, by - ts * 0.04, bw + ts * 0.08, ts * 0.16, ts * 0.05); ctx.fill(); ink(ctx);
  ctx.fillStyle = TRIM;
  ctx.fillRect(x + ts * 0.44, by - ts * 0.04, ts * 0.12, bh + ts * 0.04);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = TH.ow * 0.6;
  ctx.strokeRect(x + ts * 0.44, by - ts * 0.04, ts * 0.12, bh + ts * 0.04);
  // бант: две петли и узел
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + ts * (0.5 + sx * 0.15), y + ts * 0.19, ts * 0.15, ts * 0.1, sx * -0.5, 0, Math.PI * 2);
    ctx.fillStyle = TRIM; ctx.fill(); ink(ctx, TH.ow * 0.8);
    ctx.beginPath();
    ctx.ellipse(x + ts * (0.5 + sx * 0.15), y + ts * 0.19, ts * 0.06, ts * 0.035, sx * -0.5, 0, Math.PI * 2);
    ctx.fillStyle = shade(th.prop, 0.8); ctx.fill();
  }
  ctx.fillStyle = TRIM;
  circ(ctx, x + ts * 0.5, y + ts * 0.21, ts * 0.07); ctx.fill(); ink(ctx, TH.ow * 0.8);
  if (!(v & 1)) return;
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  for (const [px, py] of [[0.24, 0.5], [0.7, 0.72], [0.28, 0.76]]) { circ(ctx, x + ts * px, y + ts * py, ts * 0.03); ctx.fill(); }
}

/** Фарфоровая ваза с розами: светлее всех фигур — ломается с удара. */
function vase(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.86, ts * 0.28, ts * 0.1);
  const parts = () => {
    rr(ctx, x + ts * 0.37, y + ts * 0.78, ts * 0.26, ts * 0.09, ts * 0.03);
    ctx.moveTo(x + ts * 0.74, y + ts * 0.6);
    ctx.ellipse(x + ts * 0.5, y + ts * 0.6, ts * 0.24, ts * 0.21, 0, 0, Math.PI * 2);
    ctx.rect(x + ts * 0.4, y + ts * 0.32, ts * 0.2, ts * 0.14);
  };
  parts(); ctx.strokeStyle = TH.outline; ctx.lineWidth = TH.ow * 2; ctx.stroke();
  parts(); ctx.fillStyle = th.brittle; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x + ts * 0.5, y + ts * 0.6, ts * 0.24, ts * 0.21, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = v & 1 ? '#b7a2e2' : '#8fc8ec';
  ctx.fillRect(x, y + ts * 0.56, ts, ts * 0.08);
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  circ(ctx, x + ts * 0.41, y + ts * 0.51, ts * 0.05); ctx.fill();
  ctx.restore();
  // розы над горлом
  ctx.fillStyle = LEAF;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(x + ts * (0.5 + s * 0.15), y + ts * 0.3, ts * 0.1, ts * 0.05, s * 0.5, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, TH.ow * 0.5);
  }
  for (const [px, py, k] of [[0.4, 0.24, 0], [0.6, 0.24, 1], [0.5, 0.16, 3]]) {
    ctx.fillStyle = ROSES[(k + v) % 4];
    circ(ctx, x + ts * px, y + ts * py, ts * 0.085); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.strokeStyle = 'rgba(150,40,90,.45)'; ctx.lineWidth = ts * 0.02;
    circ(ctx, x + ts * px, y + ts * py, ts * 0.035); ctx.stroke();
  }
}

/** Балюстрада: перила на балясинах, тумба в середине клетки; рисунок задают соседи. */
function balustrade(ctx, th, x, y, ts, cx, cy, map) {
  const is = (dx, dy) => map.lookOf(cx + dx, cy + dy) === 'fence';
  const L = is(-1, 0), R = is(1, 0), U = is(0, -1), D = is(0, 1);
  const horiz = L || R || !(U || D);
  const mx = x + ts / 2, my = y + ts / 2;
  const hx0 = L ? x : mx, hx1 = R ? x + ts : mx;
  const vy0 = U ? y : my, vy1 = D ? y + ts : my;
  if (horiz && hx1 > hx0) {
    ctx.fillStyle = TH.shadow;
    ctx.fillRect(hx0 + ts * 0.05, my + ts * 0.12, hx1 - hx0, ts * 0.1);
    for (let bx = hx0 + ts * 0.125; bx < hx1; bx += ts * 0.25) {
      ctx.fillStyle = th.fence;
      rr(ctx, bx - ts * 0.05, my - ts * 0.08, ts * 0.1, ts * 0.24, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.6);
    }
    ctx.fillStyle = th.fence;
    rr(ctx, hx0, my - ts * 0.16, hx1 - hx0, ts * 0.11, ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.8);
  }
  if ((U || D) && vy1 > vy0) {
    ctx.fillStyle = TH.shadow;
    ctx.fillRect(mx + ts * 0.02, vy0 + ts * 0.1, ts * 0.12, vy1 - vy0);
    ctx.fillStyle = th.fence;
    rr(ctx, mx - ts * 0.08, vy0, ts * 0.16, vy1 - vy0, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.8);
    ctx.fillStyle = ROSEGOLD;
    for (let by = vy0 + ts * 0.125; by < vy1; by += ts * 0.25) { circ(ctx, mx, by, ts * 0.025); ctx.fill(); }
  }
  // тумба с шаром
  ctx.fillStyle = TH.shadow;
  rr(ctx, mx - ts * 0.1, my - ts * 0.08, ts * 0.28, ts * 0.3, ts * 0.05); ctx.fill();
  ctx.fillStyle = shade(th.fence, 0.94);
  rr(ctx, mx - ts * 0.13, my - ts * 0.18, ts * 0.26, ts * 0.3, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.8);
  ctx.fillStyle = ROSEGOLD;
  circ(ctx, mx, my - ts * 0.22, ts * 0.07); ctx.fill(); ink(ctx, TH.ow * 0.6);
}

/* ---------------- шахматы ---------------- */

/* Серебро и слоновая кость: те же, что у фона (render/backdrop-chess.js).
   Жёлтого и красного в теме нет — они у кубов силы и у соперника. */
const IVORY = '#f1ead8', EBONY = '#2b2631', SILVER = '#cfd6ea';

/**
 * Пешка: колокол на плинте, воротник и круглая голова. Цвет — по варианту,
 * белая или чёрная, так что ряд пешек читается партией, а не частоколом.
 * Силуэт узкий снизу и круглый сверху: ни с кактусом, ни с грибом не спутать.
 */
function pawn(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.86, ts * 0.32, ts * 0.11);
  const body = v & 1 ? EBONY : IVORY;
  const hi = v & 1 ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.85)';
  const cx = x + ts * 0.5;
  // плинт
  ctx.fillStyle = body;
  rr(ctx, cx - ts * 0.3, y + ts * 0.76, ts * 0.6, ts * 0.12, ts * 0.05); ctx.fill(); ink(ctx);
  // колокол: от широкого основания к тонкой шее
  ctx.beginPath();
  ctx.moveTo(cx - ts * 0.24, y + ts * 0.78);
  ctx.quadraticCurveTo(cx - ts * 0.1, y + ts * 0.6, cx - ts * 0.08, y + ts * 0.46);
  ctx.lineTo(cx + ts * 0.08, y + ts * 0.46);
  ctx.quadraticCurveTo(cx + ts * 0.1, y + ts * 0.6, cx + ts * 0.24, y + ts * 0.78);
  ctx.closePath(); ctx.fill(); ink(ctx);
  // воротник и голова
  ctx.beginPath(); ctx.ellipse(cx, y + ts * 0.45, ts * 0.17, ts * 0.06, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx);
  circ(ctx, cx, y + ts * 0.31, ts * 0.15); ctx.fill(); ink(ctx);
  ctx.fillStyle = hi;
  circ(ctx, cx - ts * 0.05, y + ts * 0.27, ts * 0.045); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx - ts * 0.1, y + ts * 0.64, ts * 0.025, ts * 0.08, 0.3, 0, Math.PI * 2); ctx.fill();
}

/**
 * Шахматные часы: ореховая коробка, два циферблата и кнопки-качалки сверху.
 * Два круглых белых лица в ряд отличают их от ящика (тот — гладкий квадрат)
 * и от подарка дворца (у него бант).
 */
function chessClock(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.88, ts * 0.4, ts * 0.12);
  const bx = x + ts * 0.1, by = y + ts * 0.3, bw = ts * 0.8, bh = ts * 0.52;
  ctx.fillStyle = th.prop;
  rr(ctx, bx, by, bw, bh, ts * 0.07); ctx.fill();
  ctx.fillStyle = shade(th.prop, 0.8); ctx.fillRect(bx + bw * 0.8, by + 2, bw * 0.2 - 2, bh - 4);
  rr(ctx, bx, by, bw, bh, ts * 0.07); ink(ctx);
  // кнопки-качалки: серебряные, одна ниже другой — часы идут
  for (const [sx, dn] of [[-1, v & 1 ? 1 : 0], [1, v & 1 ? 0 : 1]]) {
    ctx.fillStyle = SILVER;
    rr(ctx, x + ts * (0.5 + sx * 0.2) - ts * 0.12, y + ts * (0.17 + dn * 0.03), ts * 0.24, ts * 0.12, ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.7);
  }
  for (const sx of [-1, 1]) {
    const px = x + ts * (0.5 + sx * 0.22), py = by + bh * 0.52, r = ts * 0.17;
    ctx.fillStyle = '#fbf8ef';
    circ(ctx, px, py, r); ctx.fill(); ink(ctx, TH.ow * 0.8);
    ctx.strokeStyle = '#2b2631'; ctx.lineWidth = ts * 0.025; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      ctx.moveTo(px + Math.cos(a) * r * 0.72, py + Math.sin(a) * r * 0.72);
      ctx.lineTo(px + Math.cos(a) * r * 0.9, py + Math.sin(a) * r * 0.9);
    }
    ctx.moveTo(px, py); ctx.lineTo(px + sx * r * 0.1, py - r * 0.55);
    ctx.moveTo(px, py); ctx.lineTo(px + r * 0.42 * (v & 1 ? -1 : 1), py + r * 0.12);
    ctx.stroke();
  }
}

/**
 * Зеркало на ножках: серебряная оправа, бледное стекло, косые блики и трещина.
 * Светлее всех фигур темы — ломается с одного удара, и это видно издалека.
 */
function mirror(ctx, th, x, y, ts, v) {
  blob(ctx, x + ts * 0.56, y + ts * 0.88, ts * 0.26, ts * 0.09);
  const cx = x + ts * 0.5, cy = y + ts * 0.5;
  // ножки
  ctx.strokeStyle = TH.outline; ctx.lineWidth = ts * 0.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - ts * 0.17, cy + ts * 0.3); ctx.lineTo(cx - ts * 0.24, y + ts * 0.88); ctx.moveTo(cx + ts * 0.17, cy + ts * 0.3); ctx.lineTo(cx + ts * 0.24, y + ts * 0.88); ctx.stroke();
  ctx.strokeStyle = SILVER; ctx.lineWidth = ts * 0.05;
  ctx.beginPath(); ctx.moveTo(cx - ts * 0.17, cy + ts * 0.3); ctx.lineTo(cx - ts * 0.24, y + ts * 0.88); ctx.moveTo(cx + ts * 0.17, cy + ts * 0.3); ctx.lineTo(cx + ts * 0.24, y + ts * 0.88); ctx.stroke();
  // оправа и стекло
  ctx.fillStyle = SILVER;
  ctx.beginPath(); ctx.ellipse(cx, cy, ts * 0.3, ts * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx);
  ctx.fillStyle = th.brittle;
  ctx.beginPath(); ctx.ellipse(cx, cy, ts * 0.22, ts * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, TH.ow * 0.5);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, ts * 0.22, ts * 0.3, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(120,180,225,.4)';
  ctx.fillRect(cx - ts * 0.3, cy + ts * 0.02, ts * 0.6, ts * 0.3);
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = ts * 0.05;
  ctx.beginPath(); ctx.moveTo(cx - ts * 0.16, cy + ts * 0.1); ctx.lineTo(cx - ts * 0.02, cy - ts * 0.2);
  ctx.moveTo(cx + ts * 0.02, cy + ts * 0.14); ctx.lineTo(cx + ts * 0.1, cy - ts * 0.02); ctx.stroke();
  // трещина: какая из двух, решает вариант
  const f = v & 1 ? 1 : -1;
  ctx.strokeStyle = 'rgba(40,40,70,.55)'; ctx.lineWidth = ts * 0.022;
  ctx.beginPath();
  ctx.moveTo(cx + f * ts * 0.12, cy - ts * 0.3); ctx.lineTo(cx + f * ts * 0.02, cy - ts * 0.08);
  ctx.lineTo(cx + f * ts * 0.1, cy + ts * 0.06); ctx.lineTo(cx - f * ts * 0.04, cy + ts * 0.3);
  ctx.stroke();
  ctx.restore();
}

/* ---------------- заборы ---------------- */

/**
 * Забор соединяется с соседними клетками забора: перекладина идёт от столба
 * к краю тайла в ту сторону, где продолжение. Одинокая клетка рисуется
 * коротким звеном поперёк, чтобы не выглядеть просто столбиком.
 *
 * Тень отбрасывает каждая перекладина, а не забор целиком. Общая полоса
 * тени по оси пряталась под парой широких жердей, и изгородь с оградой
 * выглядели нарисованными на земле — видна она была только под тонкой
 * верёвкой пустынного забора.
 */
function fence(style) {
  return (ctx, th, x, y, ts, cx, cy, map) => {
    const at = (dx, dy) => map.lookOf(cx + dx, cy + dy) === 'fence';
    let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => at(dx, dy));
    if (!dirs.length) dirs = [[1, 0], [-1, 0]];
    const mx = x + ts / 2, my = y + ts / 2;

    // перекладина сдвинута поперёк своего направления: пара жердей — две линии
    const rails = (sx, sy) => {
      ctx.beginPath();
      for (const off of style.rails) {
        for (const [dx, dy] of dirs) {
          const ox = (dy ? off * ts : 0) + sx, oy = (dx ? off * ts : 0) + sy;
          ctx.moveTo(mx + ox, my + oy);
          ctx.lineTo(mx + ox + dx * ts / 2, my + oy + dy * ts / 2);
        }
      }
      ctx.stroke();
    };

    /* Тени — плоскими концами: круглые у стыка двух клеток легли бы друг
       на друга, а тень полупрозрачная, и на каждом стыке темнело бы пятно. */
    ctx.lineCap = 'butt';
    ctx.strokeStyle = TH.shadow;
    ctx.lineWidth = ts * style.w + TH.ow;
    rails(ts * SX * 0.7, ts * SY * 0.7);
    ctx.fillStyle = TH.shadow;
    style.post(ctx, th, mx + ts * SX, my + ts * SY, ts, true);

    ctx.lineCap = 'round';
    ctx.strokeStyle = TH.outline; ctx.lineWidth = ts * style.w + TH.ow;
    rails(0, 0);
    ctx.strokeStyle = style.rail(th); ctx.lineWidth = ts * style.w;
    rails(0, 0);
    // звенья цепи: светлый пунктир поверх тёмного прута
    if (style.links) {
      ctx.setLineDash([ts * 0.07, ts * 0.06]);
      ctx.strokeStyle = style.links; ctx.lineWidth = ts * style.w * 0.45;
      rails(0, 0);
      ctx.setLineDash([]);
    }
    ctx.lineCap = 'butt';
    style.post(ctx, th, mx, my, ts, false);
  };
}

/* Столб рисуется дважды: сперва силуэтом тени (shadow = true, заливка уже
   выставлена), потом собой. Одна фигура на оба случая — тень не разойдётся
   с тем, что её отбрасывает. */
const FENCES = {
  grove: fence({
    rails: [-0.12, 0.12], w: 0.1,
    rail: (th) => th.fence,
    post: (ctx, th, mx, my, ts, shadow) => {
      if (!shadow) ctx.fillStyle = shade(th.fence, 0.85);
      rr(ctx, mx - ts * 0.13, my - ts * 0.2, ts * 0.26, ts * 0.4, ts * 0.06); ctx.fill();
      if (shadow) return;
      ink(ctx);
      ctx.fillStyle = shade(th.fence, 1.2);
      circ(ctx, mx, my - ts * 0.14, ts * 0.08); ctx.fill();
    },
  }),
  desert: fence({
    rails: [0], w: 0.06,
    rail: () => '#e8d3a0',
    post: (ctx, th, mx, my, ts, shadow) => {
      if (!shadow) ctx.fillStyle = th.fence;
      circ(ctx, mx, my, ts * 0.16); ctx.fill();
      if (shadow) return;
      ink(ctx);
      ctx.strokeStyle = shade(th.fence, 0.65); ctx.lineWidth = ts * 0.03;
      circ(ctx, mx, my, ts * 0.08); ctx.stroke();
    },
  }),
  frost: fence({
    rails: [-0.1, 0.1], w: 0.08,
    rail: (th) => th.fence,
    post: (ctx, th, mx, my, ts, shadow) => {
      if (!shadow) ctx.fillStyle = th.fence;
      rr(ctx, mx - ts * 0.12, my - ts * 0.18, ts * 0.24, ts * 0.36, ts * 0.1); ctx.fill();
      if (shadow) return;
      ink(ctx);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(mx, my - ts * 0.14, ts * 0.12, ts * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    },
  }),
  /* Леер — цепь на белых столбиках с тёмной шапкой. Цепь тёмная, а не
     канатная: верёвка уже есть у пустыни, а светлый канат на светлом настиле
     пропадал бы — забор, которого не видно, это невидимая стена. */
  harbor: fence({
    rails: [0], w: 0.08,
    rail: () => '#3b4553',
    links: '#9aa6b5',
    post: (ctx, th, mx, my, ts, shadow) => {
      if (!shadow) ctx.fillStyle = th.fence;
      circ(ctx, mx, my, ts * 0.15); ctx.fill();
      if (shadow) return;
      ink(ctx);
      ctx.fillStyle = '#2f4d6e';
      circ(ctx, mx, my - ts * 0.03, ts * 0.085); ctx.fill();
    },
  }),
  /* Бархатный канат на серебряных стойках, как в музее: канат сливовый (его
     цвет — fence темы), стойка светлая с тёмным шаром. */
  chess: fence({
    rails: [0], w: 0.08,
    rail: (th) => th.fence,
    links: '#a77bb8',
    post: (ctx, th, mx, my, ts, shadow) => {
      if (!shadow) ctx.fillStyle = SILVER;
      circ(ctx, mx, my, ts * 0.15); ctx.fill();
      if (shadow) return;
      ink(ctx);
      ctx.fillStyle = '#4b5470';
      circ(ctx, mx, my - ts * 0.03, ts * 0.075); ctx.fill();
    },
  }),
};

/** Тема → облик → рисовальщик. Чего у темы нет, берётся у рощи — так все темы получают одну сталь. */
const PROPS = {
  grove: { post: mushroom, prop: barrel, fence: FENCES.grove, brittle: pumpkin, steel, box },
  desert: { post: cactus, prop: pot, fence: FENCES.desert, brittle: skull },
  frost: { post: crystal, prop: snowman, fence: FENCES.frost, brittle: frostSkull },
  harbor: { post: anchor, prop: coil, fence: FENCES.harbor, brittle: shell },
  court: { post: starStatue, prop: gift, fence: balustrade, brittle: vase },
  chess: { post: pawn, prop: chessClock, fence: FENCES.chess, brittle: mirror },
};

/** Сколько вариантов у облика. Забору варианты не нужны: его рисунок задают соседи. */
const VARIANTS = { post: 2, prop: 2, brittle: VARIANT.length, steel: 1, box: 1 };

/* ---------- спрайты ---------- */

/**
 * Фигуры, не зависящие от соседей, рисуются один раз в маленький холст и
 * дальше копируются. Хрупкого на карте столкновения по полсотни штук,
 * у каждого десяток кривых с обводкой — это миллисекунды на кадр ради
 * картинки, которая не меняется никогда. Вариантов у облика несколько, так
 * что и холстов на тему выходит меньше десятка.
 *
 * Холст с запасом по разрешению (SPRITE_RES): кадр растягивается под экран,
 * и спрайт в размер тайла на широком мониторе мылился бы. Поле PAD — под тени
 * и рога, выходящие за клетку.
 */
const SPRITE_RES = 3;
const PAD = 0.25;
const sprites = new Map();

/**
 * Неподвижная картинка клетки из кэша. key — всё, от чего картинка зависит,
 * кроме размера тайла; paint(g, x, y, ts) рисует клетку с левым верхним углом
 * в (x, y). Без документа (headless) рисуется сразу в ctx: холстов там нет.
 */
export function drawTileSprite(ctx, key, cx, cy, ts, paint) {
  if (typeof document === 'undefined') { paint(ctx, cx * ts, cy * ts, ts); return; }
  const full = key + ':' + ts;
  let c = sprites.get(full);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(ts * (1 + PAD * 2) * SPRITE_RES);
    const g = c.getContext('2d');
    g.scale(SPRITE_RES, SPRITE_RES);
    paint(g, ts * PAD, ts * PAD, ts);
    sprites.set(full, c);
  }
  const size = ts * (1 + PAD * 2);
  ctx.drawImage(c, cx * ts - ts * PAD, cy * ts - ts * PAD, size, size);
}

export function drawLook(ctx, map, th, look, cx, cy) {
  const ts = map.ts;
  const draw = (PROPS[th.id] && PROPS[th.id][look]) || PROPS.grove[look];
  if (!draw) return;
  const n = VARIANTS[look];
  if (!n) { draw(ctx, th, cx * ts, cy * ts, ts, cx, cy, map); return; }
  const v = hash(cx, cy) % n;
  drawTileSprite(ctx, th.id + ':' + look + ':' + v, cx, cy, ts, (g, x, y) => draw(g, th, x, y, ts, v));
}
