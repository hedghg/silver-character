import { Replay } from '@as/core/replay.js';

/**
 * Красная точка «идёт запись» (L).
 *
 * Это DOM поверх всего, а не рисунок на канвасе, и причина ровно одна:
 * в лобби канвас закрыт экраном меню целиком. Нарисованная на нём метка
 * честно рисовалась и была не видна — то есть ровно там, где она нужнее
 * всего, её и не было. Запись живёт весь сеанс и переживает возврат в меню;
 * отыграв пятнадцать минут и обнаружив, что писалось не всё, человек второй
 * раз играть не сядет.
 *
 * Слой стоит в углу ОКНА, а не кадра: это не часть игры и не должно ездить
 * вместе с камерой и полями.
 */

let node = null;
let shown = '';

/** Метка по состоянию записи. Зовётся каждый кадр, см. main.js. */
export function syncRecording() {
  if (!Replay.active) {
    if (node) { node.remove(); node = null; shown = ''; }
    return;
  }
  /* `isConnected`, а не просто «узел есть»: экран меню перестраивает тело
     страницы, и узел может оказаться выброшенным, пока ссылка на него цела.
     Тогда метка тихо пропадает — ровно та беда, от которой этот файл. */
  if (!node?.isConnected) {
    node = document.createElement('div');
    node.className = 'rec-badge';
    node.innerHTML = '<i></i><span></span>';
    document.body.appendChild(node);
    shown = '';                 // у нового узла подписи ещё нет
  }
  const s = Replay.seconds;
  /* Текст трогается раз в секунду, а не 60 раз: мигание держит CSS. */
  const text = 'ЗАПИСЬ · ' + Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') +
    ' · матчей ' + Replay.matches + ' · L — сохранить';
  if (text === shown) return;
  node.lastChild.textContent = text;
  shown = text;
}
