import { HERO_LIST, HEROES } from '@as/heroes/index.js';
import { clampLevel } from '@as/progression/levels.js';
import { heroRank } from '@as/progression/trophies.js';
import { ROAD_STEPS, ROAD_REV, stepAt, unlockStep, heroUnlock } from '@as/progression/road.js';
import { LUCK_CAP } from '@as/progression/boxes.js';
import { starPowerOf } from '@as/progression/starpowers.js';
import { skinById } from '@as/heroes/skins.js';
import { PASS_MAX } from '@as/progression/pass.js';
import { MEGA_COUNT, MEGA_CHOICES } from '@as/progression/quests.js';
import { DAILY_XP_CAP, WIN_REWARDS } from '@as/progression/daily.js';
import { validOffer, skinOffer } from '@as/progression/shop.js';
import { letterOf, cleanLetter, ADMIN_PREFIX } from '@as/progression/mail.js';
import { DEFAULT_ICON, isIcon, isPin, PINS, isSeasonCosmetic, isMasteryCosmetic } from '@as/ui/cosmetics.js';
import { MASTERY_CAP, MASTERY_MAX, masteryLevel, masteryTitleHero, decorOwned } from '@as/progression/mastery.js';
import { sanitizeName, nameProblem, NAME_MAX } from '@as/progression/names.js';

/**
 * Какой бывает запись профиля и как чинится битая. Здесь только чистые
 * функции: сырое из localStorage на входе, годный профиль на выходе. Ни
 * хранилища, ни состояния — поэтому правка формата сохранения не трогает
 * того, что профиль делает (ui/profile.js), и наоборот.
 *
 * Правило починки одно на всю запись: незнакомое и битое не роняет игру и
 * не сдвигает соседей, а становится значением по умолчанию. Старое
 * сохранение без нового поля получает то, что было бы у него честно, а не
 * пустоту, — см. claimedSteps и foundHeroes.
 */

/* Режимы, матч в которых идёт в зачёт: трофеи, журнал, счётчики побед.
   Полигон сюда не входит — там нет ни поражения, ни соперника. Список один
   на всех, иначе «сыгранный матч» у награды и у счётчика разошёлся бы. */
export const RANKED = ['gems', 'showdown', 'duo', 'ball', 'hotzone', 'knockout', 'heist', 'promotion'];

/* ---- имя ---- */

export const DEFAULT_NAME = 'ИГРОК';
export { NAME_MAX };

/**
 * Имя, каким его можно показать. Правила — в progression/names.js, одни для
 * игрока и для лидеров таблицы. Лишние символы выбрасываются молча, а вот
 * имя, которое правилам всё равно не отвечает (короткое или запрещённое),
 * заменяется именем по умолчанию: сохранение из времён до правил не должно
 * пронести в таблицу лидеров то, чего сегодня не ввести.
 */
export function cleanName(raw) {
  const name = sanitizeName(raw);
  return nameProblem(name) ? DEFAULT_NAME : name;
}

/* ---- тег ---- */

/* Сервера нет, и тег никого не находит. Он нужен как номер на карточке игрока:
   с ним профиль читается как профиль, а боевым карточкам ботов потом
   сгенерируем такие же. Алфавит без 0/O и 1/I — тег переписывают глазами,
   и эти пары там неразличимы. */
const TAG_ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TAG_LEN = 8;
const TAG_RE = new RegExp(`^[${TAG_ABC}]{${TAG_LEN}}$`);

export const isTag = (tag) => typeof tag === 'string' && TAG_RE.test(tag);

export function makeTag(random = Math.random) {
  let tag = '';
  for (let i = 0; i < TAG_LEN; i++) tag += TAG_ABC[Math.floor(random() * TAG_ABC.length)];
  return tag;
}

