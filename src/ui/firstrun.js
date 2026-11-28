/**
 * Первый вход: предложение полного экрана на телефоне и обучение до экрана
 * имени. Порядок — main.js; здесь то, что показывается и что запоминается.
 */
import { storage } from '@as/platform/index.js';
import { fullscreenElement, fullscreenSupported, enterFullscreen } from '@as/ui/fullscreen.js';
import { Sfx } from '@as/core/audio.js';
import { iconEl } from '@as/ui/icons.js';

const TUTORIAL_KEY = 'azurestars.tutorial';   // обучение пройдено или пропущено
const FS_KEY = 'azurestars.fsAsk';            // «больше не спрашивать» про полный экран
const HOME_KEY = 'azurestars.homeHint';       // совет про экран «Домой» уже показан

const LEAVE_MS = 420;   // как у экрана имени: столько длится .leaving в game.css

const read = (k) => { try { return storage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { storage.setItem(k, v); } catch { /* приватный режим */ } };

const node = (tag, cls = '', text = '') => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};

export const tutorialDone = () => read(TUTORIAL_KEY) === '1';
export const markTutorialDone = () => write(TUTORIAL_KEY, '1');

/* Страница, добавленная на экран «Домой», и так без панелей браузера. */
const standalone = () => navigator.standalone === true ||
  (typeof matchMedia === 'function' && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);

const ios = () => /iPhone|iPod/.test(navigator.userAgent);

/**
 * На телефоне — предложить полный экран. Панели браузера съедают у
 * горизонтального телефона до трети высоты, и кнопки супера и атаки
 * оказываются у самой кромки под ними. Спрашиваем при каждом входе, а не
 * однажды: браузер полный экран между заходами не помнит. Кто не хочет —
 * «больше не спрашивать».
 *
 * На iPhone полного экрана для страниц нет — там однажды советуем добавить
 * игру на экран «Домой»: оттуда она открывается без панелей.
 */
export function offerFullscreen(touch) {
  if (!touch || standalone() || fullscreenElement()) return Promise.resolve();
  if (fullscreenSupported()) {
    if (read(FS_KEY) === 'no') return Promise.resolve();
    return ask({
      title: 'ВО ВЕСЬ ЭКРАН?',
      text: 'Панели браузера не будут закрывать арену, а джойстики лягут под большие пальцы.',
      yes: 'ВО ВЕСЬ ЭКРАН', no: 'НЕ СЕЙЧАС', never: 'Больше не спрашивать',
      onYes: enterFullscreen, onNever: () => write(FS_KEY, 'no'),
    });
  }
  if (!ios() || read(HOME_KEY)) return Promise.resolve();
  write(HOME_KEY, '1');
  return ask({
    title: 'ИГРАЙ БЕЗ ПАНЕЛЕЙ',
    text: 'Нажми «Поделиться» и «На экран „Домой“» — оттуда игра откроется на весь экран.',
    yes: 'ПОНЯТНО',
  });
}

function ask({ icon = 'fullscreen', title, text, yes, no, never, onYes, onNever }) {
  return new Promise((done) => {
    const root = node('section', 'screen fs-ask');
    const card = node('div', 'fs-card');
    card.append(iconEl(icon, 64), node('h2', 'fs-title', title), node('p', 'fs-text', text));
    const row = node('div', 'fs-row');
    const ok = node('button', 'btn btn--green fs-yes', yes);
    row.append(ok);
    let skip = null;
    if (no) { skip = node('button', 'btn btn--ghost', no); row.append(skip); }
    card.append(row);
    let not = null;
    if (never) { not = node('button', 'fs-never', never); card.append(not); }
    root.append(card);
    document.getElementById('stage').appendChild(root);

    const close = () => {
      root.classList.add('leaving');
      setTimeout(() => { root.remove(); done(); }, LEAVE_MS);
    };
    /* Жест должен дойти до запроса полного экрана без единого await
       перед ним — иначе браузер сочтёт его не ответом на нажатие. */
    ok.onclick = () => { Sfx.tap(); onYes?.(); close(); };
    if (skip) skip.onclick = () => { Sfx.tap(); close(); };
    if (not) not.onclick = () => { Sfx.tap(); onNever?.(); close(); };
  });
}

/**
 * Обучение. `play(onEnd)` запускает бой и зовёт onEnd, когда он кончился
 * или его прервали; `stop()` прерывает. Кнопка «пропустить» — для тех, кто
 * уже играл и пришёл с нового устройства: войти в свой аккаунт можно только
 * с экрана имени, и держать их перед ним минуту незачем. Пропущенное
 * считается пройденным — второй раз не предложим.
 */
export function runTutorial({ play, stop }) {
  return new Promise((done) => {
    const skip = node('button', 'tut-skip', 'ПРОПУСТИТЬ');
    skip.type = 'button';
    document.body.appendChild(skip);
    skip.onclick = () => { Sfx.tap(); stop(); };
    play(() => {
      skip.remove();
      markTutorialDone();
      done();
    });
  });
}
