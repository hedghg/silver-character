import { TH, rr, circ } from '@as/render/theme.js';
import { getHero } from '@as/heroes/index.js';
import { T } from '@as/world/tilemap.js';

/* Карта first_steps — коридор из четырёх комнат снизу вверх, между ними
   проходы в три клетки. Координаты — мировые пиксели этой карты. */
const TS = 48;
const at = (cx, cy) => ({ x: cx * TS + TS / 2, y: cy * TS + TS / 2 });

const START = at(12, 41);
/* Отметка первого шага — за ящиками, но не у самого выхода: камера в начале
   упирается в нижний край карты, и выше отметка ушла бы под панель подсказки. */
const MARK = at(12, 35);
const GATES = [31, 20, 9];               // ряды проходов, снизу вверх
const GATE_COLS = [11, 12, 13];
/* Болванки каждой комнаты. В третьей они стоят за водой: прямо к ним
   не подойти, зато через воду стреляют — это и надо увидеть самому.
   Стоят они ближе к входу в комнату, а не у дальней стены: у верхнего края
   кадра их закрыла бы панель подсказки, а в последней комнате камера ещё
   и упирается в край карты. */
const ROOMS = {
  shoot: [at(12, 24)],
  aim: [at(10, 13), at(14, 13)],
  super: [at(11, 5), at(13, 5), at(12, 4)],
};

/* Взгляд камеры вперёд. Коридор идёт вверх, а цель — у верхнего края кадра,
   под панелью подсказки; на телефоне кадр ещё и ниже (cam.vh). Камера
   съезжает к цели на долю расстояния, но не дальше LOOK_MAX: боец должен
   оставаться на экране, а не у кромки. */
const LOOK_SHARE = 0.5;
const LOOK_MAX = 180;
const LOOK_RATE = 3;

const DUMMY = 'tank';        // нужен только силуэт
/* Здоровье болванки — от настоящего урона того, кем пришли (с поправкой
   на уровень): два-три залпа любым бойцом. Одно число на всех значило бы,
   что снайпер кладёт её с выстрела, а стрелок с дробовиком ходит вокруг
   неё полминуты. */
const DUMMY_SHOTS = 1.5;
const DUMMY_MIN_HP = 1500;

/**
 * Первые шаги. Запускается сам при первом входе, до экрана имени, — как в
 * жанре: сначала дать побегать и пострелять, потом спрашивать, как тебя зовут.
 *
 * От полигона (modes/training.js) отличается назначением. Полигон — справочник
 * по наводке, укрытиям и кустам, в него приходят за конкретным; здесь человек
 * впервые видит игру, и задача одна — чтобы через минуту он ходил и попадал.
 * Поэтому шагов четыре, а карта линейная: следующая комната закрыта, пока не
 * сделано нужное в текущей, и заблудиться или пропустить урок негде.
 *
 * Болванки не стреляют и не возвращаются: это не тренировка на выносливость,
 * а первое «я его убил».
 */
export class Tutorial {
  constructor(game) {
    this.id = 'tutorial';
    this.game = game;
    this.intro = 0;         // отсчёт перед боем тут нечего ждать
    this.step = 0;
    this.hits = 0;
    this.doneT = 0;         // пауза между шагами, чтобы засчитанное успели заметить
    this.targets = [];      // болванки текущей комнаты
    this.finished = false;
    this.camShift = { x: 0, y: 0 };   // читает main.js, см. LOOK_*
  }

  /* ---------- расстановка ---------- */

  spawn(heroId, level = 1) {
    const game = this.game;
    game.addBrawler({
      hero: getHero(heroId), x: START.x, y: START.y,
      isPlayer: true, name: 'ТЫ', team: 0, level,
    });
    /* Проходы в файле карты открыты: закрытая карта распалась бы на части,
       и проверка карт сочла бы её сломанной. Запираются они здесь. */
    for (const row of GATES) for (const cx of GATE_COLS) game.map.setLook(cx, row, 'steel');
    game.cam.follow(game.player.x, game.player.y, game.map);
    this.enter();
  }

  /** Болванки комнаты появляются, когда до неё дошла очередь: иначе авто-прицел
      находил бы их сквозь стену, в комнате, куда ещё не пройти. */
  placeDummies(list) {
    const game = this.game;
    const hero = getHero(DUMMY);
    const p = game.player;
    const hp = Math.max(DUMMY_MIN_HP, Math.round((p.hero.stats.dmg || 0) * p.dmgMul * DUMMY_SHOTS));
    this.targets = list.map((at) => {
      const d = game.addBrawler({ hero, x: at.x, y: at.y, name: 'БОЛВАНКА', team: 1, color: '#8d97a6' });
      d.baseHp = d.maxHp = d.hp = hp;
      d.aim = Math.PI / 2;                 // лицом к тому, кто идёт снизу
      game.fx.beacon(at.x, at.y, TH.superReady, 36, 0.8);
      return d;
    });
  }