const DEFAULTS = {
  /* Ампер, а не Вольт: он единственный боец начальной редкости, и первый бой
     должен идти именно тем, кого шкала редкостей называет простейшим. Иначе
     ярлык на карточке врёт. Сохранённый профиль это не трогает — там свой. */
  hero: 'damage',
  mode: 'gems',
  coins: 0,
  power: 0,
  seenTraining: false,
  /* На какой карте играется каждый режим: id из библиотеки карт. Пусто —
     значит на встроенной. Хранится по режимам, а не одним полем: выбор карты
     для «кристаллов» не должен сбрасываться походом на полигон. */
  maps: {},
  /* Уровень силы каждого бойца, 1..9. Отсутствующий боец — первый уровень:
     так новый класс в реестре не требует ни миграции сохранения, ни поля. */
  levels: {},
  /* Очки силы у каждого бойца. Отсутствующий — ноль, как и с уровнями. */
  heroPower: {},
  trophies: {},
  /* Высший ранг каждого бойца. Ранг не падает: трофеи могут уйти под порог,
     а значок остаётся тем, что заработан. Хранится, а не считается — из
     нынешних трофеев его не восстановить. */
  rankBest: {},
  /* Серия побед каждого бойца. Хранится, а не считается из журнала: журнал
     короткий, а серия бывает длиннее него. */
  streaks: {},
  /* Самая длинная серия побед за всё время, на любом бойце. Хранится по той
     же причине, что и серия: из журнала её не восстановить. */
  streakBest: 0,
  trophyBest: 0,
  /* Забранные этапы Trophy Road — числа трофеев этапов. Хранится именно
     забранное, а не достигнутое: достигнутое считается из рекорда, а вот
     нажал ли игрок «Забрать», больше нигде не записано. */
  claimed: [],
  /* Ревизия пути, при которой сохранение записано последним (road.js). */
  roadRev: ROAD_REV,
  /* Бойцы, выпавшие из ящиков, и удача — сколько ящиков подряд открыто
     без бойца. Удача хранится, а не считается: иначе перезапуск игры
     сбрасывал бы выросший шанс, который игрок уже накопил. */
  boxHeroes: [],
  boxLuck: 0,
  // то же для звёздных сил: ящики подряд, где сила разыгрывалась и не выпала
  starLuck: 0,
  /* Звёздные силы: какие есть у каждого бойца и какую он берёт в бой.
     Выбор хранится отдельно от владения: купленная вторая сила не должна
     молча заменить ту, с которой игрок привык играть. */
  stars: {},
  starPick: {},
  /* Скины: какими владеет игрок и какой на каждом бойце. Как и у сил,
     выбор отдельно от владения. Бойца нет в выборе — он в базовом облике:
     старое сохранение без этих полей и есть «все в базовом», миграции
     ему не нужно. */
  skins: [],
  skinPick: {},
  name: DEFAULT_NAME,
  tag: '',
  /* Имя выбрано на экране первого запуска (ui/welcome.js). До этого
     в лобби не пускают: имя — первое, что видят друзья и соперники. */
  named: false,
  /* Пусто — любимый боец не выбран, и профиль показывает того, кем играешь.
     Выбранный держится сам по себе: иначе «любимый» менялся бы от каждого
     захода в сетку бойцов. */
  favorite: '',
  /* Сыгранные матчи и победы — по каждому режиму отдельно, а «3 на 3» и
     «Столкновение» считаются из них суммой. Хранить сразу суммы было бы
     короче, но тогда первая же плитка «побед в Нокауте» потребовала бы
     миграции, а данных для неё уже не было бы. */
  matches: {},
  wins: {},
  /* Украшения: иконка на аватарке, две иконки и пин на боевой карточке.
     Пустая строка в слоте — слот пуст, и это нормальное состояние, а не
     недосмотр: ставить украшения никто не обязан. */
  avatar: DEFAULT_ICON,
  cardIcons: ['', ''],
  pin: '',
  /* Гемы — премиум-валюта. Приходят с бесплатной ветки пасса, тратятся на сам пасс. */
  gems: 0,
  /* Сколько опыта с заданий ещё удвоится: каждый удвоитель добавляет 500. */
  doubler: 0,
  /* Сезонные украшения, которыми игрок владеет. Базовых здесь нет — они есть у всех. */
  owned: [],
  /* Пасс текущего сезона и его задания; собирается в `passState`. */
  pass: null,
  /* Награды за бои текущих суток; собирается в `dailyState`. */
  daily: null,
  /* Матчи в зачёт каждым бойцом: по ним магазин знает, кем играют больше
     всех. Считаются с появления магазина — раньше их не было нигде. */
  played: {},
  /* Витрина магазина; собирается в `shopState`. */
  shop: null,
  /* Почта: пришедшие письма, новые первыми; собирается в `mailState`. */
  mail: [],
  /* Мастерство: очки каждого бойца и уровни, награды за которые уже забраны.
     Очки хранятся, а не считаются: из журнала в двадцать боёв их не собрать. */
  mastery: {},
  masteryClaimed: {},
  /* Титул рядом с именем: id из progression/mastery.js или пустая строка. */
  title: '',
};

