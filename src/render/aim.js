import { TH, rr, circ } from '@as/render/theme.js';
import { T } from '@as/world/tilemap.js';
import { zoneSpot } from '@as/entities/zone.js';
import { lobSpot } from '@as/entities/orb.js';
import { jumpSpot } from '@as/entities/brawler.js';
import { bandStop } from '@as/entities/wave.js';
import { ricochetPath } from '@as/entities/projectile.js';
import { floorCheckers } from '@as/entities/checker.js';

/* Прицел игрока: линия для одиночного выстрела, конус для дробовика,
   а при Shift + удержании ЛКМ — телеграф супера вместо обычного прицела.
   Лучи прицела упираются в стены так же, как упрётся выстрел. */

/**
 * Докуда тянуть прицел под углом ang. Обрезаем только по стенам:
 * ящик пуля всё равно ломает, поэтому прицел рисуется сквозь него.
 */
export function rayLen(map, x, y, ang, range, from) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let d = from; d < range; d += 8) {
    if (map.get(Math.floor((x + dx * d) / map.ts), Math.floor((y + dy * d) / map.ts)) === T.WALL) return d;
  }
  return range;
}

/** Несминаемая преграда под кругом: ящики рывок ломает, а Разгон — ещё и стены, кроме стали. */
function hardBlocked(map, x, y, r, breakWalls = false) {
  const ts = map.ts;
  for (let cy = Math.floor((y - r) / ts); cy <= Math.floor((y + r) / ts); cy++) {
    for (let cx = Math.floor((x - r) / ts); cx <= Math.floor((x + r) / ts); cx++) {
      const t = map.get(cx, cy);
      if (breakWalls && t === T.WALL && !map.unbreakable(cx, cy)) continue;
      if (t !== T.WALL && t !== T.PIT && t !== T.WATER) continue;
      const bx = cx * ts, by = cy * ts;
      const qx = Math.max(bx, Math.min(x, bx + ts)), qy = Math.max(by, Math.min(y, by + ts));
      if ((x - qx) ** 2 + (y - qy) ** 2 < r * r) return true;
    }
  }
  return false;
}

export function drawAim(ctx, game) {
  const p = game.player;
  if (!p || !p.alive) return;
  if (game.mode.drawAim && game.mode.drawAim(ctx, p)) return;
  if (p.superAiming) { drawSuperAim(ctx, game, p); return; }
  if (!p.aiming) return;   // дальность видна только пока держим ЛКМ

  const col = p.superCharge >= p.superNeed ? TH.superReady : TH.accent;
  const k = p.ammo > 0 ? 1 : 0.4;
  switch (p.hero.aimShape) {
    case 'cone':
      drawCone(ctx, game.map, p, p.hero.stats.spread ?? 0.2,
               p.hero.stats.range, col, 0.18 * k, 0.55 * k);
      break;
    case 'dash': drawCorridor(ctx, game.map, p, p.hero.stats.range, col, k); break;
    case 'lob':
      drawLobAim(ctx, game.map, p, p.hero.stats.blastRadius, p.hero.stats.range, col, k);
      break;
    case 'band': {
      /* Полоса огоньков: длина — докуда долетят центральные огоньки
         (entities/wave.js), и рисуется она поверх стен: крайний огонёк
         у угла погаснет, а остальные долетят, и игрок должен видеть куда. */
      const hw = p.hero.stats.aimWidth / 2;
      const len = bandStop(game.map, p.x, p.y, p.aim, hw, p.hero.stats.range);
      drawBeamShape(ctx, game.map, p, len, hw * 2, col, k, false);
      break;
    }
    case 'ricochet': drawRicochet(ctx, game.map, p, col, k); break;
    default:
      // ширину может менять звёздная сила (заряженная молния Конденсатора)
      drawBeamShape(ctx, game.map, p, p.hero.stats.range,
                    p.hero.shotWidth?.(p) ?? p.hero.stats.aimWidth ?? 16, col, k, true);
  }
}

/**
 * Полоса точно той ширины, в которой снаряд попадает: сплошные кромки показывают
 * хитбокс, бегущий пунктир по оси — направление. Длина обрезается по стене
 * (clip), а сквозной луч супера рисуется на всю дальность.
 */
