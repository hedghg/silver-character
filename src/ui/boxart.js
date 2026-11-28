/**
 * Ящики, нарисованные кодом. Три вида различаются не только цветом, но и
 * силуэтом: маленький почти куб, большой выше и с защёлкой сбоку, мегаящик
 * широкий и высокий, окованный: клёпки, накладки на углах
 * крышки и череп в медальоне. Узнать ящик надо издалека — на пути
 * трофеев он размером с ноготь, а на экране открытия занимает полкадра.
 *
 * Приёмы те же, что у иконок и бойцов: сплошная заливка с градиентом, тёмный
 * контур и один блик. Объём даёт тёмная полоса по правому краю — как будто
 * свет всегда слева сверху, как и у всего остального в игре.
 *
 * `drawBox` рисует ящик от точки на земле (x, y — середина нижней кромки).
 * Состояние: `lid` 0..1 — крышка слетает; `glow` 0..1 — из щели под крышкой
 * бьёт свет; `squash` — сплющивание от удара (плюс — ниже и шире).
 */

const INK = '#0b1a26';

export const BOX_LOOK = {
  small: {
    w: 100, body: 44, lid: 40, radius: 12,
    lidA: '#c4f4ff', lidB: '#4fb8f2', bodyA: '#4c8ff2', bodyB: '#6247d6',
    mark: '#122a55', handle: '#7d62e8', light: '#bdf3ff', tile: '#2e7be0',
  },
  big: {
    w: 124, body: 58, lid: 46, radius: 14,
    lidA: '#ffffff', lidB: '#c5b3ff', bodyA: '#a066f4', bodyB: '#5324a6',
    mark: '#2f175e', handle: '#8a93a8', latch: true, light: '#f1e6ff', tile: '#7447d0',
  },
  /* Мегаящик держится палитры жанра — жёлтая крышка, синий корпус, красные
     детали, — но собран как окованный сундук: клёпки, накладки и череп
     в медальоне, а не пояс поперёк корпуса. Он шире остальных и потому
     рисуется в мелком масштабе; высоту корпуса ему добавили, чтобы на
     экране открытия он стоял вровень с другими, а не приплюснутым. */
  mega: {
    w: 150, body: 82, lid: 50, radius: 16,
    lidA: '#ffec6e', lidB: '#ffae1c', bodyA: '#4d8af7', bodyB: '#2442b8',
    rivets: true, shadeBoth: true, rivet: '#ea3b47', trim: '#e8343f',
    handle: '#e8343f', badge: '#2442b8', mark: '#ffd24a', light: '#fff3a8', tile: '#e8a21c',
  },
};

export const boxLook = (kind) => BOX_LOOK[kind] || BOX_LOOK.small;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function ink(ctx, lw) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function vgrad(ctx, y0, y1, a, b) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

/**
 * Эмблема — сердитый череп, как на всём в игре, но вырезанный в крышке:
 * глаза закрашены цветом самой крышки, так что череп читается как прорезь,
 * а не как наклейка.
 */
export function skullMark(ctx, cx, cy, r, fill, eye) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, -r * 0.12, r, Math.PI * 0.82, Math.PI * 0.18);
  ctx.lineTo(r * 0.52, r * 0.78);
  ctx.quadraticCurveTo(0, r * 1.02, -r * 0.52, r * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = eye;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.42, -r * 0.06);
    ctx.rotate(side * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.3, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, r * 0.42);
  ctx.lineTo(r * 0.12, r * 0.42);
  ctx.lineTo(0, r * 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Правая тёмная полоса — весь объём ящика. `both` добавляет такую же слева,
 * на корпусе и на крышке: у мегаящика без оковок объём держат только края,
 * и с одной стороны он выглядел кособоким.
 */
function sideShade(ctx, x, y, w, h, r, both = false) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = 'rgba(20, 10, 60, .22)';
  ctx.fillRect(x + w * 0.86, y, w * 0.14, h);
  if (both) ctx.fillRect(x, y, w * 0.14, h);
  ctx.restore();
}

