import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Трубик — облик D из mockups/trubik-concepts.html: заводила в бандане.
 * Облик C оттуда же, «Уличный трубач», стал скином (heroes/skins.js):
 * панама, комбинезон и жестяной раструб — те же функции с другим видом.
 * Всё рисуется в тех же локальных единицах, что и drawHero (R = 16), и
 * вызывается оттуда по ключам skin — порядок слоёв общий для всех бойцов.
 *
 * Цвета одежды живут здесь, а не в цвете бойца: латунь `color` нужна ауре
 * и команде, а лоскутный костюм держится как раз на том, что куски разные.
 */

const TAU = Math.PI * 2;

const SHIRT = '#efe3c8';
const VEST = '#6f8a3c';
const PANTS = '#4f6f9a';
const PATCHES = ['#c9543f', '#3f7fb5', '#e0b43a'];
const CLOTH = '#2f6fb0';          // бандана
const BRASS = '#efc24e';
const ROPE = '#c8a86a';
const ROPE_DARK = '#8d6f3c';
const FLAGS = ['#e63946', '#ffd23f', '#3a86ff'];
/* Уличный трубач (скин): жесть раструба и два флажка вместо трёх. */
const TIN = '#aab4bd';
const STREET_FLAGS = ['#3a86ff', '#ffd23f'];
/* Горн капельмейстера (скин): тот же латунный, но начищенный до золота,
   а флажки — алые и белые, под цвет мундира. */
const GOLD = '#ffd54a';
const PARADE_FLAGS = ['#c7352f', '#f4f1e8', '#c7352f'];

/* Сапоги из разных пар: левый кожаный, правый — от чужого комплекта. */
export const BOOTS = ['#6b4a2f', '#5c6470'];

/* Строчка по краю заплаты: без неё заплата читается просто цветным пятном. */
function stitch(ctx, x, y, w, h) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 0.7;
  ctx.setLineDash([1.4, 1.4]);
  ctx.strokeRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4);
  ctx.restore();
}

function patch(ctx, x, y, w, h, col, rot, lw) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot);
  ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.45; ctx.strokeRect(-w / 2, -h / 2, w, h);
  stitch(ctx, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/**
 * Вещмешок за спиной и флажок из него на древке. Вылет тот же, что у ранца
 * Ампера: дальше за силуэт не уходит. Сзади — это −x, кадр уже отзеркален
 * по взгляду.
 */
export function drawDuffel(ctx, r, lw, t) {
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.05); ctx.lineTo(-r * 1.02, -r * 0.95); ctx.stroke();
  ctx.strokeStyle = ROPE_DARK; ctx.lineWidth = 1.8; ctx.stroke();
  const w = Math.sin(t * 3.2) * 1.4;
  ctx.fillStyle = FLAGS[0];
  ctx.beginPath(); ctx.moveTo(-r * 1.02, -r * 0.95); ctx.lineTo(-r * 1.5, -r * 0.86 + w); ctx.lineTo(-r * 0.98, -r * 0.68); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.6);
  ctx.save(); ctx.translate(-r * 0.8, r * 0.18); ctx.rotate(-0.25);
  ctx.fillStyle = '#c9b48a';
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.3, r * 0.44, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.85);
  patch(ctx, -r * 0.16, -r * 0.05, r * 0.24, r * 0.2, PATCHES[1], 0.2, lw);
  ctx.strokeStyle = ROPE_DARK; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.22, -r * 0.3); ctx.lineTo(r * 0.22, -r * 0.3); ctx.stroke();
  ctx.restore();
}

/**
 * Лоскутная одежда: рубаха, жилетка клином, рваные штаны, пояс из верёвки.
 * Габарит торса тот же, что у всех, — меняется только роспись. `kind` —
 * 'overalls' у скина: красная рубаха и комбинезон на одной лямке.
 */
