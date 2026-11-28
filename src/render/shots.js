import { TH, rr, circ, ink } from '@as/render/theme.js';
import { clamp, lerp, TAU } from '@as/core/math.js';
import { sweepReach } from '@as/entities/sweep.js';
import { drawCookie } from '@as/render/cat.js';
import { rayLen } from '@as/render/aim.js';
import { drawNote } from '@as/render/trubik.js';
import { laneStop } from '@as/entities/wave.js';
import { drawToad } from '@as/render/pet.js';
import { drawStar, drawStarShot } from '@as/render/mira.js';
import { drawChecker } from '@as/render/alice.js';
import { drawBoltShot } from '@as/render/sentinel.js';
import { drawArrowShot } from '@as/render/ranger.js';
import { crowned } from '@as/entities/checker.js';
import { TEAMS } from '@as/modes/gemgrab.js';
import {
  flairOf, flairColor, boltColor, boltForks, bulletTrail, sunRays, anchorBubbles, glint, SWARM_BASE, SWARM_REAPER, soulWisps,
  discTrail, orbTrail, bombSparkle, WISP_LILY, wispPetals, frogPetals, frogCrown,
} from '@as/render/flair.js';

/* Всё, что летит и бьёт: пули, лучи и их замах, взмахи, цепи, волны,
   брошенные сферы. Порядок слоёв задаёт renderer.js — здесь только как
   выглядит каждая атака. */

/* Святой сгусток Ауриса: дышащий ореол, хвост-комета, белое ядро с четырьмя
   лучами-бликами и две искры, обегающие его по кругу. Попадание — круг b.r,
   всё остальное — убранство; пульс и вращение идут от пролетенного пути,
   а не от часов, чтобы на всех экранах сгусток выглядел одинаково. */
