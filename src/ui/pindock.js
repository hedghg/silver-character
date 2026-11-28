import { VIEW_W } from '@as/core/camera.js';
import { drawPin } from '@as/ui/cosmetics.js';

/**
 * Кнопка пинов в бою: облачко в правом нижнем углу кадра, по нажатию —
 * три пина бойца. Выбранный всплывает над головой (`drawPinBubble`).
 *
 * Кнопка — DOM поверх канваса, а не нарисованная в HUD. Клик по канвасу —
 * это выстрел, и нарисованной кнопке пришлось бы отнимать клик у стрельбы;
 * DOM-кнопка забирает его сама, до канваса он не доходит. Слой повторяет
 * кадр 1200×675 и растягивается вместе с ним, так что кнопка стоит в тех же
 * координатах кадра, что и HUD, при любом размере окна.
 */

/* Пауза между пинами. Без неё облачко над головой превращается в мигалку,
   а с ней пин остаётся реакцией, а не спамом. */
export const PIN_COOLDOWN = 3;

const BUTTON = 72;        // круглая кнопка, как в CSS
const SIZE = 58;          // облачко на ней
const CHOICE = 54;        // пин в меню
const RIGHT = 24, BOTTOM = 48;
/* На джойстиках нижний правый угол занят атакой, и облачко поднимается
   над ней: под большим пальцем оно нажималось бы вместо выстрела. */
const BOTTOM_TOUCH = 232;

export function makePinDock({ onPin }) {
  const layer = document.createElement('div');
  layer.className = 'pin-dock';
  layer.hidden = true;
  layer.style.width = VIEW_W + 'px';

  const toggle = button('pin-toggle', 'Пины');
  toggle.style.right = RIGHT + 'px';
  toggle.style.bottom = BOTTOM + 'px';
  toggle.appendChild(canvasOf(SIZE, SIZE, bubbleIcon));

  const menu = document.createElement('div');
  menu.className = 'pin-menu';
  menu.hidden = true;
  menu.style.right = RIGHT + BUTTON + 10 + 'px';
  menu.style.bottom = BOTTOM - 8 + 'px';

  layer.append(menu, toggle);
  document.body.appendChild(layer);

  let pinsKey = '';
  let readyAt = 0;
  let frame = '';
  let raised = null;
  let height = 0;
  let cooling = null;

  const close = () => { menu.hidden = true; toggle.classList.remove('open'); };

  press(toggle, () => {
    if (!menu.hidden) { close(); return; }
    menu.hidden = false;
    toggle.classList.add('open');
  });

  /* Клик мимо меню его закрывает — как и в жанре. Сам клик при этом не
     пропадает: если он пришёлся на канвас, выстрел тоже случится. */
  addEventListener('mousedown', (e) => {
    if (!menu.hidden && !layer.contains(e.target)) close();
  }, true);

  function setPins(pins) {
    const key = pins.join(',');
    if (key === pinsKey) return;
    pinsKey = key;
    menu.replaceChildren(...pins.map((id) => {
      const b = button('pin-choice', 'Отправить пин');
      b.appendChild(canvasOf(CHOICE, CHOICE, (ctx) => drawPin(ctx, id, 0, 0, CHOICE)));
      press(b, () => {
        close();
        if (performance.now() < readyAt) return;
        if (!onPin(id)) return;
        readyAt = performance.now() + PIN_COOLDOWN * 1000;
      });
      return b;
    }));
  }

  return {
    /**
     * Раз в кадр: показать или спрятать, подогнать под кадр, обновить откат.
     * `state` — { visible, pins, cam, touch }.
     */
    sync({ visible, pins, cam, touch = false }) {
      if (!visible) {
        if (!layer.hidden) { layer.hidden = true; close(); }
        return;
      }
      layer.hidden = false;
      setPins(pins);
      if (touch !== raised) {
        raised = touch;
        const b = touch ? BOTTOM_TOUCH : BOTTOM;
        toggle.style.bottom = b + 'px';
        menu.style.bottom = b - 8 + 'px';
      }
      // слой повторяет кадр, а он на вытянутом экране ниже (core/camera.js)
      if (cam.vh !== height) { height = cam.vh; layer.style.height = height + 'px'; }
      const f = `translate(${cam.ox}px, ${cam.oy}px) scale(${cam.scale})`;
      if (f !== frame) { frame = f; layer.style.transform = f; }
      /* Стили трогаются, только пока идёт откат, и один раз по его концу.
         Запись в стиль каждый кадр заставляла браузер пересчитывать
         оформление слоя шестьдесят раз в секунду впустую. */
      const left = Math.max(0, readyAt - performance.now()) / (PIN_COOLDOWN * 1000);
      if (left > 0 || cooling) {
        toggle.style.setProperty('--cool', left.toFixed(3));
        cooling = left > 0;
        toggle.classList.toggle('cooling', cooling);
        // пока идёт откат, пины в открытом меню гаснут: клик по ним ничего не отправит
        layer.classList.toggle('cooling', cooling);
      }
    },
  };
}

function button(cls, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.setAttribute('aria-label', label);
  /* Фокус остаётся на канвасе. Кнопка с фокусом нажималась бы пробелом,
     а пробел в бою — это наведение супера. */
  b.tabIndex = -1;
  return b;
}

/**
 * Нажатие — по `pointerdown`, а не по `click`. Телефонный браузер собирает
 * `click` только из одиночного касания: пока другой палец держит стик или
 * прицел, облачко не нажималось вовсе, и чтобы отправить пин, приходилось
 * останавливаться. `pointerdown` приходит каждому пальцу отдельно.
 * preventDefault заодно глушит эмулированный mousedown — фокус остаётся
 * на канвасе — и не даёт второму пальцу начать жест страницы.
 */
function press(b, fn) {
  b.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;   // правая кнопка мыши — не нажатие
    e.preventDefault();
    fn();
  });
}

function canvasOf(w, h, paint) {
  const dpr = Math.min(devicePixelRatio || 1, 2) * 1.5;   // слой ещё растягивается вместе с кадром
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  paint(ctx);
  return cv;
}

/* Облачко с тремя точками: «сказать что-то», без привязки к одному пину. */
function bubbleIcon(ctx) {
  const s = SIZE / 100;
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(50, 46, 34, 27, 0, 0, Math.PI * 2);
  ctx.moveTo(30, 66);
  ctx.lineTo(24, 84);
  ctx.lineTo(46, 72);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0b1a26';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#0b1a26';
  for (const x of [36, 50, 64]) {
    ctx.beginPath();
    ctx.arc(x, 46, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
