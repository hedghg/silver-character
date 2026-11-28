/**
 * Кадр намерений — всё, что человек сообщает своему бойцу за один тик.
 *
 * Ввод разрезан надвое, и этот файл — первая половина: что сейчас делают
 * руки. Вторая половина, что из этого следует в мире (автонаведение, отмена
 * супера, «супер не заряжен»), живёт в `Game.steer`: ей нужен весь мир,
 * а этой — только устройство и камера. По этому шву ляжет сеть: клиент
 * читает кадр у себя и отправляет его, сервер применяет к бойцу.
 *
 * Поэтому кадр — плоские числа и флаги без ссылок на объекты: он должен
 * пережить JSON и дойти до другой машины тем же, чем ушёл.
 *
 *   mx, my     направление движения, длина ≤ 1
 *   aim        угол прицела
 *   dist       дальность прицела в мировых пикселях (мышь)
 *   reach      доля предела дальности 0…1 (палец) или null. Предел — чья
 *              это атака и заряжен ли супер — знает мир, а не устройство;
 *              если reach задан, dist не читается
 *   superHeld  зажата клавиша (кнопка) супера
 *   hold       сколько секунд атаку держат прямо сейчас, 0 — отпущена
 *   release    атаку отпустили в этом тике: сколько её держали; иначе null
 *   cancel     ПКМ — отмена наведения супера
 */

/** Кадр «ничего не делаю» — для тех, чей ввод ещё не дошёл. */
export const IDLE = Object.freeze({
  mx: 0, my: 0, aim: 0, dist: 0, reach: null,
  superHeld: false, hold: 0, release: null, cancel: false,
});

/**
 * Снять кадр с устройства. `b` — боец, от которого мышь меряет угол и
 * дальность: курсор стоит на экране, а прицел — это направление от бойца.
 *
 * Одноразовые события (отпускание, отмена) устройство отдаёт один раз,
 * поэтому кадр снимается ровно один раз за тик — и даже у выбывшего: иначе
 * клик, сделанный во время смерти, выстрелил бы после возрождения.
 */
export function readIntent(input, cam, b) {
  const cancel = input.takeCancel();
  const rel = input.takeRelease();
  const mv = input.moveAxis();
  const f = {
    mx: mv.x, my: mv.y, aim: 0, dist: 0, reach: null,
    superHeld: input.superAimHeld(),
    hold: input.holdTime(),
    release: rel ? rel.held : null,
    cancel,
  };
  /* Палец задаёт не точку, а направление и силу отклонения. */
  const stick = input.touchAim?.();
  if (stick) {
    f.aim = Math.atan2(stick.y, stick.x);
    f.reach = stick.m;
    return f;
  }
  const w = cam.toWorld(input.mouse.sx, input.mouse.sy);
  f.aim = Math.atan2(w.y - b.y, w.x - b.x);
  f.dist = Math.hypot(w.x - b.x, w.y - b.y);   // зона супера ложится ровно под курсор
  return f;
}

/* Дальше обзора прицел не нужен никому: кадр 1200×675, и мышь за его
   краем ничего не добавляет, кроме чисел, которыми можно что-то сломать. */
const MAX_DIST = 2000;

const num = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);

/**
 * Кадр, пришедший по сети, — к виду, который `steer` примет без вопросов.
 * Чужой клиент может прислать что угодно: строку вместо числа, NaN, стик
 * длиной в сто. Мир на такое не рассчитан, и ломаться он должен не от
 * ввода. Поэтому всё неправильное становится «ничего не делаю», а длинное
 * укорачивается до предела.
 */
export function cleanIntent(raw) {
  const f = raw && typeof raw === 'object' ? raw : IDLE;
  let mx = num(f.mx, -1, 1, 0), my = num(f.my, -1, 1, 0);
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  return {
    mx, my,
    aim: num(f.aim, -10, 10, 0),
    dist: num(f.dist, 0, MAX_DIST, 0),
    reach: f.reach == null ? null : num(f.reach, 0, 1, 0),
    superHeld: f.superHeld === true,
    hold: num(f.hold, 0, 60, 0),
    release: f.release == null ? null : num(f.release, 0, 60, 0),
    cancel: f.cancel === true,
  };
}