export function drawPatchwork(ctx, r, lw, face, kind = 'vest') {
  const path = () => rr(ctx, -r * 0.72, -r * 0.12, r * 1.44, r * 1.02, r * 0.5);
  path(); ctx.fillStyle = kind === 'overalls' ? '#d9564a' : SHIRT; ctx.fill();
  ctx.save(); path(); ctx.clip();

  /* штаны; низ рваный — зубцами, а не ровной кромкой, как у формы Финна */
  ctx.fillStyle = PANTS; ctx.fillRect(-r, r * 0.46, r * 2, r);
  ctx.fillStyle = shade(PANTS, 0.62);
  ctx.beginPath(); ctx.moveTo(-r, r);
  for (let i = 0; i <= 10; i++) ctx.lineTo(-r + i * r * 0.2, r * (i & 1 ? 0.72 : 0.84));
  ctx.lineTo(r, r); ctx.closePath(); ctx.fill();

  if (kind === 'overalls') overalls(ctx, r, lw);
  else {
    /* жилетка расходится клином, рубаха видна посередине */
    ctx.fillStyle = VEST;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.1, r * 0.46); ctx.lineTo(s * r * 0.3, -r * 0.12);
      ctx.lineTo(s * r, -r * 0.12); ctx.lineTo(s * r, r * 0.46); ctx.closePath();
      ctx.fill(); ink(ctx, lw * 0.5);
    }
    patch(ctx, -r * 0.64, r * 0.02, r * 0.26, r * 0.24, PATCHES[1], -0.12, lw);
    patch(ctx, r * 0.38, r * 0.12, r * 0.22, r * 0.2, PATCHES[2], 0.15, lw);
  }

  /* заплата на колене и эмблема Поддержки на другой штанине */
  patch(ctx, -face * r * 0.36 - r * 0.12, r * 0.56, r * 0.24, r * 0.18, PATCHES[0], 0.1, lw);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  const ex = face * r * 0.34, ey = r * 0.66;
  ctx.beginPath(); ctx.moveTo(ex - 2.4, ey); ctx.lineTo(ex + 2.4, ey); ctx.moveTo(ex, ey - 2.4); ctx.lineTo(ex, ey + 2.4); ctx.stroke();

  /* пояс из верёвки: скрученная полоса и узел сбоку с двумя концами */
  ctx.fillStyle = ROPE; ctx.fillRect(-r, r * 0.4, r * 2, r * 0.13);
  ctx.strokeStyle = ROPE_DARK; ctx.lineWidth = 0.9;
  for (let x = -r; x < r; x += r * 0.14) {
    ctx.beginPath(); ctx.moveTo(x, r * 0.53); ctx.lineTo(x + r * 0.1, r * 0.4); ctx.stroke();
  }
  ctx.restore();
  path(); ink(ctx, lw);

  const kx = face * r * 0.46;
  ctx.fillStyle = ROPE;
  circ(ctx, kx, r * 0.47, r * 0.1); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(kx, r * 0.52); ctx.lineTo(kx + face * r * 0.06, r * 0.78);
  ctx.moveTo(kx, r * 0.52); ctx.lineTo(kx - face * r * 0.1, r * 0.74); ctx.stroke();
  ctx.strokeStyle = ROPE; ctx.lineWidth = 1.3; ctx.stroke();
}

/**
 * Весёлое лицо: высокие брови, широкая улыбка с щербинкой, веснушки и
 * румянец. Когда дует — щёки надуты, рот собран в точку (puff от 0 до 1).
 */
