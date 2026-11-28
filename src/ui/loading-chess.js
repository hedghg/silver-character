/**
 * Арт загрузки «Зазеркалье»: шахматный зал, в глубине которого стоит
 * огромное зеркало в серебряной раме, а по обе стороны доски — короли и
 * ферзи в человеческий рост. Инлайн-SVG, кадр 1200×675 и `slice`, как у
 * арены, бухты и дворца.
 *
 * Язык тот же, что у дворца: без чернильной обводки, сцена держится на
 * градиентах и свете. Единственное светлое пятно кадра — стекло зеркала,
 * пол и фигуры уходят от него в бирюзово-синюю темноту: взгляд садится
 * в середину, и окно, срезавшее края, ничего главного не теряет.
 *
 * Пол — та же слоновая кость и тёмный орех, что в теме арены, но в
 * перспективе. Красного и жёлтого нет и здесь: занавес сливовый, свет
 * зеркала бело-голубой, как стекло у «хрупкого» облика темы.
 */

const HORIZON = 392;
const CX = 600;

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const f = (n) => +n.toFixed(1);

const sparkle = (x, y, r, fill = '#fff', o = 0.9) =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}" opacity="${o}"/>`;

/* Цвета двух сторон: слоновая кость и чёрное дерево, как фигуры в теме. */
const SIDE = {
  white: { fill: '#f1ead8', shade: '#9d9072', hi: '#ffffff', silver: '#cfd6ea' },
  black: { fill: '#2b2430', shade: '#07060b', hi: '#7a6c8c', silver: '#aab4d2' },
};

/* Тела фигур в единицах, где основание на y=0, а вверх — минус. Обводки
   нет; объём — тень на правой половине (клип по x>6) и блик слева. */
const BODY = {
  pawn: {
    h: 71,
    path: 'M-24 0H24V-8Q24 -12 14 -14Q10 -30 8 -40H-8Q-10 -30 -14 -14Q-24 -12 -24 -8Z M-14 -46H14V-39H-14Z',
    head: '<circle cx="0" cy="-58" r="13"/>',
    hi: [-6, -64, 4],
  },
  rook: {
    h: 90,
    path: 'M-26 0H26V-8Q26 -12 16 -14L12 -62H-12L-16 -14Q-26 -12 -26 -8Z M-22 -62H22V-76H-22Z M-22 -90H-9V-76H-22Z M-6.5 -90H6.5V-76H-6.5Z M9 -90H22V-76H9Z',
    head: '',
    hi: [-14, -70, 3.5],
  },
  bishop: {
    h: 99,
    path: 'M-24 0H24V-8Q24 -12 14 -14Q8 -34 6 -48H-6Q-8 -34 -14 -14Q-24 -12 -24 -8Z M-13 -54H13V-47H-13Z',
    head: '<ellipse cx="0" cy="-72" rx="12" ry="18"/><circle cx="0" cy="-94" r="4.5"/>',
    hi: [-5, -78, 3.5],
    slit: 'M3 -82L-5 -70',
  },
  queen: {
    h: 120,
    path: 'M-26 0H26V-8Q26 -12 16 -14Q10 -50 14 -76H-14Q-10 -50 -16 -14Q-26 -12 -26 -8Z M-18 -84H18V-76H-18Z M-20 -84L-22 -108L-11 -96L-6 -114L0 -97L6 -114L11 -96L22 -108L20 -84Z',
    head: '<circle cx="-22" cy="-110" r="4"/><circle cx="-6" cy="-116" r="4"/><circle cx="6" cy="-116" r="4"/><circle cx="22" cy="-110" r="4"/>',
    hi: [-8, -50, 3],
  },
  king: {
    h: 134,
    path: 'M-26 0H26V-8Q26 -12 16 -14Q10 -50 14 -76H-14Q-10 -50 -16 -14Q-26 -12 -26 -8Z M-18 -84H18V-76H-18Z M-16 -84Q-18 -106 0 -110Q18 -106 16 -84Z M-3 -134H3V-110H-3Z M-10 -126H10V-120H-10Z',
    head: '',
    hi: [-8, -50, 3],
  },
};

