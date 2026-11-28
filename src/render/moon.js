import { rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Нилла «Лунная ведьма» (heroes/skins.js): шляпа цвета ночи с серпом
 * луны вместо заплаты, кафтан со звёздами и серебряные весы с лунным флаконом.
 * Размеры — в тех же локальных единицах, что drawHero (R = 16), и внутри тех
 * же контуров торса и головы: скин не меняет ни габарита, ни точки, откуда
 * летит стакан.
 *
 * Силуэт шляпы повторяет базовый — тулья с крючком, широкие поля —
 * потому что по нему Нилла и узнают; лицо с усталыми огоньками и метла за
 * спиной остаются теми же. Новое здесь — цвет (индиго вместо сланца) и серп
 * луны, а стакан-флакон в полёте подхватывает его (render/flair.js, `lunar`).
 */

const HAT = '#33336b';
const HAT_D = '#232349';
const MOON = '#f4e9b4';
const ROBE = '#2b2d5c';
const ROBE_D = '#1d1e40';
const SILVER = '#cfd6e6';
const CORD = '#2c3f47';

/** Серп: два круга, один вычитает другой, — рисуется как путь, без клипа. */
function crescent(ctx, x, y, r, tilt = 0) {
  ctx.beginPath();
  ctx.arc(x, y, r, tilt + Math.PI * 0.2, tilt + Math.PI * 1.8, false);
  ctx.arc(x + r * 0.42 * Math.cos(tilt + 0.1), y + r * 0.42 * Math.sin(tilt + 0.1), r * 0.78, tilt + Math.PI * 1.75, tilt + Math.PI * 0.25, true);
  ctx.closePath();
}

/** Кафтан: индиго с блёстками звёзд и серебряным кантом. */
export function drawNightRobe(ctx, R, lw) {
  const path = () => rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5);
  path(); ctx.fillStyle = ROBE; ctx.fill();
  ctx.save(); path(); ctx.clip();
  ctx.fillStyle = ROBE_D; ctx.fillRect(-R, R * 0.55, R * 2, R);
  ctx.fillStyle = SILVER; ctx.fillRect(-R, R * 0.5, R * 2, R * 0.07);
  ctx.fillStyle = MOON;
  for (const [x, y, s] of [[-0.45, 0.1, 1.5], [0.35, 0.22, 1.2], [-0.1, 0.36, 1.1], [0.55, -0.02, 1.0], [-0.55, 0.38, 1.0]]) {
    circ(ctx, R * x, R * y, s); ctx.fill();
  }
  // серебряная застёжка-серп на груди
  ctx.restore();
  path(); ink(ctx, lw);
  ctx.fillStyle = MOON; crescent(ctx, 0, R * 0.05, R * 0.16); ctx.fill(); ink(ctx, lw * 0.5);
}

/**
 * Шляпа: тот же изогнутый колпак и поля, что у базовой, но цвета ночи; на
 * тулье — серп луны, на полях — две звезды. Бледное пятно на поле
 * сохранено: оно держит рисунок «узнаваемым» в мелком масштабе.
 */
export function drawMoonHat(ctx, r, lw) {
  ctx.fillStyle = HAT;
  ctx.beginPath();
  ctx.moveTo(-r * 0.88, -r * 0.62);
  ctx.quadraticCurveTo(-r * 0.80, -r * 1.68, r * 0.26, -r * 1.98);
  ctx.quadraticCurveTo(r * 1.06, -r * 2.22, r * 1.24, -r * 1.72);
  ctx.quadraticCurveTo(r * 1.28, -r * 1.28, r * 0.98, -r * 1.18);
  ctx.quadraticCurveTo(r * 0.98, -r * 1.56, r * 0.62, -r * 1.52);
  ctx.quadraticCurveTo(r * 0.52, -r * 1.06, r * 0.92, -r * 0.54);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);

  ctx.fillStyle = MOON; crescent(ctx, -r * 0.1, -r * 1.35, r * 0.34, -0.5); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.fillStyle = HAT_D; rr(ctx, -r * 0.76, -r * 0.88, r * 1.56, r * 0.34, r * 0.16); ctx.fill();

  ctx.fillStyle = HAT;
  ctx.beginPath();
  ctx.moveTo(-r * 1.78, -r * 0.10);
  ctx.quadraticCurveTo(-r * 0.90, -r * 0.72, 0, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.90, -r * 0.72, r * 1.78, -r * 0.10);
  ctx.quadraticCurveTo(r * 0.85, r * 0.08, 0, -r * 0.22);
  ctx.quadraticCurveTo(-r * 0.85, r * 0.08, -r * 1.78, -r * 0.10);
  ctx.closePath(); ctx.fill(); ink(ctx, lw);

  ctx.fillStyle = SILVER;
  ctx.beginPath(); ctx.ellipse(-r * 1.02, -r * 0.36, r * 0.28, r * 0.16, -0.24, 0, TAU); ctx.fill(); ink(ctx, lw * 0.45);
  ctx.fillStyle = MOON;
  for (const [x, y, s] of [[r * 0.9, -r * 0.34, 1.6], [r * 0.3, -r * 0.52, 1.2], [r * 1.38, -r * 0.18, 1.1]]) { circ(ctx, x, y, s); ctx.fill(); }
}

