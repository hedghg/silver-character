/**
 * Арт загрузки «Звёздный дворец»: розовый дворец Миры в сумерках, сад
 * с фонтанами и длинный пруд, в котором дворец отражается. Инлайн-SVG,
 * кадр 1200×675 и `slice`, как у арены и бухты.
 *
 * Язык тот же, что у бухты: без чернильной обводки, сцена держится на
 * градиентах, силуэтах и свете. Дворец — единственное светлое и тёплое
 * пятно кадра, всё вокруг уходит в лиловую темноту: взгляд сам садится
 * в середину, и окно, срезавшее края, ничего главного не теряет.
 *
 * Сумерки, а не день: Мира усыпляет Колыбельной, её двор — ночной.
 * Звезда на куполе та же, что у неё в руках, и светит сильнее всех окон.
 * Жёлтого нет и здесь: окна и фонари розово-белые, как в теме арены.
 */

const HORIZON = 404;
const CX = 600;

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const f = (n) => +n.toFixed(1);

function star5(x, y, R, r = R * 0.45, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = rot + i * Math.PI / 5, k = i & 1 ? r : R;
    d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * k)} ${f(y + Math.sin(a) * k)}`;
  }
  return d + 'Z';
}

const sparkle = (x, y, r, fill = '#fff', o = 0.9) =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}" opacity="${o}"/>`;

/* Окно с полукруглым верхом, светится изнутри. */
function win(x, y, w, h, lit = '#ffe0ef') {
  return `<path d="M${f(x - w / 2)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w / 2)} ${f(y + w / 2)}V${f(y + h)}Z" fill="${lit}"/>`;
}

