import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { mix, at, onQuay, grownPath, grown } from '@as/render/frame.js';

/**
 * Фон дворца — тема «Дворец» (court), родная для Миры.
 *
 * Устроен как гавань (render/backdrop.js): за рамкой поля вместо моря сад
 * звёздного дворца, а граница поля — балюстрада в цвет стен темы, с контуром
 * и тенью. Пуля упирается ровно в неё; сад, фонтаны и дворец лежат за ней.
 *
 * Наверху фасад дворца, внизу пруд с лебедями, по бокам фонтаны, розы,
 * топиарии, фонари и живые изгороди, по углам башни с флажками, беседка и
 * обсерватория, из телескопа которой вылетают звёздочки. Всё на газоне,
 * стриженном полосами вдоль балюстрады.
 *
 * Цвета: розовый уведён в лиловый — красная команда соперника (#ff6a6a)
 * остаётся самым тёплым пятном кадра. Жёлтого нет вовсе, он у кубов силы;
 * «золото» здесь розовое.
 *
 * Неподвижное печётся в слой земли; каждый кадр поверх — струи фонтанов,
 * лебеди, искры, флажки и свет фонарей, только то, что в кадре.
 */

/* Цвета сада. Газон — в теме (terrain.js): его же берёт миниатюра карты. */
const C = {
  gravel: '#f3e1d8', gravelDot: '#dcc2b8',
  palace: '#f4bdd2', palaceShade: '#e29dbb', roof: '#9a86cf', roofDark: '#7c68b6',
  trim: '#fff6fa', glass: '#8acbed', door: '#6d57a8', rosegold: '#e7a9b4',
  hedge: '#3f8a5a', hedgeLight: '#56a36f', pot: '#fff1f7',
  roses: ['#ff8fc0', '#ffc4dd', '#ffffff', '#e877ab'],
  water: '#5ec8e6', waterDeep: '#3aa6cf', lamp: '#5b4a86', tube: '#3b3f6e', dome: '#dcd6f2',
};

/** Наклон телескопа: смотрит вверх-влево, в небо над садом. */
const TILT = -2.3;

