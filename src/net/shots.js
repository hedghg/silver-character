/**
 * Свой выстрел и супер по сети — сразу, а не через пинг.
 *
 * Без этого клик доходит до сервера, тот стреляет, и пуля со звуком
 * возвращаются снимком: при пинге 120 мс и запасе буфера выстрел уходит
 * через 150–200 мс после клика, а у живых игроков и все 270. Ноги так
 * ждать уже отучены (client.js, предсказание хода), а стрельба ощущалась
 * ватной.
 *
 * Поэтому клиент стреляет у себя тем же `hero.attack`, что и сервер, но
 * в песочнице: мир-наследник зеркала со своими пустыми списками и записью
 * вместо эффектов, боец-наследник своего. Супер — так же, своим `onSuper`.
 * Что атака там сделала, решает, годится ли она для предсказания: пули,
 * взмахи, волны, диски, броски по дуге, рывок и прыжок — да. Луч, цепь, замах,
 * рывок сквозь стены — нет, они по-прежнему приходят снимком.
 * Годится — эффекты выстрела (вспышка, звук, толчок камеры) играются сейчас,
 * а снаряды становятся призраками. Взмахи, волны, диски и броски живут в песочнице
 * своими же `updateSweeps`/`updateWaves`/`updateDiscs`/`updateOrbs`: урона в ней нет,
 * так что это только картинка и метки. Пуля летит своим полётом и гаснет о стены,
 * край дальности и видимых врагов. Что у снаряда «при ударе» (стакан
 * Нилла) или «при падении» (бомба Артиллерии, поле Ауриса), тоже
 * случается у клиента — в песочнице, одними эффектами: взрыв виден сразу,
 * а поле и жаба приходят снимком. Рывок и прыжок ведёт уже сам боец —
 * клиент ходит им сам (client.js), и для него это такой же шаг; посадка
 * прыжка — тот же взрыв в песочнице. Ящики — единственное, что свой удар
 * меняет у клиента по-настоящему (hitCrate): разбить их урон по врагам не
 * мешает, а ждать пинг, пока ящик под очередью треснет, заметно.
 *
 * Попадание по бойцу отмечается сразу и целиком: белая вспышка, звук удара,
 * цифра урона над целью и шаг вниз на полоске здоровья (mark). Раньше цифра
 * ждала сервера — враг на экране отстаёт на пол-пинга и буфер, и «попал»
 * у клиента не всегда «попал» у сервера, — и вспышка с цифрой расходились
 * на rtt плюс очередь ввода и ожидание снимка: даже при пинге 30 мс это
 * 60–90 мс, и урон ощущался запоздавшим. С тех пор сервер отматывает
 * попадание к экрану стрелка (server/rewind.js), метки по бегущему врагу
 * почти не ошибаются, а ошибка стоит дёшево: полоска вернётся (OWE_MS).
 * Кого задело, решает тот же код удара, что у сервера: в песочнице стоят
 * двойники видимых врагов (doubles), и удар проходит по ним целиком, только
 * здоровье у двойника бесконечное. Сколько снято — тоже оттуда, поэтому
 * броня и щит считаются так же. Убить врага на экране клиент не может:
 * полоска не ниже единицы, смерть приходит только снимком.
 *
 * Сервер свой выстрел подтверждает событием `shot` этого бойца, супер —
 * `superFire`: тогда
 * такие же эффекты из событий не играются второй раз, а серверные пули,
 * взмахи и волны того же угла прячутся — их место на экране занимает
 * призрак, он впереди на пинг. Серверная пуля погасла — гаснет и призрак:
 * попала она или нет, решил сервер. Взрыв при ударе, сыгранный клиентом,
 * из событий второй раз не играется, если сервер взорвал там же. Сервер
 * учёл кадр с кликом, а выстрела не было (патрон кончился раньше, чем
 * думал клиент, оглушили) — призраки исчезают, и в журнал сети пишется
 * промах предсказания. Своё попадание сервер подтверждает событием `hit`
 * по тому же бойцу — оно уже не звучит второй раз.
 */
import { recorders } from '@as/net/events.js';
import { resolveRef } from '@as/net/snapshot.js';
import { fireRate, reloadTime, hitDist2, isFoe, updateDash, updateJump, damageBrawler, superUsable, HIT_FLASH } from '@as/entities/brawler.js';
import { objectiveTargets } from '@as/entities/objective.js';
import { ricochet } from '@as/entities/projectile.js';
import { updateSweeps } from '@as/entities/sweep.js';
import { updateWaves } from '@as/entities/wave.js';
import { updateDiscs } from '@as/entities/disc.js';
import { updateOrbs } from '@as/entities/orb.js';
import { NetLog } from '@as/net/netlog.js';
import { CLICK_WAIT } from '@as/net/protocol.js';
import { T } from '@as/world/tilemap.js';

/* Списки мира, куда атака может что-то положить (net/snapshot.js, LISTS). */
/* Шашки Алисы (checkers) — здесь, а не в KINDS: брошенная шашка летит
   обычной пулей, а лежащие и зовущиеся к ней приходят снимком. */
const LISTS = ['bullets', 'beams', 'sweeps', 'chains', 'waves', 'discs', 'checkers', 'pickups', 'gems', 'zones', 'orbs'];
/* Что из этого клиент умеет вести сам. */
const KINDS = ['bullets', 'sweeps', 'waves', 'discs', 'orbs'];
/* Направление выстрела у каждого вида — по нему серверная копия узнаётся. */
const ANGLE = {
  // угол выстрела, а не полёта: рикошет разворачивает пулю (entities/projectile.js)
  bullets: (o) => o.ang0 ?? o.ang,
  sweeps: (o) => (o.a0 + o.a1) / 2,
  waves: (o) => o.ang,
  discs: (o) => o.ang,
  orbs: (o) => Math.atan2(o.ty - o.y0, o.tx - o.x0),
};
/* Атака, поставившая бойцу замах, меняет его самого так, как клиент не
   ведёт, — такое по снимкам, а не угадывается. Рывок и прыжок ведёт. */
