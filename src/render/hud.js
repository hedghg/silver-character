import { TH, rr } from '@as/render/theme.js';
import { drawControls } from '@as/render/touchpad.js';
import { drawBotPanel } from '@as/render/botdebug.js';
import { drawKillfeed } from '@as/render/killfeed.js';
import { Sfx } from '@as/core/audio.js';

export function drawHud(ctx, game, w, h, fps) {
  const p = game.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  /* Панели со здоровьем, патронами и супером в углу больше нет: здоровье
     и патроны и так висят над бойцом, кубы и кристаллы — там же, а в угол
     экрана во время боя никто не смотрит. Остался только заряд супера —
     кольцом на его кнопке, куда палец или взгляд и так идут за супером. */
  const spectating = game.mode.id === 'knockout' && p && !p.alive;
  /* Павший смотрит бой глазами своего (Нокаут, парное столкновение): надпись тогда
     внизу, чтобы не закрывать того, за кем идёт камера. */
  const watching = !!game.spectator && p && !p.alive;
  const touch = !!game.input?.touchOn && !game.watch;
  /* Выбывший из сетевой битвы только смотрит: кнопки супера и подсказки
     про клавиши ему ни к чему. */
  const onlooker = !!game.net?.watching;
  // края — под кнопками и счётом: они про бойца, а не поверх управления
  if (p?.alive) drawHurt(ctx, game.fx.hurt, p.hp / p.maxHp, w, h);
  if (p && !spectating && !onlooker) drawControls(ctx, game, p, touch);

  /* ---- верх экрана: счёт и таймеры — их рисует сам режим ---- */
  game.mode.drawHud(ctx, w, h);
  drawKillfeed(ctx, game, w, h);

  /* ---- предупреждение вне зоны ---- */
  if (p && p.alive && game.mode.inSafe && !game.mode.inSafe(p.x, p.y)) {
    const pulse = 0.55 + Math.sin(performance.now() / 140) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = TH.poisonEdge;
    ctx.font = 'bold 34px ' + TH.font;
    ctx.textAlign = 'center';
    ctx.fillText('ВЕРНИСЬ В БЕЗОПАСНУЮ ЗОНУ!', w / 2, 118);
    ctx.globalAlpha = 1;
  }

  /* ---- отсчёт до начала боя ---- */
  if (game.intro > 0) {
    const n = Math.ceil(game.intro);
    const frac = n - game.intro;          // 0 в начале секунды, 1 в конце
    ctx.save();
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.35 + 0.5 * (1 - frac);
    ctx.fillStyle = TH.accent;
    ctx.font = 'bold ' + Math.round(110 + frac * 34) + 'px ' + TH.font;
    ctx.fillText(String(n), w / 2, h / 2 + 24);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px ' + TH.font;
    ctx.fillText('ПРИГОТОВЬСЯ', w / 2, h / 2 + 74);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ---- ожидание возрождения ---- */
  /* Выбывший из сетевой битвы — зритель: что с ним и куда уйти, пишет
     полоса внизу (ui/watchbar.js), а не холст — у неё есть кнопка. */
  if (p && !p.alive && !game.finished && !onlooker) {
    const back = game.mode.respawnLeft ? game.mode.respawnLeft(p) : 0;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px ' + TH.font;
    ctx.textAlign = 'center';
    ctx.fillText(game.mode.id === 'knockout' ? (game.spectator ? 'НАБЛЮДЕНИЕ: ' + game.spectator.name : 'РАУНД ЗАВЕРШЁН') : back > 0 ? 'В БОЙ ЧЕРЕЗ ' + Math.ceil(back) : 'ТЫ ВЫБЫЛ', w / 2, watching ? h - 72 : h / 2 - 8);
    ctx.globalAlpha = 1;
  }

  /* ---- обрыв связи в сетевом бою ---- */
  /* Мир замер на последнем снимке, и без надписи это не отличить от
     зависания. Поверх всего посередине: пока связи нет, важнее ничего. */
  if (game.net?.stalled && !game.finished) {
    ctx.fillStyle = 'rgba(8,18,28,.72)';
    rr(ctx, w / 2 - 290, h / 2 - 58, 580, 96, 18);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px ' + TH.font;
    ctx.fillText('НЕТ СВЯЗИ', w / 2, h / 2 - 16);
    ctx.globalAlpha = 0.6 + Math.sin(performance.now() / 200) * 0.3;
    ctx.font = 'bold 18px ' + TH.font;
    ctx.fillText('переподключаемся — твоего бойца пока ведёт бот', w / 2, h / 2 + 18);
    ctx.globalAlpha = 1;
  }

  /* Связь есть, но такая, что свой ход уже не угадывается (net/client.js,
     LAG_MAX): боец идёт с опозданием на всю задержку. Без надписи это
     выглядело бы как «игра тормозит», а не как «у тебя плохая сеть». */
  else if (game.net?.laggy && !game.net.benched && !game.finished) {
    ctx.globalAlpha = 0.65 + Math.sin(performance.now() / 200) * 0.25;
    ctx.fillStyle = '#ff8a6a';
    ctx.font = 'bold 20px ' + TH.font;
    ctx.textAlign = 'center';
    ctx.fillText('СЛАБАЯ СВЯЗЬ', w / 2, 118);
    ctx.globalAlpha = 1;
  }

  /* ---- подсказка при наведении супера ---- */
  if (p && p.alive && p.superAiming && !touch) {
    ctx.globalAlpha = 0.75 + Math.sin(performance.now() / 150) * 0.2;
    ctx.fillStyle = TH.superReady;
    ctx.font = 'bold 22px ' + TH.font;
    ctx.textAlign = 'center';
    ctx.fillText('КЛИК — АВТОНАВЕДЕНИЕ · ЗАЖАТЬ — ПОКАЗАТЬ ПРИЦЕЛ · ПКМ — ОТМЕНА', w / 2, h - 142);
    ctx.globalAlpha = 1;
  }

  if (game.debugBots) drawBotPanel(ctx, game, w, h);

  /* ---- подсказка управления ---- */
  /* На джойстиках подсказка про клавиши только мешает: их нет под рукой,
     а угол экрана занят кнопками. */
  if (!touch && !onlooker) {
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.font = '14px ' + TH.font;
    ctx.textAlign = 'right';
    const controls = spectating ? 'ТЫ ВЕРНЁШЬСЯ В СЛЕДУЮЩЕМ РАУНДЕ · M — звук' : game.mode.id === 'ball'
      ? 'WASD — движение · с мячом ЛКМ — удар · SHIFT + ЛКМ — дальний удар · M — звук'
      : 'WASD — движение · ЛКМ: клик — авто-выстрел, зажать и отпустить — по прицелу · SHIFT + ЛКМ — супер · M — звук';
    ctx.fillText(controls, w - 24, h - 22);
  }

  /* Выключенный звук отмечен явно: иначе тишину не отличить от поломки. */
  if (Sfx.muted) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText('ЗВУК ВЫКЛЮЧЕН · M', 24, h - 22);
  }

  if (fps != null) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText(fps + ' FPS · пуль: ' + game.bullets.length, 24, 36);
  }

  ctx.restore();
}