/* Опыт, забранные уровни и задания сезона. Сезон кончился — всё это
   начинается заново, кроме `uid`: номера заданий не повторяются никогда,
   иначе замена задания могла бы попасть в уже выполненное. */
const QUEST_STATS = ['wins', 'matches', 'team', 'kills', 'damage', 'heal', 'safe', 'cubes', 'trophies'];

function questOf(raw) {
  if (!raw || typeof raw !== 'object' || !QUEST_STATS.includes(raw.stat)) return null;
  const goal = count(raw.goal);
  if (!goal) return null;
  const progress = Math.min(goal, count(raw.progress));
  const q = {
    uid: count(raw.uid), tier: ['daily', 'season', 'mega'].includes(raw.tier) ? raw.tier : 'daily',
    stat: raw.stat, goal, xp: count(raw.xp), progress, done: progress >= goal,
  };
  for (const key of ['mode', 'hero', 'need']) if (typeof raw[key] === 'string') q[key] = raw[key];
  if (raw.pass === true) q.pass = true;
  return q;
}

const questList = (raw) => (Array.isArray(raw) ? raw.map(questOf).filter(Boolean) : []);
const intOr = (n, fallback) => (Number.isSafeInteger(n) ? n : fallback);

export function passState(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const levels = (arr) => [...new Set((Array.isArray(arr) ? arr : []).filter((l) => Number.isInteger(l) && l >= 1 && l <= PASS_MAX))];
  const m = p.mega && typeof p.mega === 'object' ? p.mega : {};
  const variants = questList(m.variants);
  const whole = variants.length === MEGA_CHOICES;
  return {
    /* -1 — пасса ещё не было: сезон 0 (бета) — настоящий номер, а не «пусто». */
    season: intOr(p.season, -1), xp: count(p.xp), premium: p.premium === true,
    free: levels(p.free), paid: levels(p.paid), bonus: count(p.bonus),
    day: intOr(p.day, -1), rerollDay: intOr(p.rerollDay, -1),
    /* Номер недели последней пачки сезонных. Раньше здесь было `period` —
       номер трёхдневки с одиночным заданием; у недель другая нумерация,
       и старое число под новым именем задержало бы пачку на месяцы. */
    batch: intOr(p.batch, -1),
    daily: questList(p.daily), quests: questList(p.quests), uid: count(p.uid),
    mega: {
      index: Math.min(MEGA_COUNT, count(m.index)),
      /* Неполный набор вариантов не чиним по одному: проще разыграть заново. */
      variants: whole ? variants : [],
      choice: Math.min(MEGA_CHOICES - 1, count(m.choice)),
      ready: whole && m.ready === true,
    },
  };
}

/**
 * Сутки наград за бои. Лежит рядом с пассом, а не внутри него: сезон
 * кончился — пасс начинается с нуля, а лимит опыта и победы дня к сезону
 * не привязаны и сгорают только с полуночью. Битые числа не дают лишнего:
 * опыт зажат лимитом, побед не больше, чем наград.
 */
export function dailyState(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  return {
    day: intOr(d.day, -1),
    xp: Math.min(DAILY_XP_CAP, count(d.xp)),
    wins: Math.min(WIN_REWARDS.length, count(d.wins)),
  };
}

export const CARD_ICONS = 2;

/* Пины в бою — три, один набор на все бойцы. Сначала набор был у каждого
   бойца свой, как в жанре, но игроки его не полюбили: пины — это реакции
   самого игрока, а не бойца, и собирать одно и то же двенадцать раз было
   просто работой. Пустых слотов здесь не бывает: меню в бою всегда показывает три пина, и дырка в нём
   выглядела бы поломкой. */
export const PIN_SLOTS = 3;
export const DEFAULT_PINS = ['smile', 'thumbsup', 'rage'];

/* Три разных пина по местам. Битый или повторный id заменяется первым
   из набора по умолчанию, которого ещё нет в слотах, — так записи
   чинятся без сдвига соседей. */
function pinSlots(raw, owns) {
  const src = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < PIN_SLOTS; i++) {
    const id = src[i];
    out.push(isPin(id) && owns(id) && !out.includes(id) ? id : '');
  }
  const spare = [...DEFAULT_PINS, ...PINS.filter((pin) => !pin.season).map((pin) => pin.id)];
  for (let i = 0; i < PIN_SLOTS; i++) {
    if (!out[i]) out[i] = spare.find((id) => !out.includes(id));
  }
  return out;
}

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
const perMode = src => Object.fromEntries(RANKED.map(id => [id, count(src?.[id])]));

