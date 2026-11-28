import { TH, rr } from '@as/render/theme.js';
import { clamp } from '@as/core/math.js';
import { ICONS } from '@as/ui/icons.js';
import { drawLabel, labelStyle } from '@as/render/label.js';

/**
 * Строка счёта командных режимов.
 *
 * Все три командных режима говорят об одном: сколько набрала своя команда,
 * сколько чужая и сколько осталось времени. Раньше каждый складывал это в одну
 * панель посреди верхнего края — то есть ровно туда, куда смотришь в бою и
 * куда прилетает половина событий матча. Теперь счёт разъехался по краям:
 * своя команда всегда слева, чужая справа, часы между ними.
 *
 * Полоска важнее числа. По ней боковым зрением видно «почти набрали», а
 * цифру в бою читать некогда. Растут обе навстречу друг другу, от своего края
 * к середине, — счёт читается как перетягивание каната.
 *
 * Значки берутся из общего набора `ui/icons.js`: те же, что на карточках
 * режимов в лобби. Второй набор значков для боя означал бы, что режим в меню
 * и режим в бою выглядят по-разному.
 */

export const HUD = {
  top: 16,      // от верха кадра
  side: 26,     // от бокового края
  icon: 46,     // сторона значка команды
  bar: 300,     // длина полоски
  barH: 30,
};

/** Значок из общего набора, вписанный в квадрат size×size. */
export function icon(ctx, name, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  (ICONS[name] || ICONS.target)(ctx, color);
  ctx.restore();
}

/** Левый край блока команды: 0 — своя, слева; 1 — чужая, справа. */
export const blockX = (w, side, width) => (side ? w - HUD.side - width : HUD.side);

const hudStyles = new Map();

/**
 * Текст с тёмной обводкой — читается и на цветной полоске, и на траве.
 * Выравнивание берётся из `ctx.textAlign` вызывающего; рисуется испечённой
 * подписью (`label.js`): обводка текста на телефоне дорогая, а HUD виден
 * каждый кадр.
 */
export function hudText(ctx, text, x, y, font, fill = '#ffffff') {
  const key = font + '|' + fill + '|' + ctx.textAlign;
  let st = hudStyles.get(key);
  if (!st) {
    st = labelStyle({
      font: 'bold ' + font + 'px ' + TH.font, fill, align: ctx.textAlign,
      stroke: 'rgba(8,20,30,.85)', width: Math.max(4, font * 0.2),
    });
    hudStyles.set(key, st);
  }
  drawLabel(ctx, text, x, y, st);
}

/**
 * Значок команды. Число пишется прямо на нём: у команды один опознавательный
 * знак, а не значок отдельно и счёт отдельно.
 */
export function teamBadge(ctx, x, color, name, label = null) {
  const s = HUD.icon, y = HUD.top;
  ctx.save();
  ctx.fillStyle = TH.panel;
  rr(ctx, x - 4, y - 4, s + 8, s + 8, 14); ctx.fill();
  icon(ctx, name, x, y, s, color);
  if (label !== null) {
    ctx.textAlign = 'center';
    hudText(ctx, label, x + s / 2, y + s / 2 + 10, 25);
  }
  ctx.restore();
}

/**
 * Полоска команды. `steps` делит её на равные доли — так видно не только
 * «сколько», но и «сколько ещё»; `text` пишется поверх, когда доля сама по
 * себе ничего не говорит (проценты контроля).
 */
export function teamBar(ctx, o) {
  const { x, y, w, h, color, side } = o;
  const k = clamp(o.k, 0, 1);
  ctx.save();
  ctx.fillStyle = TH.panel;
  rr(ctx, x - 4, y - 4, w + 8, h + 8, h / 2 + 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  rr(ctx, x, y, w, h, h / 2); ctx.fill();

  if (k > 0) {
    ctx.save();
    rr(ctx, x, y, w, h, h / 2); ctx.clip();
    const fx = side ? x + w * (1 - k) : x;
    ctx.fillStyle = color;
    ctx.fillRect(fx, y, w * k, h);
    ctx.globalAlpha = 0.3;                       // блик сверху, как на кнопках
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx, y, w * k, h * 0.42);
    ctx.restore();
  }

  if (o.steps > 1) {
    ctx.strokeStyle = 'rgba(8,20,30,.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i < o.steps; i++) {
      const sx = x + w * i / o.steps;
      ctx.beginPath(); ctx.moveTo(sx, y + 3); ctx.lineTo(sx, y + h - 3); ctx.stroke();
    }
  }
  if (o.text) {
    ctx.textAlign = 'center';
    hudText(ctx, o.text, x + w / 2, y + h - 8, 19);
  }
  ctx.restore();
}

/** Часы матча — единственное, что остаётся посередине. */
export function matchClock(ctx, cx, left, note = null) {
  const s = Math.max(0, Math.ceil(left));
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = TH.panel;
  rr(ctx, cx - 62, HUD.top - 4, 124, 46, 14); ctx.fill();
  ctx.fillStyle = note ? '#ffe57a' : '#eaf3ee';
  ctx.font = 'bold 27px ' + TH.font;
  ctx.fillText(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), cx, HUD.top + 28);
  if (note) hudText(ctx, note, cx, HUD.top + 62, 17, '#ffe57a');
  ctx.restore();
}
