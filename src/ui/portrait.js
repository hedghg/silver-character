import { makeBrawler } from '@as/entities/brawler.js';
import { drawHero } from '@as/render/hero.js';
import { drawPortraitArt } from '@as/render/portrait-art.js';
import { rarityOf } from '@as/heroes/rarity.js';

/**
 * Отдельный портрет используется только в сетке выбора. Превью и значки
 * журнала используют боевую модель. Оба варианта рисуются кодом.
 *
 * Габариты фигуры в её собственных единицах. Не подобраны, а измерены по всем
 * семи бойцам: ростом `drawHero` делает их одинаковыми, разъезжается только
 * оружие вбок. Рамку кадра держим здесь, чтобы не подгонять на глаз.
 */
export const CROP = {
  /* y0 = -72, а не -66: у Ампера антенна над банданой дотягивается до -67.7
     и упиралась в самый край, теряя кончик. Лишний запас никому не стоит
     щели — `liftHero` в menu.js подтягивает бойца по его настоящей макушке,
     а не по границе кадра. */
  lobby: { x0: -34, y0: -72, x1: 44, y1: 32 },   // запас для головных уборов и движения оружия
  full: { x0: -28, y0: -37.5, x1: 37.5, y1: 27.5 },   // фигура целиком
  portrait: { x0: -20, y0: -37, x1: 20, y1: 1 },      // голова и плечи
};

/** Как вписать фигуру в кадр w×h: масштаб и центр. */
export function fitCrop(w, h, crop) {
  const f = CROP[crop] || CROP.portrait;
  const pad = crop === 'portrait' ? 2 : 6;
  const scale = Math.min((w - pad * 2) / (f.x1 - f.x0), (h - pad * 2) / (f.y1 - f.y0));
  return {
    scale,
    cx: w / 2 - ((f.x0 + f.x1) / 2) * scale,
    cy: h / 2 - ((f.y0 + f.y1) / 2) * scale,
  };
}

/* Где у каждого бойца макушка — считается один раз и запоминается. */
const tops = new Map();

/**
 * Самая высокая точка фигуры в её собственных единицах.
 *
 * Меряется картинкой, а не таблицей: кадр `lobby` резервирует запас над
 * головой по самому высокому из бойцов, но занимают они его по-разному —
 * у Ампера антенна над банданой упирается в самый край, а у Вольта под шапкой
 * полсотни пустых пикселей. Из-за этого любой общий отступ врёт: подогнанный
 * под Вольта наползает на Ампера, подогнанный под Ампера оставляет Вольту
 * щель. Зная макушку каждого, обоих можно поставить на одинаковом расстоянии
 * от карточки.
 *
 * Оружие ходит вверх-вниз вместе с прицелом, поэтому берём самое высокое
 * положение из всего размаха, а не одну позу.
 */
export function heroTop(hero, skin = '') {
  /* Скин меряется отдельно: панама с флажком или абажур выше базовой шапки. */
  const key = hero.id + '|' + skin;
  if (tops.has(key)) return tops.get(key);
  /* Кадр замера должен вмещать фигуру целиком с запасом: обрезанная по краю
     фигура даёт «макушку» на нулевой строке, и замер молча превращается
     в одно и то же число для всех. Ниже это ещё и проверяется. */
  const S = 3;              // мельче — и тонкий ствол теряется между пикселями
  const N = 640;            // ±106 единиц по вертикали — вдвое больше нужного
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  /* `willReadFrequently` — не микрооптимизация, а обещание браузеру: с этого
     канваса пиксели читают, и держать его на видеокарте незачем. Без него
     Chrome на каждый замер пишет в консоль предупреждение, а обратное чтение
     из GPU-буфера как раз и есть самый дорогой способ это сделать. */
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const dummy = makeBrawler({ id: -1, hero, x: 0, y: 0, skinId: skin });

  let top = 0;
  for (const aim of [-0.85, -0.42, 0, 0.42, 0.85]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, N, N);
    ctx.save();
    ctx.translate(N / 2, N / 2);
    ctx.scale(S, S);
    dummy.aim = aim;
    dummy.facing = Math.cos(aim) < -0.12 ? -1 : 1;
    drawHero(ctx, dummy, 0, 0, 0);
    ctx.restore();

    const d = ctx.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) {
      let hit = false;
      for (let x = 0; x < N; x++) {
        if (d[(y * N + x) * 4 + 3] > 24) { hit = true; break; }
      }
      if (!hit) continue;
      /* Достали до верхней строки — значит фигура не поместилась и замер
         бессмыслен. Честнее отказаться, чем вернуть край канваса: вызывающий
         получит запас кадра и просто не станет ничего подтягивать. */
      if (y === 0) { tops.set(key, CROP.lobby.y0); return CROP.lobby.y0; }
      top = Math.min(top, (y - N / 2) / S);
      break;
    }
  }
  tops.set(key, top);
  return top;
}

