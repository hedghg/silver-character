/**
 * Ящики: что в них лежит и как это разыгрывается. Здесь только числа и
 * розыгрыш — ни профиля, ни экрана. Поэтому содержимое можно проверить в Node
 * с подставленным генератором случайных чисел, а экран открытия (ui/boxopen.js)
 * показывает уже готовый список и сам ничего не решает.
 *
 * В ящике монеты и очки силы. Очки падают конкретным бойцам — нескольким
 * разным, а не одной кучей: ящик должен двигать вперёд всю коллекцию,
 * а не только того, кем играешь и так.
 *
 * Мегаящик по содержимому стоит примерно десяти маленьких, большой — трёх:
 * так соотношение читается сразу и не требует таблицы, чтобы понять, какой
 * из трёх ценнее. Это же отношение (`worth`) множит и шанс на бойца — но не на звёздную силу, у неё шанс один.
 *
 * Звёздная сила падает бойцу девятого уровня, у которого её ещё нет, — такая
 * же находка, как боец, только для того, кого уже докачал.
 *
 * Изредка в ящике лежит боец — из тех, кого нельзя открыть иначе: не
 * начальный и не стоящий на пути трофеев (сейчас это эпический и
 * мифический). Бойцов с пути ящик не даёт нарочно: иначе этап пути,
 * к которому игрок шёл, оказывался бы пустым задолго до того, как он дошёл.
 */

export const BOX_TYPES = {
  small: { id: 'small', name: 'ЯЩИК', taps: 2, coins: [30, 60], power: [30, 50], drops: 2, worth: 1 },
  big: { id: 'big', name: 'БОЛЬШОЙ ЯЩИК', taps: 3, coins: [90, 160], power: [90, 150], drops: 3, worth: 3 },
  mega: { id: 'mega', name: 'МЕГАЯЩИК', taps: 4, coins: [300, 480], power: [300, 480], drops: 5, worth: 10 },
};

/* Шанс бойца на один маленький ящик — по редкости. Каждая ступень вдвое
   реже предыдущей: редкость у нас — порог освоения, и чем сложнее боец,
   тем позже он приходит, когда игрок уже знает, что с ним делать.
   Редкие и сверхредкие сейчас все стоят на пути и сюда не попадают, но
   ступень заведена: боец, снятый с пути, не должен стать неоткрываемым. */
export const HERO_CHANCE = { rare: 0.08, superrare: 0.04, epic: 0.02, mythic: 0.01, legendary: 0.005 };

/* Удача: сколько ящиков подряд открыто без бойца — любых, по одному за ящик.
   Каждый такой ящик поднимает шанс каждой ступени на LUCK_STEP от базового:
   эпический растёт на 0.15% за ящик и к двадцатому доходит до 5%, мифический
   — вдвое медленнее, отношение ступеней сохраняется. Считаем ящики, а не
   `worth`: мегаящик и так бросает десять раз, и удвоенная награда за него
   делала бы маленькие ящики бессмысленными для удачи. Выпал боец — с нуля.

   Рост линейный и мягкий, а не до гарантии: боец должен ощущаться находкой,
   а не выдачей по расписанию. Потолок LUCK_CAP — чтобы после долгой полосы
   без бойцов шанс не превратился в ту же гарантию: на 60 ящиках эпический
   упирается в 11%. */
export const LUCK_STEP = 0.075;

export const LUCK_CAP = 60;

/* Шанс звёздной силы — один на любой ящик, без `worth`: сила — одна находка
   на ящик, и при шансе, зависящем от ящика, маленькие для сил ничего не
   значили (5% против 40% у мегаящика). Растёт та же удача, что у бойцов,
   по тем же LUCK_STEP и LUCK_CAP, но своим счётчиком: полоса без бойца
   не должна приближать силу, и наоборот. С 5% шанс доходит до 12.5% через
   двадцать ящиков без силы и упирается в 27.5% на шестидесяти. */
export const STAR_CHANCE = 0.05;