const OWN = ['castT'];
/* Сервер учёл кадр с кликом и ещё столько же — выстрела так и не было.
   Клик, пришедший до конца паузы атаки, сервер держит CLICK_WAIT шагов,
   и одноразовое из догнанного кадра переходит к следующему (server/match.js,
   pass). Паузу между своими выстрелами клиент считает от своего прошлого,
   ещё не подтверждённого, а дырка в связи после снимка сжимает кадры между
   ними на сервере — и тот делает выстрел тем же кликом на несколько кадров
   позже. При 4 такой выстрел считался несбывшимся: призрак гас, а пуля
   приходила снимком. */
const CONFIRM_BY = CLICK_WAIT + 2;
/* Совсем без ответа предсказание столько не живёт — связь пропала. */
const GIVE_UP_MS = 1500;
/* Серверная копия того же выстрела летит тем же углом: он из того же кадра.
   Разойтись он может только у автонаведения — оно смотрит на мир чуть
   иначе, чем сервер. */
const SAME_ANG = 0.05;
/* Эффект из событий — тот же, что уже сыгран, если он рядом с ним. */
const NEAR = 40;
/* Серверная копия, которой так и не нашлось, отпускает призрака. */
const UNSEEN_MS = 250;
/* Ход призраков, которых клиент ведёт чужим кодом мира. */
const STEP = { sweeps: updateSweeps, waves: updateWaves, discs: updateDiscs, orbs: updateOrbs };

export function makeShots() {
  /* debt — выстрелы сверх патронов на экране: сделаны в долг у перезарядки,
     которую клиент досчитал сам (predictShot), а снимок её ещё не показал. */
  /* crates — свой урон по ящикам, которого снимок ещё не показал: {i, dmg, at};
     broken — ящики, разбитые у клиента раньше, чем у сервера: {i, at, n},
       n — кадр, после шага которого ящик разбит (переигровка, net/client.js);
     seen — прочность этих ящиков в прошлом снимке;
     now — часы клиента для всего, что случится внутри песочницы. */
  /* marks — свои попадания, которых сервер ещё не подтвердил или вспышка
     которых ещё горит: {b, at, flash, got}; stand и real — двойники бойцов
     и обратно (doubles); dashHit — двойники, задетые своим рывком. */
  return {
    preds: [], ghosts: [], last: -Infinity, echo: [], trail: [], debt: 0,
    crates: [], broken: [], seen: new Map(), now: 0,
    marks: [], stand: new WeakMap(), real: new WeakMap(), dashHit: null,
  };
}

/**
 * Клиент только что прочёл кадр `n`, и `steer` решил стрелять или пустить
 * супер. Годится ли выстрел и есть ли чем — по тем же правилам, что
 * `applyBrawler`; патрон, перезарядка и заряд супера — по снимку за вычетом
 * ещё не подтверждённого. Возвращает предсказание — по его `dash` клиент
 * переигрывает свой рывок (client.js, reconcile).
 */
export function predictShot(game, me, n, at) {
  const st = game.net.shots;
  st.now = at;
  /* Сервер гасит желание супера каждым шагом (applyBrawler), клиент — здесь:
     иначе оно пережило бы кадр и выстрелило второй раз. */
  const sup = me.wantSuper;
  me.wantSuper = false;
  // спящий не стреляет (sleepBrawler): клик во сне сервер не выполнит
  if (!me.alive || me.jump || me.castT > 0 || me.sleepT > 0) return null;
  if (game.finished || game.intro > 0 || game.hold > 0) return null;
  /* С мячом атака и супер — удар по мячу, его ведёт сервер (modes/azureball.js). */
  if (game.mode.ball?.carrier === me) return null;
  /* Снимок показывает бойца после кадра `ack`; кадр `n` сервер проживёт
     на столько шагов позже — за это время патрон успеет дозарядиться.
     Если очередь на сервере отстала, он догонит её, проживая по несколько
     кадров за шаг, — шагов до кадра `n` будет меньше на `behind`.
     Шаг запаса: патрон, дозаряжающийся ровно в этот шаг, — уже спор
     округлений, и лучше выстрел, пришедший снимком, чем несбывшийся. */
  const ahead = Math.max(0, n - game.net.ack - game.net.behind - 1) / 60;
  if (sup) {
    if (me.superCharge < me.superNeed || me.superCdT - ahead > 0 || !superUsable(game, me)) return null;
    return predict(game, me, n, at, true);
  }
  if (!me.wantFire || me.dash) return null;
  /* Пауза атаки по снимку — у выстрела, которого клиент не предсказывал
     (сервер придержал клик, server/match.js). */
  if (me.fireCd - ahead > 1e-6) return null;
  const ammo = me.ammo - st.debt + (me.ammo < me.ammoMax ? Math.floor((me.reloadT + ahead) / reloadTime(me)) : 0);
  if (ammo < 1) return null;
  /* Между выстрелами — не меньше шагов, чем пауза атаки: сервер проживает
     кадры по одному, и клик раньше он бы не выполнил. */
  const cd = Math.ceil((me.hero.stats.fireCd / fireRate(me)) * 60 - 1e-6);
  if (n - st.last < cd) return null;
  return predict(game, me, n, at, false);
}

