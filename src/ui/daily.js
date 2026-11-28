import { storage } from '@as/platform/index.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl } from '@as/ui/icons.js';
import { boxCanvas } from '@as/ui/boxart.js';
import { Sfx } from '@as/core/audio.js';
import { WIN_REWARDS } from '@as/progression/daily.js';

/**
 * Награды за победы дня на главном экране: полоса из шести сегментов над
 * кнопкой боя и плашка с самими наградами, которая раскрывается по нажатию.
 * Награда выдаётся сама по итогам матча (Profile.award) — здесь только
 * показ, поэтому ни «забрать», ни числа в сегментах не нужны.
 *
 * Свёрнутое/раскрытое помнится на устройстве: это удобство одного экрана, а
 * не часть профиля, и ехать на сервер ему незачем.
 */

const OPEN_KEY = 'azurestars.dailyOpen';

const readOpen = () => {
  try { return storage.getItem(OPEN_KEY) === '1'; } catch { return false; }
};
const writeOpen = (on) => {
  try { storage.setItem(OPEN_KEY, on ? '1' : '0'); } catch { /* не судьба */ }
};

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* Картинка награды. Ящик рисуется чуть уже плитки: холст шире неё вылезал
   вбок и сдвигал ящик с середины. */
function art(item, big) {
  if (item.kind === 'box') return boxCanvas(item.size, big ? 52 : 44, big ? 50 : 42);
  return iconEl(item.kind === 'power' ? 'power' : 'coin', big ? 40 : 34);
}

export function makeDaily({ root }) {
  const pop = node('div', 'dl-pop');
  const bar = node('button', 'dl-bar');
  bar.type = 'button';
  const track = node('span', 'dl-track');
  const next = node('span', 'dl-next');
  const arrow = node('span', 'dl-arr');
  bar.append(track, next, arrow);
  root.replaceChildren(pop, bar);

  let open = readOpen();
  /* Сколько побед было нарисовано в прошлый раз: сегмент, которого с тех пор
     прибавилось, заливается анимацией. При первой отрисовке сравнивать не с чем. */
  let shown = null;

  const setOpen = (on) => {
    open = on;
    pop.hidden = !on;
    bar.setAttribute('aria-expanded', String(on));
    arrow.textContent = on ? '▼' : '▲';
  };
  bar.onclick = () => {
    Sfx.tap();
    setOpen(!open);
    writeOpen(open);
  };

  function paint() {
    const { wins } = Profile.daily();
    const fresh = shown === null ? -1 : shown < wins ? wins - 1 : -1;
    shown = wins;
    const total = WIN_REWARDS.length;

    track.replaceChildren(...WIN_REWARDS.map((_, i) => node('i', 'dl-seg'
      + (i < wins ? ' on' : '') + (i === wins ? ' next' : '') + (i === fresh ? ' fresh' : ''))));
    next.replaceChildren(wins < total ? art(WIN_REWARDS[wins], false) : node('span', 'dl-done', '✓'));
    bar.setAttribute('aria-label', wins < total
      ? `Награды за победы: ${wins} из ${total}, следующая — ${rewardName(WIN_REWARDS[wins])}`
      : 'Награды за победы: все шесть получены');

    pop.replaceChildren(...WIN_REWARDS.map((item, i) => {
      const slot = node('div', 'dl-slot' + (i < wins ? ' got' : '') + (i === wins ? ' next' : '') + (i === total - 1 ? ' last' : ''));
      slot.appendChild(art(item, i === wins));
      if (item.kind !== 'box') slot.appendChild(node('span', 'dl-amt', String(item.amount)));
      if (i < wins) slot.appendChild(node('span', 'dl-tick', '✓'));
      return slot;
    }));
    setOpen(open);
  }

  return { paint };
}

function rewardName(item) {
  if (item.kind === 'coins') return `${item.amount} монет`;
  if (item.kind === 'power') return `${item.amount} очков силы`;
  return item.size === 'big' ? 'большой ящик' : 'маленький ящик';
}