/* Слоты карточки — всегда ровно два, по местам. Незнакомая иконка (боец,
   которого убрали из игры) и повтор в соседнем слоте превращаются в пустоту,
   а не сдвигают соседа: игрок ставил иконку именно на это место. */
function cardSlots(raw, owns) {
  const src = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < CARD_ICONS; i++) {
    const id = src[i];
    out.push(isIcon(id) && owns(id) && !out.includes(id) ? id : '');
  }
  return out;
}

/* Открыт ли боец или режим при таком списке забранного. Вынесено из Profile,
   потому что спрашивать надо ещё до того, как профиль собран: выбранный
   в сохранении боец может оказаться закрытым. */
export function isOpen(claimed, kind, id) {
  const step = unlockStep(kind, id);
  return !step || claimed.includes(step.at);
}

export function heroOpen(claimed, found, id) {
  const how = heroUnlock(id);
  if (how === 'box') return found.includes(id);
  return how === 'start' || isOpen(claimed, 'hero', id);
}

/**
 * Бойцы из ящиков. Сохранение без этого поля — из времён, когда такие бойцы
 * были открыты всегда, и правило то же, что у пути: чем уже играли, во что
 * вложились, того не отнимаем. Очки силы тоже считаются: ящики давно клали
 * их этим бойцам, и без бойца они стали бы мёртвым грузом.
 */
function foundHeroes(data, trophies, levels, heroPower) {
  const boxOnly = HERO_LIST.filter((h) => heroUnlock(h.id) === 'box').map((h) => h.id);
  if (Array.isArray(data.boxHeroes)) {
    return [...new Set(data.boxHeroes.filter((id) => boxOnly.includes(id)))];
  }
  return boxOnly.filter((id) => trophies[id] > 0 || levels[id] > 1 || heroPower[id] > 0
    || data.hero === id || data.favorite === id);
}

/**
 * Забранные этапы. Этап, которого в таблице нет, выбрасывается: его число
 * сдвинули или убрали, и помнить его — значит однажды выдать чужую награду.
 *
 * Сохранение без этого поля — из времён, когда все бойцы и режимы были открыты.
 * Отнимать у такого игрока то, чем он уже играл, нечестно: боец мог быть
 * прокачан за его монеты. Поэтому ему засчитываются этапы бойцов с трофеями
 * или уровнем, режимов с матчами, и выбранные сейчас боец и режим. Всё прочее
 * он забирает на пути сам, в том числе монеты за уже пройденные этапы.
 */
function claimedSteps(data, trophies, levels, matches) {
  if (Array.isArray(data.claimed)) {
    return [...new Set(data.claimed.filter((at) => stepAt(at)))];
  }
  return ROAD_STEPS.filter((s) => (s.kind === 'hero' && (trophies[s.id] > 0 || levels[s.id] > 1 || data.hero === s.id))
    || (s.kind === 'mode' && s.ids.some((id) => matches[id] > 0 || data.mode === id))).map((s) => s.at);
}

/**
 * Бойцы, переставленные на пути. Этап помнится числом трофеев, поэтому
 * без переноса игрок, забравший Вольта на 10, после перемены остался бы
 * без Вольта, но с Тиной. Правило то же, что везде в схеме: чем уже играли,
 * не отнимаем. Забравший этап до перемены сохраняет прежнего бойца (он
 * теперь из ящиков — записывается как выпавший) и получает нового: этап-то
 * забран. А кому новый боец уже выпал из ящика, тому этап засчитывается —
 * иначе боец из ящика снова закрылся бы до этого этапа.
 */
const ROAD_MOVES = [
  { rev: 2, at: 10, was: 'blaster', now: 'ferry' },
];

function moveRoadHeroes(data, claimed, boxHeroes) {
  if (!Array.isArray(data.claimed)) return;   // старое сохранение без этапов чинит claimedSteps
  const rev = count(data.roadRev) || 1;
  for (const m of ROAD_MOVES) {
    if (rev >= m.rev) continue;
    if (claimed.includes(m.at) && !boxHeroes.includes(m.was)) boxHeroes.push(m.was);
    if (Array.isArray(data.boxHeroes) && data.boxHeroes.includes(m.now) && !claimed.includes(m.at)) claimed.push(m.at);
  }
}

