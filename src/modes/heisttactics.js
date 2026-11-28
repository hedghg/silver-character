import { visibleFrom } from '@as/ai/perception.js';
import { T } from '@as/world/tilemap.js';

/**
 * Тактики тройки в Ограблении.
 *
 * Раньше у команды был один рисунок игры: средний держит сейф, двое идут
 * к чужому по кратчайшему пути. На картах с двумя дорожками это значит, что
 * обе команды всегда выбирают одну и ту же дорожку и всегда одинаково. Живые
 * игроки так не играют: они договариваются, кто держит линию, идут всей
 * тройкой в одну сторону или копятся у своей половины и заходят волной.
 *
 * Тактика выбирается командой на старте и меняется, когда она не работает:
 * свой сейф потерял четверть и уступает чужому. В конце матча отстающая
 * команда идёт ва-банк, ведущая уходит в оборону.
 *
 * Модуль решает только «кто куда идёт». Как бот стреляет, прячется и
 * отступает по здоровью, по-прежнему решает ai/bot.js — сюда приходит план.
 */

/** Роли перечислены так, что последняя — самая свободная: её получает живой
    игрок, и тактика бота не держится на человеке, который её не знает. */
export const TACTICS = {
  split: { name: 'разделение', roles: ['anchor', 'attacker', 'attacker'] },
  rush: { name: 'раш', roles: ['attacker', 'attacker', 'attacker'] },
  wave: { name: 'волна', roles: ['wave', 'wave', 'wave'] },
  turtle: { name: 'оборона', roles: ['guard', 'guard', 'sneak'] },
};
export const TACTIC_IDS = Object.keys(TACTICS);

/* Все расстояния — в тайлах. Смещения от сейфа и оси целые: сейф стоит
   в центре тайла, и дробное смещение попадало точно на границу клеток.
   Округление вниз сдвигало точки одной команды на клетку относительно
   точек другой, и карта, честная по тайлам, переставала быть честной
   для ботов. */
const LANE_OFF = 5;       // дорожка от продольной оси карты
const MOUTH = 8;          // вход в дорожку со своей стороны
const HOLD = 3;           // пост у самого сейфа: столько вбок и столько же вперёд
const PRESSED_R = 3.5;    // враг ближе этого важнее сейфа
const THREAT_R = 9;       // враг ближе этого загоняет стоящего на линии к сейфу
const SAFE_THREAT_R = 8;  // враг ближе этого к сейфу — цель сторожа
const RALLY_R = 4;        // волна считается собранной
const GATHER_MAX = 14;    // дольше не ждём: отставшие догонят
const FINAL = 35;         // секунд до конца, когда команда идёт ва-банк или в оборону

export function createTactics(mode) {
  const teams = [0, 1].map((team) => ({ team, tactic: null, side: 1, phase: 'gather',
    gatherT: 0, shield: 0.75, final: false, roles: new Map(), log: [] }));
  const t = { mode, teams, lanes: [0, 1].map((team) => lanePoints(mode, team)) };
  for (const st of teams) chooseTactic(t, st, null, 'старт');
  return t;
}

/** Точки дорожек для команды: вход у своей базы, середина, вход у чужой. */
function lanePoints(mode, team) {
  const m = mode.game.map, ts = m.ts;
  const own = mode.objectives[team], enemy = mode.objectives[1 - team];
  const dir = Math.sign(enemy.y - own.y) || -1;
  const span = Math.abs(enemy.y - own.y);
  const out = {};
  for (const side of [-1, 1]) {
    const x = m.pxW / 2 + side * LANE_OFF * ts;
    out[side] = {
      /* Пройденность точки меряется по сдвинутой клетке, а не по задуманной
         отметке: иначе точка, сдвинутая назад из-за стены, не считалась бы
         пройденной никогда, и бот стоял бы у неё весь матч. */
      path: [MOUTH * ts, span / 2, span - MOUTH * ts].map((p) => {
        const spot = walkSpot(m, x, own.y + dir * p, dir);
        return { ...spot, p: (spot.y - own.y) * dir };
      }),
      hold: walkSpot(m, own.x + side * HOLD * ts, own.y + dir * HOLD * ts, dir),
    };
  }
  return out;
}

/**
 * Ближайший к точке проходимый центр тайла: дорожка может упереться в пруд.
 *
 * Порядок обхода повёрнут вместе с командой (`dir`). Середина поля на
 * Серпантин приходится прямо на стальную ленту, и при общем порядке одна
 * команда получала точку за лентой, а другая — перед ней. Нижняя тройка
 * выигрывала там втрое чаще верхней на зеркально честной карте.
 */
