import { storage } from '@as/platform/index.js';
import { visibleArticles, NEWS_TAGS, newsFeed, articleById } from '@as/news/articles.js';
import { parseMarkdown, renderMarkdown, walkBlocks, plainText } from '@as/ui/markdown.js';
import { ICONS, iconEl } from '@as/ui/icons.js';
import { getHero, HEROES } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { drawBattlePortrait } from '@as/ui/portrait.js';
import { loadingArt } from '@as/ui/loading-art.js';
import { Sfx } from '@as/core/audio.js';

/**
 * Вкладка «Новости»: лента карточек и читалка статьи. Статьи и их текст —
 * news/articles.js, разбор markdown — ui/markdown.js; здесь только вид.
 *
 * Страница живёт в двух состояниях — лента или открытая статья — и помнит
 * его между заходами: «назад» из экрана, куда увела ссылка статьи, должен
 * вернуть в ту же статью, а не в начало ленты.
 *
 * «Прочитано» хранится в localStorage, а не в профиле: это удобство
 * устройства, как громкость, а не прогресс, и ради него профилю не нужна
 * новая запись, синхронизация и починка. Прочитанной статья становится,
 * когда её открыли, а не когда карточку прокрутили мимо.
 */

const READ_KEY = 'azurestars.news.read';
/* Слов в минуту для «N мин чтения». Для экранного текста с таблицами
   берём медленнее книжных 200-250: минута больше — не обидно. */
const WPM = 160;

let hooks = {};
let reading = null;          // id открытой статьи или null — лента
let filter = 'all';          // рубрика ленты

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/* ---------- прочитанное ---------- */

