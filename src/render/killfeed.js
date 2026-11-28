import { TH, rr } from '@as/render/theme.js';
import { HUD, hudText, icon } from '@as/render/scorebar.js';
import { labelStyle, labelWidth } from '@as/render/label.js';
import { drawPortraitArt } from '@as/render/portrait-art.js';
import { clamp } from '@as/core/math.js';

/**
 * Лента выбываний в верхнем углу — обычно правом: кто кого выбил.
 *
 * Строки держатся не в мире, а у экрана: цвет рамки — «свой или чужой» —
 * решает зритель, а по сети у каждого клиента он свой. Поэтому строка
 * добавляется из `game.cues.kill` (core/cues.js), и в неё сразу пишется всё,
 * что нужно для рисования: боец к этому времени может уже ожить в другом
 * месте или вовсе выйти из матча, а строка должна показать миг выбывания.
 *
 * Время — настоящее, а не шаги мира: лента — часть экрана, и у клиента по
 * сети шагов своего мира нет.
 */

const MAX_ROWS = 4;       // больше четырёх строк в бою уже не читаются
const LIFE = 6;           // сколько живёт строка, с
const FADE = 0.4;         // и за сколько тает в конце
const ENTER = 0.25;       // выезд слева
const SLIDE = 56;         // откуда выезжает, пикселей кадра

/* Сразу под табло команд. Режим, у которого в углу под табло есть что-то
   ещё (панель Столкновения, «УДЕРЖАНИЕ», щит сейфа), говорит сам, где
   под ним свободно, — `mode.feedTop(side)`. Раньше отступ был один на всех,
   по самому высокому табло, и в командных режимах лента висела с дырой
   в полсотни пикселей над собой. */
const TOP = HUD.top + HUD.icon + 10;
const EDGE = 26;          // как у табло команд (HUD.side) — край в край
/* Вся строка рисуется в своих единицах и уменьшается разом от своего
   верхнего угла: так соотношения портрета, ника и полосы остаются теми,
   что подбирались по референсу, а ленте достаётся меньше экрана. Отступы
   от края и от табло (TOP, EDGE) — в пикселях кадра, их масштаб не трогает. */
const SCALE = 1 / 1.35;
const P = 36;             // сторона портрета
const PAD = 5;            // от края полосы до рамки портрета
const NAME = 13;          // кегль ника
const H = PAD + P + 19;   // высота полосы: портрет и под ним ник — на её фоне, а не на траве
const PITCH = H + 8;      // шаг строк
const SKEW = 8;           // скос полосы, как в референсе
const TAB = 28;           // цветной язычок с черепом слева
const GUN = 34;           // место под значок оружия между бойцами
/* Ячейка бойца одна на всех: лента одной ширины, что бы ни выбыло, и строки
   не пляшут по ширине. Ник до NAME_MAX (15) знаков, но пятнадцать широких
   букв сделали бы ленту в треть экрана ради редкого ника — длинный ник
   сжимается по ширине в ячейку (см. name). */
const SLOT = 100;
const W = TAB + 6 + SLOT + GUN + SLOT + 8;

/* Лента уходит к левому краю, когда под ней враг. В Столкновении
   с противником в правом верхнем углу она закрывала ровно того, в кого
   целишься. Считаются только те, кого зритель видит, — `seenByPlayer`,
   то же правило, что у рисовальщика: иначе лента, шарахнувшаяся влево
   без видимой причины, выдавала бы сидящего в кусте. */
const BODY_UP = 78;       // над точкой бойца ещё ник и полоса здоровья
const BODY_DOWN = 30;
const BODY_SIDE = 40;
/* Назад вправо — не сразу: враг, мечущийся у края ленты, иначе гонял бы
   её туда-сюда каждые полсекунды. */
const STAY = 0.8;
const SWAP = 0.15;        // лента гаснет на старом краю и проявляется на новом

/* Свои синие, чужие красные — как в табло Нокаута. Самого себя не выделяем
   отдельно: в ленте важно «наши или их», а своё имя глаз и так находит. */