export function drawBuglerFace(ctx, r, lw, dx, dy, skin, puff) {
  const ey = -r * 0.04;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(s * r * 0.34, ey, r * 0.21, r * 0.25 * (1 - puff * 0.35), 0, 0, TAU);
    ctx.fill(); ink(ctx, lw * 0.7);
    ctx.fillStyle = '#16233a';
    circ(ctx, s * r * 0.34 + dx * 0.5, ey + dy * 0.5, r * 0.12 * (1 - puff * 0.25)); ctx.fill();
    ctx.fillStyle = '#fff';
    circ(ctx, s * r * 0.34 + dx * 0.5 - r * 0.04, ey + dy * 0.5 - r * 0.05, r * 0.035); ctx.fill();
  }
  /* Румянец: без него телесная кожа на траве читается восковой. */
  ctx.fillStyle = 'rgba(255, 96, 96, .26)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.56, r * 0.3, r * 0.17, r * 0.1, 0, 0, TAU); ctx.fill(); }
  /* брови дугой и высоко: без них лицо не «заводила», а просто круглое */
  ctx.strokeStyle = '#6b4226'; ctx.lineWidth = lw * 1.1; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(s * r * 0.34, ey + r * 0.02 - puff * r * 0.05, r * 0.32, -Math.PI * 0.78, -Math.PI * 0.22); ctx.stroke();
  }
  ctx.fillStyle = shade(skin, 0.72);
  for (const s of [-1, 1]) {
    for (const [fx, fy] of [[0.5, 0.3], [0.64, 0.24], [0.6, 0.38]]) { circ(ctx, s * r * fx, r * fy, r * 0.035); ctx.fill(); }
  }
  if (puff > 0.05) {
    ctx.fillStyle = shade(skin, 1.12);
    for (const s of [-1, 1]) {
      circ(ctx, s * r * 0.56, r * 0.42, r * 0.2 * puff + r * 0.06); ctx.fill(); ink(ctx, lw * 0.55);
    }
    ctx.fillStyle = '#5a1f2a';
    circ(ctx, 0, r * 0.46, r * 0.08); ctx.fill();
    return;
  }
  ctx.fillStyle = '#5a1f2a';
  ctx.beginPath(); ctx.moveTo(-r * 0.34, r * 0.26); ctx.quadraticCurveTo(0, r * 0.84, r * 0.34, r * 0.26); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.6);
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#ff8fa3';
  ctx.beginPath(); ctx.ellipse(0, r * 0.54, r * 0.18, r * 0.1, 0, 0, TAU); ctx.fill();
  /* щербинка между передними зубами */
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r * 0.26, r * 0.24, r * 0.23, r * 0.1);
  ctx.fillRect(r * 0.03, r * 0.24, r * 0.23, r * 0.1);
  ctx.restore();
}

/* Волосы из-под банданы. Копна рисуется до круга головы: голова закрывает
   её середину, и снаружи остаются только вихры на затылке. Без волос голова
   под банданой читалась лысой. */
export function drawHairBack(ctx, r, lw, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.6);
  for (const [x, y] of [[-0.9, -0.62], [-1.14, -0.5], [-0.96, -0.36], [-1.24, -0.22], [-0.98, -0.08], [-1.16, 0.1], [-0.86, 0.12], [-0.92, 0.34], [-0.5, 0.1]]) {
    ctx.lineTo(x * r, y * r);
  }
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.8);
}

/* Спереди — чуб между бровями и прядь у виска. Сплошная чёлка легла бы на
   брови, а на них держится всё весёлое выражение лица. */
export function drawHairFront(ctx, r, lw, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -r * 0.46);
  ctx.quadraticCurveTo(-r * 0.24, -r * 0.2, r * 0.03, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.04, -r * 0.26, r * 0.2, -r * 0.46);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.beginPath();
  ctx.moveTo(r * 0.7, -r * 0.46); ctx.lineTo(r * 0.98, -r * 0.46);
  ctx.lineTo(r * 0.92, -r * 0.16); ctx.lineTo(r * 0.82, -r * 0.3); ctx.lineTo(r * 0.74, -r * 0.2);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, -r * 0.46); ctx.lineTo(-r * 0.72, -r * 0.46);
  ctx.lineTo(-r * 0.8, -r * 0.1); ctx.lineTo(-r * 0.96, -r * 0.18);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.4); ctx.quadraticCurveTo(-r * 0.14, -r * 0.24, 0, -r * 0.16); ctx.stroke();
}

