import { TH, rr, circ, ink } from '@as/render/theme.js';

/**
 * Скин Тины «Королева кувшинок» (heroes/skins.js): шляпа-лист с розовой
 * кувшинкой, платье из лепестков и шест с цветком-фонарём. Размеры — в тех же
 * локальных единицах, что drawHero (R = 16), и внутри тех же контуров торса
 * и головы: скин не меняет ни габарита, ни точки, откуда вылетают огоньки.
 *
 * Булька за спиной остаётся (`acc: 'coilFrog'` общий с базовым), и косы с
 * лицом Тины те же: в толпе узнаётся по жабе и косам, а новое — цветочный
 * фонарь. Огоньки из него розово-белые (render/flair.js, `lily`), но летят
 * строем и той же полосой.
 */

const LEAF = '#4f9a58';
const LEAF_D = '#357340';
const PETAL = '#ffb6d0';
const PETAL_D = '#e37fa6';
const PETAL_L = '#fff0f6';
const STICK = '#4b5e3f';
const MINT = '#bfe3c4';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Платье: лиственно-зелёный лиф и юбка из заходящих друг на друга лепестков. */
export function drawLilyDress(ctx, R, lw) {
  torsoPath(ctx, R);
  ctx.fillStyle = LEAF; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = LEAF_D; ctx.fillRect(-R, R * 0.62, R * 2, R);
  // лепестки юбки: пять острых капель вниз
  ctx.fillStyle = PETAL;
  for (let i = 0; i < 5; i++) {
    const x = -R * 0.58 + i * R * 0.29;
    ctx.beginPath(); ctx.moveTo(x - R * 0.17, R * 0.46); ctx.quadraticCurveTo(x - R * 0.2, R * 0.9, x, R * 1.0); ctx.quadraticCurveTo(x + R * 0.2, R * 0.9, x + R * 0.17, R * 0.46); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.5);
  }
  // жилка листа вдоль лифа
  ctx.strokeStyle = LEAF_D; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.1); ctx.lineTo(0, R * 0.46); ctx.stroke();
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, R * 0.1); ctx.lineTo(s * R * 0.4, R * 0.0); ctx.moveTo(0, R * 0.3); ctx.lineTo(s * R * 0.4, R * 0.2); ctx.stroke(); }
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // розовый пояс
  ctx.strokeStyle = PETAL_D; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(-R * 0.7, R * 0.46); ctx.lineTo(R * 0.7, R * 0.46); ctx.stroke();
}

/** Цветок кувшинки сверху: два ряда лепестков веером вокруг жёлтой сердцевины. */
function lotus(ctx, x, y, s, lw, open = 1) {
  const petals = (n, len, col, w, spread) => {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * spread * open;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-w, -len * 0.5, 0, -len); ctx.quadraticCurveTo(w, -len * 0.5, 0, 0); ctx.closePath();
      ctx.fill(); ink(ctx, lw * 0.5);
      ctx.restore();
    }
  };
  petals(5, s * 1.0, PETAL_D, s * 0.3, 0.52);
  petals(3, s * 0.85, PETAL, s * 0.28, 0.5);
  ctx.fillStyle = '#ffe56b'; circ(ctx, x, y - s * 0.12, s * 0.15); ctx.fill(); ink(ctx, lw * 0.4);
}

/**
 * Шляпа-лист: широкий круглый лист с вырезом и кувшинка на нём. Тина
 * смотрит из-под него так же, как из-под болотной шляпы: поля сидят выше
 * бровей, лицо открыто.
 */
export function drawLilyHat(ctx, r, lw) {
  ctx.save(); ctx.translate(0, -r * 0.8); ctx.rotate(-0.08);
  ctx.beginPath(); ctx.moveTo(-r * 1.74, r * 0.1);
  ctx.quadraticCurveTo(-r * 0.9, -r * 0.5, 0, -r * 0.5);
  ctx.quadraticCurveTo(r * 0.9, -r * 0.5, r * 1.74, r * 0.1);
  ctx.quadraticCurveTo(r * 0.86, r * 0.34, 0, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.86, r * 0.34, -r * 1.74, r * 0.1);
  ctx.closePath();
  ctx.fillStyle = LEAF; ctx.fill(); ink(ctx, lw);
  // жилки листа от центра к краю
  ctx.strokeStyle = LEAF_D; ctx.lineWidth = lw * 0.5; ctx.lineCap = 'round';
  for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) { ctx.beginPath(); ctx.moveTo(x * r * 0.5, -r * 0.06); ctx.lineTo(x * r * 1.2, r * 0.1); ctx.stroke(); }
  // капля росы
  ctx.fillStyle = 'rgba(255,255,255,.7)'; circ(ctx, -r * 1.0, r * 0.0, r * 0.07); ctx.fill();
  // кувшинка на макушке
  lotus(ctx, r * 0.15, -r * 0.4, r * 0.95, lw);
  ctx.restore();
}

/**
 * Шест с цветком-фонарём: тот же длинный шест с загнутым концом, что у
 * базового, и на крючке вместо стеклянного фонаря — раскрытая кувшинка, в
 * которой светится огонёк. Огоньки по-прежнему «живут в фонаре»: просто фонарь
 * цветочный.
 */
export function drawLotusPole(ctx, r, lw, t, face) {
  ctx.save();
  ctx.scale(1, face);
  ctx.lineCap = 'round';
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 5.6;
  ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(r * 1.7, 0);
  ctx.quadraticCurveTo(r * 2.0, 0, r * 1.98, r * 0.24); ctx.stroke();
  ctx.strokeStyle = STICK; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = MINT; rr(ctx, r * 0.36, -r * 0.14, r * 0.22, r * 0.28, 2); ctx.fill(); ink(ctx, lw * 0.45);
  ctx.translate(r * 1.98, r * 0.24); ctx.scale(1.25, 1.25);
  const lw2 = lw / 1.25;
  const ly = r * 0.38 + Math.sin(t * 3) * 0.8;
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw2 * 0.6;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, ly - r * 0.2); ctx.stroke();
  const glow = ctx.createRadialGradient(0, ly, 0, 0, ly, r * 0.95);
  glow.addColorStop(0, 'rgba(255,214,232,.6)'); glow.addColorStop(1, 'rgba(255,214,232,0)');
  ctx.fillStyle = glow; circ(ctx, 0, ly, r * 0.95); ctx.fill();
  // цветок открыт чашей вверх: два ряда лепестков, огонёк внутри
  lotus(ctx, 0, ly + r * 0.2, r * 0.5, lw2, 1.3);
  ctx.fillStyle = '#fff6c8'; circ(ctx, 0, ly - r * 0.02, r * 0.11 + Math.sin(t * 5) * 0.4); ctx.fill();
  ctx.restore();
}
