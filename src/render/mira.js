import { TH, circ, ink } from '@as/render/theme.js';

/**
 * Мира и Звёздочка — облик «покатые плечи» (строение А) из
 * mockups/mira-concepts.html. Фигура своя целиком, а не слои общего
 * drawHero: у всех торс — скруглённый куб по одной мерке, а у Миры лиф
 * с талией, юбка трапецией и волосы до пят. На общих мерках она выходила
 * плотным кубом, тяжелее даже Финна (CONCEPTS.md, «Образ»).
 *
 * Меняется только рисунок: габариты BODY_R/HIT_R у неё общие, и попадать
 * в Миру не легче, чем в соседей. Рисуется вживую, без атласа: деталей
 * у фигуры немного, а слои у неё не те, что атлас печёт у остальных.
 *
 * Все размеры — в локальных единицах бойца (R = 16), как в render/hero.js.
 */

const R = 16;
const TAU = Math.PI * 2;

/* Палитра с рисунка. Волосы — тёплый пепельный, а не белый: белое на траве
   сливается с бликами и белками глаз. Мята платья приглушённая, чтобы
   Звёздочка оставалась самым ярким пятном бойца. */
const SKIN = '#f6dccb';
const EAR_IN = '#f2b8c2';
const LILAC = '#5a4b9a';
const BLUSH = 'rgba(255, 110, 130, .30)';

/* Цвета, что меняет скин: волосы, платье, белая отделка и туфли. Базовый
   облик и эпический «Сонная» (heroes/skins.js, `body: 'nightgown'`) — два
   набора; рисовалка выбирает набор в начале каждого кадра и дальше читает
   обычные имена, так что функции фигуры не знают, какая она сейчас. Кадр
   рисуется целиком синхронно, и набор не успевает «протечь» в соседнего бойца. */
const PALETTES = {
  base: { HAIR: '#e4d6c6', HAIR_D: '#bfae9b', HAIR_L: '#f6ede2', DRESS: '#a9dcd6', DRESS_D: '#7fbdb6', WHITE: '#fbfaf6', SHOE: '#b7a6e0' },
  night: { HAIR: '#d9d3f5', HAIR_D: '#aba3d6', HAIR_L: '#f6f2ff', DRESS: '#4b4fa0', DRESS_D: '#353a80', WHITE: '#f3edff', SHOE: '#f0c449' },
};
let { HAIR, HAIR_D, HAIR_L, DRESS, DRESS_D, WHITE, SHOE } = PALETTES.base;
let NIGHT = false;

/* Строение А. Плечи узкие и покатые, руки у бёдер, волосы у плеч лежат
   под головой и расходятся только к низу: у первой тонкой пробы плечами
   читались именно волосы, шире головы уже у шеи.
   size — вся фигура крупнее соседей на 12%: тонкая, в ряду она выглядела
   мельче. head — голова на 10% меньше общей: полноразмерная перевешивала
   тонкое тело. Обводка при этом той же толщины, что у всех. */
const F = {
  size: 1.12, head: 0.9,
  sh: 0.44, slope: 0.16, wa: 0.3, hem: 0.66, hemY: 0.82, collar: 0.8,
  legX: 0.2, legY: 1.04,
  handX: 0.3, handY: 0.3, handR: 0.21, handFwd: 0.4,
  hairTop: 0.84, hairW: 1.1, hairEnd: 0.98, curlX: 1.14,
  shadow: 0.86,
};

/* ---------------------------------------------------------- Звёздочка */

/* Скруглённая пятиконечная звезда: острия на квадратичных кривых, иначе
   на мелком масштабе они рвут обводку в иголки. */
