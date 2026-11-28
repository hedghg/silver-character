/**
 * Второй арт загрузки — «Бухта на закате»: корабль команды Коржика уходит
 * в море мимо маяка. Инлайн-SVG, кадр 1200×675 и `slice`, как у арены.
 *
 * Нарочно другой язык, чем у арены и карточек режимов: без чернильной
 * обводки, сцена держится на силуэтах против света и градиентах. Воду
 * делают фильтры — отражения корабля и солнца проходят через карту
 * смещения из шума и рябят, а поверх всего лежит лёгкое зерно, чтобы
 * большие гладкие градиенты не выглядели пластиком. Картинок нет, всё
 * так же текст внутри модуля.
 *
 * Корабль входит в солнечный диск: силуэт на самом ярком месте кадра
 * читается сразу, даже когда окно срезало края сцены.
 */

const HORIZON = 408;
const SUN = { x: 720, y: HORIZON, r: 118 };
// Корабль заходит на диск носом и кливером, а не закрывает его весь:
// солнце должно остаться солнцем, а не нимбом вокруг парусов.
const SHIP_X = 548;

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const f = (n) => +n.toFixed(1);

/* Корабль в профиль, носом вправо; (0, 0) — середина ватерлинии. */
function ship() {
  const HULL = '#1d0f33', SAIL = '#2c1848', RIM = '#ffb487';
  return `<g>
    <!-- мачты и такелаж: тонкие линии, в силуэте их видно только на фоне солнца -->
    <path d="M-40 -8V-200M36 -8V-172" stroke="${HULL}" stroke-width="6" stroke-linecap="round"/>
    <path d="M-40 -196L-128 -14M-40 -196L36 -170M36 -170L124 -30M-40 -150L36 -126" stroke="${HULL}" stroke-width="1.6" opacity=".85"/>
    <!-- паруса выгнуты ветром вправо; светлая кромка — контровой свет солнца -->
    <path d="M-86 -186Q-50 -176 -8 -186Q6 -150 -6 -110Q-48 -100 -84 -112Q-70 -150 -86 -186Z" fill="${SAIL}"/>
    <path d="M-80 -104Q-46 -94 -6 -104Q8 -70 -2 -36Q-46 -28 -80 -38Q-66 -70 -80 -104Z" fill="${SAIL}"/>
    <path d="M6 -162Q34 -154 64 -162Q76 -132 66 -100Q34 -92 8 -100Q18 -130 6 -162Z" fill="${SAIL}"/>
    <path d="M10 -92Q36 -84 68 -92Q80 -64 70 -38Q36 -30 12 -38Q22 -64 10 -92Z" fill="${SAIL}"/>
    <path d="M44 -150L118 -34Q84 -30 50 -36Q62 -92 44 -150Z" fill="${SAIL}"/>
    <path d="M-8 -186Q6 -150 -6 -110M-6 -104Q8 -70 -2 -36M64 -162Q76 -132 66 -100M68 -92Q80 -64 70 -38M44 -150L118 -34"
      fill="none" stroke="${RIM}" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>
    <!-- марс на грот-мачте, а в нём уши вахтенного: Коржик смотрит вперёд -->
    <path d="M-54 -214H-26L-30 -202H-50Z" fill="${HULL}"/>
    <path d="M-46 -214L-43 -224L-38 -214M-36 -214L-33 -224L-30 -214" fill="${HULL}"/>
    <!-- флаг цвета игры — единственное голубое пятно в тёплом кадре -->
    <path d="M-40 -200V-238" stroke="${HULL}" stroke-width="3"/>
    <path d="M-39 -238Q-20 -242 -2 -232Q-20 -226 -39 -222Z" fill="#3fbef0"/>
    <!-- корпус с приподнятой кормой и бушпритом -->
    <path d="M-126 -34H-86V-14H112L160 -40L164 -36L122 -8Q104 22 70 26H-86Q-118 16 -126 -34Z" fill="${HULL}"/>
    <path d="M-120 -30H-88M-78 -14H108" stroke="${RIM}" stroke-width="2" opacity=".5"/>
    <g fill="#ffcf7a"><circle cx="-60" cy="2" r="3.2"/><circle cx="-30" cy="2" r="3.2"/><circle cx="0" cy="2" r="3.2"/><circle cx="30" cy="2" r="3.2"/></g>
    <circle cx="-112" cy="-42" r="5" fill="#ffcf7a"/>
    <circle cx="-112" cy="-42" r="16" fill="#ffcf7a" opacity=".25"/>
  </g>`;
}