function predict(game, me, n, at, sup) {
  const st = game.net.shots;
  const log = [];
  const sand = sandbox(game, log);
  const who = Object.create(me);
  who.pending = [];
  try {
    if (sup) me.hero.onSuper(sand, who, me.aim);
    else me.hero.attack(sand, who, me.aim);
  } catch {
    return null;   // атака, которой нужно что-то, чего у наследника нет, — не угадываем
  }
  if (OWN.some((k) => Object.hasOwn(who, k))) return null;
  /* Рывок сквозь стены (супер Бруно) ломает их на сервере, а в песочнице
     упёрся бы в первую же — такой по снимкам. */
  const dash = Object.hasOwn(who, 'dash') ? who.dash : null;
  if (dash?.breakWalls) return null;
  const jump = Object.hasOwn(who, 'jump') ? who.jump : null;
  if (!dash && !jump && !KINDS.some((k) => sand[k].length)) return null;
  if (sand.pets.length || LISTS.some((k) => !KINDS.includes(k) && sand[k].length)) return null;

  const pred = { n, at, sup, confirmed: 0, log: [], sand, who, pending: who.pending, dash, jump };
  play(game, me, pred, log);
  /* То, что после атаки и супера делает сам мир (Game.onShot, Game.onSuper). */
  play(game, me, pred, sup
    ? [[0, 'ring', [me.x, me.y, '#ffe57a', me.r, me.r + 90, 0.4]], [1, 'superFire', [me.x, me.y, me, me.hero.id]]]
    : [[1, 'shake', [0.8, me]], [1, 'shot', [me]]]);
  adopt(game, me, pred, at);
  st.preds.push(pred);
  if (dash) {
    me.dash = freshDash(dash);
    st.dashHit = null;
  }
  if (jump) {
    /* Как startJump: в воздухе ни рывка, ни толчка, ни разгона. */
    me.jump = { ...jump };
    me.dash = null;
    me.knockT = 0;
    me.mvx = me.mvy = 0;
  }
  if (sup) {
    me.superCharge = 0;
    me.superCdT = me.hero.stats.superCd ?? 0;
  } else {
    st.last = n;
    if (me.ammo >= 1) me.ammo -= 1;
    else st.debt++;
    me.recoil = 1;
  }
  return pred;
}

/** Рывок с начала: кого он уже задел, у каждого прохода своё. */
export function freshDash(d) {
  return { ...d, hit: new Set(), crateHit: new Set() };
}

/**
 * Шаг своего рывка у клиента: тот же `updateDash`, в песочнице с двойниками.
 * След и пыль — настоящие; где боец их оставил, запоминается, чтобы такие
 * же из событий сервера не играли второй раз. Сбитый враг — метка.
 */
export function stepDash(game, me, dt, at) {
  const st = game.net.shots, d = me.dash;
  st.now = at;
  /* Кого рывок уже задел, клиент помнит сам: снимок приносит рывок сервера,
     который того же врага ещё не задел, — и метка ставилась бы заново
     с каждым снимком. Кого задел сервер, тот задет и у двойника. */
  st.dashHit ??= new Set();
  for (const t of [...d.hit]) if (st.stand.has(t)) d.hit.add(st.stand.get(t));
  for (const t of st.dashHit) d.hit.add(t);
  const log = [];
  unscored(me, () => updateDash(me, sandbox(game, log), dt));
  for (const t of d.hit) if (st.real.has(t)) st.dashHit.add(t);
  replay(game, log, null, at, firstHit(log));
  st.trail.push({ x: me.x, y: me.y, at });
}

/**
 * Шаг своего прыжка: тот же `updateJump`. Посадка (взрыв прыжка Коржика)
 * случается в песочнице с двойниками — взрыв, пыль и метки видны в миг
 * посадки, а урон скажет сервер; те же из событий второй раз не играются.
 */
export function stepJump(game, me, dt, at) {
  const log = [];
  game.net.shots.now = at;
  unscored(me, () => updateJump(me, sandbox(game, log), dt));
  replay(game, log, null, at);
}

/** Тик клиента: отложенные части атаки и полёт призраков. */
export function flyShots(game, dt, at) {
  const st = game.net.shots, me = game.player;
  st.now = at;
  if (!me?.dash) st.dashHit = null;
  /* Вспышку каждый снимок гасит: в нём сервер, который ещё не попал. */
  for (const m of st.marks) {
    if (m.flash <= 0) continue;
    m.b.hitFlash = Math.max(m.b.hitFlash || 0, m.flash);
    m.flash -= dt;
  }
  for (const pred of st.preds) {
    if (!pred.pending.length || !me?.alive) continue;
    for (const q of pred.pending) q.t -= dt;
    const due = pred.pending.filter((q) => q.t <= 0);
    if (!due.length) continue;
    pred.pending = pred.who.pending = pred.pending.filter((q) => q.t > 0);
    const log = [];
    Object.assign(pred.sand, recorders(log));
    for (const k of KINDS) pred.sand[k] = [];
    for (const q of due) q.fn();
    play(game, me, pred, log);
    adopt(game, me, pred, at);
  }
  let dead = false;
  for (const g of st.ghosts) {
    if (!g.alive || g.kind !== 'bullets') continue;
    fly(game, g, dt, at);
    if (!g.alive) dead = true;
  }
  /* Взмахи, волны, диски и броски — их же ходом, в песочнице с двойниками: эффекты
     в пути (дымок волны, след бомбы) настоящие, задетые враги — метки, урона
     нет. Падение броска — отдельно (land): его взрыв надо запомнить. */
  const log = [];
  const world = sandbox(game, log);
  for (const k of ['sweeps', 'waves', 'discs', 'orbs']) {
    const live = st.ghosts.filter((g) => g.alive && g.kind === k);
    if (!live.length) continue;
    world[k] = live;
    unscored(me, () => STEP[k](world, dt));
    const left = new Set(world[k]);
    for (const g of live) {
      if (left.has(g)) continue;
      g.alive = false;
      dead = true;
      if (k === 'orbs') echo(game, g, g.land, [g.tx, g.ty], at);
    }
  }
  replay(game, log, null, at, firstHit(log));
  if (!dead) return;
  for (const k of KINDS) game[k] = game[k].filter((o) => !o.pred || o.alive);
}