function drawBeamShape(ctx, map, p, range, width, col, k = 1, clip = true, strong = false) {
  const hw = width / 2;
  const nx = -Math.sin(p.aim), ny = Math.cos(p.aim);
  const from = p.r * 0.6;
  let len = range;
  if (clip) {
    // длину берём по самому короткому из трёх лучей: ось и обе кромки
    for (const side of [0, -1, 1]) {
      const ox = p.x + nx * hw * side, oy = p.y + ny * hw * side;
      len = Math.min(len, rayLen(map, ox, oy, p.aim, range, from));
    }
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineJoin = 'round';

  ctx.globalAlpha = (strong ? 0.30 : 0.15) * k;
  rr(ctx, from, -hw, Math.max(0, len - from), hw * 2, hw * 0.5); ctx.fill();

  // тёмная подложка под кромками: на светлой траве иначе не разглядеть
  const lw = strong ? 3 : 2;
  ctx.globalAlpha = 0.35 * k;
  ctx.strokeStyle = TH.outline;
  ctx.lineWidth = lw + 3;
  edges(ctx, from, len, hw);
  ctx.strokeStyle = col;
  ctx.globalAlpha = (strong ? 1 : 0.7) * k;
  ctx.lineWidth = lw;
  edges(ctx, from, len, hw);

  ctx.globalAlpha = (strong ? 1 : 0.9) * k;
  ctx.lineWidth = lw + 1;
  ctx.beginPath();
  ctx.moveTo(len, -hw); ctx.lineTo(len, hw);
  ctx.stroke();

  ctx.globalAlpha = (strong ? 0.85 : 0.45) * k;
  ctx.lineWidth = strong ? 4 : 2;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -performance.now() / 28;
  ctx.beginPath();
  ctx.moveTo(from, 0); ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Обе кромки полосы одним путём — их приходится обводить дважды. */
function edges(ctx, from, len, hw) {
  ctx.beginPath();
  ctx.moveTo(from, -hw); ctx.lineTo(len, -hw);
  ctx.moveTo(from, hw); ctx.lineTo(len, hw);
  ctx.stroke();
}

/** Коридор рывка со стрелкой на конце обрезается по первой несминаемой преграде. */
function drawCorridor(ctx, map, p, length, color, k = 1, breakWalls = false) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  let len = length;
  for (let d = 0; d < length; d += 8) {
    if (hardBlocked(map, p.x + dx * d, p.y + dy * d, p.r, breakWalls)) {
      len = Math.max(0, d - 8);
      break;
    }
  }
  const hw = p.r;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  ctx.fillStyle = color; ctx.strokeStyle = color;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.20 * k;
  rr(ctx, 0, -hw, len, hw * 2, hw); ctx.fill();
  ctx.globalAlpha = 0.85 * k;
  ctx.lineWidth = 3;
  rr(ctx, 0, -hw, len, hw * 2, hw); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len - hw * 0.9, -hw * 0.8);
  ctx.lineTo(len + hw * 0.5, 0);
  ctx.lineTo(len - hw * 0.9, hw * 0.8);
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

/**
 * Прицел рикошета (Мира): весь путь звёзд с отскоками, полосой ширины
 * снаряда — после излома с прибавкой полоса шире, как и сами звёзды. Это
 * и есть подсказка, зачем бить от стены: видно, что в отражённую попасть
 * легче. Отскок отмечен кружком, и пока отскок даёт прибавку, кружок
 * крупнее — удар там уже сильнее. Без пути рикошет — лотерея, с ним —
 * приём, как у мяча (modes/azureball.js). Путь считает тот же `ricochet`,
 * что и полёт.
 *
 * Пунктир стоит на месте. Он бежал по пути, и на ломаной с отскоками
 * бегущие штрихи читались как летящие звёзды — прицел сбивал с толку.
 */
function drawRicochet(ctx, map, p, col, k) {
  const s = p.hero.stats;
  const pts = ricochetPath(map, p.x, p.y, p.aim, {
    range: s.range, bounceRange: s.bounceRange, bounces: s.bounces, r: s.aimWidth / 2, bounceGrow: s.bounceGrow,
    bounceBuffs: s.bounceBuffs, speed: s.bulletSpeed, from: p.r + 4,
  });
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = col; ctx.fillStyle = col;
  const line = () => {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };
  ctx.globalAlpha = 0.2 * k;
  // полоса — по отрезкам: ширина каждого та, с которой Звёздочка его летит
  for (let i = 1; i < pts.length; i++) {
    ctx.lineWidth = pts[i - 1].r * 2;
    ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
  }
  ctx.globalAlpha = 0.85 * k;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 9]);
  line(); ctx.stroke();
  ctx.setLineDash([]);
  let n = 0;
  for (const q of pts) {
    if (!q.bounce) continue;
    n++;
    circ(ctx, q.x, q.y, 4 + Math.min(n, s.bounceBuffs ?? n) * 1.5); ctx.fill();
  }
  const end = pts[pts.length - 1];
  ctx.lineWidth = 3;
  circ(ctx, end.x, end.y, end.r + 2); ctx.stroke();
  ctx.restore();
}

