import { TH, rr, circ, ink } from '@as/render/theme.js';
import { frameDepth, mix, frameOf, at, onQuay, SX, SY, frameRing, grownPath, grown } from '@as/render/frame.js';
import { courtLayout, courtStill, courtMotion } from '@as/render/backdrop-court.js';
import { chessLayout, chessStill, chessMotion } from '@as/render/backdrop-chess.js';

export { frameDepth, inFrame } from '@as/render/frame.js';

/**
 * Фон арены: чем тема заменяет глухую рамку стен по краю карты.
 *
 * У каждой карты есть кольцо стен у края — у командных арен в две клетки,
 * у квадратов под столкновение в одну. По правилам это обычные стены и такими
 * остаются: фон меняет только картинку, как облик препятствия. Нарисованная
 * рядами кирпичей, рамка честна, но ничего не говорит о месте — а это
 * единственная полоса кадра, где не идёт бой и можно показать, где ты:
 * в гавани за парапетом открытое море с лодками, буями и маяком, у дворца —
 * сад с фонтанами (render/backdrop-court.js), у шахмат — игровой стол с сукном
 * и фигурами (render/backdrop-chess.js).
 *
 * Правило одно и держится жёстко: граница поля должна читаться стеной. Пуля
 * упирается в край рамки, поэтому по внутреннему краю всегда идёт парапет —
 * тёмная кромка с тенью, в цвет стен темы, — а всё живописное лежит за ним.
 * Иначе пуля исчезала бы над открытой водой, а вода на арене — ровно то,
 * над чем пули летят.
 *
 * Рамкой считаются только сплошные кольца обычных стен от края (frameDepth).
 * Стена, выступающая из рамки внутрь поля, — уже укрытие, и рисуется стеной:
 * иначе игрок видел бы море там, где на деле упрётся пуля.
 *
 * Фон неподвижен и печётся в слой земли вместе с полом (render/tiles.js);
 * каждый кадр поверх идут только блики на воде и луч маяка. Геометрия рамки
 * общая для всех фонов и живёт в render/frame.js.
 */

/** Есть ли у темы свой фон. Темы без него рисуют рамку стенами, как раньше. */
export const hasBackdrop = (th) => !!BACKDROPS[th.id];

/** Неподвижная часть фона — для испечённого слоя земли. */
export function drawBackdropStill(ctx, map, th) {
  const lay = layoutFor(map, th);
  if (lay) BACKDROPS[th.id].still(ctx, lay, th);
}

/** Движение поверх — каждый кадр, только то, что попало в кадр. */
export function drawBackdropMotion(ctx, map, th, view, t) {
  const lay = layoutFor(map, th);
  if (lay) BACKDROPS[th.id].motion(ctx, lay, th, view, t);
}

/* ---------- расстановка ---------- */

const layouts = new WeakMap();   // map → { version, id, lay }

/**
 * Где что стоит за краем. Считается один раз на карту: и печь, и движение
 * берут одну расстановку, иначе блик мог бы лечь поверх лодки.
 */
function layoutFor(map, th) {
  const bd = BACKDROPS[th.id];
  if (!bd) return null;
  const c = layouts.get(map);
  if (c && c.version === map.version && c.id === th.id) return c.lay;
  const d = frameDepth(map);
  const lay = d ? bd.layout(frameOf(map, d)) : null;
  layouts.set(map, { version: map.version, id: th.id, lay });
  return lay;
}

/** Угол, под которым предмет лежит вдоль стороны. */
const alongAngle = (side, flip) => (side.along === 'y' ? Math.PI / 2 : 0) + (flip ? Math.PI : 0);

/* ---------- общее ---------- */

/** Тень предмета на воде — тот же силуэт, сдвинутый вниз и вправо, покороче, чем на суше. */
function shadowed(ctx, ts, x, y, ang, silhouette, paint) {
  ctx.save();
  ctx.translate(x + ts * SX * 0.6, y + ts * SY * 0.6);
  ctx.rotate(ang);
  ctx.fillStyle = TH.shadow;
  silhouette();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  paint();
  ctx.restore();
}

/* ================= гавань ================= */

const HULLS = ['#f1ece0', '#3f8f86', '#e07b39', '#2f4d6e'];
const WOOD = '#a8784a', WOOD_DARK = '#7a5634', ROPE = '#e8d4a2', NAVY = '#2f4d6e';

