/**
 * Полный экран. Отдельно от меню, потому что просят его в двух местах:
 * переключателем в настройках и предложением при входе с телефона
 * (ui/firstrun.js). Браузер разрешает его только в ответ на жест — оба
 * места зовут `enterFullscreen` прямо из нажатия.
 */

export const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
/* На iPhone Safari полноэкранного режима для страницы нет вовсе. */
export const fullscreenSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

export async function enterFullscreen() {
  try {
    const root = document.documentElement;
    await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
    /* На телефоне кадр горизонтальный, и в полном экране его стоит там
       и удержать. Не везде это разрешено — отказ не ошибка. */
    await screen.orientation?.lock?.('landscape').catch(() => {});
  } catch { /* браузер отказал — остаёмся в окне */ }
}

export async function toggleFullscreen() {
  if (!fullscreenElement()) return enterFullscreen();
  try {
    await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  } catch { /* уже вышли жестом системы */ }
}
