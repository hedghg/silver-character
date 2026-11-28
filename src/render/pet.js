import { TH, ink, shade } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Компаньон. Облик берётся у хозяина (`hero.petLook` → `skin.look`):
 * 'toad' — жаба Булька Тины; без облика — заготовка, общая для опытов.
 *
 * Правило для любого облика: фигура приземистая — шире бойца, но не выше.
 * Хитбокс у компаньона общий с бойцами (капсула от y − HEAD_UP до y
 * радиусом HIT_R, то есть −37 … +17 по вертикали), и всё, что торчит выше,
 * пули пролетали бы насквозь.
 */
export function drawPet(ctx, b, x, y, t, opacity = 1) {
  if (b.wake > 0) { drawWaking(ctx, b, x, y, t, opacity); return; }
  drawPetBody(ctx, b, x, y, t, opacity);
}

function drawPetBody(ctx, b, x, y, t, opacity) {
  if (b.skin.look === 'toad') { drawToad(ctx, b, x, y, t, opacity); return; }
  const col = b.color;
  const bob = b.moving ? Math.abs(Math.sin(b.walkT * 2.8)) * 1.6 : Math.sin(t * 2 + x * 0.01) * 0.8;
  const lunge = b.recoil * 5;   // бросок вперёд на ударе

  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.lineJoin = 'round';

  ctx.fillStyle = TH.shadow;
  ctx.beginPath(); ctx.ellipse(2, 16, 26, 8, 0, 0, TAU); ctx.fill();

  ctx.translate(Math.cos(b.aim) * lunge, Math.sin(b.aim) * lunge * 0.5 - bob);
  ctx.scale(b.facing, 1);

  // лапы
  ctx.fillStyle = shade(col, 0.75);
  for (const lx of [-14, 12]) {
    ctx.beginPath(); ctx.ellipse(lx, 12, 7, 5, 0, 0, TAU); ctx.fill(); ink(ctx, 2.5);
  }
  // туловище: шире бойца, верх не выше −26
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : col;
  ctx.beginPath(); ctx.ellipse(0, -2, 25, 18, 0, 0, TAU); ctx.fill(); ink(ctx, 3);
  // уши
  for (const ex of [-12, 12]) {
    ctx.beginPath(); ctx.arc(ex, -20, 6, 0, TAU);
    ctx.fillStyle = shade(col, 0.85); ctx.fill(); ink(ctx, 2.5);
  }
  // морда и глаза — в сторону взгляда
  ctx.fillStyle = shade(col, 1.35);
  ctx.beginPath(); ctx.ellipse(12, 2, 9, 7, 0, 0, TAU); ctx.fill(); ink(ctx, 2);
  ctx.fillStyle = TH.outline;
  for (const ex of [4, 14]) { ctx.beginPath(); ctx.arc(ex, -8, 2.6, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.arc(19, 1, 2.4, 0, TAU); ctx.fill();

  ctx.restore();
}

/* Появление (entities/pet.js, wake): вырастает от земли, чуть перерастает
   и садится в свой размер. Начинает с 0.8 — того размера, которым летела
   в броске (render/shots.js), а не с нуля: жаба уже есть, она не рождается,
   а шлёпается и расправляется. Первая треть — сплющенная, как от удара о землю. */
function drawWaking(ctx, b, x, y, t, opacity) {
  const g = 1 - b.wake / Math.max(0.001, b.wakeMax);
  const c = 2.2;   // перерост easeOutBack: ~1.1 на пике
  const e = 1 + (c + 1) * (g - 1) ** 3 + c * (g - 1) ** 2;
  const s = 0.8 + 0.2 * e;
  const flat = Math.max(0, 1 - g * 3);
  ctx.save();
  ctx.translate(x, y + 15);   // от лап: растёт из земли, а не из середины
  ctx.scale(s * (1 + flat * 0.25), s * (1 - flat * 0.3));
  ctx.translate(-x, -y - 15);
  drawPetBody(ctx, b, x, y, t, opacity);
  ctx.restore();
}

const FROG = '#8fcf5a';
const BELLY = '#e8f0b0';

/* Прыжков на единицу walkT. walkT растёт со скоростью (entities/brawler.js),
   так что Булька с Жабьим гопом скачет чаще сама, без отдельной ветки. */
const HOP = 1.7;

/**
 * Фаза прыжка по walkT. Цикл: присела — толкнулась — в воздухе — приземлилась
 * и снова присела. Присед и приземление — одна общая просадка на стыке
 * циклов, иначе жаба дёргалась бы дважды подряд.
 *   lift   — высота над землёй, px (не выше 7: верх глаз с растяжкой остаётся в капсуле);
 *   ext    — насколько вытянуты лапы, 0…1;
 *   squash — просадка перед толчком и после посадки, 0…1;
 *   tilt   — наклон: на взлёте нос вверх, на спуске вниз.
 */
function hopPhase(b) {
  if (!b.moving) return { lift: 0, ext: 0, squash: 0, tilt: 0 };
  const ph = (b.walkT * HOP) % 1;
  const u = ph < 0.2 ? ph + 1 : ph;
  if (u >= 0.8) return { lift: 0, ext: 0, squash: Math.sin(((u - 0.8) / 0.4) * Math.PI), tilt: 0 };
  const a = (ph - 0.2) / 0.6;
  const up = Math.sin(a * Math.PI);
  return { lift: up * 7, ext: up, squash: 0, tilt: (a - 0.5) * 0.3 };
}

/**
 * Булька — жаба из mockups/pet-concepts.html. Верх — бугорки глаз на −27,
 * внутри капсулы хитбокса. Ходит прыжками: присела, толкнулась, в воздухе
 * вытянула задние лапы назад, передними потянулась к земле, села. В покое
 * дышит; на ударе бросается вперёд и выстреливает языком (recoil от 1 к 0).
 * Глаза в покое полуприкрыты — сонная, пока не дошла до драки.
 *
 * air — доля полёта при броске Супером: лапы разводятся врастопырку.
 * shadow — рисовать ли тень: у летящей тень рисует сам бросок, по земле.
 */
export function drawToad(ctx, b, x, y, t, opacity = 1, shadow = true) {
  const col = FROG;
  const { lift, ext, squash, tilt } = hopPhase(b);
  const bob = b.moving ? 0 : Math.sin(t * 2.4 + x * 0.01) * 0.8;
  const k = b.recoil;
  const air = b.air || 0;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  if (shadow) {
    // тень на земле: чем выше прыжок, тем меньше
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(2, 15, 27 - lift * 1.1, 8 - lift * 0.3, 0, 0, TAU); ctx.fill();
  }
  ctx.translate(k * 6 * b.facing, -lift - bob - k * 4);
  ctx.scale(b.facing, 1);
  ctx.rotate(tilt);
  // просадка — от лап, а не от середины: жаба садится на землю, а не сжимается в воздухе
  ctx.translate(0, 15);
  ctx.scale(1 + k * 0.1 - air * 0.08 + squash * 0.1 - ext * 0.04,
            1 - k * 0.1 + air * 0.1 - squash * 0.12 + ext * 0.06);
  ctx.translate(0, -15);

  /* Лапы: задняя длинная, передняя короче. В прыжке задняя вытянута назад,
     передняя тянется к земле; в полёте броска — врастопырку. */
  ctx.fillStyle = shade(col, 0.82);
  const legOut = air * 6;
  /* Задняя лапа тянется назад, но корнем остаётся под телом: сдвинутая
     целиком на 13 px, она отрывалась от туловища и висела отдельно. */
  const back = legOut + ext * 4;
  ctx.beginPath(); ctx.ellipse(-22 - back, 11 + ext * 2, 9 + ext * 3, 5 - ext, ext * 0.3, 0, TAU); ctx.fill(); ink(ctx, 2.4);
  ctx.beginPath(); ctx.ellipse(14 + legOut + ext * 3, 13 + ext * 2, 6, 4, -ext * 0.3, 0, TAU); ctx.fill(); ink(ctx, 2.4);
  for (const tx of [-28, -22, -16]) { ctx.beginPath(); ctx.arc(tx - back - ext * 2, 15 + ext * 2, 2.2, 0, TAU); ctx.fill(); ink(ctx, 1.4); }

  // тело, светлое брюхо и тёмные бородавки
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : col;
  ctx.beginPath(); ctx.ellipse(0, 0, 27, 17, 0, 0, TAU); ctx.fill(); ink(ctx, 3);
  ctx.fillStyle = BELLY;
  ctx.beginPath(); ctx.ellipse(6, 8, 17, 8, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = shade(col, 0.78);
  for (const [sx, sy, sr] of [[-14, -6, 4], [-6, -12, 2.6], [-18, 3, 2.4]]) { ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill(); }

  // глаза-бугорки; на ударе веки распахнуты
  for (const ex of [-4, 12]) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(ex, -18, 9, 0, TAU); ctx.fill(); ink(ctx, 2.6);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex + 1, -18, 5.4, 0, TAU); ctx.fill();
    ctx.fillStyle = TH.outline; ctx.beginPath(); ctx.arc(ex + 2, -17 + (k > 0.3 ? -1 : 0.5), 2.6, 0, TAU); ctx.fill();
    if (k < 0.3) {
      ctx.fillStyle = shade(col, 0.9);
      ctx.beginPath(); ctx.arc(ex + 1, -18, 5.8, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = TH.outline; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(ex - 5, -18); ctx.lineTo(ex + 7, -18); ctx.stroke();
    }
  }

  // на ударе рот раскрыт и язык выстреливает вперёд, в покое — линия рта
  if (k > 0.05) {
    ctx.fillStyle = '#7a1f2a';
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(12, 14 * k + 2, 27, 0); ctx.quadraticCurveTo(12, -2, -6, 0); ctx.closePath();
    ctx.fill(); ink(ctx, 2);
    const len = 30 * k;
    ctx.strokeStyle = TH.outline; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(18, 3); ctx.lineTo(24 + len, 2); ctx.stroke();
    ctx.strokeStyle = '#ff7f9a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ff7f9a'; ctx.beginPath(); ctx.arc(24 + len, 2, 5, 0, TAU); ctx.fill(); ink(ctx, 2);
  } else {
    ctx.strokeStyle = TH.outline; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 1); ctx.quadraticCurveTo(10, 6, 26, -1); ctx.stroke();
  }
  ctx.restore();
}
