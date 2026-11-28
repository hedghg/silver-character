import { HERO_LIST, getHero } from '@as/heroes/index.js';
import { HP_STEP, statAt } from '@as/progression/levels.js';
import { applyLevel } from '@as/entities/brawler.js';
import { STAR_LEVEL, starPowersOf } from '@as/progression/starpowers.js';
import { skinsOf } from '@as/heroes/skins.js';

/**
 * Панель dev-полигона: правит `stats` прямо в идущем матче и ставит болванок.
 *
 * Нужна она ради одной вещи, которую иначе не сделать: балансное число
 * выбирается на ощупь. «Крюк летит 3.5 тайла/с» — это не решение, а догадка,
 * пока не бросишь крюк сам и не увидишь, уворачивается болванка или нет.
 * Подбирать такое, правя файл и перезагружая страницу, нельзя: между двумя
 * числами проходит полминуты, и ощущение от первого к моменту второго уже
 * забылось. Здесь между ними — движок ползунка.
 *
 * Панель ничего не сохраняет: закрыл страницу — числа вернулись к тем, что
 * в файлах. Это сделано нарочно. Подобранное надо переписать в файл руками,
 * иначе игра начнёт жить не тем балансом, который записан в репозитории,
 * и первый же прогон эталонов разойдётся с тем, во что ты играл. Кнопка
 * «правки» отдаёт готовый список — что, где и на что менять.
 *
 * Грузится по требованию и только в отладке (см. `main.js`): игроку она
 * не нужна, а лежащая в обычной сборке панель правки баланса — это чит.
 */

const TILE = 48;

/* Подписи к числам, которые меряются не в штуках. Остальным подпись не
   нужна: «урон 320» понятно и так, а «скорость 115» без тайлов в секунду
   не говорит ничего — в тайлах и думают про дистанции. */
const UNITS = {
  speed: 'v', bulletSpeed: 'v', chainSpeed: 'v', chainPull: 'v', dashSpeed: 'v',
  range: 'd', superRange: 'd', botRange: 'd', chainCaught: 'd',
  spread: 'a',
};

/* Скорости, которыми движется сам супер: для них показывается ещё и время
   прохождения полной дальности. Именно это время и ощущается в бою —
   «успею отойти или нет», — а не число в px/с. */
const SUPER_SPEED = new Set(['chainSpeed', 'dashSpeed']);

/* Что было записано в файлах на момент загрузки страницы. Снимок делается
   один раз и до первой правки: по нему и «сброс», и список изменений. */
const DEFAULTS = new Map(HERO_LIST.map((h) => [h.id, { ...h.stats }]));

let el = null;          // корень панели; null — панель закрыта
let raf = 0;
const flags = { god: false, ammo: false, superReady: false };

const num = (v) => String(Number(Number(v).toFixed(4)));

function hint(key, v) {
  switch (UNITS[key]) {
    case 'v': return (v / TILE).toFixed(2) + ' тайла/с';
    case 'd': return (v / TILE).toFixed(2) + ' тайла';
    case 'a': return Math.round((v * 180) / Math.PI) + '° полуугол';
    default: return '';
  }
}

/** Шаг ползунка по порядку величины: у 1600 он не должен быть 0.01. */
function stepFor(def) {
  const v = Math.abs(def);
  if (v >= 500) return 10;
  if (v >= 50) return 1;
  if (v >= 5) return 0.1;
  return 0.01;
}

