/**
 * Задания пасса: из чего они собираются, сколько за них дают и как матч
 * двигает их вперёд. Здесь нет ни профиля, ни часов — сюда приходят готовые
 * списки открытых бойцов и режимов, генератор случайных чисел и итог матча.
 *
 * Три вида заданий:
 *   ежедневные — три в день, третье только с пассом; 200 XP;
 *   сезонные   — раз в неделю пачка из трёх и четвёртого за пасс, живут до
 *                конца сезона; 500 XP;
 *   мега       — цепочка из 13 за сезон, у каждого три варианта условия на выбор;
 *                первые восемь для всех (1500 XP), остальные только с пассом (3000 XP)
 *                и вдвое длиннее. Сверху опыта — своя награда у каждого звена.
 *
 * Пороги подобраны по безголовым матчам ботов (в среднем за бой: около
 * 15 000 урона, три убийства, у лекаря ~600 лечения, в Ограблении ~1 000
 * урона сейфу): ежедневное делается за два-три боя, сезонное — за пять-восемь,
 * мега — за двадцать-тридцать. Числа округлены до «красивых»: 40 000, а не
 * 43 750, — задание читают глазами, а не калькулятором.
 */

export const QUEST_XP = { daily: 200, season: 500 };
export const DAILY_SLOTS = 3;          // последний — только с пассом
/* Сезонные приходят пачкой: три для всех и четвёртое только с пассом, как
   третье ежедневное. Пачка раз в неделю, а не раз в три дня, как одиночное
   задание раньше: с пачкой по 500 XP за штуку трёхдневный шаг вчетверо
   ускорил бы пасс, а неделя держит бесплатный опыт с сезонных около
   прежних ~170 XP в день. */
export const SEASON_EVERY = 7;         // новая пачка сезонных — раз в столько дней
export const SEASON_BATCH = 3;         // сезонных в пачке для всех; ещё одно — с пассом
export const MEGA_COUNT = 13;
export const MEGA_FREE = 8;            // первые восемь доступны без пасса
export const MEGA_CHOICES = 3;
export const megaXp = (index) => (index < MEGA_FREE ? 1500 : 3000);

/* Кто из бойцов лечит способностями: Аурис зоной, Убийца роем, Трубик
   горном. Задание на лечение выдаётся, только если хотя бы один из них
   открыт, — иначе его нечем выполнить. */
export const HEALERS = ['support', 'assassin', 'trubik'];

/* Командные режимы: победа в них — обычное дело. В Столкновении победа —
   только первое место, и задание «выиграй 2 боя» там растянулось бы на вечер. */
const TEAM_MODES = ['gems', 'ball', 'hotzone', 'knockout', 'heist', 'promotion'];

/**
 * Шаблоны. `need`: 'mode' — задание про один открытый режим, 'teamMode' — про
 * открытый командный, 'hero' — про открытого бойца, 'healer' — про открытого
 * лекаря. `mode` — задание привязано к конкретному режиму и выдаётся, только
 * если он открыт.
 */
const DAILY = [
  { stat: 'wins', goal: 2 },
  { stat: 'wins', goal: 2, need: 'teamMode' },
  { stat: 'matches', goal: 3 },
  { stat: 'matches', goal: 2, need: 'mode' },
  { stat: 'kills', goal: 8 },
  { stat: 'damage', goal: 40000 },
  { stat: 'damage', goal: 25000, need: 'hero' },
  { stat: 'heal', goal: 1500, need: 'healer' },
];

const SEASON = [
  { stat: 'wins', goal: 5 },
  { stat: 'wins', goal: 3, need: 'teamMode' },
  { stat: 'wins', goal: 3, need: 'hero' },
  { stat: 'matches', goal: 8 },
  { stat: 'team', goal: 5 },
  { stat: 'kills', goal: 15 },
  { stat: 'damage', goal: 100000 },
  { stat: 'heal', goal: 3000, need: 'healer' },
  { stat: 'safe', goal: 3000, mode: 'heist' },
  { stat: 'cubes', goal: 10, mode: 'showdown' },
  { stat: 'trophies', goal: 50 },
];

const MEGA = [
  { stat: 'wins', goal: 15 },
  { stat: 'matches', goal: 30 },
  { stat: 'team', goal: 20 },
  { stat: 'kills', goal: 50 },
  { stat: 'damage', goal: 300000 },
  { stat: 'heal', goal: 10000, need: 'healer' },
  { stat: 'trophies', goal: 100 },
];

const TEMPLATES = { daily: DAILY, season: SEASON, mega: MEGA };

const pick = (list, random) => list[Math.floor(random() * list.length)];

/* Ключ шаблона: два задания с одним ключом в одном списке — повтор, даже
   если выпали разные бойцы или режимы. «Выиграй 2 боя» дважды в день скучно.
   Режим входит в ключ только у заданий, привязанных к режиму намертво
   (сейф, кубы): у выбранного случайно он шаблона не отличает. */
const keyOf = (q) => `${q.stat}:${q.need || ''}:${q.need ? '' : q.mode || ''}`;

/**
 * Собрать задание вида `tier`. `open` — { heroes, modes }: открытые сейчас.
 * `avoid` — задания, которые уже стоят рядом: их шаблоны не повторяются.
 * `pass` — задание только для владельцев пасса (у мега — длиннее вдвое).
 * Возвращает задание без uid и прогресса или null, если собрать не из чего.
 */
