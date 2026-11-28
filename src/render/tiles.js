import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { terrainOf } from '@as/render/terrain.js';
import { drawLook, drawTileSprite } from '@as/render/props.js';
import { drawHollows, drawHollowsMotion, drawHollowsStill } from '@as/render/hollows.js';
import { frameDepth, inFrame, hasBackdrop, drawBackdropStill, drawBackdropMotion } from '@as/render/backdrop.js';
import { T } from '@as/world/tilemap.js';
import { drawLabel, labelStyle } from '@as/render/label.js';

/* Цвета земли и блоков берутся у темы карты, а не из общей палитры: тема —
   свойство карты (см. render/terrain.js). Всё остальное — контур, тени,
   полоски — остаётся общим, иначе по перекрашенной арене стало бы труднее
   читать бой. */

/** Диапазон тайлов, попадающих в кадр. */
function bounds(map, view) {
  return {
    c0: Math.max(0, Math.floor(view.x0 / map.ts)),
    c1: Math.min(map.w - 1, Math.floor(view.x1 / map.ts)),
    r0: Math.max(0, Math.floor(view.y0 / map.ts)),
    r1: Math.min(map.h - 1, Math.floor(view.y1 / map.ts)),
  };
}

export function drawGround(ctx, map, view, t) {
  const ts = map.ts;
  const th = terrainOf(map);
  const { c0, c1, r0, r1 } = bounds(map, view);

  paintFloor(ctx, th, ts, c0, c1, r0, r1);

  /* Вода и ямы — фигурами, а не плитками (render/hollows.js). Соседей они
     спрашивают у карты, а не у кадра: иначе озеро, уходящее за край экрана,
     рисовалось бы с берегом ровно по рамке. */
  drawHollows(ctx, map, th, c0, c1, r0, r1, t);
  // фон за краем — целиком: он один на карту и в кадре редактора помещается
  drawBackdropStill(ctx, map, th);
  drawBackdropMotion(ctx, map, th, view, t);
}

/** Пол в клетку и рисунок темы поверх (доски настила в гавани). */
function paintFloor(ctx, th, ts, c0, c1, r0, r1) {
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      ctx.fillStyle = (cx + cy) % 2 ? th.groundB : th.groundA;
      ctx.fillRect(cx * ts, cy * ts, ts, ts);
    }
  }
  if (!th.floor) return;
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) th.floor(ctx, cx * ts, cy * ts, ts, cx, cy);
  }
}

/* ---------- испечённая земля ---------- */

/**
 * Земля в бою — тем же приёмом, что заросли ниже: неподвижное рисуется один
 * раз в холст размером с карту, а в кадр попадает копией.
 *
 * Причина — вода. Каждая клетка низины строит свой кусок пути, шесть слоёв
 * заливаются по всему пути, и на экране шириной 2560 это пять-шесть
 * миллисекунд на кадр. На карте с прудами вода то в кадре, то нет, а
 * диагональная река Переправа по льдинам видна почти всегда — там игра и проседала.
 *
 * Поверх копии каждый кадр идут только рябь, блики и пылинки
 * (drawHollowsMotion): это десятки мелких штрихов без обрезки. Пена при этом
 * больше не «дышит» — ради неё пришлось бы перепекать слой каждый кадр.
 *
 * Карта в бою воду и ямы не меняет, но подпись всё равно сверяется, когда
 * меняется версия карты: дёшево, а слой не разойдётся с правилами, если
 * когда-нибудь появится способность, которая засыпает яму.
 */
let bakedGround = null;   // { map, version, sig, canvas }

function hollowSignature(map) {
  let sig = 0;
  for (let i = 0; i < map.tiles.length; i++) {
    const t = map.tiles[i];
    if (t === T.WATER || t === T.PIT) sig = (sig * 31 + i * (t + 1)) | 0;
  }
  return sig;
}

function bakeGround(map) {
  const canvas = document.createElement('canvas');
  canvas.width = map.pxW;
  canvas.height = map.pxH;
  const ctx = canvas.getContext('2d');
  const th = terrainOf(map);
  const ts = map.ts;
  paintFloor(ctx, th, ts, 0, map.w - 1, 0, map.h - 1);
  drawHollowsStill(ctx, map, th, 0, map.w - 1, 0, map.h - 1);
  drawBackdropStill(ctx, map, th);
  return canvas;
}

