import { skinOf } from '@as/heroes/skins.js';
import { TAU } from '@as/core/math.js';
import { leafTrail } from '@as/render/ranger.js';

/**
 * Эффекты атак эпических скинов (heroes/skins.js, поле `flair`). Это только
 * картинка: симуляция не знает про скин, число в бою не меняется ни у одного
 * снаряда, а попадание считается тем же кругом `b.r`, что и без скина.
 *
 * Правило эпического эффекта — **узнаваемость прежде всего**: пуля остаётся
 * пулей, коржик — коржиком, луч — лучом, а дуга горна — дугой. Скин добавляет
 * поверх и красит, но не перерисовывает атаку так, чтобы её нельзя было
 * прочитать с первого взгляда или спутать с чужой.
 *
 * Всё, что здесь рисуется «случайным», берётся из положения снаряда и зерна
 * атаки, а не из Math.random: картинка одинакова у всех зрителей и не трогает
 * потоки случайности мира.
 */

/** Эффект атаки бойца — по его скину; пустая строка, если скин без эффекта. */
export const flairOf = (owner) => skinOf(owner?.hero?.id, owner?.skinId)?.flair || '';

const frac = (v) => v - Math.floor(v);

/** Четырёхлучевая блёстка с центром в (x, y); заливка — текущая. */
export function glint(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y);
  ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y);
  ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.fill();
}

/* Цвета салюта: красный, жёлтый, голубой, зелёный — по кругу, как у ракет на жилете. */
const HUES = ['#ff5a5a', '#ffd23f', '#5ac8ff', '#7dff7a'];
const AURORA = ['#6dffc4', '#a98bff'];
const hash = (v) => frac(Math.sin(v * 127.1 + 311.7) * 43758.5453);

/** Масть: червы (красные) или пики (чёрные, с тонким светлым ободком, чтобы читались на тёмном). */
function suit(ctx, red, s) {
  ctx.beginPath();
  if (red) {
    ctx.moveTo(0, s * 1.05);
    ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.9, -s * 1.0, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.9, -s * 1.0, s * 1.4, -s * 0.1, 0, s * 1.05);
  } else {
    ctx.moveTo(0, -s * 1.1);
    ctx.bezierCurveTo(s * 1.5, -s * 0.1, s * 1.0, s * 0.9, 0, s * 0.45);
    ctx.bezierCurveTo(-s * 1.0, s * 0.9, -s * 1.5, -s * 0.1, 0, -s * 1.1);
    ctx.moveTo(0, s * 0.3); ctx.lineTo(s * 0.35, s * 1.1); ctx.lineTo(-s * 0.35, s * 1.1); ctx.closePath();
  }
  ctx.closePath();
  ctx.fillStyle = red ? '#e0505e' : '#2a2630'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; ctx.stroke();
}

/** Цвет тела снаряда: «Парадный» золотит дробь, «Сварщик» раскаляет, «Лунная» синит стекло. */
export const flairColor = (flair, color) => (
  flair === 'royal' ? '#ffd45a' : flair === 'weld' ? '#ffb347' : flair === 'lunar' ? '#8a90f0' : color);

/** Цвет молнии: пурпур «Теслы» и раскалённое оранжевое «Сварщика»; остальным нечего менять. */
export const boltColor = (flair, color) => (flair === 'tesla' ? '#b48cff' : flair === 'weld' ? '#ffb347' : color);

/**
 * Шлейф снаряда. Рисуется в осях снаряда (x назад — это −x) до самого тела,
 * поэтому тело всегда лежит поверх. Частицы стоят по `traveled` и не идут
 * дальше пройденного пути: сразу после выстрела хвост не торчит из ствола.
 */
