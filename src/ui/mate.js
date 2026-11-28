/**
 * Окошко у бойца-соседа на главном экране: нажал на друга в комнате — рядом
 * с ним всплывает короткое меню, как у строки друга (ui/friends.js).
 * «Предложить бойца» — любому в команде; «Исключить» — только хозяину
 * (server/rooms.js проверяет то же): нажатие мимо стоило бы человеку места,
 * поэтому исключение переспрашивает прямо в окошке.
 *
 * Что предложить и кому, решает не окошко: оно отдаёт человека наружу
 * (`offer`), а выбор бойца — экран сетки в menu.js.
 */
import { Sfx } from '@as/core/audio.js';

const node = (tag, cls = '', text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

function button(text, cls, fn) {
  const b = node('button', 'btn ' + cls, text);
  b.type = 'button';
  b.onclick = () => { Sfx.tap(); fn(b); };
  return b;
}

/**
 * `net` — комната (ui/netroom.js), `stage` — куда класть окошко,
 * `offer(p)` — выбрать бойца для человека `p`.
 */
export function makeMate({ net, stage, offer }) {
  let pop = null;

  function close() {
    if (!pop) return;
    const old = pop;
    pop = null;
    old.classList.add('out');
    setTimeout(() => old.remove(), 160);
  }

  /** Окошко у человека `p` из комнаты; `anchor` — его боец на экране. */
  function open(p, anchor) {
    close();
    const room = net.room;
    if (!room) return;
    const layer = node('div', 'fr-pop-layer');
    const box = node('div', 'fr-pop');
    box.setAttribute('role', 'menu');
    const head = node('div', 'fr-pop-head');
    head.append(node('b', '', p.name));
    const actions = node('div', 'fr-pop-body');

    const give = button('ПРЕДЛОЖИТЬ БОЙЦА', 'btn--gold', () => { close(); offer(p); });
    /* В бою бойцов не меняют, а ушедшего без связи ответа не дождёшься. */
    give.disabled = room.playing || p.away;
    actions.append(give);

    if (room.host === net.id) {
      const kick = button('ИСКЛЮЧИТЬ', 'btn--red', () => {
        const sure = node('div', 'fr-pop-body fr-pop-sure');
        sure.append(node('p', '', `Исключить ${p.name} из команды?`));
        const pair = node('div', 'fr-pop-pair');
        pair.append(
          button('НЕТ', '', () => { sure.replaceWith(actions); give.focus(); }),
          button('ДА', 'btn--red', () => { close(); net.kick(p.id); }),
        );
        sure.append(pair);
        actions.replaceWith(sure);
        pair.firstChild.focus();
      });
      kick.disabled = room.playing;
      actions.append(kick);
    }

    box.append(head, actions);
    layer.append(box);
    layer.onclick = (e) => { if (e.target === layer) close(); };
    layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    stage.append(layer);

    /* Окошко встаёт сбоку от бойца: на главном над ним и под ним занято
       плашкой и именем. Координаты — в пикселях сцены: она масштабирована
       целиком. Не помещается справа — встаёт слева. */
    const k = stage.getBoundingClientRect().width / stage.offsetWidth || 1;
    const base = stage.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const mid = (at.left + at.right) / 2 - base.left;
    const wide = box.offsetWidth;
    const toRight = mid / k + wide + 40 < stage.offsetWidth - 10 && mid / k < stage.offsetWidth / 2;
    const left = toRight ? (at.right - base.left) / k - 60 : (at.left - base.left) / k - wide + 60;
    box.style.left = Math.max(10, Math.min(stage.offsetWidth - wide - 10, left)) + 'px';
    box.style.top = Math.max(10, Math.min(stage.offsetHeight - box.offsetHeight - 10, (at.top - base.top) / k + 150)) + 'px';
    pop = layer;
    give.disabled ? actions.querySelector('button:not(:disabled)')?.focus() : give.focus();
  }

  return { open, close };
}
