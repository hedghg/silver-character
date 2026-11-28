/**
 * Журнал боёв: чем кончились последние матчи и кто в них играл.
 *
 * Пишется он ровно там же, где начисляется награда, — по одному разу на матч,
 * и не хранит ни одного числа, которое можно было бы посчитать заново: в
 * записи лежит то, что после матча больше нигде не существует. Состав команд,
 * место в столкновении, изменение трофеев — всё это живёт секунду и
 * пропадает вместе с миром.
 *
 * Хранится двадцать последних записей. Больше — и это уже не журнал, а архив,
 * который никто не листает; localStorage при этом не резиновый, а каждая
 * запись тащит за собой состав из одиннадцати бойцов.
 */

import { storage } from '@as/platform/index.js';
const KEY = 'azurestars.battlelog';
const MAX = 20;

/**
 * Трофеи бота. У бота их нет и быть не может — он живёт одну партию, — но
 * пустая клетка там, где у игрока стоит число, читается как поломка. Поэтому
 * подбираем правдоподобное: соперники в матче примерно твоей силы, значит и
 * счёт у них примерно твой. Число фиксируется в записи навсегда — пересчёт
 * при каждом открытии журнала выглядел бы как жульничество.
 */
function botTrophies(mine) {
  const spread = Math.max(24, Math.round(mine * 0.18));
  return Math.max(0, mine + Math.round((Math.random() * 2 - 1) * spread));
}

function load() {
  try {
    const raw = JSON.parse(storage.getItem(KEY));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];   // приватный режим или битая запись — журнал просто пуст
  }
}

function save(list) {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* не судьба */ }
}

/** Последние матчи, свежие сверху. */
export function battleLog() {
  return load();
}

export function clearLog() {
  save([]);
}

/**
 * Записать законченный матч. `reward` — то, что уже начислено: журнал не
 * считает награду сам, иначе двух источников правды стало бы два.
 */
export function recordBattle(game, reward) {
  if (!game.finished || !reward?.ranked) return null;   // полигон и прогоны не матчи
  const you = game.player;
  const mine = reward.heroTrophies ?? 0;
  const f = game.finished;

  const entry = {
    at: Date.now(),
    mode: game.mode.id,
    map: game.map.name || '',
    result: f.draw ? 'draw' : (f.win ? 'win' : 'lose'),
    place: f.place || 0,
    trophies: reward.trophies || 0,
    kills: you ? you.kills : 0,
    duration: Math.round(game.time),
    players: game.brawlers.map((b) => ({
      hero: b.hero.id,
      name: b.name,
      level: b.level,
      team: b.team,
      you: !!b.isPlayer,
      trophies: b.isPlayer ? mine : botTrophies(mine),
    })),
  };

  const list = load();
  list.unshift(entry);
  save(list.slice(0, MAX));
  return entry;
}

/** «только что», «7 мин назад», «3 ч назад», «вчера» — без библиотек и точности. */
export function timeAgo(at, now = Date.now()) {
  const sec = Math.max(0, Math.round((now - at) / 1000));
  if (sec < 45) return 'только что';
  const min = Math.round(sec / 60);
  if (min < 60) return min + ' мин назад';
  const hours = Math.round(min / 60);
  if (hours < 24) return hours + ' ч назад';
  const days = Math.round(hours / 24);
  return days === 1 ? 'вчера' : days + ' дн назад';
}

/** «1:25» — длительность матча так же, как её показывает HUD. */
export function clock(sec) {
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