/* Дворец; (CX, base) — середина фасада у земли. */
function palace(base) {
  const PINK = '#f0b3cb', SHADE = '#d992b2', ROOF = '#8a74c8', ROOF_D = '#6e59ad', TRIM = '#fff2f8';
  const x0 = CX - 230, x1 = CX + 230, top = base - 104;
  let windows = '';
  for (let x = x0 + 30; x < x1 - 20; x += 40) {
    if (Math.abs(x - CX) < 80) continue;
    windows += win(x, top + 22, 18, 30) + win(x, top + 64, 18, 26, '#ffcfe4');
  }
  const tower = (x) => `
    <rect x="${x - 30}" y="${base - 170}" width="60" height="170" fill="${PINK}"/>
    <rect x="${x + 12}" y="${base - 170}" width="18" height="170" fill="${SHADE}"/>
    ${win(x - 2, base - 150, 20, 34)}${win(x - 2, base - 96, 20, 30, '#ffcfe4')}
    <rect x="${x - 36}" y="${base - 176}" width="72" height="10" rx="3" fill="${TRIM}"/>
    <path d="M${x - 38} ${base - 172}Q${x - 12} ${base - 200} ${x} ${base - 250}Q${x + 12} ${base - 200} ${x + 38} ${base - 172}Z" fill="${ROOF}"/>
    <path d="M${x} ${base - 250}Q${x + 14} ${base - 200} ${x + 38} ${base - 172}H${x + 16}Q${x + 8} ${base - 205} ${x} ${base - 250}Z" fill="${ROOF_D}"/>
    <path d="M${x} ${base - 250}V${base - 282}" stroke="#4a3a7a" stroke-width="3"/>
    <path d="M${x + 1} ${base - 282}Q${x + 16} ${base - 286} ${x + 30} ${base - 276}Q${x + 16} ${base - 270} ${x + 1} ${base - 268}Z" fill="#ff9cc6"/>`;
  return `<g>
    <!-- крыша за фасадом -->
    <path d="M${x0 + 10} ${top}L${x0 + 40} ${top - 34}H${x1 - 40}L${x1 - 10} ${top}Z" fill="${ROOF}"/>
    <path d="M${CX + 90} ${top - 34}H${x1 - 40}L${x1 - 10} ${top}H${CX + 110}Z" fill="${ROOF_D}"/>
    <!-- фасад -->
    <rect x="${x0}" y="${top}" width="${x1 - x0}" height="${base - top}" fill="${PINK}"/>
    <rect x="${CX + 120}" y="${top}" width="${x1 - CX - 120}" height="${base - top}" fill="${SHADE}" opacity=".7"/>
    <rect x="${x0 - 6}" y="${top - 6}" width="${x1 - x0 + 12}" height="10" rx="3" fill="${TRIM}"/>
    <rect x="${x0}" y="${base - 12}" width="${x1 - x0}" height="12" fill="${SHADE}"/>
    ${windows}
    <!-- купол над павильоном и звезда на нём -->
    <path d="M${CX - 74} ${top - 30}A74 70 0 0 1 ${CX + 74} ${top - 30}Z" fill="${ROOF}"/>
    <path d="M${CX} ${top - 100}A74 70 0 0 1 ${CX + 74} ${top - 30}H${CX + 30}Q${CX + 22} ${top - 76} ${CX} ${top - 100}Z" fill="${ROOF_D}"/>
    <path d="M${CX - 37} ${top - 30}Q${CX - 30} ${top - 80} ${CX} ${top - 100}M${CX} ${top - 30}V${top - 100}M${CX + 37} ${top - 30}Q${CX + 30} ${top - 80} ${CX} ${top - 100}"
      fill="none" stroke="${TRIM}" stroke-width="3" opacity=".8"/>
    <rect x="${CX - 80}" y="${top - 36}" width="160" height="10" rx="3" fill="${TRIM}"/>
    <circle cx="${CX}" cy="${top - 128}" r="70" fill="url(#ct-starglow)"/>
    <path d="${star5(CX, top - 128, 24)}" fill="#fbf4ff"/>
    <path d="${star5(CX - 3, top - 131, 10)}" fill="#ffffff"/>
    <!-- павильон с колоннами и фронтоном -->
    <rect x="${CX - 76}" y="${top - 26}" width="152" height="${base - top + 26}" fill="#f6c3d7"/>
    <path d="M${CX - 88} ${top - 22}L${CX} ${top - 66}L${CX + 88} ${top - 22}Z" fill="${TRIM}"/>
    <path d="${star5(CX, top - 38, 11)}" fill="#ff9cc6"/>
    <g fill="${TRIM}">
      <rect x="${CX - 66}" y="${top - 14}" width="12" height="${base - top + 2}" rx="3"/>
      <rect x="${CX - 36}" y="${top - 14}" width="12" height="${base - top + 2}" rx="3"/>
      <rect x="${CX + 24}" y="${top - 14}" width="12" height="${base - top + 2}" rx="3"/>
      <rect x="${CX + 54}" y="${top - 14}" width="12" height="${base - top + 2}" rx="3"/>
    </g>
    ${win(CX, top + 10, 36, base - top - 10, '#fff1f8')}
    ${tower(x0 - 8)}${tower(x1 + 8)}
  </g>`;
}

/* Топиарий: горшок и два шара, (x, y) — низ горшка. */
function topiary(x, y, s) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})">
    <ellipse cx="4" cy="2" rx="22" ry="5" fill="#0f1a24" opacity=".35"/>
    <path d="M-12 -14H12L9 2H-9Z" fill="#f7e6ef"/>
    <rect x="-3" y="-30" width="6" height="18" fill="#5a3d4a"/>
    <circle cx="0" cy="-38" r="16" fill="#3e7d52"/><circle cx="-5" cy="-43" r="8" fill="#5da06d" opacity=".8"/>
    <circle cx="0" cy="-64" r="11" fill="#3e7d52"/><circle cx="-3" cy="-68" r="5" fill="#5da06d" opacity=".8"/>
    <circle cx="0" cy="-77" r="3.5" fill="#ff8fc0"/>
  </g>`;
}

/* Фонарь на столбе с розовым светом; (x, y) — основание. */
function lamp(x, y, s) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})">
    <circle cx="0" cy="-70" r="34" fill="url(#ct-lamp)"/>
    <rect x="-2.5" y="-62" width="5" height="62" fill="#3a2d5e"/>
    <rect x="-8" y="-78" width="16" height="18" rx="4" fill="#ffe6f2"/>
    <path d="M-11 -78L0 -90L11 -78Z" fill="#3a2d5e"/>
  </g>`;
}