/**
 * Бюст боевой модели в скине — в той же рамке 160×160, что рисованный
 * портрет (drawPortraitArt), и с тем же низом плеч. Рисованные портреты
 * скинов не знают: у каждого своя композиция, и повторять её на каждый
 * облик — отдельная работа художника. Поэтому там, где портрет должен
 * показать выбранный облик (боевые карточки), стоит боевая модель крупно:
 * по ней облик и узнаётся в бою.
 */
export function drawSkinBust(ctx, hero, skin) {
  const dummy = makeBrawler({ id: -1, hero, x: 0, y: 0, skinId: skin });
  dummy.aim = -0.35;
  dummy.facing = 1;
  const k = 2.35;
  ctx.save();
  ctx.translate(80, 118);
  ctx.scale(k, k);
  drawHero(ctx, dummy, 0, 0, 0);
  ctx.restore();
}

/**
 * Неподвижный портрет: рисуется один раз и больше не трогается. В журнале
 * боёв таких значков бывает под сотню, и держать сотню анимаций ради
 * миниатюры размером с ноготь никакого смысла нет.
 */
export function drawPortrait(canvas, hero, w, h, tint = true) {
  paintPortrait(canvas, hero, w, h, tint, false);
}

/** Журнал не анимируем: это неподвижный снимок настоящего бойца. `skin` —
    облик: так скин показывают там, где рисованный портрет его не знает. */
export function drawBattlePortrait(canvas, hero, w, h, tint = true, skin = '') {
  paintPortrait(canvas, hero, w, h, tint, true, skin);
}

function paintPortrait(canvas, hero, w, h, tint, battle, skin = '') {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (tint) {
    /* Подложка — сияние в цвете редкости, как у референса. Раньше тут стоял
       цвет класса за неимением редкостей; теперь класс подписан плашкой под
       портретом, а заливка отвечает за то, насколько боец сложен. Два разных
       вопроса — два разных цвета, и оба видно одновременно. */
    const g = ctx.createRadialGradient(w / 2, h * 0.42, 4, w / 2, h * 0.5, h * 0.8);
    g.addColorStop(0, rarityOf(hero).color);
    g.addColorStop(1, 'rgba(8,22,36,.1)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  if (battle) {
    const dummy = makeBrawler({ id: -1, hero, x: 0, y: 0, skinId: skin });
    dummy.aim = -0.35;
    dummy.facing = 1;
    const f = fitCrop(w, h, 'lobby');
    ctx.save(); ctx.translate(f.cx, f.cy); ctx.scale(f.scale, f.scale);
    drawHero(ctx, dummy, 0, 0, 0);
    ctx.restore();
    return;
  }

  // Одинаковый масштаб по осям сохраняет лицо и в квадратном значке,
  // и в широкой карточке. Нижний край бюста уходит ровно под плашку имени.
  const scale = Math.min(w / 160, h / 160);
  ctx.save();
  ctx.translate((w - 160 * scale) / 2, h - 160 * scale);
  ctx.scale(scale, scale);
  drawPortraitArt(ctx, hero);
  ctx.restore();
}