/* Силы каждого бойца: только настоящие id его сил, без повторов. Выбранная —
   из имеющихся, а если выбора нет или он битый — первая имеющаяся. */
function starState(data) {
  const stars = {};
  const starPick = {};
  for (const h of HERO_LIST) {
    const own = [...new Set(Array.isArray(data.stars?.[h.id]) ? data.stars[h.id] : [])]
      .filter((id) => starPowerOf(h, id));
    if (!own.length) continue;
    stars[h.id] = own;
    starPick[h.id] = own.includes(data.starPick?.[h.id]) ? data.starPick[h.id] : own[0];
  }
  return { stars, starPick };
}

/**
 * Скины: только настоящие id из каталога, без повторов. Выбранный — только
 * свой скин своего бойца; чужой, незнакомый или не купленный выбор молча
 * становится базовым обликом, а не роняет профиль: скин могли убрать из
 * каталога, а запись — поправить руками.
 */
/* Письмо из каталога, которого там больше нет, выбрасывается: показать
   его нечем, а награда без каталога ничего не значит. Письмо админа
   чинится тем же правилом, что проверяет его сервер (cleanLetter), —
   битое выбрасывается целиком. Повтор одного id — тоже: письмо приходит
   раз, и второе было бы второй наградой. */
function mailState(raw) {
  const seen = new Set();
  const list = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    if (!m || typeof m.id !== 'string' || seen.has(m.id)) continue;
    const base = { id: m.id, at: count(m.at), read: m.read === true, claimed: m.claimed === true };
    if (letterOf(m.id)) list.push(base);
    else if (m.id.startsWith(ADMIN_PREFIX)) {
      const letter = cleanLetter(m);
      if (!letter) continue;
      list.push({ ...base, title: letter.title, text: letter.text, gifts: letter.gifts });
    } else continue;
    seen.add(m.id);
  }
  return list.sort((a, b) => b.at - a.at);
}

function skinState(data) {
  const skins = [...new Set((Array.isArray(data.skins) ? data.skins : []).filter((id) => skinById(id)))];
  const skinPick = {};
  for (const h of HERO_LIST) {
    const id = data.skinPick?.[h.id];
    if (skins.includes(id) && skinById(id).hero === h.id) skinPick[h.id] = id;
  }
  return { skins, skinPick };
}

/**
 * Витрина магазина: день и три дня, на которые она собрана, день ротации
 * скинов и сами товары
 * с отметкой «куплено». Битый товар снимается с витрины, а не роняет её:
 * витрина пересоберётся в новые сутки, а до тех пор просто на ячейку меньше.
 * Незнакомый день — ноль, и тогда витрина соберётся заново при первом заходе.
 */
export function shopState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const list = (arr) => (Array.isArray(arr) ? arr : [])
    .filter((o) => validOffer(o) && typeof o.id === 'string')
    .map((o) => ({ ...o, bought: o.bought === true }));
  return {
    day: intOr(s.day, 0), deals: list(s.deals),
    period: intOr(s.period, 0), offers: list(s.offers),
    skinDay: intOr(s.skinDay, 0),
    // цену скина назначает каталог, а не сохранение
    skins: list(s.skins).filter((o) => o.kind === 'skin').map((o) => ({ ...skinOffer(skinById(o.skin)), bought: o.bought })),
  };
}

/**
 * Мастерство бойцов. Забранный уровень не может быть выше достигнутого: награду
 * нельзя получить раньше очков, а запись, где так вышло, чинится по очкам.
 * Уровни хранятся списком по возрастанию без повторов.
 */
function masteryState(data) {
  const mastery = Object.fromEntries(HERO_LIST.map((h) => [h.id, Math.min(MASTERY_CAP, count(data.mastery?.[h.id]))]));
  const masteryClaimed = {};
  for (const h of HERO_LIST) {
    const reached = masteryLevel(mastery[h.id]);
    const src = Array.isArray(data.masteryClaimed?.[h.id]) ? data.masteryClaimed[h.id] : [];
    masteryClaimed[h.id] = [...new Set(src.filter((n) => Number.isInteger(n) && n >= 1 && n <= MASTERY_MAX && n <= reached))]
      .sort((a, b) => a - b);
  }
  return { mastery, masteryClaimed };
}