/** Сектор разлёта: заливка, пунктирные границы и дуга дальности. Каждый луч упирается в стену. */
function drawCone(ctx, map, p, spread, range, col, fillA, lineA) {
  const N = 16;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const a = p.aim + ((i / N) * 2 - 1) * spread;
    const len = rayLen(map, p.x, p.y, a, range, p.r);
    pts.push([p.x + Math.cos(a) * len, p.y + Math.sin(a) * len]);
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.globalAlpha = fillA;
  ctx.fill();

  ctx.globalAlpha = lineA;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.setLineDash([11, 9]);
  ctx.lineDashOffset = -performance.now() / 28;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y); ctx.lineTo(pts[0][0], pts[0][1]);
  ctx.moveTo(p.x, p.y); ctx.lineTo(pts[N][0], pts[N][1]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let i = 0; i <= N; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

/** Телеграф супера: показывает ровно то, что он накроет, пока держим клавишу наведения. */
function drawSuperAim(ctx, game, p) {
  const map = game.map;
  const spec = p.hero.superAim || { type: 'cone', spread: 0.4, range: 260 };
  const pulse = 0.72 + Math.sin(performance.now() / 150) * 0.18;
  const col = TH.superReady;

  if (spec.type === 'dash') {
    const length = Math.min(spec.length, Math.max(spec.minLength ?? 0, p.aimDist ?? spec.length));
    drawCorridor(ctx, map, p, length, col, pulse, !!spec.throughWalls);
  } else if (spec.type === 'cone') {
    drawCone(ctx, map, p, spec.spread, spec.range, col, 0.20 * pulse, 0.95 * pulse);
  } else if (spec.type === 'radial') {
    drawRadial(ctx, map, p, spec.count, spec.radius, col, pulse);
  } else if (spec.type === 'beam') {
    drawBeamShape(ctx, map, p, spec.range, spec.width, col, pulse, !spec.throughWalls, true);
  } else if (spec.type === 'zone') {
    drawZoneAim(ctx, map, p, spec.radius, spec.range || 0, col, pulse);
  } else if (spec.type === 'lob') {
    // дальность броска может менять звёздная сила (Булька-Барабулька)
    drawLobAim(ctx, map, p, spec.radius, p.hero.superReach?.(p) ?? spec.range, col, pulse, true);
  } else if (spec.type === 'jump') {
    drawJumpAim(ctx, map, p, spec.radius, spec.range, col, pulse);
  } else if (spec.type === 'recall') {
    drawRecallAim(ctx, game, p, spec.reach, col, pulse);
  }
}

/**
 * Дамки Алисы: от каждой шашки, до которой дотянется супер, — линия к ней.
 * Это и есть прицел: куда полетят шашки, решает то, где Алиса стоит, и
 * линии показывают, кто на них сейчас. Стены шашкам не помеха, поэтому
 * все линии прямые и одинаково яркие. Круг — докуда дотягивается супер.
 */
function drawRecallAim(ctx, game, p, reach, col, k) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.25 * k;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  circ(ctx, p.x, p.y, reach); ctx.stroke();
  ctx.setLineDash([]);
  for (const c of floorCheckers(game, p, reach)) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < 1) continue;
    const dx = (p.x - c.x) / d, dy = (p.y - c.y) / d;
    ctx.globalAlpha = 0.3 * k;
    ctx.lineWidth = c.r * 2;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + dx * d, c.y + dy * d); ctx.stroke();
    ctx.globalAlpha = 0.9 * k;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(p.x - dx * p.r, p.y - dy * p.r); ctx.stroke();
  }
  ctx.restore();
}

/** Веер снарядов по кругу: рисуем именно те направления, по которым они полетят. */
function drawRadial(ctx, map, p, count, radius, col, k) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    const a = p.aim + (i / count) * Math.PI * 2;
    const len = rayLen(map, p.x, p.y, a, radius, p.r);
    const dx = Math.cos(a), dy = Math.sin(a);
    const x0 = p.x + dx * (p.r + 4), y0 = p.y + dy * (p.r + 4);
    const x1 = p.x + dx * len, y1 = p.y + dy * len;
    ctx.globalAlpha = (i === 0 ? 0.95 : 0.6) * k;   // первый луч — куда смотрим
    ctx.lineWidth = i === 0 ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.stroke();
    // наконечник
    ctx.beginPath();
    ctx.moveTo(x1 - dx * 11 - dy * 6, y1 - dy * 11 + dx * 6);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - dx * 11 + dy * 6, y1 - dy * 11 - dx * 6);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Прицел навеса: воронка там, где ляжет бомба, и дуга через полкарты к ней.
 * Стены в расчёте не участвуют вовсе — бомба идёт над ними, и прицел обязан
 * это показывать, иначе класс читался бы как обычный дальник.
 *
 * Круг ровно один — вся воронка целиком. Границу полного урона он не рисует
 * нарочно: где-то в середине бьёт сильнее, и насколько точно ты положил бомбу
 * в центр, приходится оценивать на глаз. Целиться в край и в яблочко — разные
 * умения, и подсказывать второе прицелом значит стереть разницу.
 */
