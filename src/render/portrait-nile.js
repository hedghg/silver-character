import { kit, O } from '@as/render/portrait-kit.js';

/**
 * Портрет Нилла — «по пояс в болоте». Выбран из трёх сцен в
 * mockups/nile-portraits.html (две другие оставлены там).
 *
 * Обычного бюста у Нилла не было вовсе: `hat: 'witch'` и `eyes: 'weepy'` не
 * разбирает ни одна ветка общего `switch`, и в сетке он выходил лысой головой
 * без лица. Бюст ему и не нужен — облик держится на полях, тени и потёках,
 * то есть на приёмах сцены.
 *
 * Работает тот же приём, что вытянул Коржика: предмет прячет тело. Только
 * предметом здесь сама топь — линия воды режет кадр под грудью, и рисовать
 * ни рук (из толстых линий они выходят трубками), ни пояса не приходится.
 * Плашка с именем в карточке ложится на воду, а не на лицо.
 */

/* Палитра ровно та же, что в render/nile.js: портрет обязан обещать того,
   кто выйдет на арену, а не похожего на него. Сланец шляпы фиксирован, как
   китель Финна, — цветом бойца красятся только голова и плечи. */
const HAT = '#5b7783';
const HAT_D = '#3d555f';
const PATCH = '#bfe3c4';
const DRIP = '#1b2c33';
const GLINT = '#dff3e4';
const GLASS = '#cfeadd';
const CORK = '#c8925a';
const BRISTLE = '#a8d98c';
const BRISTLE_D = '#6f9f5c';
const STICK = '#41565f';
const BODY = '#33484f';
const MURK = '#3f5a48';      // муть под поверхностью
const MURK_T = '#62855e';    // сама поверхность — светлее мути, иначе тёмный
                             // силуэт в ней тонет и в миниатюре пропадает

export function drawNilePortrait(ctx, hero) {
  const col = hero.color;
  const k = kit(ctx, col);

  // метла воткнута в топь: мятный веер над водой, черенок под ней не виден
  ctx.save(); ctx.translate(26, 118); ctx.rotate(-0.22);
  k.line(O, [[0, 0], [2, -30]], 8);
  k.line(STICK, [[0, 0], [2, -30]], 4.5);
  ctx.save(); ctx.translate(2, -30); ctx.rotate(-Math.PI / 2 - 0.1);
  bristles(k, 26);
  ctx.restore();
  ctx.restore();

  /* Плечи над водой. Вырез воротника обязателен: без него тёмный горб между
     подбородком и водой читается камнем, а не человеком в топи. */
  k.shape(BODY, () => {
    ctx.moveTo(34, 150); ctx.quadraticCurveTo(38, 100, 62, 96);
    ctx.lineTo(98, 96); ctx.quadraticCurveTo(122, 100, 126, 150); ctx.closePath();
  });
  k.poly(HAT_D, [[62, 96], [80, 114], [98, 96], [102, 126], [58, 126]]);

  /* Порядок здесь важнее любых координат: сначала лицо, потом потёки, и только
     потом шляпа. Шляпой вперёд голова накрывает её собой — остаётся лысая
     макушка с полями позади, а потёки начинаются в воздухе рядом с лицом.
     Полями же их верхний край и прижимается: они растут из тени под ними. */
  ctx.save(); ctx.translate(80, 60);
  weepyFace(k, 31, col);
  ctx.restore();
  drips(k, [[51, 54, 54, -4, 6.5], [62, 56, 40, -2, 4.5], [98, 56, 40, 2, 4.5], [109, 54, 52, 4, 6.5]]);
  ctx.save(); ctx.translate(80, 60);
  witchHat(k, 31);
  ctx.restore();

  /* Вода поверх плеч: тело в ней тонет, а не обрезано нижним краем кадра.
     По горизонтали она уезжает далеко за кадр 160×160 — карточка в сетке шире,
     чем высока (132×96, 260×200, 300×220), кадр вписывается в неё по высоте, и
     нарисованная ровно по ширине кадра вода оставляла бы по бокам пустые поля.
     Лишнее обрезает канва карточки. */
  const OUT = 200;
  const surface = () => {
    ctx.moveTo(-OUT, 126);
    ctx.lineTo(-6, 124);
    ctx.quadraticCurveTo(40, 114, 80, 122);
    ctx.quadraticCurveTo(122, 130, 166, 118);
    ctx.lineTo(160 + OUT, 120);
  };
  k.shape(MURK, () => {
    surface();
    ctx.lineTo(160 + OUT, 300); ctx.lineTo(-OUT, 300); ctx.closePath();
  });
  k.shape(MURK_T, () => {
    surface();
    ctx.lineTo(160 + OUT, 128); ctx.lineTo(166, 126);
    ctx.quadraticCurveTo(122, 138, 80, 130);
    ctx.quadraticCurveTo(40, 122, -6, 132);
    ctx.lineTo(-OUT, 134); ctx.closePath();
  }, false);
  // круги от тела и пузыри — по ним и видно, что он туда опускается
  k.oval('rgba(223,243,228,.35)', 80, 126, 32, 6, false);
  k.oval('rgba(223,243,228,.22)', 80, 128, 46, 9, false);
  for (const [x, y, r] of [[48, 134, 4], [40, 126, 2.6], [122, 130, 3.2]]) k.oval('rgba(223,243,228,.55)', x, y, r, r, false);
  // флакон плавает боком — горлышком кверху, как и положено плывущей бутылке
  flask(k, 128, 122, 16, -0.9);
}