  openGate(i) {
    const game = this.game;
    const row = GATES[i];
    if (row == null) return;
    for (const cx of GATE_COLS) {
      game.map.set(cx, row, T.FLOOR);
      const c = game.map.center(cx, row);
      game.fx.burst(c.x, c.y, '#9aa4b5', 12, 220, 0.5);
    }
    const c = game.map.center(12, row);
    game.fx.floater(c.x, c.y - 30, 'ПРОХОД ОТКРЫТ', TH.superReady, 26);
    game.cues.crate(c.x, c.y);
  }

  /* ---------- шаги ---------- */

  get current() { return STEPS[this.step] || null; }

  enter() {
    const s = this.current;
    if (!s) return;
    if (ROOMS[s.id]) this.placeDummies(ROOMS[s.id]);
    if (s.id === 'super') {
      const p = this.game.player;
      p.superCharge = p.superNeed;   // учим кнопке, а не терпению
      p.superCdT = 0;
    }
  }

  credit() {
    const s = this.current;
    if (!s || this.doneT > 0) return;
    this.hits = Math.min(s.need(this), this.hits + 1);
    if (this.hits < s.need(this)) return;
    const game = this.game;
    this.doneT = 1.2;
    game.fx.beacon(game.player.x, game.player.y, TH.superReady, 40, 0.9);
    game.fx.floater(game.player.x, game.player.y - 62, s.cheer, TH.superReady, 30);
    game.onStepDone();
    this.openGate(this.step);
    if (this.step === STEPS.length - 1) this.complete();
  }

  nextStep() {
    this.step++;
    this.hits = 0;
    this.enter();
  }

  complete() {
    if (this.finished) return;
    this.finished = true;
    this.game.endMatch(2.2);   // подольше: последнее «ЕСТЬ!» должно успеть прозвучать
  }

  resultFor() {
    return { win: true, title: 'ОБУЧЕНИЕ ПРОЙДЕНО',
      text: 'Ходить, стрелять, целиться и бить супером — остальное покажет первый бой.' };
  }

  /* ---------- ход ---------- */