/** Лунные весы: те же коромысло и чашка, но серебряные, а на плече — флакон-месяц. */
export function drawMoonScale(ctx, s, lw, t) {
  ctx.save();
  ctx.rotate(Math.sin(t * 2.2) * 0.05);
  ctx.strokeStyle = '#1a1a33'; ctx.lineWidth = lw * 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 1.05, 0); ctx.lineTo(s * 1.05, 0); ctx.stroke();
  ctx.strokeStyle = SILVER; ctx.lineWidth = lw * 0.9;
  ctx.beginPath(); ctx.moveTo(-s * 1.05, 0); ctx.lineTo(s * 1.05, 0); ctx.stroke();

  // чашка
  ctx.strokeStyle = CORD; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(s * 1.0, 0); ctx.lineTo(s * 0.86, s * 0.52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 1.0, 0); ctx.lineTo(s * 1.14, s * 0.52); ctx.stroke();
  ctx.fillStyle = '#6b7396';
  ctx.beginPath(); ctx.moveTo(s * 0.80, s * 0.52); ctx.lineTo(s * 1.20, s * 0.52); ctx.lineTo(s * 1.08, s * 0.80); ctx.lineTo(s * 0.92, s * 0.80); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);

  // флакон: тёмное синее стекло и золотой серп вместо капли
  ctx.strokeStyle = CORD; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(-s * 1.0, 0); ctx.lineTo(-s * 1.0, s * 0.34); ctx.stroke();
  ctx.save(); ctx.translate(-s * 1.0, s * 0.72);
  const k = s * 0.48;
  const heart = () => {
    ctx.beginPath();
    ctx.moveTo(0, k * 0.82);
    ctx.bezierCurveTo(-k * 1.05, k * 0.05, -k * 0.7, -k * 0.72, 0, -k * 0.2);
    ctx.bezierCurveTo(k * 0.7, -k * 0.72, k * 1.05, k * 0.05, 0, k * 0.82);
    ctx.closePath();
  };
  ctx.fillStyle = '#4a4f9a'; heart(); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.fillStyle = MOON; crescent(ctx, 0, k * 0.1, k * 0.32, 0.4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-k * 0.35, -k * 0.1, k * 0.14, k * 0.28, -0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4a4f9a'; rr(ctx, -k * 0.14, -k * 0.55, k * 0.28, k * 0.3, k * 0.06); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = SILVER; rr(ctx, -k * 0.17, -k * 0.72, k * 0.34, k * 0.22, k * 0.06); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.restore();
  ctx.restore();
}

/**
 * Плащ за спиной: ночное сукно, по подолу серебряная кайма и созвездие,
 * застёжка-серп у шеи. Плащ — главное, что отличает этот скин от простой
 * перекраски базового Нилла: фигура с ним шире и «ночнее». Метла остаётся
 * за спиной поверх плаща, её рисует тот, кто зовёт эту функцию (hero.js).
 */
export function drawMoonCloak(ctx, R, lw, t) {
  const w = Math.sin(t * 2.4) * 1.6;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-R * 0.78, -R * 0.4); ctx.lineTo(R * 0.7, -R * 0.4);
    ctx.quadraticCurveTo(R * 0.8 + w, R * 0.6, R * 0.55 + w, R * 1.15);
    ctx.lineTo(R * 0.2 + w, R * 0.98); ctx.lineTo(-R * 0.1 + w, R * 1.18); ctx.lineTo(-R * 0.4 + w, R * 0.98);
    ctx.lineTo(-R * 0.75 + w, R * 1.12);
    ctx.quadraticCurveTo(-R * 1.15, R * 0.5, -R * 0.78, -R * 0.4);
    ctx.closePath();
  };
  shape(); ctx.fillStyle = ROBE_D; ctx.fill();
  ctx.save(); shape(); ctx.clip();
  ctx.fillStyle = SILVER; ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.moveTo(-R * 1.2, R * 0.86); ctx.lineTo(R * 1.0, R * 0.86); ctx.lineTo(R * 1.0, R * 0.95); ctx.lineTo(-R * 1.2, R * 0.95); ctx.fill();
  ctx.globalAlpha = 1;
  // созвездие: четыре звезды, соединённые тонкой линией
  const pts = [[-0.7, 0.2], [-0.35, 0.5], [0.05, 0.3], [0.4, 0.66]];
  ctx.strokeStyle = 'rgba(244,233,180,.55)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(R * x + w * 0.4, R * y) : ctx.moveTo(R * x + w * 0.4, R * y))); ctx.stroke();
  ctx.fillStyle = MOON;
  for (const [x, y] of pts) { circ(ctx, R * x + w * 0.4, R * y, 1.5); ctx.fill(); }
  ctx.restore();
  shape(); ink(ctx, lw);
  ctx.fillStyle = MOON; crescent(ctx, 0, -R * 0.3, R * 0.18); ctx.fill(); ink(ctx, lw * 0.5);
}
