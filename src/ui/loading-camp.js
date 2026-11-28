/**
 * Третий арт загрузки — «Привал»: ночь перед боем, бойцы у костра, а на
 * холме за ними темнеет арена, куда им завтра идти. Инлайн-SVG, кадр
 * 1200×675 и `slice`, как у остальных.
 *
 * Герои те же, что в игре, но нарочно не в игровых позах: в бою и на
 * карточках они всегда анфас и с оружием, а здесь сидят, спят, греют руки.
 * Отличие от игровой картинки держится на свете, а не на новой манере
 * рисовать лица (глаза и пропорции — прежние, см. docs/portraits.md):
 *  - фигуры сначала рисуются плоско, потом всё тело разом умножается на
 *    радиальный градиент от костра — ближние тёплые, дальние уходят в синеву;
 *  - контровая кромка со стороны огня строится фильтром из самого силуэта,
 *    а не обводится руками у каждой детали;
 *  - то, что светится само (нимб, искры, глаза в лесу), кладётся поверх
 *    умножения и потому не гаснет вместе с остальным.
 */

const O = '#101a33';
const SW = 2.6;
const FIRE = { x: 605, y: 528 };

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const f = (n) => +n.toFixed(1);

/* Кисти. Обводка тоньше игровой: при свете костра силуэт держит кромка,
   и толстая чернильная линия спорила бы с ней. */
const p = (d, fill, more = '') =>
  `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="${SW}" stroke-linejoin="round"${more}/>`;
const pf = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const el = (cx, cy, rx, ry, fill, stroke = true, more = '') =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${stroke ? ` stroke="${O}" stroke-width="${SW}"` : ''}${more}/>`;
const box = (x, y, w, h, r, fill, stroke = true) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${stroke ? ` stroke="${O}" stroke-width="${SW}"` : ''}/>`;
const ln = (d, color, w) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Руки короткие и согнутые: длинная прямая «трубка» ломала фигуру ещё в портретах.
const arm = (d, color, w = 15) => ln(d, O, w + SW * 2) + ln(d, color, w);

/* Пропорции сидящего. Туловище у пояса ровно в ширину головы, у плеч уже:
   при прежних ±52 тело выходило в полтора раза шире головы и вчетверо
   массивнее ног, и все герои смотрелись толстыми. Ноги теперь той же длины,
   что туловище. */
function torso(w = 34) {
  const a = f(w * 0.55), b = f(w * 0.92), c = f(w * 0.96);
  return `M${-a} 28C${-b} 30 ${-w} 40 ${-w} 54L${-c} 88Q0 94 ${c} 88L${w} 54C${w} 40 ${b} 30 ${a} 28Z`;
}
/* Сидящий анфас: бёдра идут на зрителя и сокращаются в короткий блок под
   туловищем, его два закругления внизу и есть колени; голени уже колен.
   Колени отдельными овалами поверх голеней читались шарами, приставленными
   к ногам. Блок рисуется до туловища — низ туловища ложится на бёдра. */
function lap(hw, fill, y = 78) {
  const k = y + 25;
  return p(`M${-hw} ${y}C${-hw - 2} ${y + 14} ${-hw} ${k - 1} ${-hw + 9} ${k}C${-hw + 17} ${k + 1} -6 ${k - 1} -2 ${k - 4}`
    + `H2C6 ${k - 1} ${hw - 17} ${k + 1} ${hw - 9} ${k}C${hw} ${k - 1} ${hw + 2} ${y + 14} ${hw} ${y}Z`, fill);
}
const legs = (pants, boot, hw = 30) => box(-25, 94, 20, 42, 9, pants) + box(5, 94, 20, 42, 9, pants)
  + el(-16, 138, 15, 8.5, boot) + el(16, 138, 15, 8.5, boot) + lap(hw, pants);
// V-вырез формы — то же пятно цвета бойца на груди, что у бюстов.
const VEE = 'M-12 30L0 41L12 30L15 88H-15Z';

/* Каждый герой — в своих координатах: центр головы в (0, 0), голова того же
   размера, что у бюстов (34×35). `sh` — градиент формы: тень ложится на
   сторону, дальнюю от огня. */