export function starPath(ctx, r, inner = 0.52) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * TAU / 5;
    const b = a + TAU / 10;
    const ox = Math.cos(a) * r, oy = Math.sin(a) * r;
    const ix = Math.cos(b) * r * inner, iy = Math.sin(b) * r * inner;
    const pa = a - TAU / 10;
    const px = Math.cos(pa) * r * inner, py = Math.sin(pa) * r * inner;
    const k = 0.2;
    if (i === 0) ctx.moveTo(px + (ox - px) * (1 - k), py + (oy - py) * (1 - k));
    else ctx.lineTo(px + (ox - px) * (1 - k), py + (oy - py) * (1 - k));
    ctx.quadraticCurveTo(ox, oy, ox + (ix - ox) * k, oy + (iy - oy) * k);
    ctx.quadraticCurveTo(ix, iy, ix + (Math.cos(b + TAU / 10) * r - ix) * k, iy + (Math.sin(b + TAU / 10) * r - iy) * k);
  }
  ctx.closePath();
}

/**
 * Звёздочка с рисунка: бледная, от розоватого верха к голубому низу, глаза-
 * точки, ротик «ω» и румянец. mood: 'idle' | 'fly' | 'sleep'. Градиенты —
 * только тут: звёздочек на арене одна-две, а не очередь.
 */
export function drawStar(ctx, x, y, r, t, mood = 'idle', lw = 3, gold = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.7) * 0.08);
  ctx.fillStyle = gold ? 'rgba(255, 226, 140, .28)' : 'rgba(200, 190, 255, .22)';
  circ(ctx, 0, 0, r * 1.45); ctx.fill();

  const fill = ctx.createLinearGradient(0, -r, 0, r);
  if (gold) { fill.addColorStop(0, '#fff6d0'); fill.addColorStop(0.55, '#ffe28a'); fill.addColorStop(1, '#ffc65a'); }
  else { fill.addColorStop(0, '#f4e9fb'); fill.addColorStop(0.55, '#dfe3fb'); fill.addColorStop(1, '#a9cbf6'); }
  starPath(ctx, r); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();

  const ey = r * 0.02, ex = r * 0.26;
  ctx.fillStyle = 'rgba(160, 150, 220, .45)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.4, r * 0.2, r * 0.12, r * 0.08, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#1d1a2b'; ctx.strokeStyle = '#1d1a2b'; ctx.lineCap = 'round';
  if (mood === 'sleep') {
    ctx.lineWidth = Math.max(0.8, lw * 0.6);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * ex, ey - r * 0.02, r * 0.08, 0.15, Math.PI - 0.15); ctx.stroke(); }
  } else {
    for (const s of [-1, 1]) { circ(ctx, s * ex, ey, r * (mood === 'fly' ? 0.1 : 0.085)); ctx.fill(); }
  }
  ctx.lineWidth = Math.max(0.7, lw * 0.5);
  ctx.beginPath();
  if (mood === 'fly') { circ(ctx, 0, r * 0.2, r * 0.06); ctx.fill(); }
  else {
    ctx.moveTo(-r * 0.12, r * 0.15);
    ctx.quadraticCurveTo(-r * 0.06, r * 0.26, 0, r * 0.16);
    ctx.quadraticCurveTo(r * 0.06, r * 0.26, r * 0.12, r * 0.15);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Звёздочка-снаряд — проще спутницы: без лица и градиента, их за бой летит
 * много. Крутится в полёте; после каждого отскока она крупнее сама (растёт
 * `r`, entities/projectile.js) и ярче ореолом — видно, что удар вырос.
 * Ореол от отскоков не раздувается: рисунок обязан оставаться честным
 * к кругу попадания `r`, а он и так вырос.
 */
export function drawStarShot(ctx, r, spin, bounced, gold = false) {
  ctx.fillStyle = gold ? (bounced ? 'rgba(255, 226, 140, .55)' : 'rgba(255, 236, 170, .35)') : bounced ? 'rgba(217, 204, 255, .5)' : 'rgba(207, 224, 255, .3)';
  circ(ctx, 0, 0, r * 1.3); ctx.fill();
  ctx.save();
  ctx.rotate(spin);
  starPath(ctx, r * 1.05);
  ctx.fillStyle = gold ? (bounced ? '#fff1b8' : '#ffe9a0') : bounced ? '#f1e9ff' : '#dfe8ff';
  ctx.fill();
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------- фигура */

/* Волосы за спиной — до пят, с завитками на концах. Это её силуэт: сверху
   все в ростере читаются шапкой, а Мира — водопадом волос. Рисуются в осях
   головы. У плеч волосы уходят под голову, уже её, и расходятся к низу. */
function hairBack(ctx, hr, lw, t) {
  const sw = Math.sin(t * 2.1) * hr * 0.05;
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-hr * 1.02, -hr * 0.2);
  ctx.quadraticCurveTo(-hr * 1.02, hr * 0.5, -hr * F.hairTop, hr * 1.0);
  ctx.bezierCurveTo(-hr * F.hairTop, hr * 1.5, -hr * F.hairW + sw, hr * 1.9, -hr * F.hairEnd + sw, hr * 2.45);
  ctx.lineTo(hr * F.hairEnd + sw, hr * 2.45);
  ctx.bezierCurveTo(hr * F.hairW + sw, hr * 1.9, hr * F.hairTop, hr * 1.5, hr * F.hairTop, hr * 1.0);
  ctx.quadraticCurveTo(hr * 1.02, hr * 0.5, hr * 1.02, -hr * 0.2);
  ctx.arc(0, -hr * 0.1, hr * 1.04, 0, Math.PI, true);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.strokeStyle = HAIR_D; ctx.lineWidth = lw * 0.45; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * hr * 0.9, hr * 0.5); ctx.quadraticCurveTo(s * hr * (F.hairW - 0.18), hr * 1.5, s * hr * (F.hairEnd - 0.05) + sw, hr * 2.2); ctx.stroke();
  }
  /* Завитки: прядь закручивается наружу-вверх крючком, штрихом в два слоя.
     Полная спираль у ступней читалась то колесом, то ботинком. */
  for (const s of [-1, 1]) {
    const r2 = hr * 0.22, cx = s * hr * F.curlX + sw, cy = hr * 2.12;
    ctx.beginPath();
    ctx.moveTo(s * hr * (F.curlX - 0.28) + sw, hr * 1.55);
    ctx.quadraticCurveTo(s * hr * (F.curlX - 0.26) + sw, cy, cx - s * r2, cy);
    for (let k = 0; k <= 1.3; k += 0.1) {
      const th = Math.PI - k * Math.PI;
      ctx.lineTo(cx + s * Math.cos(th) * r2 * (1 - k * 0.25), cy + Math.sin(th) * r2 * (1 - k * 0.25));
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = TH.outline; ctx.lineWidth = hr * 0.16 + lw * 1.1; ctx.stroke();
    ctx.strokeStyle = HAIR; ctx.lineWidth = hr * 0.16; ctx.stroke();
  }
}

