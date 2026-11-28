/**
 * Хранилище «ключ → строка» — единственное место, откуда игра читает и куда
 * пишет сохранённое. Форма та же, что у `localStorage` (`getItem`, `setItem`,
 * `removeItem`), поэтому каждый вызов в игре заменился на него простой
 * подстановкой, а не переписыванием.
 *
 * Зачем прослойка: на Яндекс Играх профиль обязан жить в облаке игрока
 * (`player.setData`), а оно асинхронное, и игра читает профиль синхронно, одной
 * строкой, при загрузке модуля. Поэтому облако не подсовывается под каждое
 * чтение: адаптер площадки (`yandex.js`) *до* загрузки игры подтягивает данные
 * в локальную копию, а дальше всё читается и пишется по-прежнему синхронно.
 * Игра о существовании облака не знает.
 *
 * По умолчанию — живой `localStorage`, без кеша: проверки в `tools/*.mjs`
 * подменяют `globalThis.localStorage` уже после загрузки модулей, и читать его
 * надо в момент вызова. Исключения при отсутствии или запрете хранилища
 * не глотаются — их ловит вызывающий, как и раньше: у каждого свой запасной
 * ответ.
 */

const live = {
  getItem: (k) => globalThis.localStorage.getItem(k),
  setItem: (k, v) => globalThis.localStorage.setItem(k, v),
  removeItem: (k) => globalThis.localStorage.removeItem(k),
};

let backend = live;

export const storage = {
  getItem: (k) => backend.getItem(k),
  setItem: (k, v) => backend.setItem(k, v),
  removeItem: (k) => backend.removeItem(k),
};

/** Подменить хранилище (адаптер площадки, проверки). `null` — вернуть живой `localStorage`. */
export function useStorage(b) {
  backend = b || live;
}
