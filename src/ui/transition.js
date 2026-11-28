import { LOADING_SCENES, loadingArt } from '@as/ui/loading-art.js';
import { logoSvg } from '@as/ui/logo.js';

/**
 * Декоративная загрузка: следующий экран запускается ровно один раз после 100%.
 * `next` — функция или промис функции. Промис — загрузка, которая чего-то
 * ждёт (сетевой бой ждёт go от сервера): полоса замирает перед 100%, пока
 * он не разрешится. Разрешился — экран снимается сразу, в той же задаче:
 * за go следом идут снимки боя, и первый, полный, пропустить нельзя, —
 * а разрешился null (поиск отменили) — снимается без запуска.
 * Возвращает false, если загрузка уже шла и эта не началась.
 */
let active = false;
// Сцены идут по очереди со случайной первой: при случайном выборе каждый
// раз одна и та же выпадала бы по три раза подряд и вторую не замечали бы.
// Пока сцена в ротации одна, очередь просто всегда отдаёт её.
let turn = Math.floor(Math.random() * LOADING_SCENES.length);

export function loadingTransition(next) {
  if (active) return false;
  active = true;
  const screen = document.getElementById('matchLoading');
  const bar = document.getElementById('matchLoadingBar');
  const fill = document.getElementById('matchLoadingFill');
  const label = document.getElementById('matchLoadingPercent');
  const paint = (value) => {
    fill.style.width = value + '%';
    label.textContent = value + '%';
    bar.setAttribute('aria-valuenow', String(value));
  };
  paint(0);
  screen.hidden = false;
  // SVG масштабируется сам: при resize перерисовывать нечего, а сцена
  // меняется только от загрузки к загрузке.
  const scene = LOADING_SCENES[turn++ % LOADING_SCENES.length];
  if (screen.dataset.scene !== scene) {
    screen.dataset.scene = scene;
    document.getElementById('matchLoadingArt').innerHTML = loadingArt(scene);
  }
  const logo = document.getElementById('matchLoadingLogo');
  if (!logo.firstChild) logo.innerHTML = logoSvg();
  // Оверлей блокирует мышь, blur снимает фокус с кнопки под ним для клавиатуры.
  document.activeElement?.blur();
  const covered = [...document.body.children].filter(node => node !== screen);
  const inertBefore = covered.map(node => node.inert);
  covered.forEach(node => { node.inert = true; });
  const release = () => covered.forEach((node, i) => { node.inert = inertBefore[i]; });
  let done = false;
  const finish = (run) => {
    if (done) return;
    done = true;
    release();
    try { run?.(); }
    finally {
      screen.hidden = true;
      active = false;
    }
  };
  const waiting = typeof next === 'function' ? null : Promise.resolve(next);
  waiting?.then((run) => {
    if (run) paint(100);
    finish(run);
  });
  let percent = 0;
  const stall = Math.random() < 0.4;
  const stopAt = 94 + Math.floor(Math.random() * 6);
  let stalled = false;
  const tick = () => {
    if (done) return;
    // Ждущая замирает там же, где обычная: снаружи это та же «долгая
    // последняя доля», а не отдельный экран ожидания.
    if (waiting && percent >= stopAt) return;
    const limit = (stall && !stalled) || waiting ? stopAt : 100;
    percent = Math.min(limit, percent + 2 + Math.floor(Math.random() * 13));
    paint(percent);
    if (percent === 100) {
      setTimeout(() => finish(next), 160);
      return;
    }
    let delay = 55 + Math.random() * 120;
    if (stall && !stalled && percent === stopAt) {
      stalled = true;
      delay = 450 + Math.random() * 100;
    }
    setTimeout(tick, delay);
  };
  setTimeout(tick, 180);
  return true;
}