/* Маяк на утёсе слева. Луч — вытянутый треугольник с угасающим к концу
   градиентом и размытием: резкий край выглядел бы прожектором. */
function lighthouse(x, base) {
  const w0 = 34, w1 = 22, h = 118, top = base - h;
  let stripes = '';
  for (let i = 1; i < 4; i += 2) {
    const y0 = base - (h / 4) * i, y1 = y0 - h / 4;
    const k0 = (base - y0) / h, k1 = (base - y1) / h;
    const hw0 = (w0 + (w1 - w0) * k0) / 2, hw1 = (w0 + (w1 - w0) * k1) / 2;
    stripes += `<path d="M${f(x - hw0)} ${f(y0)}L${f(x + hw0)} ${f(y0)}L${f(x + hw1)} ${f(y1)}L${f(x - hw1)} ${f(y1)}Z" fill="#6b2f5e"/>`;
  }
  return `<path d="M${x} ${top - 20}L1320 ${top - 120}L1320 ${top + 70}Z" fill="url(#hb-beam)" filter="url(#hb-soft)" opacity=".8"/>
    <path d="M${x - w0 / 2} ${base}L${x + w0 / 2} ${base}L${x + w1 / 2} ${top}L${x - w1 / 2} ${top}Z" fill="#3a1d4f"/>
    ${stripes}
    <rect x="${x - 16}" y="${top - 4}" width="32" height="6" rx="2" fill="#241236"/>
    <rect x="${x - 10}" y="${top - 26}" width="20" height="22" rx="3" fill="#fff0c2"/>
    <circle cx="${x}" cy="${top - 15}" r="34" fill="#ffe2a0" opacity=".35" filter="url(#hb-soft)"/>
    <path d="M${x - 14} ${top - 26}L${x} ${top - 42}L${x + 14} ${top - 26}Z" fill="#241236"/>`;
}

