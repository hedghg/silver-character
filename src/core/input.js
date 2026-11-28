import { storage } from '@as/platform/index.js';
import { normalize } from '@as/core/math.js';
import { TouchPad } from '@as/core/touch.js';

/* Выбор джойстиков в настройках помнится здесь. Пока его не делали,
   решает устройство — см. touchDevice. */
const TOUCH_KEY = 'azurestars.touch';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const AIM_KEYS = ['ShiftLeft', 'ShiftRight', 'Space'];

const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { sx: 0, sy: 0, left: false, right: false };
    this.pressT0 = 0;            // когда нажали ЛКМ — по этому отличаем клик от зажатия
    this.releaseQueued = null;   // { held } — сколько секунд держали, снимается один раз
    this.cancelQueued = false;   // ПКМ — отмена наведения
    this.debugToggled = false;
    this.botDebugToggled = false;
    this.recToggled = false;
    this.muteToggled = false;
    this.devToggled = false;
    this.enabled = true;
    this.pad = new TouchPad();
    this.touchOn = loadTouch();

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      /* Клавиши, набранные в текстовом поле, — это текст, а не управление.
         Цикл крутится и в меню, а слушатель висит на окне: без этой проверки
         preventDefault ниже глотал W, A, S, D и пробел, и в имени игрока или
         карты их было просто не набрать, а буква «м» заодно выключала звук. */
      if (typing(e.target)) return;
      this.keys.add(e.code);
      if (e.code === 'F3') { this.debugToggled = true; e.preventDefault(); }
      if (e.code === 'F4') { this.botDebugToggled = true; e.preventDefault(); }
      if (e.code === 'F2') { this.devToggled = true; e.preventDefault(); }
      /* Запись висит на букве, а не на функциональной клавише: F6 в браузере
         занят переходом в адресную строку, и preventDefault его не отбирает —
         нажатие просто не доходило до игры. */
      if (e.code === 'KeyL') this.recToggled = true;
      if (e.code === 'KeyM') this.muteToggled = true;
      if (MOVE_KEYS[e.code] || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = this.mouse.right = false;
      this.releaseQueued = null;
      this.pad.reset();
    });

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.sx = e.clientX - r.left;
      this.mouse.sy = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.left = true; this.pressT0 = performance.now(); }
      if (e.button === 2) { this.mouse.right = true; this.cancelQueued = true; }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.mouse.left) {
        this.mouse.left = false;
        this.releaseQueued = { held: (performance.now() - this.pressT0) / 1000 };
      }
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Включить или выключить джойстики. Запоминается между запусками. */
  setTouch(on) {
    this.touchOn = !!on;
    this.pad.reset();
    try { storage.setItem(TOUCH_KEY, this.touchOn ? '1' : '0'); } catch { /* приватный режим */ }
  }

  /* Пока включены джойстики, клавиатура и мышь не отключаются: с пальцем
     их никто не спутает, а проверять раскладку за компьютером удобнее,
     когда WASD продолжают работать. Палец, если он есть, главнее. */

  /** Направление движения по WASD, нормализованное (диагональ не быстрее). */
  moveAxis() {
    const t = this.touchOn && this.pad.moveAxis();
    if (t) return t;
    let x = 0, y = 0;
    for (const code of this.keys) {
      const m = MOVE_KEYS[code];
      if (m) { x += m[0]; y += m[1]; }
    }
    return normalize(x, y);
  }

  /** Клавиша наведения супера зажата (Shift или пробел). */
  superAimHeld() {
    for (const code of AIM_KEYS) if (this.keys.has(code)) return true;
    return this.touchOn && this.pad.superAimHeld();
  }

  /** Сколько секунд ЛКМ держат прямо сейчас (0, если отпущена). */
  holdTime() {
    const t = this.touchOn ? this.pad.holdTime() : 0;
    return this.mouse.left ? Math.max(t, (performance.now() - this.pressT0) / 1000) : t;
  }

  /** Отпускание ЛКМ: { held } — сколько держали. Снимается один раз. */
  takeRelease() {
    const t = this.touchOn ? this.pad.takeRelease() : null;
    const v = this.releaseQueued;
    this.releaseQueued = null;
    return t || v;
  }

  /**
   * Прицел пальцем: { x, y, m } — направление и сила 0…1, или null, если
   * джойстики выключены и целится мышь. Дальность из силы считает игра.
   */
  touchAim() {
    return this.touchOn ? this.pad.aim() : null;
  }

  takeCancel() {
    const v = this.cancelQueued;
    this.cancelQueued = false;
    return v;
  }

  takeDebug() {
    const v = this.debugToggled;
    this.debugToggled = false;
    return v;
  }

  /** F4 — разбор поведения ботов. */
  takeBotDebug() {
    const v = this.botDebugToggled;
    this.botDebugToggled = false;
    return v;
  }

  /** F2 — панель dev-полигона. Только в отладке, см. main.js. */
  takeDev() {
    const v = this.devToggled;
    this.devToggled = false;
    return v;
  }

  /** L — начать или закончить запись игры. Только в отладке, см. main.js. */
  takeRec() {
    const v = this.recToggled;
    this.recToggled = false;
    return v;
  }

  /** M — включить или выключить звук. */
  takeMute() {
    const v = this.muteToggled;
    this.muteToggled = false;
    return v;
  }
}

/**
 * Играют ли здесь пальцем. Спрашиваем про основной указатель, а не про
 * наличие сенсора: у ноутбука с сенсорным экраном основной — тачпад или
 * мышь (`hover: hover`), и джойстики поперёк экрана ему только мешали бы.
 * Телефон и планшет без мыши — грубый указатель, который не умеет
 * наводиться, и первым же боем человек без джойстиков стоял бы на месте.
 */
export function touchDevice() {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

/* Выбор из настроек главнее угадывания: планшет с клавиатурой — это
   клавиатура, если человек так решил. */
function loadTouch() {
  try {
    const v = storage.getItem(TOUCH_KEY);
    if (v === '1' || v === '0') return v === '1';
  } catch { /* приватный режим — решает устройство */ }
  return touchDevice();
}