/* Фигура целиком: тело, тень справа, блик слева, серебряные навершия. */
function body(kind, side) {
  const b = BODY[kind], c = SIDE[side];
  const slit = b.slit ? `<path d="${b.slit}" stroke="${side === 'white' ? c.shade : '#000'}" stroke-width="3" stroke-linecap="round" opacity=".7"/>` : '';
  const rim = `<g fill="${c.fill}"><path d="${b.path}"/>${b.head}</g>`;
  return `${rim}
    <g clip-path="url(#ch-rhalf)" fill="${c.shade}" opacity=".45"><path d="${b.path}"/>${b.head}</g>
    ${slit}
    <ellipse cx="${b.hi[0]}" cy="${b.hi[1]}" rx="${b.hi[2]}" ry="${b.hi[2] * 2.4}" fill="${c.hi}" opacity=".35"/>
    <rect x="-24" y="-5" width="48" height="2.5" rx="1" fill="${c.silver}" opacity=".7"/>`;
}

/* Фигура на полу: (x, base) — середина основания, h — высота в пикселях.
   Внизу тень и бледное отражение в полированной доске. */
function piece(kind, side, x, base, h) {
  const s = h / BODY[kind].h;
  const shape = body(kind, side);
  return `<g transform="translate(${f(x)} ${f(base)}) scale(${f(s)})">
    <ellipse cx="6" cy="2" rx="32" ry="6" fill="#02121a" opacity=".5"/>
    <g transform="scale(1 -.55)" opacity=".16">${shape}</g>
    ${shape}
  </g>`;
}

/* Куски зала в одном кадре: функции возвращают разметку, собирает scene(). */

/* Зеркало: серебряная рама, стекло с отсветом и в нём — бледная
   белая королева, тот самый «другой берег». */
function mirror() {
  const x0 = CX - 130, x1 = CX + 130, ay = 232, R = 130;
  const glass = `M${x0} ${HORIZON}V${ay}A${R} ${R} 0 0 1 ${x1} ${ay}V${HORIZON}Z`;
  const RO = R + 26;
  const frame = `M${CX - RO} ${HORIZON + 6}V${ay}A${RO} ${RO} 0 0 1 ${CX + RO} ${ay}V${HORIZON + 6}Z`;
  return `<g>
    <circle cx="${CX}" cy="${ay - 30}" r="380" fill="url(#ch-glow)"/>
    <path d="${frame}" fill="url(#ch-silver)"/>
    <path d="${frame}" fill="none" stroke="#6b7494" stroke-width="3" opacity=".7"/>
    <path d="${glass}" fill="#4a3328" />
    <path d="${glass}" fill="url(#ch-glass)" stroke="#7a5848" stroke-width="7"/>
    <g clip-path="url(#ch-glassclip)">
      <g transform="translate(${CX} ${HORIZON - 6}) scale(.95)" opacity=".4">${body('queen', 'white')}</g>
      <path d="M${x0 + 14} ${HORIZON}L${x0 + 92} ${ay - 150}H${x0 + 124}L${x0 + 46} ${HORIZON}Z" fill="#fff" opacity=".22"/>
      <path d="M${x0 + 150} ${HORIZON}L${x0 + 228} ${ay - 150}H${x0 + 244}L${x0 + 166} ${HORIZON}Z" fill="#fff" opacity=".14"/>
      <rect x="${x0}" y="${HORIZON - 40}" width="${x1 - x0}" height="46" fill="url(#ch-glassfloor)"/>
    </g>
    <path d="M${CX} ${ay - RO - 8}L${CX + 14} ${ay - RO + 8}L${CX} ${ay - RO + 24}L${CX - 14} ${ay - RO + 8}Z" fill="#f1ead8"/>
    <path d="M${CX} ${ay - RO - 8}L${CX + 14} ${ay - RO + 8}L${CX} ${ay - RO + 24}Z" fill="#cfd6ea"/>
    <path d="${frame}" fill="none" stroke="#fff" stroke-width="2" opacity=".35" transform="translate(-2 -2)"/>
  </g>`;
}

