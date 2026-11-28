import { getHero } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { boxType } from '@as/progression/boxes.js';
import { drawBox, skullMark, hexA, boxLook } from '@as/ui/boxart.js';
import { ICONS } from '@as/ui/icons.js';
import { drawPortrait } from '@as/ui/portrait.js';
import { drawStarBadge } from '@as/ui/starbadge.js';
import { starPowerOf, starText } from '@as/progression/starpowers.js';
import { Sfx } from '@as/core/audio.js';

/**
 * Экран открытия ящика. Один канвас на весь кадр 1200×675, как бой: анимация
 * тут — это частицы, лучи и пружины, и собирать её из DOM-узлов с CSS-анимациями
 * значило бы бороться за каждый кадр. Кнопка в конце — настоящая кнопка поверх
 * канваса: её должно быть можно нажать с клавиатуры.
 *
 * Шаги, как в жанре:
 *   1. ящик падает на экран и ждёт;
 *   2. несколько нажатий — с каждым он подпрыгивает, трясётся и светится сильнее;
 *   3. крышка слетает со вспышкой;
 *   4. награды выпадают по одной, нажатие — следующая;
 *   4½. боец, если выпал, — всегда последним и не сразу: сначала тёмная
 *      карточка с вопросом, потом по ней проступает цвет редкости и силуэт,
 *      и только по нажатию она переворачивается; звёздная сила — так же,
 *      только в золоте, а после переворота значок отъезжает влево и справа
 *      раскрывается рамка с описанием;
 *   5. итог: всё выпавшее одной строкой.
 *
 * Содержимое экран получает готовым (`loot`) и ничего не начисляет сам:
 * настоящее открытие к этому моменту уже записано в профиль, а пробное
 * не записывается вовсе. Поэтому пропустить анимацию (Escape) безопасно —
 * кроме ящика с бойцом: его досматривают до конца (см. `skip`).
 */

const W = 1200;
const H = 675;
const INK = '#0b1a26';
const FONT = '"Russo One", "Rubik", sans-serif';

const GROUND = 530;                          // где стоит ящик
const BOX_SCALE = { small: 2.6, big: 2.35, mega: 1.9 };
const ITEM_Y = 330;                          // центр выпавшей награды
const COUNT_END = 0.85;                      // к этому времени счётчик досчитал

/* Тайна перед бойцом, в секундах от её начала. Сначала из темноты
   поднимается огонёк и становится карточкой (ORB_END), потом по свечению
   карточки проступает цвет редкости (HINT_*) и силуэт (SHAPE_*). Намёк
   даётся по частям и до конца не договаривается: цвет говорит «насколько
   редкий», силуэт — «кто-то вроде», а имя — только после нажатия.
   Нажимать можно с READY, и ни тайну, ни раскрытие не пропустить и не
   ускорить: вся пауза и есть награда, а касание, оставшееся от прошлой
   награды, иначе пролетало бы её целиком. */
const ORB_END = 0.9;
const HINT_START = 1.1;
const HINT_END = 2.3;
const SHAPE_START = 1.7;
const SHAPE_END = 2.8;
const READY = 1.8;
const FLIP = 0.32;                           // переворот карточки после нажатия
const REVEAL_END = FLIP + 0.6;               // к этому времени влетели имя и редкость
const MYSTERY_INK = '#0a0f26';

/* Звёздная сила. Перед ней — та же тайна, что перед бойцом, только
   свет золотой, а силуэт — звезда. После переворота значок стоит в
   центре, потом отъезжает влево (BADGE_X), и справа раскрывается рамка
   с описанием (PANEL). Дальше — не раньше STAR_READY: что сила делает,
   и есть награда, а касание, оставшееся от переворота, иначе проскочило
   бы описание непрочитанным. */
const STAR_COLOR = '#ffd23f';
const SLIDE_START = FLIP + 0.55;
const SLIDE_TIME = 0.45;
const PANEL_START = SLIDE_START + 0.2;
const PANEL_TIME = 0.4;
const STAR_READY = PANEL_START + PANEL_TIME + 0.5;
const BADGE_X = 330;
const PANEL = { x: 510, y: ITEM_Y - 140, w: 590, h: 280 };
const PANEL_TEXT = 24;       // кегль описания; длинное ужимается до PANEL_TEXT_MIN
const PANEL_TEXT_MIN = 18;

/* Награда с тайной перед собой: боец и звёздная сила. */
const special = (item) => item?.type === 'hero' || item?.type === 'star';
const mysteryColor = (item) => (item.type === 'star' ? STAR_COLOR : rarityOf(getHero(item.hero)).color);
const silKey = (item) => (item.type === 'star' ? `star:${item.hero}:${item.id}` : item.hero);

let active = null;

/**
 * Открыть ящик. `preview` — пробное открытие: награды те же на вид, но в конце
 * честно подписано, что ничего не начислено. `onClose` зовётся после кнопки.
 * `bare` — без ящика: экран начинается сразу с переворота первой награды
 * (покупка бойца, см. `revealHero`).
 */
export function openBox({ kind, loot, preview = false, onClose, bare = false }) {
  if (active) return;
  const stage = document.getElementById('stage');
  const section = document.createElement('section');
  section.className = 'screen box-screen';
  section.tabIndex = -1;
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-label', bare ? 'НОВЫЙ БОЕЦ' : boxTitle(kind, loot));

  const canvas = document.createElement('canvas');
  canvas.className = 'box-canvas';
  const actions = document.createElement('div');
  actions.className = 'box-actions';
  actions.hidden = true;
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'btn btn--gold';
  done.textContent = 'ОТЛИЧНО';
  actions.appendChild(done);
  section.append(canvas, actions);
  stage.appendChild(section);
  /* Пока ящик открыт, меню под ним не видно, но его фон и живое превью
     бойца рисовались каждый кадр — на телефоне вдвое больше работы, чем
     у самого ящика. Метка на документе их останавливает (ui/bg.js,
     ui/previews.js). */
  document.documentElement.dataset.cover = '1';

  const run = makeRun(kind, loot, preview, canvas);
  /* Мимо setState: тот начал бы с тайны и её звука, а тут кто лежит —
     известно, и карточка переворачивается сразу. */
  if (bare) { run.state = 'item'; reveal(run); }
  /* Клавиши слушаем у окна, а не у экрана: открывший ящик слой (выбор
     пробного ящика) после закрытия возвращает фокус своей кнопке, и слушатель
     на самом экране Escape бы уже не услышал. Пока экран открыт, клавиши —
     его, дальше их не пускаем. */
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); skip(run); return; }
    if ((e.key === ' ' || e.key === 'Enter') && run.state !== 'summary') {
      e.preventDefault();
      e.stopImmediatePropagation();
      tap(run);
    }
  };
  const close = () => {
    cancelAnimationFrame(run.raf);
    removeEventListener('resize', run.resize);
    removeEventListener('keydown', onKey, true);
    section.remove();
    delete document.documentElement.dataset.cover;
    active = null;
    onClose?.();
  };
  done.onclick = () => { Sfx.tap(); close(); };
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(run); });
  addEventListener('keydown', onKey, true);
  run.onSummary = () => { actions.hidden = false; done.focus(); };

  addEventListener('resize', run.resize);
  run.resize();
  /* Фокус переносится после текущего обработчика: слой выбора ещё успеет
     вернуть его своей кнопке, и тогда кнопка «В бой» под экраном ловила бы Enter. */
  setTimeout(() => section.focus(), 0);
  active = run;

  let last = performance.now();
  const frame = (ms) => {
    run.raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    step(run, dt);
    draw(run);
  };
  run.raf = requestAnimationFrame(frame);
}