/*
 * Попадания, отмеченные у клиента: серверное по тому же бойцу второй раз
 * не звучит. Узнаётся по бойцу, а не по месту — враг у клиента и у
 * сервера стоит по-разному, на то и пинг. Берётся свежая метка, а не
 * старая: старая, до сих пор не подтверждённая, скорее всего неверна,
 * и пришедшее попадание — ответ на последний удар. Подтверждённое
 * попадает в `drop`.
 */
function claimHits(game, ev, drop, at, only = () => true) {
  const st = game.net.shots;
  ev.forEach(([kind, name, a], i) => {
    if (kind !== 1 || name !== 'hit' || drop.has(i) || !a[3] || !only(i)) return;
    const b = resolveRef(game, a[3]);
    const m = st.marks.findLast((x) => !x.got && x.b === b);
    if (!m) return;
    m.got = true;
    drop.add(i);
    /* Цифра этого удара уже над бойцом — серверная второй раз не нужна. */
    if (m.num) {
      const j = ev.findLastIndex((e, x) => x < i && !drop.has(x) && e[0] === 1 && e[1] === 'damage' && e[2][0]?.$b === a[3].$b);
      if (j >= 0) drop.add(j);
    }
    NetLog.mark(at - m.at);
  });
}

/* Столько клиент верит своему попаданию, пока сервер не подтвердил: ответ
   идёт rtt плюс очередь ввода и ожидание снимка. Не дождался — метка была
   неверной, и полоска возвращается. */
const OWE_MS = 600;

/* Снять с полоски бойца урон, как это сделал бы сервер: сперва щит. Не ниже
   единицы — убивает только снимок. */
function owe(b, dmg) {
  const soak = Math.min(b.shield ?? 0, dmg);
  if (soak) b.shield -= soak;
  b.hp = Math.max(1, b.hp - (dmg - soak));
}

/**
 * Снимок только что лёг в зеркало и затёр полоски прежним здоровьем: снять
 * заново урон попаданий, которых сервер ещё не подтвердил. Подтверждённые
 * не трогаем — их здоровье уже в последнем пришедшем снимке (net/client.js,
 * hurtAhead).
 */
export function owedHp(game, at) {
  for (const m of game.net.shots.marks) {
    if (m.num && !m.got && at - m.at < OWE_MS) owe(m.b, m.num);
  }
}

/**
 * Свои попадания по бойцам — в миг прихода снимка, а не когда до него
 * дойдут часы показа. Буфер держит снимок ради ровного хода чужих, но своя
 * пуля — призрак, она долетела до цели ещё до ответа сервера, и цифра
 * урона ждала бы на экране лишний запас буфера: по журналам 26.09 метка
 * опережала цифру на rtt + buf, у телефона buf — 110–160 мс из 260–320.
 *
 * Своё — `hit`, где бьющий (пятый аргумент, Game.onHit) — свой боец,
 * и цифра урона перед ним по тому же бойцу (`damage` с тем же номером). Цифра
 * встаёт над бойцом там, где он сейчас на экране, а не где он у сервера:
 * иначе она висела бы впереди него на путь за время буфера. Компаньоны
 * и сейфы — по-прежнему со снимком: номер компаньона в показанном мире
 * может значить другого, чем в пришедшем.
 *
 * Возвращает события без своих попаданий (`rest`), что из них сыграть
 * сейчас (`now`) и номера задетых бойцов (`hurt`) — их полоска здоровья
 * тоже идёт впереди показа (client.js, hurtAhead).
 */
export function earlyHits(game, events, at) {
  const seat = game.net.seat;
  const own = new Map();   // номер события → задетый боец
  events.forEach(([kind, name, a], i) => {
    if (kind !== 1 || name !== 'hit' || a[4]?.$b !== seat || !a[3] || !('$b' in a[3])) return;
    const b = resolveRef(game, a[3]);
    if (!b) return;
    own.set(i, b);
    const j = events.findLastIndex((e, x) => x < i && !own.has(x)
      && e[0] === 1 && e[1] === 'damage' && e[2][0]?.$b === a[3].$b);
    if (j >= 0) own.set(j, b);
  });
  if (!own.size) return { rest: events, now: [], hurt: [] };
  /* Звук удара, уже сыгранный меткой, второй раз не звучит. */
  const drop = new Set();
  claimHits(game, events, drop, at, (i) => own.has(i));
  const now = [];
  const hurt = new Set();
  for (const [i, b] of [...own].sort((x, y) => x[0] - y[0])) {
    const [kind, name, a] = events[i];
    // цифру урона cues ставит над бойцом сами, там, где он стоит при показе;
    // если её уже показала метка — drop
    if (name === 'damage') { if (!drop.has(i)) now.push(events[i]); continue; }
    hurt.add(a[3].$b);
    if (!drop.has(i)) now.push(events[i]);
  }
  return { rest: events.filter((_, i) => !own.has(i)), now, hurt: [...hurt] };
}

