import { TH, rr, circ, ink } from '@as/render/theme.js';
import { mix, at, onQuay, grownPath, grown } from '@as/render/frame.js';

/**
 * Фон шахмат — тема «Шахматы» (chess), родная для Алисы и её трио.
 *
 * Устроен как гавань и дворец (render/backdrop.js, backdrop-court.js): за
 * рамкой поля вместо стен игровой стол, а граница поля — борт шахматной
 * доски в цвет стен темы, с контуром и тенью. Пуля упирается ровно в борт;
 * всё, что лежит на столе, — за ним. По борту, как на настоящей доске, идут
 * буквы и цифры нотации.
 *
 * Стол затянут тёмно-бирюзовым сукном с ромбовым узором. Наверху большое
 * зеркало-арка (то самое, сквозь которое Алиса прошла), внизу ряд пешек,
 * по углам король, ферзь, слон и ладья на клетчатых подставках, а между ними
 * на сукне разбросаны плитки и опрокинутые фигуры.
 *
 * Космоса здесь нет нарочно: первая версия — звёздная бездна с плывущими
 * плитками — сбивала с толку, фон читался как другая игра. Стол — то место,
 * где доска и правда стоит.
 *
 * Красного нет — он у команды соперника (#ff6a6a), жёлтого нет — он у кубов
 * силы; «золото» здесь серебряное.
 *
 * Всё неподвижное и печётся в слой земли; каждый кадр поверх идёт только
 * блик по стеклу зеркала.
 */

const C = {
  ivory: '#f1ead8', ebony: '#2b2631', silver: '#cfd6ea', silverDark: '#8c95ab',
  glassTop: '#9fd0ea', glassBottom: '#e4f4fb',
};

/** Угловые фигуры по часовой, от левого верхнего угла. */
const CORNERS = ['king', 'queen', 'bishop', 'rook'];

/* ---------- расстановка ---------- */

export function chessLayout(frame) {
  const { ts, room } = frame;
  const f = { ...frame };
  const big = room >= ts * 1.2;
  const items = [], scatter = [];
  const top = f.sides[2], bottom = f.sides[3];
  const busy = f.sides.map(() => []);

  if (big && top.a1 - top.a0 >= ts * 12) {
    const mid = (top.a0 + top.a1) / 2;
    const w = Math.min(ts * 2.4, (top.a1 - top.a0) * 0.2);
    items.push({ kind: 'mirror', x: mid, y: room - ts * 0.1, w, h: room - ts * 0.2 });
    busy[2].push([mid - w / 2 - ts * 0.8, mid + w / 2 + ts * 0.8]);
  }
  if (big && bottom.a1 - bottom.a0 >= ts * 12) {
    const mid = (bottom.a0 + bottom.a1) / 2;
    const h = room * 0.62, step = ts * 0.85, n = Math.min(9, Math.floor((bottom.a1 - bottom.a0) * 0.4 / step) | 1);
    for (let i = 0; i < n; i++) {
      items.push({ kind: 'pawn', x: mid + (i - (n - 1) / 2) * step, y: f.y1 + f.P + room - ts * 0.12, h, dark: !!(i & 1) });
    }
    busy[3].push([mid - n * step / 2 - ts * 0.5, mid + n * step / 2 + ts * 0.5]);
  }
  if (big) {
    const B = f.B, h = Math.min(B * 0.86, ts * 1.7);
    const spots = [[B * 0.5, B * 0.9], [f.W - B * 0.5, B * 0.9], [f.W - B * 0.5, f.H - B * 0.2], [B * 0.5, f.H - B * 0.2]];
    spots.forEach(([x, y], i) => items.push({ kind: CORNERS[i], x, y, h, dark: i === 1 || i === 3 }));
  }

  // плитки и опрокинутые фигуры на сукне между главными предметами
  f.sides.forEach((side, si) => {
    const free = (a, r) => busy[si].every(([b0, b1]) => a + r < b0 || a - r > b1);
    let i = 0;
    for (let a = side.a0 + ts * 1.1; a < side.a1 - ts * 1.1; a += ts * (big ? 2.1 : 2.6), i++) {
      const h = mix(f.seed + side.id * 6029, i);
      const s = Math.min(ts * 0.62, room * 0.62);
      const pos = a + ((h & 255) / 255 - 0.5) * ts * 0.6;
      if (!free(pos, s)) continue;
      const kind = !big ? 'tile' : ['tile', 'tile', 'pawn', 'tile', 'rook', 'tile'][(h >>> 8) % 6];
      const across = (((h >>> 16) & 255) / 255 - 0.5) * Math.max(0, room - f.P - s * 1.3);
      const p = at(side, pos, -f.P / 2 + across);
      scatter.push({ kind, x: p.x, y: p.y, s, rot: kind === 'tile' ? (((h >>> 24) & 15) - 7.5) * 0.09 : (h & 0x8000 ? 1 : -1) * (1.2 + ((h >>> 24) & 7) * 0.05), dark: !!(h & 0x4000) });
    }
  });

  const mirror = items.find((it) => it.kind === 'mirror');
  return { f, items, scatter, mirror };
}