const COLORS = {
  ally: { strip: 'rgba(24,58,150,.88)', tab: '#2f8fff', frame: '#39a4ff', back: '#1968aa' },
  foe: { strip: 'rgba(130,24,40,.88)', tab: '#e33646', frame: '#ff3b4e', back: '#a92332' },
  /* Выбыл без убийцы — яд, кольцо, сам себя: полоса нейтральная. */
  none: { strip: 'rgba(28,40,52,.88)', tab: '#6b7c8c' },
};

const nameStyle = labelStyle({
  font: 'bold ' + NAME + 'px ' + TH.font, align: 'center',
  stroke: 'rgba(8,20,30,.85)', width: 4,
});

/**
 * Добавить строку. `killer` — тот, кому засчитано (уже хозяин, а не его
 * компаньон), или null. Старые строки сдвигаются вверх сразу, без анимации:
 * глаз должен смотреть на новую, а не следить за переездом старых.
 */
export function pushKill(game, victim, killer) {
  if (!victim || victim.pet) return;
  const feed = game.killfeed || (game.killfeed = []);
  const who = (b) => ({ hero: b.hero, name: b.name, side: game.alliedToPlayer(b) ? 'ally' : 'foe' });
  feed.push({
    t: now(),
    victim: who(victim),
    killer: killer && killer !== victim ? who(killer) : null,
  });
  if (feed.length > MAX_ROWS) feed.splice(0, feed.length - MAX_ROWS);
}

export function drawKillfeed(ctx, game, w, h) {
  const feed = game.killfeed;
  if (!feed?.length) return;
  const t = now();
  while (feed.length && t - feed[0].t > LIFE) feed.shift();
  if (!feed.length) return;

  const view = sideOf(game, feed, w, h, t);
  const left = view.side === 0;
  const top = game.mode.feedTop?.(view.side) ?? TOP;

  ctx.save();
  /* Слева строка та же, что справа, — убийца слева, жертва справа: читается
     она одинаково. Отражается только край, к которому она прижата, и откуда
     выезжает — от середины экрана к краю. */
  ctx.translate(left ? EDGE : w - EDGE, top);
  ctx.scale(SCALE, SCALE);
  const x = left ? W + SKEW : -SKEW;
  const dir = left ? 1 : -1;
  feed.forEach((row, i) => {
    const age = t - row.t;
    const e = 1 - (1 - clamp(age / ENTER, 0, 1)) ** 3;
    ctx.globalAlpha = view.k * e * clamp((LIFE - age) / FADE, 0, 1);
    drawRow(ctx, row, x + dir * (1 - e) * SLIDE, i * PITCH);
  });
  ctx.restore();
}

/* Какой край занимает лента: 1 — правый, 0 — левый. Состояние экрана,
   а не мира, поэтому живёт рядом с лентой, а не в `game`. */
const views = new WeakMap();

function sideOf(game, feed, w, h, t) {
  let v = views.get(feed);
  if (!v) views.set(feed, v = { side: 1, want: 1, k: 1, clear: 0, t });
  const dt = Math.min(0.1, t - v.t);
  v.t = t;

  const right = covered(game, feed, w, h, 1);
  const left = covered(game, feed, w, h, 0);
  if (right > left) { v.want = 0; v.clear = 0; }
  else if (left > right) v.want = 1;
  else if (!right && (v.clear += dt) >= STAY) v.want = 1;

  /* Перелёт через весь экран глаз принял бы за новую строку — лента просто
     гаснет на одном краю и проявляется на другом. */
  if (v.want !== v.side) {
    v.k -= dt / SWAP;
    if (v.k <= 0) { v.k = 0; v.side = v.want; }
  } else v.k = Math.min(1, v.k + dt / SWAP);
  return v;
}

/* Сколько видимых врагов оказалось бы под лентой у этого края. */
function covered(game, feed, w, h, side) {
  const cam = game.cam;
  if (!cam) return 0;
  const top = game.mode.feedTop?.(side) ?? TOP;
  const bottom = top + ((feed.length - 1) * PITCH + H + 4) * SCALE;
  const width = (W + SKEW * 2) * SCALE;
  const x0 = side ? w - EDGE - width : EDGE, x1 = x0 + width;
  let n = 0;
  for (const b of game.brawlers) {
    if (!b.alive || game.alliedToPlayer(b) || !game.seenByPlayer(b)) continue;
    const sx = (b.x - cam.x) * cam.zoom + w / 2;
    const sy = (b.y - cam.y) * cam.zoom + h / 2;
    if (sx + BODY_SIDE < x0 || sx - BODY_SIDE > x1) continue;
    if (sy + BODY_DOWN < top || sy - BODY_UP > bottom) continue;
    n++;
  }
  return n;
}