/* Белые чулки и сиреневые туфельки: ноги длиннее и ближе друг к другу. */
function leg(ctx, lw) {
  ctx.fillStyle = WHITE; rr(ctx, -R * 0.15, -R * 0.42, R * 0.3, R * 0.56, 4); ctx.fill(); ink(ctx, lw * 0.7);
  ctx.fillStyle = SHOE; rr(ctx, -R * 0.2, R * 0.02, R * 0.4, R * 0.2, 5); ctx.fill(); ink(ctx, lw * 0.65);
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

/* Лиф: от шеи плечо спускается дугой вниз (slope), и только потом идёт бок
   к талии — плечо не торчит углом. */
function bodice(ctx) {
  const nk = R * 0.2, top = -R * 0.2, sh = R * F.sh, wa = R * F.wa;
  const sy = top + R * F.slope;
  ctx.beginPath();
  ctx.moveTo(-nk, top);
  ctx.quadraticCurveTo(-sh * 0.9, top, -sh, sy + R * 0.12);
  ctx.quadraticCurveTo(-sh * 0.96, R * 0.28, -wa, R * 0.46);
  ctx.lineTo(wa, R * 0.46);
  ctx.quadraticCurveTo(sh * 0.96, R * 0.28, sh, sy + R * 0.12);
  ctx.quadraticCurveTo(sh * 0.9, top, nk, top);
  ctx.closePath();
}

/* Юбка трапецией от талии с фестонами по подолу, поверх неё лиф с узким
   белым поясом на самой талии, отложной воротник и брошь. */
function torso(ctx, lw) {
  const wa = R * F.wa, hem = R * F.hem, hy = R * F.hemY, y0 = R * 0.4;
  const n = Math.max(3, Math.round(F.hem / 0.17));
  const step = hem * 2 / n;
  ctx.fillStyle = DRESS;
  ctx.beginPath();
  ctx.moveTo(-wa - R * 0.02, y0);
  ctx.lineTo(-hem, hy);
  for (let i = 0; i < n; i++) {
    const x0 = -hem + i * step;
    ctx.quadraticCurveTo(x0 + step / 2, hy + R * 0.13, x0 + step, hy);
  }
  ctx.lineTo(wa + R * 0.02, y0);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.strokeStyle = DRESS_D; ctx.lineWidth = lw * 0.4;
  for (const k of [-0.5, 0.5]) { ctx.beginPath(); ctx.moveTo(wa * k, R * 0.52); ctx.lineTo(hem * k * 1.1, hy - R * 0.02); ctx.stroke(); }

  ctx.fillStyle = DRESS; bodice(ctx); ctx.fill();
  ctx.save(); bodice(ctx); ctx.clip();
  ctx.fillStyle = WHITE; ctx.fillRect(-R, R * 0.28, R * 2, R * 0.18);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-R, -R * 0.16, R * 2, 2.5);
  ctx.restore();
  bodice(ctx); ink(ctx, lw * 0.9);

  ctx.fillStyle = WHITE;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.3); ctx.lineTo(s * R * 0.42 * F.collar, -R * 0.26); ctx.lineTo(s * R * 0.26 * F.collar, R * 0.04); ctx.closePath();
    ctx.fill(); ink(ctx, lw * 0.6);
  }
  ctx.fillStyle = SHOE; circ(ctx, 0, -R * 0.14, R * 0.08); ctx.fill();
  if (!NIGHT) return;
  // ночнушка: золотые звёзды по подолу и на груди — «небо, в которое она заворачивается»
  ctx.fillStyle = SHOE;
  for (const [x, y, k] of [[-0.42, 0.66, 1], [0.1, 0.72, 1.2], [0.44, 0.62, 0.9], [-0.1, 0.5, 0.8]]) {
    ctx.save(); ctx.translate(R * x, R * y); starPath(ctx, R * 0.07 * k); ctx.fill(); ctx.restore();
  }
}

