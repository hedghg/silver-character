import { Profile } from '@as/ui/profile.js';
import { Account } from '@as/net/account.js';
import { letterFor } from '@as/progression/mail.js';
import { timeAgo } from '@as/progression/battlelog.js';
import { openBox, openBoxes } from '@as/ui/boxopen.js';
import { faceOf } from '@as/ui/pass.js';
import { layer } from '@as/ui/road.js';
import { openId } from '@as/ui/account-ui.js';
import { Sfx } from '@as/core/audio.js';

/**
 * Страница почты. Одна вкладка — «Личные»: клубной почты у нас нет, клубов
 * тоже, и вкладка, в которую нечего положить, выглядела бы поломкой. Шапку
 * вкладки всё же рисуем: число на ней — то же, что на плитке главного
 * экрана, и видно, откуда оно взялось.
 *
 * Письма и их награды — progression/mail.js, что пришло и что забрано —
 * профиль. Здесь только вид. Страница собирается заново на каждый заход
 * и после каждого «Получить»: писем единицы, точечно обновлять незачем.
 *
 * Гостю сверху висит подсказка «привяжи логин». Это не письмо: она не
 * хранится и не считается на плитке — она верна, пока верно условие, и
 * исчезает сама, как только логин привязан и пришло настоящее письмо.
 */

let hooks = {};

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * Крючки от menu.js: `onChange` — перерисовать кошельки и значки главного
 * экрана после награды. `open` — это заход на страницу, а не перерисовка:
 * только заход отмечает письма прочитанными.
 */
export function refreshInboxPage(opts = hooks) {
  const { open = false, ...rest } = opts;
  hooks = rest;
  const root = document.getElementById('inboxContent');
  if (!root) return;
  /* Непрочитанные запоминаются до отметки: «НОВОЕ!» должно висеть над
     тем, что пришло с прошлого захода, всё время, пока страница открыта. */
  const fresh = new Set(Profile.mail.filter((m) => !m.read).map((m) => m.id));
  if (open) {
    Profile.readMail();
    hooks.onChange?.();
    root.dataset.fresh = [...fresh].join(' ');
  }
  /* Пришедшее, пока страница открыта (привязали логин прямо отсюда), —
     тоже новое: прочитанным его отметит следующий заход. */
  const unread = new Set([...(root.dataset.fresh || '').split(' ').filter(Boolean), ...fresh]);
  paint(root, unread);
}

function paint(root, unread) {
  const box = node('div', 'ib');
  const tabs = node('div', 'ib-tabs');
  const tab = node('div', 'ib-tab', 'ЛИЧНЫЕ');
  const waiting = Profile.mailWaiting;
  if (waiting) tab.append(node('span', 'ib-count', String(waiting)));
  tabs.append(tab);

  const list = node('div', 'ib-list');
  if (Account.linked && !Account.login) list.append(bindHint());
  const mail = Profile.mail;
  let marked = false;
  for (const m of mail) {
    /* Одна плашка «НОВОЕ!» над первым непрочитанным, как в жанре: письма
       идут новыми вверх, и всё, что выше неё, — тоже новое. */
    if (unread.has(m.id) && !marked) {
      list.append(node('div', 'ib-new', 'НОВОЕ!'));
      marked = true;
    }
    list.append(letterCard(m));
  }
  if (!list.children.length) list.append(node('p', 'ib-empty', 'Писем пока нет. Сюда приходят новости и подарки.'));

  box.append(tabs, list);
  root.replaceChildren(box);
}

function letterCard(m) {
  const letter = letterFor(m);
  const card = node('article', 'ib-card');
  const head = node('div', 'ib-head');
  head.append(node('b', 'ib-from', letter.from), node('small', 'ib-ago', timeAgo(m.at)));
  const body = node('div', 'ib-body');
  const text = node('div', 'ib-text');
  if (letter.title) text.append(node('h3', 'ib-title', letter.title));
  if (letter.text) text.append(node('p', '', letter.text));
  /* Подарки админа видно ещё до «Получить»: что в письме, должно быть
     понятно из письма, а не из ящика. */
  if (letter.reward?.kind === 'gifts') text.append(giftStrip(letter.reward.list));
  body.append(text);
  if (letter.reward) body.append(m.claimed ? node('span', 'ib-done', 'ПОЛУЧЕНО') : claimButton(m.id));
  card.append(head, body);
  return card;
}

function claimButton(id) {
  const b = node('button', 'btn btn--gold ib-claim', 'ПОЛУЧИТЬ');
  b.type = 'button';
  b.onclick = () => {
    Sfx.tap();
    const r = Profile.claimMail(id);
    /* Начислено уже здесь: и значок, и страница под ящиком — сразу
       с «ПОЛУЧЕНО», а не после того, как ящик досмотрят. */
    refreshInboxPage();
    hooks.onChange?.();
    if (r?.loot) openBox({ kind: r.loot.kind, loot: r.loot });
    if (r?.got) showGot(r.got);
  };
  return b;
}

/* Валюты — плиткой «ТЫ ПОЛУЧИЛ», как в пассе; ящики — сразу экраном
   открытия, после плитки. */
function showGot(got) {
  const boxes = () => { if (got.boxes.length) openBoxes(got.boxes, () => hooks.onChange?.()); };
  if (!got.items.length) { boxes(); return; }
  Sfx.cheer();
  const grid = node('div', 'bp-got');
  for (const it of got.items) {
    const f = faceOf(it, 64);
    const tile = node('div', 'bp-got-tile');
    tile.append(f.art(), node('b', '', f.title), node('small', '', f.label));
    grid.appendChild(tile);
  }
  if (got.boxes.length) grid.appendChild(node('p', 'bp-got-note', 'Дальше — ящики.'));
  layer('ТЫ ПОЛУЧИЛ:', grid, [['ОТЛИЧНО', 'btn--gold', boxes]], 's-inbox');
}

function giftStrip(list) {
  const strip = node('div', 'ib-gifts');
  for (const g of list) {
    const f = faceOf(g, 30);
    const chip = node('span', 'ib-gift');
    chip.append(f.art(), node('b', '', f.title));
    strip.appendChild(chip);
  }
  return strip;
}

function bindHint() {
  const card = node('article', 'ib-card ib-card--hint');
  const head = node('div', 'ib-head');
  head.append(node('b', 'ib-from', 'AzureStars'));
  const body = node('div', 'ib-body');
  const text = node('div', 'ib-text');
  text.append(
    node('h3', 'ib-title', 'ПРИВЯЖИ ЛОГИН — ПОЛУЧИ КОРЖИКА'),
    node('p', '', 'Пока ты гость, прогресс живёт только на этом устройстве. Привяжи логин — и в почту придёт Коржик, прокачанный до максимума, со всеми звёздными силами.'),
  );
  const go = node('button', 'btn btn--green ib-claim', 'ПРИВЯЗАТЬ');
  go.type = 'button';
  go.onclick = () => { Sfx.tap(); openId({ tab: 'login' }); };
  body.append(text, go);
  card.append(head, body);
  return card;
}