function gloss(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, .5)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.3, y + h * 0.28, w * 0.2, h * 0.14, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, .35)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.56, y + h * 0.2, w * 0.05, h * 0.07, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Корпус: всё ниже крышки. У мегаящика на нём четыре клёпки по углам. */
function drawBody(ctx, L, x0, top) {
  const w = L.w;
  const h = L.body;
  // верх корпуса всё равно под крышкой, скруглять его незачем
  const radius = L.rivets ? [6, 6, L.radius, L.radius] : L.radius;
  rr(ctx, x0, top, w, h, radius);
  ctx.fillStyle = vgrad(ctx, top, top + h, L.bodyA, L.bodyB);
  ctx.fill();
  sideShade(ctx, x0, top, w, h, radius, L.shadeBoth);
  if (L.rivets) {
    /* Только клёпки, без оковок: полосы на высоком корпусе дробили его,
       а четыре точки по углам дают ту же «кованость» и оставляют корпус
       сплошным пятном цвета — так ящик читается издалека. */
    for (const f of [0.22, 0.78]) {  // за краем боковых теней (0.14), не на них
      for (const ry of [top + 22, top + h - 18]) {
        ctx.beginPath();
        ctx.arc(x0 + w * f, ry, 5, 0, Math.PI * 2);
        ctx.fillStyle = L.rivet;
        ctx.fill();
        ink(ctx, 2.5);
      }
    }
  }
  rr(ctx, x0, top, w, h, radius);
  ink(ctx, 4);

  if (L.latch) {
    rr(ctx, x0 + w - 6, top + 4, 14, 26, 5);
    ctx.fillStyle = L.handle;
    ctx.fill();
    ink(ctx, 3.5);
  }
}

/** Крышка с ручкой, бликом и эмблемой. (x0, top) — её левый верхний угол. */
function drawLid(ctx, L, x0, top) {
  const w = L.w + 8;
  const lx = x0 - 4;
  const h = L.lid;

  // ручка — дуга над крышкой
  if (L.handle && !L.latch) {
    ctx.beginPath();
    ctx.roundRect(lx + w * 0.3, top - 16, w * 0.4, 26, 10);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = L.handle;
    ctx.stroke();
  }
  if (L.latch) {
    ctx.beginPath();
    ctx.roundRect(lx + w * 0.26, top - 14, w * 0.48, 24, 9);
    ctx.lineWidth = 12;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = L.handle;
    ctx.stroke();
  }

  rr(ctx, lx, top, w, h, [L.radius + 8, L.radius + 8, 8, 8]);
  ctx.fillStyle = vgrad(ctx, top, top + h, L.lidA, L.lidB);
  ctx.fill();
  sideShade(ctx, lx, top, w, h, L.radius, L.shadeBoth);
  gloss(ctx, lx, top, w, h);
  rr(ctx, lx, top, w, h, [L.radius + 8, L.radius + 8, 8, 8]);
  ink(ctx, 4);

  if (L.trim) {
    // накладки по нижним углам крышки: контрастного цвета, на золоте золотые пропадали
    for (const side of [-1, 1]) {
      const cx = side < 0 ? lx : lx + w;
      ctx.beginPath();
      ctx.moveTo(cx, top + h - 22);
      ctx.lineTo(cx, top + h);
      ctx.lineTo(cx - side * 22, top + h);
      ctx.closePath();
      ctx.fillStyle = L.trim;
      ctx.fill();
      ink(ctx, 3);
    }
  }

  if (L.badge) {
    /* На золотой крышке тёмный череп терялся бы в бликах, поэтому он стоит
       в медальоне цвета корпуса и сам золотой — прорезь наоборот. */
    /* Нижние 8 пикселей крышки заходят на корпус, так что видимая крышка
       ниже рисуемой — медальон поднят к её видимой середине, иначе он
       упирается в нижнюю кромку. */
    const br = h * 0.4;
    const by = top + h * 0.46;
    ctx.beginPath();
    ctx.arc(lx + w / 2, by, br, 0, Math.PI * 2);
    ctx.fillStyle = L.badge;
    ctx.fill();
    ink(ctx, 3.5);
    skullMark(ctx, lx + w / 2, by, br * 0.68, L.mark, L.badge);
    return;
  }
  const markR = h * 0.34;
  skullMark(ctx, lx + w / 2, top + h * 0.56, markR, L.mark, L.lidB);
}