function ear(ctx, hr, s, lw) {
  ctx.save();
  ctx.translate(s * hr * 0.62, -hr * 0.78);
  ctx.rotate(s * 0.35);
  ctx.fillStyle = HAIR;
  ctx.beginPath(); ctx.moveTo(-hr * 0.3, hr * 0.12); ctx.quadraticCurveTo(-hr * 0.12, -hr * 0.62, 0, -hr * 0.62);
  ctx.quadraticCurveTo(hr * 0.12, -hr * 0.62, hr * 0.3, hr * 0.12); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.fillStyle = EAR_IN;
  ctx.beginPath(); ctx.moveTo(-hr * 0.15, hr * 0.04); ctx.quadraticCurveTo(0, -hr * 0.4, hr * 0.15, hr * 0.04); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/**
 * Лицо — общий язык ростера: круглый белый глаз и зрачок к прицелу. Своё —
 * полуопущенное веко дугой: сонный взгляд прямо рассказывает механику, и век
 * нет больше ни у кого. Моргает редко и медленно. asleep — веки закрыты
 * совсем (её тоже можно усыпить, в зеркальном матче).
 */
function face(ctx, hr, lw, pdx, pdy, t, asleep) {
  const ey = -hr * 0.02, ex = hr * 0.34;
  const look = Math.hypot(pdx, pdy), most = hr * 0.07;
  if (look > most) { pdx *= most / look; pdy *= most / look; }
  const blink = Math.max(0, Math.sin(t * 0.9) - 0.94) / 0.06;
  const lid = asleep ? 1 : 0.3 + blink * 0.7;
  for (const s of [-1, 1]) {
    const x = s * ex;
    ctx.fillStyle = TH.eyeWhite; circ(ctx, x, ey, hr * 0.27); ctx.fill();
    ctx.fillStyle = LILAC; circ(ctx, x + pdx, ey + pdy + hr * 0.03, hr * 0.13); ctx.fill();
    ctx.fillStyle = '#fff'; circ(ctx, x + pdx - hr * 0.04, ey + pdy - hr * 0.01, hr * 0.035); ctx.fill();
    /* Веко — дуга, провисшая к середине глаза. Прямая полоса через белок
       читалась очками и хмурыми бровями, а не сонливостью. */
    const top = ey - hr * 0.27, cut = top + hr * 0.54 * lid;
    ctx.save(); circ(ctx, x, ey, hr * 0.27); ctx.clip();
    ctx.fillStyle = SKIN;
    ctx.beginPath(); ctx.moveTo(x - hr * 0.3, top - hr * 0.05);
    ctx.lineTo(x + hr * 0.3, top - hr * 0.05);
    ctx.lineTo(x + hr * 0.3, cut - hr * 0.06);
    ctx.quadraticCurveTo(x, cut + hr * 0.08, x - hr * 0.3, cut - hr * 0.06);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.55; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - hr * 0.3, cut - hr * 0.06); ctx.quadraticCurveTo(x, cut + hr * 0.08, x + hr * 0.3, cut - hr * 0.06); ctx.stroke();
    ctx.restore();
    circ(ctx, x, ey, hr * 0.27); ink(ctx, lw * 0.6);
    ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.55;
    ctx.beginPath(); ctx.moveTo(s * (ex + hr * 0.22), cut - hr * 0.08); ctx.lineTo(s * (ex + hr * 0.36), cut - hr * 0.18); ctx.stroke();
  }
  ctx.fillStyle = BLUSH;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * hr * 0.56, hr * 0.32, hr * 0.16, hr * 0.09, 0, 0, TAU); ctx.fill(); }
  // рот — короткая мягкая линия: чёрная «о» на игровом масштабе читалась носом
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.55; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-hr * 0.08, hr * 0.45); ctx.quadraticCurveTo(hr * 0.02, hr * 0.53, hr * 0.12, hr * 0.45); ctx.stroke();
}