export function drawGroundCached(ctx, map, view, t) {
  if (!bakedGround || bakedGround.map !== map) {
    bakedGround = { map, version: map.version, sig: hollowSignature(map), canvas: bakeGround(map) };
  } else if (bakedGround.version !== map.version) {
    const sig = hollowSignature(map);
    bakedGround.version = map.version;
    if (sig !== bakedGround.sig) { bakedGround.sig = sig; bakedGround.canvas = bakeGround(map); }
  }

  const x0 = Math.max(0, Math.floor(view.x0)), y0 = Math.max(0, Math.floor(view.y0));
  const x1 = Math.min(map.pxW, Math.ceil(view.x1)), y1 = Math.min(map.pxH, Math.ceil(view.y1));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(bakedGround.canvas, x0, y0, w, h, x0, y0, w, h);

  const { c0, c1, r0, r1 } = bounds(map, view);
  const th = terrainOf(map);
  drawHollowsMotion(ctx, map, th, c0, c1, r0, r1, t);
  drawBackdropMotion(ctx, map, th, view, t);
}

/* Стена и ящик — такие же неподвижные картинки клетки, как облики из
   props.js, и берутся из того же кэша спрайтов. Рисовать их фигурами каждый
   кадр значило держать на экране сотни заливок с обводкой: на замере это была
   треть всего рисования мира, и браузер время от времени подолгу выгружал
   накопленное на видеокарту — отсюда редкие провалы кадра. Порядок остаётся
   прежним, клетка за клеткой, поэтому тень соседа ложится так же, как раньше. */
function paintWall(th, v) {
  return (ctx, x, y, ts) => {
    ctx.fillStyle = TH.shadow;
    rr(ctx, x + ts * 0.08, y + ts * 0.13, ts, ts, ts * 0.16); ctx.fill();
    ctx.fillStyle = th.wall;
    rr(ctx, x, y, ts, ts, ts * 0.16); ctx.fill(); ink(ctx, TH.ow);
    ctx.fillStyle = th.wallTop;
    rr(ctx, x + ts * 0.13, y + ts * 0.13, ts * 0.74, ts * 0.74, ts * 0.1); ctx.fill();
    /* Отделка верхней грани — то, чем тема отличается не только цветом:
       трещины в песках, наледь в мерзлоте, ничего в роще. */
    if (th.decor) th.decor(ctx, x, y, ts, v);
  };
}

function paintCrate(th, damaged) {
  return (ctx, x, y, ts) => {
    const s = ts * 0.82;
    const p = ts * 0.09;
    ctx.fillStyle = TH.shadow;
    rr(ctx, x + p + ts * 0.05, y + p + ts * 0.09, s, s, ts * 0.13); ctx.fill();
    ctx.fillStyle = damaged ? shade(th.crate, 0.8) : th.crate;
    rr(ctx, x + p, y + p, s, s, ts * 0.13); ctx.fill(); ink(ctx, TH.ow);
    ctx.strokeStyle = th.crateLine; ctx.lineWidth = ts * 0.07;
    ctx.beginPath();
    ctx.moveTo(x + p * 1.8, y + p * 1.8); ctx.lineTo(x + ts - p * 1.8, y + ts - p * 1.8);
    ctx.moveTo(x + ts - p * 1.8, y + p * 1.8); ctx.lineTo(x + p * 1.8, y + ts - p * 1.8);
    ctx.stroke();
  };
}

/* Рисовальщики на тему создаются один раз: иначе каждый кадр плодил бы
   по замыканию на клетку ради кэша, который их почти никогда не вызывает. */
const painters = new Map();
function paintersOf(th) {
  let p = painters.get(th);
  if (p) return p;
  const n = th.decor ? th.decorVariants || 1 : 1;
  p = {
    walls: Array.from({ length: n }, (_, v) => paintWall(th, v)),
    wallKeys: Array.from({ length: n }, (_, v) => th.id + ':wall:' + v),
    crate: paintCrate(th, false), crateKey: th.id + ':crate',
    damaged: paintCrate(th, true), damagedKey: th.id + ':crate-damaged',
  };
  painters.set(th, p);
  return p;
}

/** Постоянный для клетки номер варианта — тот же хеш, что у обликов. */
const hash = (cx, cy) => ((cx * 73856093) ^ (cy * 19349663)) >>> 0;

/**
 * crateBars — рисует ли кто-то полоски ящиков отдельно (drawCrateBars). Тогда
 * маленькая полоска на самом ящике не нужна: две полоски одного числа только
 * спорили бы, какой верить.
 */
