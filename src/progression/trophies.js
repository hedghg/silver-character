import { ROAD_STEPS } from '@as/progression/road.js';

/*
 * Баланс привязан к текущим трофеям конкретного бойца, до начисления за матч.
 * `gemWin` и `gemLoss` — победа и поражение в командных режимах, `places` —
 * места Столкновения с первого по десятое.
 *
 * Шкала по просьбе игроков стала жёстче: трофеи были слишком лёгкими, и
 * высокий счёт ничего не говорил о том, как человек играет. До 300 штрафы
 * мягкие — это ещё обучение; с 500 поражение уже ощутимо; с 750 победа
 * дешевеет, а поражение дорожает, и к 1200 одно поражение съедает четыре
 * победы: дальше растут только те, кто выигрывает заметно чаще, чем
 * проигрывает. Серия побед идёт сверху и не урезается нарочно — на высоких
 * трофеях она и есть главный способ расти.
 */
export const TROPHY_BANDS = [
  { min: 0, label: '0–99', gemWin: 8, gemLoss: 0, places: [10, 8, 6, 4, 3, 2, 1, 0, 0, 0] },
  { min: 100, label: '100–299', gemWin: 8, gemLoss: -2, places: [10, 8, 6, 4, 3, 1, 0, -1, -2, -2] },
  { min: 300, label: '300–499', gemWin: 8, gemLoss: -4, places: [10, 8, 6, 4, 2, 0, -1, -3, -4, -5] },
  { min: 500, label: '500–749', gemWin: 8, gemLoss: -6, places: [10, 8, 6, 3, 1, -1, -3, -5, -6, -7] },
  { min: 750, label: '750–899', gemWin: 7, gemLoss: -9, places: [9, 8, 6, 4, 2, -1, -2, -5, -6, -10] },
  { min: 900, label: '900–999', gemWin: 6, gemLoss: -10, places: [8, 7, 5, 3, 1, -2, -3, -6, -7, -11] },
  { min: 1000, label: '1000–1099', gemWin: 5, gemLoss: -11, places: [7, 6, 4, 2, 0, -3, -4, -7, -8, -12] },
  { min: 1100, label: '1100–1199', gemWin: 4, gemLoss: -12, places: [5, 4, 3, 1, -1, -4, -5, -8, -9, -13] },
  { min: 1200, label: '1200+', gemWin: 3, gemLoss: -13, places: [4, 3, 2, 0, -2, -4, -5, -8, -9, -12] },
];

/* Сколько мест в парном столкновении — по числу пар. */
export const DUO_PLACES = 5;

export function trophyBand(trophies) {
  return TROPHY_BANDS.findLast(b => trophies >= b.min) || TROPHY_BANDS[0];
}

/* `bonus` — прибавка за серию побед (см. streakBonus). Она идёт до поправки
   на ноль, но к поражению её не бывает, так что поправку не задевает. */
export function trophyChange(mode, result, trophies = 0, bonus = 0) {
  if (!result) return 0;
  const band = trophyBand(trophies);
  let delta = 0;
  if (['gems', 'ball', 'hotzone', 'knockout', 'heist', 'promotion'].includes(mode) && !result.draw) {
    delta = result.win ? band.gemWin : band.gemLoss;
  }
  if (mode === 'showdown' && Number.isInteger(result.place)) {
    delta = band.places[result.place - 1] ?? 0;
  }
  /* Пар пять, а не десять: место пары стоит того же, что нечётное место
     одиночной, — первое как первое, второе как третье и так до девятого. */
  if (mode === 'duo' && Number.isInteger(result.place) && result.place >= 1 && result.place <= DUO_PLACES) {
    delta = band.places[2 * result.place - 2] ?? 0;
  }
  return Math.max(-trophies, delta + bonus);
}

/* ---- серия побед ---- */

/**
 * Серия побед у каждого бойца своя: она про то, как игрок сейчас идёт на этом
 * бойце, а смена бойца — не повод обнулять разгон на другом. Бонус — со второй
 * победы подряд, по трофею за каждую победу серии сверх первой, но не больше
 * десяти: иначе длинная серия на низких трофеях давала бы вдвое больше, чем
 * сама победа, и таблица трофеев превращалась бы в таблицу терпения.
 */
export const STREAK_BONUS_MAX = 10;

/**
 * Что матч делает с серией: 'win' — продолжает, 'keep' — не трогает, 'loss' —
 * обрывает. В Столкновении победой для серии считается первая четвёрка:
 * первое место из десяти — редкость, и серия на нём одном почти не жила бы.
 * Пятое место — середина: трофеев оно даёт немного, и обрывать за него серию
 * было бы обидно, а продолжать — щедро. Ничья серию тоже не трогает.
 */