function starPath(ctx, x, y, R, r, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + i * Math.PI / 5, d = i & 1 ? r : R;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/* ---------- расстановка ---------- */

export function courtLayout(frame) {
  const { ts, room } = frame;
  /* Гравийная дорожка за балюстрадой: в рамке шириной в клетку её почти нет,
     чтобы газону осталось место. */
  const G = Math.min(ts * 0.3, room * 0.3);
  const f = { ...frame, G };
  const big = room >= ts * 1.2;
  const items = [], urns = [], flags = [], lamps = [], fountains = [];
  for (const side of f.sides) {
    const busy = [];
    const free = (a, r) => busy.every(([b0, b1]) => a + r < b0 || a - r > b1);
    const mid = (side.a0 + side.a1) / 2, len = side.a1 - side.a0;
    if (big && side.id === 2 && len >= ts * 12) {
      const L = Math.min(ts * 10, len * 0.46);
      items.push({ kind: 'palace', x: mid, y: f.y0 - f.P - G * 0.4, L, r: L / 2 });
      busy.push([mid - L / 2 - ts * 0.6, mid + L / 2 + ts * 0.6]);
    }
    if (big && side.id === 3 && len >= ts * 12) {
      const L = Math.min(ts * 7, len * 0.34);
      const p = at(side, mid, -G / 2);
      items.push({ kind: 'pool', x: p.x, y: p.y, L, Wd: (room - G) * 0.78, r: L / 2 });
      busy.push([mid - L / 2 - ts * 0.4, mid + L / 2 + ts * 0.4]);
    }
    const kinds = big
      ? ['fountain', 'roses', 'topiary', 'lamp', 'roses', 'topiary', 'hedge', 'lamp']
      : ['roses', 'topiary', 'hedge', 'lamp'];
    let i = 0;
    for (let a = side.a0 + ts * 1.3; a < side.a1 - ts * 1.3; a += ts * 2.4, i++) {
      const h = mix(f.seed + side.id * 7919, i);
      const pos = a + ((h & 255) / 255 - 0.5) * ts * 0.5;
      const kind = kinds[(h >>> 8) % kinds.length];
      const rad = kind === 'fountain' ? Math.min((room - G) * 0.44, ts * 0.72) : kind === 'hedge' ? ts * 0.7 : ts * 0.45;
      if (!free(pos, rad + ts * 0.3)) continue;
      busy.push([pos - rad, pos + rad]);
      const p = at(side, pos, -G / 2);
      const it = { kind, x: p.x, y: p.y, side, v: h, r: rad, s: Math.min(1, (room - G) / (ts * 1.1)) };
      items.push(it);
      if (kind === 'lamp') { lamps.push(it); it.glow = { x: p.x, y: p.y - ts * 0.78 * it.s - ts * 0.12 }; }
      if (kind === 'fountain') fountains.push(it);
    }
    for (let a = side.a0 + ts * 2; a < side.a1 - ts; a += ts * 4) {
      const q = onQuay(f, side, a, 0.5);
      urns.push({ x: q.x, y: q.y, v: mix(side.id, a) });
    }
  }
  if (big) {
    const B = f.B;
    const corners = [
      [B * 0.5, B * 0.7, 'tower'], [f.W - B * 0.5, B * 0.72, 'observatory'],
      [B * 0.5, f.H - B * 0.34, 'tower'], [f.W - B * 0.5, f.H - B * 0.42, 'gazebo'],
    ];
    for (const [x, y, kind] of corners) items.push({ kind, x, y, r: ts * 0.6, v: mix(x, y) });
  }
  items.sort((a, b) => a.y - b.y);
  const obs = items.find((it) => it.kind === 'observatory');
  if (obs) {
    // кончик телескопа — оттуда вылетают звёздочки (courtMotion)
    const r = ts * 0.46, ty = obs.y - ts * 0.34 - r * 0.45;
    obs.tip = { x: obs.x - r * 0.1 + Math.cos(TILT) * ts * 0.8, y: ty + Math.sin(TILT) * ts * 0.8 };
  }
  for (const it of items) {
    if (it.kind === 'tower') flags.push({ x: it.x, y: it.y - ts * 1.02 });
  }

  const sparks = [];
  const cols = Math.round(f.W / ts), rows = Math.round(f.H / ts);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      if (cx >= f.d && cy >= f.d && cx < cols - f.d && cy < rows - f.d) continue;
      const h = mix(0x51ed, cx * 131 + cy);
      if (h & 1) continue;
      const x = (cx + 0.2 + (h & 15) / 25) * ts, y = (cy + 0.2 + ((h >>> 4) & 15) / 25) * ts;
      const gap = Math.max(f.x0 - f.P - x, x - (f.x1 + f.P), f.y0 - f.P - y, y - (f.y1 + f.P));
      if (gap < ts * 0.3) continue;
      sparks.push({ x, y, ph: ((h >>> 8) & 255) / 40, pink: !!(h & 0x10000) });
    }
  }
  return { f, items, urns, flags, lamps, fountains, sparks, obs };
}

/* ---------- неподвижное ---------- */

export function courtStill(ctx, lay, th) {
  const { f } = lay;
  const { ts, P, G } = f;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, f.W, f.H);
  ctx.rect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
  ctx.clip('evenodd');

  // газон со стрижкой полосами, полосы идут вдоль балюстрады
  ctx.fillStyle = th.lawn;
  ctx.fillRect(0, 0, f.W, f.H);
  ctx.fillStyle = th.lawnLight;
  for (let e = P + G + ts * 0.25; e < f.B + ts; e += ts * 0.5) {
    ctx.beginPath(); grownPath(ctx, f, e + ts * 0.25); grownPath(ctx, f, e); ctx.fill('evenodd');
  }
  // белые и розовые цветочки по газону
  for (let i = 0; i < 400; i++) {
    const h = mix(99, i);
    const x = (h & 0xffff) / 0xffff * f.W, y = ((h >>> 16) & 0xffff) / 0xffff * f.H;
    const gap = Math.max(f.x0 - P - G - x, x - (f.x1 + P + G), f.y0 - P - G - y, y - (f.y1 + P + G));
    if (gap < ts * 0.1) continue;
    ctx.fillStyle = h & 0x100 ? 'rgba(255,255,255,.75)' : 'rgba(255,170,210,.8)';
    circ(ctx, x, y, ts * 0.028); ctx.fill();
  }
  // гравийная дорожка вдоль балюстрады
  ctx.fillStyle = C.gravel;
  ctx.beginPath(); grownPath(ctx, f, P + G); grownPath(ctx, f, P); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(80,120,70,.35)'; ctx.lineWidth = ts * 0.03;
  grown(ctx, f, P + G); ctx.stroke();
  ctx.fillStyle = C.gravelDot;
  for (let i = 0; i < 600; i++) {
    const h = mix(1234, i);
    const side = f.sides[h & 3];
    const along = side.a0 - P + ((h >>> 2) & 0xffff) / 0xffff * (side.a1 - side.a0 + 2 * P);
    const k = ((h >>> 18) & 255) / 255;
    const q = side.face - (side.n[0] || side.n[1]) * G * k;
    const x = side.along === 'y' ? q : along, y = side.along === 'y' ? along : q;
    circ(ctx, x, y, ts * 0.018); ctx.fill();
  }

  for (const it of lay.items) ITEMS[it.kind](ctx, it, ts, f);
  ctx.restore();

  balustradeFrame(ctx, lay, th);
}