/* ---------- фигуры ---------- */

/**
 * Шахматная фигура высотой h, стоящая основанием на (cx, by). Координаты
 * пересчитываются в пикселях, а не масштабом холста: контур — константа
 * в долях h, и масштаб утолщил бы его вместе с фигурой.
 */
function piece(ctx, kind, cx, by, h, dark) {
  const body = dark ? C.ebony : C.ivory;
  const hi = dark ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.85)';
  const lw = Math.max(1.2, h * 0.05);
  const Y = (k) => by - h * k;
  const X = (k) => cx + h * k;
  ctx.fillStyle = TH.shadow;
  ctx.beginPath(); ctx.ellipse(X(0.1), by, h * 0.3, h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  rr(ctx, X(-0.3), Y(0.12), h * 0.6, h * 0.12, h * 0.05); ctx.fill(); ink(ctx, lw);
  // колокол: от широкого основания к шее, шея — по виду фигуры
  const neck = kind === 'rook' ? 0.17 : 0.09;
  const up = { pawn: 0.46, bishop: 0.5, queen: 0.56, king: 0.56, rook: 0.62 }[kind];
  ctx.beginPath();
  ctx.moveTo(X(-0.24), Y(0.11));
  ctx.quadraticCurveTo(X(-neck - 0.04), Y(up * 0.55), X(-neck), Y(up));
  ctx.lineTo(X(neck), Y(up));
  ctx.quadraticCurveTo(X(neck + 0.04), Y(up * 0.55), X(0.24), Y(0.11));
  ctx.closePath(); ctx.fill(); ink(ctx, lw);
  if (kind === 'rook') {
    rr(ctx, X(-0.21), Y(0.74), h * 0.42, h * 0.13, h * 0.03); ctx.fill(); ink(ctx, lw);
    for (const dx of [-0.21, -0.035, 0.14]) { rr(ctx, X(dx), Y(0.86), h * 0.07, h * 0.12, h * 0.02); ctx.fill(); ink(ctx, lw); }
  } else {
    ctx.beginPath(); ctx.ellipse(cx, Y(up - 0.01), h * 0.17, h * 0.05, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw);
    if (kind === 'pawn') {
      circ(ctx, cx, Y(0.63), h * 0.15); ctx.fill(); ink(ctx, lw);
    } else if (kind === 'bishop') {
      ctx.beginPath(); ctx.ellipse(cx, Y(0.7), h * 0.12, h * 0.17, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw);
      circ(ctx, cx, Y(0.9), h * 0.04); ctx.fill(); ink(ctx, lw);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,.55)' : 'rgba(40,40,70,.5)'; ctx.lineWidth = lw * 0.8;
      ctx.beginPath(); ctx.moveTo(X(-0.05), Y(0.76)); ctx.lineTo(X(0.06), Y(0.66)); ctx.stroke();
    } else if (kind === 'queen') {
      ctx.beginPath();
      ctx.moveTo(X(-0.17), Y(0.6));
      for (let i = 0; i < 5; i++) {
        ctx.lineTo(X(-0.17 + i * 0.085), Y(0.9));
        ctx.lineTo(X(-0.17 + i * 0.085 + 0.0425), Y(0.72));
      }
      ctx.lineTo(X(0.17), Y(0.6));
      ctx.closePath(); ctx.fill(); ink(ctx, lw);
      for (let i = 0; i < 5; i++) { circ(ctx, X(-0.17 + i * 0.085), Y(0.92), h * 0.028); ctx.fill(); ink(ctx, lw * 0.7); }
    } else {
      circ(ctx, cx, Y(0.66), h * 0.13); ctx.fill(); ink(ctx, lw);
      rr(ctx, X(-0.025), Y(1), h * 0.05, h * 0.2, h * 0.015); ctx.fill(); ink(ctx, lw * 0.8);
      rr(ctx, X(-0.075), Y(0.94), h * 0.15, h * 0.05, h * 0.015); ctx.fill(); ink(ctx, lw * 0.8);
    }
  }
  // блик на плече и на колоколе — по нему фигура круглая, а не плоская
  ctx.fillStyle = hi;
  ctx.beginPath(); ctx.ellipse(X(-0.1), Y(0.3), h * 0.025, h * 0.085, 0.3, 0, Math.PI * 2); ctx.fill();
}