function drawHolyBolt(ctx, b) {
  const t = b.traveled * 0.05 + b.phase;
  const pulse = 1 + Math.sin(t * 2.4) * 0.12;
  const r = b.r;
  ctx.globalCompositeOperation = 'lighter';
  // хвост: сужающийся клин света назад по курсу
  const tail = ctx.createLinearGradient(0, 0, -r * 4.2, 0);
  tail.addColorStop(0, 'rgba(255,243,176,.55)');
  tail.addColorStop(1, 'rgba(255,243,176,0)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8); ctx.lineTo(-r * 4.2, 0); ctx.lineTo(0, r * 0.8);
  ctx.closePath(); ctx.fill();
  // ореол в два слоя: широкий мятный и плотный золотой
  ctx.fillStyle = '#8bffd0';
  ctx.globalAlpha = 0.18;
  circ(ctx, 0, 0, r * 2.1 * pulse); ctx.fill();
  ctx.fillStyle = b.color;
  ctx.globalAlpha = 0.4;
  circ(ctx, 0, 0, r * 1.45 * pulse); ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.ellipse(-r * 0.25, 0, r * 1.1, r * 0.75, 0, 0, TAU); ctx.fill();
  // четыре луча-блика крестом, вращающиеся
  ctx.save();
  ctx.rotate(t * 0.8);
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    const len = i % 2 ? r * 1.55 : r * 2.1;
    ctx.beginPath();
    ctx.moveTo(r * 0.3, -r * 0.1); ctx.lineTo(len, 0); ctx.lineTo(r * 0.3, r * 0.1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 1;
  circ(ctx, 0, 0, r * 0.5); ctx.fill();
  // две искры по кругу, друг против друга
  ctx.fillStyle = '#fffbe0';
  for (let i = 0; i < 2; i++) {
    const a = t * 2.2 + i * Math.PI;
    ctx.globalAlpha = 0.9;
    circ(ctx, Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35, r * 0.2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawBullets(ctx, game, alpha) {
  for (const b of game.bullets) {
    /* Свою пулю по сети клиент ведёт сам (net/shots.js) — её место знает он. */
    const own = game.net?.place(b);
    const x = own ? own.x : lerp(b.px, b.x, alpha), y = own ? own.y : lerp(b.py, b.y, alpha);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.ang);
    const flair = flairOf(b.owner);
    if (flair) bulletTrail(ctx, b, flair);   // эффект скина: шлейф под телом снаряда
    if (b.visual === 'lightning') {
      drawLightningBullet(ctx, b, flair);
      ctx.restore();
      continue;
    }
    if (b.visual === 'bolt') {
      if (flair === 'ranger') drawArrowShot(ctx, b);   // стрела «Лесника» вместо болта
      else drawBoltShot(ctx, b);
      ctx.restore();
      continue;
    }
    if (b.visual === 'holy') {
      drawHolyBolt(ctx, b);
      ctx.restore();
      continue;
    }
    if (b.visual === 'cookie') {
      // коржик крутится в полёте; попадание по-прежнему считается кругом b.r
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(0, 7, b.r * 0.95, b.r * 0.55, 0, 0, TAU); ctx.fill();
      drawCookie(ctx, 0, 0, b.r * 1.05, b.traveled * 0.06, 2.4);
      ctx.restore();
      continue;
    }
    if (b.visual === 'checker') {
      /* Шашка Алисы кувыркается в полёте: овал верха то сплющивается,
         то раскрывается. Курс не важен — отменяем поворот. */
      ctx.rotate(-b.ang);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(0, 9, b.r * 0.9, b.r * 0.4, 0, 0, TAU); ctx.fill();
      drawChecker(ctx, 0, -2, b.r, !!b.white, 'floor', 2, 0.35 + Math.abs(Math.cos(b.traveled * 0.05)) * 0.45, flair === 'cards');
      ctx.restore();
      continue;
    }
    if (b.visual === 'star') {
      // Звёздочка Миры крутится сама по себе, а не смотрит по курсу
      ctx.rotate(-b.ang);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(0, 7, b.r * 0.9, b.r * 0.5, 0, 0, TAU); ctx.fill();
      drawStarShot(ctx, b.r, b.traveled * 0.035 + b.phase, b.bounced ?? 0, flair === 'dream');
      ctx.restore();
      continue;
    }
    if (b.visual === 'heartBottle') {
      /* Бутылёк-сердце не смотрит по курсу, а лениво кувыркается: отменяем
         поворот на угол полёта и крутим его сам по себе — медленное вращение
         плюс слабое покачивание, чтобы стекло играло в воздухе. */
      ctx.rotate(-b.ang);
      ctx.rotate(b.traveled * 0.013 + Math.sin(b.traveled * 0.05 + b.phase) * 0.3);
      drawHeartBottle(ctx, b.r * 1.35, flairColor(flair, b.color));
      ctx.restore();
      continue;
    }
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    rr(ctx, -b.r * 2.6, -b.r * 0.9 + 6, b.r * 5.2, b.r * 1.8, b.r); ctx.fill();
    ctx.fillStyle = flairColor(flair, b.color);
    rr(ctx, -b.r * 1.3, -b.r * 0.55, b.r * 2.6, b.r * 1.1, b.r * 0.55); ctx.fill();
    ink(ctx, 2.6);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    rr(ctx, -b.r * 0.7, -b.r * 0.3, b.r * 1.1, b.r * 0.35, b.r * 0.2); ctx.fill();
    ctx.restore();
  }
}

/** Пустой стакан-сердце: стеклянный флакон в форме сердца с пробкой и капелькой
 *  на дне. Попадание по-прежнему круглое b.r — форма только для глаза. Рисуется
 *  в уже сдвинутом и повёрнутом контексте, центр — в (0,0). */
function drawHeartBottle(ctx, s, color) {
  // тень под флаконом
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.7, s * 0.7, s * 0.32, 0, 0, TAU); ctx.fill();

  // тело-сердце остриём вниз
  const heart = () => {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.82);
    ctx.bezierCurveTo(-s * 1.05, s * 0.05, -s * 0.7, -s * 0.72, 0, -s * 0.2);
    ctx.bezierCurveTo(s * 0.7, -s * 0.72, s * 1.05, s * 0.05, 0, s * 0.82);
    ctx.closePath();
  };
  // стекло: заливка цветом бойца, тёмная обводка
  ctx.fillStyle = color;
  heart(); ctx.fill();
  ink(ctx, 2.4);
  // остаток жидкости на дне сердца — «стакан-то опустошён, но не досуха»
  ctx.save();
  heart(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.fillRect(-s, s * 0.2, s * 2, s); // светлый низ намекает на плещущийся остаток
  ctx.restore();
  // блик на стекле
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.1, s * 0.16, s * 0.3, -0.5, 0, TAU); ctx.fill();

  // горлышко и пробка сверху, в ложбинке сердца
  ctx.fillStyle = color;
  rr(ctx, -s * 0.14, -s * 0.55, s * 0.28, s * 0.3, s * 0.06); ctx.fill();
  ink(ctx, 2);
  ctx.fillStyle = '#c8925a';
  rr(ctx, -s * 0.17, -s * 0.72, s * 0.34, s * 0.22, s * 0.06); ctx.fill();
  ink(ctx, 2);
}

/** Ломаная форма только рисует электричество; попадание по-прежнему считается
 * круглым b.r, поэтому декоративные зубцы не обещают лишнюю ширину атаки. */
function drawLightningBullet(ctx, b, flair) {
  const col = boltColor(flair, b.color);   // эффект скина: пурпур «Теслы», жар «Сварщика»
  const length = b.r * 4.8;
  const step = length / 6;
  const jitter = b.phase + b.traveled * 0.055;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-length * 0.55, 0);
    for (let i = 1; i < 6; i++) {
      const y = Math.sin(jitter + i * 2.35) * b.r * 0.42;
      ctx.lineTo(-length * 0.55 + step * i, y);
    }
    ctx.lineTo(length * 0.55, 0);
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = 'rgba(14,27,48,.65)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  path(); ctx.strokeStyle = col; ctx.lineWidth = 4.2; ctx.stroke();
  path(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.45; ctx.stroke();
  if (flair === 'tesla') boltForks(ctx, b, col);
  ctx.globalCompositeOperation = 'source-over';
}

/** Лучи: пока луч растёт, у него светится кончик; дорастя — гаснет за доли секунды. */
export function drawBeams(ctx, game) {
  for (const b of game.beams) {
    if (b.windT > 0) continue;   // накопление рисуется поверх бойцов, см. drawBeamWindups
    const k = b.grown ? b.t / b.life : 0;
    const len = b.tip;
    if (len <= 0) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.ang);
    if (b.visual === 'daggerSwarm') {
      drawDaggerSwarm(ctx, b, k, len, flairOf(b.owner));
      ctx.restore();
      continue;
    }
    ctx.fillStyle = b.color;
    // оболочка во всю ширину попадания — по ней видно реальный хитбокс луча
    ctx.globalAlpha = 0.35 * (1 - k);
    rr(ctx, 0, -b.hw, len, b.hw * 2, b.hw); ctx.fill();
    // ядро схлопывается к линии
    ctx.globalAlpha = 0.95 * (1 - k * k);
    const core = b.hw * 0.45 * (1 - k * 0.75);
    ctx.fillStyle = '#ffffff';
    rr(ctx, 0, -core, len, core * 2, core); ctx.fill();
    // головка на кончике, пока он ещё едет вперёд
    if (!b.grown && b.speed) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = b.color;
      circ(ctx, len, 0, b.hw * 1.5); ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      circ(ctx, len, 0, b.hw * 0.8); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Кинжалы занимают ту же прямоугольную полосу, которой считается попадание.
 * Силуэты распределены без случайности: рисунок живой, но не меняет зерно боя. */
function drawDaggerSwarm(ctx, b, k, len, flair) {
  const fade = 1 - k;
  const pal = flair === 'reaper' ? SWARM_REAPER : SWARM_BASE;   // эффект скина «Жнец»
  ctx.fillStyle = pal.back;
  ctx.globalAlpha = 0.20 * fade;
  rr(ctx, 0, -b.hw, len, b.hw * 2, 8); ctx.fill();

  const flight = performance.now() / 32;
  for (let i = 0; i < 12; i++) {
    const lane = ((i % 5) - 2) * b.hw * 0.39 + Math.sin(i * 2.7) * 3;
    const wake = 8 + ((flight + i * 17) % 66);
    const x = len - wake;
    if (x < 6) continue;

    ctx.save();
    ctx.translate(x, lane);
    ctx.rotate(Math.sin(flight * 0.08 + i) * 0.10);
    ctx.globalAlpha = 0.22 * fade;
    ctx.strokeStyle = pal.trail;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-10, 0); ctx.stroke();

    // рукоять и гарда остаются тёмными, чтобы светлое лезвие читалось кинжалом
    ctx.globalAlpha = 0.92 * fade;
    ctx.fillStyle = pal.grip;
    rr(ctx, -12, -2.5, 8, 5, 2); ctx.fill();
    ctx.fillRect(-5, -6, 3, 12);

    ctx.fillStyle = pal.blade || b.color;
    ctx.strokeStyle = pal.edge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-3, -5); ctx.lineTo(15, 0); ctx.lineTo(-3, 5); ctx.lineTo(-8, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.75 * fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-1, -2.6); ctx.lineTo(11, 0); ctx.stroke();
    ctx.restore();
  }
  if (flair === 'reaper') soulWisps(ctx, b, len, fade, flight);
}

/**
 * Накопление тяжёлого луча: линия будущего удара во всю длину, кромки полосы
 * и растущий шар у ствола. Это предупреждение, а не сам удар, поэтому линия
 * тонкая и пунктирная — но с тёмной подложкой, иначе на светлой траве её
 * попросту не заметят те, ради кого она и рисуется.
 */
export function drawBeamWindups(ctx, game) {
  for (const b of game.beams) {
    if (b.windT <= 0) continue;
    const k = 1 - b.windT / b.wind;   // 0 в начале замаха, 1 в момент выстрела
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.ang);
    ctx.lineCap = 'round';

    // подложка под осью: чтобы линия читалась на любом фоне
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = TH.outline;
    ctx.lineWidth = 5 + 5 * k * k;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(b.len, 0);
    ctx.stroke();

    // ось: чем ближе выстрел, тем жирнее и ярче
    ctx.strokeStyle = b.color;
    ctx.globalAlpha = 0.45 + 0.5 * k;
    ctx.lineWidth = 2 + 4 * k * k;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(b.len, 0);
    ctx.stroke();

    // кромки — ровно та полоса, которую луч накроет
    ctx.globalAlpha = 0.3 + 0.4 * k;
    ctx.lineWidth = 2;
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -performance.now() / 20;
    ctx.beginPath();
    ctx.moveTo(0, -b.hw); ctx.lineTo(b.len, -b.hw);
    ctx.moveTo(0, b.hw); ctx.lineTo(b.len, b.hw);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // стягивающееся кольцо: по нему видно, сколько осталось до выстрела
    ctx.globalAlpha = 0.5 + 0.4 * k;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2 + 3 * k;
    circ(ctx, b.x, b.y, b.hw * (5.5 - 4.2 * k)); ctx.stroke();

    // шар накопления
    ctx.globalAlpha = 0.4 + 0.5 * k;
    ctx.fillStyle = b.color;
    circ(ctx, b.x, b.y, b.hw * (0.4 + 1.1 * k)); ctx.fill();
    ctx.globalAlpha = 0.6 + 0.4 * k;
    ctx.fillStyle = '#ffffff';
    circ(ctx, b.x, b.y, b.hw * (0.18 + 0.6 * k)); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Морозная волна: рваный фронт из клубов и лёгкий шлейф позади него. */
/**
 * «Святое крыло» — картинка поворотного луча: мягкий веер света за кромкой
 * и яркая тонкая кромка там, где луч сейчас. Кромка и есть фронт удара,
 * веер лишь показывает, где он уже прошёл. С кромки осыпаются перья.
 * Каждый угол обрезается по стене так же, как бьёт сам луч.
 */
/* След якоря — не свет, а металл: серый клин по пройденной дуге и тяжёлая
   кромка там, где удар сейчас. Золотые перья Ауриса читались бы волшебством,
   а Финн просто машет тяжёлой железкой. */
/* Сам якорь: шток, лапы и перекладина. Рисуется отдельной железкой, а не
   кружком на конце луча, потому что уворачиваются здесь именно от него —
   глаз должен видеть предмет, летящий по дуге, а не край подсветки. */
/* Палитра якоря: сталь Финна и медная зелень его скина «Глубинный». Форма
   у обоих одна — меняется только цвет железа, следа и цепи. */
const ANCHOR_STEEL = {
  head: '#9aa6b4', dark: TH.metalDark, link: '#d6dee6', arcs: 'rgba(226,236,244,.85)', edge: 'rgba(246,251,255,.95)',
  trail: ['rgba(170,188,206,.30)', 'rgba(210,224,236,.62)', 'rgba(242,248,252,.95)'], bubbles: false,
};
const ANCHOR_DEEP = {
  head: '#5fb3a0', dark: '#1f4f46', link: '#9be0cf', arcs: 'rgba(160,240,222,.85)', edge: 'rgba(214,255,246,.95)',
  trail: ['rgba(60,140,140,.32)', 'rgba(90,200,190,.62)', 'rgba(190,255,238,.95)'], bubbles: true,
};
const anchorPal = (owner) => (flairOf(owner) === 'deep' ? ANCHOR_DEEP : ANCHOR_STEEL);

function anchorHead(ctx, x, y, a, sc, pal = ANCHOR_STEEL) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a); ctx.scale(sc, sc);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? pal.head : TH.outline;   // светлее TH.metal: якорь идёт по своему же светлому следу
    ctx.lineWidth = pass ? 4.5 : 8.5;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(7, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(8, 0, 6, Math.PI * 0.42, Math.PI * 1.58, true); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(-5, 7); ctx.stroke();
  }
  ctx.fillStyle = pal.dark;
  ctx.beginPath(); ctx.arc(-10, 0, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

/* Контур сектора, обрезанный стенами, — общая заготовка для заноса и удара. */
function sweepArc(ctx, map, s, a0, a1, ox, oy, k) {
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N;
    const len = sweepReach(map, ox, oy, a, s.range).len * k;
    ctx.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
  }
  ctx.closePath();
}

/* Занос: пока `t` отрицателен, урона нет — зато якорь уже взлетает из-за
   спины к началу дуги, за ним тянутся дуги разгона, и к самому удару железо
   коротко вспыхивает.
   Подсвеченного сектора здесь нарочно нет, хотя он и был первым решением.
   Показывать заранее ровно ту зону, куда придёт урон, — значит играть за
   обоих: противнику остаётся выйти за нарисованный край, и никакого чтения
   боя не происходит. Занос обязан сообщать три вещи — что удар начался,
   с какой стороны он придёт и когда, — а докуда достанет, пусть каждый
   помнит сам. Это ровно та же сделка, что у дробовика Брана: конус виден
   только тому, кто стреляет. */
/* Где якорь держится на заносе: у плеча и к концу чуть дальше. Отсюда же
   начинается дуга удара — числа общие, иначе железо прыгало между ними. */
const WIND_NEAR = 20, WIND_FAR = 42;

function anchorWind(ctx, s) {
  const p = 1 + s.t / s.wind;              // 0 — только занесли, 1 — вот-вот удар
  const ox = s.owner.x, oy = s.owner.y;
  const pal = anchorPal(s.owner);
  const back = s.a0 - 1.05;                // из-за спины: откуда пошло железо
  const a = back + (s.a0 - back) * p * p;  // с ускорением, как настоящий занос
  const d = WIND_NEAR + (WIND_FAR - WIND_NEAR) * p;
  const ax = ox + Math.cos(a) * d, ay = oy + Math.sin(a) * d;

  ctx.save();
  ctx.lineCap = 'round';

  // дуги разгона: видно, что якорь заносят, а не просто держат на весу
  ctx.globalAlpha = 0.2 + 0.45 * p;
  ctx.strokeStyle = pal.arcs;
  for (const k of [0.72, 1.0]) {
    ctx.lineWidth = k > 0.9 ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.arc(ox, oy, d * k, back, a);
    ctx.stroke();
  }

  // цепь от кулака к занесённому якорю
  ctx.globalAlpha = 1;
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? pal.dark : TH.outline;
    ctx.lineWidth = pass ? 3 : 6.5;
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(a) * 12, oy + Math.sin(a) * 12);
    ctx.lineTo(ax, ay);
    ctx.stroke();
  }
  anchorHead(ctx, ax, ay, a, 0.8 + 0.45 * p, pal);

  // блик на последней трети заноса — «сейчас»
  if (p > 0.66) {
    ctx.globalAlpha = (p - 0.66) * 2.6;
    ctx.fillStyle = '#fbfeff';
    circ(ctx, ax, ay, 5 + 4 * p); ctx.fill();
  }
  ctx.restore();
}