/**
 * Колпак вместо наколки: мягкий купол ночного цвета с белой опушкой по краю,
 * конец загнут назад к плечу и заканчивается золотой звездой. Сидит ниже
 * кончиков ушей — они выглядывают над ним, как из прорезей: уши и водопад волос
 * остаются её силуэтом и в этом облике.
 */
function nightcap(ctx, hr, lw) {
  /* Колпак сидит на макушке, а не натянут на лоб: прежний полукруг до уровня
     глаз закрывал чёлку целиком и превращал голову в каску. Теперь опушка
     лежит выше чёлки, лоб и пряди остаются видны, а конец колпака падает
     набок со звездой — как и должен у ночного колпака. */
  const cap = () => {
    ctx.beginPath();
    ctx.moveTo(-hr * 0.98, -hr * 0.52);
    ctx.bezierCurveTo(-hr * 1.1, -hr * 1.6, hr * 0.3, -hr * 1.75, hr * 0.8, -hr * 1.3);
    ctx.bezierCurveTo(hr * 1.4, -hr * 1.0, hr * 1.9, -hr * 0.5, hr * 1.78, hr * 0.12);
    ctx.lineTo(hr * 1.4, -hr * 0.02);
    ctx.bezierCurveTo(hr * 1.35, -hr * 0.55, hr * 1.1, -hr * 0.78, hr * 0.98, -hr * 0.56);
    ctx.quadraticCurveTo(0, -hr * 0.4, -hr * 0.98, -hr * 0.52);
    ctx.closePath();
  };
  cap(); ctx.fillStyle = DRESS; ctx.fill(); ink(ctx, lw * 0.8);
  // звёздочки на колпаке
  ctx.fillStyle = SHOE;
  for (const [x, y] of [[-0.45, -0.92], [0.05, -1.2], [0.7, -0.98]]) { circ(ctx, hr * x, hr * y, hr * 0.06); ctx.fill(); }
  // опушка: толстая белая дуга по основанию, поверх колпака
  ctx.strokeStyle = TH.outline; ctx.lineWidth = hr * 0.3 + lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-hr * 0.98, -hr * 0.5); ctx.quadraticCurveTo(0, -hr * 0.3, hr * 0.98, -hr * 0.54); ctx.stroke();
  ctx.strokeStyle = WHITE; ctx.lineWidth = hr * 0.3;
  ctx.beginPath(); ctx.moveTo(-hr * 0.98, -hr * 0.5); ctx.quadraticCurveTo(0, -hr * 0.3, hr * 0.98, -hr * 0.54); ctx.stroke();
  // звезда-помпон на конце
  ctx.save(); ctx.translate(hr * 1.62, hr * 0.2); starPath(ctx, hr * 0.3); ctx.fill(); ink(ctx, lw * 0.55); ctx.restore();
}