function bran(sh) {
  const col = '#d9503c', dark = '#7a2c22', steel = '#94a7b8', steelD = '#53677e';
  const T = torso(36);
  return `<g>
    ${legs('#3b3440', '#2a2230', 32)}
    ${p(T, dark)}
    ${pf(VEE, col)}
    ${pf(T, `url(#${sh})`)}
    ${box(-54, 26, 24, 24, 9, steel)}${box(30, 26, 24, 24, 9, steel)}
    ${ln('M-48 33H-36M36 33H48', '#dce9ef', 3)}
    <!-- руки скрещены: спит сидя, как положено танку -->
    ${arm('M-32 54Q-6 60 22 70', dark)}${arm('M32 54Q6 60 -22 70', dark)}
    ${el(-24, 70, 9, 9, col)}
    <g transform="rotate(-11 0 26)">
      ${el(0, 5, 34, 35, col)}
      ${el(14, -8, 11, 8, '#f07a66', false)}
      ${el(0, 5, 34, 35, `url(#${sh})`, false)}
      ${ln('M-23 6Q-15 12 -7 6M7 6Q15 12 23 6', O, 3.4)}
      ${el(5, 23, 5, 4.2, '#5b1c16')}
      ${p('M-37 -10C-43 -53 39 -54 37 -10Z', steel)}
      ${box(-40, -16, 80, 11, 4, steelD)}
      ${box(-6, -45, 12, 29, 4, col)}
      ${ln('M22 -34L28 -26', '#dce9ef', 4)}
    </g>
  </g>`;
}

/** Фигурный край коржика — тот же, что в бою и на портрете. */
function scallop(x, y, r) {
  let d = '';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const m = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos(5 * a)), 0.55);
    d += (i ? 'L' : 'M') + f(x + Math.cos(a) * r * m) + ' ' + f(y + Math.sin(a) * r * m);
  }
  return d + 'Z';
}

function korzhik(sh) {
  const col = '#f39a3d', STRIPE = '#c4621c', MUZZLE = '#fff3e2', PINK = '#ffb3bf', NAVY = '#1f3556';
  const T = torso(30);
  const ears = [-1, 1].map((sx) => {
    const b1 = [sx * 8, -22], tip = [sx * 46, -12], b2 = [sx * 29, 2];
    const cx = (b1[0] + tip[0] + b2[0]) / 3, cy = (b1[1] + tip[1] + b2[1]) / 3;
    const inn = (q) => f(cx + (q[0] - cx) * 0.62) + ' ' + f(cy + (q[1] - cy) * 0.62);
    return p(`M${b1}L${tip}L${b2}Z`, col) + pf(`M${inn(b1)}L${inn(tip)}L${inn(b2)}Z`, PINK);
  }).join('');
  const eyes = [-1, 1].map((sx) => {
    const x = sx * 12, y = 4, r = 10.5;
    return el(x, y, r, r, '#fff8eb') + el(x + 2, y + 1, r * 0.7, r * 0.7, '#86cf45', false)
      + el(x + 2.5, y + 1, r * 0.46, r * 0.5, O, false) + el(x - 1.5, y - 2.5, r * 0.2, r * 0.2, '#fff', false);
  }).join('');
  return `<g>
    <!-- хвост обвивает ящик: кот устроился надолго -->
    ${ln('M-24 90C-62 92 -70 58 -52 34', O, 15)}${ln('M-24 90C-62 92 -70 58 -52 34', col, 9)}
    ${el(-52, 34, 5.5, 5.5, STRIPE, false)}
    ${box(-22, 92, 16, 32, 8, col)}${box(6, 92, 16, 32, 8, col)}
    ${el(-14, 125, 11, 6.5, col)}${el(14, 125, 11, 6.5, col)}
    ${ln('M-18 126V131M-10 126V131M10 126V131M18 126V131', O, 1.8)}
    ${lap(27, col, 74)}
    ${p(T, 'url(#cp-vest)')}
    ${pf(T, `url(#${sh})`)}
    ${p('M-17 26L0 42L17 26L25 36L0 56L-25 36Z', NAVY)}
    ${ln('M-21 34L0 50L21 34', '#f7f7f2', 1.8)}
    ${arm('M-26 40Q-36 58 -24 74', col, 13)}${el(-23, 76, 8.5, 7.5, col)}
    <!-- прутик с коржиком над огнём: жарит свой же снаряд -->
    ${ln('M34 68L96 16', O, 7)}${ln('M34 68L96 16', '#8a5a33', 4)}
    ${p(scallop(100, 12, 12), '#e39a3f')}${pf(scallop(100, 12, 9.4), '#f2b75a')}
    ${el(98, 14, 1.3, 1.3, '#b8692a', false)}${el(103, 8, 1.3, 1.3, '#b8692a', false)}
    ${arm('M26 40Q42 52 36 66', col, 13)}${el(36, 68, 8.5, 7.5, col)}
    ${ears}
    ${el(0, 6, 30, 31, col)}
    ${el(12, -8, 10, 7, '#ffc070', false)}
    ${el(0, 6, 30, 31, `url(#${sh})`, false)}
    ${ln('M-7 -21L-5 -13M0 -21V-13M7 -21L5 -13', STRIPE, 2.6)}
    ${ln('M-29 5H-22M-29 11H-22M29 5H22M29 11H22', STRIPE, 3)}
    ${eyes}
    ${el(-6.5, 21, 8, 6.5, MUZZLE, false)}${el(6.5, 21, 8, 6.5, MUZZLE, false)}
    ${pf('M-4 14H4L0 19Z', '#ff8fa3')}
    ${ln('M-4 23Q0 26 4 23', O, 1.8)}
    ${ln('M-13 19L-37 15M-13 23L-36 26M13 19L37 15M13 23L36 26', O, 1.5)}
    <g transform="translate(-2 -24) rotate(7) scale(.9)">
      ${p('M14 -2H20L34 24L29 20L26 26Z', NAVY)}${p('M22 -2H28L46 18L41 15L38 21Z', NAVY)}
      ${box(-28, -5, 56, 12, 5, NAVY)}
      ${[-18, -9, 0, 9, 18].map((x) => el(x, 1, 1.8, 1.8, '#ffd23f', false)).join('')}
      ${el(0, -12, 36, 12, '#f7f7f2')}${el(4, -10, 18, 5, '#dfe4e8', false)}
    </g>
  </g>`;
}

function volt(sh) {
  const col = '#ffb43a', dark = '#7a561c', pants = '#2f4058';
  const T = torso(34);
  const lenses = [-16, 16].map((x) => el(x, 3, 15, 14, '#d8eef7')
    + el(x - 3, 5, 7, 8, '#4385a5', false)
    // в стёклах отражается костёр — так видно, куда он смотрит, без зрачков
    + ln(`M${x - 11} 7Q${x - 8} 13 ${x - 2} 14`, '#ffb45a', 3)
    + ln(`M${x + 5} -3L${x + 9} -7`, '#fff', 3)).join('');
  return `<g>
    <!-- конденсатор за спиной, со стороны от огня -->
    ${box(22, 26, 28, 56, 7, '#293d52')}${box(29, 40, 14, 28, 3, '#76ecff', false)}${box(30, 18, 12, 11, 3, '#fff36b')}
    ${legs(pants, '#3a2f36')}
    ${p(T, dark)}
    ${pf(VEE, col)}
    ${pf(T, `url(#${sh})`)}
    <!-- кружка в обеих руках: греется -->
    ${arm('M-30 42Q-32 62 -14 68', dark, 13)}${arm('M30 42Q32 62 14 68', dark, 13)}
    ${box(-12, 48, 24, 28, 4, '#e8eef5')}
    ${el(0, 50, 9, 2.4, '#6b3a1e', false)}
    ${ln('M-8 58H8', '#9fc3de', 3)}
    ${el(-14, 66, 8.5, 8.5, col)}${el(14, 66, 8.5, 8.5, col)}
    ${el(0, 5, 34, 35, col)}
    ${el(-14, -9, 12, 9, '#ffd27a', false)}
    ${el(0, 5, 34, 35, `url(#${sh})`, false)}
    ${ln('M-34 3H34', '#694d38', 9)}
    ${lenses}
    ${ln('M-9 23Q-1 29 9 22', O, 3)}
    ${p('M-34 -15C-39 -52 30 -53 34 -17Z', dark)}
    ${p('M37 -17L-25 -20L-48 -9L-1 -8Z', col)}
    ${pf('M2 -39L12 -25L4 -25L7 -16L-9 -31L-1 -31Z', '#fff1b8')}
  </g>`;
}

function auris(sh) {
  const col = '#7ee06a', robe = '#f4f1e3', robeD = '#ddd8c2';
  const T = torso(32);
  return `<g>
    <!-- рюкзак паломника снят и стоит рядом: за спиной он читался спинкой
         кресла. Без клапана и лямок стоящий на земле читался бочонком. -->
    ${arm('M47 64C34 72 36 98 48 104', '#5a3b22', 5)}${arm('M83 64C96 72 94 98 82 104', '#5a3b22', 5)}
    ${p('M58 58Q65 46 72 58', 'none')}
    ${box(44, 58, 42, 52, 12, '#8a6440')}
    ${box(52, 88, 26, 15, 5, '#7a5636')}
    ${p('M44 70Q44 57 56 56H74Q86 57 86 70V78Q65 88 44 78Z', '#6b4a2f')}
    ${box(61, 78, 8, 9, 2, '#ffd23f')}
    ${ln('M65 69V78', '#4a321e', 3)}
    ${p(T, robe)}
    ${ln('M-12 30L0 42L12 30', '#c9c2a6', 2.5)}
    ${pf(T, `url(#${sh})`)}
    <!-- сидит по-турецки прямо на земле: колени чуть шире плеч, не шире -->
    ${p('M-50 110Q-56 86 -30 80H30Q56 86 50 110Q0 120 -50 110Z', robeD)}
    ${ln('M-20 100Q0 106 20 100', '#b9b196', 2.4)}
    ${p('M-30 46Q-28 66 -10 68L-8 58Q-20 56 -20 42Z', robeD)}
    ${p('M30 46Q28 66 10 68L8 58Q20 56 20 42Z', robeD)}
    ${el(-6, 62, 8, 8, col)}${el(6, 62, 8, 8, col)}
    ${el(0, 5, 34, 35, col)}
    ${el(-14, -9, 12, 9, '#a8f294', false)}
    ${el(0, 5, 34, 35, `url(#${sh})`, false)}
    ${ln('M-21 7Q-14 -1 -7 7M7 7Q14 -1 21 7', O, 3.4)}
    ${el(-22, 17, 6, 4, 'rgba(255,120,140,.5)', false)}${el(22, 17, 6, 4, 'rgba(255,120,140,.5)', false)}
    ${ln('M-8 23Q0 29 8 23', O, 3)}
  </g>`;
}

function moroz(sh) {
  const col = '#4aa8ff', dark = '#24517a', light = '#5dd2ff';
  const T = torso(32);
  return `<g>
    ${p('M-26 28L-42 124Q0 132 42 124L26 28Z', dark)}
    ${legs('#1c3354', '#16233a', 29)}
    ${p(T, dark)}
    ${pf(VEE, col)}
    ${ln('M0 50V68M-8 55L8 63M8 55L-8 63', '#a9eaff', 2.4)}
    ${pf(T, `url(#${sh})`)}
    ${arm('M-30 42Q-36 62 -22 74', dark, 13)}${el(-22, 76, 8.5, 8.5, col)}
    <!-- лепит снежок: единственный, кому у костра жарко -->
    ${arm('M30 42Q42 58 30 70', dark, 13)}${el(34, 58, 10, 10, '#f4fbff')}${el(30, 70, 8.5, 8.5, col)}
    ${el(0, 5, 34, 35, col)}
    ${el(13, -9, 12, 9, '#8fdcff', false)}
    ${el(0, 5, 34, 35, `url(#${sh})`, false)}
    ${el(0, 4, 20, 19, '#f3fbff')}${el(-5, 5, 10, 12, '#2476c3', false)}${el(-8, 0, 4, 4, '#fff', false)}
    ${ln('M-6 25Q0 28 6 25', O, 3)}
    ${p('M-31 -22L-4 -59L30 -22Z', light)}
    ${pf('M-4 -59L8 -23L30 -22Z', col)}
    ${box(-35, -24, 70, 10, 4, dark)}
    ${el(-6, -34, 4, 4, '#e5faff', false)}
  </g>`;
}

/* Где сидит каждый: центр головы в кадре и масштаб. Сиденья (бревно,
   ящик, камень) рисуются в кадре отдельно — ноги свисают перед ними. */
const SEAT = {
  bran: { x: 298, y: 390, s: 1.5 },
  korzhik: { x: 472, y: 424, s: 1.3 },
  volt: { x: 752, y: 402, s: 1.4 },
  auris: { x: 912, y: 372, s: 1.22 },
  moroz: { x: 1072, y: 386, s: 1.02 },
};
const at = (k, body) => `<g transform="translate(${SEAT[k].x} ${SEAT[k].y}) scale(${SEAT[k].s})">${body}</g>`;
const toWorld = (k, x, y) => [f(SEAT[k].x + x * SEAT[k].s), f(SEAT[k].y + y * SEAT[k].s)];

function pine(x, base, h, color) {
  const w = h * 0.42;
  let d = '';
  for (let i = 0; i < 3; i++) {
    const top = base - h + i * h * 0.24, bot = base - h * 0.42 + i * h * 0.21, ww = w * (0.55 + i * 0.25);
    d += `M${f(x)} ${f(top)}L${f(x + ww)} ${f(bot)}H${f(x - ww)}Z`;
  }
  return pf(d + `M${f(x - 5)} ${f(base - h * 0.1)}h10V${base}h-10Z`, color);
}

/* Созвездие в виде восьмиконечной звезды — той же, что на эмблеме игры
   в лобби и на поле арены: зритель узнаёт её не сразу, и это нарочно. */
function constellation(cx, cy, R) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 8, r = i % 2 ? R * 0.46 : R;
    pts.push([f(cx + Math.cos(a) * r), f(cy + Math.sin(a) * r)]);
  }
  const outline = 'M' + pts.map((q) => q.join(' ')).join('L') + 'Z';
  return `<g>
    <path d="${outline}" fill="none" stroke="#9fd8ff" stroke-width="1.1" stroke-dasharray="3 5" opacity=".35"/>
    ${pts.filter((_, i) => i % 2 === 0).map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1.8 : 2.6}" fill="#e6f7ff"/><circle cx="${x}" cy="${y}" r="7" fill="#9fd8ff" opacity=".18"/>`).join('')}
  </g>`;
}

/* Свечение огня кладётся уже поверх героев (screen), дым — клубами, которые
   растут и тают, уходя вправо: одна толстая линия читалась шлангом. */
function glowAndSmoke() {
  let s = `<circle cx="${FIRE.x}" cy="${FIRE.y - 40}" r="360" fill="url(#cp-glow)" style="mix-blend-mode:screen"/>`;
  s += '<g filter="url(#cp-soft)" fill="#c9d8f0">';
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    s += `<circle cx="${f(FIRE.x + 4 + t * t * 110)}" cy="${f(392 - t * 190)}" r="${f(12 + t * 26)}" opacity="${f(0.2 - t * 0.14)}"/>`;
  }
  return s + '</g>';
}

function scene() {
  const r = rng(2718);

  let stars = '';
  for (let i = 0; i < 150; i++) {
    const x = f(r() * 1200), y = f(r() * 380), s = f(0.5 + r() * 1.4);
    stars += `<circle cx="${x}" cy="${y}" r="${s}" fill="#e6f4ff" opacity="${f(0.35 + r() * 0.6)}"/>`;
  }

  let sparks = '';
  for (let i = 0; i < 34; i++) {
    const t = r();
    const x = f(FIRE.x + (r() - 0.5) * 70 * (1 + t * 2.4) + t * 40);
    const y = f(FIRE.y - 90 - t * 300);
    const s = f(0.9 + r() * 2.1 * (1 - t * 0.6));
    sparks += `<circle cx="${x}" cy="${y}" r="${s}" fill="${r() < 0.5 ? '#ffd27a' : '#ff9a4a'}" opacity="${f(1 - t * 0.8)}"/>`;
  }

  let snow = '';
  for (let i = 0; i < 12; i++) {
    const x = f(1010 + r() * 140), y = f(300 + r() * 150), s = f(1.2 + r() * 1.8);
    snow += `<circle cx="${x}" cy="${y}" r="${s}" fill="#eaf8ff" opacity="${f(0.5 + r() * 0.5)}"/>`;
  }

  // камни кострища: дальняя половина кольца за огнём, ближняя перед ним
  const stones = (front) => {
    let s = '';
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (i / 10);
      const x = f(FIRE.x + Math.cos(a) * 66), y = f(FIRE.y + 6 + Math.sin(a) * (front ? 15 : -12));
      s += el(x, y, 13, 8, front ? '#6a6f86' : '#4a5270') + el(f(x - 2), f(y - 3), 7, 2.6, front ? '#ffc58a' : '#8b7f95', false, ' opacity=".7"');
    }
    return s;
  };

  const [haloX, haloY] = toWorld('auris', 0, -47);
  const [capX, capY] = toWorld('volt', 36, 54);
  const [mugX, mugY] = toWorld('volt', 0, 46);
  const [zX, zY] = toWorld('bran', 34, -56);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="cp-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#050d2b"/><stop offset=".42" stop-color="#0b2462"/>
      <stop offset=".62" stop-color="#1a4f9a"/><stop offset=".72" stop-color="#2f7fc4"/>
    </linearGradient>
    <radialGradient id="cp-moonglow"><stop offset="0" stop-color="#bfe9ff" stop-opacity=".45"/><stop offset="1" stop-color="#bfe9ff" stop-opacity="0"/></radialGradient>
    <linearGradient id="cp-ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#153a78"/><stop offset="1" stop-color="#0a1f4c"/>
    </linearGradient>
    <radialGradient id="cp-lit" gradientUnits="userSpaceOnUse" cx="${FIRE.x}" cy="${FIRE.y + 10}" r="420" gradientTransform="translate(0 ${f(FIRE.y * 0.62)}) scale(1 .38)">
      <stop offset="0" stop-color="#ffb060" stop-opacity=".75"/><stop offset=".45" stop-color="#ff8a4a" stop-opacity=".22"/><stop offset="1" stop-color="#ff8a4a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="cp-glow" gradientUnits="userSpaceOnUse" cx="${FIRE.x}" cy="${FIRE.y - 50}" r="360">
      <stop offset="0" stop-color="#ffb45a" stop-opacity=".55"/><stop offset=".4" stop-color="#ff8a3a" stop-opacity=".16"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/>
    </radialGradient>
    <!-- свет костра на телах: у огня тёплый белый (цвета почти не меняются),
         к краям кадра синяя ночь -->
    <radialGradient id="cp-night" gradientUnits="userSpaceOnUse" cx="${FIRE.x}" cy="${FIRE.y - 40}" r="560">
      <stop offset="0" stop-color="#fff2de"/><stop offset=".34" stop-color="#f6dfcc"/>
      <stop offset=".62" stop-color="#9d9cc8"/><stop offset="1" stop-color="#3a4886"/>
    </radialGradient>
    <linearGradient id="cp-shL" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${O}" stop-opacity=".42"/><stop offset=".55" stop-color="${O}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cp-shR" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="${O}" stop-opacity=".42"/><stop offset=".55" stop-color="${O}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="cp-halo"><stop offset="0" stop-color="#fff3b0" stop-opacity=".7"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient>
    <radialGradient id="cp-cyan"><stop offset="0" stop-color="#76ecff" stop-opacity=".7"/><stop offset="1" stop-color="#76ecff" stop-opacity="0"/></radialGradient>
    <radialGradient id="cp-violet"><stop offset="0" stop-color="#b68cff" stop-opacity=".55"/><stop offset="1" stop-color="#b68cff" stop-opacity="0"/></radialGradient>
    <radialGradient id="cp-vig" cx=".5" cy=".55" r=".75">
      <stop offset=".55" stop-color="#020716" stop-opacity="0"/><stop offset="1" stop-color="#020716" stop-opacity=".7"/>
    </radialGradient>
    <linearGradient id="cp-front" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#040b24" stop-opacity="0"/><stop offset="1" stop-color="#040b24" stop-opacity=".85"/>
    </linearGradient>
    <pattern id="cp-vest" width="10" height="10" patternUnits="userSpaceOnUse">
      <rect width="10" height="10" fill="#f7f7f2"/><rect y="5" width="10" height="5" fill="#27476b"/>
    </pattern>
    <!-- кромка света: силуэт минус он же, сдвинутый от источника, — остаётся
         тонкий серп на освещённой стороне; его заливаем цветом огня -->
    <filter id="cp-rimR" x="-5%" y="-5%" width="110%" height="110%">
      <feOffset in="SourceAlpha" dx="-5" dy="-3" result="s"/>
      <feComposite in="SourceAlpha" in2="s" operator="out" result="e"/>
      <feGaussianBlur in="e" stdDeviation="1" result="b"/>
      <feFlood flood-color="#ffc07a"/><feComposite in2="b" operator="in" result="rim"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="rim"/></feMerge>
    </filter>
    <filter id="cp-rimL" x="-5%" y="-5%" width="110%" height="110%">
      <feOffset in="SourceAlpha" dx="5" dy="-3" result="s"/>
      <feComposite in="SourceAlpha" in2="s" operator="out" result="e"/>
      <feGaussianBlur in="e" stdDeviation="1" result="b"/>
      <feFlood flood-color="#ffc07a"/><feComposite in2="b" operator="in" result="rim"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="rim"/></feMerge>
    </filter>
    <!-- Мороз сидит дальше всех, и его обводит не костёр, а луна сверху справа -->
    <filter id="cp-rimMoon" x="-5%" y="-5%" width="110%" height="110%">
      <feOffset in="SourceAlpha" dx="-4" dy="4" result="s"/>
      <feComposite in="SourceAlpha" in2="s" operator="out" result="e"/>
      <feGaussianBlur in="e" stdDeviation="1" result="b"/>
      <feFlood flood-color="#bfe6ff"/><feComposite in2="b" operator="in" result="rim"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="rim"/></feMerge>
    </filter>
    <filter id="cp-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="cp-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
    <g id="cp-left">${at('bran', bran('cp-shL'))}${at('korzhik', korzhik('cp-shL'))}</g>
    <g id="cp-right">${at('auris', auris('cp-shR'))}${at('volt', volt('cp-shR'))}</g>
    <g id="cp-far">${at('moroz', moroz('cp-shL'))}</g>
    <mask id="cp-figs" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="675" style="mask-type:alpha">
      <use href="#cp-far"/><use href="#cp-right"/><use href="#cp-left"/>
    </mask>
  </defs>

  <rect width="1200" height="675" fill="url(#cp-sky)"/>
  ${stars}
  ${constellation(800, 106, 58)}
  <circle cx="1046" cy="118" r="120" fill="url(#cp-moonglow)"/>
  <circle cx="1046" cy="118" r="36" fill="#eaf7ff"/>
  <circle cx="1034" cy="108" r="7" fill="#cfe6f7"/><circle cx="1056" cy="130" r="5" fill="#cfe6f7"/><circle cx="1060" cy="104" r="3.5" fill="#cfe6f7"/>

  <!-- дальний холм с ареной: башни синих и красных, огоньки на стене -->
  <path d="M300 420C380 372 470 352 600 350C730 352 820 372 900 420Z" fill="#0f2d66"/>
  <g fill="#0b2352">
    <rect x="486" y="322" width="228" height="32"/>
    <path d="M478 356V296h8v-8h8v8h8v-8h8v8h8v60Z"/>
    <path d="M690 356V296h8v-8h8v8h8v-8h8v8h8v60Z"/>
    ${[510, 534, 558, 582, 606, 630, 654, 678].map((x) => `<rect x="${x}" y="314" width="12" height="9"/>`).join('')}
  </g>
  <path d="M498 290V264" stroke="#0b2352" stroke-width="3"/><path d="M499 264L520 270L499 277Z" fill="#3a9ce0"/>
  <path d="M710 290V264" stroke="#0b2352" stroke-width="3"/><path d="M711 264L732 270L711 277Z" fill="#ef5350"/>
  ${[530, 600, 670].map((x) => `<circle cx="${x}" cy="336" r="2.4" fill="#ffcf7a"/><circle cx="${x}" cy="336" r="8" fill="#ffcf7a" opacity=".2"/>`).join('')}

  <path d="M0 410C140 382 260 396 380 414C470 426 520 420 600 416C700 412 760 424 860 416C980 404 1080 388 1200 402V500H0Z" fill="#0c2658"/>
  ${pine(40, 470, 230, '#081a40')}${pine(118, 462, 180, '#0a1e48')}${pine(-10, 480, 170, '#07163a')}
  ${pine(1188, 470, 220, '#081a40')}${pine(1120, 452, 150, '#0a1e48')}

  <!-- палатка лагеря, изнутри светится -->
  <path d="M112 474L180 380L252 474Z" fill="#2a5fa8" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M180 380L262 392L292 470L252 474Z" fill="#1c437f" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M160 474Q176 430 180 398Q188 440 206 474Z" fill="#ffb25c"/>
  <path d="M180 398Q188 440 206 474H194Q186 440 180 398Z" fill="#ff8a4a" opacity=".6"/>
  <path d="M112 474L80 486M252 474L276 486M180 380L150 350" stroke="#9fb7d6" stroke-width="1.4" opacity=".5"/>
  <path d="M70 486V356" stroke="#3a2b25" stroke-width="4" stroke-linecap="round"/>
  <path d="M72 358Q96 360 116 370Q96 378 72 380Z" fill="#3fbef0" stroke="${O}" stroke-width="2"/>

  <!-- в лесу за палаткой кто-то есть: Сайлас не садится к огню -->
  <path d="M4 436C0 390 20 364 44 364C68 364 88 390 84 436Z" fill="#1f1648"/>
  <path d="M10 404C14 380 28 368 44 366C62 368 76 380 80 400" fill="none" stroke="#6f68b0" stroke-width="2" opacity=".55"/>

  <path d="M0 464C200 444 420 438 600 440C800 438 1000 446 1200 462V675H0Z" fill="url(#cp-ground)"/>
  <rect width="1200" height="675" fill="url(#cp-lit)"/>

  <!-- сиденья: бревно Брана, ящик Коржика, бревно Вольта, камень Мороза -->
  ${box(212, 530, 172, 34, 16, '#5a3a24')}${ln('M230 540H340M240 552H330', '#442a1a', 2)}
  ${el(382, 547, 10, 17, '#d8a066')}${el(382, 547, 5, 9, '#a8703f', false)}
  ${box(424, 544, 98, 62, 6, '#b07a48')}${ln('M428 564H518M428 586H518', '#7c5230', 3)}${ln('M430 548L516 602', '#8a5a33', 5)}
  ${box(664, 530, 164, 34, 16, '#5a3a24')}${ln('M690 540H800M700 552H790', '#442a1a', 2)}
  ${el(666, 547, 10, 17, '#d8a066')}${el(666, 547, 5, 9, '#a8703f', false)}
  ${p('M1010 524Q1004 496 1036 488Q1072 480 1108 490Q1134 500 1128 526Z', '#4d5a7a')}
  ${pf('M1018 500Q1040 484 1074 484Q1104 486 1120 500Q1090 494 1060 496Q1034 496 1018 500Z', '#eaf6ff')}
  <!-- снеговик Мороза -->
  ${el(1160, 510, 24, 20, '#e6f3ff')}${el(1160, 478, 16, 15, '#eef8ff')}
  ${el(1154, 474, 2.2, 2.2, O, false)}${el(1165, 474, 2.2, 2.2, O, false)}
  ${pf('M1159 479L1146 482L1159 484Z', '#ff8a3a')}
  ${ln('M1140 502L1120 490M1180 502L1196 488', '#5a3a24', 2.5)}

  <!-- костёр рисуется раньше героев: прутик Коржика тянется поверх пламени -->
  ${stones(false)}
  <path d="M556 540L656 512M556 512L656 540" stroke="${O}" stroke-width="18" stroke-linecap="round"/>
  <path d="M556 540L656 512M556 512L656 540" stroke="#6b4226" stroke-width="13" stroke-linecap="round"/>
  <path d="M556 532C540 500 560 470 572 452C570 474 584 480 590 470C584 440 600 418 606 398C612 430 636 440 630 470C640 462 648 450 646 436C664 460 668 500 654 532Z" fill="#ff6a2a"/>
  <path d="M569 532C560 506 574 486 582 474C584 490 594 492 598 484C596 462 606 446 610 432C616 458 632 470 628 494C636 490 640 482 640 474C650 494 650 514 642 532Z" fill="#ffa53a"/>
  <path d="M583 532C578 512 590 498 596 490C598 502 606 502 608 494C612 506 622 512 624 532Z" fill="#ffe07a"/>
  ${el(604, 528, 26, 6, '#fff4c0', false)}
  ${stones(true)}

  <use href="#cp-far" filter="url(#cp-rimMoon)"/>
  <use href="#cp-right" filter="url(#cp-rimL)"/>
  <use href="#cp-left" filter="url(#cp-rimR)"/>
  <rect width="1200" height="675" fill="url(#cp-night)" mask="url(#cp-figs)" style="mix-blend-mode:multiply"/>

  ${glowAndSmoke()}
  ${sparks}

  <!-- то, что светится само, — поверх ночного умножения -->
  <ellipse cx="${haloX}" cy="${haloY}" rx="70" ry="34" fill="url(#cp-halo)" filter="url(#cp-soft)"/>
  <ellipse cx="${haloX}" cy="${haloY}" rx="${f(29 * SEAT.auris.s)}" ry="${f(8 * SEAT.auris.s)}" fill="none" stroke="${O}" stroke-width="10"/>
  <ellipse cx="${haloX}" cy="${haloY}" rx="${f(29 * SEAT.auris.s)}" ry="${f(8 * SEAT.auris.s)}" fill="none" stroke="#ffe187" stroke-width="5.5"/>
  <circle cx="${capX}" cy="${capY}" r="34" fill="url(#cp-cyan)"/>
  <path d="M${capX - 6} ${capY - 34}l7 -9l-2 7l7 -8" fill="none" stroke="#e6fdff" stroke-width="2" stroke-linecap="round"/>
  <g fill="none" stroke="#eaf4ff" stroke-width="2.4" stroke-linecap="round" opacity=".45">
    <path d="M${mugX - 4} ${mugY - 8}c-6 -10 6 -14 0 -26M${mugX + 7} ${mugY - 8}c-5 -8 5 -12 0 -20"/>
  </g>
  <g font-family="'Russo One', sans-serif" fill="#bfe6ff" stroke="${O}" stroke-width="3" paint-order="stroke">
    <text x="${zX}" y="${zY}" font-size="26">Z</text>
    <text x="${zX + 22}" y="${zY - 24}" font-size="19">z</text>
    <text x="${zX + 38}" y="${zY - 44}" font-size="14">z</text>
  </g>
  <circle cx="43" cy="396" r="30" fill="url(#cp-violet)"/>
  <path d="M26 394l12 3l-2 5l-11 -3ZM62 394l-12 3l2 5l11 -3Z" fill="#f2ecff"/>
  ${snow}

  <path d="M0 675V618C60 606 90 628 150 612C210 598 260 624 300 616L320 675ZM880 675L900 620C950 606 1010 630 1060 612C1110 598 1160 616 1200 606V675Z" fill="#061433"/>
  <rect y="420" width="1200" height="255" fill="url(#cp-front)"/>
  <rect width="1200" height="675" fill="url(#cp-vig)"/>
</svg>`;
}

let cached = '';
export function campArt() {
  return cached || (cached = scene());
}
