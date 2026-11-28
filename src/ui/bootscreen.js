import { loadingArt } from '@as/ui/loading-art.js';
import { logoSvg } from '@as/ui/logo.js';
import { VERSION } from '@as/version.js';

/**
 * Загрузка при старте игры — тот же экран, что перед боем (ui/transition.js),
 * но полоса здесь настоящая: её двигает то, что действительно пришло.
 *
 * Перед боем грузить нечего, и там полоса декоративная. При старте грузится
 * почти всё: код игры (полторы сотни модулей), встроенные карты и аккаунт с
 * сервера. Каждому этапу отведён свой отрезок полосы; внутри отрезка она
 * идёт по счёту готового, а между этапами — скачком.
 *
 * Модуль сам ничего не грузит и ничего тяжёлого не импортирует: он должен
 * прийти в браузер раньше игры, иначе показывать ход загрузки было бы нечем.
 */

/* Отрезки полосы в процентах. Код — самое тяжёлое (≈1.8 МБ против десятков
   КБ карт), а аккаунт — один запрос, который ждёт не дольше пары секунд. */
const STAGES = {
  code: [0, 75],
  maps: [75, 90],
  account: [90, 100],
};

const ORDER = Object.keys(STAGES);

let percent = 0;
let current = 0;
let failed = false;

const $ = (id) => document.getElementById(id);

function paint(value) {
  $('matchLoadingFill').style.width = value + '%';
  $('matchLoadingPercent').textContent = value + '%';
  $('matchLoadingBar').setAttribute('aria-valuenow', String(value));
}

function caption(text) {
  if (text) $('matchLoadingStage').textContent = text;
}

/** Нарисовать сцену и логотип поверх того, что уже стоит в разметке. */
export function bootShow() {
  const screen = $('matchLoading');
  /* data-scene — тот же ключ, что у загрузки перед боем: первая её загрузка
     увидит, что арена уже нарисована, и не станет собирать её заново. */
  screen.dataset.scene = 'arena';
  $('matchLoadingArt').innerHTML = loadingArt('arena');
  $('matchLoadingLogo').innerHTML = logoSvg();
  $('matchLoadingVersion').textContent = 'v' + VERSION;
}

/**
 * Этап `stage` готов на долю `done` (0…1). Полоса только растёт: этапы
 * докладывают о себе независимо, и поздний отчёт прошлого этапа не должен
 * отматывать её назад.
 */
export function bootStep(stage, done, text) {
  if (failed) return;
  /* Отчёт прошлого этапа — целиком мимо, вместе с подписью: счётчик кода
     слышит и файлы карт и иначе вернул бы «Загружаем игру…» поверх «Карт». */
  const at = ORDER.indexOf(stage);
  if (at < current) return;
  current = at;
  const [a, b] = STAGES[stage];
  const value = Math.floor(a + (b - a) * Math.max(0, Math.min(1, done)));
  caption(text);
  if (value <= percent) return;
  percent = value;
  paint(percent);
}

/** Сказать, что происходит, не двигая полосу: например, «пробуем ещё раз». */
export function bootNote(text) {
  if (!failed) caption(text);
}

/** Загрузка встала насовсем. Полоса замирает там, где встала, — видно где. */
export function bootFail(text) {
  failed = true;
  $('matchLoading').classList.add('is-failed');
  caption(text);
}

/**
 * 100% и экран уходит. Пауза та же, что у загрузки перед боем: без неё
 * полная полоса не успевала бы показаться и выглядела бы как обрыв.
 */
export function bootDone() {
  paint(100);
  return new Promise((resolve) => setTimeout(() => {
    const screen = $('matchLoading');
    screen.hidden = true;
    delete screen.dataset.boot;
    $('matchLoadingStage').hidden = true;   // перед боем подписи нет: там и грузить нечего
    resolve();
  }, 160));
}
