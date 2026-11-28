/**
 * «Сообщить о проблеме» из настроек: текст игрока уходит в админ-панель,
 * вкладка «Отчёты» (server/reports.js). Сам по себе текст «не работает
 * супер» почти ничего не говорит, поэтому к нему прикладывается то, что
 * игрок описать не сможет: версия, браузер, экран, последние ошибки
 * (net/reports.js). Что прикладывается — написано прямо в окне: игрок
 * должен знать, что отправляет.
 *
 * Окно — того же вида, что окна экрана бойца (.hero-modal): своё оформление
 * ради одной формы было бы вторым стилем окон на одну игру.
 */
import { Reports } from '@as/net/reports.js';
import { Sfx } from '@as/core/audio.js';

const TEXT_MIN = 5;
const TEXT_MAX = 2000;
/* Между отправками. Второе «не работает» подряд ничего не добавит, а
   случайный двойной тап не должен присылать два отчёта. */
const PAUSE_MS = 30 * 1000;
let lastSent = 0;
/* Недописанное переживает закрытие окна: закрыли, чтобы проверить ещё
   раз, — вернулись к своему тексту. */
let draft = '';

export function openReport(screen) {
  const layer = document.createElement('div');
  layer.className = 'hero-modal report-modal';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', 'Сообщить о проблеме');
  const panel = document.createElement('div');
  panel.className = 'hero-modal-panel';
  const head = document.createElement('div');
  head.className = 'hero-modal-head';
  const h = document.createElement('h2');
  h.textContent = 'СООБЩИТЬ О ПРОБЛЕМЕ';
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'btn btn--red hero-modal-close';
  x.setAttribute('aria-label', 'Закрыть');
  x.textContent = '✕';
  head.append(h, x);

  const body = document.createElement('div');
  body.className = 'hero-modal-body report-body';
  const text = document.createElement('textarea');
  text.className = 'adm-input adm-text report-text';
  text.maxLength = TEXT_MAX;
  text.rows = 5;
  text.value = draft;
  text.placeholder = 'Что случилось? Что ты делал перед этим? Какой был режим и боец?';
  const note = document.createElement('p');
  note.className = 'setting-note';
  note.textContent = 'Вместе с текстом уйдут версия игры, браузер, размер экрана, твой тег и последние ошибки игры, если они были. '
    + 'Ответ, если он понадобится, придёт письмом в игровую почту.';
  const say = document.createElement('div');
  say.className = 'adm-say';
  say.hidden = true;
  const send = document.createElement('button');
  send.type = 'button';
  send.className = 'btn btn--green';
  send.textContent = 'ОТПРАВИТЬ';
  const row = document.createElement('div');
  row.className = 'report-row';
  row.appendChild(send);
  body.append(text, note, say, row);
  panel.append(head, body);
  layer.appendChild(panel);

  const tell = (msg, good) => {
    say.hidden = false;
    say.textContent = msg;
    say.classList.toggle('is-good', good);
  };
  const close = () => layer.remove();
  text.oninput = () => { draft = text.value; };
  x.onclick = () => { Sfx.tap(); close(); };
  layer.onclick = (e) => { if (e.target === layer) close(); };
  layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  send.onclick = async () => {
    Sfx.tap();
    const t = text.value.trim();
    if (t.length < TEXT_MIN) { tell('Опиши проблему хотя бы парой слов', false); return; }
    if (Date.now() - lastSent < PAUSE_MS) { tell('Сообщение уже ушло — подожди полминуты перед следующим', false); return; }
    send.disabled = true;
    const r = await Reports.send(t);
    send.disabled = false;
    if (!r.ok) { tell(r.why || 'Не получилось отправить — попробуй позже', false); return; }
    lastSent = Date.now();
    draft = '';
    text.value = '';
    tell('Спасибо! Сообщение отправлено.', true);
  };

  screen.appendChild(layer);
  text.focus();
}
