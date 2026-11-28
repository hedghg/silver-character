import { getHero, HERO_LIST } from '@as/heroes/index.js';
import { pickHero } from '@as/heroes/meta.js';
import { botLevel, makeOpponent } from '@as/progression/matchmaking.js';
import { matchNames } from '@as/progression/matchnames.js';

/* Расстановка командного матча три на три — одна на все командные режимы.
   Раньше каждый режим держал свою копию этого цикла, и копии начинали
   расходиться в мелочах: правка уровня ботов требовала пяти одинаковых
   правок. Режиму остаётся своё — сейфы, мяч, зоны, — а кто и где стоит на
   старте, решается здесь. Столкновение сюда не ходит: там нет команд. */

export const TEAM_SIZE = 3;

/**
 * Точки появления по командам: [свои, чужие], каждая слева направо.
 * Игрок всегда внизу — так привычнее двигаться «от себя вперёд». Чья сторона
 * какая, карта может сказать прямо: '1' — команда игрока, '2' — соперник. Не
 * сказала — делим точки по половинам поля, и любая старая карта продолжает
 * работать. Слева направо — чтобы игрок, стоящий средним, оказался в середине.
 */
export function splitSpawns(m) {
  const byX = (list) => [...list].sort((a, b) => a.x - b.x);
  const marked = [m.marks('spawn1'), m.marks('spawn2')];
  if (marked[0].length && marked[1].length) return marked.map(byX);
  const out = [[], []];
  for (const p of byX(m.spawns)) out[p.y > m.pxH / 2 ? 0 : 1].push(p);
  return out;
}

/**
 * Ставит две команды по три бойца и наводит камеру на игрока.
 *
 * `namesPerTeam` — сколько ников берётся на команду. Нокауту хватает трёх,
 * остальным режимам — четыре: четвёртый ник лишний, но менять его — значит
 * менять, какие ники выпадут, а они сверены с эталоном.
 *
 * `fallback(team)` — куда ставить, если у карты нет ни одной точки появления:
 * её могли принести файлом мимо проверок редактора, и ронять из-за этого игру
 * нельзя. `each(b, i, p)` — для полей режима, которым нужен номер бойца в
 * тройке или его стартовая точка.
 */
export function spawnTeams(game, spawns, {
  heroId, level, trophies,
  namesPerTeam = 4,
  fallback = () => game.map.center(1, 1),
  each = null,
}) {
  const m = game.map;
  const nk = matchNames(2 * namesPerTeam);
  const rng = game.rng.spawn;
  const names = [nk.slice(0, namesPerTeam), nk.slice(namesPerTeam)].map((list) => rng.shuffle(list));
  /* Кого уже взяли обе тройки: пары (heroes/meta.js) смотрят на напарников. */
  const drafted = [[getHero(heroId)], []];
  for (let team = 0; team < 2; team++) {
    /* Своих точек у команды нет — ставим на любые точки карты: лучше тесно,
       чем никак. */
    const pool = spawns[team].length ? spawns[team] : m.spawns;
    for (let i = 0; i < TEAM_SIZE; i++) {
      const p = pool.length ? pool[i % pool.length] : fallback(team);
      const isPlayer = team === 0 && i === 1;   // игрок — в середине своей тройки
      /* Герой и уровень — из потока расстановки, навык и характер — из
         собственного потока бота: сколько бы бросков ни съел характер, соседу
         достанется тот же герой. */
      const b = game.addBrawler({
        hero: isPlayer ? getHero(heroId) : pickHero(rng, HERO_LIST, m.name, trophies, drafted[team]),
        x: p.x, y: p.y, team, ally: team === 0,
        /* Уровень бота — из подбора, а не от игрока. Раньше вся арена выходила
           ровно с тем уровнем, что и хозяин: прокачав бойца до девятого, игрок
           получал девятых в первом же матче на нём. Теперь прокачанность
           соперников зависит от трофеев так же, как и навык. */
        isPlayer, level: isPlayer ? level : botLevel(trophies, level, rng),
        name: isPlayer ? 'ТЫ' : names[team][i],
        bot: isPlayer ? null : makeOpponent(trophies, game.botRng()),
      });
      if (!isPlayer) drafted[team].push(b.hero);
      if (each) each(b, i, p);
    }
  }
  game.cam.follow(game.player.x, game.player.y, m);
}

/**
 * Итог командного матча глазами бойца `b` (Game.resultFor). `winner` —
 * команда-победитель, -1 — ничья. `text(mine, theirs)` — строка итога:
 * своя команда в ней идёт первой, как на табло у себя, — иначе у второй
 * команды счёт «7 : 3» читался бы как её победа, хотя она проиграла.
 */
export function teamResult(b, winner, text) {
  const mine = b?.team ?? 0;
  const draw = winner < 0;
  const win = !draw && winner === mine;
  return {
    win, draw,
    title: draw ? 'НИЧЬЯ' : (win ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'),
    text: text(mine, 1 - mine),
  };
}

/**
 * Ближайшая проходимая точка к (x, y): расчётная точка режима — фланг, пост,
 * заход на врага — не должна оказываться в стене. Ищет кольцами по клеткам
 * до четырёх тайлов; ничего не нашла — отдаёт точку как есть.
 */
export function openSpot(map, x, y) {
  const ts = map.ts;
  const cx = Math.min(map.w - 1, Math.max(0, Math.floor(x / ts)));
  const cy = Math.min(map.h - 1, Math.max(0, Math.floor(y / ts)));
  if (!map.solid(cx, cy)) return { x, y };
  for (let r = 1; r <= 4; r++) {
    let best = null, bestD = Infinity;
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r || map.solid(cx + i, cy + j)) continue;
        const c = map.center(cx + i, cy + j);
        const d = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    if (best) return best;
  }
  return { x, y };
}