/**
 * Балюстрада по краю поля — та стена, в которую упирается пуля: тело в цвет
 * стен темы, белые перила поверху, балясины по наружной грани и вазоны с
 * розами через каждые четыре клетки.
 */
function balustradeFrame(ctx, lay, th) {
  const { f } = lay;
  const { ts, P } = f;
  const ring = (e0, e1) => { grown(ctx, f, e1); grownPath(ctx, f, e0); };
  ctx.save();
  ctx.translate(ts * 0.08, ts * 0.13);
  ctx.fillStyle = TH.shadow;
  ring(0, P); ctx.fill('evenodd');
  ctx.restore();
  ctx.fillStyle = th.wall;
  ring(0, P); ctx.fill('evenodd');
  ink(ctx, TH.ow);
  ctx.fillStyle = th.quayCap;
  ring(P * 0.16, P * 0.8); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(90,40,70,.25)'; ctx.lineWidth = ts * 0.025; ctx.stroke();
  // балясины по наружной грани — точками, как их видно сверху
  ctx.fillStyle = C.trim;
  for (const side of f.sides) {
    for (let a = side.a0 - P * 0.5; a < side.a1 + P * 0.5; a += ts * 0.25) {
      const q = onQuay(f, side, a, -0.02);
      circ(ctx, q.x, q.y, ts * 0.045); ctx.fill();
    }
  }
  for (const u of lay.urns) {
    const r = Math.min(ts * 0.13, P * 0.36);
    ctx.fillStyle = TH.shadow; circ(ctx, u.x + r * 0.5, u.y + r * 0.7, r); ctx.fill();
    ctx.fillStyle = C.trim; circ(ctx, u.x, u.y, r); ctx.fill(); ink(ctx, TH.ow * 0.7);
    ctx.fillStyle = C.hedge; circ(ctx, u.x, u.y - r * 0.1, r * 0.62); ctx.fill();
    ctx.fillStyle = C.roses[u.v % 4]; circ(ctx, u.x, u.y - r * 0.15, r * 0.34); ctx.fill();
  }
}

/** Окно с полукруглым верхом. */
function archWindow(ctx, x, y, w, h, fill = C.glass) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + h);
  ctx.lineTo(x - w / 2, y + w / 2);
  ctx.arc(x, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w / 2, y + h);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ink(ctx, TH.ow * 0.5);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.fillRect(x - w * 0.3, y + w * 0.35, w * 0.16, h * 0.4);
}