function harborLayout(f) {
  const { ts, room, seed } = f;
  const items = [], bollards = [], fenders = [], lights = [], ropes = [];
  const big = room >= ts * 1.2;
  /* Мелочь масштабируется под полосу: в рамке в одну клетку моря остаётся
     полклетки, и буй там меньше, чем в рамке в две. */
  const small = Math.min(1, room / (ts * 1.1));

  const moor = (side, along, from) => {
    const q = onQuay(f, side, along, 0.5);
    bollards.push({ x: q.x, y: q.y, side, along });
    ropes.push({ from, to: q });
  };

  for (const side of f.sides) {
    const busy = [];   // занятые отрезки вдоль стороны
    const free = (a, r) => busy.every(([b0, b1]) => a + r < b0 || a - r > b1);

    // шхуна у причала — посередине верхней и нижней стороны
    if (big && side.along === 'x' && side.a1 - side.a0 >= ts * 12) {
      const L = Math.min(ts * 7, (side.a1 - side.a0) * 0.34);
      const Wd = Math.min(room * 0.84, ts * 1.3);
      const mid = (side.a0 + side.a1) / 2;
      const p = at(side, mid, room * 0.06);
      const ang = side.id === 2 ? 0 : Math.PI;
      items.push({ kind: 'ship', x: p.x, y: p.y, ang, L, Wd, r: L / 2 });
      busy.push([mid - L / 2 - ts, mid + L / 2 + ts]);
      for (const k of [-0.36, 0.36]) {
        const a = mid + k * L;
        moor(side, a + Math.sign(k) * ts * 0.4, at(side, a, room * 0.06 + Wd * 0.4));
      }
    }

    const step = ts * 3.3;
    let i = 0;
    for (let a = side.a0 + ts * 1.6; a < side.a1 - ts * 1.6; a += step, i++) {
      const h = mix(seed + side.id * 7919, i);
      const pos = a + ((h & 255) / 255 - 0.5) * ts;
      const kinds = big
        ? ['boat', 'boat', 'buoy', 'piles', 'ring', 'barrel', 'boat', 'none']
        : ['buoy', 'piles', 'ring', 'barrel', 'none'];
      const kind = kinds[(h >>> 8) % kinds.length];
      if (kind === 'none') continue;

      if (kind === 'boat') {
        const L = ts * 1.9 * Math.min(1, room / (ts * 1.5)), Wd = L * 0.36;
        if (!free(pos, L / 2 + ts * 0.3)) continue;
        busy.push([pos - L / 2, pos + L / 2]);
        const flip = !!(h & 0x10000);
        const p = at(side, pos, room * 0.5 - Wd * 0.5 - ts * 0.12);
        items.push({ kind, x: p.x, y: p.y, ang: alongAngle(side, flip), L, Wd, hull: HULLS[(h >>> 12) % HULLS.length], r: L / 2 });
        // носовой швартов — к кнехту чуть впереди носа
        const dir = flip ? -1 : 1;
        const bow = pos + dir * L * 0.36;
        moor(side, bow + dir * ts * 0.35, at(side, bow, room * 0.5 - Wd * 0.3));
        continue;
      }

      const jig = (((h >>> 20) & 255) / 255 - 0.5) * room * 0.3;
      const p = at(side, pos, jig);
      if (!free(pos, ts * 0.6)) continue;
      busy.push([pos - ts * 0.5, pos + ts * 0.5]);
      const s = small * (0.9 + ((h >>> 24) & 7) / 40);
      items.push({ kind, x: p.x, y: p.y, ang: alongAngle(side, false), s, gull: kind === 'piles' && !!(h & 0x20000), v: h, r: ts * 0.5 * s });
    }

    // кнехты через равные промежутки — там, где до швартовых далеко
    for (let a = side.a0 + ts * 2.5; a < side.a1 - ts * 1.5; a += ts * 5) {
      if (bollards.some((b) => b.side === side && Math.abs(b.along - a) < ts * 1.5)) continue;
      const q = onQuay(f, side, a, 0.5);
      bollards.push({ x: q.x, y: q.y, side, along: a });
    }
    // кранцы-покрышки по наружной грани, в промежутках между кнехтами
    for (let a = side.a0 + ts * 1.2; a < side.a1 - ts * 0.8; a += ts * 2.6) {
      if (bollards.some((b) => b.side === side && Math.abs(b.along - a) < ts * 0.7)) continue;
      const q = onQuay(f, side, a, 0);
      fenders.push({ x: q.x, y: q.y, side });
    }
  }

  // маяки — в двух углах из четырёх, в оставшихся камни с чайкой
  if (big) {
    const B = f.B;
    /* Башня растёт вверх от островка, поэтому островок опущен к низу угла:
       иначе купол верхнего маяка срезало бы краем карты. */
    for (const [cx, cy, kind] of [[B * 0.46, B * 0.62, 'light'], [f.W - B * 0.46, f.H - B * 0.38, 'light'],
      [f.W - B * 0.45, B * 0.45, 'rocks'], [B * 0.45, f.H - B * 0.45, 'rocks']]) {
      items.push({ kind, x: cx, y: cy, v: mix(seed, cx + cy), r: ts * 0.8 });
      if (kind === 'light') lights.push({ x: cx, y: cy - ts * 0.855, ph: (cx + cy) / ts });
    }
  }

  /* Где на воде вспыхивают блики: по одному на клетку рамки, в стороне от
     парапета и от всего, что на воде стоит, — блик поверх лодки выдал бы,
     что лодка нарисована на воде, а не плавает. */
  const glints = [];
  const cols = Math.round(f.W / ts), rows = Math.round(f.H / ts);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      if (cx >= f.d && cy >= f.d && cx < cols - f.d && cy < rows - f.d) continue;
      const h = mix(seed ^ 0x51ed, cx * 131 + cy);
      const x = (cx + 0.2 + (h & 15) / 25) * ts, y = (cy + 0.2 + ((h >>> 4) & 15) / 25) * ts;
      const gap = Math.max(f.x0 - f.P - x, x - (f.x1 + f.P), f.y0 - f.P - y, y - (f.y1 + f.P));
      if (gap < ts * 0.22) continue;
      if (items.some((it) => Math.hypot(it.x - x, it.y - y) < it.r + ts * 0.2)) continue;
      glints.push({ x, y, ph: (h >>> 8 & 255) / 40, w: ts * (0.07 + ((h >>> 16) & 7) / 80) });
    }
  }

  return { f, items, bollards, fenders, lights, ropes, glints };
}