function walkSpot(m, x, y, dir = 1) {
  const cx = Math.floor(x / m.ts), cy = Math.floor(y / m.ts);
  for (let r = 0; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = cx + dx * dir, ny = cy + dy * dir;
        if (m.inside(nx, ny) && !m.solid(nx, ny)) return { x: (nx + 0.5) * m.ts, y: (ny + 0.5) * m.ts };
      }
    }
  }
  return { x, y };
}

/** Сколько кустов на дорожке в последней трети пути: через заросшую идут скрытно. */
function bushScore(t, team, side) {
  const m = t.mode.game.map;
  let n = 0;
  for (const p of t.lanes[team][side].path.slice(1)) {
    const cx = Math.floor(p.x / m.ts), cy = Math.floor(p.y / m.ts);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (m.inside(cx + dx, cy + dy) && m.get(cx + dx, cy + dy) === T.BUSH) n++;
    }
  }
  return n;
}

export function chooseTactic(t, st, tactic, why) {
  const prev = st.tactic;
  if (!tactic) {
    const pool = TACTIC_IDS.filter((id) => id !== prev);
    tactic = t.mode.game.rng.bots.pick(pool);
  }
  /* Дорожку атаки выбираем с перевесом в пользу заросшей, но не всегда: иначе
     обе команды на каждой карте ходили бы одним путём. После неудачи идём
     другой дорожкой — первую, похоже, держат. */
  if (prev) st.side = -st.side;
  else {
    const bushy = bushScore(t, st.team, -1) >= bushScore(t, st.team, 1) ? -1 : 1;
    st.side = t.mode.game.rng.bots.chance(0.65) ? bushy : -bushy;
  }
  st.tactic = tactic;
  st.phase = 'gather';
  st.gatherT = 0;
  assignRoles(t, st);
  st.log.push({ t: t.mode.game.time, tactic, side: st.side, why });
}

function assignRoles(t, st) {
  const members = t.mode.game.brawlers.filter((b) => b.team === st.team);
  const human = (b) => b.isPlayer && !b.bot;
  members.sort((a, b) => human(a) - human(b) || a.id - b.id);
  st.roles.clear();
  let guard = 0;
  TACTICS[st.tactic].roles.forEach((role, i) => {
    const b = members[i];
    if (!b) return;
    /* Стоящий на линии держит другую дорожку, не ту, по которой идут
       атакующие: иначе вторая дорожка остаётся пустой до самого сейфа. */
    const side = role === 'guard' ? (guard++ ? 1 : -1) : role === 'anchor' ? -st.side : st.side;
    st.roles.set(b.id, { role, side });
  });
}

/** Раз в кадр: смена тактики и фазы волны. */
export function updateTactics(t, dt) {
  const { mode } = t;
  for (const st of t.teams) {
    const own = mode.objectives[st.team], enemy = mode.objectives[1 - st.team];
    const ownK = own.hp / own.maxHp, enemyK = enemy.hp / enemy.maxHp;

    if (own.nextShield !== st.shield) {
      st.shield = own.nextShield;
      if (ownK <= enemyK) chooseTactic(t, st, null, 'сейф теряет четверть');
    }
    if (!st.final && mode.left < FINAL) {
      st.final = true;
      if (ownK < enemyK - 0.001) chooseTactic(t, st, 'rush', 'проигрываем, ва-банк');
      else if (ownK > enemyK + 0.1) chooseTactic(t, st, 'turtle', 'ведём, держим');
    }

    if (st.tactic !== 'wave') continue;
    const mates = mode.game.brawlers.filter((b) => b.team === st.team);
    const alive = mates.filter((b) => b.alive);
    if (st.phase === 'gather') {
      st.gatherT += dt;
      const rally = t.lanes[st.team][st.side].path[0];
      const ready = alive.length === mates.length && alive.every((b) => !b.bot ||
        (b.x - rally.x) ** 2 + (b.y - rally.y) ** 2 < (RALLY_R * mode.game.map.ts) ** 2);
      if (ready || st.gatherT > GATHER_MAX) st.phase = 'push';
    } else {
      /* Волна разбита: живые ещё не дошли до середины, а кого-то уже нет.
         Лезть вдвоём на троих — подарить сопернику сейф на четверть. */
      const span = Math.abs(enemy.y - own.y);
      const deep = alive.some((b) => progress(own, enemy, b) > span / 2);
      if (alive.length < mates.length && !deep) { st.phase = 'gather'; st.gatherT = 0; }
    }
  }
}