const ITEMS = {
  palace(ctx, it, ts) {
    const { x: mx, y: yb, L } = it;
    const hf = ts * 0.62, roofH = ts * 0.34;
    const xL = mx - L / 2, xR = mx + L / 2;
    ctx.fillStyle = TH.shadow;
    ctx.fillRect(xL + ts * 0.1, yb - ts * 0.05, L, ts * 0.14);
    // крыша за фасадом
    ctx.fillStyle = C.roof;
    ctx.beginPath();
    ctx.moveTo(xL + ts * 0.1, yb - hf); ctx.lineTo(xL + ts * 0.45, yb - hf - roofH);
    ctx.lineTo(xR - ts * 0.45, yb - hf - roofH); ctx.lineTo(xR - ts * 0.1, yb - hf);
    ctx.closePath(); ctx.fill(); ink(ctx);
    ctx.strokeStyle = 'rgba(60,40,110,.35)'; ctx.lineWidth = ts * 0.025;
    ctx.beginPath();
    for (let rx = xL + ts * 0.7; rx < xR - ts * 0.5; rx += ts * 0.36) {
      ctx.moveTo(rx, yb - hf - roofH + ts * 0.04); ctx.lineTo(rx - ts * 0.06, yb - hf - ts * 0.02);
    }
    ctx.stroke();
    // фасад
    ctx.fillStyle = C.palace;
    rr(ctx, xL, yb - hf, L, hf, ts * 0.04); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.palaceShade;
    ctx.fillRect(xL + ts * 0.03, yb - ts * 0.11, L - ts * 0.06, ts * 0.09);
    ctx.fillStyle = C.trim;
    rr(ctx, xL - ts * 0.05, yb - hf - ts * 0.06, L + ts * 0.1, ts * 0.1, ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.6);
    const pw = ts * 2.3;
    for (let wx = xL + ts * 0.45; wx < xR - ts * 0.3; wx += ts * 0.62) {
      if (Math.abs(wx - mx) < pw / 2 + ts * 0.2) continue;
      ctx.fillStyle = C.trim;
      ctx.fillRect(wx + ts * 0.26, yb - hf + ts * 0.04, ts * 0.06, hf - ts * 0.15);
      archWindow(ctx, wx, yb - hf + ts * 0.13, ts * 0.24, ts * 0.32);
    }
    // купол над центральным павильоном — за фронтоном
    const dy = yb - hf - ts * 0.18;
    ctx.fillStyle = C.roof;
    ctx.beginPath(); ctx.ellipse(mx, dy, ts * 0.6, ts * 0.5, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx);
    ctx.strokeStyle = C.trim; ctx.lineWidth = ts * 0.035;
    ctx.beginPath();
    for (const k of [-0.5, 0, 0.5]) { ctx.moveTo(mx + k * ts * 0.6, dy); ctx.quadraticCurveTo(mx + k * ts * 0.25, dy - ts * 0.4, mx, dy - ts * 0.5); }
    ctx.stroke();
    starPath(ctx, mx, dy - ts * 0.58, ts * 0.12, ts * 0.05);
    ctx.fillStyle = '#f1ecff'; ctx.fill(); ink(ctx, TH.ow * 0.6);
    // павильон: колонны, дверь, фронтон со звездой
    ctx.fillStyle = shade(C.palace, 1.04);
    rr(ctx, mx - pw / 2, yb - hf - ts * 0.04, pw, hf + ts * 0.12, ts * 0.04); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.trim;
    for (const k of [-0.42, -0.2, 0.2, 0.42]) {
      rr(ctx, mx + k * pw - ts * 0.05, yb - hf + ts * 0.05, ts * 0.1, hf - ts * 0.06, ts * 0.03); ctx.fill(); ink(ctx, TH.ow * 0.45);
    }
    archWindow(ctx, mx, yb - hf + ts * 0.12, ts * 0.34, hf - ts * 0.1, C.door);
    ctx.fillStyle = C.rosegold; circ(ctx, mx + ts * 0.08, yb - ts * 0.2, ts * 0.025); ctx.fill();
    ctx.fillStyle = C.trim;
    ctx.beginPath();
    ctx.moveTo(mx - pw / 2 - ts * 0.08, yb - hf - ts * 0.04);
    ctx.lineTo(mx, yb - hf - ts * 0.4);
    ctx.lineTo(mx + pw / 2 + ts * 0.08, yb - hf - ts * 0.04);
    ctx.closePath(); ctx.fill(); ink(ctx);
    starPath(ctx, mx, yb - hf - ts * 0.17, ts * 0.1, ts * 0.045);
    ctx.fillStyle = '#ff9cc6'; ctx.fill(); ink(ctx, TH.ow * 0.4);
    // угловые башенки фасада
    for (const ex of [xL + ts * 0.3, xR - ts * 0.3]) {
      const tw = ts * 0.6, top = yb - hf - ts * 0.14;
      ctx.fillStyle = C.palace;
      rr(ctx, ex - tw / 2, top, tw, yb - top, ts * 0.04); ctx.fill(); ink(ctx);
      archWindow(ctx, ex, top + ts * 0.12, ts * 0.18, ts * 0.26);
      ctx.fillStyle = C.roof;
      ctx.beginPath();
      ctx.moveTo(ex - tw / 2 - ts * 0.05, top); ctx.lineTo(ex, top - ts * 0.4); ctx.lineTo(ex + tw / 2 + ts * 0.05, top);
      ctx.closePath(); ctx.fill(); ink(ctx);
      ctx.fillStyle = '#f1ecff'; circ(ctx, ex, top - ts * 0.42, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.5);
    }
  },

  pool(ctx, it, ts) {
    const { x, y, L, Wd } = it;
    ctx.fillStyle = TH.shadow;
    rr(ctx, x - L / 2 + ts * 0.06, y - Wd / 2 + ts * 0.08, L, Wd, Wd / 2); ctx.fill();
    ctx.fillStyle = C.trim;
    rr(ctx, x - L / 2, y - Wd / 2, L, Wd, Wd / 2); ctx.fill(); ink(ctx);
    const e = ts * 0.11;
    ctx.fillStyle = C.waterDeep;
    rr(ctx, x - L / 2 + e, y - Wd / 2 + e, L - e * 2, Wd - e * 2, Wd / 2 - e); ctx.fill();
    ctx.fillStyle = C.water;
    rr(ctx, x - L / 2 + e, y - Wd / 2 + e, L - e * 2, (Wd - e * 2) * 0.55, Wd / 2 - e); ctx.fill();
    // кувшинки
    for (const k of [-0.36, -0.12, 0.3]) {
      const lx = x + k * L, ly = y + (k > 0 ? 0.12 : -0.05) * Wd;
      ctx.fillStyle = C.hedgeLight;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, ts * 0.13, 0.4, Math.PI * 2 - 0.1); ctx.closePath(); ctx.fill(); ink(ctx, TH.ow * 0.4);
      ctx.fillStyle = C.roses[1]; circ(ctx, lx - ts * 0.02, ly - ts * 0.02, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.35);
    }
  },

  fountain(ctx, it, ts) {
    const { x, y } = it;
    const R = it.r;
    ctx.fillStyle = TH.shadow; circ(ctx, x + ts * 0.06, y + ts * 0.08, R); ctx.fill();
    ctx.fillStyle = C.trim; circ(ctx, x, y, R); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.water; circ(ctx, x, y, R * 0.78); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = ts * 0.025;
    circ(ctx, x, y, R * 0.55); ctx.stroke();
    // ножка и верхняя чаша
    ctx.fillStyle = C.trim;
    rr(ctx, x - R * 0.1, y - ts * 0.32, R * 0.2, ts * 0.34, R * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.beginPath(); ctx.ellipse(x, y - ts * 0.32, R * 0.4, R * 0.17, 0, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, TH.ow * 0.7);
    ctx.fillStyle = C.water;
    ctx.beginPath(); ctx.ellipse(x, y - ts * 0.33, R * 0.3, R * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  },

  roses(ctx, it, ts) {
    const vert = it.side.along === 'y';
    const rx = ts * (vert ? 0.34 : 0.55) * it.s, ry = ts * (vert ? 0.55 : 0.34) * it.s;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(it.x + ts * 0.06, it.y + ts * 0.09, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.hedge;
    ctx.beginPath(); ctx.ellipse(it.x, it.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.hedgeLight;
    ctx.beginPath(); ctx.ellipse(it.x - rx * 0.15, it.y - ry * 0.2, rx * 0.7, ry * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 7; k++) {
      const h = mix(it.v, k);
      const a = k / 7 * Math.PI * 2 + (h & 7);
      const d = 0.3 + ((h >>> 3) & 7) / 16;
      ctx.fillStyle = C.roses[(h >>> 6) % 4];
      circ(ctx, it.x + Math.cos(a) * rx * d, it.y + Math.sin(a) * ry * d, ts * 0.065 * it.s); ctx.fill(); ink(ctx, TH.ow * 0.35);
    }
  },

  topiary(ctx, it, ts) {
    const { x, y } = it;
    const s = it.s;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.14, y + ts * 0.04, ts * 0.3 * s, ts * 0.1 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.pot;
    ctx.beginPath();
    ctx.moveTo(x - ts * 0.16 * s, y - ts * 0.16 * s); ctx.lineTo(x + ts * 0.16 * s, y - ts * 0.16 * s);
    ctx.lineTo(x + ts * 0.11 * s, y + ts * 0.04 * s); ctx.lineTo(x - ts * 0.11 * s, y + ts * 0.04 * s);
    ctx.closePath(); ctx.fill(); ink(ctx, TH.ow * 0.7);
    ctx.fillStyle = C.rosegold;
    ctx.fillRect(x - ts * 0.15 * s, y - ts * 0.13 * s, ts * 0.3 * s, ts * 0.03 * s);
    for (const [oy, r] of [[-0.4, 0.22], [-0.74, 0.15]]) {
      ctx.fillStyle = C.hedge;
      circ(ctx, x, y + ts * oy * s, ts * r * s); ctx.fill(); ink(ctx);
      ctx.fillStyle = C.hedgeLight;
      circ(ctx, x - ts * r * 0.3 * s, y + ts * (oy - r * 0.3) * s, ts * r * 0.5 * s); ctx.fill();
    }
    // бант на макушке
    ctx.fillStyle = C.roses[0];
    circ(ctx, x, y - ts * 0.9 * s, ts * 0.05 * s); ctx.fill(); ink(ctx, TH.ow * 0.4);
  },

  lamp(ctx, it, ts) {
    const { x, y } = it;
    const h = ts * 0.78 * it.s;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.2, y + ts * 0.02, ts * 0.22, ts * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    for (const [col, w] of [[TH.outline, ts * 0.11], [C.lamp, ts * 0.06]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    }
    ctx.fillStyle = C.lamp; circ(ctx, x, y, ts * 0.08); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.fillStyle = '#fff4fb';
    rr(ctx, x - ts * 0.1, y - h - ts * 0.24, ts * 0.2, ts * 0.24, ts * 0.05); ctx.fill(); ink(ctx, TH.ow * 0.7);
    ctx.fillStyle = C.lamp;
    ctx.beginPath(); ctx.moveTo(x - ts * 0.14, y - h - ts * 0.23); ctx.lineTo(x, y - h - ts * 0.36); ctx.lineTo(x + ts * 0.14, y - h - ts * 0.23);
    ctx.closePath(); ctx.fill(); ink(ctx, TH.ow * 0.6);
  },

  hedge(ctx, it, ts) {
    const vert = it.side.along === 'y';
    const l = ts * 1.3, w = ts * 0.34 * it.s;
    const W = vert ? w : l, H = vert ? l : w;
    ctx.fillStyle = TH.shadow;
    rr(ctx, it.x - W / 2 + ts * 0.06, it.y - H / 2 + ts * 0.09, W, H, w * 0.45); ctx.fill();
    ctx.fillStyle = C.hedge;
    rr(ctx, it.x - W / 2, it.y - H / 2, W, H, w * 0.45); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.hedgeLight;
    rr(ctx, it.x - W / 2 + w * 0.15, it.y - H / 2 + w * 0.12, W - w * 0.4, H - w * 0.4, w * 0.3); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let k = -2; k <= 2; k++) {
      const px = vert ? it.x : it.x + k * l * 0.18, py = vert ? it.y + k * l * 0.18 : it.y;
      circ(ctx, px + (k & 1 ? 2 : -2), py, ts * 0.035); ctx.fill();
    }
  },

  tower(ctx, it, ts) {
    const { x, y } = it;
    const r = ts * 0.4, hb = ts * 0.55, hr = ts * 0.48;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.3, y + ts * 0.05, r * 1.25, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.palace;
    ctx.beginPath();
    ctx.moveTo(x - r, y - hb); ctx.lineTo(x - r, y);
    ctx.ellipse(x, y, r, r * 0.4, 0, Math.PI, 0, true);
    ctx.lineTo(x + r, y - hb);
    ctx.closePath(); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.palaceShade;
    ctx.fillRect(x + r * 0.45, y - hb + ts * 0.04, r * 0.5, hb);
    archWindow(ctx, x - r * 0.1, y - hb + ts * 0.13, ts * 0.18, ts * 0.26);
    ctx.fillStyle = C.trim;
    ctx.beginPath(); ctx.ellipse(x, y - hb, r * 1.12, r * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, TH.ow * 0.7);
    ctx.fillStyle = C.roof;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.05, y - hb);
    ctx.quadraticCurveTo(x - r * 0.3, y - hb - hr * 0.5, x, y - hb - hr);
    ctx.quadraticCurveTo(x + r * 0.3, y - hb - hr * 0.5, x + r * 1.05, y - hb);
    ctx.ellipse(x, y - hb, r * 1.05, r * 0.34, 0, 0, Math.PI);
    ctx.closePath(); ctx.fill(); ink(ctx);
    ctx.strokeStyle = C.roofDark; ctx.lineWidth = ts * 0.025;
    ctx.beginPath(); ctx.moveTo(x, y - hb - hr); ctx.quadraticCurveTo(x + r * 0.35, y - hb - hr * 0.4, x + r * 0.55, y - hb + r * 0.25); ctx.stroke();
  },

  observatory(ctx, it, ts) {
    const { x, y } = it;
    const r = ts * 0.46, hb = ts * 0.34;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.3, y + ts * 0.05, r * 1.25, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.palace;
    ctx.beginPath();
    ctx.moveTo(x - r, y - hb); ctx.lineTo(x - r, y);
    ctx.ellipse(x, y, r, r * 0.4, 0, Math.PI, 0, true);
    ctx.lineTo(x + r, y - hb);
    ctx.closePath(); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.door; archWindow(ctx, x, y - hb + ts * 0.1, ts * 0.16, ts * 0.26, C.door);
    // телескоп торчит из щели купола к небу
    const ty = y - hb - r * 0.45;
    ctx.save();
    ctx.translate(x - r * 0.1, ty);
    ctx.rotate(TILT);
    ctx.fillStyle = C.tube;
    rr(ctx, 0, -ts * 0.08, ts * 0.72, ts * 0.16, ts * 0.05); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.rosegold;
    for (const k of [0.25, 0.6]) { ctx.fillRect(ts * k, -ts * 0.08, ts * 0.05, ts * 0.16); }
    ctx.fillStyle = '#b8e4ff'; circ(ctx, ts * 0.72, 0, ts * 0.07); ctx.fill(); ink(ctx, TH.ow * 0.5);
    ctx.restore();
    ctx.fillStyle = C.dome;
    ctx.beginPath(); ctx.ellipse(x, y - hb, r * 1.02, r * 0.95, 0, Math.PI, 0); ctx.ellipse(x, y - hb, r * 1.02, r * 0.36, 0, 0, Math.PI); ctx.closePath();
    ctx.fill(); ink(ctx);
    ctx.fillStyle = C.tube;
    ctx.beginPath(); ctx.moveTo(x - r * 0.22, y - hb - r * 0.9); ctx.lineTo(x + r * 0.02, y - hb - r * 0.92); ctx.lineTo(x - r * 0.02, y - hb + r * 0.1); ctx.lineTo(x - r * 0.3, y - hb + r * 0.08); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.45, y - hb - r * 0.45, r * 0.16, r * 0.3, 0.5, 0, Math.PI * 2); ctx.fill();
  },

  gazebo(ctx, it, ts) {
    const { x, y } = it;
    const r = ts * 0.55, hc = ts * 0.45;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x + ts * 0.14, y + ts * 0.08, r * 1.1, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.trim;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx);
    const cols = [];
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + 0.3;
      cols.push([x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.34]);
    }
    cols.sort((a, b) => a[1] - b[1]);
    for (const [cx, cy] of cols) {
      ctx.fillStyle = C.trim;
      rr(ctx, cx - ts * 0.04, cy - hc, ts * 0.08, hc, ts * 0.02); ctx.fill(); ink(ctx, TH.ow * 0.45);
    }
    ctx.fillStyle = C.roof;
    ctx.beginPath(); ctx.ellipse(x, y - hc, r * 0.95, r * 0.8, 0, Math.PI, 0); ctx.ellipse(x, y - hc, r * 0.95, r * 0.3, 0, 0, Math.PI); ctx.closePath();
    ctx.fill(); ink(ctx);
    ctx.fillStyle = C.trim;
    ctx.fillRect(x - r * 0.95, y - hc - ts * 0.02, r * 1.9, ts * 0.05);
    starPath(ctx, x, y - hc - r * 0.88, ts * 0.1, ts * 0.045);
    ctx.fillStyle = '#f1ecff'; ctx.fill(); ink(ctx, TH.ow * 0.5);
  },
};