  update(dt) {
    this.look(dt);
    /* Болванки не лечатся: новичок стреляет с паузами, осматривается,
       промахивается, и полоска, отползающая назад за три секунды тишины,
       читалась бы как «мои выстрелы не считаются». Держим их «в бою». */
    for (const d of this.targets) d.combatT = 0;
    if (this.finished) return;
    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) this.nextStep();
      return;
    }
    const s = this.current;
    if (s && s.watch) s.watch(this, this.game);
  }

  look(dt) {
    const g = this.goal(), p = this.game.player;
    // в паузе между шагами цели нет — взгляд стоит, а не качается туда-обратно
    if (!g) return;
    const want = Math.max(-LOOK_MAX, Math.min(LOOK_MAX, (g.y - p.y) * LOOK_SHARE));
    this.camShift.y += (want - this.camShift.y) * Math.min(1, dt * LOOK_RATE);
  }

  onDeath(b) {
    if (this.targets.includes(b)) this.credit();
  }

  onKill() {}
  onCrateBroken() {}
  respawnLeft() { return 0; }

  /** Куда идти сейчас: отметка или ближайшая живая болванка. */
  goal() {
    const s = this.current;
    if (!s || this.doneT > 0) return null;
    if (s.id === 'move') return MARK;
    const p = this.game.player;
    let best = null, bd = Infinity;
    for (const d of this.targets) {
      if (!d.alive) continue;
      const k = Math.hypot(d.x - p.x, d.y - p.y);
      if (k < bd) { bd = k; best = d; }
    }
    return best;
  }

  /* ---------- отрисовка ---------- */

  drawFloor(ctx, t) {
    const s = this.current;
    ctx.save();
    if (s && s.id === 'move' && this.doneT <= 0) spot(ctx, MARK, t);
    // кольцо под каждой живой целью: болванка серая, а искать её не должны
    for (const d of this.targets) {
      if (!d.alive) continue;
      ctx.globalAlpha = 0.55 + Math.sin(t * 5) * 0.2;
      ctx.strokeStyle = '#ff5a4a';
      ctx.lineWidth = 4;
      circ(ctx, d.x, d.y, 40);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.drawArrow(ctx, t);
    ctx.restore();
  }

  /* Стрелка у ног — только пока цель далеко. Кадр вмещает комнату целиком,
     но первый раз человек не знает, что коридор идёт вверх. */
  drawArrow(ctx, t) {
    const g = this.goal(), p = this.game.player;
    if (!g || !p.alive) return;
    const dx = g.x - p.x, dy = g.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 240) return;
    const a = Math.atan2(dy, dx);
    // дальше ника и полоски здоровья: коридор идёт вверх, и ближе стрелка ушла бы под них
    const r = 112 + Math.sin(t * 6) * 6;
    ctx.save();
    ctx.translate(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
    ctx.rotate(a);
    ctx.fillStyle = TH.superReady;
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-10, -15); ctx.lineTo(-4, 0); ctx.lineTo(-10, 15);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawZone() {}

  drawHud(ctx, w) {
    const s = this.current;
    ctx.save();
    ctx.textAlign = 'center';
    const bw = 660, bx = (w - bw) / 2;   // уже, чем у полигона: в углу живёт «пропустить»
    ctx.fillStyle = TH.panel;
    rr(ctx, bx, 16, bw, s ? 84 : 52, 14); ctx.fill();

    ctx.fillStyle = '#9fb79a';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText(s ? 'ОБУЧЕНИЕ · ШАГ ' + (this.step + 1) + ' ИЗ ' + STEPS.length + ' · ' + s.title
                   : 'ОБУЧЕНИЕ', w / 2, 38);
    if (!s) { ctx.restore(); return; }

    ctx.fillStyle = this.doneT > 0 ? TH.superReady : '#ffffff';
    ctx.font = 'bold 21px ' + TH.font;
    ctx.fillText((this.game.input?.touchOn && s.touch) || s.text, w / 2, 66);

    ctx.fillStyle = '#cfe0c0';
    ctx.font = '15px ' + TH.font;
    const touch = !!this.game.input?.touchOn;
    ctx.fillText(s.id === 'move' ? (touch && s.touchNote) || s.note
      : 'болванок: ' + this.hits + ' из ' + s.need(this), w / 2, 90);
    ctx.restore();
  }
}

function spot(ctx, p, t) {
  ctx.globalAlpha = 0.5 + Math.sin(t * 4) * 0.25;
  ctx.fillStyle = TH.superReady;
  circ(ctx, p.x, p.y, 30);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = TH.superReady;
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 9]);
  ctx.lineDashOffset = -t * 40;
  circ(ctx, p.x, p.y, 44);
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Четыре шага, по комнате на каждый. Наводка идёт от прощающей к требующей:
 * сначала выстрел сам находит цель, потом цель надо найти самому, и только
 * в конце — супер, который без первых двух не с чем сравнить.
 * Засчитывается убитая болванка, а не способ: заставлять новичка стрелять
 * «правильно» с первой минуты — верный путь к «игра не слушается».
 */
const STEPS = [
  {
    id: 'move',
    title: 'ДВИЖЕНИЕ',
    text: 'WASD — дойди до отметки',
    touch: 'Левый джойстик — дойди до отметки',
    note: 'Боец разгоняется и тормозит не мгновенно: он весит, и это не лаг.',
    touchNote: 'Джойстик встаёт туда, где коснулся левой половины экрана.',
    cheer: 'ОТЛИЧНО',
    need: () => 1,
    watch(m, game) {
      const p = game.player;
      if (Math.hypot(p.x - MARK.x, p.y - MARK.y) < 46) m.credit();
    },
  },
  {
    id: 'shoot',
    title: 'ВЫСТРЕЛ',
    text: 'Клик ЛКМ — выстрел сам найдёт болванку',
    touch: 'Тап по кнопке атаки — выстрел сам найдёт болванку',
    cheer: 'ПОПАЛ',
    need: () => ROOMS.shoot.length,
  },
  {
    id: 'aim',
    title: 'ПРИЦЕЛ',
    text: 'Зажми ЛКМ, наведи и отпусти — выстрел уйдёт по прицелу',
    touch: 'Веди кнопку атаки и отпусти — выстрел уйдёт по прицелу',
    cheer: 'МЕТКО',
    need: () => ROOMS.aim.length,
  },
  {
    id: 'super',
    title: 'СУПЕР',
    text: 'Держи SHIFT, наведи, отпусти ЛКМ — супер заряжен',
    touch: 'Веди жёлтую кнопку супера и отпусти',
    cheer: 'ТЫ ГОТОВ!',
    need: () => ROOMS.super.length,
  },
];
