/**
 * Что сейчас держит игру тихой или остановленной. Причин несколько, и они
 * независимы: вкладку свернули, окно потеряло фокус, идёт реклама,
 * площадка попросила паузу. Игра звучит и идёт, только когда не держит ни одна —
 * поэтому причины не флаг, а набор: реклама закрылась, а вкладка всё ещё
 * свёрнута — тишина остаётся.
 *
 * Звук глушат любые причины (пункт 1.3 требований Яндекс Игр — при потере
 * фокуса звук останавливается). Мир замирает только на рекламе и по просьбе
 * площадки (4.7): свёрнутую вкладку браузер и так не рисует, а бой с ботами,
 * поставленный на паузу от одного клика мимо окна, был бы хуже тишины.
 */

const SIM_REASONS = new Set(['ad', 'platform']);

const reasons = new Set();
const subs = [];

const state = () => ({ silent: reasons.size > 0, frozen: [...reasons].some((r) => SIM_REASONS.has(r)) });

function notify() {
  const s = state();
  for (const fn of subs) fn(s);
}

export function holdOn(reason) {
  if (reasons.has(reason)) return;
  reasons.add(reason);
  notify();
}

export function holdOff(reason) {
  if (reasons.delete(reason)) notify();
}

export const holding = () => state();

/** Подписка: `fn({ silent, frozen })` — на каждое изменение набора причин. */
export function onHold(fn) {
  subs.push(fn);
}

/**
 * Следить за фокусом страницы. Включается только там, где площадка этого
 * требует (`features.quiet`): на сайте звук, играющий в соседней вкладке, —
 * привычное поведение, и ломать его без нужды не стоит.
 */
export function watchFocus(doc = globalThis.document, win = globalThis) {
  if (!doc || !win?.addEventListener) return;
  const sync = () => (doc.hidden ? holdOn('hidden') : holdOff('hidden'));
  doc.addEventListener('visibilitychange', sync);
  win.addEventListener('blur', () => holdOn('blur'));
  win.addEventListener('focus', () => holdOff('blur'));
  sync();
}