export function makeQuest(tier, { random = Math.random, open, avoid = [], pass = false, xp } = {}) {
  const taken = new Set(avoid.map(keyOf));
  const heroes = open?.heroes || [];
  const modes = open?.modes || [];
  const healers = heroes.filter((id) => HEALERS.includes(id));
  const teamModes = modes.filter((id) => TEAM_MODES.includes(id));
  const usable = TEMPLATES[tier].filter((t) => !taken.has(keyOf(t))
    && (!t.mode || modes.includes(t.mode))
    && (t.need !== 'hero' || heroes.length)
    && (t.need !== 'healer' || healers.length)
    && (t.need !== 'mode' || modes.length)
    && (t.need !== 'teamMode' || teamModes.length));
  if (!usable.length) return null;

  const t = pick(usable, random);
  const q = { tier, stat: t.stat, goal: t.goal * (tier === 'mega' && pass ? 2 : 1) };
  if (t.need) q.need = t.need;
  if (t.mode) q.mode = t.mode;
  if (t.need === 'hero') q.hero = pick(heroes, random);
  if (t.need === 'healer') q.hero = pick(healers, random);
  if (t.need === 'mode') q.mode = pick(modes, random);
  if (t.need === 'teamMode') q.mode = pick(teamModes, random);
  q.xp = xp ?? QUEST_XP[tier];
  if (pass) q.pass = true;
  return q;
}

/**
 * Итог матча для заданий. `r` — начисленная награда из Profile.award, `team` —
 * командный ли режим. Полигон и прогоны карт сюда не доходят: у них `ranked`
 * ложен, и задание от них не двигается.
 */
export function questDelta(q, s) {
  if (!s?.ranked) return 0;
  if (q.mode && q.mode !== s.mode) return 0;
  if (q.hero && q.hero !== s.hero) return 0;
  switch (q.stat) {
    case 'wins': return s.win ? 1 : 0;
    case 'matches': return 1;
    case 'team': return s.team ? 1 : 0;
    case 'kills': return s.kills || 0;
    case 'damage': return Math.round(s.damage || 0);
    case 'heal': return Math.round(s.heal || 0);
    case 'safe': return Math.round(s.safe || 0);
    case 'cubes': return s.cubes || 0;
    // потерянные трофеи задание назад не отматывают — только набранные
    case 'trophies': return Math.max(0, s.trophies || 0);
    default: return 0;
  }
}

/** «40 000» — тысячи через неразрывный пробел, как на табло. */
export const bigNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Текст задания. Имена бойцов и режимов приходят функциями: этот модуль
 * не знает интерфейса, а названия режимов живут в нём.
 */
export function questText(q, heroName = (id) => id, modeName = (id) => id) {
  const n = bigNum(q.goal);
  const hero = q.hero ? ` за ${heroName(q.hero)}` : '';
  const mode = q.mode ? ` в режиме «${modeName(q.mode)}»` : '';
  switch (q.stat) {
    case 'wins': return `Выиграй ${n} ${plural(q.goal, 'бой', 'боя', 'боёв')}${hero}${mode}`;
    case 'matches': return `Сыграй ${n} ${plural(q.goal, 'бой', 'боя', 'боёв')}${hero}${mode}`;
    case 'team': return `Сыграй ${n} ${plural(q.goal, 'бой', 'боя', 'боёв')} в команде`;
    case 'kills': return `Победи ${n} ${plural(q.goal, 'врага', 'врагов', 'врагов')}${hero}${mode}`;
    case 'damage': return `Нанеси ${n} урона${hero}${mode}`;
    case 'heal': return `Восстанови ${n} здоровья${hero}`;
    case 'safe': return `Нанеси ${n} урона сейфу`;
    case 'cubes': return `Собери ${n} ${plural(q.goal, 'куб', 'куба', 'кубов')} силы`;
    case 'trophies': return `Набери ${n} ${plural(q.goal, 'трофей', 'трофея', 'трофеев')}`;
    default: return '';
  }
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

/**
 * Награда мега-задания сверх опыта — у каждого звена цепочки своя, одна.
 * Раньше пять наград шли по кругу, а гемы клеились сверху к каждому
 * заданию: две плитки не помещались в карточку, и гемы мельчили — по 5 за
 * задание их никто не замечал. Теперь гемы — отдельные звенья, крупные
 * и видимые заранее в цепочке. Сумма та же: 40 в бесплатной части
 * (звенья 3 и 7), ещё 25 с пассом (звено 11) — сверх того, что пасс
 * окупается своей бесплатной веткой, они уходят в магазин. Последнее, самое длинное звено даёт мегаящики.
 */
const box = (size, n) => Array.from({ length: n }, () => ({ kind: 'box', size }));
export const MEGA_REWARDS = [
  [{ kind: 'power', amount: 500 }],
  [{ kind: 'coins', amount: 1000 }],
  [{ kind: 'gems', amount: 20 }],
  box('small', 10),
  box('big', 5),
  box('mega', 2),
  [{ kind: 'gems', amount: 20 }],
  [{ kind: 'power', amount: 500 }],
  [{ kind: 'coins', amount: 1000 }],
  box('small', 10),
  [{ kind: 'gems', amount: 25 }],
  box('big', 5),
  box('mega', 2),
];

export const megaReward = (index) => MEGA_REWARDS[index] || [];
