/**
 * Векторный холст: объект с тем же API, что у CanvasRenderingContext2D,
 * который не рисует пиксели, а записывает вызовы в SVG.
 *
 * Зачем. Меню — сцена 1200×675, растянутая целиком (`--ui-scale`, ui/menu.js),
 * и канвас иконки размером size × dpr на большом экране растягивался ещё раз
 * — в полтора-два. Монеты, гемы, трофеи и ранги мылились и шли пикселями,
 * а в анимациях с увеличением — особенно. SVG от масштаба не зависит вовсе.
 *
 * Почему запись, а не рисунки заново в SVG. Те же иконки рисуются и прямо
 * в холсты — в бою, в ящиках, в магазине, — и двух копий каждого рисунка,
 * которые разъедутся при первой правке, заводить не хочется. Рисунок один,
 * а куда он ляжет — в пиксели или в вектор, — решает тот, кто его зовёт.
 *
 * Умеет ровно то, чем пользуются иконки и ранги: пути (отрезки, кривые, дуги,
 * эллипсы, прямоугольники со скруглением), заливку и обводку цветом или
 * градиентом, прозрачность, преобразования, обрезку и текст. Геометрия
 * запекается в координаты холста в момент добавления точки — так же, как
 * это делает настоящий канвас: дуга, начатая под одним преобразованием,
 * не поедет, если его сменят до fill(). Дуги переводятся в кубические
 * кривые — они переживают любое аффинное преобразование без искажений.
 */

const NS = 'http://www.w3.org/2000/svg';
let uid = 0;   // приставка id на документ: у двух значков не должно совпасть ни одно

const r3 = (v) => Math.round(v * 1000) / 1000;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

class Gradient {
  constructor(kind, args) {
    this.kind = kind;
    this.args = args;
    this.stops = [];
  }

  addColorStop(at, color) {
    this.stops.push([at, color]);
  }
}

/* Матрица [a, b, c, d, e, f], как у setTransform. */
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

export class VectorContext {
  constructor(w, h) {
    this.width = w;
    this.height = h;
    this.id = 'v' + (++uid).toString(36);
    this.reset();
  }

  /** Стереть записанное — для перерисовки того же значка (перелив ранга). */
  reset() {
    this.out = [];
    this.defs = [];
    this.n = 0;
    this.stack = [];
    this.m = [1, 0, 0, 1, 0, 0];
    this.path = '';
    this.cur = null;       // текущая точка пути в координатах холста
    this.start = null;     // начало подпути — для closePath
    this.clipId = null;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.lineJoin = 'miter';
    this.lineCap = 'butt';
    this.globalAlpha = 1;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
  }

  /* ---- состояние ---- */

  save() {
    this.stack.push({
      m: this.m, clipId: this.clipId, fillStyle: this.fillStyle, strokeStyle: this.strokeStyle,
      lineWidth: this.lineWidth, lineJoin: this.lineJoin, lineCap: this.lineCap, globalAlpha: this.globalAlpha,
      font: this.font, textAlign: this.textAlign, textBaseline: this.textBaseline,
    });
  }

  restore() {
    const s = this.stack.pop();
    if (s) Object.assign(this, s);
  }

