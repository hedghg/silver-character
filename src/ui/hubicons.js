/**
 * Цветные значки плиток главного экрана: магазин, бойцы, новости, друзья,
 * почта, чат, меню. Плитка на главном теперь маленькая, и подпись на ней — одно слово:
 * значок должен сказать остальное сам, поэтому он цветной и предметный
 * (ларёк, веер карточек, газета), а не белый силуэт из icons.js, которым
 * подписаны строки меню.
 *
 * Рисуются в единицах 0–100, как и icons.js, и получают размер при вызове.
 */

const INK = '#0b1a26';

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function shape(ctx, fill, lw = 6) {
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();
}

const HUB = {
  shop(ctx) {                                   // ларёк с полосатым навесом
    rr(ctx, 18, 44, 64, 44, 5); shape(ctx, '#5fb6f0');
    rr(ctx, 40, 58, 20, 30, 3); shape(ctx, '#2b6fb0', 5);
    rr(ctx, 12, 22, 76, 26, 6); shape(ctx, '#ffffff');
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#e8404f';
    for (let x = 12; x < 88; x += 25) ctx.fillRect(x, 22, 12.5, 26);
    ctx.restore();
    rr(ctx, 12, 22, 76, 26, 6); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
  },
  heroes(ctx) {                                 // веер из трёх карточек бойцов
    const card = (a, x, col) => {
      ctx.save(); ctx.translate(x, 60); ctx.rotate(a);
      rr(ctx, -18, -30, 36, 50, 6); shape(ctx, col);
      ctx.beginPath(); ctx.arc(0, -8, 11, 0, Math.PI * 2); shape(ctx, '#ffd9b0', 4);
      ctx.fillStyle = INK; ctx.fillRect(-6, -10, 3.5, 4); ctx.fillRect(3, -10, 3.5, 4);
      ctx.restore();
    };
    card(-0.35, 30, '#a05cff'); card(0.35, 70, '#3fbf55'); card(0, 50, '#f5a524');
  },
  news(ctx) {                                   // газета
    ctx.save(); ctx.translate(50, 54); ctx.rotate(-0.15);
    rr(ctx, -34, -30, 68, 58, 5); shape(ctx, '#e6f2fb');
    ctx.fillStyle = '#3a9ce0'; ctx.fillRect(-26, -22, 52, 12);
    ctx.fillStyle = '#7c93a8';
    for (let y = -2; y < 22; y += 8) { ctx.fillRect(-26, y, 24, 4); ctx.fillRect(4, y, 22, 4); }
    ctx.restore();
  },
  friends(ctx) {                                // три головы-кубика
    const head = (x, y, col, s) => {
      rr(ctx, x - s, y - s, s * 2, s * 2, 7); shape(ctx, col);
      ctx.fillStyle = INK;
      ctx.fillRect(x - s * 0.45, y - s * 0.2, s * 0.28, s * 0.36); ctx.fillRect(x + s * 0.2, y - s * 0.2, s * 0.28, s * 0.36);
    };
    head(28, 58, '#f5a524', 16); head(72, 58, '#3a9ce0', 16); head(50, 40, '#48c85a', 19);
  },
  inbox(ctx) {                                  // конверт с красной печатью
    ctx.save(); ctx.translate(50, 54); ctx.rotate(0.1);
    rr(ctx, -36, -26, 72, 52, 6); shape(ctx, '#f4f8fc');
    ctx.beginPath(); ctx.moveTo(-33, -22); ctx.lineTo(0, 4); ctx.lineTo(33, -22);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#9fb6c9';
    ctx.beginPath(); ctx.moveTo(-33, 23); ctx.lineTo(-10, 2); ctx.lineTo(-6, 6); ctx.lineTo(-26, 23); ctx.fill();
    ctx.beginPath(); ctx.moveTo(33, 23); ctx.lineTo(10, 2); ctx.lineTo(6, 6); ctx.lineTo(26, 23); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 4, 10, 0, Math.PI * 2); shape(ctx, '#e8404f', 4);
    ctx.restore();
  },
  chat(ctx) {                                   // два облачка реплик
    rr(ctx, 40, 36, 48, 36, 10); shape(ctx, '#48c85a');
    ctx.beginPath(); ctx.moveTo(72, 70); ctx.lineTo(80, 84); ctx.lineTo(62, 71); shape(ctx, '#48c85a', 5);
    rr(ctx, 12, 18, 54, 40, 10); shape(ctx, '#f4f8fc');
    ctx.beginPath(); ctx.moveTo(24, 56); ctx.lineTo(18, 72); ctx.lineTo(36, 57); shape(ctx, '#f4f8fc', 5);
    ctx.fillStyle = '#f4f8fc'; ctx.fillRect(22, 50, 16, 8);
    ctx.fillStyle = INK;
    for (const x of [27, 39, 51]) { ctx.beginPath(); ctx.arc(x, 38, 4, 0, Math.PI * 2); ctx.fill(); }
  },
  menu(ctx) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    for (const y of [24, 46, 68]) { rr(ctx, 16, y, 68, 12, 4); ctx.fill(); ctx.stroke(); }
  },
};

/** Канвас со значком плитки. Размер — в CSS-пикселях, резкость — от dpr. */
export function hubIcon(name, size) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = size + 'px';
  cv.className = 'hub-icon';
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr * size / 100, 0, 0, dpr * size / 100, 0, 0);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  HUB[name](ctx);
  return cv;
}