function anchorSweep(ctx, map, s, cur, from, ox, oy, fade) {
  const pal = anchorPal(s.owner);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // след за якорем: у самого железа яркий, к хвосту почти прозрачный
  /* Железо не появляется сразу на полном вылете: за первые 0.07 с оно
     доезжает от плеча (там его оставил занос) до края дуги. Без этого разгона
     якорь телепортировался между заносом и ударом одним кадром, и вся
     анимация выглядела рваной. */
  const REACH_T = 0.07;
  const len = sweepReach(map, ox, oy, cur, s.range).len;
  const grow = Math.min(1, s.t / REACH_T);
  const near = Math.min(0.86, WIND_FAR / Math.max(1, len));
  const k = near + (0.86 - near) * grow * (2 - grow);   // с замедлением к концу

  const g = ctx.createRadialGradient(ox, oy, 10, ox, oy, s.range);
  /* Яркость набирается уже к середине радиуса: дальность замаха всего
     2.7 тайла, и градиент, который разгорается только к краю, успевает
     показать светлым один тонкий серп — след пропадал. */
  g.addColorStop(0, pal.trail[0]);
  g.addColorStop(0.45, pal.trail[1]);
  g.addColorStop(1, pal.trail[2]);
  ctx.globalAlpha = fade * 0.9;
  ctx.fillStyle = g;
  sweepArc(ctx, map, s, from, cur, ox, oy, k);
  ctx.fill();

  if (s.t > s.time + 0.03) { ctx.restore(); return; }

  const hx = ox + Math.cos(cur) * len * k, hy = oy + Math.sin(cur) * len * k;

  // кромка следа: белая полоса ровно там, где железо было мгновение назад
  ctx.globalAlpha = fade * 0.85;
  ctx.strokeStyle = pal.edge; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  const back = Math.max(s.a0, cur - 0.05);   // чуть позади якоря, иначе полоса спорит с ним
  ctx.beginPath();
  ctx.moveTo(ox + Math.cos(back) * 18, oy + Math.sin(back) * 18);
  ctx.lineTo(ox + Math.cos(back) * len * k, oy + Math.sin(back) * len * k);
  ctx.stroke();

  // цепь от кулака к якорю: по ней видно, что железо на привязи, а не летит
  ctx.globalAlpha = fade;
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? pal.dark : TH.outline;
    ctx.lineWidth = pass ? 3 : 6.5;
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(cur) * 16, oy + Math.sin(cur) * 16);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  /* Шток смотрит от Финна наружу, а не вдоль дуги: так якорь читается якорем
     на цепи, а поперёк — молотком на рукояти. */
  anchorHead(ctx, hx, hy, cur, 1.25, pal);
  ctx.restore();
  if (pal.bubbles) anchorBubbles(ctx, map, s, ox, oy, sweepReach);
}