function head(ctx, hr, lw, pdx, pdy, t, asleep) {
  for (const s of [-1, 1]) ear(ctx, hr, s, lw);
  ctx.fillStyle = SKIN; circ(ctx, 0, 0, hr); ctx.fill(); ink(ctx, lw);
  face(ctx, hr, lw, pdx, pdy, t, asleep);
  // прямая чёлка «химэ»: срез ровный, пара прорезей
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.98, -hr * 0.05);
  ctx.arc(0, -hr * 0.05, hr * 0.98, Math.PI, 0);
  ctx.lineTo(hr * 0.92, -hr * 0.3);
  for (let i = 0; i < 5; i++) {
    const x = hr * 0.92 - (i + 1) * hr * 0.368;
    ctx.lineTo(x + hr * 0.2, -hr * 0.3); ctx.lineTo(x + hr * 0.184, -hr * 0.37); ctx.lineTo(x, -hr * 0.3);
  }
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.75);
  ctx.fillStyle = HAIR_L; ctx.beginPath(); ctx.ellipse(-hr * 0.42, -hr * 0.62, hr * 0.22, hr * 0.06, -0.3, 0, TAU); ctx.fill();
  // боковые пряди перед ушами, вдоль щёк
  for (const s of [-1, 1]) {
    ctx.fillStyle = HAIR;
    ctx.beginPath();
    ctx.moveTo(s * hr * 0.98, -hr * 0.1);
    ctx.quadraticCurveTo(s * hr * 1.06, hr * 0.5, s * hr * 0.92, hr * 0.98);
    ctx.lineTo(s * hr * 0.62, hr * 0.8);
    ctx.quadraticCurveTo(s * hr * 0.7, hr * 0.3, s * hr * 0.6, -hr * 0.3);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.45);
  }
  // конец колпака падает назад, от взгляда: зеркалим только его, голова уже зеркалится по fc
  if (NIGHT) { ctx.save(); ctx.scale(-1, 1); nightcap(ctx, hr, lw); ctx.restore(); return; }
  /* Наколка горничной: широкая белая лента между ушами, фестоны без своей
     обводки. Тонкая лента с обведённым каждым фестоном на игровом масштабе
     становилась чёрной полосой. */
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(0, hr * 0.2, hr * 1.12, Math.PI * 1.25, Math.PI * 1.75);
  ctx.arc(0, hr * 0.2, hr * 0.82, Math.PI * 1.75, Math.PI * 1.25, true);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.5);
  for (let i = 0; i <= 5; i++) {
    const a = Math.PI * (1.28 + i * 0.088);
    circ(ctx, Math.cos(a) * hr * 1.1, hr * 0.2 + Math.sin(a) * hr * 1.1, hr * 0.09); ctx.fill();
  }
  // бантики у ушей
  for (const s of [-1, 1]) {
    const bx = s * hr * 0.62, by = -hr * 0.66;
    ctx.fillStyle = WHITE;
    for (const k of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + k * hr * 0.28, by - hr * 0.16); ctx.lineTo(bx + k * hr * 0.28, by + hr * 0.16); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.35);
    }
    ctx.fillStyle = DRESS; circ(ctx, bx, by, hr * 0.07); ctx.fill();
  }
}

