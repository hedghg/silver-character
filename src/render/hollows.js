import { TH, shade } from '@as/render/theme.js';
import { T } from '@as/world/tilemap.js';

/**
 * Вода и ямы — низины карты: не пройти, но простреливаются.
 *
 * Раньше каждая клетка рисовалась отдельным квадратом, и река из шести клеток
 * выглядела как шесть плиток. Для планировки это хуже, чем некрасиво: по
 * картинке не видно, где у водоёма берег, а где он просто продолжается,
 * — а берег и есть то, что игрок обходит ногами.
 *
 * Поэтому низина рисуется как одна фигура. Каждая клетка строит свой кусок
 * пути, глядя на восемь соседей:
 *   нет соседа сбоку     — край отступает внутрь (там берег или обрыв);
 *   сосед есть           — кусок доходит до края клетки и смыкается с соседним;
 *   наружный угол        — скруглён;
 *   внутренний угол      — (оба соседа есть, диагонального нет) вырезан
 *                          дугой, иначе в изгиб реки торчал бы квадратный зуб.
 * Отступы у всех клеток одного слоя одинаковые, поэтому куски стыкуются без
 * шва. Слои кладутся друг на друга с растущим отступом — обводка, берег,
 * вода, глубина, — и у большого водоёма середина сама получается глубже,
 * чем у лужи в одну клетку.
 *
 * Сверху отступ больше, чем снизу: камера смотрит чуть сверху-спереди, как
 * и на стены с их тенью вниз, поэтому у верхнего края видна стенка берега
 * или обрыва, а у нижнего — нет.
 *
 * Забор по правилам тоже вода (world/tilemap.js), но в фигуру не входит:
 * это облик, он стоит на земле, и рисует его props.js.
 */

/** Скругление наружного угла на нулевом отступе, в долях тайла. */
const ROUND = 0.38;

/* Слои воды: отступ от берега по сторонам (верх, право, низ, лево).
   Пена — светлая кромка у самой воды; тень — тонкая тёмная полоса под
   верхним берегом, откуда падает тень на воду. */
const W_BANK = { t: 0.07, r: 0.07, b: 0.07, l: 0.07 };
const W_SHADE = { t: 0.17, r: 0.14, b: 0.08, l: 0.14 };
const W_FOAM = { t: 0.21, r: 0.14, b: 0.08, l: 0.14 };
const W_DEEP = { t: 0.42, r: 0.34, b: 0.3, l: 0.34 };
/** Насколько пена «дышит»: общий для всех клеток, иначе куски разошлись бы. */
const FOAM_BREATH = 0.012;

/* Слои ямы. Обрыв у верхнего края высокий — в него и заглядываешь; сердцевина
   почти чёрная и у большой ямы сливается в провал без дна. */
const P_RIM = { t: 0.07, r: 0.07, b: 0.07, l: 0.07 };
const P_CLIFF = { t: 0.11, r: 0.11, b: 0.09, l: 0.11 };
const P_CLIFF_LOW = { t: 0.27, r: 0.11, b: 0.09, l: 0.11 };
const P_VOID = { t: 0.4, r: 0.13, b: 0.1, l: 0.13 };
const P_CORE = { t: 0.6, r: 0.28, b: 0.24, l: 0.28 };

const NONE = { t: 0, r: 0, b: 0, l: 0 };

/** Постоянный для клетки номер: рисунок не должен мерцать от кадра к кадру. */
const hash = (cx, cy) => (cx * 73856093 ^ cy * 19349663) >>> 0;

/** Клетки низины в кадре вместе с соседями. */
function collect(map, c0, c1, r0, r1, same) {
  const ts = map.ts;
  const out = [];
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (!same(cx, cy)) continue;
      out.push({
        cx, cy, x: cx * ts, y: cy * ts, h: hash(cx, cy),
        t: same(cx, cy - 1), r: same(cx + 1, cy), b: same(cx, cy + 1), l: same(cx - 1, cy),
        tl: same(cx - 1, cy - 1), tr: same(cx + 1, cy - 1),
        br: same(cx + 1, cy + 1), bl: same(cx - 1, cy + 1),
      });
    }
  }
  return out;
}

/** Скругление угла суши во внутреннем изгибе, сверх отступа слоя. */
const BEND = 0.2;

