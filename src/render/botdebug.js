import { TH, rr, circ } from '@as/render/theme.js';
import { lerp, TAU } from '@as/core/math.js';
import { stateName } from '@as/ai/bot.js';
import { SIGHT_X, SIGHT_Y, hidden } from '@as/ai/perception.js';

/**
 * Отладка поведения ботов (F4).
 *
 * Смысл не в том, чтобы посмотреть на цифры, а в том, чтобы про любую
 * странность можно было сказать словами: «этот в „ищет пропавшего“ бежал
 * в угол, хотя враг стоял рядом». Поэтому наружу выведено не состояние
 * переменных, а **решение и его причина** — и история последних переходов,
 * потому что баг обычно не в том, где бот стоит, а в том, откуда он туда попал.
 *
 * Подробности показываются для одного бота — того, к которому ближе курсор.
 * Ни кликать, ни переключать ничего не нужно: навёл — увидел.
 */

const COL = {
  fight: '#ff7a7a',
  hunt: '#ffc46b',
  kite: '#9fd0ff',
  retreat: '#c79bff',
  hide: '#7ee06a',
  escape: '#b6ff5c',
  push: '#8be9ff',
  roam: '#cfcfcf',
};

/** Мир: подписи над всеми ботами и разбор по выбранному. */
export function drawBotOverlay(ctx, game, alpha, t) {
  const sel = pickBot(game);
  game.debugBot = sel;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';

  for (const b of game.brawlers) {
    if (!b.bot || !b.alive) continue;
    const x = lerp(b.px, b.x, alpha), y = lerp(b.py, b.y, alpha);
    const ai = b.bot;
    const col = COL[ai.state] || '#fff';

    if (b === sel) drawSelected(ctx, game, b, x, y, t);

    ctx.font = 'bold 12px ' + TH.font;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,.75)';
    /* Пометка «скрыт» — единственный способ увидеть в игре то, чего в игре
       видно не должно: спрятавшийся в кустах боец не рисуется вообще, и без
       этой подписи было бы не понять, он скрыт или его вовсе нет. */
    const me = game.player;
    const unseen = me && me.alive && b !== me && hidden(b, me.x, me.y);
    const label = ai.state.toUpperCase() + (unseen ? ' · СКРЫТ' : '');
    ctx.strokeText(label, x, y + b.r + 26);
    ctx.fillStyle = col;
    ctx.fillText(label, x, y + b.r + 26);
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawSelected(ctx, game, b, x, y, t) {
  const ai = b.bot;
  const s = ai.sight;

  // что бот вообще способен увидеть — тот же кадр, что и у игрока
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#8be9ff';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 12]);
  ctx.strokeRect(x - SIGHT_X, y - SIGHT_Y, SIGHT_X * 2, SIGHT_Y * 2);
  ctx.setLineDash([]);

  // куда идёт
  if (ai.goal) {
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#8be9ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(ai.goal.x, ai.goal.y); ctx.stroke();
    ctx.setLineDash([]);
    circ(ctx, ai.goal.x, ai.goal.y, 10); ctx.stroke();
  }

  // куда собирается шагнуть в этом кадре
  if (ai.move.x || ai.move.y) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffe57a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ai.move.x * 52, y + ai.move.y * 52);
    ctx.stroke();
  }

  // цель и последнее место, где её видели
  if (s.target) {
    ctx.globalAlpha = s.seen ? 0.95 : 0.4;
    ctx.strokeStyle = '#ff7a7a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(s.target.x, s.target.y); ctx.stroke();
    if (!s.seen) {
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#ffc46b';
      ctx.beginPath();
      ctx.moveTo(s.lastX - 9, s.lastY - 9); ctx.lineTo(s.lastX + 9, s.lastY + 9);
      ctx.moveTo(s.lastX + 9, s.lastY - 9); ctx.lineTo(s.lastX - 9, s.lastY + 9);
      ctx.stroke();
    }
  }

  // кого начал замечать, но ещё не заметил
  if (s.cand) {
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(s.cand.x, s.cand.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  // куда собирается бросить вслепую — и как далеко это от настоящего врага
  if (ai.blind && ai.state === 'hunt') {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffb03c';
    ctx.lineWidth = 2.5;
    circ(ctx, ai.blind.x, ai.blind.y, 16); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ai.blind.x - 22, ai.blind.y); ctx.lineTo(ai.blind.x + 22, ai.blind.y);
    ctx.moveTo(ai.blind.x, ai.blind.y - 22); ctx.lineTo(ai.blind.x, ai.blind.y + 22);
    ctx.stroke();
  }

  // выбранное укрытие
  if (ai.cover && ai.state === 'hide') {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = ai.cover.kind === 'стена' ? '#7ee06a' : '#c8e06a';
    ctx.lineWidth = 3;
    ctx.strokeRect(ai.cover.x - 16, ai.cover.y - 16, 32, 32);
  }

  // от чего отходит
  if (ai.danger) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ff5a3c';
    ctx.lineWidth = 3;
    circ(ctx, ai.danger.x, ai.danger.y, 26); ctx.stroke();
  }

  // куда смотрит ствол
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(b.aim) * 70, y + Math.sin(b.aim) * 70);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Экран: разбор выбранного бота и его последние переходы. */
export function drawBotPanel(ctx, game, w, h) {
  const b = game.debugBot;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const W = 340, X = 20, Y = 110;
  if (!b || !b.bot) {
    ctx.fillStyle = TH.panel;
    rr(ctx, X, Y, W, 44, 10); ctx.fill();
    ctx.fillStyle = '#cfe0c0';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText('F4 · наведи курсор на бота', X + 14, Y + 27);
    ctx.restore();
    return;
  }

  const lines = botLines(b, game);
  const H = 34 + lines.length * 17;
  ctx.fillStyle = 'rgba(0,0,0,.66)';
  rr(ctx, X, Y, W, H, 12); ctx.fill();

  ctx.fillStyle = COL[b.bot.state] || '#fff';
  ctx.font = 'bold 15px ' + TH.font;
  ctx.fillText(b.name + ' · ' + b.hero.cls, X + 14, Y + 24);

  ctx.font = '13px ' + TH.font;
  let y = Y + 44;
  for (const [text, col] of lines) {
    ctx.fillStyle = col || '#dfe9db';
    ctx.fillText(text, X + 14, y);
    y += 17;
  }
  ctx.restore();
}

