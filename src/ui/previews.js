import { rarityOf } from '@as/heroes/rarity.js';
import { makeBrawler } from '@as/entities/brawler.js';
import { drawHero } from '@as/render/hero.js';
import { fitCrop } from '@as/ui/portrait.js';

/* Живые превью бойцов в меню: боец поводит стволом и дышит на месте.
   Все превью крутит один общий кадр (`frame`), а скрытые не рисуются —
   поэтому экранов с бойцами может быть сколько угодно, кадры не множатся. */

export const previews = [];

/* Видно ли превью, узнаём от наблюдателя, а не спрашиваем каждый кадр.
   `offsetParent` в кадре заставлял браузер досчитывать вёрстку всей
   страницы шестьдесят раз в секунду — и в бою тоже, когда меню скрыто
   целиком: на телефоне это заметная доля кадра. Наблюдатель отвечает
   асинхронно и только тогда, когда видимость правда поменялась.
   Помнит он холст, а не превью: главный экран отдаёт тот же холст новому
   бойцу, и повторное наблюдение за ним ответа уже не присылает. */
const shown = new WeakMap();
const seen = typeof IntersectionObserver === 'undefined' ? null
  : new IntersectionObserver((entries) => {
    for (const e of entries) shown.set(e.target, e.isIntersecting);
  });
/* `pose` — для экрана результата, где бойцов в кадре шестеро: `phase` сдвигает
   покачивание, чтобы они не водили стволами хором, а `flip` разворачивает
   соперников лицом к своим. `skin` — id скина (heroes/skins.js): боец
   в меню стоит в том облике, в котором выйдет в бой. */
export function preview(canvas, hero, w, h, crop = 'full', tint = false, pose = {}) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';

  const f = fitCrop(w, h, crop);
  const p = {
    ctx: canvas.getContext('2d'),
    dummy: makeBrawler({ id: -1, hero, x: 0, y: 0, skinId: pose.skin }),
    canvas, w, h, dpr, tint, hero,
    scale: f.scale, cx: f.cx, cy: f.cy,
    phase: pose.phase || 0, flip: !!pose.flip,
  };
  previews.push(p);
  seen?.observe(canvas);
  return p;
}

/* Любимый боец в профиле — такое же живое превью, как на главном экране.
   Страницу собирает lobby.js, а кадр анимации живёт здесь, поэтому превью
   уходит туда крючком. Профиль пересобирается после каждой правки, и старый
   канвас к этому моменту уже вне документа — его и выбрасываем. */
export function profilePreview(canvas, hero, w, h, skin = '') {
  dropDeadPreviews();
  preview(canvas, hero, w, h, 'lobby', false, { skin });
}

/** Превью выброшенных из документа канвасов держать незачем. */
export function dropDeadPreviews() {
  for (let i = previews.length - 1; i >= 0; i--) {
    if (previews[i].canvas.isConnected) continue;
    seen?.unobserve(previews[i].canvas);
    previews.splice(i, 1);
  }
}

/** Один общий кадр на все превью: скрытые не рисуем, кадры не тратим. */
export function frame(ms) {
  requestAnimationFrame(frame);
  // экран ящика закрывает всё меню — живых превью под ним не видно
  if (document.documentElement.dataset.cover) return;
  const t = ms / 1000;
  for (const p of previews) {
    if (seen && !shown.get(p.canvas)) continue;
    const { ctx, dummy } = p;
    const sway = Math.sin(t * 0.8 + p.phase) * 0.85;
    dummy.aim = p.flip ? Math.PI - sway : sway;  // боец поводит стволом
    dummy.facing = Math.cos(dummy.aim) < -0.12 ? -1 : 1;
    dummy.walkT = t * 1.2;                     // и дышит на месте
    ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
    ctx.clearRect(0, 0, p.w, p.h);

    /* Подложка под портрет — сияние в цвете редкости, как и у неподвижного
       портрета в `portrait.js`. Цвет тут должен отвечать на тот же вопрос, что
       и там, иначе живое превью и карточка в сетке спорили бы друг с другом. */
    if (p.tint) {
      const g = ctx.createRadialGradient(p.w / 2, p.h * 0.42, 4, p.w / 2, p.h * 0.5, p.h * 0.8);
      g.addColorStop(0, rarityOf(p.hero).color);
      g.addColorStop(1, 'rgba(8,22,36,.1)');
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, p.w, p.h);
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.scale(p.scale, p.scale);
    drawHero(ctx, dummy, 0, 0, t);
    ctx.restore();
  }
}