function drawLobAim(ctx, map, p, radius, range, col, k = 1, strong = false) {
  const spot = lobSpot(map, p, p.aim, range);

  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // дуга полёта: поднимается над серединой пути — читается как «поверх всего»
  const mx = (p.x + spot.x) / 2, my = (p.y + spot.y) / 2;
  const lift = 40 + Math.hypot(spot.x - p.x, spot.y - p.y) * 0.32;
  ctx.globalAlpha = 0.5 * k;
  ctx.lineWidth = strong ? 4 : 3;
  ctx.setLineDash([10, 9]);
  ctx.lineDashOffset = -performance.now() / 24;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - p.r * 0.5);
  ctx.quadraticCurveTo(mx, my - lift, spot.x, spot.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // круг воронки
  ctx.globalAlpha = (strong ? 0.2 : 0.13) * k;
  circ(ctx, spot.x, spot.y, radius); ctx.fill();
  ctx.globalAlpha = 0.4 * k;
  ctx.lineWidth = strong ? 5 : 4;
  ctx.strokeStyle = TH.outline;
  circ(ctx, spot.x, spot.y, radius); ctx.stroke();
  ctx.globalAlpha = (strong ? 0.9 : 0.75) * k;
  ctx.lineWidth = strong ? 3.5 : 2.5;
  ctx.strokeStyle = col;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -performance.now() / 22;
  circ(ctx, spot.x, spot.y, radius); ctx.stroke();
  ctx.setLineDash([]);

  // перекрестие в центре — единственная подсказка, где будет больнее всего
  ctx.globalAlpha = 0.9 * k;
  ctx.lineWidth = strong ? 3.5 : 2.5;
  const c = radius * 0.34;
  ctx.beginPath();
  ctx.moveTo(spot.x - c, spot.y); ctx.lineTo(spot.x + c, spot.y);
  ctx.moveTo(spot.x, spot.y - c); ctx.lineTo(spot.x, spot.y + c);
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * Прицел прыжка: дуга и круг там, куда боец сядет на самом деле. Точка
 * считается той же `jumpSpot`, что и сам прыжок, — целился в стену, круг
 * уже стоит рядом с ней, а не внутри.
 */
function drawJumpAim(ctx, map, p, radius, range, col, k) {
  const spot = jumpSpot(map, p, p.aim, range);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineCap = 'round';
  const mx = (p.x + spot.x) / 2, my = (p.y + spot.y) / 2;
  const lift = 30 + Math.hypot(spot.x - p.x, spot.y - p.y) * 0.35;
  ctx.globalAlpha = 0.55 * k;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 9]);
  ctx.lineDashOffset = -performance.now() / 24;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - p.r * 0.5);
  ctx.quadraticCurveTo(mx, my - lift, spot.x, spot.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.2 * k;
  circ(ctx, spot.x, spot.y, radius); ctx.fill();
  ctx.globalAlpha = 0.4 * k;
  ctx.lineWidth = 5;
  ctx.strokeStyle = TH.outline;
  circ(ctx, spot.x, spot.y, radius); ctx.stroke();
  ctx.globalAlpha = 0.9 * k;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = col;
  circ(ctx, spot.x, spot.y, radius); ctx.stroke();
  ctx.restore();
}

/** Круг зоны, которую поставит супер: на себе (range = 0) или в точке прицела. */
function drawZoneAim(ctx, map, p, radius, range, col, k) {
  // та же функция, что и у самого супера: где круг — там зона и появится
  const spot = range > 0 ? zoneSpot(map, p, p.aim, range) : { x: p.x, y: p.y };
  const cx = spot.x, cy = spot.y;
  const away = Math.hypot(cx - p.x, cy - p.y) > p.r;
  ctx.save();
  ctx.strokeStyle = col; ctx.fillStyle = col;
  if (away) {
    ctx.globalAlpha = 0.5 * k;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.aim) * (p.r + 4), p.y + Math.sin(p.aim) * (p.r + 4));
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 0.18 * k;
  circ(ctx, cx, cy, radius); ctx.fill();
  ctx.globalAlpha = 0.95 * k;
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -performance.now() / 22;
  circ(ctx, cx, cy, radius); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