/**
 * Снимок только что лёг в зеркало. Подтвердить или отменить предсказанные
 * выстрелы, спрятать серверные копии призраков и вернуть события без того,
 * что уже сыграно. `ack` — последний учтённый сервером кадр.
 */
export function settleShots(game, events, ack, at) {
  const st = game.net.shots, me = game.player;
  const seat = game.net.seat;
  const ev = events ? events.slice() : [];
  const drop = new Set();
  const take = (k, nm, a) => {
    const j = ev.findIndex((e, x) => !drop.has(x) && e[0] === k && e[1] === nm && same(e[2], a, seat));
    if (j >= 0) drop.add(j);
    return j >= 0;
  };

  /* Подтверждения: каждый свой `shot` — старейшему неподтверждённому
     выстрелу, каждый `superFire` — суперу. */
  for (let i = 0; i < ev.length; i++) {
    const [kind, name, args] = ev[i];
    if (kind !== 1) continue;
    const sup = name === 'superFire';
    if ((sup ? args[2] : name === 'shot' ? args[0] : null)?.$b !== seat) continue;
    const pred = st.preds.find((p) => !p.confirmed && p.sup === sup);
    if (!pred) continue;
    pred.confirmed = at;
    NetLog.shot(at - pred.at);
    for (const [k, nm, a] of pred.log) take(k, nm, a);
  }

  /* Взрывы при ударе и падении, уже сыгранные у клиента: сервер взорвал
     там же — второй раз не играть. Каждое сыгранное гасит одно пришедшее. */
  st.echo = st.echo.filter((e) => at - e.at < GIVE_UP_MS && !take(e.kind, e.name, e.args));

  /* Не пришло подтверждение за GIVE_UP_MS — метка была неверной, это
     пишется в журнал сети. */
  claimHits(game, ev, drop, at);
  st.marks = st.marks.filter((m) => {
    if (m.got) return m.flash > 0;
    if (at - m.at < GIVE_UP_MS) return true;
    NetLog.mark(null);
    return false;
  });

  /* След и пыль своего рывка, удар о стену — клиент их уже сыграл там,
     где прошёл боец. Сбитый враг (вспышка, толчок камеры 3) — только
     с сервера: у клиента в песочнице задеть некого. */
  st.trail = st.trail.filter((p) => at - p.at < GIVE_UP_MS);
  if (st.trail.length && me) {
    const onTrail = (x, y) => st.trail.some((p) => Math.hypot(x - p.x, y - p.y) < NEAR);
    ev.forEach(([kind, name, a], i) => {
      if (drop.has(i)) return;
      const dust = kind === 0 && (name === 'puff' || (name === 'ghost' && a[3] === me.color)
        || (name === 'ring' && (a[2] === me.color || a[2] === '#ffffff')));
      if (dust && onTrail(a[0], a[1])) drop.add(i);
      if (kind === 1 && name === 'shake' && a[0] === 3.5 && a[1]?.$b === seat) drop.add(i);
    });
  }

  /* Сервер кадр учёл, а выстрела нет — предсказание не сбылось. */
  for (const pred of st.preds) {
    if (pred.confirmed) continue;
    const late = typeof ack === 'number' && ack >= pred.n + CONFIRM_BY;
    if (!late && at - pred.at < GIVE_UP_MS) continue;
    pred.gone = true;
    NetLog.miss();
    NetLog.event('miss', { n: pred.n });
  }
  for (const g of st.ghosts) if (g.pred.gone) { g.alive = false; g.claim = false; }
  st.preds = st.preds.filter((p) => !p.gone && (!p.confirmed || p.pending.length || at - p.confirmed < GIVE_UP_MS));

  /* Серверные копии: своё того же вида и угла — копия подтверждённого
     призрака. Кто держал копию до этого снимка — запомнить: погасшая в нём
     копия прислала свои эффекты этим же снимком. */
  const claims = st.ghosts.filter((g) => g.claim && g.pred.confirmed);
  const hide = new Set();
  const matched = new Set();
  for (const k of KINDS) {
    for (const o of game[k]) {
      // перескок Звёздочки сервер выпустил сам, копией призрака он не бывает
      if (!me || o.owner !== me || o.hop) continue;
      let best = null, bd = 1;
      for (const g of claims) {
        if (g.kind !== k || matched.has(g)) continue;
        const d = gap(k, o, g);
        if (d < bd) { best = g; bd = d; }
      }
      if (!best) continue;
      matched.add(best);
      best.seen = true;
      hide.add(o);
    }
  }
  for (const g of claims) {
    if (matched.has(g)) continue;
    /* Копия была и пропала — сервер своё погасил. Не было вовсе — значит,
       погасла она в первые же шаги, и ждать её незачем. Пуля гаснет вместе
       с копией: попала ли она, решил сервер. Взмах, волна и бросок доживают
       своё — их путь от попаданий не зависит. */
    if (!g.seen && at - Math.max(g.pred.confirmed, g.born) <= UNSEEN_MS) continue;
    g.claim = false;
    if (g.kind === 'bullets') g.alive = false;
  }

  /* След и вспышка погасания серверной копии, дымок серверной волны,
     след и пыль падения серверного броска — у призрака они уже свои. */
  if (claims.length) {
    ev.forEach(([kind, name, a], i) => {
      if (kind !== 0 || drop.has(i)) return;
      if (name === 'electricTrail' && claims.some((g) => g.kind === 'bullets' && a[3] === g.color && Math.abs(a[2] - g.ang) < SAME_ANG)) drop.add(i);
      if (name === 'mist' && claims.some((g) => g.kind === 'waves' && a[4] === g.mist && Math.hypot(a[0] - g.x, a[1] - g.y) < g.range + NEAR)) drop.add(i);
      if ((name === 'mist' || name === 'spark' || name === 'puff') && claims.some((g) => g.kind === 'orbs' && onArc(g, a[0], a[1]))) drop.add(i);
      if (name === 'burst') {
        const g = claims.find((x) => x.end && !x.endUsed && a[2] === x.color && Math.hypot(a[0] - x.end.x, a[1] - x.end.y) < NEAR);
        if (g) { g.endUsed = true; drop.add(i); }
      }
    });
  }
  st.ghosts = st.ghosts.filter((g) => g.alive || g.claim);
  for (const k of KINDS) {
    game[k] = game[k].filter((o) => !hide.has(o)).concat(st.ghosts.filter((g) => g.alive && g.kind === k));
  }

  /* Патроны и заряд супера на экране — за вычетом ещё не подтверждённого. */
  if (me) {
    /* Выстрелы в долг у перезарядки — не ноль патронов, а долг: иначе та же
       перезарядка, досчитанная снова, дала бы выстрел, которого у сервера
       не будет, — лишний призрак при частых кликах. */
    const owed = st.preds.filter((p) => !p.confirmed && !p.sup).length;
    st.debt = Math.max(0, owed - me.ammo);
    me.ammo = Math.max(0, me.ammo - owed);
    if (st.preds.some((p) => !p.confirmed && p.sup)) me.superCharge = 0;
  }
  return ev.filter((_, i) => !drop.has(i));
}

