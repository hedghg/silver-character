/**
 * Полоса зрителя: выбывший из сетевого столкновения смотрит бой дальше
 * (net/client.js), и ему нужно знать три вещи — какое у него место, за кем
 * идёт камера и как уйти к итогу, не дожидаясь конца.
 *
 * DOM, а не холст, по той же причине, что у кнопки пинов: у полосы есть
 * кнопка, а на холсте её пришлось бы рисовать и ловить нажатие самим —
 * и отдельно для мыши, пальца и клавиатуры.
 */

let node = null;
let shown = '';
let keys = false;

/** Полоса по состоянию матча. Зовётся каждый кадр, см. main.js. */
export function syncWatch(game) {
  const net = game?.net;
  if (!net?.watching || game.finished) {
    if (node) { node.remove(); node = null; shown = ''; }
    return;
  }
  if (!node?.isConnected) {
    node = document.createElement('div');
    node.className = 'watch-bar';
    node.innerHTML = '<span></span><button type="button">К ИТОГУ</button>';
    node.lastChild.onclick = () => net.leave();
    /* Без фокуса, как кнопка пинов: пробел и Enter — клавиши боя, и
       нажатые по привычке, они не должны уводить из матча. */
    node.lastChild.tabIndex = -1;
    document.body.appendChild(node);
    shown = '';
    if (!keys) { keys = true; addEventListener('keydown', onKey); }
  }
  const r = net.result;
  const who = game.spectator ? ' · смотришь: ' + game.spectator.name : '';
  const text = r.title + ' · место ' + r.place + who;
  if (text === shown) return;
  node.firstChild.textContent = text;
  shown = text;
}

/* Escape — тот же выход к итогу, что и кнопка: мышью до неё тянуться,
   когда рука на клавиатуре, незачем. */
function onKey(e) {
  if (e.key !== 'Escape' || !node) return;
  node.lastChild.click();
}