function harborStill(ctx, lay, th) {
  const { f, items } = lay;
  const { ts, P } = f;

  ctx.save();
  frameRing(ctx, f);
  ctx.clip('evenodd');

  /* Море: у края карты глубина, у причала мелководье. Полосы концентричны
     парапету, поэтому в углах вода закругляется вместе с ним. */
  ctx.fillStyle = th.seaDeep;
  ctx.fillRect(0, 0, f.W, f.H);
  ctx.fillStyle = th.sea;
  grown(ctx, f, P + ts * 0.95); ctx.fill();
  ctx.fillStyle = th.seaShallow;
  grown(ctx, f, P + ts * 0.34); ctx.fill();
  ctx.strokeStyle = th.seaFoam;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = ts * 0.1;
  grown(ctx, f, P + ts * 0.06); ctx.stroke();
  ctx.globalAlpha = 1;

  // неподвижная зыбь — дуги, по которым вода читается водой и без анимации
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.lineWidth = ts * 0.035;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const g of lay.glints) {
    const x = g.x + ts * 0.2, y = g.y + ts * 0.3;
    ctx.moveTo(x - ts * 0.12, y);
    ctx.quadraticCurveTo(x, y + ts * 0.06, x + ts * 0.12, y);
  }
  ctx.stroke();

  for (const it of items) ITEMS[it.kind](ctx, it, ts, th);
  ctx.restore();

  quay(ctx, lay, th);
}

/**
 * Парапет по краю поля: тёмное тело в цвет стен и светлый камень поверху.
 * Это и есть та стена, в которую упирается пуля, поэтому она обведена тем же
 * контуром, что и стены, и бросает тень и на море, и на настил.
 */
