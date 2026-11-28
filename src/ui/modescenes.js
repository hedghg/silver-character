/**
 * Иллюстрации карточек режимов и большие цветные значки — инлайн-SVG.
 *
 * SVG, а не канвас: сцена — это слои плоских фигур с градиентами, которые
 * браузер сам масштабирует без потери резкости на любом dpr, а карточка
 * меняет размер вместе со сценой (низкая сцена на телефоне). Картинок
 * по-прежнему нет — всё это текст внутри модуля.
 *
 * Каждая сцена — viewBox 400×180 и `slice`: карточка может быть уже или
 * шире, главное держится в середине кадра. id градиентов с префиксом
 * режима — сцены живут в одном документе, и одинаковые id подменяли бы
 * друг друга.
 */

const INK = '#0b1a26';
const svg = (body, vb = '0 0 400 180') =>
  `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

/* детерминированный «шум»: одна и та же сцена каждый раз, без Math.random */
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const sparkle = (x, y, r, fill = '#fff', o = 0.9) =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}" opacity="${o}"/>`;

/* Кристалл — тот же пятиугольник, что в бою (gemShape в modes/gemgrab.js),
   и того же голубого цвета: на карточке узнаётся то, что подбираешь на арене.
   Шестиугольник с тремя гранями читался как кубик. Грани здесь — левая
   светлее, правая темнее, и блик по оси, как у игрового. */
function gem(x, y, s, rot = 0, glow = true) {
  const r = 14;
  const top = `0 ${-r}`, rt = `${r * 0.72} ${-r * 0.25}`, rb = `${r * 0.45} ${r * 0.85}`;
  const lb = `${-r * 0.45} ${r * 0.85}`, lt = `${-r * 0.72} ${-r * 0.25}`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    ${glow ? `<circle r="${r * 1.5}" fill="#8be9ff" opacity=".28"/>` : ''}
    <path d="M${top}L${rt}L${rb}L${lb}L${lt}Z" fill="#5ad4ff"/>
    <path d="M${top}L${lt}L${lb}L0 ${r * 0.85}Z" fill="#8fe6ff"/>
    <path d="M${top}L${rt}L${rb}L0 ${r * 0.85}Z" fill="#2fa8e0"/>
    <path d="M${lt}L${rt}L0 ${r * 0.1}Z" fill="#c6f4ff" opacity=".85"/>
    <path d="M${top}L${rt}L${rb}L${lb}L${lt}Z" fill="none" stroke="${INK}" stroke-width="${3 / s}" stroke-linejoin="round"/>
    <path d="M${-r * 0.3} ${-r * 0.55}L${-r * 0.08} ${-r * 0.8}" stroke="#fff" stroke-width="${2.2 / s}" stroke-linecap="round"/>
  </g>`;
}

function shard(x, base, h, w, lean, c1, c2) {
  const tip = x + lean;
  return `<path d="M${x - w} ${base}L${tip} ${base - h}L${x + w} ${base}Z" fill="${c1}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M${tip} ${base - h}L${x + w} ${base}L${x + w * 0.1} ${base}Z" fill="${c2}"/>`;
}

function bush(x, y, s, c = ['#56c25a', '#3a9c44', '#2a7a34']) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${2.5 / s}">
    <circle cx="-14" cy="0" r="13" fill="${c[1]}"/><circle cx="14" cy="0" r="13" fill="${c[1]}"/>
    <circle cx="0" cy="-9" r="16" fill="${c[0]}"/>
    <path d="M-26 6H26" stroke="none"/>
  </g>
  <g transform="translate(${x} ${y}) scale(${s})"><circle cx="-5" cy="-15" r="4" fill="#9be38f" opacity=".7"/></g>`;
}

