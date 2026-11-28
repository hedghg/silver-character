import { TH } from '@as/render/theme.js';
import { deflect } from '@as/core/touch.js';
import { clamp } from '@as/core/math.js';
import { superUsable } from '@as/entities/brawler.js';

/**
 * Кнопки управления поверх боя: три джойстика, если включено сенсорное
 * управление, и одна кнопка супера без джойстика, если играют мышью.
 *
 * Заряд супера — кольцо вокруг внутренней кнопки, а не отдельная полоса:
 * палец и взгляд идут за супером именно сюда, и спрашивать «готов ли» стоит
 * там же, где его жмут. Рисуется только то, что есть в `TouchPad`, —
 * состояние здесь не меняется.
 */

/* Кнопка супера при игре мышью: левее облачка пинов, в том же нижнем углу.
   Нажимать её не нужно — это индикатор, супер висит на SHIFT. */
const DESK_SUPER = { x: 1050, y: 591, r: 34 };

export function drawControls(ctx, game, p, touch) {
  const charge = clamp(p.superCharge / p.superNeed, 0, 1);
  /* Заряжен, но пускать нечего (у Алисы на полу нет шашек): кольцо полное,
     а кнопка не светится — видно и что заряд есть, и что жать пока зря. */
  const locked = !superUsable(game, p);
  ctx.save();
  if (!touch) {
    superButton(ctx, DESK_SUPER.x, DESK_SUPER.y, DESK_SUPER.r, charge, p, 'SHIFT', locked);
    ctx.restore();
    return;
  }
  const pad = game.input.pad;
  const { move, attack } = pad.sticks;
  const sup = pad.sticks.super;

  base(ctx, move.cx, move.cy, move.home.r, move.id != null);
  knob(ctx, move.cx, move.cy, move, 34, 'rgba(255,255,255,.55)');

  base(ctx, attack.home.x, attack.home.y, attack.home.r, attack.id != null);
  knob(ctx, attack.home.x, attack.home.y, attack, 38, p.ammo >= 1 ? 'rgba(255,210,63,.8)' : 'rgba(150,150,150,.6)');

  const { x: sx, y: sy, r: sr } = sup.home;
  if (sup.id != null) base(ctx, sx, sy, sr + 22, true);
  const o = offset(sup, sr + 22);
  superButton(ctx, sx + o.x, sy + o.y, 32, charge, p, '', locked);
  ctx.restore();
}

/** Кольцо основания. Пока палец на нём — ярче, чтобы было видно, что взяли. */
function base(ctx, x, y, r, held) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = held ? 'rgba(0,0,0,.34)' : 'rgba(0,0,0,.2)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = held ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.18)';
  ctx.stroke();
}

/** Смещение внутренней кнопки: за пальцем, но не дальше края основания. */
function offset(s, r) {
  if (s.id == null) return { x: 0, y: 0 };
  const d = Math.hypot(s.dx, s.dy);
  const k = d > r ? r / d : 1;
  return { x: s.dx * k, y: s.dy * k };
}

function knob(ctx, x, y, s, r, fill) {
  const o = offset(s, s.home.r);
  ctx.beginPath();
  ctx.arc(x + o.x, y + o.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  // отклонение вышло за мёртвую зону — прицел ручной, кнопка это показывает
  if (s.id != null && deflect(s.dx, s.dy, s.home.r).live) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

/**
 * Кнопка супера с кольцом заряда. Кольцо набирается по часовой от верха;
 * полное — светится и пульсирует, как в жанре: готовый супер должен
 * замечаться краем глаза, не глядя на цифры.
 */
function superButton(ctx, x, y, r, charge, p, label, locked = false) {
  const ready = charge >= 1 && p.alive && !locked;
  const ring = r + 9;

  ctx.beginPath();
  ctx.arc(x, y, ring, 0, Math.PI * 2);
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.stroke();

  if (charge > 0) {
    ctx.beginPath();
    ctx.arc(x, y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    /* Сияние готового супера — широким полупрозрачным кольцом под основным,
       а не shadowBlur: размытие на телефоне дороже всего остального HUD. */
    if (ready) {
      ctx.save();
      ctx.globalAlpha = 0.28 + Math.sin(performance.now() / 160) * 0.14;
      ctx.lineWidth = 18;
      ctx.strokeStyle = TH.superReady;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = ready ? TH.superReady : 'rgba(255,226,122,.75)';
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = ready ? TH.superReady : 'rgba(60,60,60,.55)';
  ctx.fill();

  star(ctx, x, y, r * 0.52, ready ? '#3a2c00' : 'rgba(255,255,255,.35)');

  if (label && ready) {
    ctx.fillStyle = '#3a2c00';
    ctx.font = 'bold 11px ' + TH.font;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r - 6);
  }
}

/* Знак супера — пятиконечная звезда: знак «особого удара» без слов. */
function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
