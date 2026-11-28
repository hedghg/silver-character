import { VIEW_W, VIEW_H } from '@as/core/camera.js';

/**
 * Сенсорное управление: три джойстика в координатах кадра 1200×675.
 *
 * Здесь только логика — ни DOM, ни canvas. Слой касаний (`ui/touchpad.js`)
 * переводит пальцы в координаты кадра и зовёт `down/move/up`, игра читает
 * отсюда то же, что у мыши и клавиатуры (`core/input.js` спрашивает сюда,
 * когда режим включён). Поэтому логику боя трогать не пришлось: схема
 * «короткий клик — автовыстрел, зажал и отпустил — по прицелу» и есть
 * модель джойстиков жанра, её надо только перевести с языка кнопок.
 *
 * Отличие одно, но важное: ручной прицел включается **отклонением**, а не
 * временем. Мышь различает клик и прицел порогом удержания; палец, который
 * сразу повёл в сторону, целится руками, а просто прижатый — нет, сколько бы
 * его ни держали.
 */

/* Раскладка. Джойстик движения плавающий — встаёт туда, где коснулись левой
   половины, — потому что большой палец на телефоне не попадает в одну
   точку дважды. Атака и супер стоят на месте: их ищут глазами, а не
   на ощупь, и место кнопки супера должно быть узнаваемым.
   Высоты даны для полного кадра VIEW_H; на вытянутом экране кадр ниже
   (core/camera.js), и кнопки едут вместе с нижним краем — см. setFrame. */
export const PAD = {
  move: { x: 190, y: 520, r: 84 },
  attack: { x: 1040, y: 540, r: 84 },
  super: { x: 868, y: 596, r: 62, hit: 84 },
  split: VIEW_W / 2,          // левее — движение, правее — атака и супер
};

/* Мёртвая зона — доля радиуса. Палец на стекле дрожит, и без неё «тап»
   превращался бы в прицел на пару пикселей в случайную сторону. */
export const DEAD = 0.22;

/* Столько отдаёт holdTime(), пока джойстик отклонён: заведомо больше порога
   TAP в game.js. Время удержания для пальца смысла не имеет — только
   отклонение, — но игра ждёт секунды, и отдать ей надо секунды. */
const MANUAL_HOLD = 1;

/** Отклонение джойстика: единичное направление и сила 0…1 за мёртвой зоной. */
export function deflect(dx, dy, r) {
  const d = Math.hypot(dx, dy);
  const m = Math.min(1, d / r);
  if (m <= DEAD) return { x: 0, y: 0, m: 0, live: false };
  return { x: dx / d, y: dy / d, m, live: true };
}

export class TouchPad {
  constructor() {
    this.sticks = {
      move: stick({ ...PAD.move }),
      attack: stick({ ...PAD.attack }),
      super: stick({ ...PAD.super }),
    };
    this.frameH = VIEW_H;
    this.releaseQueued = null;   // { held } — как у мыши, снимается один раз
    this.superQueued = false;    // отпущенный супер ждёт, пока игра его заберёт
    this.superLatch = false;
    this.dir = { x: 1, y: 0 };   // куда смотрит боец, пока прицел не трогают
    this.aimAt = null;           // направление отпущенного прицела, до опроса игрой
  }

  /**
   * Высота кадра поменялась. Кнопки привязаны к нижнему краю: большой палец
   * ищет их у кромки экрана, а не на заданной высоте от верха.
   */
  setFrame(h) {
    if (h === this.frameH) return;
    this.frameH = h;
    for (const k of ['move', 'attack', 'super']) {
      const s = this.sticks[k];
      s.home.y = PAD[k].y + h - VIEW_H;
      if (s.id == null) { s.cx = s.home.x; s.cy = s.home.y; }
    }
  }

  /** Палец коснулся кадра. Возвращает, какой джойстик он взял (или null). */
  down(id, fx, fy) {
    const s = this.pick(fx, fy);
    if (!s || s.id != null) return null;
    s.id = id;
    s.ox = fx; s.oy = fy;
    s.dx = 0; s.dy = 0;
    s.wasLive = false;
    // движение плавает: база встаёт под палец, но не вылезает за край кадра
    if (s === this.sticks.move) {
      s.cx = clamp(fx, s.home.r, PAD.split - s.home.r);
      s.cy = clamp(fy, s.home.r, this.frameH - s.home.r);
    }
    return s === this.sticks.move ? 'move' : s === this.sticks.attack ? 'attack' : 'super';
  }

  move(id, fx, fy) {
    const s = this.byId(id);
    if (!s) return;
    s.dx = fx - s.ox; s.dy = fy - s.oy;
    const d = deflect(s.dx, s.dy, s.home.r);
    if (d.live) s.wasLive = true;
  }