/**
 * Кусок фигуры одной клетки, по часовой стрелке от середины верхней кромки.
 *
 * Во внутреннем углу клетка сначала вырезает квадрат — ровно там сходятся
 * отступившие края двух соседей, — а потом отдельной заплатой скругляет угол
 * суши. Заплата заходит на чужие клетки, и это нарочно: скругление, умещённое
 * в отступ, выходило бы радиусом в пару пикселей, и остров оставался
 * квадратным.
 */
function piece(ctx, c, ts, ins) {
  const it = ins.t * ts, ir = ins.r * ts, ib = ins.b * ts, il = ins.l * ts;
  const x = c.x, y = c.y;
  const L = c.l ? 0 : il, Tp = c.t ? 0 : it;
  const R = ts - (c.r ? 0 : ir), B = ts - (c.b ? 0 : ib);
  const r = Math.max(0, Math.min(ts * ROUND - Math.min(it, il), (R - L) / 2, (B - Tp) / 2));
  const half = ts / 2;
  const bends = [];

  ctx.moveTo(x + half, y + Tp);

  if (!c.t && !c.r) ctx.arcTo(x + R, y + Tp, x + R, y + half, r);
  else if (c.t && c.r && !c.tr) {
    ctx.lineTo(x + ts - ir, y); ctx.lineTo(x + ts - ir, y + it); ctx.lineTo(x + ts, y + it);
    bends.push([x + ts - ir, y + it, -1, 1, Math.min(ir, it)]);
  } else ctx.lineTo(x + R, y + Tp);

  if (!c.r && !c.b) ctx.arcTo(x + R, y + B, x + half, y + B, r);
  else if (c.r && c.b && !c.br) {
    ctx.lineTo(x + ts, y + ts - ib); ctx.lineTo(x + ts - ir, y + ts - ib); ctx.lineTo(x + ts - ir, y + ts);
    bends.push([x + ts - ir, y + ts - ib, -1, -1, Math.min(ir, ib)]);
  } else ctx.lineTo(x + R, y + B);

  if (!c.b && !c.l) ctx.arcTo(x + L, y + B, x + L, y + half, r);
  else if (c.b && c.l && !c.bl) {
    ctx.lineTo(x + il, y + ts); ctx.lineTo(x + il, y + ts - ib); ctx.lineTo(x, y + ts - ib);
    bends.push([x + il, y + ts - ib, 1, -1, Math.min(il, ib)]);
  } else ctx.lineTo(x + L, y + B);

  if (!c.l && !c.t) ctx.arcTo(x + L, y + Tp, x + half, y + Tp, r);
  else if (c.l && c.t && !c.tl) {
    ctx.lineTo(x, y + it); ctx.lineTo(x + il, y + it); ctx.lineTo(x + il, y);
    bends.push([x + il, y + it, 1, 1, Math.min(il, it)]);
  } else ctx.lineTo(x + L, y + Tp);

  ctx.closePath();

  /* Заплата: уголок между квадратным углом суши (qx, qy) и дугой радиуса ρ.
     sx, sy смотрят из угла внутрь низины. Радиус растёт вместе с отступом —
     так дуги соседних слоёв концентричны и полоса берега в изгибе не худеет. */
  for (const [qx, qy, sx, sy, d] of bends) {
    const rho = ts * BEND + d;
    ctx.moveTo(qx - sx * rho, qy);
    ctx.lineTo(qx, qy);
    ctx.lineTo(qx, qy - sy * rho);
    ctx.arcTo(qx, qy, qx - sx * rho, qy, rho);
    ctx.closePath();
  }
}

/**
 * Весь слой одним путём. Одна заливка на путь, а не на клетку: так на общем
 * ребре двух кусков не проступает светлая нить сглаживания.
 */
function shape(ctx, cells, ts, ins) {
  ctx.beginPath();
  for (const c of cells) piece(ctx, c, ts, ins);
}

function fillLayer(ctx, cells, ts, ins, color) {
  shape(ctx, cells, ts, ins);
  ctx.fillStyle = color;
  ctx.fill();
}

/* ---------- вода ---------- */

