import { TH, rr, circ, ink } from '@as/render/theme.js';
import { clamp, lerp, TAU } from '@as/core/math.js';
import { drawGroundCached, drawWalls, drawBushesCached, drawCrateBars } from '@as/render/tiles.js';
import { drawHero, drawHeroBars, drawPinBubble, warmHeroSprites } from '@as/render/hero.js';
import { drawPet } from '@as/render/pet.js';
import { gemShape, TEAMS } from '@as/modes/gemgrab.js';
import { drawBotOverlay } from '@as/render/botdebug.js';
import { mark, PART } from '@as/core/frameprof.js';
import { drawBullets, drawBeams, drawBeamWindups, drawChains, drawSweeps, drawWaves, drawDiscs, drawOrbs, drawFloorCheckers, drawFlyingCheckers } from '@as/render/shots.js';
import { drawZones, drawZoneFx } from '@as/render/zones.js';
import { drawAim } from '@as/render/aim.js';
import { HEAD_UP, HIT_R, superUsable } from '@as/entities/brawler.js';
import { T } from '@as/world/tilemap.js';

/* Кадр мира — это порядок слоёв: что под чем лежит и что поверх бойцов.
   Здесь он и живёт, вместе с самими бойцами и тем, что стоит под ними.
   Как выглядит каждая атака — shots.js, зоны — zones.js, прицел — aim.js. */

/* Правила видимости меняются мгновенно, чтобы кусты оставались честными для
   стрельбы и ботов, но силуэт растворяется за несколько кадров. WeakMap держит
   это чисто рисовальным состоянием и не засоряет сущность игровой логикой. */
const revealFx = new WeakMap();
const REVEAL_FADE = 7;

/* Боец в кусте рисуется поверх листвы, но полупрозрачным: видно, что он
   спрятан, и видно, где он. Раньше куст закрывал бойца, а вокруг каждого
   видимого вырезались круги просвета — у своих они накладывались друг на
   друга и читались как странные кольца. Переход тоже плавный, иначе шаг
   через край куста мигал бы. */
const IN_BUSH_ALPHA = 0.55;
const bushFx = new WeakMap();

/* Выключатели слоёв для теста скорости (ui/bench.js): он прогоняет один и
   тот же бой, убирая по слою, и по разнице видно, какой слой даёт рывки.
   В обычной игре всё выключено — то есть всё рисуется. */
export const renderSkip = { heroes: false, overlay: false };

