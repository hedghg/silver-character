import { TH, rr } from '@as/render/theme.js';
import { eachGap, typicalGapMs, longFrames, worstPart, averageText } from '@as/core/frameprof.js';

/**
 * F3: график интервалов между кадрами и последние провалы.
 *
 * График нужен, чтобы отличить ровно медленную игру от редких рывков: первое
 * — поднятая полоса, второе — одиночные пики. Под ним провалы с самой долгой
 * частью кадра: если раз за разом это одна и та же часть, искать надо там.
 * Если кадр долгий, а кода игры в нём мало, игра ни при чём — ждали браузер,
 * видеокарту или соседнюю вкладку.
 */

// под счётом матча: верхнюю полосу HUD панель закрывать не должна
const X = 24, Y = 112, W = 520, H = 64;
const CEIL = 100;     // мс в верхней кромке графика: выше — уже фриз, дальше неважно
const SHOW = 5;

/**
 * `dpr` — сколько пикселей холста на пиксель страницы: резкость снижается
 * сама, когда бой не успевает (main.js), и замер должен это показывать —
 * иначе мягкий кадр и быстрый кадр не связать.
 */
export function drawFrameStats(ctx, dpr = 1) {
  const typical = typicalGapMs();
  const lines = Math.min(SHOW, longFrames.length);
  const [sum, parts = ''] = averageText().split(': ');
  ctx.save();
  ctx.font = 'bold 13px ' + TH.font;
  // строка частей бывает шире графика — подложка тянется под неё
  const bw = Math.max(W, ctx.measureText(parts).width);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  rr(ctx, X - 8, Y - 8, bw + 16, H + 62 + lines * 18, 8); ctx.fill();

  const y = (ms) => Y + H - Math.min(ms, CEIL) / CEIL * H;
  const bar = W / 240;

  // обычные кадры и провалы — двумя путями, а не столбиком на кадр
  ctx.beginPath();
  eachGap((ms, i) => { if (ms <= typical * 2.5) ctx.rect(X + i * bar, y(ms), bar, Y + H - y(ms)); });
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.fill();
  ctx.beginPath();
  eachGap((ms, i) => { if (ms > typical * 2.5) ctx.rect(X + i * bar, y(ms), Math.max(bar, 2), Y + H - y(ms)); });
  ctx.fillStyle = TH.hpEnemy;
  ctx.fill();

  // черта обычного кадра: всё, что заметно выше неё, — пропущенные кадры
  ctx.fillStyle = 'rgba(255,210,63,.8)';
  ctx.fillRect(X, y(typical), W, 1);

  ctx.font = 'bold 13px ' + TH.font;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.fillText(`кадр ${typical.toFixed(1)} мс · провалов в журнале: ${longFrames.length}`, X, Y + H + 16);

  // средний кадр по частям: ровно медленное видно здесь, а не в провалах
  ctx.fillText(`${sum} · резкость ×${dpr.toFixed(2)}`, X, Y + H + 34);
  ctx.fillText(parts, X, Y + H + 52);

  const now = performance.now();
  for (let i = 0; i < lines; i++) {
    const f = longFrames[longFrames.length - 1 - i];
    const w = worstPart(f.parts);
    const ago = ((now - f.at) / 1000).toFixed(0);
    const where = f.work < f.gap / 3 ? 'вне игры' : `${w.name} ${w.ms.toFixed(0)}`;
    ctx.fillText(`${ago} с назад · ${f.gap.toFixed(0)} мс · код ${f.work.toFixed(0)} · ${where}`, X, Y + H + 70 + i * 18);
  }
  ctx.restore();
}