/**
 * Открыть несколько содержимых подряд — от меньшего ящика к большему,
 * как их отдаёт награда. `onClose` зовётся один раз, после последнего.
 */
export function openBoxes(loots, onClose) {
  /* Несколько ящиков одного вида открываются подряд, каждый своим экраном,
     а в заголовке — который он по счёту: «ЯЩИК 3/10». */
  const total = new Map();
  for (const loot of loots) total.set(loot.kind, (total.get(loot.kind) || 0) + 1);
  const seen = new Map();
  const queue = loots.map((loot) => {
    const n = (seen.get(loot.kind) || 0) + 1;
    seen.set(loot.kind, n);
    return total.get(loot.kind) > 1 ? { ...loot, series: [n, total.get(loot.kind)] } : loot;
  });
  const next = ([first, ...rest]) => {
    if (!first) { onClose?.(); return; }
    openBox({ kind: first.kind, loot: first, onClose: () => next(rest) });
  };
  next(queue);
}

/**
 * Купленный боец — тем же переворотом карточки, что и выпавший из ящика,
 * только без ящика: его не выиграли, а выбрали, и бить по ящику, в котором
 * заранее известно, кто лежит, было бы пустым ритуалом. А сам переворот
 * с фанфарой остаётся: покупка за сотни гемов — событие, а не строчка.
 */
export function revealHero(heroId, onClose) {
  openBox({ kind: 'mega', loot: { kind: 'mega', gift: true, items: [{ type: 'hero', hero: heroId }] }, bare: true, onClose });
}

function boxTitle(kind, loot) {
  const name = boxType(kind).name;
  return loot?.series ? `${name} ${loot.series[0]}/${loot.series[1]}` : name;
}

/* ---------- состояние ---------- */

function makeRun(kind, loot, preview, canvas) {
  /* Боец — всегда последним. Розыгрыш уже кладёт его в конец, но экран
     на это не полагается: вся пауза перед ним имеет смысл, только если
     после неё больше ничего не выпадает. Подарок из почты (`gift`) —
     исключение: там боец и есть весь подарок, а после него идут его же
     звёздные силы, и показать их раньше — назвать бойца до переворота. */
  if (!loot.gift) loot = { ...loot, items: [...loot.items.filter((it) => it.type !== 'hero'), ...loot.items.filter((it) => it.type === 'hero')] };
  const run = {
    kind, loot, preview, canvas,
    ctx: canvas.getContext('2d'),
    k: 1,
    type: boxType(kind),
    state: 'drop', t: 0, time: 0,
    taps: 0, kick: 0, kickV: 0, shake: 0, glow: 0,
    item: 0, counted: false, lastShown: -1,
    revealed: false, mote: 0,
    particles: [],
    portraits: new Map(),
    silhouettes: new Map(),
    layers: null,
    starText: new Map(),
    raf: 0,
  };
  run.resize = () => {
    const ui = parseFloat(getComputedStyle(document.getElementById('stage')).getPropertyValue('--ui-scale')) || 1;
    run.k = Math.min(coarse() ? TOUCH_K : 2.5, (devicePixelRatio || 1) * ui);
    canvas.width = Math.round(W * run.k);
    canvas.height = Math.round(H * run.k);
    run.layers = makeLayers(run.k);
    textK = run.k;
    textCache.clear();
    /* Смена размера стирает холст — рисуем сразу, а не в следующем кадре:
       иначе на кадр проглядывает то, что под ним. */
    draw(run);
  };
  /* Портреты рисуются один раз заранее: бюст бойца — самая дорогая картинка
     на экране, а в итоге их стоит до пяти штук каждый кадр. */
  for (const item of loot.items) {
    if (!item.hero || run.portraits.has(item.hero)) continue;
    const cv = document.createElement('canvas');
    drawPortrait(cv, getHero(item.hero), 220, 220, false);
    run.portraits.set(item.hero, cv);
    if (item.type === 'hero') run.silhouettes.set(item.hero, silhouette(cv));
  }
  /* У звёздной силы тайна та же, что у бойца, только силуэт — её звезда. */
  for (const item of loot.items) {
    if (item.type !== 'star' || run.silhouettes.has(silKey(item))) continue;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 220;
    const c = cv.getContext('2d');
    c.translate(110, 110);
    c.scale(1.6, 1.6);
    c.translate(-60, -60);
    drawStarBadge(c, starPowerOf(getHero(item.hero), item.id)?.icon);
    run.silhouettes.set(silKey(item), silhouette(cv));
  }
  return run;
}

function setState(run, state) {
  run.state = state;
  run.t = 0;
  if (state === 'idle' && !run.landed) { run.landed = true; Sfx.boxLand(); }
  if (state === 'burst') {
    Sfx.boxBurst();
    burst(run, 70);
  }
  if (state === 'item') {
    run.counted = false;
    run.lastShown = -1;
    const item = run.loot.items[run.item];
    if (special(item)) {
      /* Бойца и звёздную силу не показывают сразу: сначала тайна, и никаких
         конфетти — праздник начинается с переворота карточки (`reveal`). */
      run.revealed = false;
      run.mote = 0;
      Sfx.boxMystery();
      return;
    }
    if (item.type === 'coins' || item.type === 'gems') Sfx.boxCoins(); else Sfx.boxPower();
    sparks(run, 600, ITEM_Y, 24, '#fff6b0');
  }
  if (state === 'summary') {
    Sfx.cheer();
    run.onSummary?.();
  }
}

/** Нажатие: удар по ящику, «дальше» на награде, досчитать счётчик. */
function tap(run) {
  Sfx.unlock();
  // пока ящик падает, нажатие только торопит посадку, но ударом не считается
  if (run.state === 'drop') { if (run.t > 0.45) setState(run, 'idle'); return; }
  if (run.state === 'idle') {
    run.taps += 1;
    const k = run.taps / run.type.taps;
    run.kickV = 9;                // пружина: ящик подпрыгивает и сплющивается
    run.shake = 1;
    run.glow = 0.25 + k * 0.6;
    Sfx.boxTap(k);
    sparks(run, 600, GROUND - boxTop(run.kind) * 0.55, 10 + run.taps * 6, boxLook(run.kind).light);
    if (run.taps >= run.type.taps) setState(run, 'burst');
    return;
  }
  if (run.state === 'item') {
    const cur = run.loot.items[run.item];
    if (special(cur) && !run.revealed) {
      // тайну не торопим: до READY нажатие ничего не делает
      if (run.t < READY) return;
      reveal(run);
      return;
    }
    /* И раскрытие досматривается целиком: у бойца — пока не влетели имя
       и редкость, у силы — пока не раскрылась рамка с описанием. */
    if (cur.type === 'hero') {
      if (run.t < REVEAL_END) return;
    } else if (cur.type === 'star') {
      if (run.t < STAR_READY) return;
    } else if (run.t < COUNT_END) { run.t = COUNT_END; return; }
    run.item += 1;
    if (run.item < run.loot.items.length) setState(run, 'item');
    else setState(run, 'summary');
  }
}