/** Тот же разбор словами — им же пользуется консольный `__bot()`. */
export function botLines(b, game) {
  const ai = b.bot;
  const s = ai.sight;
  const deg = (r) => (r * 180 / Math.PI).toFixed(0);
  const out = [];

  out.push(['состояние: ' + stateName(ai.state) + '  (' + ai.stateT.toFixed(1) + ' с)',
            COL[ai.state]]);
  out.push(['причина: ' + ai.why]);
  // идёт ли он в обход стен или напрямую — иначе странный маршрут не объяснить
  if (ai.detour) out.push(['маршрут: в обход стены', '#8be9ff']);
  out.push(['план: ' + (ai.plan.goalWhy || '—') +
            (ai.goal ? '  → ' + Math.round(ai.goal.x) + ',' + Math.round(ai.goal.y) : '')]);

  if (s.target) {
    const d = Math.round(Math.hypot(s.target.x - b.x, s.target.y - b.y));
    out.push(['цель: ' + s.target.name + ' · ' + d + ' px · ' +
              (s.seen ? 'видит' : 'потерял ' + s.lostT.toFixed(1) + ' с назад'),
              s.seen ? '#ff7a7a' : '#ffc46b']);
  } else if (s.cand) {
    out.push(['замечает ' + s.cand.name + ': ' + s.noticeT.toFixed(2) +
              ' из ' + s.react.toFixed(2) + ' с', '#ffffff']);
  } else {
    out.push(['цели нет']);
  }

  if (ai.state === 'hide') {
    out.push(['укрытие: ' + (ai.cover ? ai.cover.kind : 'не нашёл') +
              (b.inBush ? ' · сейчас в кусте' : ''),
              ai.cover && ai.cover.kind === 'стена' ? '#7ee06a' : '#c8e06a']);
  }
  if (ai.blind && ai.state === 'hunt') {
    out.push(['бросок вслепую: ' + Math.round(ai.blind.x) + ',' + Math.round(ai.blind.y) +
              ' · по памяти ' + s.lostT.toFixed(1) + ' с', '#ffb03c']);
  }
  if (ai.danger) out.push(['отходит от: ' + ai.danger.kind +
    (ai.dangerT > 0 ? ' (заметит через ' + ai.dangerT.toFixed(1) + ' с)' : ''), '#ff5a3c']);

  out.push(['прицел: ошибка ' + deg(ai.aim.err) + '° · доводка ' + ai.aim.turn.toFixed(1) +
            ' рад/с · упреждение ' + ai.aim.lead.toFixed(2)]);
  out.push(['стреляет: ' + (b.wantFire ? 'да' : 'нет') +
            ' · патроны ' + b.ammo + '/' + b.ammoMax +
            ' · супер ' + Math.round(100 * b.superCharge / b.superNeed) + '%']);
  out.push(['навык ' + ai.skill.toFixed(2) + ' · реакция ' + s.react.toFixed(2) +
            ' с · память ' + s.memory.toFixed(1) + ' с']);
  out.push(['агрессия ' + ai.aggression.toFixed(2) + ' · жадность ' + ai.greed.toFixed(2) +
            ' · паника ' + Math.round(ai.panic * 100) + '% · супер ' + ai.superBias.toFixed(2)]);
  out.push(['вера в кусты ' + ai.coverSense.toFixed(2) +
            (b.hero.blindFire ? ' · кидает вслепую' : '') +
            (b.exposeT > 0 ? ' · выдал себя ' + b.exposeT.toFixed(1) + ' с' : '')]);
  out.push(['решает раз в ' + ai.tick.toFixed(2) + ' с · здоровье ' +
            Math.round(100 * b.hp / b.maxHp) + '%']);

  out.push(['переходы:', '#8fa389']);
  const log = ai.log.slice(-6);
  if (!log.length) out.push(['  — пока не было', '#8fa389']);
  for (const e of log) {
    out.push(['  ' + e.t.toFixed(1) + 'с  ' + e.from + ' → ' + e.to + '  (' + e.why + ')', '#b7cbb0']);
  }
  return out;
}

/** Бот, к которому ближе курсор. */
function pickBot(game) {
  const inp = game.input;
  if (!inp || !inp.mouse) return null;
  const w = game.cam.toWorld(inp.mouse.sx, inp.mouse.sy);
  let best = null, bestD = 220 * 220;
  for (const b of game.brawlers) {
    if (!b.bot || !b.alive) continue;
    const d = (b.x - w.x) ** 2 + (b.y - w.y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}
