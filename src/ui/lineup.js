import { VIEW_W } from '@as/core/camera.js';
import { isFoe } from '@as/entities/brawler.js';
import { drawPortraitArt } from '@as/render/portrait-art.js';
import { drawSkinBust } from '@as/ui/portrait.js';
import { drawIcon, drawPin, randomCosmetics } from '@as/ui/cosmetics.js';

/**
 * Боевые карточки перед боем: соперники сверху, свои снизу, и пока они висят,
 * камера пролетает от чужого спавна к твоему. Это не заставка ради заставки:
 * за три секунды видно, кто против тебя вышел и где он стоит, — до того, как
 * отсчёт отдаст управление.
 *
 * Кадр живёт снаружи `Game`: мир в это время не тикает вовсе, и матч начинается
 * с того же состояния, что и без карточек. Поэтому ни эталоны headless, ни
 * прогон карты из редактора о карточках не знают.
 */

export const LINEUP = 3.4;        // сек: столько висят карточки

const ENTER = 0.4;                // въезд одной карточки
const STAGGER = 0.06;             // сдвиг въезда соседних карточек
const LEAVE = 0.35;               // уход в конце
const SKEW = -0.08;               // наклон карточки, как у референса

const INK = '#0b1a26';
/* Два простых фона: свой синий, чужой красный. У референса фон — часть
   косметики бойца, а у нас косметики нет, и цвет честно отвечает только на
   вопрос «за кого он». */
const SIDE = {
  ally: ['#3b92f0', '#1d55b5'],
  enemy: ['#f25a40', '#b8242a'],
};

const STRIP = 0.19;               // доля высоты под плашку с именем

/**
 * Карточка в прямоугольнике w×h от (0, 0). `card` — { hero, skin, name, icons,
 * pin, side, me }. Рисуется одинаково и в кадре перед боем, и в превью профиля.
 */
