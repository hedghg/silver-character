/**
 * Арт загрузки матча — инлайн-SVG, как сцены карточек режимов (modescenes.js).
 *
 * Прежний рисовался канвасом: закат и пол в перспективе, а блоки, ворота
 * и ящики — изометрией. Две проекции в одном кадре не сходились, и сцена
 * выглядела кривой. Здесь проекция одна — та же, что у стен в бою: светлый
 * верх над тёмной лицевой гранью, без бокового ребра. Глубину дают размер
 * и высота над горизонтом, а полосы травы сходятся к одной точке.
 *
 * Палитра холодная, как у лобби (ui/bg.js): лазурное небо, а вместо солнца
 * над ареной восходит та же восьмилучевая звезда, что плывёт по фону меню.
 *
 * Кадр 1200×675 и `slice`: окно режет края, главное держится в середине.
 * Сцена статична и собирается один раз — браузер сам масштабирует её
 * на любом размере и dpr, перерисовывать при resize нечего.
 */

import { facetStar } from '@as/ui/logo.js';
import { harborArt } from '@as/ui/loading-harbor.js';
import { campArt } from '@as/ui/loading-camp.js';
import { courtArt } from '@as/ui/loading-court.js';
import { chessArt } from '@as/ui/loading-chess.js';

const INK = '#0b1a26';
const HORIZON = 352;   // верхняя кромка поля: всё дальнее стоит на ней

/* детерминированный «шум»: одна и та же сцена каждый раз */
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const sparkle = (x, y, r, fill = '#fff', o = 0.9) =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}" opacity="${o}"/>`;

/** Восьмилучевая эмблема — та же форма, что star() в ui/bg.js. */
function emblem(r, inner = 0.25) {
  let d = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}`;
  }
  return d + 'Z';
}

/* Камень: верх и лицевая грань, как тайл стены в бою. */
function block(x, base, w, h, top, stroke = 2.5) {
  return `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" fill="#7f99be"/>
    <rect x="${x}" y="${base - h - top}" width="${w}" height="${top}" fill="#c6d9ee"/>
    <path d="M${x + 4} ${base - h - top + 4}H${x + w * 0.55}" stroke="#eaf4ff" stroke-width="${stroke}" stroke-linecap="round"/>
    <rect x="${x}" y="${base - h - top}" width="${w}" height="${h + top}" fill="none" stroke="${INK}" stroke-width="${stroke}" stroke-linejoin="round"/>
    <path d="M${x} ${base - h}H${x + w}" stroke="${INK}" stroke-width="${stroke * 0.8}"/>`;
}

function crate(x, base, s) {
  const w = 44 * s, h = 34 * s, top = 12 * s, sw = 2.5;
  const y = base - h;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#a8683d"/>
    <rect x="${x}" y="${y - top}" width="${w}" height="${top}" fill="#d9a066"/>
    <path d="M${x + 5 * s} ${y + 5 * s}L${x + w - 5 * s} ${base - 5 * s}M${x + w - 5 * s} ${y + 5 * s}L${x + 5 * s} ${base - 5 * s}" stroke="#7a4726" stroke-width="${4 * s}" stroke-linecap="round"/>
    <rect x="${x}" y="${y - top}" width="${w}" height="${h + top}" fill="none" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M${x} ${y}H${x + w}" stroke="${INK}" stroke-width="${sw * 0.8}"/>`;
}

/* Куст — цвета куста из темы арены (render/theme.js), чуть холоднее к вечеру.
   Силуэт один, с плоским низом: из отдельных кругов снизу торчали два
   шарика с щелью между ними, и куст казался висящим над землёй.
   Основание куста — точка (x, y). */