/** Карточка переворачивается: вспышка, фанфара и конфетти цветом редкости
 *  (у звёздной силы — золотом). */
function reveal(run) {
  const color = mysteryColor(run.loot.items[run.item]);
  run.revealed = true;
  run.t = 0;
  run.shake = 1;
  Sfx.boxHero();
  burst(run, 110, ITEM_Y);
  sparks(run, 600, ITEM_Y, 50, color);
  sparks(run, 600, ITEM_Y, 30, '#ffffff');
}

/** Escape — сразу к итогу: награды уже известны, смотреть их по одной не обязательно. */
function skip(run) {
  if (run.state === 'summary') return;
  /* Ящик с бойцом или звёздной силой не пропускается: это редкость, ради
     которой ящик и открывают, и проскочить её одним Escape — значит так
     её и не увидеть. */
  if (run.loot.items.some(special)) return;
  run.particles.length = 0;
  setState(run, 'summary');
}

function step(run, dt) {
  run.t += dt;
  run.time += dt;

  // пружина удара: скорость гасится, значение тянется к нулю
  run.kickV += -run.kick * 160 * dt;
  run.kickV *= Math.exp(-9 * dt);
  run.kick += run.kickV * dt;
  run.shake = Math.max(0, run.shake - dt * 3.2);

  if (run.state === 'drop' && run.t >= 0.7 && !run.landed) {
    run.landed = true;
    run.kickV = 6;
    Sfx.boxLand();
    sparks(run, 600, GROUND, 14, '#cfe8ff');
  }
  if (run.state === 'drop' && run.t >= 0.95) setState(run, 'idle');
  if (run.state === 'burst' && run.t >= 0.85) setState(run, run.loot.items.length ? 'item' : 'summary');

  // пылинки тайны: поднимаются снизу, по мере намёка — цветом редкости
  const current = run.state === 'item' ? run.loot.items[run.item] : null;
  if (special(current) && !run.revealed) {
    run.mote += dt * (6 + run.t * 10);
    const color = mysteryColor(current);
    while (run.mote >= 1) {
      run.mote -= 1;
      const tinted = Math.random() < hintK(run.t);
      run.particles.push({
        kind: 'spark', x: 600 + (Math.random() - 0.5) * 520, y: H + 10,
        vx: (Math.random() - 0.5) * 30, vy: -(160 + Math.random() * 220), g: -40, drag: 0.4,
        life: 1.6 + Math.random(), max: 2.6, size: 2 + Math.random() * 3,
        color: tinted ? color : '#dfe8ff', rot: 0, vr: 0,
      });
    }
  }

  if (run.state === 'item' && run.loot.items[run.item].amount) {
    const item = run.loot.items[run.item];
    const shown = Math.round(item.amount * countK(run.t));
    if (shown !== run.lastShown && run.t > 0.2 && run.t < COUNT_END) Sfx.boxTick();
    run.lastShown = shown;
  }

  for (let i = run.particles.length - 1; i >= 0; i--) {
    const p = run.particles[i];
    p.life -= dt;
    if (p.life <= 0) { run.particles.splice(i, 1); continue; }
    p.vy += (p.g ?? 900) * dt;
    p.vx *= Math.exp(-(p.drag ?? 1.5) * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
}

/* ---------- частицы ---------- */

function sparks(run, x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 180 + Math.random() * 420;
    run.particles.push({
      kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 500, drag: 3,
      life: 0.35 + Math.random() * 0.35, max: 0.7, size: 3 + Math.random() * 4, color, rot: 0, vr: 0,
    });
  }
}

const CONFETTI = ['#ffd23f', '#ff5ea8', '#54d2ff', '#7dff8a', '#ffffff', '#b58cff'];

function burst(run, n, y = GROUND - boxTop(run.kind) * 0.6) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    const v = 400 + Math.random() * 700;
    run.particles.push({
      kind: i % 3 ? 'confetti' : 'star', x: 600, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 700, drag: 1.2,
      life: 1 + Math.random() * 0.9, max: 1.9, size: 7 + Math.random() * 7,
      color: CONFETTI[i % CONFETTI.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
    });
  }
}

/* ---------- кадр ---------- */

function draw(run) {
  const { ctx, k } = run;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  drawBackground(run);

  if (run.state === 'burst' || run.state === 'item' || run.state === 'summary') {
    /* Центр лучей один на все шаги: при переходе к итогу он сдвигался
       на 30 пикселей, и вращение выглядело как начатое заново. */
    drawRays(ctx, 600, ITEM_Y, run.time, run.state === 'burst' ? Math.min(1, run.t * 2) : 1);
  }
  if (run.state === 'drop' || run.state === 'idle' || run.state === 'burst') drawBoxStage(run);
  const mystery = run.state === 'item' && special(run.loot.items[run.item]) && !run.revealed;
  if (mystery) drawMystery(run);
  else if (run.state === 'item') drawItem(run);
  if (run.state === 'summary') drawSummary(run);

  drawParticles(ctx, run.particles);

  // переворот: белая вспышка гаснет, пока карточка разворачивается лицом
  if (run.state === 'item' && run.revealed && run.t < 0.5) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * (1 - run.t / 0.5)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // вспышка открытия поверх всего
  if (run.state === 'burst' && run.t < 0.4) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - run.t / 0.4)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/** Синий фон с плывущим узором из черепов — как у меню, но плотнее. */
function drawBackground(run) {
  const { ctx, layers } = run;
  ctx.drawImage(layers.sky, 0, 0, W, H);
  /* Остаток от деления берётся по каждой оси отдельно: общий `off` с
     `off * 0.6` по вертикали при сбросе прыгал на полплитки, и узор
     раз в двенадцать секунд дёргался, будто анимация началась заново. */
  const drift = run.time * 14;
  ctx.drawImage(layers.skulls, -(drift % TILE), -((drift * 0.6) % TILE), W + TILE, H + TILE);
}

const TILE = 170;

/* Фон и узор рисуются один раз на размер холста, а в кадре только
   копируются. Раньше каждый кадр шли градиент и заливка узором на весь
   экран — на телефоне с холстом в три мегапикселя это и был рваный кадр. */
function makeLayers(k) {
  const layer = (w, h, paint) => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
    const c = cv.getContext('2d');
    c.scale(k, k);
    paint(c);
    return cv;
  };
  const sky = layer(W, H, (c) => {
    const g = c.createRadialGradient(600, 320, 60, 600, 340, 760);
    g.addColorStop(0, '#3f82f5');
    g.addColorStop(0.55, '#2356cf');
    g.addColorStop(1, '#16328f');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  });
  const skulls = layer(W + TILE, H + TILE, (c) => {
    c.fillStyle = makePattern(c);
    c.fillRect(0, 0, W + TILE, H + TILE);
  });
  return { sky, skulls };
}

function makePattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = TILE;
  tile.height = TILE;
  const t = tile.getContext('2d');
  const color = 'rgba(10, 28, 110, .32)';
  for (const [x, y] of [[TILE * 0.25, TILE * 0.25], [TILE * 0.75, TILE * 0.75]]) {
    t.beginPath();
    t.arc(x, y, 34, 0, Math.PI * 2);
    t.lineWidth = 7;
    t.strokeStyle = color;
    t.stroke();
    skullMark(t, x, y - 2, 18, color, color);
    // глаза и нос вырезаются насквозь: череп на узоре — прорезь, как на крышке
    t.globalCompositeOperation = 'destination-out';
    skullMark(t, x, y - 2, 18, 'rgba(0,0,0,0)', '#000');
    t.globalCompositeOperation = 'source-over';
  }
  return ctx.createPattern(tile, 'repeat');
}

function drawRays(ctx, x, y, time, alpha, color = '#bfe0ff') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.25);
  ctx.globalAlpha = 0.16 * alpha;
  ctx.fillStyle = color;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 900, a, a + Math.PI / n * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const boxTop = (kind) => {
  const L = boxLook(kind);
  return (L.body + L.lid) * (BOX_SCALE[kind] || 2.4);
};

function drawBoxStage(run) {
  const { ctx } = run;
  const s = BOX_SCALE[run.kind] || 2.4;
  let y = GROUND;
  if (run.state === 'drop') y = -300 + (GROUND + 300) * bounce(Math.min(1, run.t / 0.7));
  // покачивание в ожидании: ящик живой и ждёт удара
  const bob = run.state === 'idle' ? Math.sin(run.time * 3) * 4 : 0;
  const dx = run.shake * Math.sin(run.time * 70) * 10;
  const lid = run.state === 'burst' ? Math.min(1, run.t / 0.5) : 0;
  const glow = run.state === 'burst' ? 1 : run.glow;
  drawBox(ctx, run.kind, 600 + dx, y + bob, s, { lid, glow, squash: run.kick * 0.1 });

  if (run.state === 'burst') return;
  const appear = run.state === 'drop' ? Math.max(0, (run.t - 0.4) / 0.4) : 1;
  ctx.globalAlpha = Math.min(1, appear);
  outlined(ctx, boxTitle(run.kind, run.loot), 600, 122, 46, '#ffffff');
  // деления: сколько ударов осталось
  const total = run.type.taps;
  for (let i = 0; i < total; i++) {
    const x = 600 + (i - (total - 1) / 2) * 30;
    ctx.beginPath();
    ctx.arc(x, 168, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < run.taps ? '#ffd23f' : 'rgba(10, 26, 60, .55)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  if (run.state === 'idle') {
    ctx.globalAlpha = 0.65 + Math.sin(run.time * 5) * 0.35;
    outlined(ctx, 'НАЖМИ, ЧТОБЫ ОТКРЫТЬ', 600, 622, 26, '#ffffff');
  }
  ctx.globalAlpha = 1;
}

/** Одна выпавшая награда: картинка вылетает из центра, счётчик досчитывает. */
function drawItem(run) {
  const { ctx } = run;
  const item = run.loot.items[run.item];
  const fly = Math.min(1, run.t / 0.38);
  const scale = backOut(fly);
  const y = ITEM_Y + (1 - easeOut(fly)) * 220;

  const isCoins = item.type === 'coins';
  const isGems = item.type === 'gems';
  const isHero = item.type === 'hero';
  const hero = isCoins || isGems ? null : getHero(item.hero);

  if (isGems) {
    drawGemsItem(run, item, y, scale);
    return;
  }

  if (isHero) {
    drawHeroReveal(run, item, hero);
    return;
  }
  if (item.type === 'star') {
    drawStarReveal(run, item, hero);
    return;
  }

  const titleAlpha = Math.min(1, run.t / 0.25);
  ctx.globalAlpha = titleAlpha;
  outlined(ctx, isCoins ? 'МОНЕТЫ' : hero.name, 600, 104, 50, '#ffffff');
  if (!isCoins) outlined(ctx, 'ОЧКИ СИЛЫ', 600, 146, 24, '#ffb8e0');
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(600, y);
  ctx.scale(scale, scale);
  if (isCoins) drawCoinPile(ctx, item.amount);
  else drawPowerCard(ctx, run.portraits.get(item.hero), hero);
  ctx.restore();

  twinkles(ctx, run.time, 600, ITEM_Y);

  const shown = Math.round(item.amount * countK(run.t));
  outlined(ctx, (isCoins ? 'x ' : '+ ') + shown, 600, 586, 64, '#ffffff', 'center', true);
  drawLeft(run);
}

/** Гемы: редкая находка, поэтому крупно и с лучами, но со счётчиком, как монеты. */
function drawGemsItem(run, item, y, scale) {
  const { ctx } = run;
  ctx.globalAlpha = Math.min(1, run.t / 0.25);
  outlined(ctx, 'ГЕМЫ', 600, 104, 50, '#7dff8c');
  ctx.globalAlpha = 1;
  drawRays(ctx, 600, ITEM_Y, run.time * 1.4, 0.6, '#7dff8c');
  ctx.save();
  ctx.translate(600, y);
  ctx.scale(scale * 2.2, scale * 2.2);
  ctx.translate(-50, -50);
  ICONS.gems(ctx);
  ctx.restore();
  twinkles(ctx, run.time, 600, ITEM_Y);
  outlined(ctx, 'x ' + Math.round(item.amount * countK(run.t)), 600, 586, 64, '#ffffff', 'center', true);
  drawLeft(run);
}

/**
 * Звёздная сила после тайны. Карточка переворачивается значком, как у
 * бойца; значок постоит в центре и отъедет влево, а справа раскроется
 * рамка: как сила называется и что делает. Сила — не монеты: по одной
 * картинке не понять, что именно ты получил.
 */
function drawStarReveal(run, item, hero) {
  const { ctx, t } = run;
  const sp = starPowerOf(hero, item.id);
  drawRays(ctx, 600, ITEM_Y, run.time * 1.6, 1, STAR_COLOR);

  const half = FLIP / 2;
  const face = t >= half;
  const sx = face ? easeOut(Math.min(1, (t - half) / half)) : 1 - t / half;
  const pop = face ? 1 + 0.12 * Math.max(0, 1 - (t - half) / 0.4) : 1;
  const slide = smooth((t - SLIDE_START) / SLIDE_TIME);
  const bx = 600 + (BADGE_X - 600) * slide;
  const shrink = 1 - 0.18 * slide;       // отъехав, значок уступает место рамке
  ctx.save();
  ctx.translate(bx + Math.sin(run.time * 60) * run.shake * 8, ITEM_Y);
  ctx.scale(Math.max(0.02, sx) * pop * shrink, pop * shrink);
  if (face) {
    ctx.rotate(Math.sin(run.time * 2) * 0.04);
    ctx.scale(2.3, 2.3);
    ctx.translate(-60, -60);
    drawStarBadge(ctx, sp?.icon);
  } else {
    drawMysteryCard(ctx, run.silhouettes.get(silKey(item)), STAR_COLOR, 1, 1, run.time);
  }
  ctx.restore();
  twinkles(ctx, run.time, bx, ITEM_Y);

  // надпись влетает после переворота, как имя бойца
  const title = backOut(Math.min(1, Math.max(0, (t - FLIP) / 0.3)));
  if (title > 0) {
    ctx.save();
    ctx.translate(600, 120);
    ctx.scale(title, title);
    outlined(ctx, 'ЗВЁЗДНАЯ СИЛА!', 0, -30, 34, STAR_COLOR);
    outlined(ctx, hero.name, 0, 26, 58, '#ffffff');
    ctx.restore();
  }
  // имя силы под значком — пока нет рамки; с рамкой оно переезжает в неё
  const nameA = Math.min(1, Math.max(0, (t - FLIP - 0.2) / 0.25)) * (1 - slide);
  if (nameA > 0) {
    ctx.globalAlpha = nameA;
    outlined(ctx, sp?.name || '', 600, 586, 56, '#ffffff');
    ctx.globalAlpha = 1;
  }
  const open = smooth((t - PANEL_START) / PANEL_TIME);
  if (open > 0) drawStarPanel(run, item, hero, sp, open);

  if (t >= STAR_READY) {
    ctx.globalAlpha = (0.65 + Math.sin(run.time * 5) * 0.35) * smooth((t - STAR_READY) / 0.3);
    outlined(ctx, 'НАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ', 600, 610, 26, '#ffffff');
    ctx.globalAlpha = 1;
  }
  drawLeft(run);
}

/** Рамка с описанием силы: раскрывается от значка вправо, текст проступает следом. */
function drawStarPanel(run, item, hero, sp, open) {
  const { ctx } = run;
  const { x, y, w, h } = PANEL;
  const pw = Math.max(26, w * open);
  roundRect(ctx, x, y, pw, h, 18);
  ctx.fillStyle = 'rgba(8, 18, 58, .88)';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  roundRect(ctx, x + 7, y + 7, pw - 14, h - 14, 12);
  ctx.lineWidth = 3;
  ctx.strokeStyle = hexA(STAR_COLOR, 0.85);
  ctx.stroke();

  const a = smooth((open - 0.55) / 0.45);
  if (a <= 0) return;
  ctx.globalAlpha = a;
  outlined(ctx, sp?.name || '', x + 30, y + 60, 38, STAR_COLOR, 'left');
  const text = starLines(run, item, hero, sp, w - 60);
  ctx.font = `400 ${text.size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let ly = y + 104 + text.size * 0.4;
  for (const line of text.lines) {
    let lx = x + 30;
    for (const word of line) {
      // числа — золотом: как на экране бойца, их ищут глазами первыми
      ctx.fillStyle = word.num ? STAR_COLOR : '#e6efff';
      ctx.fillText(word.text, lx, ly);
      lx += word.w;
    }
    ly += text.size * 1.35;
  }
  ctx.globalAlpha = 1;
}

/**
 * Описание силы, разложенное по строкам под ширину рамки, с числами из
 * баланса (starText). Считается один раз на силу: мерить слова каждый
 * кадр незачем. Не влезло в рамку — кегль меньше, но не мельче
 * PANEL_TEXT_MIN.
 */
function starLines(run, item, hero, sp, maxW) {
  const key = silKey(item);
  if (run.starText.has(key)) return run.starText.get(key);
  const words = [];
  for (const part of sp ? starText(sp, hero.stats) : []) {
    for (const bit of part.text.split(/(\s+)/)) if (bit) words.push({ text: bit, num: part.num });
  }
  const room = Math.floor((PANEL.h - 104 - 22) / 1.35);
  let out = null;
  for (let size = PANEL_TEXT; size >= PANEL_TEXT_MIN; size -= 2) {
    run.ctx.font = `400 ${size}px ${FONT}`;
    const lines = [[]];
    let lw = 0;
    for (const word of words) {
      const space = !word.text.trim();
      const wd = run.ctx.measureText(word.text).width;
      if (space && !lines.at(-1).length) continue;
      if (!space && lw + wd > maxW && lines.at(-1).length) {
        const last = lines.at(-1);
        if (!last.at(-1).text.trim()) last.pop();
        lines.push([]);
        lw = 0;
      }
      lines.at(-1).push({ ...word, w: wd });
      lw += wd;
    }
    out = { size, lines };
    if (lines.length * size <= room) break;
  }
  run.starText.set(key, out);
  return out;
}

/* ---------- боец: тайна и переворот ---------- */

const hintK = (t) => smooth((t - HINT_START) / (HINT_END - HINT_START));
const shapeK = (t) => smooth((t - SHAPE_START) / (SHAPE_END - SHAPE_START));

/**
 * Тайна. Экран темнеет, из-под кадра поднимается огонёк, раскрывается
 * в карточку рубашкой вверх, и по ней постепенно проступает намёк. Кадр
 * нарочно тихий: ни имени, ни плашки редкости, ни конфетти — только свет.
 */
function drawMystery(run) {
  const { ctx, t } = run;
  const item = run.loot.items[run.item];
  const color = mysteryColor(item);
  const hint = hintK(t);

  // темнота наползает на лучи и узор, но не до черноты: экран тот же
  ctx.fillStyle = `rgba(4, 8, 30, ${0.72 * smooth(t / 0.5)})`;
  ctx.fillRect(0, 0, W, H);

  // столб света за карточкой: белый, потом цвета редкости
  const pillar = smooth((t - 0.3) / 0.8);
  for (const [c, a] of [['#cfdcff', 1 - hint], [color, hint]]) {
    if (a <= 0.01) continue;
    const g = ctx.createLinearGradient(420, 0, 780, 0);
    g.addColorStop(0, hexA(c, 0));
    g.addColorStop(0.5, hexA(c, 0.28 * pillar * a));
    g.addColorStop(1, hexA(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(420, 0, 360, H);
  }
  if (hint > 0) drawRays(ctx, 600, ITEM_Y, run.time * 2.2, 0.9 * hint, color);

  if (t < ORB_END) {
    // огонёк поднимается снизу и растёт
    const k = easeOut(t / ORB_END);
    const oy = H + 40 - (H + 40 - ITEM_Y) * k;
    const r = 10 + 40 * k;
    const g = ctx.createRadialGradient(600, oy, 0, 600, oy, r * 3);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(200,220,255,.6)');
    g.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(600, oy, r * 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // карточка раскрывается из огонька, потом дышит и дрожит всё сильнее
    const open = backOut(Math.min(1, (t - ORB_END) / 0.35));
    const tremble = Math.min(1, t / 3) * 3;
    const dx = Math.sin(run.time * 47) * tremble;
    const dy = Math.cos(run.time * 39) * tremble + Math.sin(run.time * 2.4) * 6;
    ctx.save();
    ctx.translate(600 + dx, ITEM_Y + dy);
    ctx.scale(open, open);
    drawMysteryCard(ctx, run.silhouettes.get(silKey(item)), color, hint, shapeK(t), run.time);
    ctx.restore();
  }

  // вспышка в миг, когда огонёк стал карточкой
  if (t >= ORB_END && t < ORB_END + 0.25) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * (1 - (t - ORB_END) / 0.25)})`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.globalAlpha = smooth((t - 0.4) / 0.6);
  const got = item.type === 'star' ? 'ТЕБЕ ВЫПАЛА…' : 'ТЕБЕ ВЫПАЛ…';
  outlined(ctx, hint > 0.5 ? got : 'ЧТО-ТО ОСОБЕННОЕ…', 600, 110, 40, '#ffffff');
  ctx.globalAlpha = 1;
  if (t >= READY) {
    ctx.globalAlpha = (0.65 + Math.sin(run.time * 5) * 0.35) * smooth((t - READY) / 0.3);
    outlined(ctx, 'НАЖМИ, ЧТОБЫ УЗНАТЬ', 600, 610, 28, '#ffffff');
    ctx.globalAlpha = 1;
  }
}

/**
 * Карточка рубашкой вверх: тёмная, с вопросом. `hint` 0..1 — насколько
 * проступил цвет редкости по кромке и свечению, `shape` 0..1 — силуэт.
 * Вопрос тает, пока проступает силуэт, но не исчезает целиком: кто это,
 * силуэт только подсказывает.
 */
function drawMysteryCard(ctx, sil, color, hint, shape, time) {
  const w = 250;
  const h = 250;
  const pulse = 0.5 + Math.sin(time * 4) * 0.5;

  /* Ореол: белый уступает место цвету редкости. Белый вдвое тусклее: пока
     намёка нет, он не должен разбавлять темноту до серого. */
  for (const [c, a] of [['#dfe8ff', 0.5 * (1 - hint)], [color, hint]]) {
    if (a <= 0.01) continue;
    const g = ctx.createRadialGradient(0, 0, 60, 0, 0, 260 + pulse * 30);
    g.addColorStop(0, hexA(c, 0.55 * a));
    g.addColorStop(1, hexA(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-320, -320, 640, 640);
  }

  ctx.save();
  roundRect(ctx, -w / 2, -h / 2, w, h, 22);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, '#26306a');
  g.addColorStop(1, MYSTERY_INK);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // изнутри карточка подсвечена снизу цветом намёка
  const inner = ctx.createRadialGradient(0, h / 2, 10, 0, h / 2, h);
  inner.addColorStop(0, hexA(color, 0.55 * hint));
  inner.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = inner;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (sil && shape > 0) {
    ctx.globalAlpha = shape;
    ctx.drawImage(sil, -110, -h / 2 + 10, 220, 220);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  roundRect(ctx, -w / 2, -h / 2, w, h, 22);
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  roundRect(ctx, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = hint > 0 ? hexA(color, 0.4 + 0.6 * hint * pulse) : 'rgba(223, 232, 255, .5)';
  ctx.stroke();

  ctx.globalAlpha = 1 - shape * 0.7;
  outlined(ctx, '?', 0, 44, 130, '#ffffff');
  ctx.globalAlpha = 1;
}

/**
 * Переворот и сам боец. Карточка сжимается по ширине рубашкой, разжимается
 * лицом — тогда же вспышка и фанфара (`reveal`). Имя и редкость влетают уже
 * после переворота: их узнают последними, как и положено.
 */
function drawHeroReveal(run, item, hero) {
  const { ctx, t } = run;
  const rarity = rarityOf(hero);

  // лучи цвета редкости поверх обычных, быстрее — праздник
  drawRays(ctx, 600, ITEM_Y, run.time * 1.6, 1, rarity.color);

  const half = FLIP / 2;
  const face = t >= half;
  const sx = face ? easeOut(Math.min(1, (t - half) / half)) : 1 - t / half;
  const pop = face ? 1 + 0.12 * Math.max(0, 1 - (t - half) / 0.4) : 1;
  const shake = run.shake * 8;
  ctx.save();
  ctx.translate(600 + Math.sin(run.time * 60) * shake, ITEM_Y);
  ctx.scale(Math.max(0.02, sx) * pop, pop);
  if (face) drawPowerCard(ctx, run.portraits.get(item.hero), hero, false);
  else drawMysteryCard(ctx, run.silhouettes.get(item.hero), rarity.color, 1, 1, run.time);
  ctx.restore();

  twinkles(ctx, run.time, 600, ITEM_Y);

  // надписи влетают сверху и снизу по очереди
  const title = backOut(Math.min(1, Math.max(0, (t - FLIP) / 0.3)));
  if (title > 0) {
    ctx.save();
    ctx.translate(600, 120);
    ctx.scale(title, title);
    outlined(ctx, item.fresh === false ? 'БОЕЦ НА МАКСИМУМЕ!' : 'НОВЫЙ БОЕЦ!', 0, -30, 34, '#ffd23f');
    outlined(ctx, hero.name, 0, 26, 58, '#ffffff');
    ctx.restore();
  }
  const tag = backOut(Math.min(1, Math.max(0, (t - FLIP - 0.25) / 0.3)));
  if (tag > 0) {
    ctx.save();
    ctx.translate(600, 575);
    ctx.scale(tag, tag);
    outlined(ctx, rarity.name.toUpperCase(), 0, 0, 46, rarity.color);
    // боец из подарка приходит прокачанным — это важнее класса, его видно и в карточке
    outlined(ctx, item.level ? `СИЛА ${item.level} · МАКСИМУМ` : hero.cls, 0, 42, 24, item.level ? '#ffb8e0' : '#dbe9ff');
    ctx.restore();
  }
}

/** Силуэт портрета: те же пиксели, залитые почти чёрным. */
function silhouette(portrait) {
  const cv = document.createElement('canvas');
  cv.width = portrait.width;
  cv.height = portrait.height;
  const c = cv.getContext('2d');
  c.drawImage(portrait, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#05081a';
  c.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

/**
 * «ОСТАЛОСЬ: n» в углу. Если следующим выпадет боец или звёздная сила, счётчик светится
 * розовым и пульсирует — первый намёк ещё до тайны. Карточка остаётся
 * красной, лишь сдвигается в розовый: узнаваемый счётчик, который вдруг ожил,
 * заметнее, чем другой счётчик. Свет не цвета редкости: намекнуть надо на то,
 * что будет что-то особенное, а не на то, что.
 */
function drawLeft(run) {
  const { ctx } = run;
  const left = run.loot.items.length - run.item - 1;
  const hero = special(run.loot.items[run.item + 1]);
  const pulse = hero ? 0.5 + Math.sin(run.time * 6) * 0.5 : 0;

  ctx.textAlign = 'right';
  outlined(ctx, 'ОСТАЛОСЬ:', 1082, 650, 22, '#ffffff', 'right');

  if (hero) {
    /* Ореол позади карточки. Свет складывается (`lighter`), а не ложится
       поверх: на синем фоне обычная полупрозрачная заливка читалась как
       мутное пятно, а не как свечение. У нижнего края кадра половина
       ореола обрезана, поэтому он крупнее, чем казался бы нужным. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(1120, 641, 8, 1120, 641, 90 + pulse * 25);
    g.addColorStop(0, `rgba(255, 80, 130, ${0.8 + pulse * 0.2})`);
    g.addColorStop(0.45, `rgba(255, 50, 110, ${0.35 + pulse * 0.2})`);
    g.addColorStop(1, 'rgba(255, 50, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(1000, 520, 200, 155);
    // короткие лучи медленно крутятся вокруг карточки
    ctx.translate(1120, 641);
    ctx.rotate(run.time * 0.9);
    ctx.fillStyle = `rgba(255, 170, 210, ${0.25 + pulse * 0.25})`;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-5, 30);
      ctx.lineTo(0, 62 + pulse * 12);
      ctx.lineTo(5, 30);
      ctx.fill();
    }
    ctx.restore();
  }

  const s = hero ? 1 + pulse * 0.08 : 1;
  ctx.save();
  ctx.translate(1120, 641);
  ctx.scale(s, s);
  roundRect(ctx, -26, -23, 52, 46, 8);
  if (hero) {
    // тот же красный, только сдвинутый в розовый и светлее сверху
    const fill = ctx.createLinearGradient(0, -23, 0, 23);
    fill.addColorStop(0, '#ff5a8c');
    fill.addColorStop(1, '#e8305e');
    ctx.fillStyle = fill;
  } else {
    ctx.fillStyle = '#e63946';
  }
  /* Без shadowBlur: размытие тени — самое дорогое, что умеет холст, и на
     телефоне оно одно съедало заметную долю кадра. Свечение даёт ореол
     позади (`lighter`) — его и хватает. */
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  outlined(ctx, String(left), 0, 10, 28, '#ffffff');
  ctx.restore();
}

/** Итог: строка плиток, каждая выскакивает по очереди. */
function drawSummary(run) {
  const { ctx } = run;
  const items = run.loot.items;
  outlined(ctx, 'ТЫ ПОЛУЧИЛ:', 600, 172, 44, '#8ff4ff');

  const tw = 146;
  const th = 176;
  const gap = 18;
  /* Сложенные ящики дают до восьми плиток — это шире кадра. Тогда весь ряд
     сжимается целиком, а не переносится: итог должен читаться одной строкой. */
  const full = items.length * tw + (items.length - 1) * gap;
  const fit = Math.min(1, 1120 / full);
  const total = full;
  items.forEach((item, i) => {
    const k = Math.max(0, Math.min(1, (run.t - 0.1 - i * 0.09) / 0.3));
    if (k <= 0) return;
    const cx = 600 + (-total / 2 + tw / 2 + i * (tw + gap)) * fit;
    ctx.save();
    ctx.translate(cx, 330);
    ctx.scale(backOut(k) * fit, backOut(k) * fit);
    if (item.type === 'coins') coinTile(ctx, tw, th, item.amount);
    else if (item.type === 'gems') gemsTile(ctx, tw, th, item.amount);
    else if (item.type === 'hero') heroTile(ctx, tw, th, item, run.portraits.get(item.hero));
    else if (item.type === 'star') starTile(ctx, tw, th, item);
    else powerTile(ctx, tw, th, item, run.portraits.get(item.hero));
    ctx.restore();
  });

  if (run.preview) {
    ctx.globalAlpha = Math.min(1, run.t / 0.5);
    outlined(ctx, 'ПРОБНОЕ ОТКРЫТИЕ · НАГРАДЫ НЕ НАЧИСЛЕНЫ', 600, 500, 20, '#ffd23f');
    ctx.globalAlpha = 1;
  }
}

/* ---------- картинки наград ---------- */

/** Горка монет: чем больше выпало, тем больше столбиков. */
function drawCoinPile(ctx, amount) {
  const stacks = [
    [-96, 44, 5], [-40, 8, 9], [34, 20, 7], [98, 36, 8], [-4, 70, 4], [150, 70, 3], [-150, 76, 3],
  ].slice(0, amount < 60 ? 4 : amount < 200 ? 5 : 7);
  ctx.fillStyle = 'rgba(0, 10, 50, .3)';
  ctx.beginPath();
  ctx.ellipse(0, 96, 200, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  stacks.sort((a, b) => a[1] - b[1]);
  for (const [x, y, n] of stacks) {
    for (let i = 0; i < n; i++) flatCoin(ctx, x, y - i * 15, 34);
  }
  // монета стоймя спереди — как на гербе
  ctx.save();
  ctx.translate(-70, 40);
  ctx.scale(1.05, 1.05);
  ctx.translate(-50, -50);
  ICONS.coin(ctx);
  ctx.restore();
}

function flatCoin(ctx, x, y, r) {
  const t = r * 0.42;
  ctx.beginPath();
  ctx.ellipse(x, y + t, r, r * 0.42, 0, 0, Math.PI);
  ctx.lineTo(x - r, y);
  ctx.ellipse(x, y, r, r * 0.42, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fillStyle = '#e8871c';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffc23c';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.66, r * 0.26, 0, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#d68a14';
  ctx.stroke();
}

/** Портрет бойца в рамке цвета редкости и крупная молния поверх угла.
 *  Для нового бойца молнии нет: выпал он сам, а не очки к нему. */
function drawPowerCard(ctx, portrait, hero, bolt = true) {
  const w = 250;
  const h = 250;
  ctx.save();
  ctx.rotate(-0.04);
  roundRect(ctx, -w / 2, -h / 2, w, h, 22);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, hexA(rarityOf(hero).color, 1));
  g.addColorStop(1, '#1b2f6e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  roundRect(ctx, -w / 2, -h / 2, w, h, 22);
  ctx.clip();
  if (portrait) ctx.drawImage(portrait, -110, -h / 2 + 10, 220, 220);
  ctx.restore();
  roundRect(ctx, -w / 2, -h / 2, w, h, 22);
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
  if (!bolt) return;
  ctx.save();
  ctx.translate(w / 2 - 34, h / 2 - 30);
  ctx.scale(1.1, 1.1);
  ctx.translate(-50, -50);
  ICONS.power(ctx);
  ctx.restore();
}

function coinTile(ctx, w, h, amount) {
  tileFrame(ctx, w, h, '#ffcf45', '#f29a1b');
  ctx.save();
  ctx.translate(-42, -h / 2 + 18);
  ctx.scale(0.84, 0.84);
  ICONS.coin(ctx);
  ctx.restore();
  outlined(ctx, String(amount), 0, h / 2 - 22, 32, '#ffffff');
}

function gemsTile(ctx, w, h, amount) {
  tileFrame(ctx, w, h, '#7dff8c', '#1f9e46');
  ctx.save();
  ctx.translate(-42, -h / 2 + 18);
  ctx.scale(0.84, 0.84);
  ICONS.gems(ctx);
  ctx.restore();
  outlined(ctx, String(amount), 0, h / 2 - 22, 32, '#ffffff');
}

function powerTile(ctx, w, h, item, portrait) {
  const hero = getHero(item.hero);
  tileFrame(ctx, w, h, hexA(rarityOf(hero).color, 1), '#223a86');
  ctx.save();
  roundRect(ctx, -w / 2, -h / 2, w, h, 12);
  ctx.clip();
  if (portrait) ctx.drawImage(portrait, -w / 2 - 4, -h / 2 - 6, w + 8, w + 8);
  ctx.restore();
  // фиолетовая лента снизу с углом вниз, как у вымпела
  const by = h / 2 - 50;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 6, by);
  ctx.lineTo(w / 2 + 6, by);
  ctx.lineTo(w / 2 + 6, by + 42);
  ctx.lineTo(0, by + 60);
  ctx.lineTo(-w / 2 - 6, by + 42);
  ctx.closePath();
  ctx.fillStyle = '#7b35c9';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.save();
  ctx.translate(-36, by + 21);
  ctx.scale(0.36, 0.36);
  ctx.translate(-50, -50);
  ICONS.power(ctx);
  ctx.restore();
  outlined(ctx, String(item.amount), 18, by + 33, 30, '#ffffff');
  outlined(ctx, hero.name, 0, h / 2 + 40, 16, '#dbe9ff');
}

/** Плитка нового бойца: портрет на всю плитку и лента «НОВЫЙ» цветом редкости. */
function heroTile(ctx, w, h, item, portrait) {
  const hero = getHero(item.hero);
  const color = rarityOf(hero).color;
  tileFrame(ctx, w, h, hexA(color, 1), '#223a86');
  ctx.save();
  roundRect(ctx, -w / 2, -h / 2, w, h, 12);
  ctx.clip();
  if (portrait) ctx.drawImage(portrait, -w / 2 - 4, -h / 2 - 6, w + 8, w + 8);
  ctx.restore();
  const by = h / 2 - 50;
  roundRect(ctx, -w / 2 - 6, by, w + 12, 42, 8);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  outlined(ctx, item.level ? `СИЛА ${item.level}` : 'НОВЫЙ', 0, by + 31, 24, '#ffffff');
  outlined(ctx, hero.name, 0, h / 2 + 40, 16, '#dbe9ff');
}

function starTile(ctx, w, h, item) {
  const hero = getHero(item.hero);
  const sp = starPowerOf(hero, item.id);
  tileFrame(ctx, w, h, '#ffcf45', '#b0501a');
  ctx.save();
  ctx.translate(0, -18);
  ctx.scale(1.05, 1.05);
  ctx.translate(-60, -60);
  drawStarBadge(ctx, sp?.icon);
  ctx.restore();
  /* Название ужимается под плитку: «НА ЧЕТЫРЕ ЛАПЫ» шире неё, и две
     силы рядом в итоге (подарок из почты) налезали друг на друга. */
  const name = sp?.name || '';
  ctx.font = `400 17px ${FONT}`;
  const size = Math.min(17, (17 * (w - 14)) / Math.max(1, ctx.measureText(name).width));
  outlined(ctx, name, 0, h / 2 - 20, size, '#ffffff');
  outlined(ctx, hero.name, 0, h / 2 + 40, 16, '#dbe9ff');
}

function tileFrame(ctx, w, h, a, b) {
  roundRect(ctx, -w / 2, -h / 2, w, h, 12);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#f4f8ff';
  ctx.stroke();
}

/** Четырёхлучевые искры вокруг награды, мерцают вразнобой. */
function twinkles(ctx, time, cx, cy) {
  const spots = [[-190, -80, 0], [175, -110, 1.3], [210, 40, 2.1], [-150, 90, 3.4], [80, -170, 4.6]];
  ctx.fillStyle = '#ffffff';
  for (const [dx, dy, ph] of spots) {
    const a = Math.max(0, Math.sin(time * 3 + ph));
    const r = 12 * a;
    if (r < 1) continue;
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy - r);
    ctx.quadraticCurveTo(cx + dx, cy + dy, cx + dx + r, cy + dy);
    ctx.quadraticCurveTo(cx + dx, cy + dy, cx + dx, cy + dy + r);
    ctx.quadraticCurveTo(cx + dx, cy + dy, cx + dx - r, cy + dy);
    ctx.quadraticCurveTo(cx + dx, cy + dy, cx + dx, cy + dy - r);
    ctx.fill();
  }
}

function drawParticles(ctx, list) {
  for (const p of list) {
    const a = Math.min(1, p.life / (p.max * 0.4));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === 'confetti') {
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? p.size * 0.45 : p.size;
        const ang = (i / 10) * Math.PI * 2;
        ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* ---------- мелочи ---------- */

/**
 * Текст с тёмным контуром и тенью — так пишет вся мета-игра.
 *
 * Обводку текста холст не кэширует: strokeText каждый кадр заново строит
 * и растеризует контур каждой буквы, и полдюжины надписей на экране ящика
 * стоили на телефоне дороже всего остального кадра. Поэтому надпись
 * рисуется один раз в свою картинку и дальше только копируется. `live` —
 * счётчик, меняющийся каждый кадр: ему картинка не поможет, их было бы
 * по одной на каждое число.
 */
function outlined(ctx, text, x, y, size, color, align = 'center', live = false) {
  if (live || !fontReady()) { outlineText(ctx, text, x, y, size, color, align); return; }
  const key = `${size}|${color}|${align}|${text}`;
  let sp = textCache.get(key);
  if (!sp) {
    if (textCache.size > TEXT_CACHE) textCache.clear();
    sp = textSprite(text, size, color, align);
    textCache.set(key, sp);
  }
  ctx.drawImage(sp.cv, x - sp.ox, y - sp.oy, sp.w, sp.h);
}

const TEXT_CACHE = 200;
const textCache = new Map();
let textK = 1;               // резкость картинок надписей — та же, что у холста
let measurer = null;

// шрифт ещё не пришёл — картинку не запекаем, иначе в ней навсегда останется запасной
const fontReady = () => !document.fonts || document.fonts.status === 'loaded';

function textSprite(text, size, color, align) {
  measurer ||= document.createElement('canvas').getContext('2d');
  measurer.font = `400 ${size}px ${FONT}`;
  const m = measurer.measureText(text);
  const pad = Math.ceil(Math.max(4, size * 0.2) / 2 + 2);
  const asc = Math.ceil(m.actualBoundingBoxAscent || size * 0.8);
  const desc = Math.ceil((m.actualBoundingBoxDescent || size * 0.2) + size * 0.1);
  const tw = Math.ceil(m.width);
  const w = tw + pad * 2;
  const h = asc + desc + pad * 2;
  const ox = pad + (align === 'center' ? tw / 2 : align === 'right' ? tw : 0);
  const oy = pad + asc;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * textK);
  cv.height = Math.ceil(h * textK);
  const c = cv.getContext('2d');
  c.scale(textK, textK);
  outlineText(c, text, ox, oy, size, color, align);
  return { cv, w, h, ox, oy };
}

function outlineText(ctx, text, x, y, size, color, align) {
  ctx.font = `400 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size * 0.2);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y + size * 0.1);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const easeOut = (k) => 1 - (1 - k) ** 3;

/* Телефон: холст ящика не резче полутора — при плотности 3 он выходил
   в три с лишним мегапикселя, и каждый кадр заливался заново целиком. На
   экране в ладонь разница в резкости не видна, а в плавности — видна. */
const TOUCH_K = 1.5;
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Плавная ступенька 0..1 с ограничением: для проступающих намёков. */
const smooth = (k) => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};

function backOut(k) {
  const c = 1.9;
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
}

function bounce(k) {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
  return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
}

/** Доля досчитанного: счётчик начинает после вылета и тормозит к концу. */
const countK = (t) => easeOut(Math.max(0, Math.min(1, (t - 0.2) / (COUNT_END - 0.2))));
