/**
 * Слой касаний над боем. Сам ничего не решает и не рисует: переводит пальцы
 * в координаты кадра и отдаёт их `TouchPad` (`core/touch.js`), а джойстики
 * рисует HUD (`render/touchpad.js`) — вместе с остальным кадром, чтобы они
 * масштабировались и сглаживались так же.
 *
 * Слой накрывает всё окно, а не только кадр 1200×675: у телефона экран
 * шире кадра, и по бокам остаются поля — ровно там, где лежат большие
 * пальцы. Касание в поле слева ведёт бойца, справа — стреляет. Лежит слой
 * под кнопкой пинов (`ui/pindock.js`): облачко остаётся нажимаемым.
 *
 * Пальцы разводятся по `pointerId`: палец принадлежит джойстику, на котором
 * начался, до своего `pointerup`. Мышь идёт тем же путём — за компьютером
 * раскладку можно проверить без телефона.
 */
export function makeTouchLayer(pad) {
  const layer = document.createElement('div');
  layer.className = 'touch-layer';
  layer.hidden = true;
  document.body.appendChild(layer);

  let cam = null;
  const toFrame = (e) => ({
    x: (e.clientX - cam.ox) / cam.scale,
    y: (e.clientY - cam.oy) / cam.scale,
  });

  /* preventDefault на pointerdown глушит и эмулированные события мыши:
     без него касание долетало бы ещё и до холста как клик — лишний выстрел. */
  layer.addEventListener('pointerdown', (e) => {
    if (!cam) return;
    e.preventDefault();
    const f = toFrame(e);
    if (!pad.down(e.pointerId, f.x, f.y)) return;
    try { layer.setPointerCapture(e.pointerId); } catch { /* палец уже ушёл */ }
  });
  layer.addEventListener('pointermove', (e) => {
    if (!cam) return;
    const f = toFrame(e);
    pad.move(e.pointerId, f.x, f.y);
  });
  layer.addEventListener('pointerup', (e) => {
    if (!cam) return;
    const f = toFrame(e);
    pad.up(e.pointerId, f.x, f.y);
  });
  layer.addEventListener('pointercancel', (e) => pad.cancel(e.pointerId));
  layer.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** Раз в кадр: показать или спрятать; камера нужна для пересчёта касаний в кадр. */
    sync({ visible, cam: c }) {
      cam = c;
      pad.setFrame(cam.vh);
      if (!visible) {
        if (!layer.hidden) { layer.hidden = true; pad.reset(); }
        return;
      }
      layer.hidden = false;
    },
  };
}