/* Фонтан: чаша, ножка, верхняя чаша и струи дугами. */
function fountain(x, y, s) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})">
    <ellipse cx="0" cy="0" rx="62" ry="16" fill="#fff0f6"/>
    <ellipse cx="0" cy="-2" rx="52" ry="11" fill="#6fc6e6"/>
    <rect x="-6" y="-46" width="12" height="44" fill="#fff0f6"/>
    <ellipse cx="0" cy="-46" rx="24" ry="7" fill="#fff0f6"/>
    <g fill="none" stroke="#dff7ff" stroke-width="2.4" stroke-linecap="round" opacity=".85">
      <path d="M0 -50Q-8 -80 -30 -48Q-40 -30 -44 -6"/><path d="M0 -50Q8 -80 30 -48Q40 -30 44 -6"/>
      <path d="M0 -50Q-4 -74 -16 -52Q-22 -36 -24 -8"/><path d="M0 -50Q4 -74 16 -52Q22 -36 24 -8"/>
      <path d="M0 -50V-78"/>
    </g>
  </g>`;
}

/* Куст роз переднего плана: тёмная листва и светлые бутоны. */
function roses(x, y, s, r) {
  let buds = '';
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = r() * 0.8;
    const bx = Math.cos(a) * 44 * d, by = -30 + Math.sin(a) * 24 * d;
    buds += `<circle cx="${f(bx)}" cy="${f(by)}" r="${f(5 + r() * 3)}" fill="${['#ff8fc0', '#ffc4dd', '#ffffff', '#e877ab'][i % 4]}"/>`;
  }
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})">
    <path d="M-56 4C-66 -22 -44 -58 -12 -56C8 -72 50 -62 54 -36C70 -24 62 2 50 6Q0 12 -56 4Z" fill="#1f4636"/>
    <path d="M-40 -30C-36 -50 -10 -54 4 -46C22 -58 44 -46 40 -30C20 -24 -20 -22 -40 -30Z" fill="#2d6049"/>
    ${buds}
  </g>`;
}

/* Балюстрада переднего плана — угол кадра, силуэтом против сада. */
function balustrade(x0, x1, y, flip) {
  let posts = '';
  for (let x = x0 + 14; x < x1 - 8; x += 22) {
    posts += `<path d="M${x - 6} ${y}Q${x - 9} ${y + 18} ${x} ${y + 24}Q${x + 9} ${y + 18} ${x + 6} ${y}Z" fill="#2a1d44"/>`;
  }
  const urnX = flip ? x0 + 40 : x1 - 40;
  return `<g>
    <rect x="${x0}" y="${y - 14}" width="${x1 - x0}" height="16" rx="4" fill="#352655"/>
    <rect x="${x0}" y="${y - 14}" width="${x1 - x0}" height="4" rx="2" fill="#c9a6d6" opacity=".45"/>
    ${posts}
    <rect x="${x0}" y="${y + 22}" width="${x1 - x0}" height="200" fill="#241838"/>
    <path d="M${urnX - 20} ${y - 14}Q${urnX - 26} ${y - 46} ${urnX} ${y - 50}Q${urnX + 26} ${y - 46} ${urnX + 20} ${y - 14}Z" fill="#352655"/>
    <circle cx="${urnX}" cy="${y - 60}" r="18" fill="#1f4636"/>
    <circle cx="${urnX - 7}" cy="${y - 64}" r="5" fill="#ff8fc0"/><circle cx="${urnX + 6}" cy="${y - 58}" r="5" fill="#ffc4dd"/>
  </g>`;
}