/* Цепь Финна рисуется звеньями, а не линией: только по ним понятно,
   что врага тянет железом, а не лучом. Идёт она от Финна к крюку, а на
   буксире — к самой цели, и поэтому угол берётся по точке, а не по выстрелу. */
export function drawChains(ctx, game) {
  for (const c of game.chains) {
    const o = c.owner;
    const pal = anchorPal(o);
    const a = Math.atan2(c.y - o.y, c.x - o.x);
    const x0 = o.x + Math.cos(a) * o.r * 0.7, y0 = o.y + Math.sin(a) * o.r * 0.7;
    const len = Math.hypot(c.x - x0, c.y - y0);
    if (len < 2) continue;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = TH.outline; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = pal.dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(c.x, c.y); ctx.stroke();

    const n = Math.max(1, Math.round(len / 11));
    ctx.strokeStyle = pal.link; ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      ctx.save();
      ctx.translate(x0 + (c.x - x0) * k, y0 + (c.y - y0) * k);
      ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0, 0, 4, 2.4, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // крюк — только пока летит: впившись, он уже на цели
    if (c.state === 'fly') {
      ctx.save();
      ctx.translate(c.x, c.y); ctx.rotate(a);
      const hook = pal === ANCHOR_DEEP ? pal.head : TH.metal;
      ctx.fillStyle = hook;
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); ink(ctx, 2.6);
      ctx.strokeStyle = hook; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(4.5, 0, 5, Math.PI * 0.45, Math.PI * 1.55); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

export function drawSweeps(ctx, game) {
  const map = game.map;
  for (const s of game.sweeps) {
    if (s.t < 0) { anchorWind(ctx, s); continue; }   // занос: только у Финна
    const k = Math.min(1, s.t / s.time);
    const fade = s.t <= s.time ? 1 : Math.max(0, 1 - (s.t - s.time) / s.fade);
    if (fade <= 0) continue;
    const span = s.a1 - s.a0;
    const cur = s.a0 + span * k;
    const from = Math.max(s.a0, cur - span * 0.38);
    const ox = s.x, oy = s.y;

    if (s.visual === 'anchor') { anchorSweep(ctx, map, s, cur, from, ox, oy, fade); continue; }

    const sun = flairOf(s.owner) === 'sun';   // эффект скина «Лучистый»
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // веер: многоугольник по обрезанным лучам
    const g = ctx.createRadialGradient(ox, oy, 8, ox, oy, s.range);
    g.addColorStop(0, 'rgba(255,255,255,.5)');
    g.addColorStop(0.6, sun ? 'rgba(255,196,70,.4)' : 'rgba(255,221,120,.3)');
    g.addColorStop(1, sun ? 'rgba(255,150,40,0)' : 'rgba(255,221,120,0)');
    ctx.globalAlpha = fade;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    const N = 8;
    for (let i = 0; i <= N; i++) {
      const a = from + ((cur - from) * i) / N;
      const len = sweepReach(map, ox, oy, a, s.range).len;
      ctx.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
    }
    ctx.closePath();
    ctx.fill();

    // тонкая кромка — пока взмах идёт
    if (s.t <= s.time + 0.03) {
      const len = sweepReach(map, ox, oy, cur, s.range).len;
      ctx.strokeStyle = sun ? 'rgba(255,236,150,1)' : 'rgba(255,248,210,.95)';
      ctx.lineWidth = sun ? 4.6 : 3.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(cur) * 18, oy + Math.sin(cur) * 18);
      ctx.lineTo(ox + Math.cos(cur) * len, oy + Math.sin(cur) * len);
      ctx.stroke();
    }

    if (sun) sunRays(ctx, map, s, from, cur, ox, oy, sweepReach, fade);

    // перья: где и когда родилось каждое, решает зерно луча, а не Math.random
    for (let i = 0; i < 14; i++) {
      const h1 = frac(Math.sin((s.seed + i) * 127.1) * 43758.5);
      const h2 = frac(Math.sin((s.seed + i) * 311.7) * 43758.5);
      const born = h1 * s.time;
      const life = s.t - born;
      if (life < 0 || life > 0.55) continue;
      const a = s.a0 + (born / s.time) * span;
      const d = Math.min(30 + h2 * (s.range - 50), sweepReach(map, ox, oy, a, s.range).len);
      const x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d + life * 40;
      ctx.globalAlpha = (1 - life / 0.55) * 0.9;
      ctx.fillStyle = h2 > 0.5 ? '#ffe07a' : '#ffffff';
      if (sun) {
        // вместо перьев — блёстки: солнце искрит, а не роняет оперение
        glint(ctx, x, y, 4 + h2 * 4 * (1 - life / 0.55));
        continue;
      }
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + life * 6);
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.2, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

const frac = (v) => v - Math.floor(v);

/* Горн: у Побудки и Общего сбора одна светлая палитра — почти белые дуги
   с белой сердцевиной. Медная Побудка сливалась с песком и латунью самого
   горна, а светлые дуги видно на любой арене. Супер отличается размером
   и конфетти, а не цветом. */
const HORN = { arc: '#7dffa8', core: '#ffffff', note: '#d8ffe6' };
const CONFETTI = ['#e63946', '#ffd23f', '#3a86ff', '#ffffff'];
/* Скин «Капельмейстер»: тот же сигнал, но золотой и с конфетти уже на Побудке. */
const PARADE = { arc: '#ffd23f', core: '#fff8dc', note: '#fff0b0' };
const PARADE_CONFETTI = ['#c7352f', '#ffd23f', '#ffffff', '#c7352f'];

/**
 * Звуковая волна горна: слабый шлейф-сектор до фронта и три дуги на фронте.
 * Дуги, а не облако (Мороз) и не веер (Аурис): звук узнаётся без подписи.
 * Каждая дуга обрывается там, где луч под этим углом упёрся в стену, — Побудка
 * сквозь стены не бьёт, и картинка обязана это показывать. Общий сбор стен
 * не замечает и рисуется сквозь них. Ноты едут на
 * фронте и, когда он дошёл до края, всплывают и гаснут.
 */
function drawHornWave(ctx, map, w, t) {
  const parade = flairOf(w.owner) === 'parade';
  const pal = parade ? PARADE : HORN;
  const confetti = parade ? PARADE_CONFETTI : CONFETTI;
  if (w.wind > 0) return;   // на вдохе сигнала ещё нет
  /* Мгновенная волна уже на краю, но глазу нужен разлёт: дуги добегают
     до края за первые 0.16 с угасания — лечение к тому времени уже пришло. */
  const alpha = w.fade;
  const d = w.instant ? w.range * Math.min(1, 0.2 + w.fadeT / 0.16) : w.d;
  if (alpha <= 0 || d <= 4) return;

  /* длина луча до стены по каждому из N направлений — одна на все дуги;
     волна, которой стены не помеха, рисуется во всю дальность */
  const N = 18;
  const lens = [];
  for (let i = 0; i <= N; i++) {
    const a = w.ang + ((i / N) * 2 - 1) * w.spread;
    lens.push(w.walls ? rayLen(map, w.x, w.y, a, w.range, 0) : w.range);
  }
  const angAt = (i) => w.ang + ((i / N) * 2 - 1) * w.spread;

  ctx.save();
  ctx.globalAlpha = 0.12 * alpha;
  ctx.fillStyle = pal.arc;
  ctx.beginPath(); ctx.moveTo(w.x, w.y);
  for (let i = 0; i <= N; i++) {
    const len = Math.min(d, lens[i]);
    ctx.lineTo(w.x + Math.cos(angAt(i)) * len, w.y + Math.sin(angAt(i)) * len);
  }
  ctx.closePath(); ctx.fill();

  /* дуга радиуса rad — только по тем отрезкам, где до стены дальше rad */
  const arc = (rad) => {
    ctx.beginPath();
    let open = false;
    for (let i = 0; i <= N; i++) {
      if (lens[i] < rad) { open = false; continue; }
      const x = w.x + Math.cos(angAt(i)) * rad, y = w.y + Math.sin(angAt(i)) * rad;
      if (open) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      open = true;
    }
  };
  const gap = w.big ? 20 : 15;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let j = 0; j < 3; j++) {
    const rad = d - j * gap;
    if (rad < 30) continue;
    const wd = (w.big ? 10 : 7) - j * 2;
    const a = alpha * (1 - j * 0.3);
    arc(rad);
    ctx.globalAlpha = a * 0.45; ctx.strokeStyle = TH.outline; ctx.lineWidth = wd + 4; ctx.stroke();
    ctx.globalAlpha = a; ctx.strokeStyle = pal.arc; ctx.lineWidth = wd; ctx.stroke();
    ctx.strokeStyle = pal.core; ctx.lineWidth = Math.max(1.4, wd * 0.34); ctx.stroke();
  }
  ctx.restore();

  const rise = w.fadeT * 36;
  const n = w.big ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const k = ((i + 0.5) / n) * 2 - 1;
    const a = w.ang + k * w.spread * 0.8;
    const li = Math.round(((k * 0.8 + 1) / 2) * N);
    const rd = Math.min(d - 10 - (i % 2) * 12, lens[li] - 8);
    if (rd < 30) continue;
    const bob = Math.sin(t * 14 + i * 1.7) * 4;
    drawNote(ctx, w.x + Math.cos(a) * rd, w.y + Math.sin(a) * rd + bob - rise, w.big ? 7 : 6, pal.note, alpha, i % 3 === 1);
  }

  /* у Общего сбора на фронте ещё и конфетти флажков — сбор с шумом;
     у капельмейстера оно сыплется и на Побудке, только реже */
  if (!w.big && !parade) return;
  for (let i = 0; i < (w.big ? 14 : 7); i++) {
    const h1 = frac(Math.sin((i + 1) * 127.1) * 43758.5);
    const h2 = frac(Math.sin((i + 1) * 311.7) * 43758.5);
    const k = (h1 * 2 - 1) * 0.9;
    const a = w.ang + k * w.spread;
    const li = Math.round(((k + 1) / 2) * N);
    const rd = Math.min(d * (0.55 + h2 * 0.45), lens[li] - 6);
    if (rd < 34) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(w.x + Math.cos(a) * rd, w.y + Math.sin(a) * rd + rise * 0.5);
    ctx.rotate(t * (6 + h2 * 8) + i);
    ctx.fillStyle = confetti[i % 4];
    ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(4, -3); ctx.lineTo(0, 6); ctx.closePath();
    ctx.fill(); ink(ctx, 1.6);
    ctx.restore();
  }
}

/**
 * Огоньки Тины: четыре светлячка строем поперёк полосы, с хвостами. Строй,
 * а не облако: по нему видно, что бьёт полоса постоянной ширины, а не
 * расходящийся конус. Каждый огонёк гаснет у своей стены, а упёрся
 * центральный — гаснет весь строй (entities/wave.js): картинка показывает
 * ровно те дорожки, что ещё бьют. Ящики и бойцов огоньки пролетают насквозь.
 */
const WISP_GREEN = { core: '#e8ffc8', glow: 'rgba(214, 255, 170, ', tail: 'rgba(182, 255, 92, ' };
function drawWisps(ctx, w, t) {
  const lily = flairOf(w.owner) === 'lily';   // эффект скина: розовые огоньки с лепестками
  const WISP = lily ? WISP_LILY : WISP_GREEN;
  const H = w.band;
  const since = w.d / w.speed + w.fadeT;
  ctx.save();
  ctx.translate(w.x, w.y); ctx.rotate(w.ang);
  /* слабый след по полосе — докуда дошла каждая дорожка */
  ctx.globalAlpha = 0.1 * w.fade;
  ctx.fillStyle = WISP.core;
  ctx.beginPath(); ctx.moveTo(18, -H);
  for (let k = -1; k <= 1.001; k += 0.25) ctx.lineTo(Math.max(18, Math.min(w.d, laneStop(w, k * H))), k * H);
  ctx.lineTo(18, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const y = -H + 10 + i * (H * 2 - 20) / 3;
    const stop = laneStop(w, y);
    // огонёк упёрся в стену — гаснет за четверть секунды
    const hit = Math.max(0, w.d - stop) / w.speed;
    const a = w.fade * clamp(1 - hit / 0.25, 0, 1);
    const x = Math.min(w.d, stop) - 6 - (i % 2) * 8;
    if (a <= 0 || x < 14) continue;
    const yy = y + Math.sin(since * 12 + i * 2) * 3;
    ctx.globalAlpha = a;
    const tail = ctx.createLinearGradient(x - 46, 0, x, 0);
    tail.addColorStop(0, WISP.tail + '0)'); tail.addColorStop(1, WISP.tail + '.55)');
    ctx.strokeStyle = tail; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(Math.max(16, x - 46), yy + Math.sin(since * 9 + i) * 3); ctx.lineTo(x, yy); ctx.stroke();
    const g = ctx.createRadialGradient(x, yy, 0, x, yy, 22);
    g.addColorStop(0, WISP.glow + '.7)'); g.addColorStop(1, WISP.glow + '0)');
    ctx.fillStyle = g; circ(ctx, x, yy, 22); ctx.fill();
    if (lily) wispPetals(ctx, x, yy, i, since);
    ctx.fillStyle = WISP.core; circ(ctx, x, yy, 7); ctx.fill(); ink(ctx, 2);
    ctx.fillStyle = TH.outline;
    circ(ctx, x + 1.5, yy - 1, 1.2); ctx.fill(); circ(ctx, x + 4, yy - 1, 1.2); ctx.fill();
  }
  ctx.restore();
}

export function drawWaves(ctx, game, t = 0) {
  const map = game.map;
  for (const w of game.waves) {
    if (w.visual === 'horn') { drawHornWave(ctx, map, w, t); continue; }
    if (w.visual === 'wisps') { drawWisps(ctx, w, t); continue; }
    const a = w.fade;
    ctx.save();

    // шлейф — сектор от бойца до фронта, каждый луч упирается в стену
    ctx.globalAlpha = 0.10 * a;
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.moveTo(w.x, w.y);
    const N = 10;
    for (let i = 0; i <= N; i++) {
      const ang = w.ang + ((i / N) * 2 - 1) * w.spread;
      const len = rayLen(map, w.x, w.y, ang, w.d, 0);
      ctx.lineTo(w.x + Math.cos(ang) * len, w.y + Math.sin(ang) * len);
    }
    ctx.closePath();
    ctx.fill();

    /* Сам фронт: перекрывающиеся клубы разного размера. И положение поперёк,
       и радиус берём от реальной полуширины конуса на этой дистанции, чтобы
       облако не вылезало за полосу, в которой волна бьёт: раньше клубы
       уходили за кромку вдвое, и атака читалась куда шире, чем попадала. */
    for (const bl of w.blobs) {
      const ang = w.ang + bl.k * w.spread * 0.62;
      let d = w.d - bl.lag;
      if (d <= 0) continue;
      d = rayLen(map, w.x, w.y, ang, d, 0);
      const x = w.x + Math.cos(ang) * d, y = w.y + Math.sin(ang) * d;
      const r = (4 + Math.tan(w.spread) * d * 0.31) * bl.r;
      ctx.globalAlpha = 0.30 * a;
      ctx.fillStyle = w.color;
      circ(ctx, x, y, r); ctx.fill();
      ctx.globalAlpha = 0.22 * a;
      ctx.fillStyle = '#ffffff';
      circ(ctx, x - Math.cos(ang) * r * 0.3, y - Math.sin(ang) * r * 0.3, r * 0.55); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/**
 * Брошенный снаряд. В полёте — тень по земле и болванка над ней; лёжа —
 * тикающая бомба с фитилём и кольцом оставшегося времени.
 *
 * Кольцо тугое, по самой бомбе: оно показывает, СКОЛЬКО осталось, но ничего
 * не говорит о том, КУДА достанет. Радиус взрыва не знает никто, кроме того,
 * кто целится, — иначе с бомбы уходили бы ровно на шаг, и весь размен класса
 * рассыпался бы.
 *
 * Рисуется поверх бойцов: лежащую бомбу нельзя закрыть собой, на неё должны
 * успевать среагировать.
 */
/**
 * Ледяной диск Мороза — друза с его посоха, пущенная вращаться: три длинных
 * кристалла и три коротких между ними. Узнаётся как «то, что на конце
 * посоха», а не как абстрактный диск. Две бледные копии позади на прежних
 * углах — след вращения: им видно и сторону полёта, и то, что он вернётся.
 */
export function drawDiscs(ctx, game, alpha) {
  for (const d of game.discs) {
    const a = d.pred ? game.net.tickAlpha : alpha;
    const x = lerp(d.px, d.x, a), y = lerp(d.py, d.y, a);
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + 2, y + d.r + 5, d.r * 0.9, d.r * 0.32, 0, 0, TAU); ctx.fill();
    if (flairOf(d.owner) === 'aurora') discTrail(ctx, d, x, y);   // эффект скина: лента сияния
    for (const [lag, op] of [[0.5, 0.18], [0.25, 0.32]]) {
      ctx.globalAlpha = op;
      drawDruse(ctx, x, y, d.r, d.spin - lag, false);
    }
    ctx.globalAlpha = 1;
    drawDruse(ctx, x, y, d.r, d.spin, true);
  }
}

function drawDruse(ctx, x, y, r, rot, full) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (full) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
    g.addColorStop(0, 'rgba(159,228,255,.55)'); g.addColorStop(1, 'rgba(159,228,255,0)');
    ctx.fillStyle = g; circ(ctx, 0, 0, r * 1.5); ctx.fill();
  }
  for (let i = 0; i < 6; i++) {
    const long = i % 2 === 0;
    const len = r * (long ? 1.15 : 0.7), w = r * (long ? 0.3 : 0.24);
    ctx.save(); ctx.rotate((i / 6) * TAU);
    ctx.fillStyle = long ? '#dff6ff' : '#9fdcf5';
    ctx.beginPath(); ctx.moveTo(r * 0.15, -w); ctx.lineTo(len, 0); ctx.lineTo(r * 0.15, w); ctx.closePath();
    ctx.fill();
    if (full) {
      ink(ctx, 1.6);
      if (long) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(r * 0.3, -w * 0.35, len * 0.4, w * 0.3); }
    }
    ctx.restore();
  }
  ctx.fillStyle = '#9fe4ff'; circ(ctx, 0, 0, r * 0.32); ctx.fill();
  if (full) ink(ctx, 1.4);
  ctx.restore();
}