/** Шанс звёздной силы в любом ящике при накопленной удаче `luck`. */
export const starChance = (luck = 0) => STAR_CHANCE * (1 + Math.min(LUCK_CAP, Math.max(0, luck)) * LUCK_STEP);

/* Гемы: редкая находка в любом ящике. Шанс один на ящик, как у звёздной
   силы, и не зависит от его размера: гем — одна находка, а не доля
   содержимого, и мегаящик не должен выдавать гемы втрое чаще только потому,
   что он больше. Сумма маленькая — ящики не главный источник гемов, а
   приятная неожиданность; главные — пасс, путь трофеев и мега-задания.
   Мегаящику шанс всё же чуть выше: его ждут дольше всех, и игроки просили,
   чтобы гемы в нём попадались заметнее, — но не втрое, как по размеру. */
export const GEM_CHANCE = 0.05;
export const MEGA_GEM_CHANCE = 0.07;
export const gemChance = (kind) => kind === 'mega' ? MEGA_GEM_CHANCE : GEM_CHANCE;
export const GEM_DROP = [3, 4];

export const BOX_ORDER = ['small', 'big', 'mega'];

export const boxType = (id) => BOX_TYPES[id] || BOX_TYPES.small;

/* Меньше этого бойцу не падает: «+2 очка силы» на отдельной карточке
   выглядит как насмешка, а не как награда. */
const MIN_DROP = 5;

const between = (random, [lo, hi]) => lo + Math.floor(random() * (hi - lo + 1));

/**
 * Разыграть содержимое ящика.
 *
 * `pool` — id бойцов, которым можно дать очки силы: открытых и не на
 * последнем уровне. Кого в пуле нет, тому ящик ничего не даёт — очки
 * закрытому или уже максимальному бойцу потратить не на что.
 *
 * Если пул пуст, очки превращаются в монеты: ящик не должен оказаться
 * пустым только потому, что коллекция прокачана до конца.
 *
 * `drop` — `{ locked, luck, force }`: кто из бойцов ещё может выпасть
 * (`{ id, rarity }`), накопленная удача и `force` — боец выпадает наверняка
 * (только для пробного открытия: ступень всё равно разыгрывается по шансам,
 * меняется лишь то, что промаха нет). Без `drop` ящик бойцов не даёт вовсе.
 *
 * `drop.stars` — звёздные силы, которые могут выпасть (`{ hero, id }`),
 * `drop.starLuck` — удача сил, `drop.forceStar` — сила наверняка, тоже только
 * для пробного открытия. Сила разыгрывается после бойца; маленький ящик, где
 * уже выпал боец, её не даёт — награда в нём одна. Удача сил растёт только
 * за ящик, где сила разыгрывалась и не выпала: пока выпадать нечему (никто
 * не докачан до девятого), копить её не за что.
 *
 * Маленький ящик с бойцом отдаёт только бойца. Монеты и очки в нём —
 * мелочь, и выпадать перед бойцом ей незачем: награда в маленьком ящике
 * одна, и если это боец, пусть он и будет всем ящиком. В большом и мега
 * прочее остаётся — там оно само по себе награда.
 *
 * Возвращает `{ kind, items, luck }`: сначала монеты, потом очки силы по
 * возрастанию, изредка гемы, боец последним — открытие идёт от меньшего к большему
 * и кончается самым крупным выпадением. `luck` и `starLuck` — удача бойцов
 * и сил после этого ящика.
 */
