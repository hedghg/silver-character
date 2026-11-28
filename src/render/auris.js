import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/**
 * Облик Ауриса — «Послушник» из mockups/auris-preview.html. Облики Лучистый
 * и Ночник со страницы стали скинами (heroes/skins.js) и нарисованы внизу
 * файла; макет остаётся эталоном для них.
 *
 * Ряса цельная, без тёмного низа и ремня, которые у остальных бойцов
 * обозначают «форму»: с ними он читался как ещё один солдат в зелёном, а
 * белое пятно на траве сразу говорит «это лекарь». По той же причине рюкзак
 * крупный и торчит из-за плеч с обеих сторон — силуэт узнаётся со спины.
 */

const ROBE = '#f4f1e3';
const ROBE_SHADE = '#ddd8c2';
const PACK = '#8a6440';
const PACK_DARK = '#6b4a2f';
const GOLD = '#ffd35a';
const CRYSTAL = '#8bffd0';

function cross(ctx, x, y, s, col) {
  ctx.fillStyle = col;
  rr(ctx, x - s * 0.28, y - s, s * 0.56, s * 2, 1.5); ctx.fill();
  rr(ctx, x - s, y - s * 0.28, s * 2, s * 0.56, 1.5); ctx.fill();
}

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

export function drawRobe(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = ROBE; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  // тень складки со стороны спины — иначе белый торс плоский, как наклейка
  ctx.fillStyle = ROBE_SHADE; ctx.fillRect(face > 0 ? -R : R * 0.45, -R, R * 0.55, R * 2);
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // зелёный крест вместо общей эмблемы класса: на белом он виден лучше
  cross(ctx, face * R * 0.04, R * 0.36, R * 0.17, '#5fae55');
}

/** Рюкзак паломника: вдвое больше общего, клапан и золотой крест. */
export function drawPilgrimPack(ctx, R, lw) {
  ctx.fillStyle = PACK;
  // шире торса (1.44R) с обеих сторон: спереди рюкзак должен торчать из-за обоих плеч
  rr(ctx, -R * 1.02, -R * 0.8, R * 2.0, R * 1.5, R * 0.32); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = PACK_DARK;
  rr(ctx, -R * 1.02, -R * 0.86, R * 2.0, R * 0.44, R * 0.22); ctx.fill(); ink(ctx, lw * 0.75);
  // скатка сверху
  ctx.fillStyle = '#c9b48a';
  rr(ctx, -R * 0.86, -R * 1.12, R * 1.72, R * 0.32, R * 0.16); ctx.fill(); ink(ctx, lw * 0.7);
  cross(ctx, -R * 0.78, -R * 0.1, R * 0.2, GOLD);
}

/** Нимб с мягким свечением; покачивается отдельно от головы. */
export function drawHaloGlow(ctx, r, lw, t) {
  const y = -r - 9 + Math.sin(t * 2.6) * 1.5;
  ctx.save();
  const g = ctx.createRadialGradient(0, y, 0, 0, y, r * 0.95);
  g.addColorStop(0, 'rgba(255,240,160,.45)');
  g.addColorStop(1, 'rgba(255,240,160,0)');
  ctx.fillStyle = g;
  circ(ctx, 0, y, r * 0.95); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, y, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 4 + lw * 2; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
}

/** Румянец и улыбка поверх закрытых «счастливых» глаз. */
export function drawBlush(ctx, r, lw) {
  ctx.fillStyle = 'rgba(255,120,140,.45)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.6, r * 0.3, r * 0.16, r * 0.1, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, r * 0.28, r * 0.2, 0.2, Math.PI - 0.2); ctx.stroke();
}

/** Посох с кристаллом цвета Родника: видно, откуда берётся поле. */
export function drawCrystalStaff(ctx, r, lw) {
  ctx.fillStyle = PACK; rr(ctx, r * 0.2, -3.5, r * 1.15, 7, 3.5); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.save();
  const g = ctx.createRadialGradient(r * 1.5, 0, 0, r * 1.5, 0, 16);
  g.addColorStop(0, 'rgba(139,255,208,.7)');
  g.addColorStop(1, 'rgba(139,255,208,0)');
  ctx.fillStyle = g; circ(ctx, r * 1.5, 0, 16); ctx.fill();
  ctx.restore();
  ctx.fillStyle = CRYSTAL;
  ctx.beginPath(); ctx.moveTo(r * 1.25, 0); ctx.lineTo(r * 1.5, -9); ctx.lineTo(r * 1.78, 0); ctx.lineTo(r * 1.5, 9); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = '#ffffff'; rr(ctx, r * 1.42, -5, 3, 5, 1.5); ctx.fill();
}

/* ---------------- скины (heroes/skins.js) ---------------- */

const SUN = '#e3b948';
const SUN_LIGHT = '#ffe79a';
const NIGHT = '#3b4f9a';
const NIGHT_DARK = '#2a3a76';
const SHADE_PINK = '#ff9fb8';