export function drawWalls(ctx, map, view, { crateBars = false } = {}) {
  const ts = map.ts;
  const th = terrainOf(map);
  const pt = paintersOf(th);
  const { c0, c1, r0, r1 } = bounds(map, view);
  /* Рамку у края карты тема с фоном рисует сама (render/backdrop.js) — вместе
     с землёй, а не клетками стен. По правилам это те же стены. */
  const frame = hasBackdrop(th) ? frameDepth(map) : 0;

  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (frame && inFrame(map, frame, cx, cy)) continue;
      const tile = map.get(cx, cy);
      const look = map.lookOf(cx, cy);

      if (look) {
        drawLook(ctx, map, th, look, cx, cy);
      } else if (tile === T.WALL) {
        const v = hash(cx, cy) % pt.walls.length;
        drawTileSprite(ctx, pt.wallKeys[v], cx, cy, ts, pt.walls[v]);
      } else if (tile === T.CRATE) {
        const k = map.crateRatio(cx, cy);
        if (k > 0.5) drawTileSprite(ctx, pt.crateKey, cx, cy, ts, pt.crate);
        else drawTileSprite(ctx, pt.damagedKey, cx, cy, ts, pt.damaged);
        if (k < 1 && !crateBars) {
          const x = cx * ts, y = cy * ts;
          const bw = ts * 0.7, bh = ts * 0.1;
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          rr(ctx, x + ts * 0.15, y + ts - bh * 1.8, bw, bh, bh / 2); ctx.fill();
          ctx.fillStyle = TH.hpEnemy;
          rr(ctx, x + ts * 0.15, y + ts - bh * 1.8, bw * k, bh, bh / 2); ctx.fill();
        }
      }
    }
  }
}

/**
 * Полоски здоровья ящиков — как у бойцов: подложка, заливка, обводка и число
 * внутри. В столкновении у ящика тысячи прочности, и маленькая полоска на
 * самом ящике не отвечала на главный вопрос: сколько ещё бить и успею ли
 * раньше соседа. Цвет — цвет куба: это не враг и не свой, а добыча.
 *
 * Видна всегда, а не только у побитого: целая полоска сразу говорит, что
 * ящик никто не трогал. Рисуется поверх кустов отдельным проходом, иначе
 * соседняя крона закрывала бы её, а сам ящик в кусте не стоит никогда.
 * Шириной в тайл, а не как у бойца: ящики стоят парами вплотную, и
 * полоски шире клетки налезали бы друг на друга.
 */
const CRATE_LABEL = labelStyle({ font: 'bold 11px ' + TH.font, stroke: TH.outline, width: 3, baseline: 'middle' });

export function drawCrateBars(ctx, map, view) {
  const ts = map.ts;
  const { c0, c1, r0, r1 } = bounds(map, view);
  const bw = ts * 0.94, bh = 13, rad = 6.5;
  ctx.save();
  ctx.font = 'bold 11px ' + TH.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (map.get(cx, cy) !== T.CRATE || map.brittle(cx, cy)) continue;
      const i = map.idx(cx, cy);
      const x = cx * ts + (ts - bw) / 2;
      const top = cy * ts - bh + 3;   // над ящиком, чуть заходя на его верх
      const k = Math.max(0, Math.min(1, map.crateHp[i] / map.crateMax));
      ctx.fillStyle = TH.hpBack;
      rr(ctx, x, top, bw, bh, rad); ctx.fill();
      ctx.fillStyle = TH.cube;
      rr(ctx, x, top, bw * k, bh, rad); ctx.fill();
      rr(ctx, x, top, bw, bh, rad); ink(ctx, 2.4);
      drawLabel(ctx, String(Math.max(0, Math.ceil(map.crateHp[i]))), cx * ts + ts / 2, top + bh / 2 + 0.5, CRATE_LABEL);
    }
  }
  ctx.restore();
}

/** Кляксы куста заданы в долях тайла, чтобы заросли выглядели одинаково при любом размере тайла. */
const BLOBS = [
  [-0.22, -0.16, 0.33], [0.22, -0.19, 0.30], [0, 0.14, 0.34],
  [-0.27, 0.19, 0.25], [0.27, 0.17, 0.27],
];

/**
 * Затычки швов. Пять клякс покрывают тайл не целиком: у краёв и особенно
 * в углах остаётся непрокрашенное место, и на одиночном кусте это и есть его
 * неровный край — ради него кляксы и расставлены вразнобой. А вот когда кусты
 * стоят вплотную, те же прорехи оказываются внутри зарослей: квадрат 2×2 даёт
 * дырку ровно в стыке четырёх тайлов.
 *
 * Поэтому шов закрывается кружком, и только там, где по соседству правда есть
 * куст: силуэт одиночного остаётся прежним. SEAM — на общем ребре двух кустов,
 * JOINT — в стыке четырёх, его ставит левый верхний из четвёрки, чтобы кружок
 * вышел один, а не четыре наложенных.
 */
