/**
 * Логотип игры и гранёная звезда, из которой он собран, — инлайн-SVG.
 *
 * Звезда та же, что висит над полем на экране загрузки: знак и сцена
 * говорят одним предметом. Надпись — Russo One из упакованных шрифтов,
 * в две строки, с тёмной «толщиной» под буквами: плоская надпись с одной
 * обводкой терялась на пёстром небе.
 */

const INK = '#0b1a26';

/* Гранёная пятилучевая звезда с центром в (0, 0), как кристалл в бою.
   Каждый луч разрезан по оси — левая грань светлая, правая темнее, — и
   звезда читается объёмной, а не плоской наклейкой. Бликов-чёрточек нет:
   белый штрих поверх граней читался царапиной, а не отблеском. */
export function facetStar(r, stroke) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.44 : r;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let facets = '';
  for (let i = 0; i < 10; i += 2) {
    const tip = pts[i], left = pts[(i + 9) % 10], right = pts[i + 1];
    facets += `<path d="M0 0L${p(left)}L${p(tip)}Z" fill="#c4f5ff"/><path d="M0 0L${p(tip)}L${p(right)}Z" fill="#3cbcef"/>`;
  }
  const outline = pts.map((pt, i) => `${i ? 'L' : 'M'}${p(pt)}`).join('') + 'Z';
  return `${facets}<path d="${outline}" fill="none" stroke="${INK}" stroke-width="${stroke}" stroke-linejoin="round"/>`;
}

/* Слово в три слоя: тёмная толщина со сдвигом вниз, обводка, заливка.
   textLength держит ширину слова, даже если шрифт подменится запасным. */
function word(text, x, y, len, fill) {
  const attrs = `x="${x}" textLength="${len}" lengthAdjust="spacingAndGlyphs" font-family="Russo One, sans-serif" font-size="70" stroke-linejoin="round" paint-order="stroke"`;
  return `<text ${attrs} y="${y + 9}" fill="#0a3a74" stroke="${INK}" stroke-width="12">${text}</text>
    <text ${attrs} y="${y}" fill="${fill}" stroke="${INK}" stroke-width="12">${text}</text>`;
}

/** Логотип AzureStars, кадр 400×190. id градиентов с префиксом lg-: вставок на странице пока одна. */
export function logoSvg() {
  return `<svg viewBox="0 0 400 190" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lg-azure" x1="0" y1="0" x2="0" y2="1">
        <stop offset=".1" stop-color="#e9fbff"/><stop offset=".55" stop-color="#5fd0ff"/><stop offset="1" stop-color="#1f8fd6"/>
      </linearGradient>
      <linearGradient id="lg-stars" x1="0" y1="0" x2="0" y2="1">
        <stop offset=".2" stop-color="#ffffff"/><stop offset="1" stop-color="#b9e6ff"/>
      </linearGradient>
    </defs>
    <g transform="rotate(-5 220 110)">
      ${word('AZURE', 122, 92, 262, 'url(#lg-azure)')}
      ${word('STARS', 138, 166, 246, 'url(#lg-stars)')}
    </g>
    <g transform="translate(76 96) rotate(-12)">${facetStar(66, 6)}</g>
  </svg>`;
}