/**
 * Бандана в белый горох: купол до середины лба, узел на затылке и два
 * хвостика, которые треплет ветер. Не путать с банданой Ампера (hat
 * 'bandana' в hero.js) — та закрывает лоб целиком и несёт гогглы.
 */
export function drawDotBandana(ctx, r, lw, t) {
  const fl = Math.sin(t * 5) * r * 0.06;
  ctx.fillStyle = CLOTH;
  for (const [dy, len] of [[-0.02, 0.5], [0.16, 0.42]]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.88, -r * 0.46);
    ctx.lineTo(-r * (0.9 + len), -r * (0.3 - dy) + fl); ctx.lineTo(-r * (0.84 + len * 0.7), -r * (0.14 - dy) + fl);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  }
  const cap = () => { ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.99, r * 0.68, 0, Math.PI, 0); ctx.closePath(); };
  cap(); ctx.fill(); ink(ctx, lw);
  ctx.save(); cap(); ctx.clip();
  ctx.fillStyle = '#ffffff';
  for (const [px, py] of [[-0.6, -0.6], [-0.2, -0.85], [0.25, -0.62], [0.62, -0.78], [-0.1, -0.5], [0.05, -1.05], [0.72, -0.5], [-0.72, -0.8]]) {
    circ(ctx, px * r, py * r, r * 0.07); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = CLOTH; circ(ctx, -r * 0.9, -r * 0.44, r * 0.13); ctx.fill(); ink(ctx, lw * 0.6);
}

/**
 * Латунный горн: мундштук у рук, петля трубки над основным коленом, раструб
 * по прицелу. Флажки висят на шнурке под трубкой и всегда книзу — поэтому
 * кадр отзеркален по вертикали, когда боец смотрит влево (`face`). Вылет
 * раструба ≈1.3R от кисти, как у якоря Финна, дальше не уходит.
 * blow — сила сигнала от 0 до 1: раструб раздувается, флажки трепещут.
 */
