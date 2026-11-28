import { SIGHT_X, SIGHT_Y } from '@as/ai/perception.js';

/**
 * Запись живой игры — эталон человека для калибровки ботов.
 *
 * Зачем она есть. Про ботов в проекте известно всё: реакция, дрожь руки,
 * процент попаданий с четырёх и с девяти тайлов — всё замерено и держится
 * эталоном. Про человека не известно ничего. Поэтому «бот двигается как
 * живой» до сих пор было вкусовщиной: сравнивать оказывалось не с чем, и
 * спор решался тем, кому что показалось.
 *
 * Рекордер закрывает ровно эту дыру. Он пишет то же, что видит и делает
 * игрок, шестьдесят раз в секунду, и выгружает JSON, из которого
 * `tools/human.mjs` считает распределения: с какой скоростью ходит мышь,
 * как часто меняется направление, сколько проходит от появления врага до
 * первого выстрела, на какой дистанции человек разрывает бой. После этого
 * числа ботов сверяются с числами человека, а не с чьим-то впечатлением.
 *
 * Пишется НЕ ввод, а наблюдаемое поведение: нажатая клавиша без мира вокруг
 * ничего не значит, а повторно проигрывать запись мы не собираемся —
 * детерминизм тут не нужен, нужна статистика.
 *
 * Включается клавишей L и только в отладке (localhost или ?debug): игроку
 * эта кнопка не нужна, а забытая запись молча ела бы память весь сеанс.
 */

/* Строка кадра — массив, а не объект: полей двенадцать, кадров под сотню
   тысяч, и имена в каждой строке весили бы больше самих чисел. Схема
   уезжает в файл рядом с данными, чтобы читателю не приходилось искать
   её здесь. */
export const FRAME_FIELDS = [
  'x', 'y',            // где стоит, пиксели мира
  'mx', 'my',          // куда просит идти (WASD), сотые доли: -100..100
  'aim',               // угол прицела, тысячные радиана
  'aimDist',           // на сколько пикселей от себя стоит курсор
  'ammo',              // патронов целых
  'hp',                // процент здоровья
  'super',             // процент заряда супера
  'flags',             // FLAG.*
  'vis',               // битовая маска видимых врагов по индексу в roster
  'nearDist',          // до ближайшего ВИДИМОГО врага; -1, если не видно никого
];

export const FLAG = {
  ALIVE: 1,
  BUSH: 2,          // сидит в кустах
  AIMING: 4,        // держит ЛКМ — ручной прицел
  SUPER_PRIMED: 8,  // супер выбран и готов
  SUPER_AIMING: 16, // наводит супер вручную
  SUPER_READY: 32,  // заряд набран — с этого мгновения считаем, сколько он его держит
  REGEN: 64,        // вне боя, здоровье восстанавливается
};

/* Запись идёт сеансом, а не матчем: за пятнадцать минут человек сыграет
   несколько боёв, и интересны как раз все. Матч внутри сеанса — сегмент
   со своей метой и своим временем от нуля. */
let on = false;
let session = null;
let seg = null;         // текущий сегмент
let lastGame = null;    // по смене экземпляра узнаём, что начался новый матч
let frames = 0;         // всего кадров за сеанс — для подписи на экране
let matches = 0;        // и матчей; живут после остановки, иначе нечего сказать в итоге
let watched = false;    // пишем ли матч без человека — см. openWatched