/**
 * Шляпа: поля поперёк кадра, тулья с наклоном и крючком вниз, мятная заплата.
 * Рисуется в контексте, сдвинутом в центр головы; r — её радиус.
 * Тулья ниже боевой (там −2.2r): при радиусе портретной головы она уехала бы
 * за верх кадра, а обрезанный край в docs/portraits.md уже записан как
 * «выглядит как ошибка вёрстки».
 */
function witchHat(k, r) {
  const { ctx } = k;
  k.shape(HAT, () => {
    ctx.moveTo(-r * 0.86, -r * 0.52);
    ctx.quadraticCurveTo(-r * 0.74, -r * 1.28, r * 0.26, -r * 1.54);
    ctx.quadraticCurveTo(r * 0.96, -r * 1.74, r * 1.12, -r * 1.34);
    ctx.quadraticCurveTo(r * 1.16, -r * 1.00, r * 0.90, -r * 0.92);   // крючок вниз
    ctx.quadraticCurveTo(r * 0.90, -r * 1.22, r * 0.58, -r * 1.18);
    ctx.quadraticCurveTo(r * 0.48, -r * 0.84, r * 0.88, -r * 0.46);
    ctx.closePath();
  });
  // заплата на тулье — нарочно кривая, будто пришита наспех
  k.shape(PATCH, () => {
    ctx.moveTo(-r * 0.34, -r * 1.14);
    ctx.bezierCurveTo(-r * 0.12, -r * 1.52, r * 0.46, -r * 1.42, r * 0.38, -r * 1.08);
    ctx.bezierCurveTo(r * 0.30, -r * 0.88, r * 0.02, -r * 0.76, -r * 0.16, -r * 0.94);
    ctx.bezierCurveTo(-r * 0.28, -r * 1.04, -r * 0.44, -r * 1.00, -r * 0.34, -r * 1.14);
    ctx.closePath();
  }, true, 2);
  // складка у основания тульи — тень от полей
  k.shape(HAT_D, () => ctx.roundRect(-r * 0.74, -r * 0.76, r * 1.52, r * 0.30, r * 0.14), false);
  /* Поля подрезаны по ширине кадра, а не обрезаны его краем: на боевой модели
     они шире плеч и в 160 px упёрлись бы в края. */
  k.shape(HAT, () => {
    ctx.moveTo(-r * 1.86, -r * 0.10);
    ctx.quadraticCurveTo(-r * 0.90, -r * 0.72, 0, -r * 0.78);
    ctx.quadraticCurveTo(r * 0.90, -r * 0.72, r * 1.86, -r * 0.10);
    ctx.quadraticCurveTo(r * 0.85, r * 0.10, 0, -r * 0.20);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.10, -r * 1.86, -r * 0.10);
    ctx.closePath();
  });
  // второе мятное пятно уже на полях — то же стекло, что стекло с тульи
  k.oval(PATCH, -r * 1.06, -r * 0.34, r * 0.30, r * 0.16, true, -0.24);
}

/**
 * Лицо: козырёк тени на лбу и два бледных глаза из-под него. Рта нет — в тени
 * его всё равно не разобрать, а пририсованный развеселил бы весь силуэт.
 * Голова радиусом 31 против обычных 34: поля шире плеч раздвигают силуэт за
 * общий овал, и в сетке боец с головой обычного размера выходит больше всех.
 */