function quay(ctx, lay, th) {
  const { f } = lay;
  const { ts, P } = f;
  // кольцо между двумя раздутиями поля; заливается по правилу чёт-нечет
  const ring = (e0, e1) => { grown(ctx, f, e1); grownPath(ctx, f, e0); };

  ctx.save();
  ctx.translate(ts * SX, ts * SY);
  ctx.fillStyle = TH.shadow;
  ring(0, P); ctx.fill('evenodd');
  ctx.restore();

  ctx.fillStyle = th.wall;
  ring(0, P); ctx.fill('evenodd');
  ink(ctx, TH.ow);

  ctx.fillStyle = th.quayCap;
  ring(P * 0.16, P * 0.8); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(40,24,14,.28)';
  ctx.lineWidth = ts * 0.025;
  ctx.stroke();

  // швы между плитами парапета — по одному на клетку
  ctx.beginPath();
  for (const side of f.sides) {
    for (let a = side.a0 + ts; a < side.a1; a += ts) {
      const p = onQuay(f, side, a, 0.2), q = onQuay(f, side, a, 0.84);
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    }
  }
  ctx.stroke();

  for (const fe of lay.fenders) fender(ctx, fe, ts);
  for (const r of lay.ropes) rope(ctx, r.from, r.to, ts);
  for (const b of lay.bollards) bollard(ctx, b.x, b.y, Math.min(ts * 0.13, P * 0.36));
}

/** Кнехт: чугунная тумба с шапкой, сверху — круг в круге. */
function bollard(ctx, x, y, r) {
  ctx.fillStyle = TH.shadow;
  circ(ctx, x + r * 0.5, y + r * 0.7, r); ctx.fill();
  ctx.fillStyle = '#2d3642';
  circ(ctx, x, y, r); ctx.fill(); ink(ctx, TH.ow * 0.7);
  ctx.fillStyle = '#56657a';
  circ(ctx, x - r * 0.15, y - r * 0.2, r * 0.55); ctx.fill();
}

/** Кранец — старая покрышка на наружной грани парапета. */
function fender(ctx, fe, ts) {
  const vert = fe.side.along === 'y';
  const w = ts * 0.16, l = ts * 0.34;
  ctx.fillStyle = '#2b2f35';
  rr(ctx, fe.x - (vert ? w : l) / 2, fe.y - (vert ? l : w) / 2, vert ? w : l, vert ? l : w, w * 0.45);
  ctx.fill(); ink(ctx, TH.ow * 0.6);
  ctx.fillStyle = '#4a515b';
  rr(ctx, fe.x - (vert ? w * 0.3 : l * 0.3), fe.y - (vert ? l * 0.3 : w * 0.3),
    vert ? w * 0.6 : l * 0.6, vert ? l * 0.6 : w * 0.6, w * 0.25);
  ctx.fill();
}