/**
 * Шашки Алисы на полу — под бойцами и кустами, как всё, что лежит. Видны
 * всем: раскладка — открытая информация, и противник читает её так же, как
 * сама Алиса. Чья шашка, показывает ободок цвета стороны на земле.
 * Дамка «В дамки» — две шашки стопкой с короной; дамка становится ею
 * на глазах у всех, иначе замедление было бы сюрпризом.
 */
export function drawFloorCheckers(ctx, game) {
  for (const c of game.checkers) {
    if (c.state !== 'floor') continue;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = TEAMS[c.owner.ally ? 0 : 1].color;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(c.x, c.y + c.r * 0.35, c.r * 1.25, c.r * 0.85, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(c.x + 1.5, c.y + c.r * 0.45, c.r * 1.02, c.r * 0.6, 0, 0, TAU); ctx.fill();
    drawChecker(ctx, c.x, c.y, c.r, c.white, crowned(c) ? 'stack' : 'floor', 2, 0.62, flairOf(c.owner) === 'cards');
  }
}

/**
 * Шашки, летящие к Алисе, — дамками: корона и золотой ободок, чуть выше
 * земли, с тенью внизу. Слой над бойцами не нужен: летят они низко.
 */
export function drawFlyingCheckers(ctx, game, alpha) {
  for (const c of game.checkers) {
    if (c.state !== 'back') continue;
    const x = lerp(c.px, c.x, alpha), y = lerp(c.py, c.y, alpha);
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + 2, y + c.r + 4, c.r * 0.9, c.r * 0.35, 0, 0, TAU); ctx.fill();
    drawChecker(ctx, x, y - 4, c.r * 1.1, c.white, 'king', 2, 0.62 + Math.sin(c.spin) * 0.08, flairOf(c.owner) === 'cards');
  }
}