function skull(x, y, s, fill = '#f4f1e8') {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${2.2 / s}" stroke-linejoin="round">
    <path d="M-10 2C-12 -12 12 -12 10 2L7 6V10H-7V6Z" fill="${fill}"/>
    <circle cx="-4" cy="-1" r="2.6" fill="${INK}" stroke="none"/><circle cx="4" cy="-1" r="2.6" fill="${INK}" stroke="none"/>
  </g>`;
}

/* ---------------- сцены ---------------- */

function gemsScene() {
  const r = rng(7);
  let floor = '';
  for (let i = 0; i < 18; i++) floor += sparkle(r() * 400, 120 + r() * 60, 1.5 + r() * 2, '#e6d0ff', 0.35 + r() * 0.4);
  return svg(`
    <defs>
      <linearGradient id="gm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b0b3a"/><stop offset="1" stop-color="#4b2185"/></linearGradient>
      <radialGradient id="gm-glow" cx=".5" cy=".62" r=".45"><stop offset="0" stop-color="#e2b8ff" stop-opacity=".95"/><stop offset=".45" stop-color="#a45cff" stop-opacity=".35"/><stop offset="1" stop-color="#a45cff" stop-opacity="0"/></radialGradient>
      <linearGradient id="gm-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a2f95"/><stop offset="1" stop-color="#2c1356"/></linearGradient>
    </defs>
    <rect width="400" height="180" fill="url(#gm-sky)"/>
    <path d="M0 96L34 58L70 84L112 44L160 76L214 36L262 70L310 40L352 72L400 52V180H0Z" fill="#33175f"/>
    <path d="M0 112L50 86L96 104L150 84L200 100L256 82L300 102L352 86L400 104V180H0Z" fill="#40207a"/>
    <path d="M0 128Q200 108 400 128V180H0Z" fill="url(#gm-floor)"/>
    <rect width="400" height="180" fill="url(#gm-glow)"/>
    ${floor}
    <ellipse cx="200" cy="140" rx="64" ry="17" fill="#8a5cc8" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="200" cy="141" rx="50" ry="11" fill="#12062a"/>
    ${gem(200, 58, 1.45, 8)}${gem(168, 92, 1.05, -14)}${gem(234, 86, 1.15, 18)}
    ${sparkle(222, 46, 7)}${sparkle(150, 76, 5)}${sparkle(252, 70, 4)}
    <g>${shard(34, 168, 70, 12, -6, '#6fdcff', '#2a9ad4')}${shard(58, 170, 46, 10, 6, '#9be9ff', '#3ab4e8')}${shard(14, 170, 38, 9, -4, '#4cc6f4', '#1f82bd')}</g>
    <g>${shard(368, 168, 64, 12, 6, '#6fdcff', '#2a9ad4')}${shard(342, 170, 40, 9, -5, '#9be9ff', '#3ab4e8')}${shard(390, 172, 34, 8, 3, '#4cc6f4', '#1f82bd')}</g>
    ${gem(96, 158, .7, 20)}${gem(310, 160, .7, -10)}
  `);
}

function showdownScene() {
  return svg(`
    <defs>
      <linearGradient id="sd-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd3ff"/><stop offset="1" stop-color="#ffe2a6"/></linearGradient>
      <linearGradient id="sd-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2a766"/><stop offset="1" stop-color="#b8743f"/></linearGradient>
      <linearGradient id="sd-gasL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5ee05a" stop-opacity=".85"/><stop offset="1" stop-color="#5ee05a" stop-opacity="0"/></linearGradient>
      <linearGradient id="sd-gasR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#5ee05a" stop-opacity=".85"/><stop offset="1" stop-color="#5ee05a" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="400" height="180" fill="url(#sd-sky)"/>
    <path d="M150 96L160 60H196L204 96Z" fill="#d9855a"/>
    <path d="M226 98L234 70H262L270 98Z" fill="#d9855a"/>
    <path d="M0 30L40 26L52 110H0Z" fill="#c4553a" stroke="${INK}" stroke-width="3"/>
    <path d="M40 26L64 34L74 112L52 110Z" fill="#9c3d2a" stroke="${INK}" stroke-width="3"/>
    <path d="M400 40L352 36L336 112H400Z" fill="#c4553a" stroke="${INK}" stroke-width="3"/>
    <path d="M352 36L330 44L318 114L336 112Z" fill="#9c3d2a" stroke="${INK}" stroke-width="3"/>
    <path d="M0 104Q200 88 400 106V180H0Z" fill="url(#sd-ground)"/>
    <path d="M168 180Q190 130 200 100Q210 130 236 180Z" fill="#f0c283" opacity=".7"/>
    <g transform="translate(200 128)" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M-20 -14L0 -24L20 -14V10L0 20L-20 10Z" fill="#6b4a2e"/>
      <path d="M-20 -14L0 -4L20 -14" fill="none"/><path d="M0 -4V20" fill="none"/>
      <path d="M-4 -18L4 -18L-1 -10L6 -10L-6 2L-2 -7L-8 -7Z" fill="#7dff6a" stroke-width="1.6"/>
    </g>
    ${skull(262, 150, 1.1)}${skull(128, 158, .9)}
    ${bush(40, 150, 1.25)}${bush(92, 168, 1.1)}${bush(12, 176, 1.2)}
    ${bush(330, 156, 1.2)}${bush(378, 142, 1.1)}${bush(300, 176, 1)}
    <rect x="0" y="0" width="90" height="180" fill="url(#sd-gasL)"/>
    <rect x="310" y="0" width="90" height="180" fill="url(#sd-gasR)"/>
    <g fill="#8cff7a" opacity=".45"><circle cx="18" cy="60" r="22"/><circle cx="36" cy="100" r="16"/><circle cx="384" cy="70" r="24"/><circle cx="364" cy="110" r="14"/></g>
  `);
}

function ballScene() {
  const r = rng(3);
  const crowd = ['#ffd23f', '#ef5350', '#3a9ce0', '#ffffff', '#48c85a', '#a05cff'];
  let fans = '';
  for (let row = 0; row < 3; row++) {
    for (let x = 4 + row * 5; x < 400; x += 11) fans += `<circle cx="${x}" cy="${22 + row * 11}" r="4" fill="${crowd[Math.floor(r() * crowd.length)]}"/>`;
  }
  let stripes = '';
  for (let i = 0; i < 8; i++) {
    const x0 = -60 + i * 65, x1 = x0 + 32;
    stripes += `<path d="M${40 + (x0 - 40) * 0.55} 64L${40 + (x1 - 40) * 0.55} 64L${x1} 180L${x0} 180Z" fill="#4fb13c"/>`;
  }
  return svg(`
    <defs>
      <linearGradient id="bl-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fdcff"/><stop offset="1" stop-color="#d9f3ff"/></linearGradient>
      <pattern id="bl-net" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0L8 8M8 0L0 8" stroke="#ffffff" stroke-width="1.2" opacity=".75"/></pattern>
      <radialGradient id="bl-ball" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9d6e2"/></radialGradient>
    </defs>
    <rect width="400" height="180" fill="url(#bl-sky)"/>
    <rect x="0" y="12" width="400" height="44" fill="#2e4a70"/>
    ${fans}
    <rect x="0" y="54" width="400" height="10" fill="#1d3354"/>
    <rect x="0" y="64" width="400" height="116" fill="#5ec44a"/>
    ${stripes}
    <path d="M200 64V180" stroke="#fff" stroke-width="3" opacity=".85"/>
    <ellipse cx="200" cy="118" rx="54" ry="20" fill="none" stroke="#fff" stroke-width="3" opacity=".85"/>
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M18 70H112V132H18Z" fill="url(#bl-net)"/>
      <path d="M18 132V70H112V132" fill="none" stroke="#fff" stroke-width="7"/>
      <path d="M18 132V70H112V132" fill="none"/>
    </g>
    <ellipse cx="306" cy="168" rx="46" ry="8" fill="#000" opacity=".2"/>
    <g transform="translate(306 124)" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <circle r="42" fill="url(#bl-ball)"/>
      <path d="M0 -12L11 -4L7 10H-7L-11 -4Z" fill="#1b2a3a"/>
      <path d="M0 -12V-30M11 -4L28 -10M7 10L18 26M-7 10L-18 26M-11 -4L-28 -10" fill="none" stroke-width="2.4"/>
      <path d="M-8 -41L0 -30L10 -40Z M36 -20L28 -10L40 0Z M-36 -20L-28 -10L-40 0Z M26 32L18 26L10 40Z M-26 32L-18 26L-10 40Z" fill="#1b2a3a" stroke-width="2"/>
    </g>
    ${sparkle(356, 76, 8)}
  `);
}

function hotzoneScene() {
  let heat = '';
  for (let i = 0; i < 5; i++) {
    const x = 150 + i * 25;
    heat += `<path d="M${x} 130Q${x - 8} 110 ${x} 92Q${x + 8} 74 ${x} 56" fill="none" stroke="#ffd06a" stroke-width="3" stroke-linecap="round" opacity="${0.25 + (i % 2) * 0.2}"/>`;
  }
  const crate = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${3 / s}" stroke-linejoin="round">
    <rect x="-16" y="-16" width="32" height="32" rx="3" fill="#b0703f"/><path d="M-16 -16L16 16M16 -16L-16 16" stroke="#7a4726" stroke-width="${4 / s}"/>
    <rect x="-16" y="-16" width="32" height="32" rx="3" fill="none"/></g>`;
  return svg(`
    <defs>
      <linearGradient id="hz-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#40154e"/><stop offset="1" stop-color="#ff7043"/></linearGradient>
      <linearGradient id="hz-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a3a36"/><stop offset="1" stop-color="#4a1f24"/></linearGradient>
      <radialGradient id="hz-zone" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe066" stop-opacity=".95"/><stop offset=".6" stop-color="#ff7a3a" stop-opacity=".7"/><stop offset="1" stop-color="#ff3a3a" stop-opacity=".25"/></radialGradient>
    </defs>
    <rect width="400" height="180" fill="url(#hz-sky)"/>
    <circle cx="320" cy="44" r="22" fill="#ffd27a" opacity=".85"/>
    <path d="M0 82L60 66L120 80L190 62L260 78L330 60L400 76V180H0Z" fill="#2b0f2e" opacity=".8"/>
    <path d="M0 94Q200 80 400 94V180H0Z" fill="url(#hz-ground)"/>
    <g stroke="#2e1114" stroke-width="1.5" opacity=".5"><path d="M0 120H400M0 150H400M60 94L20 180M140 90L120 180M260 90L280 180M340 94L380 180"/></g>
    <ellipse cx="200" cy="132" rx="96" ry="30" fill="url(#hz-zone)"/>
    <ellipse cx="200" cy="132" rx="96" ry="30" fill="none" stroke="#fff4c2" stroke-width="3" stroke-dasharray="10 8"/>
    ${heat}
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M200 132V64" /><path d="M200 64L232 72L200 82Z" fill="#ef5350"/>
    </g>
    ${crate(40, 128, 1.1)}${crate(74, 138, .9)}${crate(360, 130, 1.1)}${crate(330, 146, .85)}
  `);
}

function heistScene() {
  const cactus = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${3 / s}" stroke-linejoin="round" fill="#4fae52">
    <rect x="-7" y="-46" width="14" height="46" rx="7"/><path d="M-7 -24H-16V-36" fill="none" stroke-width="${9 / s}" stroke="${INK}"/><path d="M-7 -24H-16V-36" fill="none" stroke-width="${4 / s}" stroke="#4fae52"/>
    <path d="M7 -18H16V-32" fill="none" stroke-width="${9 / s}" stroke="${INK}"/><path d="M7 -18H16V-32" fill="none" stroke-width="${4 / s}" stroke="#4fae52"/></g>`;
  const bar = (x, y) => `<path d="M${x} ${y}L${x + 22} ${y}L${x + 18} ${y - 8}L${x + 4} ${y - 8}Z" fill="#ffd23f" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
  return svg(`
    <defs>
      <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a65"/><stop offset=".6" stop-color="#ffc57a"/><stop offset="1" stop-color="#ffe7a8"/></linearGradient>
      <linearGradient id="hs-sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3c47c"/><stop offset="1" stop-color="#d9974f"/></linearGradient>
      <linearGradient id="hs-safe" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9c0d6"/><stop offset="1" stop-color="#607b97"/></linearGradient>
    </defs>
    <rect width="400" height="180" fill="url(#hs-sky)"/>
    <circle cx="96" cy="58" r="26" fill="#fff3c4"/>
    <path d="M0 96L20 62H64L78 96Z M250 96L262 70H300L312 96Z M320 98L334 50H382L400 98Z" fill="#d86e4c"/>
    <path d="M0 96Q200 84 400 98V180H0Z" fill="url(#hs-sand)"/>
    <path d="M150 180L188 96H212L250 180Z" fill="#c9844a"/>
    <path d="M200 104V112M200 124V136M200 148V164" stroke="#ffe7a8" stroke-width="4" stroke-linecap="round"/>
    ${cactus(46, 150, 1.1)}${cactus(356, 164, .9)}
    <ellipse cx="282" cy="160" rx="54" ry="9" fill="#000" opacity=".18"/>
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M236 70L316 70L330 82V158H250L236 146Z" fill="#4b6380"/>
      <rect x="236" y="70" width="80" height="76" rx="4" fill="url(#hs-safe)"/>
      <circle cx="276" cy="106" r="22" fill="#d3e0ec"/>
      <circle cx="276" cy="106" r="9" fill="#4b6380"/>
      <path d="M276 84V90M276 122V128M254 106H260M292 106H298" stroke-width="2.4"/>
      <rect x="306" y="96" width="6" height="22" rx="2" fill="#2e4058"/>
    </g>
    ${bar(186, 168)}${bar(206, 168)}${bar(196, 160)}
    ${sparkle(240, 62, 6)}
  `);
}

function promotionScene() {
  /* Шахматная доска уходит к горизонту, на ней пешка у самого края и корона
     на последней клетке: весь режим в одном кадре. */
  let board = '';
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const x = 20 + c * 40, y = 84 + r * 19;
    board += `<rect x="${x}" y="${y}" width="40" height="19" fill="${(r + c) % 2 ? '#c9b78f' : '#f1e6c6'}"/>`;
  }
  const pawn = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="${3 / s}" stroke-linejoin="round" fill="${c}">
    <rect x="-22" y="30" width="44" height="11" rx="5"/>
    <path d="M-17 31Q-11 12 -7 4H7Q11 12 17 31Z"/>
    <rect x="-13" y="-1" width="26" height="8" rx="4"/>
    <circle cx="0" cy="-12" r="11"/></g>`;
  return svg(`
    <defs>
      <linearGradient id="pm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b6f78"/><stop offset="1" stop-color="#6fc6bd"/></linearGradient>
    </defs>
    <rect width="400" height="180" fill="url(#pm-sky)"/>
    <rect x="0" y="80" width="400" height="100" fill="#245560"/>
    ${board}
    <rect x="20" y="84" width="360" height="95" fill="none" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="86" cy="168" rx="30" ry="7" fill="#000" opacity=".22"/>
    ${pawn(86, 126, .95, '#4ec3ff')}
    <ellipse cx="226" cy="108" rx="22" ry="5" fill="#000" opacity=".2"/>
    ${pawn(226, 80, .6, '#ff6a6a')}
    <g transform="translate(320 52)" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M-26 22L-30 -14L-14 2L0 -26L14 2L30 -14L26 22Z" fill="#ffd23f"/>
      <rect x="-26" y="22" width="52" height="9" rx="4" fill="#e5a82e"/>
      <circle cx="-30" cy="-16" r="4" fill="#fff"/><circle cx="0" cy="-28" r="4" fill="#fff"/><circle cx="30" cy="-16" r="4" fill="#fff"/>
    </g>
    ${sparkle(268, 40, 9)}${sparkle(364, 96, 6)}
  `);
}

function knockoutScene() {
  const smoke = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#8a5cc8" opacity=".55"><circle r="22"/><circle cx="20" cy="6" r="16"/><circle cx="-18" cy="8" r="15"/></g>`;
  const banner = (x, c) => `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M${x} 150V58"/><path d="M${x} 60H${x + 30}V96L${x + 15} 88L${x} 96Z" fill="${c}"/></g>`;
  return svg(`
    <defs>
      <linearGradient id="ko-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3f86"/><stop offset=".7" stop-color="#f28a4a"/><stop offset="1" stop-color="#ffc07a"/></linearGradient>
      <linearGradient id="ko-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b8f86"/><stop offset="1" stop-color="#5e544f"/></linearGradient>
      <radialGradient id="ko-spot" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2c8" stop-opacity=".6"/><stop offset="1" stop-color="#fff2c8" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="400" height="180" fill="url(#ko-sky)"/>
    <g fill="#3a3350"><rect x="0" y="54" width="400" height="40"/>
      <path d="M0 54V40H24V54M48 54V40H72V54M96 54V40H120V54M144 54V40H168V54M232 54V40H256V54M280 54V40H304V54M328 54V40H352V54M376 54V40H400V54"/></g>
    <path d="M0 94Q200 84 400 94V180H0Z" fill="url(#ko-ground)"/>
    <g stroke="#463d39" stroke-width="2" opacity=".6"><path d="M0 124H400M0 156H400M80 94L60 180M160 90L150 180M240 90L250 180M320 94L340 180"/></g>
    <ellipse cx="200" cy="134" rx="110" ry="30" fill="url(#ko-spot)"/>
    ${banner(64, '#3a9ce0')}${banner(306, '#ef5350')}
    <g transform="translate(200 108)" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M0 -38L10 -18L32 -24L20 -4L38 8L16 12L18 34L0 20L-18 34L-16 12L-38 8L-20 -4L-32 -24L-10 -18Z" fill="#ffd23f"/>
      <text x="0" y="8" text-anchor="middle" font-family="Russo One, sans-serif" font-size="22" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke">KO</text>
    </g>
    ${smoke(18, 150, 1.4)}${smoke(386, 146, 1.5)}${smoke(-4, 96, 1.1)}${smoke(404, 92, 1)}
  `);
}