function readSet() {
  try {
    const raw = JSON.parse(storage.getItem(READ_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch { return new Set(); }
}

function markRead(id) {
  const set = readSet();
  if (set.has(id)) return;
  set.add(id);
  /* Храним только id, которые ещё есть в ленте: снятая статья не должна
     вечно висеть в хранилище. */
  const alive = [...set].filter((x) => articleById(x));
  try { storage.setItem(READ_KEY, JSON.stringify(alive)); } catch { /* приватный режим */ }
}

/** Сколько статей ещё не открывали — число на плитке главного экрана. */
export function newsUnread() {
  const set = readSet();
  return visibleArticles().filter((a) => !set.has(a.id)).length;
}

/* ---------- вход ---------- */

/**
 * Крючки от menu.js: `go(screen)` — переход по ссылке статьи, `openHero(id)` —
 * окно бойца из карточки в тексте, `onRead` — перерисовать значок на плитке.
 */
export function refreshNewsPage(opts = hooks) {
  hooks = opts;
  const root = document.getElementById('newsContent');
  if (!root) return;
  if (reading && !articleById(reading)) reading = null;
  if (reading) paintArticle(root, articleById(reading));
  else {
    paintFeed(root);
    const body = root.closest('.body');
    if (body) body.onscroll = null;
  }
}

function scrollTop(root) {
  const body = root.closest('.body');
  if (body) body.scrollTop = 0;
}

function open(id) {
  Sfx.tap();
  reading = id;
  markRead(id);
  hooks.onRead?.();
  refreshNewsPage();
  scrollTop(document.getElementById('newsContent'));
}

function close() {
  Sfx.tap();
  reading = null;
  refreshNewsPage();
  scrollTop(document.getElementById('newsContent'));
}

/* ---------- общие детали ---------- */

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function dateText(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const same = y === new Date().getFullYear();
  return `${d} ${MONTHS[m - 1]}${same ? '' : ' ' + y}`;
}

/* Разбор статьи кэшируется: лента считает минуты чтения на каждую
   перерисовку, а текст не меняется, пока игра открыта. */
const parsed = new Map();
function treeOf(a) {
  if (!parsed.has(a.id)) parsed.set(a.id, parseMarkdown(a.body));
  return parsed.get(a.id);
}

function minutesOf(a) {
  let words = 0;
  for (const b of walkBlocks(treeOf(a))) {
    const parts = [b.inl, ...(b.head || []), ...(b.rows || []).flat()].filter(Boolean);
    for (const p of parts) words += plainText(p).split(/\s+/).filter(Boolean).length;
  }
  return Math.max(1, Math.round(words / WPM));
}

function tagChip(tag) {
  const t = NEWS_TAGS[tag] || NEWS_TAGS.update;
  const chip = node('span', 'nw-tag', t.name);
  chip.style.setProperty('--tc', t.color);
  return chip;
}

function meta(a, big = false) {
  const row = node('div', 'nw-meta' + (big ? ' nw-meta--big' : ''));
  row.append(tagChip(a.tag), node('span', 'nw-date', dateText(a.date)), node('span', 'nw-dot', '·'));
  const mins = node('span', 'nw-mins');
  mins.append(iconEl('clock', big ? 16 : 14, '#9fbdd6'), document.createTextNode(`${minutesOf(a)} мин`));
  row.append(mins);
  return row;
}

/**
 * Обложка: подложка в цвете рубрики и поверх — портрет бойца или крупный
 * значок. Картинок в игре нет, поэтому обложка собирается из того же,
 * из чего собрано меню, а не рисуется отдельно под каждую статью.
 */
function cover(a, h, cls = '') {
  const box = node('div', 'nw-cover ' + cls);
  const t = NEWS_TAGS[a.tag] || NEWS_TAGS.update;
  box.style.setProperty('--tc', t.color);
  const hero = a.cover?.hero && HEROES[a.cover.hero];
  /* Сцена загрузки вместо подложки: та же картинка, что в игре, без файлов.
     Она обрезается по `slice`, так что главное остаётся в середине. */
  if (a.cover?.scene) {
    const art = node('div', 'nw-cover-scene');
    art.innerHTML = loadingArt(a.cover.scene);
    box.classList.add('nw-cover--scene');
    box.appendChild(art);
  }
  if (hero) {
    box.style.setProperty('--rc', rarityOf(hero).color);
    const cv = node('canvas', 'nw-cover-hero');
    /* Боевой портрет оставляет вокруг бойца воздух под сияние; на обложке
       он лишний — холст крупнее обложки и уходит под её нижний край. */
    const size = Math.round(h * 1.3);
    drawBattlePortrait(cv, hero, size, size, false, a.cover.skin || '');
    box.appendChild(cv);
  } else if (!a.cover?.scene) {
    const name = ICONS[a.cover?.icon] ? a.cover.icon : 'news';
    const big = iconEl(name, Math.round(h * 0.62));
    big.classList.add('nw-cover-icon');
    box.appendChild(big);
  }
  /* Высота — наименьшая, а не точная: крупную карточку обложка
     заполняет по высоте текста рядом. */
  box.style.minHeight = h + 'px';
  return box;
}

/* ---------- лента ---------- */

function paintFeed(root) {
  const read = readSet();
  const all = newsFeed();
  const list = filter === 'all' ? all : all.filter((a) => a.tag === filter);

  const page = node('div', 'nw');
  const head = node('div', 'nw-head');
  const title = node('div', 'nw-head-text');
  title.append(node('span', 'eyebrow', 'AZURE NEWS'), node('h1', '', 'НОВОСТИ И ОБНОВЛЕНИЯ'));
  head.append(title, filters(all));
  page.appendChild(head);

  if (!list.length) {
    page.appendChild(node('p', 'nw-empty', 'В этой рубрике пока пусто.'));
    root.replaceChildren(page);
    return;
  }

  const [first, ...rest] = list;
  page.appendChild(featured(first, !read.has(first.id)));
  if (rest.length) {
    const grid = node('div', 'nw-grid');
    for (const a of rest) grid.appendChild(card(a, !read.has(a.id)));
    page.appendChild(grid);
  }
  root.replaceChildren(page);
}

function filters(all) {
  const row = node('div', 'nw-filters');
  const used = new Set(all.map((a) => a.tag));
  const tabs = [['all', 'ВСЕ', '#dfebf5'], ...Object.entries(NEWS_TAGS).filter(([id]) => used.has(id)).map(([id, t]) => [id, t.name, t.color])];
  for (const [id, name, color] of tabs) {
    const b = node('button', 'nw-filter' + (filter === id ? ' sel' : ''), name);
    b.type = 'button';
    b.style.setProperty('--tc', color);
    b.onclick = () => { Sfx.tap(); filter = id; refreshNewsPage(); };
    row.appendChild(b);
  }
  return row;
}

function fresh() { return node('span', 'nw-fresh', 'НОВОЕ'); }

function featured(a, unread) {
  const b = node('button', 'nw-feature');
  b.type = 'button';
  b.style.setProperty('--tc', (NEWS_TAGS[a.tag] || NEWS_TAGS.update).color);
  const text = node('div', 'nw-feature-text');
  text.append(meta(a, true), node('h2', 'nw-feature-title', a.title), node('p', 'nw-lead', a.lead));
  const go = node('span', 'btn btn--gold nw-read', 'ЧИТАТЬ');
  text.appendChild(go);
  b.append(text, cover(a, 240, 'nw-cover--feature'));
  if (unread) b.appendChild(fresh());
  b.onclick = () => open(a.id);
  return b;
}

function card(a, unread) {
  const b = node('button', 'nw-card');
  b.type = 'button';
  b.appendChild(cover(a, 150, 'nw-cover--card'));
  const text = node('div', 'nw-card-text');
  text.append(meta(a), node('h3', 'nw-card-title', a.title), node('p', 'nw-card-lead', a.lead));
  b.appendChild(text);
  if (unread) b.appendChild(fresh());
  b.onclick = () => open(a.id);
  return b;
}

/* ---------- статья ---------- */

function paintArticle(root, a) {
  const page = node('div', 'nw nw--reading');
  const side = node('aside', 'nw-side');
  const main = node('article', 'nw-article');

  const back = node('button', 'btn btn--ghost nw-back');
  back.type = 'button';
  back.append(iconEl('back', 20), document.createTextNode('ВСЕ НОВОСТИ'));
  back.onclick = close;
  side.appendChild(back);

  const toc = node('nav', 'nw-toc');
  const heads = [];
  const body = renderMarkdown(treeOf(a), {
    go: (screen) => { Sfx.tap(); hooks.go?.(screen); },
    icon: (name, size) => (ICONS[name] ? iconEl(name, name === 'up' || name === 'down' ? 24 : size) : null),   // стрелки баффа и нёрфа крупнее: в строке они читаются с полуметра
    directive,
    heading: (h, b) => { if (b.level === 2) heads.push([h, b.text]); },
  });

  const banner = cover(a, 230, 'nw-cover--banner');
  main.append(banner, meta(a, true), node('h1', 'nw-title', a.title), node('p', 'nw-lead nw-lead--article', a.lead), body);
  main.appendChild(nextUp(a));

  /* Оглавление — только когда разделов больше одного: из одного пункта
     оно ничего не сокращает. */
  const links = [];
  if (heads.length > 1) {
    toc.appendChild(node('small', 'nw-side-label', 'В СТАТЬЕ'));
    for (const [h, text] of heads) {
      const link = node('button', 'nw-toc-link', text.replace(/[*_`=~]/g, ''));
      link.type = 'button';
      link.onclick = () => { Sfx.tap(); h.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      toc.appendChild(link);
      links.push([h, link]);
    }
    side.appendChild(toc);
  }
  side.appendChild(moreList(a));

  page.append(side, main);
  root.replaceChildren(page);
  spy(root, links);
}

/**
 * Подсветка в оглавлении раздела, который сейчас читают. Обработчик — свойством
 * onscroll, а не addEventListener: страница пересобирается при каждом
 * открытии, и свойство просто заменяет прежний, не копя их.
 */
function spy(root, links) {
  const body = root.closest('.body');
  if (!body) return;
  if (!links.length) { body.onscroll = null; return; }
  const mark = () => {
    /* Раздел становится текущим, когда его заголовок поднялся в верхнюю
       треть окна, а не ушёл за край: под ним уже читают его текст. */
    const box = body.getBoundingClientRect();
    const top = box.top + box.height / 3;
    let cur = null;
    for (const [h, link] of links) if (h.getBoundingClientRect().top <= top) cur = link;
    for (const [, link] of links) link.classList.toggle('sel', link === cur);
  };
  body.onscroll = mark;
  mark();
}

/* Две соседние статьи внизу: читать дальше, не возвращаясь в ленту. */
function nextUp(a) {
  const feed = newsFeed();
  const i = feed.findIndex((x) => x.id === a.id);
  const box = node('div', 'nw-next');
  const pick = [feed[i + 1], feed[i - 1]].filter(Boolean);
  if (!pick.length) return box;
  box.appendChild(node('small', 'nw-side-label', 'ЧИТАТЬ ДАЛЬШЕ'));
  const row = node('div', 'nw-next-row');
  const read = readSet();
  for (const x of pick) row.appendChild(card(x, !read.has(x.id)));
  box.appendChild(row);
  return box;
}

function moreList(a) {
  const box = node('nav', 'nw-more');
  box.appendChild(node('small', 'nw-side-label', 'ЕЩЁ НОВОСТИ'));
  const read = readSet();
  for (const x of newsFeed().filter((x) => x.id !== a.id).slice(0, 5)) {
    const b = node('button', 'nw-more-link');
    b.type = 'button';
    const t = NEWS_TAGS[x.tag] || NEWS_TAGS.update;
    b.style.setProperty('--tc', t.color);
    b.append(node('b', '', x.title), node('small', '', dateText(x.date)));
    if (!read.has(x.id)) b.classList.add('is-fresh');
    b.onclick = () => open(x.id);
    box.appendChild(b);
  }
  return box;
}

/* ---------- директивы в тексте ---------- */

/**
 * `::hero id` — карточка бойца прямо в статье: портрет, редкость, класс,
 * атака и супер, по нажатию — окно бойца. Имена и описания берутся из
 * героя, а не пишутся в статье: переименуют атаку — карточка не соврёт.
 */
function directive(d) {
  if (d.name !== 'hero' || !HEROES[d.arg]) return null;
  const hero = getHero(d.arg);
  const r = rarityOf(hero);
  const b = node('button', 'nw-hero');
  b.type = 'button';
  b.style.setProperty('--rc', r.color);
  const cv = node('canvas', 'nw-hero-art');
  drawBattlePortrait(cv, hero, 130, 130, false);
  const text = node('div', 'nw-hero-text');
  text.append(
    node('small', 'nw-hero-rank', `${r.name.toUpperCase()} · ${hero.cls.toUpperCase()}`),
    node('b', 'nw-hero-name', hero.name),
  );
  const moves = node('div', 'nw-hero-moves');
  if (hero.attackName) moves.appendChild(move('АТАКА', hero.attackName));
  if (hero.superName) moves.appendChild(move('СУПЕР', hero.superName));
  text.appendChild(moves);
  b.append(cv, text, node('span', 'nw-hero-go', 'ОТКРЫТЬ ›'));
  b.onclick = () => { Sfx.tap(); hooks.openHero?.(hero.id); };
  return b;
}

function move(label, name) {
  const m = node('span', 'nw-hero-move');
  m.append(node('small', '', label), node('b', '', name));
  return m;
}