export function drawOrbs(ctx, game, alpha, t) {
  for (const o of game.orbs) {
    /* Свой бросок в сетевом бою летит раз в тик клиента (net/shots.js). */
    const a = o.pred ? game.net.tickAlpha : alpha;
    const gx = lerp(o.px, o.x, a), gy = lerp(o.py, o.y, a);
    const h = lerp(o.ph, o.h, a);
    const k = clamp(1 - h / Math.max(1, o.arc), 0, 1);   // 0 в верхней точке, 1 на земле

    ctx.fillStyle = TH.shadow;
    ctx.globalAlpha = 0.35 + 0.35 * k;
    ctx.beginPath();
    ctx.ellipse(gx, gy + 4, o.r * (0.5 + 0.5 * k), o.r * 0.35 * (0.5 + 0.5 * k), 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    const y = gy - h;
    const flair = flairOf(o.owner);
    if (o.visual === 'frog') { drawFlyingFrog(ctx, o, gx, y, h, t, flair); continue; }
    // Колыбельная: летит сама Звёздочка, лицом вперёд, за ней — пыльца
    if (o.visual === 'star') { drawStar(ctx, gx, y, o.r, t, 'fly', 2.4, flair === 'dream'); continue; }
    if ((flair === 'aurora' || flair === 'firework') && !o.landed) orbTrail(ctx, o, gx, y, flair);
    if (o.landed) drawBomb(ctx, o, gx, y, t, flair);
    else if (o.spin) drawShell(ctx, o, gx, y);
    else drawGlowOrb(ctx, o, gx, y);
  }
  ctx.globalAlpha = 1;
}

/**
 * Булька в прыжке: лапы врастопырку, смотрит туда, куда летит. Звёздная сила
 * меняет полёт, а не саму жабу — её облик один на все силы:
 *   'hurl' (Барабулька) — летит сальто, за ней штрихи скорости: падает тяжело
 *            и быстро, и это видно ещё до удара;
 *   'zeal' (Жабий гоп) — два бледных отставших силуэта: прыткая, не
 *            успеваешь за ней глазом.
 */
function drawFlyingFrog(ctx, o, x, y, h, t, flair) {
  const facing = o.tx < o.x0 ? -1 : 1;
  const air = clamp(h / Math.max(1, o.arc), 0, 1);
  const pose = { moving: false, walkT: 0, recoil: 0, hitFlash: 0, facing, air };
  // куда жаба движется на экране: по земле плюс подъём дуги
  const k = clamp(o.t / o.fly, 0, 1);
  const vx = (o.tx - o.x0) / o.fly;
  const vy = (o.ty - o.y0) / o.fly - (o.arc * Math.PI * Math.cos(k * Math.PI)) / o.fly;
  const v = Math.hypot(vx, vy) || 1;
  const ux = vx / v, uy = vy / v;

  if (o.style === 'zeal') {
    for (const [lag, a] of [[26, 0.18], [13, 0.32]]) {
      ctx.save(); ctx.globalAlpha = a;
      ctx.translate(x - ux * lag, y - uy * lag); ctx.scale(0.8, 0.8);
      drawToad(ctx, pose, 0, 0, t, 1, false);
      ctx.restore();
    }
  }
  if (o.style === 'hurl') {
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 255, 200, .8)';
    ctx.lineCap = 'round';
    for (const [off, len, w] of [[-10, 26, 3], [0, 38, 4], [10, 22, 3]]) {
      const bx = x - ux * 22 - uy * off, by = y - uy * 22 + ux * off;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - ux * len, by - uy * len); ctx.stroke();
    }
    ctx.restore();
  }
  if (flair === 'lily') frogPetals(ctx, ux, uy, x, y, t);   // эффект скина: лепестки за жабой
  ctx.save(); ctx.translate(x, y); ctx.scale(0.8, 0.8);
  // сальто: один оборот за полёт, к земле жаба приходит лапами вниз
  if (o.style === 'hurl') ctx.rotate(facing * k * TAU);
  drawToad(ctx, pose, 0, 0, t, 1, false);
  if (flair === 'lily') frogCrown(ctx);
  ctx.restore();
}