export function drawHorn(ctx, r, lw, t, face, blow, kind = 'brass') {
  const tin = kind === 'funnel';
  const gold = kind === 'gold';
  const flags = tin ? STREET_FLAGS : gold ? PARADE_FLAGS : FLAGS;
  const metal = gold ? GOLD : BRASS;
  ctx.save();
  ctx.scale(1, face);
  const dark = shade(metal, 0.6);
  ctx.lineCap = 'round';
  const tube = (w, c) => {
    ctx.strokeStyle = c; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(r * 0.02, 0); ctx.lineTo(r * 0.96, 0); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(r * 0.5, -r * 0.26, r * 0.4, r * 0.22, 0, 0, TAU); ctx.stroke();
  };
  tube(6.6, TH.outline); tube(3.6, metal);
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(r * 0.1, -1); ctx.lineTo(r * 0.9, -1); ctx.stroke();
  if (tin) {
    /* верёвочная обмотка — трубку чинили на ходу */
    ctx.strokeStyle = ROPE; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { const x = r * (0.62 + i * 0.07); ctx.beginPath(); ctx.moveTo(x, -3); ctx.lineTo(x + 2, 3); ctx.stroke(); }
  }
  ctx.fillStyle = dark; rr(ctx, -r * 0.14, -2.6, r * 0.22, 5.2, 2); ctx.fill(); ink(ctx, lw * 0.6);

  /* Раструб: латунный — плавной дудкой, жестяной — прямой воронкой с вмятиной.
     Длина и ширина одни и те же: конус атаки у обоих одинаковый. */
  const bx = r * 0.9, L = r * 0.62, h0 = r * 0.13, h1 = r * 0.48 * (1 + blow * 0.14);
  const bell = tin ? TIN : metal;
  ctx.beginPath();
  if (tin) {
    ctx.moveTo(bx, -h0); ctx.lineTo(bx + L, -h1); ctx.lineTo(bx + L, h1); ctx.lineTo(bx, h0);
  } else {
    ctx.moveTo(bx, -h0); ctx.quadraticCurveTo(bx + L * 0.62, -h0, bx + L, -h1);
    ctx.lineTo(bx + L, h1); ctx.quadraticCurveTo(bx + L * 0.62, h0, bx, h0);
  }
  ctx.closePath();
  ctx.fillStyle = bell; ctx.fill(); ink(ctx, lw);
  if (tin) {
    ctx.strokeStyle = '#6f7a84'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx + L * 0.45, -h1 * 0.55); ctx.quadraticCurveTo(bx + L * 0.55, -h1 * 0.2, bx + L * 0.7, -h1 * 0.45); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bx + 2, -h0 + 1.2); ctx.lineTo(bx + L - 2, -h1 + 2.2); ctx.stroke();
  ctx.fillStyle = shade(bell, 0.45);
  ctx.beginPath(); ctx.ellipse(bx + L, 0, r * 0.09, h1, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8);
  if (blow > 0) {
    ctx.fillStyle = 'rgba(255, 244, 200,' + (blow * 0.9).toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(bx + L, 0, r * 0.07, h1 * 0.8, 0, 0, TAU); ctx.fill();
  }

  /* флажки на шнурке: когда горн гудит, трепещут чаще и шире */
  const n = flags.length;
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(r * 0.18, 1.5); ctx.quadraticCurveTo(r * 0.5, r * 0.22, r * 0.86, 1.5); ctx.stroke();
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const fx = r * (0.18 + k * 0.68), fy = 1.5 + Math.sin(k * Math.PI) * r * 0.16;
    const sway = Math.sin(t * (3 + blow * 22) + i * 1.3) * (0.22 + blow * 0.45) - blow * 0.35;
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(sway);
    ctx.fillStyle = flags[i];
    ctx.beginPath(); ctx.moveTo(-r * 0.11, 0); ctx.lineTo(r * 0.11, 0); ctx.lineTo(0, r * 0.4); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.55);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.moveTo(-r * 0.06, r * 0.06); ctx.lineTo(r * 0.06, r * 0.06); ctx.lineTo(0, r * 0.18); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Нота: головка, штиль и флажок. Шрифтовой ♪ есть не везде — рисуем сами. */
export function drawNote(ctx, x, y, s, col, a, double = false) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  const stems = double ? [0, s * 1.1] : [0];
  for (const pass of [[TH.outline, 4.2], [col, 2]]) {
    ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1];
    ctx.beginPath();
    for (const dx of stems) { ctx.moveTo(dx + s * 0.5, 0); ctx.lineTo(dx + s * 0.5, -s * 1.7); }
    if (double) { ctx.moveTo(s * 0.5, -s * 1.7); ctx.lineTo(s * 1.6, -s * 1.9); }
    else { ctx.moveTo(s * 0.5, -s * 1.7); ctx.quadraticCurveTo(s * 1.3, -s * 1.3, s * 1.0, -s * 0.8); }
    ctx.stroke();
  }
  for (const dx of stems) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(dx, 0, s * 0.62, s * 0.46, -0.4, 0, TAU); ctx.fill(); ink(ctx, 2);
  }
  ctx.restore();
}

const frac = (v) => v - Math.floor(v);

/**
 * Боевой марш вместо искр ускорения: шевроны «шагом» за спиной и нота над
 * головой. Видно обеим сторонам — иначе ускорение решало бы погоню втихую.
 * Рисуется в локальных единицах бойца, центр — середина фигуры.
 */
