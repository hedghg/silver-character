/**
 * Игровой цикл с фиксированным шагом симуляции и интерполяцией рендера.
 * update(step) вызывается ровно 60 раз в секунду игрового времени,
 * render(alpha, realDt) — раз на кадр, alpha = доля до следующего шага.
 *
 * Время, которое цикл выбросил — фриз длиннее четверти секунды, свёрнутая
 * вкладка, — он считает в шагах (`lost`). Одиночной игре до него дела нет,
 * а сетевой бой нумерует свои кадры по времени, а не по шагам (net/client.js):
 * выброшенные шаги для сервера — кадры, которых не было, а не опоздание.
 */
export function startLoop(update, render, step = 1 / 60) {
  let last = performance.now();
  let acc = 0;
  let raf = 0;
  let lost = 0;
  let frozen = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    /* Пауза площадки (реклама): мир не идёт и не рисуется. Время при этом
       не копится — иначе после рекламы мир прокрутил бы всё, что пропустил. */
    if (frozen) { last = now; return; }
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) {                // не даём «спирали смерти» после фризов
      lost += (dt - 0.25) / step;
      dt = 0.25;
    }
    acc += dt;
    let guard = 0;
    while (acc >= step && guard++ < 5) {
      update(step);
      acc -= step;
    }
    // alpha ограничиваем единицей: аккумулятор мог не разгрестись за 5 шагов,
    // и тогда acc / step вылезает за 1 — интерполяция превращается
    // в экстраполяцию, а из неё лезут отрицательные радиусы и рывки картинки
    render(Math.min(1, acc / step), dt);
  }

  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const now = performance.now();
    lost += ((now - last) / 1000 + acc) / step;
    last = now;
    acc = 0;
  });

  return {
    stop() { cancelAnimationFrame(raf); },
    /** Заморозить мир и отрисовку (platform/hold.js); время простоя не наверстывается. */
    freeze(on) { frozen = !!on; if (!on) { last = performance.now(); acc = 0; } },
    /** Сколько шагов выброшено с начала: фризы и свёрнутая вкладка. */
    get lost() { return lost; },
  };
}