/** Снаряд в полёте: тёмная болванка с оперением, кувыркается. */
function drawShell(ctx, o, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.t * 9);
  ctx.fillStyle = o.color;
  rr(ctx, -o.r * 0.72, -o.r, o.r * 1.44, o.r * 2, o.r * 0.6); ctx.fill(); ink(ctx, 3);
  ctx.fillStyle = '#ffb04a';
  rr(ctx, -o.r * 0.4, -o.r * 0.95, o.r * 0.8, o.r * 0.5, o.r * 0.25); ctx.fill();
  ctx.restore();
}

/** Святой шар Ауриса: светится и никуда не тикает. */
function drawGlowOrb(ctx, o, x, y) {
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = o.color;
  circ(ctx, x, y, o.r * 1.8); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = o.color;
  circ(ctx, x, y, o.r); ctx.fill(); ink(ctx, 3);
  ctx.fillStyle = '#ffffff';
  circ(ctx, x - o.r * 0.3, y - o.r * 0.35, o.r * 0.38); ctx.fill();
}

/**
 * Бомба на земле. Единственные часы на ней — мигание запала, оно разгоняется
 * к концу фитиля. Ни кольца отсчёта, ни круга поражения: сколько ещё осталось
 * и насколько далеко надо отойти, каждый решает сам, на глаз.
 */