function scene() {
  const r = rng(47);

  let stars = '';
  for (let i = 0; i < 90; i++) {
    const x = r() * 1200, y = r() * 300 * r();
    stars += `<circle cx="${f(x)}" cy="${f(y + 4)}" r="${f(0.6 + r() * 1.6)}" fill="#fff4fb" opacity="${f(0.3 + r() * 0.6)}"/>`;
  }
  for (const [x, y, s] of [[180, 230, 9], [860, 180, 11], [1100, 250, 7], [420, 70, 8], [780, 40, 6]]) {
    stars += sparkle(x, y, s, '#ffe6f3', 0.95);
  }

  /* Сад в перспективе: ряды топиариев и фонари вдоль дорожки уходят
     к дверям дворца — к той же точке, что и края пруда. */
  let rows = '';
  for (let i = 5; i >= 0; i--) {
    const t = i / 5;
    const y = HORIZON + 26 + t * t * 230;
    const s = 0.34 + t * 0.9;
    const dx = 120 + t * 300;
    rows += topiary(CX - dx, y, s) + topiary(CX + dx, y, s);
    if (i % 2) rows += lamp(CX - dx + 44 * s, y - 2, s * 0.95) + lamp(CX + dx - 44 * s, y - 2, s * 0.95);
  }

  let flies = '';
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const x = CX + side * (200 + r() * 380), y = 440 + r() * 200;
    const col = r() < 0.5 ? '#ffd1e6' : '#e9dcff';
    flies += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.4 + r() * 1.8)}" fill="${col}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(6 + r() * 6)}" fill="${col}" opacity=".18"/>`;
  }

  const POOL = `M${CX - 56} ${HORIZON + 22}H${CX + 56}L${CX + 200} 675H${CX - 200}Z`;
  return `<svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ct-sky" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#150f3c"/><stop offset=".42" stop-color="#3a2a78"/>
        <stop offset=".75" stop-color="#8a5cb4"/><stop offset=".93" stop-color="#e59bc4"/><stop offset="1" stop-color="#f7c3d9"/>
      </linearGradient>
      <linearGradient id="ct-lawn" x1="0" y1="${HORIZON}" x2="0" y2="675" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#4f7d66"/><stop offset=".35" stop-color="#2e5a48"/><stop offset="1" stop-color="#15291f"/>
      </linearGradient>
      <linearGradient id="ct-path" x1="0" y1="${HORIZON}" x2="0" y2="675" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#e9c9d8"/><stop offset="1" stop-color="#6f5670"/>
      </linearGradient>
      <linearGradient id="ct-pool" x1="0" y1="${HORIZON}" x2="0" y2="675" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#d79ac6"/><stop offset=".4" stop-color="#6a4c9a"/><stop offset="1" stop-color="#1d1a44"/>
      </linearGradient>
      <radialGradient id="ct-starglow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#fff0fa" stop-opacity=".95"/><stop offset=".35" stop-color="#f3b8ff" stop-opacity=".45"/><stop offset="1" stop-color="#c9a0ff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="ct-lamp" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffe3f1" stop-opacity=".8"/><stop offset="1" stop-color="#ffb6d8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="ct-halo" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffc9e2" stop-opacity=".55"/><stop offset=".5" stop-color="#d59ae0" stop-opacity=".18"/><stop offset="1" stop-color="#d59ae0" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ct-meteor" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity=".9"/>
      </linearGradient>
      <linearGradient id="ct-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="ct-front" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0d0a24" stop-opacity="0"/><stop offset=".6" stop-color="#0d0a24" stop-opacity=".55"/><stop offset="1" stop-color="#0a081c" stop-opacity=".95"/>
      </linearGradient>
      <radialGradient id="ct-vignette" cx=".5" cy=".5" r=".8">
        <stop offset=".55" stop-color="#0a081c" stop-opacity="0"/><stop offset="1" stop-color="#0a081c" stop-opacity=".6"/>
      </radialGradient>
      <mask id="ct-moon"><circle cx="990" cy="112" r="44" fill="white"/><circle cx="1010" cy="98" r="38" fill="black"/></mask>
      <clipPath id="ct-poolclip"><path d="${POOL}"/></clipPath>
      <mask id="ct-reflmask"><rect x="0" y="${HORIZON}" width="1200" height="271" fill="url(#ct-fade)"/></mask>
      <filter id="ct-soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      <filter id="ct-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
      <!-- Рябь, как у бухты: шум вытянут по горизонтали и сдвигает отражение вбок. -->
      <filter id="ct-ripple" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".006 .12" numOctaves="2" seed="7"/>
        <feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="ct-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="11" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .9  0 0 0 0 .95  0 0 0 .6 -.25"/>
      </filter>
    </defs>

    <rect width="1200" height="675" fill="url(#ct-sky)"/>
    ${stars}
    <!-- полумесяц справа: слева вверху логотип -->
    <circle cx="990" cy="112" r="70" fill="#f6d9ff" opacity=".18" filter="url(#ct-soft)"/>
    <rect x="938" y="60" width="110" height="110" fill="#fff4fb" mask="url(#ct-moon)"/>
    <!-- падающие звёзды -->
    <path d="M640 70L750 114" stroke="url(#ct-meteor)" stroke-width="3" stroke-linecap="round"/>
    <path d="M300 250L372 278" stroke="url(#ct-meteor)" stroke-width="2" stroke-linecap="round" opacity=".7"/>
    <circle cx="${CX}" cy="${HORIZON - 120}" r="330" fill="url(#ct-halo)"/>

    <!-- дальние холмы и рощи в дымке -->
    <path d="M-20 ${HORIZON}Q120 360 260 372Q360 352 470 ${HORIZON - 12}H730Q860 350 980 366Q1100 352 1220 374V${HORIZON}Z" fill="#6b4c93" opacity=".85"/>
    <path d="M-20 ${HORIZON}Q80 380 180 386Q300 376 380 ${HORIZON}ZM820 ${HORIZON}Q920 378 1040 384Q1140 374 1220 388V${HORIZON}Z" fill="#4e3a78"/>

    ${palace(HORIZON + 8)}

    <rect y="${HORIZON}" width="1200" height="${675 - HORIZON}" fill="url(#ct-lawn)"/>
    <!-- дорожка к дверям и пруд посреди неё: оба сходятся к двери -->
    <path d="M${CX - 84} ${HORIZON + 8}H${CX + 84}L${CX + 330} 675H${CX - 330}Z" fill="url(#ct-path)"/>
    <path d="${POOL}" fill="url(#ct-pool)"/>
    <g clip-path="url(#ct-poolclip)">
      <g mask="url(#ct-reflmask)" filter="url(#ct-ripple)" opacity=".75">
        <g transform="translate(0 ${2 * HORIZON + 30}) scale(1 -1)">${palace(HORIZON + 8)}</g>
      </g>
    </g>
    <path d="M${CX - 56} ${HORIZON + 22}H${CX + 56}" stroke="#fff0f6" stroke-width="3"/>
    <path d="M${CX - 56} ${HORIZON + 22}L${CX - 200} 675M${CX + 56} ${HORIZON + 22}L${CX + 200} 675" stroke="#f5d9e6" stroke-width="5" opacity=".85"/>

    ${fountain(250, 468, 0.8)}${fountain(950, 468, 0.8)}
    ${rows}

    <rect width="1200" height="675" fill="url(#ct-vignette)"/>
    <rect y="430" width="1200" height="245" fill="url(#ct-front)"/>
    ${roses(80, 640, 1.6, r)}${roses(1120, 646, 1.7, r)}
    ${balustrade(-20, 230, 586, true)}${balustrade(970, 1220, 590, false)}
    <g filter="url(#ct-glow)">${flies}</g>
    ${flies}
    <rect width="1200" height="675" filter="url(#ct-grain)" opacity=".45"/>
  </svg>`;
}

let cached = '';
/** Разметка сцены; строится при первом показе и дальше переиспользуется. */
export function courtArt() {
  return cached || (cached = scene());
}