/* Длинные рукава вместо кистей: мятная манжета с белой каймой. */
function hand(ctx, x, y, lw) {
  ctx.fillStyle = DRESS; circ(ctx, x, y, R * F.handR); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(x, y, R * F.handR * 0.75, Math.PI * 0.15, Math.PI * 0.85); ctx.fill();
}

/**
 * Мира целиком — в осях бойца, уже сдвинутых и отмасштабированных drawHero
 * (тень, аура баффа и ускорение нарисованы там же, до неё). step — шаг ног,
 * look — куда смотрит. Звёздочка держится прямо
 * у руки, не вращаясь с прицелом, как оружие у всех: она живая и только
 * отплывает к прицелу. Пока она в Колыбельной (starOutT), рука пустая.
 */
export function drawMiraBody(ctx, b, t, look, step, lw0) {
  NIGHT = b.skin.body === 'nightgown';
  ({ HAIR, HAIR_D, HAIR_L, DRESS, DRESS_D, WHITE, SHOE } = NIGHT ? PALETTES.night : PALETTES.base);
  const dir = { x: Math.cos(look), y: Math.sin(look) };
  const fc = dir.x < 0 ? -1 : 1;
  const hr = R * 0.88 * F.head;
  const hx = dir.x * 2.0, hy = -R * 0.98 + R * 0.88 * (1 - F.head) + dir.y * 1.6;
  const asleep = b.sleepT > 0;

  ctx.save();
  // крупнее соседей, ступнями на той же земле; обводка — их толщины
  ctx.translate(0, -(F.size - 1) * R);
  ctx.scale(F.size, F.size);
  const lw = lw0 / F.size;

  ctx.save(); ctx.translate(hx, hy); ctx.scale(fc, 1); hairBack(ctx, hr, lw, t); ctx.restore();
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * R * F.legX, R * F.legY + s * step); leg(ctx, lw); ctx.restore();
  }
  ctx.save(); ctx.scale(fc, 1); torso(ctx, lw); ctx.restore();

  ctx.save(); ctx.translate(hx, hy); ctx.scale(fc, 1);
  head(ctx, hr, lw, dir.x * fc * 2.6, dir.y * 2.2, t, asleep);
  ctx.restore();

  const recoil = b.recoil * 2;
  for (const s of [-1, 1]) {
    const ax = dir.x * (R * F.handFwd - recoil) - dir.y * R * F.handX * s;
    const ay = dir.y * (R * F.handFwd - recoil) + dir.x * R * F.handX * s + R * F.handY;
    hand(ctx, ax, ay, lw);
  }

  if (!(b.starOutT > 0)) {
    const px = dir.x * R * 1.3 - dir.y * R * 0.25;
    const py = dir.y * R * 1.3 + dir.x * R * 0.25 - R * 0.35 + Math.sin(t * 2.6) * 1.6;
    drawStar(ctx, px, py, R * 0.5, t, asleep ? 'sleep' : 'idle', lw * 0.75, b.skin.starKind === 'gold');
  }

  if (b.hitFlash > 0) {
    ctx.globalAlpha *= Math.min(0.75, b.hitFlash * 4);
    ctx.fillStyle = '#ffffff';
    circ(ctx, hx, hy, hr); ctx.fill();
    bodice(ctx); ctx.fill();
  }
  ctx.restore();
}