function seagull(x, y, s) {
  return `<path d="M${x - 12 * s} ${y}Q${x - 6 * s} ${y - 7 * s} ${x} ${y}Q${x + 6 * s} ${y - 7 * s} ${x + 12 * s} ${y}"
    fill="none" stroke="#2a1540" stroke-width="${2.4 * s}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function scene() {
  const r = rng(29);

  // Звёзды только в верхней, уже потемневшей трети неба.
  let stars = '';
  for (let i = 0; i < 70; i++) {
    const x = r() * 1200, y = r() * 200 * r();
    stars += `<circle cx="${f(x)}" cy="${f(y + 6)}" r="${f(0.6 + r() * 1.5)}" fill="#fff4e6" opacity="${f(0.25 + r() * 0.6)}"/>`;
  }

  // Солнечная дорожка: короткие штрихи, которые к зрителю становятся шире
  // и реже, а их разброс вбок растёт — так вода «уходит» к горизонту.
  let path = '';
  for (let i = 0; i < 90; i++) {
    const t = r();
    const y = HORIZON + 6 + t * t * 250;
    const spread = 40 + t * 150;
    const x = SUN.x + (r() - 0.5) * 2 * spread * (0.4 + r() * 0.6);
    const w = 10 + t * 70 * r();
    path += `<rect x="${f(x - w / 2)}" y="${f(y)}" width="${f(w)}" height="${f(1.4 + t * 3.2)}" rx="1.5" fill="${r() < 0.3 ? '#fff1c9' : '#ffb56b'}" opacity="${f(0.35 + (1 - t) * 0.55)}"/>`;
  }

  // Волны — длинные светлые чёрточки по всей воде, гуще у горизонта.
  let waves = '';
  for (let i = 0; i < 60; i++) {
    const t = r();
    const y = HORIZON + 10 + t * t * 260;
    const x = r() * 1200, w = 20 + t * 90;
    waves += `<path d="M${f(x)} ${f(y)}q${f(w / 2)} ${f(-3 - t * 3)} ${f(w)} 0" fill="none" stroke="#e79ac0" stroke-width="${f(1 + t * 1.6)}" stroke-linecap="round" opacity="${f(0.12 + t * 0.2)}"/>`;
  }

  // Полосы, вырезанные в нижней половине солнца: у самого горизонта шире.
  let bands = '';
  for (let i = 0; i < 5; i++) {
    const y = SUN.y - 58 + i * 13 + i * i * 1.2;
    bands += `<rect x="${SUN.x - SUN.r - 4}" y="${f(y)}" width="${SUN.r * 2 + 8}" height="${f(2 + i * 1.3)}" fill="black"/>`;
  }

  // Светлячки над камнями переднего плана.
  let flies = '';
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const x = 600 + side * (340 + r() * 240), y = 480 + r() * 150;
    flies += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.6 + r() * 1.8)}" fill="#ffe89a"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(7 + r() * 6)}" fill="#ffd66b" opacity=".18"/>`;
  }

  return `<svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="hb-sky" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#140f3a"/><stop offset=".38" stop-color="#3b2470"/>
        <stop offset=".7" stop-color="#b2437c"/><stop offset=".9" stop-color="#f27b62"/><stop offset="1" stop-color="#ffb27a"/>
      </linearGradient>
      <linearGradient id="hb-sea" x1="0" y1="${HORIZON}" x2="0" y2="675" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#9c3f78"/><stop offset=".25" stop-color="#5a2a6a"/><stop offset="1" stop-color="#170f36"/>
      </linearGradient>
      <radialGradient id="hb-sun" cx=".5" cy=".3" r=".7">
        <stop offset="0" stop-color="#fff6d0"/><stop offset=".5" stop-color="#ffc97a"/><stop offset="1" stop-color="#ff7d5a"/>
      </radialGradient>
      <radialGradient id="hb-halo" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffc58a" stop-opacity=".75"/><stop offset=".45" stop-color="#ff7a7a" stop-opacity=".25"/><stop offset="1" stop-color="#ff7a7a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="hb-beam" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fff1c2" stop-opacity=".75"/><stop offset=".5" stop-color="#ffd9a0" stop-opacity=".18"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="hb-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="hb-front" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0c0822" stop-opacity="0"/><stop offset=".6" stop-color="#0c0822" stop-opacity=".6"/><stop offset="1" stop-color="#0a061c" stop-opacity=".95"/>
      </linearGradient>
      <radialGradient id="hb-vignette" cx=".55" cy=".55" r=".8">
        <stop offset=".55" stop-color="#0a061c" stop-opacity="0"/><stop offset="1" stop-color="#0a061c" stop-opacity=".6"/>
      </radialGradient>
      <mask id="hb-sunmask"><rect width="1200" height="675" fill="white"/>${bands}</mask>
      <mask id="hb-reflmask"><rect x="0" y="${HORIZON}" width="1200" height="240" fill="url(#hb-fade)"/></mask>
      <filter id="hb-soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      <filter id="hb-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
      <!-- Рябь: шум вытянут по горизонтали, как волны, и сдвигает отражение вбок. -->
      <filter id="hb-ripple" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".004 .09" numOctaves="2" seed="4"/>
        <feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="hb-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .92  0 0 0 0 .85  0 0 0 .7 -.28"/>
      </filter>
    </defs>

    <rect width="1200" height="675" fill="url(#hb-sky)"/>
    ${stars}
    <circle cx="${SUN.x}" cy="${SUN.y}" r="${SUN.r * 2.6}" fill="url(#hb-halo)"/>

    <!-- облака: тёмные ленты, подсвеченные снизу -->
    <g filter="url(#hb-soft)" opacity=".9">
      <path d="M-40 250Q200 226 420 244Q520 252 560 262Q360 272 160 268Q40 266 -40 262Z" fill="#6b2e6e"/>
      <path d="M760 214Q960 188 1240 206V222Q1000 232 820 228Z" fill="#5a276a"/>
      <path d="M300 318Q560 300 820 312Q900 318 930 326Q640 334 360 330Z" fill="#c9557a" opacity=".7"/>
    </g>

    <circle cx="${SUN.x}" cy="${SUN.y}" r="${SUN.r + 30}" fill="#ffb27a" opacity=".45" filter="url(#hb-glow)"/>
    <circle cx="${SUN.x}" cy="${SUN.y}" r="${SUN.r}" fill="url(#hb-sun)" mask="url(#hb-sunmask)"/>

    <!-- дальние острова и мыс: холодный фиолетовый, дымка у воды -->
    <path d="M820 ${HORIZON}Q860 380 910 386Q950 366 1000 378Q1060 360 1120 384Q1170 380 1220 392V${HORIZON}Z" fill="#6a2f66"/>
    <path d="M200 ${HORIZON}Q240 392 290 394Q330 382 380 396Q420 398 450 ${HORIZON}Z" fill="#7a3470"/>

    <rect y="${HORIZON}" width="1200" height="${675 - HORIZON}" fill="url(#hb-sea)"/>
    <rect x="0" y="${HORIZON - 1}" width="1200" height="3" fill="#ffc28e" opacity=".55"/>

    <!-- отражения: солнце и корабль, перевёрнутые и пропущенные через рябь -->
    <g mask="url(#hb-reflmask)" filter="url(#hb-ripple)">
      <ellipse cx="${SUN.x}" cy="${HORIZON + 30}" rx="${SUN.r * 0.95}" ry="46" fill="#ffc07a" opacity=".55"/>
      <g transform="translate(${SHIP_X} ${HORIZON + 20}) scale(.86 -.78)" opacity=".75">${ship()}</g>
    </g>
    ${path}
    ${waves}

    <g transform="translate(${SHIP_X} ${HORIZON + 20}) scale(.86)">${ship()}</g>
    ${seagull(470, 206, 1.2)}${seagull(512, 190, 0.9)}${seagull(890, 150, 1)}${seagull(930, 168, 0.75)}

    <!-- утёс с маяком слева, камни справа — рамка кадра -->
    <path d="M-20 675V330Q30 318 70 330Q120 300 170 316Q210 322 236 360Q260 400 300 430Q350 470 360 520Q370 600 330 675Z" fill="#1d0f33"/>
    <path d="M70 330Q120 300 170 316Q210 322 236 360" stroke="#ff9f86" stroke-width="2.5" fill="none" opacity=".45" stroke-linecap="round"/>
    ${lighthouse(150, 318)}
    <path d="M1220 675V470Q1180 452 1140 470Q1090 450 1050 486Q990 520 960 580Q940 630 950 675Z" fill="#1d0f33"/>
    <path d="M1140 470Q1090 450 1050 486" stroke="#ff9f86" stroke-width="2.5" fill="none" opacity=".35" stroke-linecap="round"/>

    <rect width="1200" height="675" fill="url(#hb-vignette)"/>
    <rect y="440" width="1200" height="235" fill="url(#hb-front)"/>
    ${flies}
    <rect width="1200" height="675" filter="url(#hb-grain)" opacity=".5"/>
  </svg>`;
}

let cached = '';
/** Разметка сцены; строится при первом показе и дальше переиспользуется. */
export function harborArt() {
  return cached || (cached = scene());
}