export function bulletTrail(ctx, b, flair) {
  if (flair === 'ranger') { leafTrail(ctx, b); return; }
  if (flair === 'storm') {
    // морская пена: пузырьки за коржиком, расходящиеся и тающие
    for (let i = 0; i < 6; i++) {
      const back = b.r * (1.3 + i * 0.95);
      if (back > b.traveled) break;
      const age = i / 6;
      const y = Math.sin(b.traveled * 0.09 + i * 2.1 + b.phase) * b.r * (0.25 + age * 0.9);
      ctx.globalAlpha = 0.75 * (1 - age);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#bfe8ff';
      ctx.beginPath(); ctx.arc(-back, y, b.r * (0.5 - age * 0.3), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'weld') {
    // искры сварки: раскалённые крошки, что разлетаются и остывают за дробью
    for (let i = 0; i < 6; i++) {
      const back = b.r * (1.0 + i * 1.15);
      if (back > b.traveled) break;
      const age = i / 6;
      const y = Math.sin(b.traveled * 0.15 + i * 2.3 + b.phase) * b.r * (0.3 + age * 1.0);
      ctx.globalAlpha = 0.95 * (1 - age);
      ctx.fillStyle = i % 2 ? '#fff3b0' : '#ff8a2a';
      ctx.beginPath(); ctx.arc(-back, y, b.r * (0.3 - age * 0.18) + 0.8, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'tesla') {
    // пурпурные искорки в стороны: молния оставляет за собой потрескивание
    ctx.fillStyle = '#e6d6ff';
    for (let i = 0; i < 4; i++) {
      const back = b.r * (2.4 + i * 1.7);
      if (back > b.traveled) break;
      const age = i / 4;
      const y = Math.sin(b.traveled * 0.1 + i * 2.9 + b.phase) * b.r * (0.6 + age * 0.9);
      ctx.globalAlpha = 0.9 * (1 - age);
      glint(ctx, -back, y, b.r * (0.5 - age * 0.2));
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'dream') {
    // звёздная пыль: золотые блёстки, крупнее и реже, чем у лунной — ведут за звездой
    ctx.fillStyle = '#ffe28a';
    for (let i = 0; i < 6; i++) {
      const back = b.r * (1.5 + i * 1.3);
      if (back > b.traveled) break;
      const age = i / 6;
      const y = Math.sin(b.traveled * 0.06 + i * 2.5 + b.phase) * b.r * (0.5 + age * 0.9);
      ctx.globalAlpha = 0.95 * (1 - age);
      if (i % 2) { ctx.beginPath(); ctx.arc(-back, y, 1.8, 0, TAU); ctx.fill(); } else glint(ctx, -back, y, b.r * (0.62 - age * 0.3));
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'cards') {
    // масти за шашкой: красные червы за красной, чёрные пики за чёрной; стоят прямо, как на картах
    for (let i = 0; i < 4; i++) {
      const back = b.r * (2.2 + i * 1.7);
      if (back > b.traveled) break;
      const age = i / 4;
      ctx.globalAlpha = 0.95 * (1 - age);
      ctx.save(); ctx.translate(-back, Math.sin(b.traveled * 0.08 + i * 2.4 + b.phase) * b.r * (0.5 + age * 0.6)); ctx.rotate(-b.ang);
      suit(ctx, b.white, b.r * (0.72 - age * 0.12));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'lunar') {
    // лунная пыль: бледные блёстки и редкие крупицы за флаконом
    for (let i = 0; i < 5; i++) {
      const back = b.r * (1.2 + i * 1.3);
      if (back > b.traveled) break;
      const age = i / 5;
      const y = Math.sin(b.traveled * 0.07 + i * 2.2 + b.phase) * b.r * (0.5 + age * 0.9);
      ctx.globalAlpha = 0.9 * (1 - age);
      ctx.fillStyle = '#f4e9b4';
      if (i % 2) { ctx.beginPath(); ctx.arc(-back, y, 1.6, 0, TAU); ctx.fill(); } else glint(ctx, -back, y, b.r * (0.55 - age * 0.25));
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (flair === 'royal') {
    // искры салюта: золотые блёстки, мигающие по ходу полёта
    ctx.fillStyle = '#fff3b0';
    for (let i = 0; i < 4; i++) {
      const back = b.r * (1.6 + i * 1.5);
      if (back > b.traveled) break;
      const age = i / 4;
      const y = Math.sin(b.traveled * 0.12 + i * 1.7 + b.phase) * b.r * (0.4 + age * 0.7);
      ctx.globalAlpha = 0.95 * (1 - age);
      glint(ctx, -back, y, b.r * (0.62 - age * 0.28) * (0.7 + 0.3 * Math.sin(b.traveled * 0.2 + i)));
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * Лучи солнца на взмахе Ауриса: тонкие лучи от него по всей пройденной дуге.
 * Взмах остаётся тем же веером света; лучи лишь разлетаются из него, как из солнца.
 */
export function sunRays(ctx, map, s, from, cur, ox, oy, reach, fade) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const k = (i + 0.5) / 9;
    const a = from + (cur - from) * k;
    const len = reach(map, ox, oy, a, s.range).len * (0.55 + 0.4 * frac(Math.sin((s.seed + i) * 12.9898) * 43758.5));
    ctx.globalAlpha = fade * 0.6;
    ctx.strokeStyle = i % 2 ? '#ffe9a0' : '#ffffff';
    ctx.lineWidth = i % 2 ? 2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(a) * 26, oy + Math.sin(a) * 26);
    ctx.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
    ctx.stroke();
  }
  // венец у самого бойца: короткое кольцо света, пока идёт взмах
  const p = Math.min(1, s.t / (s.time + 0.1));
  ctx.globalAlpha = fade * (1 - p) * 0.8;
  ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ox, oy, 20 + p * 26, 0, TAU); ctx.stroke();
  ctx.restore();
}

/** Пузыри за якорем Финна: поднимаются и лопаются, где якорь уже прошёл. */
export function anchorBubbles(ctx, map, s, ox, oy, reach) {
  const span = s.a1 - s.a0;
  ctx.save();
  ctx.strokeStyle = 'rgba(214,255,246,.9)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    const h1 = frac(Math.sin((s.seed + i) * 127.1) * 43758.5);
    const h2 = frac(Math.sin((s.seed + i) * 311.7) * 43758.5);
    const born = h1 * s.time;
    const life = s.t - born;
    if (life < 0 || life > 0.6) continue;
    const a = s.a0 + (born / s.time) * span;
    const d = Math.min(24 + h2 * (s.range - 30), reach(map, ox, oy, a, s.range).len);
    const x = ox + Math.cos(a) * d + Math.sin(life * 9 + i) * 3, y = oy + Math.sin(a) * d - life * 46;
    ctx.globalAlpha = (1 - life / 0.6) * 0.9;
    ctx.fillStyle = 'rgba(190,245,235,.28)';
    const rad = 2.2 + h2 * 3.2 * (0.6 + life);
    ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Молния «Теслы»: два коротких отростка от зубцов основной ломаной. Рисуются
 * в тех же осях и тем же цветом, что сама молния, поверх неё; хитбокс тот же
 * круг `b.r`, отростки лишь украшение и тянутся не дальше полутора радиусов.
 */
export function boltForks(ctx, b, col) {
  const length = b.r * 4.8, step = length / 6, jitter = b.phase + b.traveled * 0.055;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [i, side] of [[2, -1], [4, 1]]) {
    const x = -length * 0.55 + step * i;
    const y = Math.sin(jitter + i * 2.35) * b.r * 0.42;
    const wob = Math.sin(jitter * 1.7 + i) * 0.2;
    const pts = [[x, y], [x + step * 0.5, y + side * b.r * (0.8 + wob)], [x + step * 0.9, y + side * b.r * 1.45]];
    for (const [w, c] of [[3.4, col], [1.2, '#ffffff']]) {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
    }
  }
}

/** Палитры роя кинжалов: у «Жнеца» лезвия призрачные, а над полосой плывут души. */
export const SWARM_BASE = { back: '#24143b', trail: '#8a5cff', edge: '#3c235d', grip: '#21172f', blade: null };
export const SWARM_REAPER = { back: '#0e2a22', trail: '#5cffb0', edge: '#1f5b45', grip: '#101a16', blade: '#d8ffe9' };

/** Души «Жнеца»: бледные огоньки с хвостиком, дрейфуют над полосой роя. */
export function soulWisps(ctx, b, len, fade, flight) {
  for (let i = 0; i < 5; i++) {
    const x = len - 20 - ((flight * 1.3 + i * 41) % (len + 20)) * 0.9;
    if (x < 14 || x > len - 6) continue;
    const y = ((i % 2) * 2 - 1) * b.hw * (0.45 + 0.4 * hash(i)) - Math.sin(flight * 0.07 + i) * 5;
    ctx.globalAlpha = 0.55 * fade;
    ctx.fillStyle = '#9dffcf';
    ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.quadraticCurveTo(x - 11, y + 3, x - 18, y + 1); ctx.lineTo(x - 3, y - 3); ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Лента сияния за ледяным диском «Северного сияния»: две волнистые полосы,
 * зелёная и фиолетовая, тянутся в сторону, откуда диск летит. Направление
 * берётся из его же шага, а на краю, где он стоит, — из курса броска.
 */
export function discTrail(ctx, d, x, y) {
  let dx = x - d.px, dy = y - d.py;
  const l = Math.hypot(dx, dy);
  if (l < 0.01) { dx = d.dx; dy = d.dy; } else { dx /= l; dy /= l; }
  const nx = -dy, ny = dx, len = 84;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    const g = ctx.createLinearGradient(x, y, x - dx * len, y - dy * len);
    g.addColorStop(0, k ? 'rgba(169,139,255,.8)' : 'rgba(109,255,196,.85)');
    g.addColorStop(1, k ? 'rgba(169,139,255,0)' : 'rgba(109,255,196,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 9 - k * 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let i = 1; i <= 8; i++) {
      const a = i / 8, w = Math.sin(d.spin * 1.2 + i * 0.9 + k * Math.PI) * 7 * a;
      ctx.lineTo(x - dx * len * a + nx * w, y - dy * len * a + ny * w);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Курс броска: единичный вектор от точки броска к цели; (1, 0), если бросили на месте. */
function course(o) {
  const dx = o.tx - o.x0, dy = o.ty - o.y0, l = Math.hypot(dx, dy);
  return l > 0.5 ? [dx / l, dy / l] : [1, 0];
}

/**
 * Шлейф брошенного снаряда: у Мороза — сияние (блёстки двух цветов), у Града —
 * разноцветные искры салюта. Рисуется в мире у самого снаряда, до его тела.
 */
export function orbTrail(ctx, o, x, y, flair) {
  const [ux, uy] = course(o), nx = -uy, ny = ux;
  const fw = flair === 'firework', pal = fw ? HUES : AURORA, n = fw ? 10 : 6;
  for (let i = 1; i <= n; i++) {
    const back = i * (fw ? 6.5 : 9);
    const sway = fw ? (hash(i + Math.floor(o.t * 24) * 0.37) - 0.5) * 9 : Math.sin(o.t * 9 + i) * 5;
    ctx.globalAlpha = 0.95 * (1 - i / (n + 1));
    ctx.fillStyle = pal[(i + Math.floor(o.t * 14)) % pal.length];
    glint(ctx, x - ux * back + nx * sway, y - uy * back + ny * sway, (fw ? 6.5 : 5.5) * (1 - i / (n + 2)));
  }
  ctx.globalAlpha = 1;
}

/**
 * Праздничные детали лежащей бомбы Града: три цветные пуговицы на боку и
 * россыпь искр у запала в такт мигания. Сама бомба и её отсчёт те же.
 */
export function bombSparkle(ctx, x, y, R, blink, t) {
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = HUES[i]; ctx.beginPath(); ctx.arc(x + (i - 1) * R * 0.5, y + R * 0.52, R * 0.12, 0, TAU); ctx.fill();
  }
  if (blink < 0.5) return;
  const fx = x + R * 0.35, fy = y - R * 1.9, k = Math.floor(t * 18);
  for (let i = 0; i < 5; i++) {
    const a = hash(i + k) * TAU, d = 5 + hash(i * 3 + 1 + k) * 8;
    ctx.fillStyle = HUES[(i + k) % 4];
    glint(ctx, fx + Math.cos(a) * d, fy + Math.sin(a) * d, 2.6 + hash(i + 9) * 2);
  }
}

/** Палитра огоньков Тины: у «Королевы кувшинок» они розово-белые. */
export const WISP_LILY = { core: '#fff0f6', glow: 'rgba(255, 190, 220, ', tail: 'rgba(255, 150, 200, ' };

/** Лепесток: вытянутая капля, повёрнутая на `rot`; заливка — текущая. */
export function petal(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.7, s, 0); ctx.quadraticCurveTo(0, s * 0.7, -s, 0); ctx.fill();
  ctx.restore();
}

/** Лепестки за огоньком: дрейфуют вниз-назад, тая с расстоянием. */
export function wispPetals(ctx, x, y, seed, since) {
  ctx.fillStyle = '#ff9fc6';
  const a0 = ctx.globalAlpha;
  for (let j = 0; j < 3; j++) {
    ctx.globalAlpha = a0 * (1 - j * 0.25);
    petal(ctx, x - 12 - j * 14, y + 6 + j * 4 + Math.sin(since * 6 + j + seed) * 3, 8 - j * 1.5, since * 3 + j);
  }
  ctx.globalAlpha = a0;
}

/** Лепестки за Булькой в прыжке: королева берёт жабу под своё крыло. */
export function frogPetals(ctx, ux, uy, x, y, t) {
  ctx.fillStyle = '#ff9fc6';
  for (let j = 0; j < 5; j++) {
    const back = 18 + j * 11, sw = Math.sin(t * 8 + j) * 5;
    ctx.globalAlpha = 0.85 * (1 - j / 6);
    petal(ctx, x - ux * back - uy * sw, y - uy * back + ux * sw, 8 - j * 0.9, t * 5 + j);
  }
  ctx.globalAlpha = 1;
}

/** Венец на жабе, в её осях после масштаба: три зубца и камушек. */
export function frogCrown(ctx) {
  ctx.fillStyle = '#ffd45a';
  ctx.beginPath(); ctx.moveTo(-10, -24); ctx.lineTo(-11, -34); ctx.lineTo(-5, -29); ctx.lineTo(0, -37); ctx.lineTo(5, -29); ctx.lineTo(11, -34); ctx.lineTo(10, -24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ff7aa8'; ctx.beginPath(); ctx.arc(0, -28, 2.4, 0, TAU); ctx.fill();
}