/* Ниже этой доли здоровья кадр тихо пульсирует малиновым и без
   попаданий: регенерация вне боя не спешит, и о том, что ты на последнем
   издыхании, должно напоминать и тогда, когда никто не стреляет. */
const LOW_HP = 0.35;
/* Сильнее этого кадр не заливается: бой под заливкой должен оставаться
   читаемым даже после залпа в упор. */
const HURT_MAX = 0.34;

/**
 * Урон по себе — малиновой заливкой всего кадра, как в жанре: сразу после
 * удара она густая и за полторы-две секунды сходит на нет. Пробовали виньетку по краям —
 * и густую красную, и широкую розовую, и узкую полосу: края либо выглядели
 * кровью, либо размывали кадр, либо их не замечали в пылу боя. Ровная
 * заливка видна сразу и не прячет ничего конкретного. Кнопки рисуются
 * после неё и остаются чистыми (`drawHud`).
 */
function drawHurt(ctx, hurt, hpFrac, w, h) {
  const low = hpFrac < LOW_HP ? (1 - hpFrac / LOW_HP) * (0.07 + 0.05 * Math.sin(performance.now() / 260)) : 0;
  const a = Math.min(HURT_MAX, hurt * 0.4 + low);
  if (a <= 0.01) return;
  ctx.fillStyle = `rgba(214, 38, 92, ${a.toFixed(3)})`;
  ctx.fillRect(0, 0, w, h);
}