/** Швартов: провисший канат от лодки к кнехту. */
function rope(ctx, a, b, ts) {
  const mx = (a.x + b.x) / 2 + ts * 0.06, my = (a.y + b.y) / 2 + ts * 0.12;
  ctx.lineCap = 'round';
  for (const [col, w] of [[TH.outline, ts * 0.07], [ROPE, ts * 0.035]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
  }
}

/** Пенный след вокруг того, что стоит на воде: по нему видно, что оно плавает. */
function wake(ctx, rx, ry) {
  ctx.fillStyle = 'rgba(255,255,255,.2)';
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

/** Корпус с острым носом вдоль +x. */
function hullPath(ctx, L, Wd, bow = 0.2) {
  const hl = L / 2, hw = Wd / 2;
  ctx.beginPath();
  ctx.moveTo(-hl, -hw * 0.6);
  ctx.quadraticCurveTo(-hl, -hw, -hl * 0.7, -hw);
  ctx.lineTo(hl * bow, -hw);
  ctx.quadraticCurveTo(hl * 0.85, -hw, hl, 0);
  ctx.quadraticCurveTo(hl * 0.85, hw, hl * bow, hw);
  ctx.lineTo(-hl * 0.7, hw);
  ctx.quadraticCurveTo(-hl, hw, -hl, hw * 0.6);
  ctx.closePath();
}

/* Всё, что стоит на воде. Каждый рисуется у себя в осях: (0, 0) — середина,
   +x — вдоль стороны, поэтому одна лодка годится и для боковой полосы,
   и для верхней. */
const ITEMS = {
  boat(ctx, it, ts) {
    const { L, Wd } = it;
    shadowed(ctx, ts, it.x, it.y, it.ang, () => hullPath(ctx, L, Wd), () => {
      wake(ctx, L * 0.56, Wd * 0.72);
      ctx.fillStyle = it.hull;
      hullPath(ctx, L, Wd); ctx.fill(); ink(ctx, TH.ow * 0.8);
      ctx.save(); ctx.scale(0.84, 0.7);
      ctx.fillStyle = WOOD;
      hullPath(ctx, L, Wd); ctx.fill();
      ctx.restore();
      ctx.fillStyle = WOOD_DARK;
      for (const k of [-0.28, 0.12]) ctx.fillRect(L * k - ts * 0.05, -Wd * 0.34, ts * 0.1, Wd * 0.68);
      // вёсла вдоль борта
      ctx.strokeStyle = '#d7b27a'; ctx.lineWidth = ts * 0.04; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-L * 0.36, -Wd * 0.12); ctx.lineTo(L * 0.2, -Wd * 0.2); ctx.stroke();
    });
  },

  ship(ctx, it, ts) {
    const { L, Wd } = it;
    const hl = L / 2;
    shadowed(ctx, ts, it.x, it.y, it.ang, () => hullPath(ctx, L, Wd, 0.45), () => {
      wake(ctx, hl * 1.08, Wd * 0.7);
      // бушприт торчит за нос — рисуется под корпусом
      ctx.lineCap = 'round';
      for (const [col, w] of [[TH.outline, ts * 0.1], [WOOD_DARK, ts * 0.06]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(hl * 0.8, 0); ctx.lineTo(hl + ts * 0.55, 0); ctx.stroke();
      }
      ctx.fillStyle = NAVY;
      hullPath(ctx, L, Wd, 0.45); ctx.fill(); ink(ctx);
      ctx.save(); ctx.scale(0.9, 0.78);
      ctx.fillStyle = '#c69662';
      hullPath(ctx, L, Wd, 0.45); ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(90,58,30,.35)'; ctx.lineWidth = ts * 0.025;
      ctx.beginPath();
      for (let k = -3; k <= 3; k++) { ctx.moveTo(-hl, Wd * k / 8); ctx.lineTo(hl, Wd * k / 8); }
      ctx.stroke();
      ctx.restore();

      // рубка на корме, на крыше — отпечаток лапы: шхуна кота-моряка
      const cw = L * 0.2, ch = Wd * 0.5;
      ctx.fillStyle = TH.shadow;
      rr(ctx, -hl * 0.8 + ts * 0.05, -ch / 2 + ts * 0.08, cw, ch, ts * 0.08); ctx.fill();
      ctx.fillStyle = '#8f4a36';
      rr(ctx, -hl * 0.8, -ch / 2, cw, ch, ts * 0.08); ctx.fill(); ink(ctx);
      ctx.fillStyle = '#b35f45';
      rr(ctx, -hl * 0.8 + ts * 0.07, -ch / 2 + ts * 0.07, cw - ts * 0.14, ch - ts * 0.14, ts * 0.05); ctx.fill();
      const px = -hl * 0.8 + cw / 2 - ts * 0.04;
      ctx.fillStyle = '#f1e2c4';
      ctx.beginPath(); ctx.ellipse(px, 0, ts * 0.08, ts * 0.095, 0, 0, Math.PI * 2); ctx.fill();
      for (const [dx, dy] of [[0.1, -0.12], [0.14, -0.04], [0.14, 0.04], [0.1, 0.12]]) {
        circ(ctx, px + ts * dx, ts * dy, ts * 0.035); ctx.fill();
      }

      // люк трюма
      ctx.fillStyle = '#6d4a2c';
      rr(ctx, hl * 0.02, -Wd * 0.17, L * 0.12, Wd * 0.34, ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.6);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = ts * 0.02;
      ctx.beginPath();
      ctx.moveTo(hl * 0.02 + L * 0.06, -Wd * 0.17); ctx.lineTo(hl * 0.02 + L * 0.06, Wd * 0.17);
      ctx.moveTo(hl * 0.02, 0); ctx.lineTo(hl * 0.02 + L * 0.12, 0);
      ctx.stroke();

      // ванты от мачт к бортам
      ctx.strokeStyle = 'rgba(40,30,20,.45)'; ctx.lineWidth = ts * 0.02;
      ctx.beginPath();
      for (const mx of [-hl * 0.2, hl * 0.42]) {
        for (const s of [-1, 1]) { ctx.moveTo(mx, 0); ctx.lineTo(mx - ts * 0.3, s * Wd * 0.38); ctx.moveTo(mx, 0); ctx.lineTo(mx + ts * 0.25, s * Wd * 0.38); }
      }
      ctx.stroke();
      // убранные паруса вдоль гиков и мачты
      for (const mx of [-hl * 0.2, hl * 0.42]) {
        const len = L * 0.26;
        ctx.fillStyle = '#efe3c6';
        rr(ctx, mx - len, -ts * 0.08, len, ts * 0.16, ts * 0.08); ctx.fill(); ink(ctx, TH.ow * 0.6);
        ctx.strokeStyle = '#b89a66'; ctx.lineWidth = ts * 0.025;
        ctx.beginPath();
        for (let k = 1; k < 4; k++) { ctx.moveTo(mx - len * k / 4, -ts * 0.08); ctx.lineTo(mx - len * k / 4, ts * 0.08); }
        ctx.stroke();
        ctx.fillStyle = WOOD_DARK;
        circ(ctx, mx, 0, ts * 0.1); ctx.fill(); ink(ctx, TH.ow * 0.7);
      }
    });
  },

  buoy(ctx, it, ts) {
    const r = ts * 0.26 * it.s;
    shadowed(ctx, ts, it.x, it.y, 0, () => circ(ctx, 0, 0, r), () => {
      wake(ctx, r * 1.45, r * 1.3);
      ctx.fillStyle = '#f07a2a';
      circ(ctx, 0, 0, r); ctx.fill(); ink(ctx, TH.ow * 0.7);
      ctx.fillStyle = '#f7f3ea';
      circ(ctx, 0, 0, r * 0.66); ctx.fill();
      ctx.fillStyle = '#f07a2a';
      circ(ctx, 0, 0, r * 0.34); ctx.fill();
      ctx.fillStyle = '#2d3642';
      circ(ctx, 0, 0, r * 0.16); ctx.fill();
    });
  },

  ring(ctx, it, ts) {
    const r = ts * 0.24 * it.s;
    shadowed(ctx, ts, it.x, it.y, (it.v & 7) * 0.4, () => { circ(ctx, 0, 0, r); }, () => {
      wake(ctx, r * 1.35, r * 1.35);
      ctx.lineWidth = r * 0.5 + TH.ow * 1.2; ctx.strokeStyle = TH.outline;
      circ(ctx, 0, 0, r * 0.74); ctx.stroke();
      ctx.lineWidth = r * 0.5; ctx.strokeStyle = '#f7f3ea';
      circ(ctx, 0, 0, r * 0.74); ctx.stroke();
      ctx.strokeStyle = '#f07a2a';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath(); ctx.arc(0, 0, r * 0.74, k * Math.PI / 2, k * Math.PI / 2 + Math.PI / 4); ctx.stroke();
      }
    });
  },

  barrel(ctx, it, ts) {
    const r = ts * 0.22 * it.s;
    shadowed(ctx, ts, it.x, it.y, 0, () => circ(ctx, 0, 0, r), () => {
      wake(ctx, r * 1.4, r * 1.3);
      ctx.fillStyle = WOOD;
      circ(ctx, 0, 0, r); ctx.fill(); ink(ctx, TH.ow * 0.7);
      ctx.strokeStyle = '#4b5058'; ctx.lineWidth = r * 0.16;
      circ(ctx, 0, 0, r * 0.78); ctx.stroke();
      ctx.strokeStyle = 'rgba(70,45,22,.5)'; ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(r * 0.5, -r * 0.2); ctx.moveTo(-r * 0.5, r * 0.2); ctx.lineTo(r * 0.5, r * 0.2); ctx.stroke();
    });
  },

  piles(ctx, it, ts) {
    const r = ts * 0.13 * it.s;
    const spots = [[-r * 1.3, -r * 0.4], [r * 1.2, -r * 0.7], [0, r * 1.2]];
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.ang);
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    for (const [x, y] of spots) { circ(ctx, x, y, r * 1.5); ctx.fill(); }
    ctx.restore();
    for (const [lx, ly] of spots) {
      const c = Math.cos(it.ang), s = Math.sin(it.ang);
      const x = it.x + lx * c - ly * s, y = it.y + lx * s + ly * c;
      ctx.fillStyle = TH.shadow;
      circ(ctx, x + ts * SX * 0.6, y + ts * SY * 0.6, r); ctx.fill();
      ctx.fillStyle = WOOD_DARK;
      circ(ctx, x, y, r); ctx.fill(); ink(ctx, TH.ow * 0.6);
      ctx.strokeStyle = '#a07a52'; ctx.lineWidth = r * 0.18;
      circ(ctx, x, y, r * 0.55); ctx.stroke();
    }
    if (it.gull) gull(ctx, it.x + spots[1][0] * Math.cos(it.ang), it.y + spots[1][0] * Math.sin(it.ang) - r * 0.5, r * 1.4);
  },

  light(ctx, it, ts) {
    island(ctx, it, ts);
    const x = it.x, base = it.y + ts * 0.2;
    const wb = ts * 0.3, wt = ts * 0.22, top = base - ts * 0.9;
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(x - wb, base); ctx.lineTo(x - wt, top); ctx.lineTo(x + wt, top); ctx.lineTo(x + wb, base);
      ctx.quadraticCurveTo(x, base + ts * 0.1, x - wb, base);
      ctx.closePath();
    };
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.2, base + ts * 0.02, ts * 0.38, ts * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2eee4';
    body(); ctx.fill();
    ctx.save(); body(); ctx.clip();
    ctx.fillStyle = NAVY;
    for (const k of [0.22, 0.58]) ctx.fillRect(x - wb, base - ts * 0.9 * k - ts * 0.09, wb * 2, ts * 0.18);
    ctx.restore();
    body(); ink(ctx);
    // галерея, фонарь и купол
    ctx.fillStyle = '#2d3642';
    rr(ctx, x - wt - ts * 0.07, top - ts * 0.06, (wt + ts * 0.07) * 2, ts * 0.1, ts * 0.03); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.fillStyle = '#ffe9a0';
    rr(ctx, x - wt * 0.7, top - ts * 0.26, wt * 1.4, ts * 0.21, ts * 0.03); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.fillStyle = NAVY;
    ctx.beginPath();
    ctx.moveTo(x - wt * 0.95, top - ts * 0.25);
    ctx.quadraticCurveTo(x, top - ts * 0.55, x + wt * 0.95, top - ts * 0.25);
    ctx.closePath(); ctx.fill(); ink(ctx, TH.ow * 0.7);
  },

  rocks(ctx, it, ts) {
    island(ctx, it, ts);
    gull(ctx, it.x + ts * 0.05, it.y - ts * 0.18, ts * 0.19);
  },
};

