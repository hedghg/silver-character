import { BOX_ORDER } from '@as/progression/boxes.js';

/**
 * Почта: какие письма бывают, кому они положены и что в них лежит. Здесь
 * только каталог и правила — ни профиля, ни экрана, как у ящиков: поэтому
 * «кому положено» проверяется в Node без сервера и без страницы. Этот же
 * файл проверяет письма от админа на сервере (server/admin.js): правило
 * «какое письмо годное» одно для того, кто шлёт, и для того, кто получает.
 *
 * Писем два рода.
 *  - Из каталога: в профиле только `{ id, at, read, claimed }`, текст и
 *    награда живут здесь. Исправленная опечатка доходит и до тех, кому
 *    письмо пришло раньше, а вписанная руками награда ничего не даёт —
 *    такого письма в каталоге нет.
 *  - От админа (`adm-…`): текст и подарки едут в самой правке и хранятся
 *    в письме — каталога для них нет, каждое пишется руками. Подарки
 *    только из короткого списка (GIFT_KINDS и ящики): письмо — не вторая
 *    админ-выдача, бойцов и уровни задают в карточке игрока.
 *
 * Письмо кладётся в ящик один раз и навсегда. Условие проверяется при каждой
 * перемене аккаунта, но повторно письмо не приходит — даже забранное: иначе
 * выход и новая привязка раздавали бы награду по кругу.
 */

/* Награда за логин — Коржик сразу на максимуме. Боец мифический, из ящика
   выпадает на сотни открытий вперёд, и именно поэтому он — повод привязать
   логин: прогресс, ради которого стоит защищать аккаунт, появляется сразу. */
export const LETTERS = {
  'bind-korzhik': {
    from: 'AzureStars',
    title: 'ЛОГИН ПРИВЯЗАН',
    text: 'Спасибо, что защитил аккаунт! Твой прогресс теперь хранится на сервере. В подарок — Коржик, прокачанный до максимума, со всеми звёздными силами.',
    reward: { kind: 'maxhero', hero: 'korzhik' },
  },
};

/* Письма «с обновлением»: `update: true` — положено каждому, кто ещё не получал,
   без сервера и логина (у сборки для Яндекса их нет). С каждым выпуском
   в каталог добавляется одна такая запись, и текст пишется как короткая
   записка от автора, а не пересказ новостей. `only` — площадка, как
   у статей (news/articles.js); без поля — на сайте. */
LETTERS['upd-1-0'] = {
  from: 'AzureStars',
  title: 'ДОБРО ПОЖАЛОВАТЬ В 1.0',
  text: 'Спасибо, что ты с нами с первого выпуска! Держи небольшой подарок на старт: монеты и большой ящик. Заходи за ежедневной наградой и пиши, что стоит поправить.',
  reward: { kind: 'gifts', list: [{ kind: 'coins', amount: 300 }, { kind: 'box', size: 'big' }] },
  update: true,
  only: 'yandex',
};

export const letterOf = (id) => (Object.hasOwn(LETTERS, id) ? LETTERS[id] : null);

/**
 * Какие письма положены игроку сейчас. `login` — привязанный логин (пусто —
 * гость). Отвечает id писем; кто из них уже лежит в ящике — решает профиль.
 */
export function dueLetters({ login = '', platform = 'web' } = {}) {
  const due = [];
  if (login) due.push('bind-korzhik');
  for (const [id, l] of Object.entries(LETTERS)) {
    if (l.update && (l.only || 'web') === platform) due.push(id);
  }
  return due;
}

/* ---- письма от админа ---- */

export const ADMIN_PREFIX = 'adm-';
export const TITLE_MAX = 40;
export const TEXT_MAX = 400;
export const GIFTS_MAX = 6;
/* Потолок одного подарка — тот же смысл, что у выдачи в панели: число
   крупнее — опечатка на лишний ноль, а не щедрость. */
export const GIFT_MAX = 1_000_000;
export const GIFT_KINDS = ['coins', 'gems', 'power', 'doubler'];
const MID_RE = /^[a-z0-9]{4,24}$/;

/* Управляющие символы вон, пробелы по краям — тоже. Переносы строк в тексте
   остаются: письмо пишут абзацами. */
const clean = (s, max, lines) => (typeof s === 'string'
  ? s.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)
  : '');

/** Подарок из письма: `{ kind, amount }` валюты или `{ kind: 'box', size }`. */
function cleanGift(g) {
  if (!g || typeof g !== 'object') return null;
  if (g.kind === 'box') return BOX_ORDER.includes(g.size) ? { kind: 'box', size: g.size } : null;
  if (!GIFT_KINDS.includes(g.kind)) return null;
  return Number.isSafeInteger(g.amount) && g.amount > 0 && g.amount <= GIFT_MAX ? { kind: g.kind, amount: g.amount } : null;
}

/**
 * Письмо от админа в годном виде: `{ mid, title, text, gifts }` или null.
 * Битый подарок роняет всё письмо, а не выпадает молча: админ должен
 * увидеть отказ, а не письмо без того, что он в него положил.
 */
export function cleanLetter(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = clean(raw.title, TITLE_MAX, false);
  const text = clean(raw.text, TEXT_MAX, true);
  const list = Array.isArray(raw.gifts) ? raw.gifts : [];
  if (list.length > GIFTS_MAX) return null;
  const gifts = list.map(cleanGift);
  if (gifts.includes(null)) return null;
  if (!title && !text && !gifts.length) return null;
  const mid = typeof raw.mid === 'string' && MID_RE.test(raw.mid) ? raw.mid : '';
  return { mid, title, text, gifts };
}

/** Номер письма от админа: одно письмо — одна рассылка, у всех один номер. */
export const newMid = (now = Date.now(), random = Math.random) =>
  now.toString(36) + Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0');

/**
 * Письмо из ящика в том виде, в каком его показывают и забирают:
 * `{ from, title, text, reward }`. Для письма из каталога — каталог,
 * для письма админа — то, что лежит в нём самом.
 */
export function letterFor(m) {
  const known = letterOf(m?.id);
  if (known) return known;
  if (typeof m?.id !== 'string' || !m.id.startsWith(ADMIN_PREFIX)) return null;
  return {
    from: 'AzureStars',
    title: m.title,
    text: m.text,
    reward: m.gifts?.length ? { kind: 'gifts', list: m.gifts } : null,
  };
}