/* Строка справа налево: жертва у правого края, левее оружие, ещё левее
   убийца и язычок. `xr` — правый край, `y` — верх полосы. */
function drawRow(ctx, row, xr, y) {
  const { victim, killer } = row;
  const pal = COLORS[killer ? killer.side : 'none'];
  const xl = xr - W;

  /* Тень — та же полоса, сдвинутая вниз: объём без shadowBlur, который на
     телефоне дорог. */
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  band(ctx, xl, xr, y + 4, H);
  ctx.fillStyle = pal.strip;
  band(ctx, xl, xr, y, H);
  ctx.fillStyle = pal.tab;
  band(ctx, xl, xl + TAB, y, H);
  icon(ctx, 'death', xl + TAB / 2 - SKEW / 2 - 11, y + H / 2 - 11, 22);

  const x = xl + TAB + 6;
  if (killer) fighter(ctx, killer, x + SLOT / 2, y, false);
  icon(ctx, killer ? 'takedown' : 'death', x + SLOT + (GUN - 30) / 2, y + PAD + P / 2 - 15, 30);
  fighter(ctx, victim, x + SLOT + GUN + SLOT / 2, y, true);
}

/* Параллелограмм полосы: правый край наклонён вперёд. */
function band(ctx, x0, x1, y, h) {
  ctx.beginPath();
  ctx.moveTo(x0, y); ctx.lineTo(x1 + SKEW, y); ctx.lineTo(x1, y + h); ctx.lineTo(x0 - SKEW, y + h);
  ctx.closePath(); ctx.fill();
}

function fighter(ctx, who, cx, top, dead) {
  const x = cx - P / 2, y = top + PAD;
  const c = COLORS[who.side];
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  rr(ctx, x - 2, y + 1, P + 6, P + 5, 6); ctx.fill();
  ctx.fillStyle = c.frame;
  rr(ctx, x - 3, y - 3, P + 6, P + 6, 6); ctx.fill();
  ctx.fillStyle = c.back;
  ctx.fillRect(x, y, P, P);
  ctx.drawImage(bust(who.hero), x, y, P, P);
  if (dead) {
    /* Череп на углу — чей портрет выбыл; без него при двух синих рамках
       не понять, кто кого. */
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + P - 1, y + 5, 9, 0, Math.PI * 2); ctx.fill();
    icon(ctx, 'death', x + P - 9, y - 3, 16);
  }
  name(ctx, who, cx, y + P + 15);
}

function name(ctx, who, cx, y) {
  if (who.k == null) who.k = Math.min(1, (SLOT - 4) / labelWidth(who.name, nameStyle));
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(who.k, 1);
  ctx.textAlign = 'center';
  hudText(ctx, who.name, 0, 0, NAME);
  ctx.restore();
}

/* Рисованный портрет — десяток контуров с обводками; четыре строки по два
   портрета каждый кадр на телефоне заметны. Бюст героя печётся один раз:
   рисунок от облика и от строки не зависит. */
const busts = new Map();
const BUST_PX = 96;       // запас по резкости: портрет 40 пикселей кадра на большом экране

function bust(hero) {
  let cv = busts.get(hero.id);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = BUST_PX;
  const c = cv.getContext('2d');
  /* Та же рамка, что в табло Нокаута: бюст чуть крупнее ячейки, лишние
     поля уходят под край — лицо читается и в сорока пикселях. */
  const k = BUST_PX * 1.25 / 160;
  c.translate(-BUST_PX / 8, -BUST_PX / 16);
  c.scale(k, k);
  drawPortraitArt(c, hero);
  busts.set(hero.id, cv);
  return cv;
}

const now = () => performance.now() / 1000;