/* Насколько серверная копия не похожа на призрака: меньше 1 — та же.
   Бросок узнаётся по точке падения — у броска под ноги угла нет. */
function gap(k, o, g) {
  if (k === 'orbs') return Math.hypot(o.tx - g.tx, o.ty - g.ty) / NEAR;
  const d = ANGLE[k](o) - g.ang;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / SAME_ANG;
}

/* Лежит ли точка на дуге броска — там, где его след рисуется в полёте. */
function onArc(g, x, y) {
  for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    const ax = g.x0 + (g.tx - g.x0) * k;
    const ay = g.y0 + (g.ty - g.y0) * k - Math.sin(k * Math.PI) * g.arc;
    if (Math.hypot(x - ax, y - ay) < NEAR) return true;
  }
  return false;
}

/*
 * Мир-наследник зеркала: чтение — из зеркала, списки — свои. Цели в нём —
 * двойники видимых врагов, стены не ломаются: всё, что в нём случится, —
 * картинка и метки. Ящики — по-настоящему, но у клиента и только прочность
 * со щепками (hitCrate). Без `live` — для переигровки уже прожитого: ящики
 * не ломаются и целей нет, чтобы не отметить попадание второй раз.
 * Эффекты пишутся в `log`; играет их тот, кто позвал.
 */
export function sandbox(game, log, live = true) {
  const sand = Object.create(game);
  for (const k of LISTS) sand[k] = [];
  /* Компаньон (жаба Тины) в песочнице родиться может, но в мир не уходит. */
  sand.pets = [];
  sand.brawlers = game.brawlers.slice();
  Object.assign(sand, recorders(log));
  sand.targets = live ? () => doubles(game) : () => [];
  /* Попадание по двойнику — тот же сигнал, что шлёт сервер (Game.onHit),
     но про настоящего бойца; по нему клиент и ставит метку (perform). */
  sand.onHit = (t, dmg) => {
    const b = game.net.shots.real.get(t) ?? t;
    sand.cues.hit(b.x, b.y, dmg, b);
  };
  sand.mode = Object.create(game.mode);
  sand.mode.objectives = [];
  sand.map = Object.create(game.map);
  sand.map.damageCrate = live ? (cx, cy, dmg) => hitCrate(game, cx, cy, dmg) : () => false;
  sand.map.breakWall = () => false;
  /* Разбитый ящик — только щепки и треск: куб из него роняет сервер. */
  sand.onCrateDestroyed = (cx, cy, src, kind) => crateFx(game, cx, cy, kind);
  return sand;
}

/*
 * Свой удар по ящику — сразу, а не через пинг. Прочность у клиента —
 * из снимка за вычетом своего урона, которого снимок ещё не показал;
 * кончилась — ящик у клиента разбит сейчас, и снимки, пришедшие раньше,
 * чем сервер его разобьёт, его не чинят (holdCrates). Сервер так и не
 * разбил за GIVE_UP_MS (выстрел не сбылся, пулю принял враг) — ящик
 * возвращается.
 */
function hitCrate(game, cx, cy, dmg) {
  const map = game.map, st = game.net.shots;
  if (map.get(cx, cy) !== T.CRATE || !(dmg > 0)) return false;
  const i = map.idx(cx, cy);
  if (!st.seen.has(i)) st.seen.set(i, map.crateHp[i]);
  st.crates.push({ i, dmg, at: st.now });
  map.crateHp[i] -= dmg;
  if (map.crateHp[i] > 0) return false;
  const kind = map.lookAt.get(i) === 'brittle' ? 'brittle' : 'crate';
  st.broken.push({ i, at: st.now, n: game.net.n });
  map.tiles[i] = T.FLOOR;
  map.lookAt.delete(i);
  map.version++;
  return kind;
}

/* Щепки своего ящика — сейчас; те же из событий сервера не играются. */
function crateFx(game, cx, cy, kind) {
  const log = [];
  const rec = Object.create(game);
  Object.assign(rec, recorders(log));
  rec.crateFx(cx, cy, game.player, kind);
  replay(game, log, null, game.net.shots.now);
}