/* Сливовый занавес у края кадра: рамка сцены и тёмный угол для логотипа. */
function curtain(flip) {
  const g = `<path d="M-10 -10H230C196 80 224 170 168 300C146 372 190 450 132 560L-10 580Z" fill="url(#ch-velvet)"/>
    <path d="M60 -10C74 120 40 250 70 400M120 -10C140 120 100 260 124 470M178 -10C186 90 160 190 150 290" fill="none" stroke="#1d0f2a" stroke-width="7" opacity=".5"/>
    <path d="M36 -10C50 120 18 250 46 400M98 -10C116 120 78 260 100 470" fill="none" stroke="#a778c0" stroke-width="3" opacity=".3"/>
    <path d="M-10 -10H230C214 40 216 70 206 100H-10Z" fill="#3a1f4d" opacity=".55"/>
    <path d="M230 -10C196 80 224 170 168 300C146 372 190 450 132 560" fill="none" stroke="#cfd6ea" stroke-width="3" opacity=".45"/>`;
  return flip ? `<g transform="translate(1200 0) scale(-1 1)">${g}</g>` : g;
}

/* Шахматный пол в перспективе: клетки сходятся к точке за зеркалом,
   дальние ряды тонут в дымке. */
function floor() {
  const FT0 = 330, FT1 = 870, FB0 = -900, FB1 = 2100;
  const at = (u, y) => {
    const k = (y - HORIZON) / (675 - HORIZON);
    const top = FT0 + (FT1 - FT0) * u, bot = FB0 + (FB1 - FB0) * u;
    return f(top + (bot - top) * k);
  };
  const N = 12, ROWS = 9;
  const ys = [];
  for (let j = 0; j <= ROWS; j++) ys.push(f(HORIZON + (675 - HORIZON) / (1 + (ROWS - j) * 0.55)));
  let dark = '';
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < N; i++) {
      if ((i + j) % 2) continue;
      const u0 = i / N, u1 = (i + 1) / N, ya = ys[j], yb = ys[j + 1];
      dark += `M${at(u0, ya)} ${ya}L${at(u1, ya)} ${ya}L${at(u1, yb)} ${yb}L${at(u0, yb)} ${yb}Z`;
    }
  }
  return `<path d="M${FT0} ${HORIZON}H${FT1}L${FB1} 675H${FB0}Z" fill="#d9ceb2"/>
    <path d="${dark}" fill="#4a3328"/>
    <path d="M${FT0} ${HORIZON}H${FT1}L${FB1} 675H${FB0}Z" fill="url(#ch-floorlight)"/>
    <rect x="0" y="${HORIZON}" width="1200" height="${ys[0] - HORIZON + 30}" fill="url(#ch-fog)"/>`;
}