const BUSH = 'M-38 2C-50 -4 -48 -26 -30 -27C-30 -46 -6 -52 3 -41C12 -54 36 -46 31 -28C48 -26 50 -4 38 2Q0 7 -38 2Z';
function bush(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="2" cy="3" rx="46" ry="8" fill="#06243f" opacity=".3"/>
    <path d="${BUSH}" fill="#2a8a45"/>
    <path d="M-30 -20C-30 -40 -8 -46 2 -36C12 -48 32 -40 28 -22C16 -14 -18 -12 -30 -20Z" fill="#37a552"/>
    <circle cx="-14" cy="-34" r="6" fill="#8fe08a" opacity=".65"/><circle cx="14" cy="-37" r="4" fill="#8fe08a" opacity=".55"/>
    <path d="${BUSH}" fill="none" stroke="${INK}" stroke-width="${2.6 / s}" stroke-linejoin="round"/>
  </g>`;
}

/* Башня команды: кладка, зубцы и вымпел на фасаде. Флага на шпиле нет:
   над левой башней стоит логотип и закрывал его, а флаг над одной правой
   ломал симметрию. Команду и так называет цвет вымпела. */
function tower(cx, color, dark) {
  const w = 116, x = cx - w / 2, top = 186;
  let merlons = '';
  for (let i = 0; i < 4; i++) {
    const mx = x - 6 + i * 34;
    merlons += `<rect x="${mx}" y="${top - 30}" width="24" height="26" fill="#c6d9ee" stroke="${INK}" stroke-width="2.5"/>
      <rect x="${mx}" y="${top - 16}" width="24" height="12" fill="#7f99be" stroke="${INK}" stroke-width="2.5"/>`;
  }
  let seams = '';
  for (let y = top + 28; y < HORIZON - 4; y += 28) {
    seams += `<path d="M${x} ${y}H${x + w}" stroke="#5f7aa3" stroke-width="2"/>`;
    const off = (y / 28) % 2 ? 29 : 58;
    for (let sx = x + off; sx < x + w - 4; sx += 58) seams += `<path d="M${sx} ${y - 28}V${y}" stroke="#5f7aa3" stroke-width="2"/>`;
  }
  return `<g stroke-linejoin="round">
    <rect x="${x}" y="${top}" width="${w}" height="${HORIZON - top}" fill="#7f99be"/>
    <rect x="${x}" y="${top}" width="${w}" height="${HORIZON - top}" fill="url(#ld-towershade)"/>
    ${seams}
    <rect x="${x - 8}" y="${top - 6}" width="${w + 16}" height="14" fill="#c6d9ee" stroke="${INK}" stroke-width="2.5"/>
    ${merlons}
    <rect x="${x}" y="${top}" width="${w}" height="${HORIZON - top}" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M${cx - 30} ${top + 8}H${cx + 30}V${top + 120}L${cx} ${top + 100}L${cx - 30} ${top + 120}Z" fill="${color}" stroke="${INK}" stroke-width="3"/>
    <path d="M${cx + 16} ${top + 8}V${top + 109}L${cx + 30} ${top + 120}V${top + 8}Z" fill="${dark}"/>
    <path d="M${cx - 30} ${top + 8}H${cx + 30}V${top + 120}L${cx} ${top + 100}L${cx - 30} ${top + 120}Z" fill="none" stroke="${INK}" stroke-width="3"/>
    <g transform="translate(${cx} ${top + 52})"><path d="${emblem(20, 0.36)}" fill="#fff" stroke="${INK}" stroke-width="2.5"/></g>
  </g>`;
}

/* Звезда над центром поля — та же, что в логотипе, — висит над своей
   тенью на траве. */
function hoverStar(cx, cy) {
  return `<ellipse cx="${cx}" cy="${cy + 100}" rx="62" ry="13" fill="#06243f" opacity=".35"/>
    <circle cx="${cx}" cy="${cy}" r="110" fill="url(#ld-starglow)"/>
    <g transform="translate(${cx} ${cy}) rotate(-6)">${facetStar(56, 4.5)}</g>`;
}

/* Облако — полоса и шапка из кругов одним цветом; прозрачность на группе,
   иначе перекрытия кругов проступали бы более плотными пятнами. */
function cloud(x, y, w) {
  const h = 18;
  return `<g opacity=".3" fill="#cdf2ff">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>
    <circle cx="${x + w * 0.3}" cy="${y + 2}" r="${h * 0.95}"/>
    <circle cx="${x + w * 0.52}" cy="${y - 4}" r="${h * 1.25}"/>
    <circle cx="${x + w * 0.72}" cy="${y + 3}" r="${h * 0.85}"/>
  </g>`;
}

function scene() {
  const r = rng(11);
  let stars = '';
  for (let i = 0; i < 34; i++) {
    const x = Math.round(r() * 1200), y = Math.round(16 + r() * 250);
    stars += sparkle(x, y, Math.round(2 + r() * 5), '#e6fbff', (0.3 + r() * 0.55).toFixed(2));
  }

  // Полосы травы — трапеции от горизонта к нижнему краю с общей точкой
  // схода: каждая сторона одна прямая, изломов на стыках нет.
  const FT0 = 150, FT1 = 1050, FB0 = -260, FB1 = 1460;
  const at = (u, y) => {
    const k = (y - HORIZON) / (675 - HORIZON);
    return FT0 + (FT1 - FT0) * u + ((FB0 + (FB1 - FB0) * u) - (FT0 + (FT1 - FT0) * u)) * k;
  };
  let stripes = '';
  const N = 12;
  for (let i = 0; i < N; i += 2) {
    const u0 = i / N, u1 = (i + 1) / N;
    stripes += `<path d="M${at(u0, HORIZON)} ${HORIZON}L${at(u1, HORIZON)} ${HORIZON}L${at(u1, 675)} 675L${at(u0, 675)} 675Z" fill="#6cc865" opacity=".55"/>`;
  }

  // Стена идёт от края до края кадра и симметрична относительно центра:
  // середина кадра приходится на середину блока, а столбы — на каждый
  // третий блок от неё в обе стороны. Раньше ряд начинался правее левой
  // башни и уходил за правую — слева между башней и стеной зияла щель.
  const BW = 60;
  let wall = '';
  for (let i = -10; i <= 10; i++) {
    wall += block(600 - BW / 2 + i * BW, HORIZON, BW, i % 3 === 0 ? 44 : 28, 14);
  }

  // Куст стоит сбоку от блоков и виден целиком: из-за них торчала одна
  // макушка, и он читался недорисованным.
  const cover = (x, base, flip) => {
    const b = (dx, w, h) => block(flip ? x - dx - w : x + dx, base, w, h, 18, 3);
    return `${b(0, 62, 40)}${b(62, 62, 40)}${crate(flip ? x - 124 - 50 : x + 124 + 6, base + 4, 1.1)}${bush(flip ? x + 44 : x - 44, base + 6, 0.8)}`;
  };

  return `<svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ld-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#05214f"/><stop offset=".42" stop-color="#0a5aab"/>
        <stop offset=".75" stop-color="#159fdf"/><stop offset="1" stop-color="#7fe3ff"/>
      </linearGradient>
      <radialGradient id="ld-rise" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#e8fdff" stop-opacity=".95"/><stop offset=".35" stop-color="#9ff0ff" stop-opacity=".55"/>
        <stop offset="1" stop-color="#5fd0ff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="ld-emblem" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a9ecff"/>
      </radialGradient>
      <radialGradient id="ld-starglow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#c6f6ff" stop-opacity=".75"/><stop offset="1" stop-color="#5fd0ff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ld-grass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4aa95a"/><stop offset="1" stop-color="#2f8a4a"/>
      </linearGradient>
      <linearGradient id="ld-towershade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".7" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#0b1a26" stop-opacity=".22"/>
      </linearGradient>
      <linearGradient id="ld-front" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#041a36" stop-opacity="0"/><stop offset=".55" stop-color="#041a36" stop-opacity=".55"/>
        <stop offset="1" stop-color="#03142b" stop-opacity=".92"/>
      </linearGradient>
      <radialGradient id="ld-vignette" cx=".5" cy=".45" r=".75">
        <stop offset=".6" stop-color="#03142b" stop-opacity="0"/><stop offset="1" stop-color="#03142b" stop-opacity=".55"/>
      </radialGradient>
    </defs>

    <rect width="1200" height="675" fill="url(#ld-sky)"/>
    ${stars}
    <circle cx="600" cy="300" r="330" fill="url(#ld-rise)"/>
    <g transform="translate(600 300)" opacity=".9"><path d="${emblem(200)}" fill="url(#ld-emblem)"/></g>

    ${cloud(40, 124, 250)}${cloud(880, 92, 270)}${cloud(330, 208, 170)}${cloud(730, 190, 190)}

    <path d="M0 262L70 214L150 246L240 190L330 238L420 222L500 262L600 244L700 262L790 218L880 244L960 188L1050 232L1130 206L1200 236V${HORIZON}H0Z" fill="#2c76c2"/>
    <path d="M0 300L90 262L190 290L290 256L400 292L520 276L600 294L680 276L800 292L910 258L1010 290L1110 262L1200 290V${HORIZON}H0Z" fill="#1c5ea8"/>

    <rect x="0" y="${HORIZON}" width="1200" height="${675 - HORIZON}" fill="#23784a"/>
    <path d="M${FT0} ${HORIZON}H${FT1}L${FB1} 675H${FB0}Z" fill="url(#ld-grass)"/>
    ${stripes}
    <g fill="none" stroke="#eafff0" stroke-width="4" opacity=".75">
      <path d="M${FT0} ${HORIZON}L${FB0} 675M${FT1} ${HORIZON}L${FB1} 675"/>
      <path d="M600 ${HORIZON}V675"/>
      <ellipse cx="600" cy="486" rx="170" ry="44"/>
    </g>
    <g transform="translate(600 486) scale(1 .26)"><path d="${emblem(120, 0.3)}" fill="#c6f6ff" opacity=".55"/></g>

    <g stroke-linejoin="round">${wall}</g>
    ${tower(150, '#3a9ce0', '#2a78b8')}${tower(1050, '#ef5350', '#c43c3d')}
    ${bush(262, HORIZON + 8, 0.8)}${bush(938, HORIZON + 8, 0.8)}

    ${cover(250, 468, false)}${cover(950, 468, true)}
    ${hoverStar(600, 384)}

    <rect width="1200" height="675" fill="url(#ld-vignette)"/>
    <rect y="420" width="1200" height="255" fill="url(#ld-front)"/>
    ${bush(34, 664, 2.1)}${bush(1166, 666, 2.2)}
  </svg>`;
}

let cached = '';
function arenaArt() {
  return cached || (cached = scene());
}

/* Сцены загрузки по id. Каждая строится при первом показе и дальше
   переиспользуется; неизвестный id — арена. */
const SCENES = { arena: arenaArt, harbor: harborArt, camp: campArt, court: courtArt, chess: chessArt };
/* В игре арена, дворец Миры (тема арены «Дворец») и зал-зазеркалье
   Алисы (тема «Шахматы»).
   Бухта и привал нарисованы и открываются в превью
   (mockups/loading-arena.html?scene=…), но в ротацию не входят: бухта не
   в теме игры, привал отложен на будущее. Вернуть сцену — дописать её id
   сюда. */
export const LOADING_SCENES = ['arena', 'court', 'chess'];

/** Разметка сцены загрузки. */
export function loadingArt(id = 'arena') {
  return (SCENES[id] || arenaArt)();
}