/* Мягкое свечение. В атлас печётся обычной заливкой, без 'lighter':
   слой лежит на прозрачном, и сложение там ничего не дало бы. */
function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  circ(ctx, x, y, r); ctx.fill();
}

function star5(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const k = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
}

/* ---- Лучистый ---- */

/** Светлая ряса с золотым воротом клином, мятный пояс — цвет Родника. */
export function drawSunRobe(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = '#fbf6e6'; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = ROBE_SHADE; ctx.fillRect(face > 0 ? -R : R * 0.5, -R, R * 0.5, R * 2);
  ctx.fillStyle = SUN;
  ctx.beginPath(); ctx.moveTo(-R * 0.45, -R * 0.2); ctx.lineTo(0, R * 0.34); ctx.lineTo(R * 0.45, -R * 0.2);
  ctx.lineTo(R * 0.3, -R * 0.2); ctx.lineTo(0, R * 0.14); ctx.lineTo(-R * 0.3, -R * 0.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fd9b8'; ctx.fillRect(-R, R * 0.44, R * 2, R * 0.16);
  ctx.fillStyle = '#efe6c8'; ctx.fillRect(-R, R * 0.6, R * 2, R);
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  cross(ctx, face * R * 0.36, R * 0.8, R * 0.12, '#5fae55');
}

/** Золотая накидка за спиной; полы колышутся с частотой 3 рад/с (SWAY в hero.js). */
export function drawSunCape(ctx, R, lw, t) {
  const w = Math.sin(t * 3) * 2.5;
  ctx.fillStyle = SUN;
  ctx.beginPath();
  ctx.moveTo(-R * 0.72, -R * 0.4); ctx.lineTo(R * 0.72, -R * 0.4);
  ctx.quadraticCurveTo(R * 0.55 + w, R * 0.8, R * 0.1, R * 1.05);
  ctx.lineTo(-R * 0.2 + w, R * 0.85); ctx.lineTo(-R * 0.55 + w, R * 1.02);
  ctx.quadraticCurveTo(-R * 0.9 + w, R * 0.4, -R * 0.72, -R * 0.4);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
}

/**
 * Корона лучей за головой — то, по чему Лучистый узнаётся сверху. Стоит
 * неподвижно: медленное вращение из макета в атласе шло бы рывками по
 * кадрам, а крутить её вживую ради украшения — лишняя работа каждый кадр.
 */
export function drawSunRays(ctx, r, lw) {
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i + 0.5) / 12 * Math.PI * 2);
    ctx.fillStyle = i % 2 ? SUN_LIGHT : SUN;
    ctx.beginPath(); ctx.moveTo(-3, -r * 0.9); ctx.lineTo(0, -r * (i % 2 ? 1.42 : 1.64)); ctx.lineTo(3, -r * 0.9); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.5);
    ctx.restore();
  }
}

/** Открытый капюшон с золотой каймой и звездой; лицо остаётся на виду. */
export function drawSunHood(ctx, r, lw) {
  ctx.fillStyle = '#fbf6e6';
  ctx.beginPath();
  ctx.moveTo(-r * 1.02, r * 0.2);
  ctx.bezierCurveTo(-r * 1.15, -r * 1.2, r * 1.15, -r * 1.2, r * 1.02, r * 0.2);
  ctx.bezierCurveTo(r * 0.8, -r * 0.45, -r * 0.8, -r * 0.45, -r * 1.02, r * 0.2);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = SUN; ctx.lineWidth = lw * 0.9;
  ctx.beginPath(); ctx.moveTo(-r * 0.92, r * 0.05); ctx.bezierCurveTo(-r * 0.75, -r * 0.5, r * 0.75, -r * 0.5, r * 0.92, r * 0.05); ctx.stroke();
  ctx.fillStyle = SUN; star5(ctx, 0, -r * 0.78, r * 0.16); ctx.fill(); ink(ctx, lw * 0.5);
}

/** Фонарь на древке: свет атаки выходит из него. Вылет как у посоха. */
export function drawLantern(ctx, r, lw) {
  ctx.fillStyle = '#8a6a3a'; rr(ctx, r * 0.2, -3, r * 0.95, 6, 3); ctx.fill(); ink(ctx, lw * 0.8);
  glow(ctx, r * 1.45, 0, 20, '255,231,154', 0.75);
  ctx.fillStyle = SUN; rr(ctx, r * 1.1, -10, r * 0.7, 20, 4); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = '#fff8d8'; rr(ctx, r * 1.2, -6.5, r * 0.5, 13, 3); ctx.fill();
  ctx.strokeStyle = '#b88a2a'; ctx.lineWidth = lw * 0.4;
  ctx.beginPath(); ctx.moveTo(r * 1.45, -6.5); ctx.lineTo(r * 1.45, 6.5); ctx.stroke();
  ctx.fillStyle = SUN; circ(ctx, r * 1.9, 0, 3); ctx.fill(); ink(ctx, lw * 0.5);
}