export function drawWorld(ctx, game, alpha, t, debug = false) {
  const cam = game.cam;
  const view = cam.viewRect();

  ctx.save();
  cam.apply(ctx);

  drawGroundCached(ctx, game.map, view, t);
  if (game.mode.drawFloor) game.mode.drawFloor(ctx, t);   // шахта режима — по земле
  mark(PART.GROUND);
  // полноценные полоски ящиков — там, где ящики и есть цель: в столкновении
  const crateBars = !!game.mode.ffa;
  drawWalls(ctx, game.map, view, { crateBars });
  if (game.mode.drawObjects) game.mode.drawObjects(ctx, t);
  mark(PART.WALLS);
  drawZones(ctx, game, t);
  drawFloorCheckers(ctx, game);
  drawPickups(ctx, game, alpha, t);
  drawGems(ctx, game, alpha, t);
  game.fx.drawUnder(ctx);   // следы рывка — под бойцами
  mark(PART.FIELD);

  /* Кусты — под бойцами и снарядами. Прятать они должны только того, кого
     игрок не видит, а такого рендер не рисует вовсе (revealOpacity ниже);
     видимого же куст закрывать не вправе. Прицел и снаряды — тоже поверх
     листвы: выстрел, пролетевший за кустом, пропадал из виду, а увернуться
     от невидимой пули нельзя. Под бойцами они остаются. Просвет — одно
     окошко вокруг того, чьими глазами смотрим. */
  const eye = game.spectator || game.player;
  drawBushesCached(ctx, game.map, view, eye?.alive ? eyePos(game, eye, alpha) : null);
  mark(PART.BUSHES);
  drawAim(ctx, game);
  drawBullets(ctx, game, alpha);
  drawBeams(ctx, game);
  drawSweeps(ctx, game);
  drawChains(ctx, game);
  drawWaves(ctx, game, t);
  drawDiscs(ctx, game, alpha);
  drawFlyingCheckers(ctx, game, alpha);
  mark(PART.FIELD);

  // компаньоны — в общем ряду: кто ниже на экране, тот и стоит впереди
  const alive = game.targets().filter((b) => b.alive).sort((a, b) => a.y - b.y);
  const pos = new Map();
  /* В прыжке боец рисуется поднятым над землёй, а всё, что должно стоять на
     земле (тень, кольцо команды, место посадки), берёт `ground`. */
  for (const b of alive) {
    const own = game.net?.place(b);   // свой боец в сетевом бою ходит сам (net/client.js)
    const gx = own ? own.x : lerp(b.px, b.x, alpha), gy = own ? own.y : lerp(b.py, b.y, alpha);
    const h = b.jump ? lerp(b.jump.ph, b.jump.h, own ? game.net.tickAlpha : alpha) : 0;
    pos.set(b, { x: gx, y: gy - h, ground: gy, h });
  }

  /* Кого игрок вообще видит. Спрятавшийся в кустах враг быстро растворяется
     целиком — вместе с полоской и кольцами. Само правило берётся то же самое,
     по которому решают боты (ai/perception.js), так что короткий переход
     меняет лишь картинку, но не даёт прицелу или ИИ лишних сведений. */
  const shown = [];
  for (const b of alive) {
    const opacity = revealOpacity(game, b, t);
    if (opacity > 0.01) shown.push({ b, opacity });
  }

  // атласы всех бойцов — заранее, а не когда враг впервые зайдёт в кадр
  warmHeroSprites(ctx, game.brawlers, (view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2);
  for (const s of shown) s.opacity *= bushAlpha(game, s.b, pos.get(s.b), t);
  for (const { b, opacity } of shown) {
    if (renderSkip.heroes) break;
    const p = pos.get(b);
    if (b.jump) drawJumpLanding(ctx, b, p, t, opacity);
    else drawGroundMark(ctx, game, b, p.x, p.y, t, opacity);
    if (b.pet) drawPet(ctx, b, p.x, p.y, t, opacity);
    else drawHero(ctx, b, p.x, p.y, t, opacity, true);
    if (b.invulT > 0) drawShield(ctx, b, p.x, p.y, t, opacity);
    if ((b.castT > 0 && b.castArmor) || b.guardT > 0) drawCastArmor(ctx, b, p.x, p.y, t, opacity);
  }

  mark(PART.HEROES);
  if (crateBars) drawCrateBars(ctx, game.map, view);
  if (game.mode.drawBars) game.mode.drawBars(ctx, t);   // полоски целей режима — под бойцовыми

  for (const { b, opacity } of shown) {
    if (renderSkip.overlay) break;
    const p = pos.get(b);
    drawHeroBars(ctx, b, p.x, p.y, opacity);
  }
  // пины — отдельным проходом, чтобы облачко не пряталось под полоской соседа
  for (const { b, opacity } of shown) {
    if (renderSkip.overlay) break;
    const p = pos.get(b);
    drawPinBubble(ctx, b, p.x, p.y, t, opacity);
  }

  mark(PART.BARS);

  if (debug) drawHitboxes(ctx, game, pos, alive);

  drawZoneFx(ctx, game, t);      // знак зоны и её таймер — поверх бойцов
  drawBeamWindups(ctx, game);    // предупреждение о тяжёлом ударе не должно прятаться за спины
  drawOrbs(ctx, game, alpha, t);

  if (!renderSkip.overlay) game.fx.draw(ctx);
  game.mode.drawZone(ctx, view);
  if (game.debugBots) drawBotOverlay(ctx, game, alpha, t);
  ctx.restore();
  mark(PART.FX);
}

/** Отладка по F3: жёлтая капсула — хитбокс (по ней считаются попадания, она
 *  тянется вверх к голове), белый круг — радиус столкновений со стенами. */
function drawHitboxes(ctx, game, pos, alive) {
  ctx.save();
  ctx.lineWidth = 2;
  for (const b of alive) {
    const p = pos.get(b);
    const up = HEAD_UP * (b.hitR / HIT_R), rr2 = b.hitR;
    ctx.strokeStyle = 'rgba(255,210,63,.95)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr2, 0, Math.PI);                    // нижняя полусфера у точки бойца
    ctx.lineTo(p.x - rr2, p.y - up);
    ctx.arc(p.x, p.y - up, rr2, Math.PI, Math.PI * 2);     // верхняя — по голове
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    circ(ctx, p.x, p.y, b.r); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,120,120,.9)';
  for (const bl of game.bullets) {
    circ(ctx, bl.x, bl.y, bl.r); ctx.stroke();
  }
  ctx.restore();
}

/** Где сейчас нарисован смотрящий: свой боец по сети ходит сам (net/client.js). */
function eyePos(game, b, alpha) {
  const own = game.net?.place(b);
  return own || { x: lerp(b.px, b.x, alpha), y: lerp(b.py, b.y, alpha) };
}

/**
 * Насколько боец прозрачен из-за куста. Решает нарисованная точка под
 * ногами, а не b.inBush: у своего бойца по сети картинка обгоняет сервер,
 * и полупрозрачность должна меняться там, где его видно, а не там, где он
 * был снимок назад. Правил видимости это не касается — только картинки.
 */
function bushAlpha(game, b, p, t) {
  const target = game.map.getWorld(p.x, p.ground) === T.BUSH ? IN_BUSH_ALPHA : 1;
  let fx = bushFx.get(b);
  if (!fx) { fx = { k: target, t }; bushFx.set(b, fx); return target; }
  const dt = Math.min(0.1, Math.max(0, t - fx.t));
  fx.t = t;
  fx.k = target > fx.k ? Math.min(target, fx.k + dt * REVEAL_FADE) : Math.max(target, fx.k - dt * REVEAL_FADE);
  return fx.k;
}

function revealOpacity(game, b, t) {
  const target = game.seenByPlayer(b) ? 1 : 0;
  let fx = revealFx.get(b);
  if (!fx) {
    fx = { opacity: target, t };
    revealFx.set(b, fx);
    return fx.opacity;
  }
  const dt = Math.min(0.1, Math.max(0, t - fx.t));
  fx.t = t;
  fx.opacity = target > fx.opacity
    ? Math.min(target, fx.opacity + dt * REVEAL_FADE)
    : Math.max(target, fx.opacity - dt * REVEAL_FADE);
  return fx.opacity;
}

/**
 * Цветное кольцо под ногами различает стороны во всех режимах. Готовый супер
 * добавляет снаружи второе жёлтое кольцо, не заменяя цвет команды.
 */
function drawGroundMark(ctx, game, b, x, y, t, opacity = 1) {
  /* По «за нас», а не по номеру команды: по сети свой боец бывает и
     в команде 1, а его кольцо всё равно синее (Game.side). */
  const col = TEAMS[b.ally ? 0 : 1].color;
  // кольцо шире собственной тени бойца, иначе его просто не видно из-под ног
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y + b.r * 0.98, b.r * 1.4, b.r * 0.6, 0, 0, TAU);
  ctx.globalAlpha = 0.3 * opacity;
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = 0.95 * opacity;
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  ctx.stroke();
  if (b.superCdT <= 0 && b.superCharge >= b.superNeed && superUsable(game, b)) {
    ctx.beginPath();
    ctx.ellipse(x, y + b.r * 0.98, b.r * 1.68, b.r * 0.78, 0, 0, TAU);
    ctx.globalAlpha = (0.82 + Math.sin(t * 5) * 0.08) * opacity;
    ctx.strokeStyle = TH.superReady;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Щит только что вернувшегося в строй. Он обязан читаться мгновенно и с обеих
 * сторон: тому, кто вернулся, — что можно спокойно отойти от точки, а тому,
 * кто её караулит, — что стрелять пока бессмысленно.
 */
function drawShield(ctx, b, x, y, t, opacity = 1) {
  const R = b.r * 1.5;
  ctx.save();
  ctx.globalAlpha = (0.18 + 0.1 * Math.sin(t * 9)) * opacity;
  ctx.fillStyle = '#bfe9ff';
  circ(ctx, x, y - b.r * 0.2, R); ctx.fill();
  ctx.globalAlpha = (0.75 + 0.25 * Math.sin(t * 9)) * opacity;
  ctx.strokeStyle = '#eaf7ff';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.lineDashOffset = -t * 40;
  circ(ctx, x, y - b.r * 0.2, R); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Броня замаха (Заземление): шестигранник из дуг вокруг бойца. Видят её обе
 * стороны: стреляющему в Вольта на замахе стоит знать, что половина урона
 * уйдёт в землю, — иначе сила решала бы размен втихую.
 */
function drawCastArmor(ctx, b, x, y, t, opacity = 1) {
  const R = b.r * 1.55;
  const cy = y - b.r * 0.2;
  ctx.save();
  ctx.globalAlpha = 0.16 * opacity;
  ctx.fillStyle = '#9fe9ff';
  circ(ctx, x, cy, R); ctx.fill();
  ctx.globalAlpha = (0.7 + 0.3 * Math.sin(t * 22)) * opacity;
  ctx.strokeStyle = '#e6fbff';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * TAU + t * 1.5;
    const jag = i % 2 ? 1.06 : 0.96;
    const px = x + Math.cos(a) * R * jag, py = cy + Math.sin(a) * R * jag;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

/** Кристаллы на земле: подпрыгивают и подсвечиваются, их видно издалека. */
function drawGems(ctx, game, alpha, t) {
  for (const g of game.gems) {
    const x = lerp(g.px, g.x, alpha);
    const gy = lerp(g.py, g.y, alpha);
    const y = gy - 6 - Math.sin(t * 3.4 + g.seed) * 3;

    ctx.fillStyle = TH.shadow;
    ctx.beginPath();
    ctx.ellipse(x, gy + 5, 9, 4, 0, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = 0.28 + 0.12 * Math.sin(t * 4 + g.seed);
    ctx.fillStyle = '#8be9ff';
    circ(ctx, x, y, 17); ctx.fill();
    ctx.globalAlpha = 1;

    gemShape(ctx, x, y, 11, '#5ad4ff');
  }
}

function drawPickups(ctx, game, alpha, t) {
  for (const p of game.pickups) {
    const x = lerp(p.px, p.x, alpha);
    const y = lerp(p.py, p.y, alpha) - 4 - Math.sin(t * 3 + p.x) * 3;
    ctx.fillStyle = TH.shadow;
    ctx.beginPath(); ctx.ellipse(x, y + 16, 12, 5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 1.6 + p.y) * 0.25);
    ctx.fillStyle = TH.cube;
    rr(ctx, -11, -11, 22, 22, 5); ctx.fill(); ink(ctx, TH.ow);
    ctx.fillStyle = TH.cubeDark;
    rr(ctx, -11, 2, 22, 9, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    rr(ctx, -7, -8, 8, 5, 2); ctx.fill();
    ctx.restore();
  }
}

/**
 * Боец в прыжке: тень ползёт по земле под ним, а место посадки видно всем
 * весь полёт — круг сжимается к моменту приземления. Уйти из него и есть
 * единственная защита от Абордажа, поэтому рисуется он не только своим.
 */
function drawJumpLanding(ctx, b, p, t, opacity) {
  const j = b.jump;
  const k = clamp(j.t / j.time, 0, 1);
  const rad = b.hero.superAim?.radius ?? 58;
  const col = TEAMS[b.ally ? 0 : 1].color;
  ctx.save();
  ctx.globalAlpha = 0.22 * opacity;
  ctx.fillStyle = '#ff5a3c';
  circ(ctx, j.tx, j.ty, rad); ctx.fill();
  ctx.globalAlpha = 0.95 * opacity;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -t * 60;
  circ(ctx, j.tx, j.ty, rad); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  circ(ctx, j.tx, j.ty, rad * (1 - k) + 6); ctx.stroke();
  // тень на земле: чем выше, тем меньше и бледнее
  const s = 1 - Math.min(0.5, p.h / 140);
  ctx.globalAlpha = 0.3 * s * opacity;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(p.x, p.ground + b.r * 0.98, b.r * 1.1 * s, b.r * 0.45 * s, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}