export function streakOutcome(mode, result) {
  if (!result) return 'keep';
  if (mode === 'showdown') {
    const places = TROPHY_BANDS[0].places.length;
    if (!Number.isInteger(result.place) || result.place < 1 || result.place > places) return 'keep';
    return result.place <= 4 ? 'win' : result.place === 5 ? 'keep' : 'loss';
  }
  /* У пар та же граница, что у одиночек: первые два места из пяти —
     примерно первая четвёрка из десяти, третье — середина. */
  if (mode === 'duo') {
    if (!Number.isInteger(result.place) || result.place < 1 || result.place > DUO_PLACES) return 'keep';
    return result.place <= 2 ? 'win' : result.place === 3 ? 'keep' : 'loss';
  }
  if (result.draw) return 'keep';
  return result.win ? 'win' : 'loss';
}

/** Серия после матча. */
export function nextStreak(streak, outcome) {
  if (outcome === 'win') return streak + 1;
  return outcome === 'loss' ? 0 : streak;
}

/** Прибавка к трофеям за победу, после которой серия стала `streak`. */
export const streakBonus = (streak) => Math.min(STREAK_BONUS_MAX, Math.max(0, streak - 1));

/**
 * Трофеи и серия за рейтинговый матч по итогу `result`. Одна формула на два
 * места: бой с ботами считает её у себя (matchReward), сетевой — сервер
 * (server/accounts.js), и расходиться им нельзя. `trophies` и `streak` —
 * бойца до матча.
 */
export function matchTrophies(mode, result, trophies = 0, streak = 0) {
  const outcome = streakOutcome(mode, result);
  const next = nextStreak(streak, outcome);
  const bonus = outcome === 'win' ? streakBonus(next) : 0;
  return {
    trophies: trophyChange(mode, result, trophies, bonus),
    streak: next, streakBonus: bonus, streakLost: outcome === 'loss' ? streak : 0,
  };
}

export const signedTrophies =n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';

/**
 * Ранг бойца — то же, что и трофеи, только крупными цифрами: одно число,
 * по которому видно, сколько с этим бойцом сыграно. Тридцать пять ступеней,
 * последняя — на 1250. Материал значка (ui/rankbadge.js) меняется на круглых
 * сотнях с четвертью — 250, 500, 750, 1000, — поэтому шаги внутри материала
 * подобраны так, чтобы его границы легли ровно на них: первые, деревянные,
 * ранги мелкие и частые, дальше каждый ранг — полсотни трофеев.
 */
export const RANK_STEPS = [
  0, 20, 45, 70, 100, 130, 160, 190, 220,                 // 1–9: дерево, до 249
  250, 275, 300, 325, 350, 375, 400, 425, 450, 475,       // 10–19: серебро, до 499
  500, 550, 600, 650, 700,                                // 20–24: золото, до 749
  750, 800, 850, 900, 950,                                // 25–29: алмаз, до 999
  1000, 1050, 1100, 1150, 1200,                           // 30–34: мифический, до 1249
  1250,                                                   // 35: чёрный
];

export const heroRank = (trophies) => RANK_STEPS.filter((n) => trophies >= n).length;

/**
 * Путь до следующего ранга, 0..1; на последнем — 1. Одна формула на экран
 * бойца и плашку над бойцом в лобби: полоска у ранга должна показывать то же,
 * что и значок рядом, а не общий счёт или этап пути.
 */
export function rankProgress(trophies) {
  const rank = heroRank(trophies);
  const next = RANK_STEPS[rank];
  if (next === undefined) return 1;
  const prev = RANK_STEPS[rank - 1] || 0;
  return (trophies - prev) / (next - prev);
}

/**
 * Полоска до следующего ранга для показанного ранга `rank`, 0..1. Ранг не
 * падает, а трофеи могут упасть ниже его порога, поэтому отдельно от
 * `rankProgress` (тот считает ранг из самих трофеев): здесь ранг дан,
 * и ушедшие под порог трофеи дают пустую полоску, а не отрицательную.
 */
export function rankFill(rank, trophies) {
  const next = RANK_STEPS[rank];
  if (next === undefined) return 1;
  const prev = RANK_STEPS[rank - 1] || 0;
  return Math.min(1, Math.max(0, (trophies - prev) / (next - prev)));
}

/* Этапы Trophy Road. Числа берутся из таблицы наград: страница пути, полоска
   на главном экране и полоска в профиле не должны знать о своих этапах
   отдельно — третья копия списка сделала бы расхождение делом времени. */
export const ROAD = [0, ...ROAD_STEPS.map((s) => s.at)];

/** Следующий этап после счёта `n`, или null — если все пройдены. */
export const nextStop = (n) => ROAD.find((s) => s > n) ?? null;

/**
 * Заполнение полоски пути, 0..1. Считается от прошлого этапа до следующего:
 * на пути к 2000 от всего счёта полоска стояла бы полной задолго до цели.
 */
export function roadProgress(n) {
  const next = nextStop(n);
  if (next === null) return 1;
  const prev = ROAD.filter((s) => s <= n).pop() ?? 0;
  return Math.min(1, (n - prev) / (next - prev));
}