function weepyFace(k, r, col) {
  const { ctx } = k;
  k.oval(col, 0, 0, r, r * 1.02);
  k.oval('rgba(255,255,255,.14)', -r * 0.38, -r * 0.28, r * 0.30, r * 0.20, false, -0.4);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.02, 0, 0, Math.PI * 2); ctx.clip();
  k.shape('rgba(20,34,40,.55)', () => {
    ctx.moveTo(-r * 1.1, -r * 1.2);
    ctx.lineTo(r * 1.1, -r * 1.2);
    ctx.lineTo(r * 1.1, -r * 0.26);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.06, 0, -r * 0.12);
    ctx.quadraticCurveTo(-r * 0.5, -r * 0.20, -r * 1.1, -r * 0.18);
    ctx.closePath();
  }, false);
  ctx.restore();
  // глаза: крупные, с тяжёлым веком — уныние держится на них одних
  const ex = r * 0.36, ey = r * 0.20;
  for (const s of [-1, 1]) {
    k.oval(GLINT, s * ex, ey, r * 0.25, r * 0.27);
    k.oval(O, s * ex, ey + r * 0.04, r * 0.13, r * 0.15, false);
    k.oval('#ffffff', s * ex - r * 0.10, ey - r * 0.10, r * 0.05, r * 0.05, false);
    k.shape(DRIP, () => {
      ctx.moveTo(s * (ex - r * 0.28), ey - r * 0.08);
      ctx.quadraticCurveTo(s * ex, ey - r * 0.34, s * (ex + r * 0.28), ey - r * 0.12);
      ctx.quadraticCurveTo(s * ex, ey - r * 0.02, s * (ex - r * 0.28), ey - r * 0.08);
      ctx.closePath();
    }, false);
  }
}

/**
 * Потёки: широкие языки из-под полей, сужаются книзу и кончаются каплей.
 * Тонкими нитями они читаются проволокой, поэтому ширина здесь важнее длины.
 * Висят только по краям лица — прядь поперёк закрыла бы глаза, а с ними
 * и всё выражение. Их всего четыре: в миниатюре пятая сливается в бахрому.
 * Список: [x, y старта, длина, увод вбок, ширина].
 */
function drips(k, list) {
  const { ctx } = k;
  for (const [x, y, len, bend, w] of list) {
    k.shape(DRIP, () => {
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w * 0.7 + bend * 0.4, y + len * 0.62, x + bend, y + len);
      ctx.quadraticCurveTo(x + w * 0.7 + bend * 0.4, y + len * 0.62, x + w, y);
      ctx.closePath();
    }, false);
    k.oval(DRIP, x + bend, y + len, w * 0.5, w * 0.5, false);
  }
}

/** Зелье-сердце: тот же силуэт и то же стекло, что у снаряда heartBottle. */
function flask(k, x, y, s, rot) {
  const { ctx } = k;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const heart = () => {
    ctx.moveTo(0, s * 0.82);
    ctx.bezierCurveTo(-s * 1.05, s * 0.05, -s * 0.7, -s * 0.72, 0, -s * 0.2);
    ctx.bezierCurveTo(s * 0.7, -s * 0.72, s * 1.05, s * 0.05, 0, s * 0.82);
    ctx.closePath();
  };
  k.shape(GLASS, heart, true, 2.2);
  ctx.save(); ctx.beginPath(); heart(); ctx.clip();
  ctx.fillStyle = 'rgba(122,196,158,.5)'; ctx.fillRect(-s, s * 0.18, s * 2, s);
  ctx.restore();
  k.oval('rgba(255,255,255,.6)', -s * 0.35, -s * 0.10, s * 0.16, s * 0.30, false, -0.5);
  k.shape(GLASS, () => ctx.roundRect(-s * 0.15, -s * 0.56, s * 0.3, s * 0.32, s * 0.06), true, 2);
  k.shape(CORK, () => ctx.roundRect(-s * 0.18, -s * 0.74, s * 0.36, s * 0.24, s * 0.06), true, 2);
  ctx.restore();
}

/** Пучок прутьев метлы, растёт вдоль +X от (0,0) — как в render/nile.js. */
function bristles(k, len) {
  const { ctx } = k;
  k.shape(BRISTLE, () => {
    ctx.moveTo(0, -len * 0.18);
    ctx.quadraticCurveTo(len * 0.55, -len * 0.26, len, -len * 0.44);
    ctx.quadraticCurveTo(len * 1.12, 0, len, len * 0.44);
    ctx.quadraticCurveTo(len * 0.55, len * 0.26, 0, len * 0.18);
    ctx.closePath();
  }, true, 2.4);
  for (let i = -2; i <= 2; i++) k.line(BRISTLE_D, [[len * 0.1, i * len * 0.1], [len * 0.9, i * len * 0.19]], 1.6);
}