export function drawBattleCard(ctx, card, w, h) {
  const r = Math.max(4, w * 0.03);
  const strip = Math.round(h * STRIP);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, r);
  ctx.save();
  ctx.clip();

  const [top, bottom] = SIDE[card.side] || SIDE.ally;
  const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, top);
  bg.addColorStop(1, bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  /* Косые светлые полосы за бойцом: без них однотонный фон под бюстом
     выглядит пустой заливкой, а не карточкой. */
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  for (const [x0, bw] of [[0.52, 0.1], [0.68, 0.05], [0.18, 0.04]]) {
    ctx.beginPath();
    ctx.moveTo(w * x0, 0);
    ctx.lineTo(w * (x0 + bw), 0);
    ctx.lineTo(w * (x0 + bw - 0.3), h);
    ctx.lineTo(w * (x0 - 0.3), h);
    ctx.closePath();
    ctx.fill();
  }

  /* Бюст — тот же, что в сетке бойцов: по нему бойца узнают в меню, по нему
     же узнают и здесь. Низ плеч прячется под плашку. Боец в скине — боевой
     моделью: рисованный портрет облика не знает, а карточка перед боем
     как раз и показывает, в чём соперник выйдет. */
  const s = (h - strip * 0.35) / 160;
  ctx.save();
  ctx.translate(w * 0.44 - 80 * s, h - strip * 0.35 - 160 * s);
  ctx.scale(s, s);
  if (card.skin) drawSkinBust(ctx, card.hero, card.skin);
  else drawPortraitArt(ctx, card.hero);
  ctx.restore();

  ctx.fillStyle = 'rgba(8,16,26,.9)';
  ctx.fillRect(0, h - strip, w, strip);

  const icon = strip * 0.9;
  const icons = (card.icons || []).filter(Boolean);
  let right = w - strip * 0.12;
  for (let i = icons.length - 1; i >= 0; i--) {
    right -= icon;
    drawIcon(ctx, icons[i], right, h - strip + (strip - icon) / 2, icon);
    right -= strip * 0.06;
  }

  const fs = Math.round(strip * 0.46);
  ctx.font = `${fs}px 'Russo One', 'Rubik', 'AzSymbols', sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = card.me ? '#ffd23f' : '#ffffff';
  const nameX = strip * 0.3;
  ctx.fillText(fitText(ctx, card.name, right - nameX - strip * 0.15), nameX, h - strip / 2 + 1);
  ctx.restore();

  ctx.lineWidth = Math.max(3, w * 0.014);
  ctx.strokeStyle = INK;
  ctx.stroke();

  if (card.pin) {
    /* Пин в облачке у правого верхнего угла, чуть заходя за край: так он
       читается как реплика бойца, а не как часть фона. */
    const pr = w * 0.13;
    const px = w - pr * 1.05, py = pr * 1.05;
    ctx.beginPath();
    ctx.moveTo(px - pr * 0.55, py + pr * 0.7);
    ctx.lineTo(px - pr * 0.95, py + pr * 1.3);
    ctx.lineTo(px - pr * 0.05, py + pr * 0.95);
    ctx.arc(px, py, pr, Math.PI * 0.45, Math.PI * 0.75, true);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = Math.max(2, pr * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawPin(ctx, card.pin, px - pr * 0.82, py - pr * 0.82, pr * 1.64);
  }
  ctx.restore();
}

function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

/* Раскладка: в командном режиме по три в ряд, в Столкновении по пять.
   Ряды разнесены по горизонтали в разные стороны, как у референса, — так
   две строки не сливаются в одну таблицу. */
function layout(solo) {
  if (solo) return { per: 5, w: 206, h: 178, gap: 12, top: 96, shift: 18 };
  return { per: 3, w: 272, h: 206, gap: 16, top: 62, shift: 34 };
}

/**
 * Кадр расстановки. `me` — украшения игрока из профиля, `pixels` — сколько
 * экранных пикселей приходится на пиксель кадра: карточки рисуются один раз
 * заранее, и рисовать их надо в той резкости, в какой они попадут на экран.
 */
export function makeLineup(game, me, pixels = 1) {
  const player = game.player;
  const solo = player.team == null || !!game.mode.ffa;
  const L = layout(solo);
  const foes = game.brawlers.filter((b) => b !== player && isFoe(player, b));
  const friends = game.brawlers.filter((b) => b !== player && !isFoe(player, b));

  const cardOf = (b) => b === player
    ? { hero: b.hero, skin: b.skinId, name: me.name, icons: me.icons, pin: me.pin, side: 'ally', me: true }
    : { hero: b.hero, skin: b.skinId, name: b.name, side: isFoe(player, b) ? 'enemy' : 'ally', ...randomCosmetics() };

  /* Игрок — в середине нижнего ряда: взгляд после въезда карточек
     падает туда первым, и искать себя не приходится. */
  let rows;
  if (solo) {
    /* Напарник в парном столкновении — рядом с игроком в нижнем ряду. */
    const others = foes.map(cardOf);
    const mine = [cardOf(player), ...friends.map(cardOf)];
    const bottom = others.slice(L.per, L.per * 2 - mine.length);
    bottom.splice(Math.floor(bottom.length / 2), 0, ...mine);
    rows = [others.slice(0, L.per), bottom];
  } else {
    const bottom = friends.map(cardOf);
    bottom.splice(Math.floor(bottom.length / 2), 0, cardOf(player));
    rows = [foes.map(cardOf), bottom];
  }

  const k = Math.min(3, Math.max(1, pixels));
  const cards = [];
  /* На вытянутом экране кадр ниже (core/camera.js), и ряды со своими
     отступами налезли бы друг на друга — отступ ужимается, карточки нет. */
  const vh = game.cam.vh;
  const top = Math.min(L.top, (vh - 2 * L.h) / 3);
  rows.forEach((row, ri) => {
    const width = row.length * L.w + (row.length - 1) * L.gap;
    const x0 = (VIEW_W - width) / 2 + (ri === 0 ? L.shift : -L.shift);
    const y = ri === 0 ? top : vh - top - L.h;
    row.forEach((card, i) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(L.w * k);
      canvas.height = Math.ceil(L.h * k);
      const cctx = canvas.getContext('2d');
      cctx.scale(k, k);
      drawBattleCard(cctx, card, L.w, L.h);
      cards.push({ canvas, me: !!card.me, x: x0 + i * (L.w + L.gap), y, from: ri === 0 ? -1 : 1, delay: (ri * row.length + i) * STAGGER });
    });
  });

  /* Откуда летит камера. В командном режиме — из центра чужой тройки. В битве
     чужого спавна нет, и камера стартует с зеркальной точки: от дальнего
     края карты к игроку, как и в команде. */
  const m = game.map;
  const from = foes.length && !solo
    ? { x: avg(foes, 'x'), y: avg(foes, 'y') }
    : { x: m.pxW - player.x, y: m.pxH - player.y };

  let t = 0;
  return {
    /** Шаг кадра; true — карточки отыграли, пора отдавать мир отсчёту. */
    update(dt) {
      t += dt;
      const a = easeInOut(clamp01((t - 0.25) / (LINEUP - 0.25 - LEAVE)));
      game.cam.shakeX = game.cam.shakeY = 0;
      game.cam.follow(from.x + (player.x - from.x) * a, from.y + (player.y - from.y) * a, m);
      return t >= LINEUP;
    },

    draw(ctx) {
      /* Мир под карточками притушен: они на переднем плане, а пролёт камеры
         должен читаться фоном, а не спорить с ними. */
      const out = clamp01((t - (LINEUP - LEAVE)) / LEAVE);
      ctx.fillStyle = `rgba(6,14,24,${0.45 * (1 - out)})`;
      ctx.fillRect(0, 0, VIEW_W, game.cam.vh);

      for (const c of cards) {
        const e = easeOutBack(clamp01((t - c.delay) / ENTER));
        const dy = (1 - e) * 320 * c.from + out * out * 360 * c.from;
        ctx.save();
        ctx.globalAlpha = clamp01(e * 1.5) * (1 - out);
        ctx.translate(c.x + L.w / 2, c.y + L.h / 2 + dy);
        ctx.transform(1, 0, SKEW, 1, 0, 0);
        ctx.drawImage(c.canvas, -L.w / 2, -L.h / 2, L.w, L.h);
        if (c.me) {
          ctx.beginPath();
          ctx.roundRect(-L.w / 2 - 4, -L.h / 2 - 4, L.w + 8, L.h + 8, 10);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (!solo) {
        const e = easeOutBack(clamp01((t - 0.3) / ENTER));
        ctx.save();
        ctx.globalAlpha = (1 - out);
        ctx.translate(VIEW_W / 2, game.cam.vh / 2);
        ctx.scale(e, e);
        ctx.font = "italic 64px 'Russo One', 'Rubik', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 12;
        ctx.strokeStyle = INK;
        ctx.strokeText('VS', 0, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('VS', 0, 4);
        ctx.restore();
      }
    },
  };
}

const avg = (list, key) => list.reduce((sum, b) => sum + b[key], 0) / list.length;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeInOut = (v) => 0.5 - Math.cos(v * Math.PI) / 2;
function easeOutBack(v) {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2);
}