function drawBomb(ctx, o, x, y, t, flair) {
  const left = Math.max(0, 1 - (o.t - o.fly) / Math.max(0.001, o.fuse - o.fly));
  // мигание разгоняется к концу фитиля — по нему видно, что времени всё меньше
  const blink = 0.5 + 0.5 * Math.sin(t * (10 + (1 - left) * 34));
  const R = o.r * 1.4;   // лёжа бомба крупнее снаряда: её должно быть видно издалека

  ctx.fillStyle = '#2f333d';
  circ(ctx, x, y, R); ctx.fill(); ink(ctx, 3);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  circ(ctx, x - R * 0.32, y - R * 0.36, R * 0.34); ctx.fill();

  // огонёк
  ctx.fillStyle = '#ff5a3c';
  ctx.globalAlpha = 0.45 + 0.55 * blink;
  circ(ctx, x, y, R * 0.46); ctx.fill();
  ctx.globalAlpha = 1;

  // запал сверху и искра на нём
  ctx.strokeStyle = '#c9a06a';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + R * 0.25, y - R * 0.85);
  ctx.quadraticCurveTo(x + R * 0.95, y - R * 1.5, x + R * 0.35, y - R * 1.9);
  ctx.stroke();
  ctx.fillStyle = blink > 0.5 ? '#fff3b0' : '#ff8a3c';
  circ(ctx, x + R * 0.35, y - R * 1.9, 2.6 + blink * 1.8); ctx.fill();
  if (flair === 'firework') bombSparkle(ctx, x, y, R, blink, t);   // эффект скина: цветные пуговицы и искры у запала

}