export function rollBox(kind, pool, random = Math.random, drop = null) {
  const type = boxType(kind);
  let coins = between(random, type.coins);
  const power = between(random, type.power);

  const heroes = [...pool];
  const picked = [];
  while (picked.length < type.drops && heroes.length) {
    picked.push(heroes.splice(Math.floor(random() * heroes.length), 1)[0]);
  }

  const items = [];
  if (!picked.length) {
    coins += power;
  } else {
    /* Доли случайные, но не меньше MIN_DROP каждому: сначала всем минимум,
       остаток — по весам. Сумма при этом сходится ровно к `power`. */
    const spare = Math.max(0, power - MIN_DROP * picked.length);
    const weights = picked.map(() => 0.25 + random());
    const sum = weights.reduce((a, b) => a + b, 0);
    const shares = weights.map((w) => MIN_DROP + Math.floor((spare * w) / sum));
    shares[shares.indexOf(Math.max(...shares))] += power - shares.reduce((a, b) => a + b, 0);
    picked.forEach((hero, i) => items.push({ type: 'power', hero, amount: shares[i] }));
    items.sort((a, b) => a.amount - b.amount);
  }
  items.unshift({ type: 'coins', amount: coins });

  /* Боец разыгрывается последним, после всех прочих бросков: так содержимое
     ящика без бойцов не зависит от того, остались ли закрытые. */
  let luck = drop?.luck || 0;
  if (drop?.locked?.length) {
    let chances = heroChances(type.id, drop.locked, luck);
    if (drop.force) {
      // наверняка: те же доли ступеней, растянутые до единицы
      const sum = chances.reduce((a, [, p]) => a + p, 0);
      chances = chances.map(([r, p]) => [r, p / sum]);
    }
    let roll = random();
    let won = null;
    for (const [rarity, p] of chances) {
      if (roll < p) { won = rarity; break; }
      roll -= p;
    }
    // округление может оставить крошечный хвост за последней ступенью
    if (!won && drop.force) won = chances.at(-1)?.[0] ?? null;
    if (won) {
      const same = drop.locked.filter((h) => h.rarity === won);
      const hero = { type: 'hero', hero: same[Math.floor(random() * same.length)].id };
      if (type.id === 'small') items.length = 0;
      items.push(hero);
      luck = 0;
    } else {
      luck = Math.min(LUCK_CAP, luck + 1);
    }
  }

  const hasHero = items.at(-1)?.type === 'hero';
  let starLuck = drop?.starLuck || 0;
  if (drop?.stars?.length && !(type.id === 'small' && hasHero)) {
    if (drop.forceStar || random() < starChance(starLuck)) {
      const star = drop.stars[Math.floor(random() * drop.stars.length)];
      if (type.id === 'small') items.length = 0;
      // перед бойцом: боец всегда последний
      items.splice(hasHero ? items.length - 1 : items.length, 0, { type: 'star', hero: star.hero, id: star.id });
      starLuck = 0;
    } else {
      starLuck = Math.min(LUCK_CAP, starLuck + 1);
    }
  }

  /* Гемы разыгрываются последними, чтобы их бросок не сдвигал всё прочее.
     Маленький ящик, где уже есть боец или сила, их не даёт: награда в нём
     одна. В списке гемы встают перед силой и бойцом — те крупнее. */
  const big = items.findIndex((it) => it.type === 'star' || it.type === 'hero');
  if (!(type.id === 'small' && big >= 0) && random() < gemChance(type.id)) {
    items.splice(big >= 0 ? big : items.length, 0, { type: 'gems', amount: between(random, GEM_DROP) });
  }
  return { kind: type.id, items, luck, starLuck };
}

/**
 * Шансы бойца в ящике по ступеням: `[[rarity, p], …]`, сумма не больше 1.
 * Ступень без закрытых бойцов в розыгрыше не участвует — её шанс не
 * перетекает к другим: мифический не должен стать чаще оттого, что все
 * эпические уже открыты.
 */
export function heroChances(kind, locked, luck = 0) {
  const type = boxType(kind);
  const rarities = [...new Set(locked.map((h) => h.rarity))].filter((r) => HERO_CHANCE[r]);
  const boost = 1 + Math.min(LUCK_CAP, Math.max(0, luck)) * LUCK_STEP;
  // ящик в `worth` маленьких — это столько же независимых попыток
  const chances = rarities.map((r) => [r, 1 - (1 - Math.min(1, HERO_CHANCE[r] * boost)) ** type.worth]);
  const sum = chances.reduce((a, [, p]) => a + p, 0);
  // больше единицы сумма бывает только у мегаящика на большой удаче — ужимаем пропорционально
  return sum > 1 ? chances.map(([r, p]) => [r, p / sum]) : chances;
}