/**
 * Весь ящик. Масштаб `s` — во сколько раз больше «родного» размера из
 * BOX_LOOK; экраны задают его под своё место, а не пересчитывают геометрию.
 */
export function drawBox(ctx, kind, x, y, s = 1, st = {}) {
  const L = boxLook(kind);
  const lid = st.lid || 0;
  const glow = st.glow || 0;
  const squash = st.squash || 0;
  const bodyH = L.body;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * (1 + squash * 0.12), s * (1 - squash * 0.14));

  // тень на земле
  ctx.fillStyle = 'rgba(0, 10, 40, .28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, L.w * 0.62, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const x0 = -L.w / 2;
  const bodyTop = -bodyH;

  // свет из щели: сперва за крышкой, чтобы крышка его перекрывала
  if (glow > 0) {
    const g = ctx.createRadialGradient(0, bodyTop, 4, 0, bodyTop, L.w * (0.7 + glow));
    g.addColorStop(0, `rgba(255, 255, 240, ${0.9 * glow})`);
    g.addColorStop(0.4, hexA(L.light, 0.55 * glow));
    g.addColorStop(1, hexA(L.light, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, bodyTop, L.w * (0.7 + glow), 0, Math.PI * 2);
    ctx.fill();
  }

  drawBody(ctx, L, x0, bodyTop);

  const lidTop = bodyTop - L.lid + 8;
  ctx.save();
  if (lid > 0) {
    /* Крышка слетает вверх и чуть назад по дуге и гаснет в конце: дальше
       её место занимает вспышка, и второй крышки на экране быть не должно. */
    const k = easeOut(lid);
    ctx.globalAlpha = Math.max(0, 1 - lid * 1.4);
    ctx.translate(L.w * 0.25 * k, -bodyH * 2.6 * k);
    ctx.rotate(0.6 * k);
  }
  drawLid(ctx, L, x0, lidTop);
  ctx.restore();

  // щель светится поверх стыка, пока крышка ещё на месте
  if (glow > 0 && lid === 0) {
    ctx.fillStyle = hexA('#ffffff', 0.85 * glow);
    ctx.fillRect(x0 + 8, bodyTop - 3, L.w - 16, 5);
  }
  ctx.restore();
}

/** Цвет '#rrggbb' с прозрачностью — для градиентов света. */
export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a))})`;
}

const easeOut = (k) => 1 - (1 - k) ** 3;

/** Высота ящика вместе с ручкой — чтобы вписывать его в карточку. Ручка
    торчит над крышкой на 14 вместе с обводкой (`drawLid`: крышка ниже
    корпуса на 8, ручка выше неё на 16, половина обводки — 6), и ещё 2 —
    запас на сглаживание: без него верх ручки срезался краем канваса. */
export const boxHeight = (kind) => {
  const L = boxLook(kind);
  return L.body + L.lid + 16;
};

/**
 * Готовый канвас w×h с ящиком, вписанным по размеру: для карточек пути
 * и выбора пробного ящика. Резкость — по dpr, как у иконок.
 */
export function boxCanvas(kind, w, h) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = w * dpr;
  cv.height = h * dpr;
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const L = boxLook(kind);
  // снизу 10 — под тень, сверху 6 — чтобы ручка не липла к краю
  const s = Math.min((w - 16) / (L.w + 16), (h - 16) / boxHeight(kind));
  drawBox(ctx, kind, w / 2, h - 10, s);
  return cv;
}