/**
 * Неподвижная часть воды: берег, пена, поверхность, глубина. breath — насколько
 * «дышит» пена; испечённый слой (render/tiles.js) рисует её в покое.
 */
function waterShape(ctx, cells, ts, th, breath) {
  const surface = {
    t: W_FOAM.t + 0.05 + breath, r: W_FOAM.r + 0.05 + breath,
    b: W_FOAM.b + 0.05 + breath, l: W_FOAM.l + 0.05 + breath,
  };

  fillLayer(ctx, cells, ts, NONE, TH.outline);
  fillLayer(ctx, cells, ts, W_BANK, th.bank);
  fillLayer(ctx, cells, ts, W_SHADE, th.waterDeep);
  fillLayer(ctx, cells, ts, W_FOAM, th.waterFoam);
  fillLayer(ctx, cells, ts, surface, th.water);
  ctx.globalAlpha = 0.55;
  fillLayer(ctx, cells, ts, W_DEEP, th.waterDeep);
  ctx.globalAlpha = 1;
}

function drawWater(ctx, cells, ts, th, t) {
  waterShape(ctx, cells, ts, th, Math.sin(t * 1.6) * FOAM_BREATH);
  waterMotion(ctx, cells, ts, th, t);
}

/**
 * Рябь и блики. Раньше они обрезались фигурой поверхности, чтобы волна у
 * берега не вылезала на песок, но обрезка сложным путём — самое дорогое во
 * всей воде: маска пересчитывается каждый кадр в полном разрешении экрана.
 * Теперь рябь просто стоит достаточно далеко от кромки: самый широкий отступ
 * поверхности — 0.26 тайла сверху, и ни волна, ни блик до него не достают.
 */