function el_(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * Пересобрать бойцов под новые числа. Часть `stats` боец читает каждый кадр
 * (скорость, урон, дальность), а часть переписывает себе при рождении —
 * здоровье, магазин, нужный заряд супера, множители уровня. Без этого
 * правка здоровья не значила бы ничего до следующего матча, а правка урона
 * несла бы округление, снятое со старого числа.
 */
function resync(game, hero) {
  for (const b of game.brawlers) {
    if (b.hero !== hero) continue;
    const ratio = b.maxHp ? b.hp / b.maxHp : 1;
    const hp = statAt(hero.stats.hp, b.level, HP_STEP);
    b.baseHp = hp;
    applyLevel(b);   // заодно пересчитает maxHp с кубами
    // долю оставшегося здоровья сохраняем: иначе правка полоски то лечила бы
    // бойца досуха, то добивала его на ровном месте
    b.hp = Math.min(b.maxHp, Math.round(b.maxHp * ratio));
    b.ammoMax = hero.stats.ammo;
    b.ammo = Math.min(b.ammo, b.ammoMax);
    b.superNeed = hero.stats.superNeed;
  }
}

/* ---------- разделы ---------- */

/**
 * Выбор силы и скина для бойца `heroSel`. Списки зависят от бойца, поэтому
 * наполняются заново при его смене (`refill`). Сила работает только с
 * девятого уровня, и выбор её тянет уровень наверх — иначе в панели можно
 * было бы выбрать то, что в бою не включится, и гадать, почему не видно.
 */
function dressPickers(heroSel, levelSel, onChange) {
  const star = el_('select');
  const skin = el_('select');
  const refill = () => {
    const hero = getHero(heroSel.value);
    star.replaceChildren(new Option('без силы', ''));
    for (const sp of starPowersOf(hero)) star.appendChild(new Option(sp.name, sp.id));
    skin.replaceChildren(new Option('базовый облик', ''));
    for (const sk of skinsOf(hero.id)) skin.appendChild(new Option(sk.name + ' · ' + sk.tier, sk.id));
  };
  star.onchange = () => {
    if (star.value && Number(levelSel.value) < STAR_LEVEL) levelSel.value = String(STAR_LEVEL);
    onChange();
  };
  skin.onchange = onChange;
  refill();
  return { star, skin, refill };
}

function levelSelect() {
  const level = el_('select');
  for (let i = 1; i <= 9; i++) level.appendChild(new Option('ур. ' + i, String(i)));
  level.value = '9';
  return level;
}

/** Сам игрок: боец, уровень, звёздная сила и скин — любая смена перерождает его на месте. */
function youSection(game) {
  const box = el_('section', 'dev-sec');
  box.appendChild(el_('h4', null, 'ТЫ: БОЕЦ, СИЛА, СКИН'));
  const hero = el_('select');
  for (const h of HERO_LIST) hero.appendChild(new Option(h.name, h.id));
  hero.value = game.player?.hero.id || HERO_LIST[0].id;
  const level = levelSelect();
  level.value = String(game.player?.level || 9);
  const pick = dressPickers(hero, level, () => apply());
  if (game.player) {
    pick.star.value = game.player.starPower || '';
    pick.skin.value = game.player.skinId || '';
  }
  const apply = () => game.mode.become(hero.value, {
    level: Number(level.value), starPower: pick.star.value, skin: pick.skin.value,
  });
  hero.onchange = () => { pick.refill(); apply(); };
  level.onchange = apply;
  const r1 = el_('div', 'dev-row');
  r1.append(hero, level);
  const r2 = el_('div', 'dev-row');
  r2.append(pick.star, pick.skin);
  box.append(r1, r2);
  return box;
}

function spawnSection(game) {
  const box = el_('section', 'dev-sec');
  box.appendChild(el_('h4', null, 'ПОСТАВИТЬ ПЕРЕД СОБОЙ'));

  const hero = el_('select');
  for (const h of HERO_LIST) hero.appendChild(new Option(h.name, h.id));
  hero.value = game.player?.hero.id === 'finn' ? 'tank' : 'finn';

  const kind = el_('select');
  kind.appendChild(new Option('болванка', 'dummy'));
  kind.appendChild(new Option('бот', 'bot'));

  const side = el_('select');
  side.appendChild(new Option('враг', 'foe'));
  side.appendChild(new Option('союзник', 'ally'));

  const level = levelSelect();
  const pick = dressPickers(hero, level, () => {});
  hero.onchange = pick.refill;

  const put = el_('button', 'dev-btn dev-btn--go', 'ПОСТАВИТЬ');
  put.onclick = () => game.mode.put(hero.value, {
    bot: kind.value === 'bot',
    foe: side.value === 'foe',
    level: Number(level.value),
    starPower: pick.star.value,
    skin: pick.skin.value,
  });

  const wardrobe = el_('button', 'dev-btn', 'ВСЕ СКИНЫ РЯДОМ');
  wardrobe.title = 'ряд болванок: базовый облик и каждый скин выбранного бойца';
  wardrobe.onclick = () => game.mode.wardrobe(hero.value, {
    foe: side.value === 'foe', level: Number(level.value),
  });

  const clear = el_('button', 'dev-btn', 'УБРАТЬ ВСЕХ');
  clear.onclick = () => game.mode.clear();

  const row = el_('div', 'dev-row');
  row.append(hero, kind, side, level);
  const rowDress = el_('div', 'dev-row');
  rowDress.append(pick.star, pick.skin);
  const row2 = el_('div', 'dev-row');
  row2.append(put, wardrobe, clear);
  box.append(row, rowDress, row2);
  return box;
}

function flagsSection() {
  const box = el_('section', 'dev-sec');
  box.appendChild(el_('h4', null, 'ПОДДАВКИ'));
  const row = el_('div', 'dev-row dev-row--wrap');
  for (const [key, label] of [
    ['god', 'бессмертие'],
    ['ammo', 'патроны не кончаются'],
    ['superReady', 'супер всегда готов'],
  ]) {
    const lab = el_('label', 'dev-check');
    const cb = el_('input');
    cb.type = 'checkbox';
    cb.checked = flags[key];
    cb.onchange = () => { flags[key] = cb.checked; };
    lab.append(cb, document.createTextNode(label));
    row.appendChild(lab);
  }
  box.appendChild(row);
  return box;
}

function statsSection(game) {
  const box = el_('section', 'dev-sec');
  box.appendChild(el_('h4', null, 'ЧИСЛА БОЙЦА'));

  const pick = el_('select');
  for (const h of HERO_LIST) pick.appendChild(new Option(h.name, h.id));
  pick.value = game.player?.hero.id || HERO_LIST[0].id;

  const list = el_('div', 'dev-stats');
  const out = el_('textarea', 'dev-out');
  out.readOnly = true;
  out.rows = 3;
  out.hidden = true;

  const paint = () => {
    const hero = getHero(pick.value);
    const def = DEFAULTS.get(hero.id);
    list.replaceChildren();
    for (const key of Object.keys(def)) {
      if (typeof def[key] !== 'number') continue;
      list.appendChild(statRow(game, hero, key));
    }
  };

  const reset = el_('button', 'dev-btn', 'СБРОСИТЬ БОЙЦА');
  reset.onclick = () => {
    const hero = getHero(pick.value);
    Object.assign(hero.stats, DEFAULTS.get(hero.id));
    resync(game, hero);
    paint();
  };

  const copy = el_('button', 'dev-btn dev-btn--go', 'ПРАВКИ');
  copy.onclick = () => {
    const text = changes();
    out.hidden = false;
    out.value = text || 'ничего не менялось';
    out.rows = Math.min(12, Math.max(3, text.split('\n').length));
    navigator.clipboard?.writeText(text).catch(() => { /* не судьба — текст и так на виду */ });
  };

  pick.onchange = paint;
  paint();

  const head = el_('div', 'dev-row');
  head.append(pick);
  const foot = el_('div', 'dev-row');
  foot.append(reset, copy);
  box.append(head, list, foot, out);
  return box;
}

/** Одна строка: название, ползунок, поле и подпись в тайлах. */
function statRow(game, hero, key) {
  const def = DEFAULTS.get(hero.id)[key];
  const row = el_('div', 'dev-stat');
  const name = el_('span', 'dev-stat-key', key);
  const range = el_('input');
  range.type = 'range';
  range.min = '0';
  /* Потолок ползунка — вчетверо против записанного в файле. Этого хватает,
     чтобы проскочить «слишком быстро» и вернуться назад, а если не хватит,
     у поля рядом потолка нет вовсе: ползунок нужен для поиска, поле —
     для решения. */
  range.max = String(def > 0 ? def * 4 : 100);
  range.step = String(stepFor(def || 1));
  range.value = String(hero.stats[key]);

  const field = el_('input', 'dev-stat-num');
  field.type = 'number';
  field.step = String(stepFor(def || 1));
  field.value = num(hero.stats[key]);

  const unit = el_('span', 'dev-stat-unit');

  const show = (v) => {
    const extra = SUPER_SPEED.has(key) && v > 0 && hero.stats.superRange
      ? ` · полная дальность за ${(hero.stats.superRange / v).toFixed(2)} с` : '';
    unit.textContent = hint(key, v) + extra;
    row.classList.toggle('is-changed', v !== def);
  };

  const apply = (v, from) => {
    if (!Number.isFinite(v)) return;
    hero.stats[key] = v;
    if (from !== range) range.value = String(v);
    if (from !== field) field.value = num(v);
    show(v);
    if (key === 'hp' || key === 'ammo' || key === 'superNeed') resync(game, hero);
  };

  range.oninput = () => apply(Number(range.value), range);
  field.oninput = () => apply(Number(field.value), field);
  show(hero.stats[key]);

  row.append(name, range, field, unit);
  return row;
}

/** Что сейчас отличается от файлов — готовым списком, его и переписывают. */
function changes() {
  const lines = [];
  for (const h of HERO_LIST) {
    const def = DEFAULTS.get(h.id);
    for (const key of Object.keys(def)) {
      if (typeof def[key] !== 'number' || h.stats[key] === def[key]) continue;
      const tail = UNITS[key] === 'v'
        ? `   (${(def[key] / TILE).toFixed(2)} → ${(h.stats[key] / TILE).toFixed(2)} тайла/с)` : '';
      lines.push(`${h.id}.stats.${key}: ${num(def[key])} → ${num(h.stats[key])}${tail}`);
    }
  }
  return lines.join('\n');
}

/* ---------- панель целиком ---------- */

function build(game) {
  const root = el_('aside', 'devpanel');
  const head = el_('header', 'dev-head');
  head.appendChild(el_('b', null, 'ПОЛИГОН'));
  head.appendChild(el_('span', 'dev-hint', 'F2 — закрыть'));
  const close = el_('button', 'dev-x', '✕');
  close.onclick = () => closeDevPanel();
  head.appendChild(close);

  root.append(head, youSection(game), spawnSection(game), flagsSection(), statsSection(game));

  /* Клавиши внутри панели — это набор, а не управление. Игра слушает
     их на окне и по WASD увела бы бойца, пока правишь число. F2 обрабатываем
     здесь же: до игры он из поля ввода всё равно не дойдёт, а закрывать
     панель той же клавишей, которой открыл, — единственное, чего от неё ждут. */
  root.addEventListener('keydown', (e) => {
    if (e.code === 'F2') { e.preventDefault(); closeDevPanel(); return; }
    e.stopPropagation();
  });
  return root;
}

/** Поддавки держатся кадром: заряд и патроны тратятся, их и доливаем. */
function tick(game) {
  raf = requestAnimationFrame(() => tick(game));
  const p = game?.player;
  if (!p || !p.alive) return;
  if (flags.god) p.hp = p.maxHp;
  if (flags.ammo) p.ammo = p.ammoMax;
  if (flags.superReady) { p.superCharge = p.superNeed; p.superCdT = 0; }
}

export function closeDevPanel() {
  if (!el) return;
  cancelAnimationFrame(raf);
  raf = 0;
  el.remove();
  el = null;
}

/** Открыть или закрыть панель для идущего матча. */
export function toggleDevPanel(game) {
  if (el) { closeDevPanel(); return false; }
  if (!game || !game.mode.put) return false;   // панель умеет только полигон
  el = build(game);
  document.body.appendChild(el);
  tick(game);
  return true;
}