function scene() {
  const r = rng(29);

  let dust = '';
  for (let i = 0; i < 46; i++) {
    const x = r() * 1200, y = 20 + r() * 640;
    dust += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + r() * 1.8)}" fill="${r() < 0.5 ? '#dff7ff' : '#cfd6ea'}" opacity="${f(0.25 + r() * 0.5)}"/>`;
  }
  let glints = '';
  for (const [x, y, s] of [[420, 150, 9], [800, 120, 11], [330, 300, 7], [900, 280, 8], [600, 40, 7]]) {
    glints += sparkle(x, y, s, '#e6fbff', 0.9);
  }

  return `<svg viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ch-wall" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#06161d"/><stop offset=".55" stop-color="#0f3743"/><stop offset="1" stop-color="#2c6a77"/>
      </linearGradient>
      <pattern id="ch-diamond" width="64" height="64" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0H64M0 0V64" stroke="#3b8190" stroke-width="2" fill="none"/>
      </pattern>
      <linearGradient id="ch-diamondfade" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/>
      </linearGradient>
      <mask id="ch-diamondmask"><rect width="1200" height="${HORIZON}" fill="url(#ch-diamondfade)"/></mask>
      <radialGradient id="ch-glow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#e6fbff" stop-opacity=".8"/><stop offset=".4" stop-color="#7fd0e0" stop-opacity=".3"/><stop offset="1" stop-color="#4aa8bc" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ch-silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f4f7ff"/><stop offset=".5" stop-color="#b9c2de"/><stop offset="1" stop-color="#7d86a8"/>
      </linearGradient>
      <linearGradient id="ch-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e9fdff"/><stop offset=".45" stop-color="#8fd8e6"/><stop offset="1" stop-color="#2b7a8c"/>
      </linearGradient>
      <linearGradient id="ch-glassfloor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/>
      </linearGradient>
      <linearGradient id="ch-velvet" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2a1538"/><stop offset=".6" stop-color="#4f2c66"/><stop offset="1" stop-color="#6b4086"/>
      </linearGradient>
      <radialGradient id="ch-floorlight" cx=".5" cy="0" r=".7">
        <stop offset="0" stop-color="#e6fbff" stop-opacity=".45"/><stop offset="1" stop-color="#e6fbff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ch-fog" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2c6a77"/><stop offset="1" stop-color="#2c6a77" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="ch-front" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#04141b" stop-opacity="0"/><stop offset=".6" stop-color="#04141b" stop-opacity=".6"/><stop offset="1" stop-color="#030e14" stop-opacity=".95"/>
      </linearGradient>
      <radialGradient id="ch-vignette" cx=".5" cy=".5" r=".8">
        <stop offset=".55" stop-color="#030e14" stop-opacity="0"/><stop offset="1" stop-color="#030e14" stop-opacity=".6"/>
      </radialGradient>
      <clipPath id="ch-rhalf"><rect x="6" y="-140" width="50" height="146"/></clipPath>
      <clipPath id="ch-glassclip"><path d="M${CX - 130} ${HORIZON}V232A130 130 0 0 1 ${CX + 130} 232V${HORIZON}Z"/></clipPath>
      <filter id="ch-glowblur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
      <filter id="ch-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="11" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="0 0 0 0 .85  0 0 0 0 .95  0 0 0 0 1  0 0 0 .6 -.25"/>
      </filter>
    </defs>

    <rect width="1200" height="675" fill="url(#ch-wall)"/>
    <rect width="1200" height="${HORIZON}" fill="url(#ch-diamond)" mask="url(#ch-diamondmask)"/>
    ${glints}

    ${mirror()}

    <rect y="${HORIZON}" width="1200" height="${675 - HORIZON}" fill="#16414c"/>
    ${floor()}

    <!-- дальний план: ладьи у зеркала, пешки и слоны рядом -->
    ${piece('rook', 'white', 410, 436, 74)}${piece('rook', 'black', 790, 436, 74)}
    ${piece('pawn', 'white', 500, 452, 48)}${piece('pawn', 'black', 700, 452, 48)}
    ${piece('bishop', 'black', 330, 478, 106)}${piece('bishop', 'white', 870, 478, 106)}

    <!-- главные: белый король слева, чёрная королева справа -->
    ${piece('king', 'white', 214, 566, 262)}${piece('queen', 'black', 986, 566, 244)}

    <rect width="1200" height="675" fill="url(#ch-vignette)"/>
    <rect y="440" width="1200" height="235" fill="url(#ch-front)"/>
    ${curtain(false)}${curtain(true)}
    ${piece('pawn', 'black', 60, 700, 150)}${piece('pawn', 'white', 1144, 704, 160)}
    <g filter="url(#ch-glowblur)">${dust}</g>
    ${dust}
    <rect width="1200" height="675" filter="url(#ch-grain)" opacity=".4"/>
  </svg>`;
}

let cached = '';
/** Разметка сцены; строится при первом показе и дальше переиспользуется. */
export function chessArt() {
  return cached || (cached = scene());
}