const SEAM_R = 0.32, JOINT_R = 0.34;

/** Радиус просвета вокруг смотрящего, в тайлах: к краю листва плотнеет плавно. */
const REVEAL_R = 2;

/**
 * Заросли: кляксы всех кустов в кадре рисуются в три прохода — сначала обводки,
 * потом тёмная заливка, потом приподнятая светлая макушка. Порядок именно
 * такой, чтобы внутренние контуры между соседними кустами закрашивались, и от
 * обводки оставался только внешний край всей чащи.
 *
 * Кусты рисуются поверх бойцов — то, что внутри, спрятано. Просвет вокруг
 * видимых бойцов сюда не входит: им занимается испечённый слой ниже, а эта
 * функция знает только карту.
 */
export function drawBushes(ctx, map, view) {
  const ts = map.ts;
  const th = terrainOf(map);
  const { c0, c1, r0, r1 } = bounds(map, view);
  const isBush = (cx, cy) => map.get(cx, cy) === T.BUSH;

  const list = [];
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (!isBush(cx, cy)) continue;
      const right = isBush(cx + 1, cy), down = isBush(cx, cy + 1);
      list.push({
        x: cx * ts + ts / 2, y: cy * ts + ts / 2,
        right, down, joint: right && down && isBush(cx + 1, cy + 1),
      });
    }
  }
  if (!list.length) return;

  const lift = ts * 0.06;
  ctx.strokeStyle = th.bushStroke;
  ctx.lineWidth = TH.ow + 1;
  ctx.lineJoin = 'round';
  pass(ctx, list, ts, 0, 1, () => ctx.stroke());

  ctx.fillStyle = th.bushDark;
  pass(ctx, list, ts, 0, 1, () => ctx.fill());

  /* Светлая макушка — та же листва, приподнятая и чуть поджатая: так у зарослей
     появляется объём, а тёмная заливка остаётся видна снизу как тень. */
  ctx.fillStyle = th.bush;
  pass(ctx, list, ts, -lift, 0.88, () => ctx.fill());
}

/**
 * Один проход: кляксы каждого куста и затычки швов с живыми соседями.
 *
 * Каждый кружок рисуется и закрашивается отдельно, а не складывается в общий
 * путь. Это выглядит расточительно, но общий путь как раз медленнее: заливка
 * по правилу ненулевого обхода считается сразу по всему пути, и полторы тысячи
 * наложенных окружностей она разбирает втрое дольше, чем те же окружности
 * поштучно (замерено).
 */
function pass(ctx, list, ts, dy, scale, paint) {
  const seam = SEAM_R * ts * scale, joint = JOINT_R * ts * scale;
  const dot = (x, y, r) => { circ(ctx, x, y, r); paint(); };
  for (const b of list) {
    for (const bl of BLOBS) dot(b.x + bl[0] * ts, b.y + bl[1] * ts + dy, bl[2] * ts * scale);
    if (b.right) dot(b.x + ts / 2, b.y + dy, seam);
    if (b.down) dot(b.x, b.y + ts / 2 + dy, seam);
    if (b.joint) dot(b.x + ts / 2, b.y + ts / 2 + dy, joint);
  }
}

/* ---------- испечённый слой зарослей ---------- */

/**
 * Заросли — самое дорогое, что есть на карте: пять клякс на тайл в три прохода,
 * и экран, заросший целиком, стоит восемнадцать миллисекунд, то есть весь кадр
 * без остатка. Дешевле рисовать их не выходит (см. `pass` выше) — значит, не
 * надо рисовать каждый кадр.
 *
 * Листва больше не колышется, поэтому слой от кадра к кадру не меняется: он
 * рисуется один раз в отдельный холст размером с карту, а в кадр попадает
 * копией нужного куска. Восемнадцать миллисекунд превращаются в две с
 * половиной; анимацию и стоило убрать в первую очередь ради этого, сама по
 * себе она занимала меньше миллисекунды.
 *
 * Редактору это не годится и там не используется: он карту постоянно правит и
 * показывает с любым приближением, а копия готовой картинки на зуме мылится.
 *
 * Платим памятью: холст размером с карту — это 8 МБ на командной арене и 20 МБ
 * на квадрате 48×48 под столкновение. Слой всегда один, прошлый уходит
 * вместе со сменой карты.
 */
const FADE = 0.45;

let baked = null;   // { map, version, sig, canvas }

/** Что на слое вообще нарисовано — только кусты. Всё остальное его не меняет. */
function bushSignature(map) {
  let sig = 0;
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.BUSH) sig = (sig * 31 + i) | 0;
  return sig;
}

