/**
 * Единая палитра и примитивы отрисовки.
 * Стиль: "Brawl-cartoon" — сочная трава в клетку, толстые тёмные обводки, мягкие тени.
 * Все цвета игры берутся отсюда: поменяв этот файл, можно перекрасить игру целиком.
 */
export const TH = {
  /* земля */
  grassA: '#59b551',
  grassB: '#4faa48',
  grassEdge: '#3d8a38',

  /* тайлы */
  wall: '#7a5a3c',
  wallTop: '#96714c',
  bush: '#2f8f43',
  bushDark: '#256f35',
  bushStroke: '#173d20',
  crate: '#c98a3a',
  crateTop: '#e0a04a',
  crateLine: '#7a4d18',
  water: '#3aa8d8',
  waterLine: '#cdf1ff',
  pit: '#2a2f3a',
  pitDeep: '#171b23',

  /* контур и тени */
  outline: '#15251a',
  ow: 3.5,
  shadow: 'rgba(0,0,0,.28)',

  /* интерфейс и эффекты */
  accent: '#ffd23f',
  superReady: '#ffe57a',
  hpAlly: '#38d95a',
  hpTeam: '#4ec3ff',
  hpEnemy: '#ff4d4d',
  hpBack: 'rgba(0,0,0,.5)',
  poison: 'rgba(126, 214, 80, .30)',
  poisonEdge: '#b6ff5c',
  cube: '#ffd23f',
  gem: '#8be9ff',
  cubeDark: '#c99b12',
  /* Цифры урона: по чужим — белые, по себе — красные, как в жанре. Одного
     цвета на всё было мало: в свалке не понять, кого ударили, тебя или ты. */
  dmgText: '#ffffff',
  hurtText: '#ff4747',
  healText: '#7dffa8',
  panel: 'rgba(0,0,0,.45)',
  panelText: '#ffffff',

  /* персонажи */
  eyeWhite: '#ffffff',
  pupil: '#12161d',
  metal: '#5c6470',
  metalDark: '#3a4049',

  /* AzSymbols первым: он покрывает только символы-украшения ников (✦♛⚡), для
     букв не подойдёт по unicode-range и они уйдут в Segoe UI, как и раньше.
     Нужен, чтобы значок в нике («… выбыл», результат) рисовался из своего
     файла, а не из шрифта ОС. */
  font: "'AzSymbols', 'Segoe UI', system-ui, sans-serif",
};

/** Осветлить/затемнить hex-цвет множителем k. */
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}

/** Прямоугольник со скруглением (путь, без заливки). */
export function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function circ(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** Обводка текущего пути фирменным тёмным контуром. */
export function ink(ctx, lw = TH.ow) {
  ctx.strokeStyle = TH.outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/**
 * Столб света: трапеция от неба (yTop, полуширина wTop) к земле (yBot, wBot).
 * На ней построены и падающий луч «Родника», и его постоянное свечение.
 */
export function shaft(ctx, x, yTop, yBot, wTop, wBot) {
  ctx.beginPath();
  ctx.moveTo(x - wTop, yTop);
  ctx.lineTo(x + wTop, yTop);
  ctx.lineTo(x + wBot, yBot);
  ctx.lineTo(x - wBot, yBot);
  ctx.closePath();
}

/**
 * Снежинка: шесть лучей с парой веточек на каждом. Рисуется одним путём,
 * так что цвет и толщина задаются снаружи — из неё собран и крупный знак
 * в центре ледяного поля, и мелочь, кружащая внутри.
 */
export function snowflake(ctx, x, y, r, ang, lw) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    ctx.moveTo(0, 0);
    ctx.lineTo(dx * r, dy * r);
    for (const at of [0.46, 0.74]) {
      const bx = dx * r * at, by = dy * r * at;
      const s = r * 0.3 * (1 - at * 0.55);
      for (const sgn of [1, -1]) {
        const ba = a + sgn * 0.7;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * s, by + Math.sin(ba) * s);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}