export function drawMarch(ctx, r, left, t, face, lw) {
  const a = Math.min(1, left * 4);
  ctx.save();
  const base = ctx.globalAlpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const off = frac(t * 2.2 + i / 3);
    const cx = -face * (r * 1.2 + off * r * 1.1), cy = r * 0.7;
    ctx.globalAlpha = base * a * (1 - off);
    for (const pass of [[TH.outline, lw * 1.4], ['#ffb45a', lw * 0.75]]) {
      ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1];
      ctx.beginPath();
      ctx.moveTo(cx - face * 3, cy - 5); ctx.lineTo(cx + face * 3, cy); ctx.lineTo(cx - face * 3, cy + 5);
      ctx.stroke();
    }
  }
  ctx.restore();
  drawNote(ctx, face * r * 1.1, -r * 2.2 + Math.sin(t * 8) * 2, 5, '#ffd98a', a);
}

/* ---------------- скин «Уличный трубач» (heroes/skins.js) ---------------- */

/* Комбинезон на одной лямке: вторая расстёгнута и болтается, через грудь —
   гирлянда флажков. Рисуется внутри контура торса, до пояса. */
function overalls(ctx, r, lw) {
  ctx.fillStyle = PANTS;
  rr(ctx, -r * 0.38, r * 0.02, r * 0.76, r * 0.5, r * 0.08); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.strokeStyle = PANTS; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.06); ctx.lineTo(-r * 0.46, -r * 0.14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.3, r * 0.06); ctx.lineTo(r * 0.42, r * 0.3); ctx.stroke();
  ctx.fillStyle = TH.accent;
  circ(ctx, -r * 0.28, r * 0.1, 1.4); ctx.fill();
  patch(ctx, -r * 0.14, r * 0.14, r * 0.26, r * 0.2, PATCHES[0], 0.1, lw);
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-r * 0.72, -r * 0.08); ctx.quadraticCurveTo(0, r * 0.34, r * 0.72, -r * 0.02); ctx.stroke();
  const cols = ['#ffd23f', '#3a86ff', '#e63946', '#7dffa8', '#ffd23f'];
  for (let i = 0; i < 5; i++) {
    const k = (i + 0.5) / 5;
    const x = -r * 0.72 + k * r * 1.44;
    const y = (1 - k) * (1 - k) * -r * 0.08 + 2 * k * (1 - k) * r * 0.34 + k * k * -r * 0.02;
    ctx.fillStyle = cols[i];
    ctx.beginPath(); ctx.moveTo(x - r * 0.1, y); ctx.lineTo(x + r * 0.1, y); ctx.lineTo(x, y + r * 0.2); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.35);
  }
}

/**
 * Панама из парусины с флажком за лентой. Поля узкие: широкие ложились на
 * брови, и весёлое лицо становилось хмурым. Флажок треплется с частотой
 * 3.4 рад/с (SWAY в hero.js) и торчит над макушкой — это силуэт скина сверху.
 */
export function drawBucket(ctx, r, lw, t) {
  const hat = '#d8cfb4';
  ctx.fillStyle = hat;
  ctx.beginPath();
  ctx.moveTo(-r * 0.74, -r * 0.54); ctx.lineTo(-r * 0.56, -r * 1.2);
  ctx.quadraticCurveTo(0, -r * 1.34, r * 0.56, -r * 1.2); ctx.lineTo(r * 0.74, -r * 0.54);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = ROPE_DARK; ctx.fillRect(-r * 0.7, -r * 0.74, r * 1.4, r * 0.14);
  patch(ctx, r * 0.12, -r * 1.12, r * 0.26, r * 0.22, PATCHES[1], -0.15, lw);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.46, -r * 0.7); ctx.lineTo(-r * 0.74, -r * 1.56); ctx.stroke();
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = FLAGS[0];
  const w = Math.sin(t * 3.4) * 1.2;
  ctx.beginPath(); ctx.moveTo(-r * 0.74, -r * 1.56); ctx.lineTo(-r * 1.16, -r * 1.44 + w); ctx.lineTo(-r * 0.7, -r * 1.3); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.55);
  ctx.fillStyle = shade(hat, 0.86);
  ctx.beginPath(); ctx.ellipse(r * 0.04, -r * 0.56, r * 1.14, r * 0.17, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.9);
}
