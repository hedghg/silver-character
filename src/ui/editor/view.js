/**
 * Камера редактора. С боевой у неё общего только математика: там обзор
 * фиксирован нарочно и менять его нельзя, здесь наоборот — карту нужно видеть
 * то целиком, то по клеткам.
 *
 * Границы держим мягкими: карту можно оттащить за край экрана, но не дальше
 * чем на треть — иначе легко потерять её и не понять, куда она делась.
 */
const MIN_ZOOM = 0.15, MAX_ZOOM = 2.5;

export class EditView {
  constructor() { this.x = 0; this.y = 0; this.zoom = 1; }

  /** Вписать карту целиком в окно w×h. */
  fit(map, w, h, pad = 40) {
    this.zoom = clampZoom(Math.min((w - pad * 2) / map.pxW, (h - pad * 2) / map.pxH));
    this.x = map.pxW / 2;
    this.y = map.pxH / 2;
  }

  toWorld(px, py, w, h) {
    return { x: (px - w / 2) / this.zoom + this.x, y: (py - h / 2) / this.zoom + this.y };
  }

  toScreen(x, y, w, h) {
    return { x: (x - this.x) * this.zoom + w / 2, y: (y - this.y) * this.zoom + h / 2 };
  }

  /** Клетка под точкой экрана — может оказаться и за пределами карты. */
  cellAt(px, py, map, w, h) {
    const p = this.toWorld(px, py, w, h);
    return { cx: Math.floor(p.x / map.ts), cy: Math.floor(p.y / map.ts) };
  }

  pan(dxPx, dyPx) { this.x -= dxPx / this.zoom; this.y -= dyPx / this.zoom; }

  /** Зум колесом: точка под курсором остаётся на месте — иначе карта уезжает. */
  zoomAt(px, py, k, w, h) {
    const before = this.toWorld(px, py, w, h);
    this.zoom = clampZoom(this.zoom * k);
    const after = this.toWorld(px, py, w, h);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  clampTo(map) {
    const slackX = map.pxW / 3, slackY = map.pxH / 3;
    this.x = Math.max(-slackX, Math.min(map.pxW + slackX, this.x));
    this.y = Math.max(-slackY, Math.min(map.pxH + slackY, this.y));
  }

  /** Прямоугольник мира, попадающий в окно, — его ждут функции отрисовки тайлов. */
  rect(w, h) {
    const hw = w / 2 / this.zoom, hh = h / 2 / this.zoom;
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }

  apply(ctx, w, h) {
    ctx.translate(w / 2, h / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }
}

const clampZoom = (z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