/* ---- Ночник ---- */

/** Пижама со звёздами. Руки у Ночника — её рукава (skin.hands). */
export function drawPajamas(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = NIGHT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = NIGHT_DARK; ctx.fillRect(-R, R * 0.52, R * 2, R);
  ctx.fillStyle = '#6f84d6'; ctx.fillRect(-R, -R * 0.14, R * 2, R * 0.16);
  ctx.fillStyle = GOLD;
  for (const [x, y, k] of [[-0.4, 0.2, 0.1], [0.3, 0.1, 0.08], [0.05, 0.62, 0.1], [-0.38, 0.76, 0.07], [0.46, 0.66, 0.08]]) {
    star5(ctx, R * x * face, R * y, R * k); ctx.fill();
  }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
}

/** Шнур с вилкой вместо хвоста; покачивается с частотой 2.4 рад/с. */
export function drawPlugCord(ctx, R, lw, t) {
  const sw = Math.sin(t * 2.4) * R * 0.15;
  ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.4, R * 0.5);
    ctx.bezierCurveTo(-R * 1.4, R * 0.9, -R * 1.5 + sw, -R * 0.1, -R * 1.1 + sw, -R * 0.35);
  };
  path(); ctx.strokeStyle = TH.outline; ctx.lineWidth = R * 0.16 + lw * 2; ctx.stroke();
  path(); ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = R * 0.16; ctx.stroke();
  ctx.save(); ctx.translate(-R * 1.1 + sw, -R * 0.35); ctx.rotate(-0.9);
  ctx.fillStyle = '#e8e8e8'; rr(ctx, -R * 0.2, -R * 0.36, R * 0.4, R * 0.36, 3); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = '#c9a24a';
  for (const s of [-1, 1]) { rr(ctx, s * R * 0.1 - 1.2, -R * 0.62, 2.4, R * 0.28, 1); ctx.fill(); ink(ctx, lw * 0.4); }
  ctx.restore();
}

/**
 * Свечение вокруг головы-лампочки, позади неё. Дышит с частотой 3 рад/с.
 * Радиус не больше рамки головы в атласе (BOX.head в hero.js): обрезанный
 * край свечения читался бы квадратом.
 */
export function drawBulbGlow(ctx, r, t) {
  glow(ctx, 0, 0, r * 1.85, '255,243,176', 0.5 + Math.sin(t * 3) * 0.12);
}

/**
 * Лицо лампочки — обычное для ростера: круглые глаза рисует drawEyes, здесь
 * короткий рот и цоколь снизу. Нить накаливания из макета вместо лица не
 * взята по тому же правилу, по которому отвергли мультяшное лицо Тины: лицо
 * у всех бойцов одно, отличает их то, что вокруг него.
 */
export function drawBulbFace(ctx, r, lw) {
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.16, r * 0.4); ctx.quadraticCurveTo(0, r * 0.5, r * 0.16, r * 0.4); ctx.stroke();
  ctx.fillStyle = '#c9ced6'; rr(ctx, -r * 0.4, r * 0.8, r * 0.8, r * 0.3, 3); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.strokeStyle = shade('#c9ced6', 0.7); ctx.lineWidth = lw * 0.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.34, r * 0.95); ctx.lineTo(r * 0.34, r * 0.95); ctx.stroke();
}

/** Абажур в складку с бахромой. */
export function drawLampshade(ctx, r, lw) {
  const top = -r;
  ctx.fillStyle = SHADE_PINK;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, top - r * 0.55); ctx.lineTo(r * 0.5, top - r * 0.55);
  ctx.lineTo(r * 1.1, top + r * 0.28); ctx.lineTo(-r * 1.1, top + r * 0.28);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  ctx.strokeStyle = '#e3708f'; ctx.lineWidth = lw * 0.5;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath(); ctx.moveTo(i * r * 0.14, top - r * 0.52); ctx.lineTo(i * r * 0.3, top + r * 0.25); ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  for (let i = -5; i <= 5; i++) { circ(ctx, i * r * 0.2, top + r * 0.36, 1.8); ctx.fill(); }
}

/** Настольная лампа в руке: абажур по прицелу, свет — оттуда. */
export function drawLamp(ctx, r, lw) {
  ctx.fillStyle = '#c9ced6'; rr(ctx, r * 0.2, -2.5, r * 1.25, 5, 2.5); ctx.fill(); ink(ctx, lw * 0.7);
  glow(ctx, r * 1.7, 0, 18, '255,241,168', 0.8);
  ctx.fillStyle = SHADE_PINK;
  ctx.beginPath(); ctx.moveTo(r * 1.35, -5); ctx.lineTo(r * 1.35, 5); ctx.lineTo(r * 1.72, 10); ctx.lineTo(r * 1.72, -10); ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = '#fff6c2'; circ(ctx, r * 1.78, 0, 4); ctx.fill();
}