  setTransform(a, b, c, d, e, f) {
    this.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f];
  }

  resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
  transform(a, b, c, d, e, f) { this.m = mul(this.m, [a, b, c, d, e, f]); }
  translate(x, y) { this.m = mul(this.m, [1, 0, 0, 1, x, y]); }
  scale(x, y = x) { this.m = mul(this.m, [x, 0, 0, y, 0, 0]); }

  rotate(a) {
    const c = Math.cos(a), s = Math.sin(a);
    this.m = mul(this.m, [c, s, -s, c, 0, 0]);
  }

  createLinearGradient(...args) { return new Gradient('linear', args); }
  createRadialGradient(...args) { return new Gradient('radial', args); }

  /* ---- путь ---- */

  pt(x, y) {
    const m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  beginPath() {
    this.path = '';
    this.cur = this.start = null;
  }

  moveTo(x, y) {
    const p = this.pt(x, y);
    this.path += `M${r3(p[0])} ${r3(p[1])}`;
    this.cur = this.start = p;
  }

  lineTo(x, y) {
    if (!this.cur) { this.moveTo(x, y); return; }
    const p = this.pt(x, y);
    this.path += `L${r3(p[0])} ${r3(p[1])}`;
    this.cur = p;
  }

  bezierCurveTo(x1, y1, x2, y2, x, y) {
    if (!this.cur) this.moveTo(x1, y1);
    const a = this.pt(x1, y1), b = this.pt(x2, y2), p = this.pt(x, y);
    this.path += `C${r3(a[0])} ${r3(a[1])} ${r3(b[0])} ${r3(b[1])} ${r3(p[0])} ${r3(p[1])}`;
    this.cur = p;
  }

  quadraticCurveTo(cx, cy, x, y) {
    if (!this.cur) this.moveTo(cx, cy);
    const a = this.pt(cx, cy), p = this.pt(x, y);
    this.path += `Q${r3(a[0])} ${r3(a[1])} ${r3(p[0])} ${r3(p[1])}`;
    this.cur = p;
  }

  closePath() {
    if (!this.cur) return;
    this.path += 'Z';
    this.cur = this.start;
  }

  rect(x, y, w, h) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  }

  roundRect(x, y, w, h, radii = 0) {
    const r = Math.max(0, Math.min(Array.isArray(radii) ? (radii[0] ?? 0) : radii, Math.abs(w) / 2, Math.abs(h) / 2));
    if (!r) { this.rect(x, y, w, h); return; }
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    this.lineTo(x + w, y + h - r);
    this.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    this.lineTo(x + r, y + h);
    this.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    this.lineTo(x, y + r);
    this.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    this.closePath();
  }

  arc(x, y, r, a0, a1, ccw = false) {
    this.ellipse(x, y, r, r, 0, a0, a1, ccw);
  }

  /* Эллиптическая дуга кусками не больше четверти круга: кубическая кривая
     на четверти расходится с дугой меньше чем на три десятитысячных радиуса. */
  ellipse(x, y, rx, ry, rot, a0, a1, ccw = false) {
    const TAU = Math.PI * 2;
    let sweep = a1 - a0;
    if (!ccw && sweep >= TAU) sweep = TAU;
    else if (ccw && -sweep >= TAU) sweep = -TAU;
    else if (!ccw) { sweep %= TAU; if (sweep < 0) sweep += TAU; }
    else { sweep %= TAU; if (sweep > 0) sweep -= TAU; }
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const at = (a) => {
      const ex = rx * Math.cos(a), ey = ry * Math.sin(a);
      return [x + ex * cr - ey * sr, y + ex * sr + ey * cr];
    };
    const d = (a) => {
      const ex = -rx * Math.sin(a), ey = ry * Math.cos(a);
      return [ex * cr - ey * sr, ex * sr + ey * cr];
    };
    const p0 = at(a0);
    if (this.cur) this.lineTo(p0[0], p0[1]);
    else this.moveTo(p0[0], p0[1]);
    const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
    const step = sweep / parts;
    const k = (4 / 3) * Math.tan(step / 4);
    for (let i = 0; i < parts; i++) {
      const s = a0 + step * i, e = s + step;
      const ps = at(s), pe = at(e), ds = d(s), de = d(e);
      this.bezierCurveTo(ps[0] + ds[0] * k, ps[1] + ds[1] * k, pe[0] - de[0] * k, pe[1] - de[1] * k, pe[0], pe[1]);
    }
  }

  /* ---- рисование ---- */

  paint(style, attr) {
    if (!(style instanceof Gradient)) return `${attr}="${esc(style)}"`;
    const g = style;
    const id = `${this.id}g${++this.n}`;
    const a = g.args;
    const m = this.m.map(r3).join(' ');
    const stops = g.stops.map(([at, c]) => `<stop offset="${r3(at)}" stop-color="${esc(c)}"/>`).join('');
    this.defs.push(g.kind === 'linear'
      ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" gradientTransform="matrix(${m})" x1="${a[0]}" y1="${a[1]}" x2="${a[2]}" y2="${a[3]}">${stops}</linearGradient>`
      : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" gradientTransform="matrix(${m})" fx="${a[0]}" fy="${a[1]}" fr="${a[2]}" cx="${a[3]}" cy="${a[4]}" r="${a[5]}">${stops}</radialGradient>`);
    return `${attr}="url(#${id})"`;
  }

  common() {
    let s = '';
    if (this.globalAlpha < 1) s += ` opacity="${r3(this.globalAlpha)}"`;
    if (this.clipId) s += ` clip-path="url(#${this.clipId})"`;
    return s;
  }

  /* Толщина линии живёт в преобразовании на миг обводки, как у канваса.
     Путь уже запечён в координаты холста — толщину пересчитываем тем же
     масштабом (иконки масштабируют равномерно, так что среднего хватает). */
  lineScale() {
    const m = this.m;
    return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  }

  fill(rule) {
    if (!this.path) return;
    const fr = rule === 'evenodd' ? ' fill-rule="evenodd"' : '';
    this.out.push(`<path d="${this.path}" ${this.paint(this.fillStyle, 'fill')}${fr}${this.common()}/>`);
  }

  stroke() {
    if (!this.path) return;
    const w = r3(this.lineWidth * this.lineScale());
    this.out.push(`<path d="${this.path}" fill="none" ${this.paint(this.strokeStyle, 'stroke')} stroke-width="${w}"` +
      ` stroke-linejoin="${this.lineJoin}" stroke-linecap="${this.lineCap}"${this.common()}/>`);
  }

  fillRect(x, y, w, h) {
    const keep = [this.path, this.cur, this.start];
    this.beginPath();
    this.rect(x, y, w, h);
    this.fill();
    [this.path, this.cur, this.start] = keep;
  }

  strokeRect(x, y, w, h) {
    const keep = [this.path, this.cur, this.start];
    this.beginPath();
    this.rect(x, y, w, h);
    this.stroke();
    [this.path, this.cur, this.start] = keep;
  }

  clearRect() { /* значок пишется с чистого листа — стирать нечего */ }

  /* Обрезка вкладывается в прежнюю: clipPath сам может нести clip-path. */
  clip() {
    if (!this.path) return;
    const id = `${this.id}c${++this.n}`;
    const outer = this.clipId ? ` clip-path="url(#${this.clipId})"` : '';
    this.defs.push(`<clipPath id="${id}"${outer}><path d="${this.path}"/></clipPath>`);
    this.clipId = id;
  }

  /* ---- текст ---- */

  text(str, x, y, how) {
    const anchor = { center: 'middle', right: 'end', end: 'end' }[this.textAlign] || 'start';
    const base = { middle: 'central', top: 'text-before-edge', hanging: 'hanging', bottom: 'text-after-edge' }[this.textBaseline] || 'alphabetic';
    const m = this.m.map(r3).join(' ');
    const paint = how === 'fill'
      ? this.paint(this.fillStyle, 'fill')
      : `fill="none" ${this.paint(this.strokeStyle, 'stroke')} stroke-width="${r3(this.lineWidth)}" stroke-linejoin="${this.lineJoin}"`;
    this.out.push(`<text transform="matrix(${m})" x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="${base}"` +
      ` style="font: ${esc(this.font)}" ${paint}${this.common()}>${esc(str)}</text>`);
  }

  fillText(str, x, y) { this.text(str, x, y, 'fill'); }
  strokeText(str, x, y) { this.text(str, x, y, 'stroke'); }

  /** Содержимое <svg> — defs и сами фигуры. */
  markup() {
    return (this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '') + this.out.join('');
  }
}

/**
 * <svg> размером w×h CSS-пикселей, нарисованный функцией `draw(ctx)` так,
 * будто ctx — канвас w×h. Возвращает узел; `ctx` у него в `svg.vector`,
 * чтобы перерисовать тот же значок (reset → draw → svg.repaint()).
 */
export function svgOf(w, h, draw) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.width = w + 'px';
  svg.style.height = h + 'px';
  svg.style.overflow = 'visible';
  const ctx = new VectorContext(w, h);
  svg.vector = ctx;
  svg.repaint = (fn = draw) => {
    ctx.reset();
    fn(ctx);
    svg.innerHTML = ctx.markup();
  };
  svg.repaint();
  return svg;
}

/** Тот же рисунок строкой data:-адреса — для <img> и CSS. */
export function svgUrl(w, h, draw) {
  const ctx = new VectorContext(w, h);
  draw(ctx);
  const src = `<svg xmlns="${NS}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" overflow="visible">${ctx.markup()}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
}