/** Клетчатая плитка 2×2: плывёт в пустоте, как кусок разбитой доски. */
function tile(ctx, x, y, s, rot, dark) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  const q = s / 2, lw = Math.max(1.2, s * 0.07);
  ctx.fillStyle = TH.shadow;
  rr(ctx, -s / 2 + s * 0.12, -s / 2 + s * 0.2, s, s, s * 0.08); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = (i + (i >> 1) + (dark ? 1 : 0)) & 1 ? C.ebony : C.ivory;
    ctx.fillRect(-q + (i & 1) * q, -q + (i >> 1) * q, q, q);
  }
  rr(ctx, -q, -q, s, s, s * 0.08); ink(ctx, lw);
  ctx.restore();
}

/** Арка: контур зеркала, дописывается в текущий путь. */
function archPath(ctx, cx, bottom, w, h) {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, bottom);
  ctx.lineTo(cx - w / 2, bottom - h + w / 2);
  ctx.arc(cx, bottom - h + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(cx + w / 2, bottom);
  ctx.closePath();
}

/* ---------- неподвижное ---------- */

export function chessStill(ctx, lay, th) {
  const { f } = lay;
  const { ts } = f;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, f.W, f.H);
  ctx.rect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
  ctx.clip('evenodd');

  // сукно с ромбовым узором: без узора стол читался бы пустой заливкой
  ctx.fillStyle = th.void;
  ctx.fillRect(0, 0, f.W, f.H);
  ctx.strokeStyle = th.voidLight; ctx.lineWidth = ts * 0.035;
  const step = ts * 0.7;
  ctx.beginPath();
  for (let k = -f.H; k < f.W; k += step) {
    ctx.moveTo(k, 0); ctx.lineTo(k + f.H, f.H);
    ctx.moveTo(k, f.H); ctx.lineTo(k + f.H, 0);
  }
  ctx.stroke();

  for (const d of lay.scatter) {
    if (d.kind === 'tile') { tile(ctx, d.x, d.y, d.s, d.rot, d.dark); continue; }
    ctx.save();
    ctx.translate(d.x, d.y + d.s * 0.3); ctx.rotate(d.rot);
    piece(ctx, d.kind, 0, 0, d.s * 1.1, d.dark);
    ctx.restore();
  }
  for (const it of lay.items) ITEMS[it.kind](ctx, it, ts, th);
  ctx.restore();

  boardEdge(ctx, lay, th);
}

/**
 * Борт доски по краю поля — та стена, в которую упирается пуля: тело в цвет
 * стен темы, светлая вставка по середине и буквы с цифрами нотации. Нотация
 * идёт по клеткам поля, как на настоящей доске: a–h сверху и снизу, 8–1 по
 * бокам, а у карты шире восьми клеток ряд просто начинается заново.
 */