function bake(map) {
  const canvas = document.createElement('canvas');
  canvas.width = map.pxW;
  canvas.height = map.pxH;
  drawBushes(canvas.getContext('2d'), map, { x0: 0, y0: 0, x1: map.pxW, y1: map.pxH });
  return canvas;
}

/**
 * Заросли в бою. eye — смотрящий (свой боец или тот, за кем смотрит мёртвый):
 * вокруг него листва становится прозрачной, чтобы видеть, что творится в чаще
 * рядом. Окошко одно: прежние просветы вокруг каждого видимого бойца
 * накладывались кругами друг на друга, а спрятать от глаз видимого бойца куст
 * теперь и так не может — бойцы рисуются поверх зарослей.
 *
 * Край окошка мягкий: жёсткий круг читался как отдельный предмет вокруг бойца.
 * Слой печётся целиком, и вырезать из него тайлы значило бы обрубить свесы
 * соседних кустов по линейке, поэтому окошко — кусок слоя, приглушённый
 * радиальным градиентом, на краю которого непрозрачность уже полная.
 */
/* Свес кроны за край клетки — с запасом: кляксы и обводка выходят за тайл. */
const OVERHANG = 0.5;

/**
 * Есть ли листва в пределах окошка. Вдали от кустов просвет не нужен, а
 * каждое окошко — лишний проход по куску слоя: на телефоне платился бы
 * каждый кадр.
 */
function nearBush(map, x, y, r) {
  const ts = map.ts, reach = r + ts * OVERHANG;
  const c0 = Math.floor((x - reach) / ts), c1 = Math.floor((x + reach) / ts);
  const r0 = Math.floor((y - reach) / ts), r1 = Math.floor((y + reach) / ts);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (map.get(cx, cy) !== T.BUSH) continue;
      const dx = x - Math.max(cx * ts, Math.min(x, cx * ts + ts));
      const dy = y - Math.max(cy * ts, Math.min(y, cy * ts + ts));
      if (dx * dx + dy * dy < reach * reach) return true;
    }
  }
  return false;
}

/* Холст под окошко живёт между кадрами: заводить его каждый кадр дороже,
   чем само окошко. */
let patch = null;

export function drawBushesCached(ctx, map, view, eye = null) {
  if (!baked || baked.map !== map) {
    baked = { map, version: map.version, sig: bushSignature(map), canvas: bake(map) };
  } else if (baked.version !== map.version) {
    /* Карта поменялась — но чаще всего это разбитый ящик, а не куст. Подпись
       считается только в такие моменты, и слой перепекается, лишь если правда
       изменились заросли: иначе каждый разбитый ящик стоил бы кадра. */
    const sig = bushSignature(map);
    baked.version = map.version;
    if (sig !== baked.sig) { baked.sig = sig; baked.canvas = bake(map); }
  }

  const x0 = Math.max(0, Math.floor(view.x0)), y0 = Math.max(0, Math.floor(view.y0));
  const x1 = Math.min(map.pxW, Math.ceil(view.x1)), y1 = Math.min(map.pxH, Math.ceil(view.y1));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const blit = () => ctx.drawImage(baked.canvas, x0, y0, w, h, x0, y0, w, h);

  const r = Math.round(map.ts * REVEAL_R);
  if (!eye || !nearBush(map, eye.x, eye.y, r)) { blit(); return; }

  /* Окошко — квадрат в целых пикселях: слой вокруг него рисуется как есть,
     а сам квадрат — копией слоя, из которой градиент вынул листву к середине.
     На краю круга градиент уже ничего не вынимает, поэтому уголки квадрата
     совпадают со слоем, а ровный вырез по пикселям не оставляет шва. */
  const ex = Math.round(eye.x), ey = Math.round(eye.y);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.rect(ex - r, ey - r, r * 2, r * 2);
  ctx.clip('evenodd');
  blit();
  ctx.restore();

  const d = r * 2;
  if (!patch || patch.width !== d) {
    patch = document.createElement('canvas');
    patch.width = patch.height = d;
  }
  const p = patch.getContext('2d');
  const ox = ex - r, oy = ey - r;
  p.globalCompositeOperation = 'source-over';
  p.clearRect(0, 0, d, d);
  p.drawImage(baked.canvas, ox, oy, d, d, 0, 0, d, d);
  p.globalCompositeOperation = 'destination-out';
  const g = p.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, `rgba(0,0,0,${1 - FADE})`);
  g.addColorStop(0.55, `rgba(0,0,0,${1 - FADE})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  p.fillStyle = g;
  p.fillRect(0, 0, d, d);
  p.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.drawImage(patch, ox, oy);
  ctx.restore();
}