export function normalize(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const trophies = Object.fromEntries(HERO_LIST.map(h => [h.id, count(data.trophies?.[h.id])]));
  const streaks = Object.fromEntries(HERO_LIST.map(h => [h.id, count(data.streaks?.[h.id])]));
  // старое сохранение высшего ранга не знает — меньше нынешнего он не бывает
  const rankBest = Object.fromEntries(HERO_LIST.map(h => [h.id, Math.max(count(data.rankBest?.[h.id]), heroRank(trophies[h.id]))]));
  const levels = Object.fromEntries(HERO_LIST.map(h => [h.id, clampLevel(data.levels?.[h.id] ?? 1)]));
  const total = Object.values(trophies).reduce((sum, n) => sum + n, 0);
  const matches = perMode(data.matches);
  /* Побед не бывает больше, чем матчей: битая запись не должна рисовать
     в профиле невозможную статистику. */
  const wins = Object.fromEntries(RANKED.map(id => [id, Math.min(count(data.wins?.[id]), matches[id])]));
  const claimed = claimedSteps(data, trophies, levels, matches);
  const heroPower = Object.fromEntries(HERO_LIST.map(h => [h.id, count(data.heroPower?.[h.id])]));
  const boxHeroes = foundHeroes(data, trophies, levels, heroPower);
  moveRoadHeroes(data, claimed, boxHeroes);
  /* Закрытый или незнакомый боец в сохранении — не повод играть им: выходим
     бойцом и режимом по умолчанию, они открыты всегда. */
  const hero = Object.hasOwn(HEROES, data.hero) && heroOpen(claimed, boxHeroes, data.hero) ? data.hero : DEFAULTS.hero;
  const mode = typeof data.mode === 'string' && isOpen(claimed, 'mode', data.mode) ? data.mode : DEFAULTS.mode;
  /* Сезонное украшение, которого у игрока нет, снимается со всех слотов:
     вписанный руками id не должен давать того, что даёт только пасс. */
  const owned = [...new Set((Array.isArray(data.owned) ? data.owned : []).filter(isSeasonCosmetic))];
  const { mastery, masteryClaimed } = masteryState(data);
  /* То же правило для украшений мастерства: иконка бойца, которую вписали
     руками, не открывается без золота II на его шкале. */
  const owns = (id) => (!isSeasonCosmetic(id) || owned.includes(id))
    && (!isMasteryCosmetic(id) || decorOwned(id, masteryClaimed));
  return {
    ...DEFAULTS, ...data, trophies, rankBest, streaks, levels, matches, wins, claimed, hero, mode, roadRev: ROAD_REV,
    coins: count(data.coins), power: count(data.power),
    heroPower, boxHeroes, boxLuck: Math.min(LUCK_CAP, count(data.boxLuck)),
    starLuck: Math.min(LUCK_CAP, count(data.starLuck)),
    trophyBest: Math.max(total, count(data.trophyBest)),
    // старое сохранение рекорда не знает — меньше текущей серии он не бывает
    streakBest: Math.max(count(data.streakBest), ...Object.values(streaks)),
    name: cleanName(data.name),
    tag: typeof data.tag === 'string' && TAG_RE.test(data.tag) ? data.tag : makeTag(),
    /* Сохранение из времён до экрана имени — уже игрок со своим именем
       (или с «ИГРОК», которое он оставил сам). Экран первого запуска
       ему не показывается: он не первый. */
    named: typeof data.named === 'boolean' ? data.named : Object.keys(data).length > 0,
    favorite: Object.hasOwn(HEROES, data.favorite) && heroOpen(claimed, boxHeroes, data.favorite) ? data.favorite : '',
    avatar: isIcon(data.avatar) && owns(data.avatar) ? data.avatar : DEFAULT_ICON,
    cardIcons: cardSlots(data.cardIcons, owns),
    pin: isPin(data.pin) && owns(data.pin) ? data.pin : '',
    /* Сохранение из времён наборов по бойцам отдаёт общему набору пины
       бойца, выбранного сейчас: ими игрок и играл последним. */
    battlePins: pinSlots(data.battlePins ?? data.heroPins?.[hero], owns),
    heroPins: undefined,
    gems: count(data.gems), doubler: count(data.doubler), owned,
    ...starState(data),
    ...skinState(data),
    pass: passState(data.pass),
    daily: dailyState(data.daily),
    played: Object.fromEntries(HERO_LIST.map(h => [h.id, count(data.played?.[h.id])])),
    shop: shopState(data.shop),
    mail: mailState(data.mail),
    mastery, masteryClaimed,
    title: masteryTitleHero(data.title) && decorOwned(data.title, masteryClaimed) ? data.title : '',
  };
}