/**
 * Снимок вот-вот ляжет в зеркало: вернуть в него свой урон по ящикам,
 * которого сервер ещё не показал, — иначе каждый снимок чинил бы ящик до
 * того мига, когда сервер его разобьёт. Прочность в снимке упала — свой
 * урон дошёл: снимаются старейшие удары, пока хватает падения. Возвращает
 * снимок как есть или копию с другой картой: сам снимок — основа
 * следующей разницы, его трогать нельзя.
 */
export function holdCrates(game, snap, at) {
  const st = game.net.shots, m = snap.map;
  if (!m || !st.seen.size) return snap;
  const fresh = (e) => at - e.at < GIVE_UP_MS && m.tiles[e.i] === T.CRATE;
  const fell = new Map();
  for (const [i, hp] of st.seen) fell.set(i, hp - m.crateHp[i]);
  st.crates = st.crates.filter((e) => {
    if (!fresh(e)) return false;
    const f = fell.get(e.i) ?? 0;
    if (f < e.dmg - 0.5) return true;
    fell.set(e.i, f - e.dmg);
    return false;
  });
  st.broken = st.broken.filter(fresh);
  st.seen = new Map();
  for (const e of st.crates) st.seen.set(e.i, m.crateHp[e.i]);
  for (const e of st.broken) st.seen.set(e.i, m.crateHp[e.i]);
  if (!st.seen.size) return snap;
  const tiles = m.tiles.slice(), hp = m.crateHp.slice();
  for (const e of st.crates) hp[e.i] -= e.dmg;
  const gone = new Set(st.broken.map((e) => e.i));
  for (const i of gone) tiles[i] = T.FLOOR;
  return { ...snap, map: { ...m, tiles, crateHp: hp, lookAt: m.lookAt.filter(([i]) => !gone.has(i)) } };
}

/* Сыграть записанное песочницей по-настоящему: боец-наследник — это свой
   боец, двойник — настоящий. */
function play(game, me, pred, log) {
  const real = game.net.shots.real;
  for (const [kind, name, args] of log) {
    const a = args.map((v) => (v === pred.who ? me : real.get(v) ?? v));
    if (perform(game, kind, name, a)) pred.log.push([kind, name, a]);
  }
}

/*
 * Одно записанное песочницей — на экран. Цифру урона песочница сама не
 * показывает: её ставит метка попадания (mark). Возвращает, надо ли
 * ждать того же из событий сервера, чтобы не сыграть второй раз;
 * попадание ждётся отдельно, по бойцу (settleShots).
 */
function perform(game, kind, name, a) {
  if (kind === 1 && name === 'damage') return false;
  if (kind === 1 && name === 'hit') {
    mark(game, a[3], a[2]);
    game.cues.hit(...a);
    return false;
  }
  (kind ? game.cues : game.fx)[name](...a);
  return true;
}

/* Метка своего попадания: белая вспышка той же длины, что у сервера, цифра
   урона и шаг полоски. Цифра и полоска — только у бойца: номер компаньона
   или сейфа в показанном мире может значить другого, чем в пришедшем. */
function mark(game, b, dmg) {
  if (!b) return;
  const num = game.brawlers.includes(b) && dmg > 0 ? dmg : 0;
  game.net.shots.marks.push({ b, at: game.net.shots.now, flash: HIT_FLASH, got: false, num });
  b.hitFlash = Math.max(b.hitFlash || 0, HIT_FLASH);
  if (!num) return;
  game.cues.damage(b, num);
  owe(b, num);
}

/*
 * Двойники видимых врагов — цели песочницы. Свой удар по двойнику проходит
 * тем же кодом, что у сервера, а всё, что удар в нём меняет, остаётся
 * в нём самом: здоровье бесконечное, настоящий боец не тронут. Двойник
 * один на бойца на весь бой — взмах и волна помнят, кого уже задели, по
 * нему. Прячущемуся в кустах двойника нет: метка выдала бы его.
 */
function doubles(game) {
  const st = game.net.shots, me = game.player;
  if (!me) return [];
  const out = [];
  for (const t of game.targets()) {
    if (t.alive && isFoe(me, t) && game.seenByPlayer(t)) out.push(double(st, t));
  }
  return out;
}

function double(st, t) {
  let d = st.stand.get(t);
  if (!d) {
    d = Object.create(t);
    d.hp = Infinity;
    st.stand.set(t, d);
    st.real.set(d, t);
  }
  return d;
}

/* Урон по двойнику засчитывается и тому, кто бьёт: заряд супера, «в бою»,
   счёт урона. Своему бойцу это считает сервер — снимок принесёт; здесь
   оно дало бы супер раньше, чем у сервера. */
function unscored(me, fn) {
  if (!me) return fn();
  const { superCharge, combatT, dealt } = me;
  fn();
  Object.assign(me, { superCharge, combatT, dealt });
}

/* С какого места записи эффекты — от попадания, а не от хода: их надо
   запомнить, чтобы те же из событий сервера не сыграли второй раз. */
function firstHit(log) {
  const i = log.findIndex(([kind, name]) => kind === 1 && name === 'hit');
  return i < 0 ? log.length : i;
}

/* Снаряды песочницы — в призраки. */
function adopt(game, me, pred, at) {
  for (const k of KINDS) {
    for (const g of pred.sand[k]) {
      g.owner = me;
      g.kind = k;
      g.ang = ANGLE[k](g);
      g.pred = pred;
      g.claim = true;
      g.seen = false;
      g.born = at;
      g.alive = true;
      /* Удар пули и падение броска играются у клиента отдельно (echo),
         в своей песочнице. */
      if (k === 'bullets') { g.impact = g.onImpact; g.onImpact = null; }
      if (k === 'orbs') { g.land = g.onLand; g.onLand = null; }
      game.net.shots.ghosts.push(g);
      game[k].push(g);
    }
    pred.sand[k] = [];
  }
}