export const SCENES = {
  gems: gemsScene(),
  showdown: showdownScene(),
  ball: ballScene(),
  hotzone: hotzoneScene(),
  heist: heistScene(),
  promotion: promotionScene(),
  knockout: knockoutScene(),
};

/* ---------------- большие значки режимов ---------------- */

const icon = (body) => svg(body, '0 0 100 100');

/* Череп Столкновения: высокий купол и отдельная челюсть. Прежний был
   нарисован шире, чем выше, и на карточке читался сплющенным. */
function skullIcon(fill, crossed = false) {
  const eyes = crossed
    ? `<path d="M29 38L41 50M41 38L29 50M59 38L71 50M71 38L59 50" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>`
    : `<ellipse cx="36" cy="45" rx="8" ry="9" fill="${INK}"/><ellipse cx="64" cy="45" rx="8" ry="9" fill="${INK}"/>`;
  return `<path d="M50 8C27 8 14 24 14 44C14 56 20 64 28 68V86Q28 92 34 92H66Q72 92 72 86V68C80 64 86 56 86 44C86 24 73 8 50 8Z" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    ${eyes}
    <path d="M50 56L45 64H55Z" fill="${INK}"/>
    <path d="M40 76V91M50 76V91M60 76V91" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
}

export const MODE_ICONS = {
  gems: icon(`${gem(50, 52, 2.9, 0, false)}${sparkle(80, 20, 9)}`),
  showdown: icon(`
    <circle cx="78" cy="80" r="11" fill="#7dff6a" stroke="${INK}" stroke-width="4"/>
    ${skullIcon('#f4f1e8', true)}`),
  duo: icon(`
    <g transform="translate(-6 -2) scale(.72)">${skullIcon('#dfe9d8')}</g>
    <g transform="translate(34 26) scale(.72)">${skullIcon('#f4f1e8')}</g>`),
  ball: icon(`
    <path d="M8 60Q20 40 34 38" stroke="${INK}" stroke-width="10" stroke-linecap="round" fill="none"/>
    <path d="M8 60Q20 40 34 38" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
    <circle cx="58" cy="52" r="34" fill="#fff" stroke="${INK}" stroke-width="5"/>
    <path d="M58 40L70 49L65 63H51L46 49Z" fill="#1b5f6a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`),
  hotzone: icon(`
    <ellipse cx="50" cy="72" rx="40" ry="16" fill="#ff7a3a" stroke="${INK}" stroke-width="5"/>
    <ellipse cx="50" cy="72" rx="24" ry="9" fill="#ffd23f"/>
    <path d="M50 12C66 30 70 42 62 58C58 66 42 66 38 58C32 46 40 38 44 30C46 40 52 40 52 34C52 26 50 20 50 12Z" fill="#ef5350" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M50 38C56 46 56 54 50 58C44 54 46 46 50 38Z" fill="#ffd23f"/>`),
  heist: icon(`
    <rect x="14" y="16" width="72" height="68" rx="8" fill="#8fa9c4" stroke="${INK}" stroke-width="5"/>
    <circle cx="46" cy="50" r="20" fill="#d3e0ec" stroke="${INK}" stroke-width="5"/>
    <circle cx="46" cy="50" r="7" fill="#4b6380" stroke="${INK}" stroke-width="3"/>
    <rect x="72" y="36" width="7" height="28" rx="3" fill="#2e4058"/>
    <path d="M60 90L86 90L82 80L64 80Z" fill="#ffd23f" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  promotion: icon(`
    <rect x="12" y="78" width="76" height="12" rx="5" fill="#4ec3ff" stroke="${INK}" stroke-width="5"/>
    <path d="M24 78Q32 56 38 44H62Q68 56 76 78Z" fill="#4ec3ff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <rect x="30" y="38" width="40" height="11" rx="5" fill="#4ec3ff" stroke="${INK}" stroke-width="5"/>
    <circle cx="50" cy="24" r="15" fill="#4ec3ff" stroke="${INK}" stroke-width="5"/>
    <path d="M30 14L32 -2L41 6L50 -8L59 6L68 -2L70 14Z" fill="#ffd23f" stroke="${INK}" stroke-width="4" stroke-linejoin="round" transform="translate(0 8)"/>`),
  knockout: icon(`
    <path d="M50 6L60 30L86 22L72 44L94 56L68 60L72 88L50 72L28 88L32 60L6 56L28 44L14 22L40 30Z" fill="#ffd23f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <text x="50" y="62" text-anchor="middle" font-family="Russo One, sans-serif" font-size="30" fill="#fff" stroke="${INK}" stroke-width="6" paint-order="stroke">KO</text>`),
};

/* Сцена одного режима бывает в документе не раз: карточка события на
   главном и она же на экране режимов. Одинаковые id градиентов тогда
   делили бы одно определение, а определение в скрытом экране Chrome
   не рисует — и сцена на виду оставалась бы без заливки. Каждая вставка
   поэтому получает свои id. */
let copies = 0;
export function sceneSvg(id) {
  const n = ++copies;
  return (SCENES[id] || SCENES.gems).replace(/(id="|url\(#)((?:gm|sd|bl|hz|hs|ko|pm)-\w+)/g, `$1$2-${n}`);
}