function waterMotion(ctx, cells, ts, th, t) {
  ctx.strokeStyle = th.waterLine;
  ctx.lineWidth = ts * 0.045;
  ctx.lineCap = 'round';
  for (const c of cells) {
    const h = c.h;
    const ph = (h & 255) / 40;
    const wx = c.x + ts * (0.4 + ((h >> 8) & 15) / 15 * 0.2) + Math.sin(t * 0.9 + ph) * ts * 0.04;
    const wy = c.y + ts * (0.42 + ((h >> 12) & 15) / 15 * 0.24);
    const w = ts * 0.1;
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 1.7 + ph);
    ctx.beginPath();
    ctx.moveTo(wx - w, wy);
    ctx.quadraticCurveTo(wx - w / 2, wy - w * 0.55, wx, wy);
    ctx.quadraticCurveTo(wx + w / 2, wy - w * 0.55, wx + w, wy);
    ctx.stroke();

    // блик вспыхивает редко и у каждой клетки в своё время
    const g = Math.max(0, Math.sin(t * 0.8 + ph * 1.7)) ** 12;
    if (g > 0.02) {
      const gx = c.x + ts * (0.36 + ((h >> 16) & 15) / 15 * 0.28);
      const gy = c.y + ts * (0.42 + ((h >> 20) & 15) / 15 * 0.22);
      const s = ts * 0.09 * g;
      ctx.globalAlpha = g;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(gx, gy - s * 1.6); ctx.lineTo(gx + s * 0.35, gy);
      ctx.lineTo(gx, gy + s * 1.6); ctx.lineTo(gx - s * 0.35, gy);
      ctx.closePath();
      ctx.moveTo(gx - s * 1.6, gy); ctx.lineTo(gx, gy + s * 0.35);
      ctx.lineTo(gx + s * 1.6, gy); ctx.lineTo(gx, gy - s * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------- ямы ---------- */

function drawPits(ctx, cells, ts, th, t) {
  pitShape(ctx, cells, ts, th);
  pitMotion(ctx, cells, ts, th, t);
}

function pitShape(ctx, cells, ts, th) {
  fillLayer(ctx, cells, ts, NONE, TH.outline);
  fillLayer(ctx, cells, ts, P_RIM, th.pitRim);
  fillLayer(ctx, cells, ts, P_CLIFF, th.pit);
  fillLayer(ctx, cells, ts, P_CLIFF_LOW, shade(th.pit, 0.72));

  /* Слои породы на обрыве — только там, где обрыв правда есть, то есть над
     клеткой нет соседней ямы. Линии тянутся на всю клетку, а углы им срезает
     фигура обрыва. */
  ctx.save();
  shape(ctx, cells, ts, P_CLIFF);
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,.28)';
  ctx.lineWidth = ts * 0.025;
  ctx.beginPath();
  for (const c of cells) {
    if (c.t) continue;
    for (const k of [0.19, 0.34]) {
      const dy = ((c.h >> (k > 0.2 ? 4 : 0)) & 3) * ts * 0.01;
      ctx.moveTo(c.x, c.y + ts * k + dy);
      ctx.lineTo(c.x + ts, c.y + ts * k - dy);
    }
  }
  ctx.stroke();
  ctx.restore();

  fillLayer(ctx, cells, ts, P_VOID, th.pitDeep);
  fillLayer(ctx, cells, ts, P_CORE, th.pitCore);

  /* Камешки по кромке — только на открытых сторонах и подальше от углов,
     чтобы не залезать на скругление. */
  ctx.fillStyle = shade(th.pitRim, 0.78);
  ctx.beginPath();
  for (const c of cells) {
    const sides = [['t', 0], ['r', 1], ['b', 2], ['l', 3]];
    for (const [side, i] of sides) {
      if (c[side]) continue;
      const s = (c.h >> (i * 5 + 3)) & 31;
      if (s & 1) continue;
      const along = ts * (0.32 + (s >> 1) / 15 * 0.36);
      const off = ts * 0.09;   // на кромке, а не на обводке
      const px = side === 't' || side === 'b' ? c.x + along : c.x + (side === 'l' ? off : ts - off);
      const py = side === 'l' || side === 'r' ? c.y + along : c.y + (side === 't' ? off : ts - off);
      ctx.moveTo(px + ts * 0.03, py);
      ctx.arc(px, py, ts * 0.03, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

/**
 * Пылинки медленно тонут в провале и гаснут — единственное движение в яме,
 * по нему она читается глубокой, а не закрашенной чёрным. Без обрезки, как
 * и рябь воды: путь пылинки лежит внутри провала с запасом, а у краёв пути
 * она почти прозрачна.
 */
function pitMotion(ctx, cells, ts, th, t) {
  ctx.fillStyle = th.pitDust;
  for (const c of cells) {
    for (let i = 0; i < 2; i++) {
      const s = (c.h >> (i * 8)) & 255;
      const k = (t * 0.12 + s / 255) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.5;
      ctx.beginPath();
      ctx.arc(c.x + ts * (0.22 + (s & 15) / 15 * 0.56), c.y + ts * (0.4 + k * 0.48), ts * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

const isWaterOf = (map) => (cx, cy) => map.get(cx, cy) === T.WATER && !map.lookOf(cx, cy);
const isPitOf = (map) => (cx, cy) => map.get(cx, cy) === T.PIT;

/** Вода и ямы в прямоугольнике клеток целиком. Зовётся из drawGround после пола. */
export function drawHollows(ctx, map, th, c0, c1, r0, r1, t) {
  const ts = map.ts;
  const water = collect(map, c0, c1, r0, r1, isWaterOf(map));
  if (water.length) drawWater(ctx, water, ts, th, t);
  const pits = collect(map, c0, c1, r0, r1, isPitOf(map));
  if (pits.length) drawPits(ctx, pits, ts, th, t);
}

/** Только неподвижная часть — для испечённого слоя земли. */
export function drawHollowsStill(ctx, map, th, c0, c1, r0, r1) {
  const ts = map.ts;
  const water = collect(map, c0, c1, r0, r1, isWaterOf(map));
  if (water.length) waterShape(ctx, water, ts, th, 0);
  const pits = collect(map, c0, c1, r0, r1, isPitOf(map));
  if (pits.length) pitShape(ctx, pits, ts, th);
}

/** Только движение — поверх испечённого слоя, каждый кадр. */
export function drawHollowsMotion(ctx, map, th, c0, c1, r0, r1, t) {
  const ts = map.ts;
  const water = collect(map, c0, c1, r0, r1, isWaterOf(map));
  if (water.length) waterMotion(ctx, water, ts, th, t);
  const pits = collect(map, c0, c1, r0, r1, isPitOf(map));
  if (pits.length) pitMotion(ctx, pits, ts, th, t);
}