  /**
   * Палец ушёл. Отпущенный в центре после отклонения — отмена, как ПКМ
   * у мыши: в жанре так снимают прицел, передумав стрелять. Отпущенный,
   * так и не отклонившись, — тап, автовыстрел.
   */
  up(id, fx, fy) {
    const s = this.byId(id);
    if (!s) return;
    if (fx != null) { s.dx = fx - s.ox; s.dy = fy - s.oy; }
    const d = deflect(s.dx, s.dy, s.home.r);
    s.id = null;
    if (s === this.sticks.move) { s.cx = s.home.x; s.cy = s.home.y; s.dx = s.dy = 0; return; }
    const cancelled = s.wasLive && !d.live;
    if (d.live) this.dir = { x: d.x, y: d.y };
    this.aimAt = d.live ? d : null;   // направление выстрела доживает до игры
    s.dx = s.dy = 0;
    if (cancelled) return;
    this.releaseQueued = { held: d.live ? MANUAL_HOLD : 0 };
    if (s === this.sticks.super) this.superQueued = true;
  }

  /** Палец потерян системой (звонок, жест) — это отмена, а не выстрел. */
  cancel(id) {
    const s = this.byId(id);
    if (!s) return;
    s.id = null;
    s.dx = s.dy = 0;
    if (s === this.sticks.move) { s.cx = s.home.x; s.cy = s.home.y; }
  }

  /** Все пальцы сразу: матч кончился, окно потеряло фокус. */
  reset() {
    for (const s of Object.values(this.sticks)) this.cancel(s.id);
    this.releaseQueued = this.aimAt = null;
    this.superQueued = this.superLatch = false;
  }

  /* Касание за краем кадра тоже считается: на телефоне по бокам поля,
     и большой палец ложится как раз в них. */
  pick(fx, fy) {
    const sp = this.sticks.super.home;
    if (Math.hypot(fx - sp.x, fy - sp.y) <= sp.hit) return this.sticks.super;
    return fx < PAD.split ? this.sticks.move : this.sticks.attack;
  }

  byId(id) {
    for (const s of Object.values(this.sticks)) if (s.id === id && id != null) return s;
    return null;
  }

  /* ---- то, что спрашивает игра, в тех же словах, что у мыши ---- */

  /**
   * Движение — полной скоростью в любую сторону за мёртвой зоной. Аналоговой
   * скорости у клавиатуры нет, и давать её пальцу значило бы, что на телефоне
   * ходят медленнее, стоит чуть недотянуть.
   */
  moveAxis() {
    const s = this.sticks.move;
    if (s.id == null) return null;
    const d = deflect(s.dx, s.dy, s.home.r);
    if (!d.live) return { x: 0, y: 0 };
    return { x: d.x, y: d.y };
  }

  /* Супер «зажат», пока палец на его кнопке, и ещё один опрос после
     отпускания. Мышь отпускает ЛКМ при зажатом Shift, и игра видит оба
     сразу; у пальца отпускание и есть конец удержания, и без защёлки
     отпущенный супер ушёл бы в обычную атаку. */
  superAimHeld() {
    return this.sticks.super.id != null || this.superLatch;
  }

  holdTime() {
    for (const s of [this.sticks.attack, this.sticks.super]) {
      if (s.id != null && deflect(s.dx, s.dy, s.home.r).live) return MANUAL_HOLD;
    }
    return 0;
  }

  takeRelease() {
    this.superLatch = this.superQueued;
    this.superQueued = false;
    const v = this.releaseQueued;
    this.releaseQueued = null;
    return v;
  }

  /**
   * Прицел: направление и сила 0…1, дальность из неё посчитает игра — ей
   * известно, чья это атака и какой у неё предел. Пока прицел не трогают,
   * боец смотрит, куда идёт: тап без цели рядом стреляет вперёд по ходу.
   */
  aim() {
    for (const s of [this.sticks.super, this.sticks.attack]) {
      if (s.id == null) continue;
      const d = deflect(s.dx, s.dy, s.home.r);
      if (d.live) { this.dir = { x: d.x, y: d.y }; return d; }
    }
    if (this.aimAt) { const a = this.aimAt; this.aimAt = null; return a; }
    const mv = this.moveAxis();
    if (mv && (mv.x || mv.y)) this.dir = { x: mv.x, y: mv.y };
    return { x: this.dir.x, y: this.dir.y, m: 1, live: false };
  }
}

function stick(home) {
  return { home, id: null, ox: 0, oy: 0, dx: 0, dy: 0, cx: home.x, cy: home.y, wasLive: false };
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