/* ---------- движение ---------- */

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.6); ctx.lineTo(x + r * 0.35, y);
  ctx.lineTo(x, y + r * 1.6); ctx.lineTo(x - r * 0.35, y);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - r * 1.6, y); ctx.lineTo(x, y + r * 0.35);
  ctx.lineTo(x + r * 1.6, y); ctx.lineTo(x, y - r * 0.35);
  ctx.closePath(); ctx.fill();
}

export function courtMotion(ctx, lay, th, view, t) {
  const { f } = lay;
  const { ts, P } = f;
  const inView = (x, y, m) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, f.W, f.H); grownPath(ctx, f, P); ctx.clip('evenodd');

  // фонтаны: струи из верхней чаши падают в бассейн, по воде бегут круги
  for (const fo of lay.fountains) {
    if (!inView(fo.x, fo.y, ts)) continue;
    const R = fo.r;
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = ts * 0.02;
    for (let k = 0; k < 2; k++) {
      const q = (t * 0.5 + k / 2) % 1;
      ctx.globalAlpha = 1 - q;
      ctx.beginPath(); ctx.ellipse(fo.x, fo.y, R * (0.35 + q * 0.4), R * (0.35 + q * 0.4), 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e8fbff';
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      for (let j = 0; j < 3; j++) {
        const q = (t * 0.8 + j / 3 + k * 0.07) % 1;
        const px = fo.x + Math.cos(a) * R * 0.62 * q;
        const py = fo.y - ts * 0.34 + (Math.sin(a) * R * 0.5 + ts * 0.34) * q - Math.sin(q * Math.PI) * ts * 0.18;
        circ(ctx, px, py, ts * 0.028); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(232,251,255,.85)';
    const up = (Math.sin(t * 6) + 1) * 0.5;
    ctx.beginPath(); ctx.ellipse(fo.x, fo.y - ts * 0.42 - up * ts * 0.04, ts * 0.04, ts * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  }

  // лебеди плывут по пруду туда и обратно
  for (const it of lay.items) {
    if (it.kind !== 'pool' || !inView(it.x, it.y, it.L)) continue;
    for (const k of [0, 1]) {
      const u = Math.sin(t * 0.18 + k * 2.4);
      const dir = Math.cos(t * 0.18 + k * 2.4) >= 0 ? 1 : -1;
      const sx = it.x + u * it.L * 0.32, sy = it.y + (k ? 0.12 : -0.08) * it.Wd + Math.sin(t * 1.3 + k) * ts * 0.02;
      swan(ctx, sx, sy, ts * 0.3, dir);
    }
  }

  // искры над садом
  for (const s of lay.sparks) {
    if (!inView(s.x, s.y, ts)) continue;
    const a = Math.max(0, Math.sin(t * 0.9 + s.ph * 1.7)) ** 12;
    if (a < 0.04) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = s.pink ? '#ffc4de' : '#ffffff';
    sparkle(ctx, s.x, s.y - ts * 0.1, ts * 0.07 * a + ts * 0.02);
  }
  ctx.globalAlpha = 1;

  // флажки на башнях
  for (const fl of lay.flags) {
    if (!inView(fl.x, fl.y, ts)) continue;
    ctx.lineCap = 'round';
    ctx.strokeStyle = TH.outline; ctx.lineWidth = ts * 0.05;
    ctx.beginPath(); ctx.moveTo(fl.x, fl.y + ts * 0.08); ctx.lineTo(fl.x, fl.y - ts * 0.3); ctx.stroke();
    ctx.fillStyle = '#ff9cc6';
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y - ts * 0.3);
    for (let k = 1; k <= 4; k++) {
      const px = fl.x + k * ts * 0.1, w = Math.sin(t * 5 - k * 0.9) * ts * 0.03 * k / 4;
      ctx.lineTo(px, fl.y - ts * 0.3 + k * ts * 0.015 + w);
    }
    for (let k = 4; k >= 1; k--) {
      const px = fl.x + k * ts * 0.1, w = Math.sin(t * 5 - k * 0.9) * ts * 0.03 * k / 4;
      ctx.lineTo(px, fl.y - ts * 0.14 - k * ts * 0.015 + w);
    }
    ctx.lineTo(fl.x, fl.y - ts * 0.14);
    ctx.closePath(); ctx.fill(); ink(ctx, TH.ow * 0.5);
  }

  // звёздочки из телескопа
  if (lay.obs?.tip && inView(lay.obs.x, lay.obs.y, ts * 2)) {
    const { x, y } = lay.obs.tip;
    for (let k = 0; k < 3; k++) {
      const q = (t * 0.35 + k / 3) % 1;
      ctx.globalAlpha = Math.sin(q * Math.PI);
      ctx.fillStyle = k === 1 ? '#ffc4de' : '#ffffff';
      sparkle(ctx, x - q * ts * 0.5 + Math.sin(q * 6 + k) * ts * 0.1, y - q * ts * 0.4, ts * 0.05);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // фонари светят поверх — они выше балюстрады
  for (const l of lay.lamps) {
    if (!l.glow || !inView(l.x, l.y, ts)) continue;
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.4 + (l.v & 255) / 30);
    const g = ctx.createRadialGradient(l.glow.x, l.glow.y, 0, l.glow.x, l.glow.y, ts * 0.4);
    g.addColorStop(0, `rgba(255,236,246,${(0.85 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,236,246,0)');
    ctx.fillStyle = g; circ(ctx, l.glow.x, l.glow.y, ts * 0.4); ctx.fill();
  }
}

function swan(ctx, x, y, s, dir) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.2, s * 0.9, s * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(-s * 0.1, 0, s * 0.6, s * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, TH.ow * 0.5);
  ctx.lineCap = 'round';
  for (const [col, w] of [[TH.outline, s * 0.26], ['#ffffff', s * 0.14]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.05); ctx.quadraticCurveTo(s * 0.6, -s * 0.3, s * 0.35, -s * 0.7); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; circ(ctx, s * 0.38, -s * 0.72, s * 0.14); ctx.fill(); ink(ctx, TH.ow * 0.45);
  ctx.fillStyle = '#f08a4b';
  ctx.beginPath(); ctx.moveTo(s * 0.48, -s * 0.76); ctx.lineTo(s * 0.72, -s * 0.66); ctx.lineTo(s * 0.48, -s * 0.64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = TH.outline; circ(ctx, s * 0.4, -s * 0.76, s * 0.035); ctx.fill();
  ctx.restore();
}
