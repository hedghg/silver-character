/**
 * Подписи с обводкой, испечённые в маленькие холсты.
 *
 * Ник над бойцом, число здоровья, всплывающий урон — это `strokeText` плюс
 * `fillText` каждый кадр. Заливку браузер берёт из готовых глифов, а обводку
 * строит заново: каждую букву переводит в контур и обводит толстой линией.
 * На ПК это незаметно, на телефоне десяток таких подписей на кадр — уже
 * заметная доля всего рисования. Сами подписи при этом почти не меняются:
 * ник не меняется никогда, здоровье — несколько раз в секунду.
 *
 * Поэтому подпись рисуется один раз в холст с запасом по резкости и дальше
 * ставится копией. Резкость — сколько экранных пикселей приходится на
 * пиксель кадра (`setLabelScale`), иначе на большом экране копия мылилась
 * бы, а на маленьком тратила память впустую.
 *
 * Числа — здоровье, урон, лечение — так печь нельзя: в перестрелке каждое
 * попадание даёт новое значение, а значит новый холст. Каждый новый холст
 * браузер заливает в видеокарту и потом выбрасывает, и на телефоне это
 * давало рывки на 50–80 мс, в которых кода игры почти нет. Поэтому новое
 * число собирается из испечённых по одной цифр — их на стиль всего дюжина, —
 * а целиком печётся, только когда держится дольше секунды: здоровье, которое
 * не меняется, рисуется одной копией, а всплывающий урон (он живёт 0.85 с)
 * холстов не плодит.
 */

const MAX = 500;               // подписей в памяти; старые вытесняются
const cache = new Map();       // порядок вставки = порядок давности
let res = 2;
let measurer = null;

/** Раз в кадр: сколько экранных пикселей в пикселе кадра. */
export function setLabelScale(k) {
  // шаг в четверть: мелкое дрожание масштаба не должно перепекать всё
  res = Math.max(1, Math.ceil(k * 4) / 4);
}

/**
 * Стиль подписи. Создаётся один раз на место вызова, а не на кадр: ключ
 * кэша собирается из него заранее.
 */
export function labelStyle({ font, fill = '#ffffff', stroke = null, width = 0, align = 'center', baseline = 'alphabetic' }) {
  return { font, fill, stroke, width, align, baseline, key: [font, fill, stroke, width, align, baseline].join('|') };
}

/** Кегль из строки шрифта: «bold 14px …» → 14. */
const sizeOf = (font) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] || 14);

function bake(text, st) {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d');
  measurer.font = st.font;
  const w = measurer.measureText(text).width;
  const size = sizeOf(st.font);
  const pad = Math.ceil(st.width / 2) + 2;
  const cw = w + pad * 2, ch = size * 1.5 + pad * 2;
  /* Опорная точка внутри холста — там, где её ждёт выравнивание вызова:
     по x — левый край, центр или правый край текста, по y — базовая линия
     или середина строки. */
  const ax = st.align === 'left' ? pad : st.align === 'right' ? cw - pad : cw / 2;
  const ay = st.baseline === 'middle' ? ch / 2 : pad + size * 1.1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cw * res);
  canvas.height = Math.ceil(ch * res);
  const g = canvas.getContext('2d');
  g.scale(res, res);
  g.font = st.font;
  g.textAlign = st.align;
  g.textBaseline = st.baseline;
  if (st.stroke && st.width) {
    g.lineJoin = 'round';
    g.lineWidth = st.width;
    g.strokeStyle = st.stroke;
    g.strokeText(text, ax, ay);
  }
  g.fillStyle = st.fill;
  g.fillText(text, ax, ay);
  return { canvas, w, cw, ch, ax, ay };
}

/** Испечённая подпись из кэша или свежая. */
function entry(text, st) {
  const key = res + '|' + st.key + '|' + text;
  let e = cache.get(key);
  if (e) {
    cache.delete(key);          // освежить: свежие в конце
    cache.set(key, e);
    return e;
  }
  e = bake(text, st);
  return remember(key, e);
}

function remember(key, e) {
  /* Пока шрифты игры не догрузились, подпись испеклась бы запасным
     шрифтом и так и осталась бы им. Такую рисуем, но не запоминаем. */
  if (document.fonts && document.fonts.status !== 'loaded') return e;
  if (cache.size >= MAX) cache.delete(cache.keys().next().value);
  cache.set(key, e);
  return e;
}

/* Что собирается из цифр. Пробел и значки вроде «◆» сюда не входят:
   такие подписи редкие, их дешевле испечь целиком. */
const NUMERIC = /^[-+0-9]+$/;
const glyphs = new Map();
const STEADY_MS = 1000;        // столько число рисуется цифрами, потом печётся целиком
const pending = new Map();     // число → когда его впервые нарисовали цифрами

/**
 * Одна цифра стиля: обводка и заливка в разных холстах. Соседняя цифра
 * рисует обводку поверх края заливки предыдущей, если класть их парами, —
 * поэтому число рисуется в два прохода: сначала все обводки, потом заливки.
 */
function glyph(ch, st) {
  const key = res + '|' + st.key + '|' + ch;
  let g = glyphs.get(key);
  if (g) return g;
  const left = { ...st, align: 'left' };
  const fill = bake(ch, { ...left, stroke: null, width: 0 });
  const stroke = st.stroke && st.width ? bake(ch, { ...left, fill: 'rgba(0,0,0,0)' }) : null;
  // запасной шрифт при загрузке — как в entry: рисуем, но не запоминаем
  g = { fill, stroke };
  if (!document.fonts || document.fonts.status === 'loaded') glyphs.set(key, g);
  return g;
}

function drawNumber(ctx, text, x, y, st) {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += glyph(text[i], st).fill.w;
  const x0 = st.align === 'left' ? x : st.align === 'right' ? x - w : x - w / 2;
  for (let pass = 0; pass < 2; pass++) {
    let cx = x0;
    for (let i = 0; i < text.length; i++) {
      const g = glyph(text[i], st);
      const e = pass ? g.fill : g.stroke;
      if (e) ctx.drawImage(e.canvas, cx - e.ax, y - e.ay, e.cw, e.ch);
      cx += g.fill.w;
    }
  }
  return w;
}

/**
 * Нарисовать подпись с опорой в (x, y) по правилам стиля. Возвращает ширину
 * текста без обводки — как `measureText`, чтобы подписи можно было ставить
 * одну за другой.
 */
export function drawLabel(ctx, text, x, y, st) {
  // в node (headless-проверки) холстов нет — там и рисовать нечего
  if (typeof document === 'undefined') return 0;
  const key = res + '|' + st.key + '|' + text;
  if (NUMERIC.test(text) && !cache.has(key)) {
    const now = performance.now();
    const since = pending.get(key);
    if (since === undefined || now - since < STEADY_MS) {
      if (since === undefined) {
        // отметки мелькнувших чисел не копятся: раз в тысячу — с нуля
        if (pending.size > 1000) pending.clear();
        pending.set(key, now);
      }
      return drawNumber(ctx, text, x, y, st);
    }
    pending.delete(key);
  }
  const e = entry(text, st);
  ctx.drawImage(e.canvas, x - e.ax, y - e.ay, e.cw, e.ch);
  return e.w;
}

/** Ширина подписи без обводки, не рисуя её. */
export function labelWidth(text, st) {
  if (typeof document === 'undefined') return 0;
  return entry(text, st).w;
}