/* Тот же эффект: имя совпало, а место — рядом с сыгранным. Боец из
   события — номер места, у клиента — сам боец. */
function same(ev, mine, seat) {
  for (let i = 0; i < Math.min(2, mine.length); i++) {
    const a = ev[i], b = mine[i];
    if (typeof b === 'number') { if (typeof a !== 'number' || Math.abs(a - b) > NEAR) return false; continue; }
    if (b && typeof b === 'object' && 'hero' in b) { if (a?.$b !== seat) return false; continue; }
  }
  return true;
}

/* Полёт призрака — как `updateBullets`, только без урона и без ящиков:
   что разбилось и кто ранен, скажет сервер. */
function fly(game, g, dt, at) {
  const map = game.map;
  g.px = g.x; g.py = g.y;
  const full = Math.hypot(g.vx, g.vy) * dt;
  const steps = Math.max(1, Math.ceil(full / (g.r * 1.6)));
  for (let s = 0; s < steps; s++) {
    const sx = (g.vx * dt) / steps, sy = (g.vy * dt) / steps;
    g.x += sx; g.y += sy;
    g.traveled += full / steps;
    const cx = Math.floor(g.x / map.ts), cy = Math.floor(g.y / map.ts);
    /* Рикошет — тем же отскоком, что у сервера; звук отскока придёт
       событием с сервера, здесь только искры. */
    if (ricochet(map, g, sx, sy, cx, cy)) {
      game.fx.burst(g.x, g.y, g.color, 6, 140, 0.25);
      continue;
    }
    if (map.blocksBullet(cx, cy)) {
      /* Ящик — как у сервера (updateBullets): урон пулей, разбит — щепки. */
      const broke = hitCrate(game, cx, cy, g.crateDmg || g.dmg);
      if (broke) crateFx(game, cx, cy, broke);
      return end(game, g, 5, 120, 0.28, at);
    }
    const t = struck(game, g);
    if (t) {
      if (!t.objective) strike(game, g, t, at);
      // сквозной боец (шашка Алисы) остаётся позади, как у сервера
      if (g.pierce && !t.objective) { g.hits.add(t); continue; }
      return end(game, g, 7, 170, 0.32, at);
    }
    if (g.traveled >= g.range) return end(game, g, 3, 90, 0.22, at);
  }
  if (g.visual === 'holy') {
    g.trailT += dt;
    while (g.trailT >= 0.03) {
      g.trailT -= 0.03;
      game.fx.holyTrail(g.x, g.y, g.ang, g.color, g.trailN++);
    }
  }
  if (g.visual === 'lightning') {
    g.trailT += dt;
    while (g.trailT >= 0.035) {
      g.trailT -= 0.035;
      game.fx.electricTrail(g.x, g.y, g.ang, g.color, g.trailN++);
    }
  }
}

/* Во что упёрлась пуля. Прячущийся в кустах её не останавливает: погасшая
   о пустое место пуля выдала бы его — погаснет вместе с серверной копией. */
function struck(game, g) {
  for (const t of game.targets()) {
    if (!t.alive || g.hits?.has(t) || !isFoe(g.owner, t) || !game.seenByPlayer(t)) continue;
    const rad = t.hitR + g.r;
    if (hitDist2(t, g.x, g.y) <= rad * rad) return t;
  }
  for (const t of objectiveTargets(game, g.owner)) {
    const rad = t.hitR + g.r;
    if (hitDist2(t, g.x, g.y) <= rad * rad) return t;
  }
  return null;
}

/* Удар пули по бойцу — по его двойнику тем же damageBrawler, что у сервера:
   неуязвимость, прыжок и пуля без прямого урона (стакан Нилла) решает он. */
function strike(game, g, t, at) {
  const log = [];
  const sand = sandbox(game, log);
  const d = double(game.net.shots, t);
  unscored(game.player, () => damageBrawler(d, g.hitMul ? g.dmg * g.hitMul(d) : g.dmg, sand, g.owner, 0));
  replay(game, log, null, at, firstHit(log));
}

function end(game, g, n, spd, life, at) {
  game.fx.burst(g.x, g.y, g.color, n, spd, life);
  g.alive = false;
  g.end = { x: g.x, y: g.y };
  echo(game, g, g.impact, [g.x, g.y, null], at);
}

/* Удар пули (стакан Нилла) и падение броска (бомба Артиллерии) — в песочнице
   с двойниками: взрыв и метки видны сразу, а урон скажет сервер. Поле или
   жаба, рождённые там, в мир не уходят — они придут снимком. Сыгранное
   запоминается, чтобы тот же взрыв из событий не сыграл второй раз. */
function echo(game, g, fn, args, at) {
  if (!fn) return;
  const log = [];
  const sand = sandbox(game, log);
  try {
    unscored(game.player, () => fn(sand, ...(g.kind === 'orbs' ? [g] : args)));
  } catch {
    return;
  }
  replay(game, log, g.pred.who, at);
}

/* Сыграть записанное и запомнить — с места `from`: то же из событий
   сервера не второй раз. Двойник в записи — настоящий боец. */
function replay(game, log, who, at, from = 0) {
  const st = game.net.shots;
  log.forEach(([kind, name, a0], i) => {
    const a = a0.map((v) => (v === who ? game.player : st.real.get(v) ?? v));
    if (perform(game, kind, name, a) && i >= from) st.echo.push({ kind, name, args: a, at });
  });
}