export const Replay = {
  get active() { return on; },
  get frames() { return frames; },
  get matches() { return matches; },
  get seconds() { return seg ? seg.frames.length / 60 : 0; },

  /** Клавиша L. Включает запись, а выключением сразу отдаёт файл. */
  toggle() {
    if (on) return stop();
    on = true;
    frames = 0;
    matches = 0;
    lastGame = null;
    seg = null;
    session = {
      format: 'azurestars-human-1',
      schema: FRAME_FIELDS,
      flags: FLAG,
      hz: 60,
      startedAt: new Date().toISOString(),
      matches: [],
    };
    return true;
  },

  /**
   * Кадр симуляции. Зовётся из game.update последней строкой — когда мир уже
   * досчитан, а не посреди него: иначе в записи оказалось бы положение
   * бойца до половины движений этого кадра.
   */
  tick(game) {
    if (!on || !game || game.finished) return;
    if (game.watch && !watched) return;
    const p = game.player;
    if (!p) return;
    if (game !== lastGame) startMatch(game);

    const flags =
      (p.alive ? FLAG.ALIVE : 0) |
      (p.inBush ? FLAG.BUSH : 0) |
      (p.aiming ? FLAG.AIMING : 0) |
      (p.superPrimed ? FLAG.SUPER_PRIMED : 0) |
      (p.superAiming ? FLAG.SUPER_AIMING : 0) |
      (p.superCdT <= 0 && p.superCharge >= p.superNeed ? FLAG.SUPER_READY : 0) |
      (p.regenerating ? FLAG.REGEN : 0);

    /* Видимость считается по тому же правилу, что у рисовальщика: рамка кадра
       плюс кусты. Стены в неё не входят — сверху за стену видно, и человек,
       который «отреагировал на врага за стеной», отреагировал честно. */
    let vis = 0, near = -1;
    for (const e of seg.foes) {
      const o = game.brawlers[e];
      if (!o || !o.alive) continue;
      if (Math.abs(o.x - p.x) > SIGHT_X || Math.abs(o.y - p.y) > SIGHT_Y) continue;
      if (!game.seenByPlayer(o)) continue;
      vis |= 1 << e;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (near < 0 || d < near) near = d;
    }

    seg.frames.push([
      Math.round(p.x), Math.round(p.y),
      Math.round(p.moveX * 100), Math.round(p.moveY * 100),
      Math.round(p.aim * 1000),
      Math.round(p.aimDist),
      p.ammo | 0,
      Math.round((p.hp / p.maxHp) * 100),
      Math.round((p.superCharge / p.superNeed) * 100),
      flags, vis, Math.round(near),
    ]);
    frames++;
  },

  /**
   * Событие мира. Зовётся из тех же мест game.js, куда сходятся звук и
   * эффекты, — второго списка событий в проекте быть не должно.
   * Записываем только то, что касается игрока: запись про человека.
   */
  event(game, kind, data = {}) {
    if (!on || !seg || game !== lastGame) return;
    seg.events.push({ f: seg.frames.length, k: kind, ...data });
  },

  /** Индекс бойца в составе матча — по нему события ссылаются на бойцов. */
  who(game, b) {
    return b ? game.brawlers.indexOf(b) : -1;
  },

  /** Итог матча приписывается сегменту: без него не отличить победу от разгрома. */
  finish(game, result) {
    if (!on || !seg || game !== lastGame) return;
    seg.result = { win: !!result?.win, place: result?.place ?? null, text: result?.text ?? '' };
    // итог комнаты — секунды, здоровье, убитые: без него запись не отличить от брошенной
    if (result?.room) seg.result.room = { seconds: result.seconds, hp: result.hp, killed: result.killed, foes: result.foes };
  },

  stop,

  /**
   * Снять ту же запись с матча БЕЗ человека — за место игрока думает бот.
   * Отсюда берётся `tools/botprofile.mjs`: бота надо мерить той же линейкой,
   * что человека, а другой линейки в проекте нет и заводить вторую нельзя.
   *
   * В обычной записи матч-наблюдение пропускается нарочно: там никто не
   * играет, и кадры стояния бота испортили бы мишень. Здесь именно они
   * и нужны, поэтому включается это отдельной дверью, а не флагом в toggle.
   */
  openWatched() {
    this.toggle();
    if (!on) this.toggle();        // была включена — начинаем сеанс заново
    watched = true;
  },

  /** Забрать сеанс числами, ничего не скачивая: в node нет ни Blob, ни ссылки. */
  take() {
    const out = session;
    if (out) {
      for (const m of out.matches) delete m.foes;
      out.seconds = +(frames / 60).toFixed(1);
    }
    on = false; watched = false; session = null; seg = null; lastGame = null;
    return out;
  },
};

function startMatch(game) {
  lastGame = game;
  const p = game.player;
  seg = {
    mode: game.mode.id,
    map: game.map.name || '',
    hero: p.hero.id,
    heroName: p.hero.name,
    cls: p.hero.cls,
    level: p.level ?? 1,
    /* Комната (drills/rooms.js): по ней записи разных людей и бота
       группируются в один и тот же сценарий. У обычного матча её нет. */
    room: game.mode.room?.id ?? null,
    roomCat: game.mode.room?.cat ?? null,
    /* Состав нужен, чтобы читать события: «попал в 4» без состава — это
       просто число. Заодно по нему видно, против какого навыка ботов
       человек играл этот матч. */
    roster: game.brawlers.map((b) => ({
      name: b.name, hero: b.hero.id, team: b.team,
      player: !!b.isPlayer, skill: b.bot ? +b.bot.skill.toFixed(2) : null,
    })),
    result: null,
    frames: [],
    events: [],
  };
  /* Индексы врагов считаем один раз: маска видимости строится каждый кадр,
     а команды за матч не меняются. */
  seg.foes = game.brawlers
    .map((b, i) => (b.team == null || b.team !== p.team) && b !== p ? i : -1)
    .filter((i) => i >= 0);
  session.matches.push(seg);
  matches++;
}

function stop() {
  on = false;
  if (!session || !session.matches.length) { session = null; seg = null; return false; }
  /* Список врагов — рабочая мелочь для tick, читателю файла он не нужен
     и только путал бы его рядом с полноценным roster. */
  for (const m of session.matches) delete m.foes;
  session.endedAt = new Date().toISOString();
  session.seconds = +(frames / 60).toFixed(1);
  download(session);
  session = null; seg = null; lastGame = null;
  return false;
}

function download(data) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'azurestars-human-' + stamp + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
