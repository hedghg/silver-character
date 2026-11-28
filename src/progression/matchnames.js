import { NICKNAMES } from '@as/progression/nickpool.js';

/**
 * Ники ботов в бою. У бота в матче свой ник, а не имя класса на карточке:
 * бой с «Танком» и «Снайпером» не похож на бой с людьми. Ники берутся из
 * большого пула реальных (progression/nickpool.js).
 */

const SEED = 0x5a17e5;

function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ b, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16) ^ c, 0x27d4eb2f);
  return (h ^ (h >>> 15)) >>> 0;
}

/* mulberry32 — у Math.random нет зерна, а выборка должна повторяться
   в тестах. */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Соль матча: каждый матч получает следующее зерно, чтобы ники не повторялись
   от боя к бою. Мутабельна нарочно — на детерминизм не влияет (порядок вызовов
   в процессе постоянен), а ники в симуляцию не входят. */
let matchSalt = 0;

/**
 * `count` РАЗНЫХ ников для одного матча. Разных обязательно: два «Zflip» в бою
 * читались бы как ошибка, а не совпадение.
 *
 * Свой генератор, а НЕ Math.random: выборка ников должна повторяться в
 * тестах, а на симуляцию ники не влияют — только показываются, — так что и
 * потоку матча (core/rng.js) тратить на них броски незачем. По бойцам их
 * раздаёт уже расстановка, из потока матча.
 */
export function matchNames(count) {
  const r = rng(hash(SEED, matchSalt++, 7));
  const out = [];
  const used = new Set();
  const n = NICKNAMES.length;
  while (out.length < count && used.size < n) {
    const k = Math.floor(r() * n);
    if (used.has(k)) continue;
    used.add(k);
    out.push(NICKNAMES[k]);
  }
  while (out.length < count) out.push(NICKNAMES[out.length % n] || 'ИГРОК');   // пул мал — добьём
  return out;
}
