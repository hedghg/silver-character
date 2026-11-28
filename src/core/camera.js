import { clamp } from '@as/core/math.js';

/**
 * Поле зрения у всех одинаковое — ровно VIEW_W × VIEW_H мировых пикселей
 * (25 × 14 тайлов при тайле 48), сколько бы места ни было на экране.
 *
 * Так сделано нарочно. Если подгонять картинку под окно, то широкий монитор
 * начинает видеть больше карты, чем узкий, и это уже не настройка, а
 * преимущество: с ним раньше замечаешь заходящего сбоку. Поэтому кадр
 * фиксирован, а окно только растягивает его целиком — по краям остаются
 * поля, а не лишний обзор.
 *
 * Исключение одно, и оно в сторону меньшего обзора, а не большего. Телефон
 * вытянут сильнее кадра (20:9 против 16:9), и поля по бокам съедали бы
 * пятую часть и без того маленького экрана — бойцы выходили мелкими. На
 * джойстиках кадр поэтому растягивается по ширине, а лишнее сверху и снизу
 * обрезается: ширина обзора та же, высота меньше (`vh`). Преимущества это
 * не даёт никому — только отнимает немного вертикали у самого телефона.
 */
export const VIEW_W = 1200, VIEW_H = 675;

/* Ниже этой высоты обзор не режем: на совсем вытянутом экране бой по
   вертикали сжался бы до щели в десяток тайлов. Дальше — снова поля. */
const MIN_VH = 500;

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    // размер кадра в мире; vh меньше VIEW_H только на вытянутом экране джойстиков
    this.vw = VIEW_W; this.vh = VIEW_H;
    this.zoom = 1;
    this.scale = 1;                       // во сколько раз кадр растянут на экран
    this.ox = 0; this.oy = 0;             // левый верхний угол кадра на экране
    this.screenW = VIEW_W; this.screenH = VIEW_H;
    this.shakeX = 0; this.shakeY = 0;
  }

  /**
   * Окно поменялось — пересчитываем растяжку и поля. `fill` — растянуть
   * по ширине ценой вертикали (см. шапку); ширина обзора не меняется никогда.
   */
  setViewport(w, h, fill = false) {
    this.screenW = w; this.screenH = h;
    this.scale = Math.min(w / VIEW_W, h / (fill ? MIN_VH : VIEW_H));
    this.vh = Math.min(VIEW_H, h / this.scale);
    this.ox = (w - VIEW_W * this.scale) / 2;
    this.oy = (h - this.vh * this.scale) / 2;
  }

  /** Камера строго по центру цели, но не выходит за границы карты. */
  follow(x, y, map) {
    const halfW = this.vw / 2 / this.zoom;
    const halfH = this.vh / 2 / this.zoom;
    this.x = map.pxW <= halfW * 2 ? map.pxW / 2 : clamp(x, halfW, map.pxW - halfW);
    this.y = map.pxH <= halfH * 2 ? map.pxH / 2 : clamp(y, halfH, map.pxH - halfH);
  }

  /** Экранные координаты (мышь) → мировые, через поля и растяжку. */
  toWorld(sx, sy) {
    const vx = (sx - this.ox) / this.scale;
    const vy = (sy - this.oy) / this.scale;
    return {
      x: (vx - this.vw / 2) / this.zoom + this.x,
      y: (vy - this.vh / 2) / this.zoom + this.y,
    };
  }

  /** Внутри уже стоит трансформация кадра, так что считаем в его координатах. */
  apply(ctx) {
    ctx.translate(this.vw / 2 + this.shakeX, this.vh / 2 + this.shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  /** Прямоугольник мира, попадающий на экран — для отсечения отрисовки. */
  viewRect(pad = 80) {
    const hw = this.vw / 2 / this.zoom + pad;
    const hh = this.vh / 2 / this.zoom + pad;
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }
}