function progress(own, enemy, b) {
  return (b.y - own.y) * (Math.sign(enemy.y - own.y) || -1);
}

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const SIDE = { '-1': 'левой', 1: 'правой' };
const SIDE_ACC = { '-1': 'левую', 1: 'правую' };

/** План бота по его роли. */
export function tacticPlan(t, b) {
  const { mode } = t;
  const st = t.teams[b.team];
  const r = st.roles.get(b.id) || { role: 'attacker', side: st.side };
  const tag = TACTICS[st.tactic].name + ': ';
  const own = mode.objectives[b.team], enemy = mode.objectives[1 - b.team];
  const ts = mode.game.map.ts;
  const foes = mode.game.brawlers.filter((o) => o.alive && o.team !== b.team);
  const pressed = foes.some((o) => dist2(o, b) < (PRESSED_R * ts) ** 2);

  if (r.role === 'anchor' || r.role === 'guard') {
    const lane = t.lanes[b.team][r.side];
    /* Видимость честная: угрозу замечает сам бот, а у сейфа — тот, кто рядом
       с ним стоит. Сквозь кусты на другом конце карты сторож не смотрит. */
    const seen = foes.filter((o) => visibleFrom(mode.game.map, b.x, b.y, o));
    const atSafe = seen.filter((o) => dist2(o, own) < (SAFE_THREAT_R * ts) ** 2)
      .sort((a, c) => dist2(a, own) - dist2(c, own));
    const near = seen.some((o) => dist2(o, b) < (THREAT_R * ts) ** 2);
    /* Стоящий на линии в одиночку не принимает бой в середине дорожки:
       при виде врага отходит к сейфу и держит его оттуда, где ему помогает
       возрождение. Сторож стоит у сейфа всегда. */
    const post = r.role === 'guard' || near || atSafe.length ? lane.hold : lane.path[0];
    const why = r.role === 'guard' ? 'сторожит сейф'
      : post === lane.hold ? 'отходит к сейфу' : 'держит ' + SIDE_ACC[r.side] + ' линию';
    return {
      home: own,
      goal: { x: post.x, y: post.y, stopAt: 24 },
      goalWhy: tag + why,
      objectiveFirst: dist2(b, post) > (HOLD * ts) ** 2 && !pressed,
      lure: post,
      focus: atSafe[0] || null,
    };
  }

  let side = r.side;
  if (r.role === 'sneak') side = bushScore(t, b.team, -1) >= bushScore(t, b.team, 1) ? -1 : 1;
  const lane = t.lanes[b.team][side];

  if (r.role === 'wave' && st.phase === 'gather') {
    const rally = lane.path[0];
    return {
      home: own,
      goal: { x: rally.x, y: rally.y, stopAt: 40 },
      goalWhy: tag + 'собирается у ' + SIDE[side] + ' линии',
      objectiveFirst: dist2(b, rally) > (RALLY_R * ts) ** 2 && !pressed,
      lure: rally,
    };
  }

  /* Дорожка задаётся точками: пока боец не прошёл очередную, идёт к ней.
     Иначе поиск пути вёл бы кратчайшей дорогой, и выбор линии ничего бы
     не значил. */
  const prog = progress(own, enemy, b);
  const wp = lane.path.find((p) => prog < p.p - ts);
  const enemyHalf = dist2(b, enemy) < dist2(b, own);
  if (wp) {
    return {
      home: own,
      goal: { x: wp.x, y: wp.y, stopAt: 30 },
      goalWhy: tag + 'идёт по ' + SIDE[side] + ' линии',
      objectiveFirst: enemyHalf && !pressed,
    };
  }
  /* На чужой половине сейф важнее встречного врага. Без этого атакующий
     у чужой базы всё время упирался в защитника, только что вставшего
     с респавна, и переходил в перестрелку. У сейфа боты проводили 3–6%
     матча, и сейф не ломался ни при каком здоровье. Вплотную подошедший
     враг всё же важнее: стоять и бить сейф, пока тебя добивают в упор,
     не станет и живой игрок. */
  return {
    home: own,
    goal: { x: enemy.x, y: enemy.y, stopAt: Math.max(72, b.hero.stats.botRange * 0.82) },
    goalWhy: tag + 'атакует сейф',
    attack: enemy,
    objectiveFirst: enemyHalf && !pressed,
  };
}