function boardEdge(ctx, lay, th) {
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
  ctx.strokeStyle = 'rgba(232,224,250,.45)'; ctx.lineWidth = ts * 0.022;
  ring(P * 0.1, P * 0.9); ctx.stroke();

  ctx.fillStyle = th.quayCap;
  ctx.font = `700 ${Math.round(ts * 0.21)}px ${TH.font}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const LET = 'abcdefgh', NUM = '87654321';
  for (const side of f.sides) {
    const n = Math.round((side.a1 - side.a0) / ts);
    for (let k = 0; k < n; k++) {
      const q = onQuay(f, side, side.a0 + ts * (k + 0.5), 0.5);
      ctx.fillText(side.along === 'x' ? LET[k % 8] : NUM[k % 8], q.x, q.y + ts * 0.01);
    }
  }
}

const ITEMS = {
  mirror(ctx, it, ts, th) {
    const { x, y, w, h } = it;
    // тень рамы на пустоте
    ctx.fillStyle = TH.shadow;
    archPath(ctx, x + ts * 0.08, y + ts * 0.04, w, h); ctx.fill();
    // оправа
    ctx.fillStyle = C.silver;
    archPath(ctx, x, y, w, h); ctx.fill(); ink(ctx);
    ctx.fillStyle = C.silverDark;
    rr(ctx, x - w * 0.6, y - ts * 0.05, w * 1.2, ts * 0.12, ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.7);
    // стекло
    const m = w * 0.1;
    const g = ctx.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, C.glassTop); g.addColorStop(1, C.glassBottom);
    ctx.fillStyle = g;
    archPath(ctx, x, y - ts * 0.04, w - m * 2, h - m - ts * 0.04); ctx.fill(); ink(ctx, TH.ow * 0.6);
    ctx.save();
    archPath(ctx, x, y - ts * 0.04, w - m * 2, h - m - ts * 0.04); ctx.clip();
    // в стекле — отражение плитки пола
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    const fy = y - ts * 0.04 - h * 0.22;
    for (let i = 0; i < 6; i++) ctx.fillRect(x - w / 2 + i * w / 5 - (w / 10) * (i & 1), fy + (i & 1 ? 0 : h * 0.1), w / 5, h * 0.1);
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = ts * 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - w * 0.3, y - h * 0.5); ctx.lineTo(x - w * 0.05, y - h * 0.85); ctx.stroke();
    ctx.restore();
    // шар на макушке арки
    ctx.fillStyle = C.silver;
    circ(ctx, x, y - h - ts * 0.02, ts * 0.06); ctx.fill(); ink(ctx, TH.ow * 0.7);
  },
  pawn(ctx, it) { piece(ctx, 'pawn', it.x, it.y, it.h, it.dark); },
  king(ctx, it, ts) { pedestal(ctx, it, ts); piece(ctx, 'king', it.x, it.y - ts * 0.12, it.h * 0.85, it.dark); },
  queen(ctx, it, ts) { pedestal(ctx, it, ts); piece(ctx, 'queen', it.x, it.y - ts * 0.12, it.h * 0.85, it.dark); },
  bishop(ctx, it, ts) { pedestal(ctx, it, ts); piece(ctx, 'bishop', it.x, it.y - ts * 0.12, it.h * 0.85, it.dark); },
  rook(ctx, it, ts) { pedestal(ctx, it, ts); piece(ctx, 'rook', it.x, it.y - ts * 0.12, it.h * 0.85, it.dark); },
};

/** Плитка-постамент под угловой фигурой: фигура стоит на клетке, а не висит. */
function pedestal(ctx, it, ts) {
  tile(ctx, it.x, it.y - ts * 0.04, ts * 0.78, 0, !it.dark);
}

/* ---------- движение ---------- */

export function chessMotion(ctx, lay, th, view, t) {
  const { f } = lay;
  const { ts, P } = f;
  const inView = (x, y, m) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, f.W, f.H); grownPath(ctx, f, P); ctx.clip('evenodd');

  // блик ходит по стеклу зеркала раз в несколько секунд
  const mr = lay.mirror;
  if (mr && inView(mr.x, mr.y - mr.h / 2, mr.w)) {
    const q = (t * 0.22) % 1.6;
    if (q < 1) {
      const w = mr.w, m = w * 0.1;
      ctx.save();
      archPath(ctx, mr.x, mr.y - ts * 0.04, w - m * 2, mr.h - m - ts * 0.04); ctx.clip();
      ctx.globalAlpha = 0.5 * Math.sin(q * Math.PI);
      ctx.fillStyle = '#ffffff';
      const gx = mr.x - w * 0.9 + q * w * 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, mr.y); ctx.lineTo(gx + w * 0.16, mr.y);
      ctx.lineTo(gx + w * 0.16 + mr.h * 0.35, mr.y - mr.h); ctx.lineTo(gx + mr.h * 0.35, mr.y - mr.h);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