/** Каменистый островок: валуны по кругу, пена у подножия. */
function island(ctx, it, ts) {
  const h = it.v;
  ctx.fillStyle = 'rgba(255,255,255,.24)';
  circ(ctx, it.x, it.y, ts * 0.62); ctx.fill();
  const stones = [];
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2 + (h & 7) * 0.3;
    const d = ts * (0.3 + ((h >>> (k * 3)) & 3) * 0.03);
    stones.push([it.x + Math.cos(a) * d, it.y + Math.sin(a) * d * 0.85, ts * (0.15 + ((h >>> (k * 2 + 8)) & 3) * 0.025)]);
  }
  stones.push([it.x, it.y, ts * 0.3]);
  stones.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r] of stones) {
    ctx.fillStyle = TH.shadow;
    circ(ctx, x + r * 0.35, y + r * 0.5, r); ctx.fill();
  }
  for (const [x, y, r] of stones) {
    ctx.fillStyle = '#7f7466';
    circ(ctx, x, y, r); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.fillStyle = '#a19584';
    circ(ctx, x - r * 0.18, y - r * 0.22, r * 0.62); ctx.fill();
  }
}

/** Чайка сидит: белое тельце, серое крыло, оранжевый клюв. */
function gull(ctx, x, y, s) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(x, y, s * 0.55, s * 0.32, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, TH.ow * 0.45);
  ctx.fillStyle = '#9aa3ad';
  ctx.beginPath(); ctx.ellipse(x - s * 0.12, y - s * 0.02, s * 0.36, s * 0.2, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  circ(ctx, x + s * 0.42, y - s * 0.22, s * 0.2); ctx.fill(); ink(ctx, TH.ow * 0.45);
  ctx.fillStyle = '#f0a02a';
  ctx.beginPath(); ctx.moveTo(x + s * 0.58, y - s * 0.26); ctx.lineTo(x + s * 0.82, y - s * 0.2); ctx.lineTo(x + s * 0.58, y - s * 0.15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = TH.outline;
  circ(ctx, x + s * 0.46, y - s * 0.26, s * 0.045); ctx.fill();
}

/** Чайка в полёте — пологая «М» с тенью на воде. */
function flyingGull(ctx, x, y, s, flap) {
  const k = 0.35 + flap * 0.35;
  const path = (ox, oy) => {
    ctx.beginPath();
    ctx.moveTo(ox - s, oy - s * k);
    ctx.quadraticCurveTo(ox - s * 0.5, oy - s * k * 1.4, ox, oy);
    ctx.quadraticCurveTo(ox + s * 0.5, oy - s * k * 1.4, ox + s, oy - s * k);
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = s * 0.22;
  path(x + s * 0.9, y + s * 1.6); ctx.stroke();
  ctx.strokeStyle = TH.outline; ctx.lineWidth = s * 0.26;
  path(x, y); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.14;
  path(x, y); ctx.stroke();
}

function harborMotion(ctx, lay, th, view, t) {
  const { f } = lay;
  const { ts, P } = f;
  const inView = (x, y, m) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, f.W, f.H);
  grownPath(ctx, f, P);
  ctx.clip('evenodd');

  // рябь и редкие блики — тем же приёмом, что у воды на арене
  ctx.strokeStyle = th.waterLine;
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = ts * 0.04;
  ctx.lineCap = 'round';
  for (const g of lay.glints) {
    if (!inView(g.x, g.y, ts)) continue;
    const x = g.x + Math.sin(t * 0.9 + g.ph) * ts * 0.05;
    ctx.globalAlpha = 0.3 + 0.22 * Math.sin(t * 1.5 + g.ph);
    ctx.beginPath();
    ctx.moveTo(x - g.w, g.y);
    ctx.quadraticCurveTo(x - g.w / 2, g.y - g.w * 0.55, x, g.y);
    ctx.quadraticCurveTo(x + g.w / 2, g.y - g.w * 0.55, x + g.w, g.y);
    ctx.stroke();
    const s = Math.max(0, Math.sin(t * 0.7 + g.ph * 1.9)) ** 14;
    if (s > 0.03) {
      ctx.globalAlpha = s;
      const r = ts * 0.08 * s;
      ctx.beginPath();
      ctx.moveTo(x, g.y - ts * 0.2 - r * 1.6); ctx.lineTo(x + r * 0.35, g.y - ts * 0.2);
      ctx.lineTo(x, g.y - ts * 0.2 + r * 1.6); ctx.lineTo(x - r * 0.35, g.y - ts * 0.2);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // огонёк на буях мигает, каждый в своё время
  for (const it of lay.items) {
    if (it.kind !== 'buoy' || !inView(it.x, it.y, ts)) continue;
    const a = Math.max(0, Math.sin(t * 2.2 + (it.v & 255) / 20)) ** 6;
    if (a < 0.03) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff3b0';
    circ(ctx, it.x, it.y, ts * 0.07 * it.s + ts * 0.02); ctx.fill();
  }
  ctx.globalAlpha = 1;

  /* Луч маяка крутится, но только над морем: обрезка та же, что у бликов,
     и через парапет на поле он не заходит — там он спорил бы с атаками. */
  for (const L of lay.lights) {
    if (!inView(L.x, L.y, ts * 4)) continue;
    const a = t * 0.7 + L.ph;
    const len = ts * 3.2;
    const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, len);
    g.addColorStop(0, 'rgba(255,240,170,.5)');
    g.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = g;
    for (const k of [0, Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(L.x, L.y);
      ctx.arc(L.x, L.y, len, a + k - 0.2, a + k + 0.2);
      ctx.closePath();
      ctx.fill();
    }
    // чайка кружит над маяком
    const ga = t * 0.6 + L.ph;
    flyingGull(ctx, L.x + Math.cos(ga) * ts * 0.95, L.y + ts * 0.6 + Math.sin(ga) * ts * 0.55, ts * 0.16, (Math.sin(t * 7 + L.ph) + 1) / 2);
  }
  ctx.restore();

  // лампа светит поверх всего фона — она выше парапета
  for (const L of lay.lights) {
    if (!inView(L.x, L.y, ts)) continue;
    const pulse = 0.75 + 0.25 * Math.sin(t * 3 + L.ph);
    const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, ts * 0.42);
    g.addColorStop(0, 'rgba(255,245,190,' + (0.9 * pulse).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,245,190,0)');
    ctx.fillStyle = g;
    circ(ctx, L.x, L.y, ts * 0.42); ctx.fill();
  }
}

/** Тема → фон. Чего здесь нет, у того рамка остаётся стенами. */
const BACKDROPS = {
  harbor: { layout: harborLayout, still: harborStill, motion: harborMotion },
  court: { layout: courtLayout, still: courtStill, motion: courtMotion },
  chess: { layout: chessLayout, still: chessStill, motion: chessMotion },
};
