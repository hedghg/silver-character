/**
 * Фон меню. Яркий бирюзовый центр держит бойца главным объектом, насыщенные
 * синие края собирают панели, поверх медленно плывут эмблемы-звёзды.
 *
 * Всё рисуется на отдельном канвасе под интерфейсом — в разметке он один
 * на все экраны, поэтому переход между ними не сбрасывает движение.
 */

const STARS = 32;
const stars = [];
let cv = null, ctx = null, w = 0, h = 0, dpr = 1;

function seed() {
  stars.length = 0;
  for (let i = 0; i < STARS; i++) {
    const depth = 0.25 + Math.random() * 0.75;   // дальние мельче и медленнее
    stars.push({
      x: Math.random(), y: Math.random(),
      r: 8 + depth * 20,
      spin: (Math.random() - 0.5) * 0.5,
      a: Math.random() * Math.PI * 2,
      vy: -(0.004 + depth * 0.012),
      alpha: 0.035 + depth * 0.055,
      depth,
    });
  }
}

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  w = innerWidth; h = innerHeight;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
}

/** Острая восьмилучевая эмблема — свой паттерн вместо снежинок референса. */
function star(c, x, y, r, a) {
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = a + (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.25 : r;
    c.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  c.closePath();
}

function frame(ms) {
  requestAnimationFrame(frame);
  /* Под экраном ящика фона не видно (ui/boxopen.js ставит метку) — и
     рисовать его незачем: на телефоне это пять заливок на весь экран. */
  if (cv.classList.contains('hidden') || document.documentElement.dataset.cover) return;
  const t = ms / 1000;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Светлый центр и более плотные края сразу задают сцену под интерфейс.
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#087aca');
  g.addColorStop(0.5, '#15c8eb');
  g.addColorStop(0.72, '#12a9df');
  g.addColorStop(1, '#0866b0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255,255,255,.06)');
  shade.addColorStop(0.56, 'rgba(0,54,112,0)');
  shade.addColorStop(1, 'rgba(2,28,64,.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // Два холодных пятна медленно двигаются, не меняя палитру сцены.
  for (const [i, hue] of [[0, 'rgba(157,255,255,'], [1, 'rgba(42,104,255,']]) {
    const px = w * (0.5 + Math.cos(t * 0.09 + i * 2.2) * 0.28);
    const py = h * (0.42 + Math.sin(t * 0.07 + i * 1.7) * 0.3);
    const rad = Math.max(w, h) * (0.42 + i * 0.12);
    const blob = ctx.createRadialGradient(px, py, 0, px, py, rad);
    blob.addColorStop(0, hue + (i ? 0.08 : 0.22) + ')');
    blob.addColorStop(1, hue + '0)');
    ctx.fillStyle = blob;
    ctx.fillRect(0, 0, w, h);
  }

  // звёзды: плывут вверх, каждая крутится по-своему
  for (const s of stars) {
    s.y += s.vy * 0.016;
    s.a += s.spin * 0.004;
    if (s.y < -0.08) { s.y = 1.08; s.x = Math.random(); }
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = '#ffffff';
    star(ctx, s.x * w, s.y * h, s.r, s.a);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Виньетка оставляет центр ярким, но удерживает белые подписи по краям.
  const v = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.25,
                                     w / 2, h * 0.5, Math.max(w, h) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(3,20,48,.4)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

export function initBackground(canvas) {
  cv = canvas;
  ctx = cv.getContext('2d');
  seed();
  resize();
  addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

/** В бою фон не нужен — там своя картинка. */
export function showBackground(on) {
  if (cv) cv.classList.toggle('hidden', !on);
}
