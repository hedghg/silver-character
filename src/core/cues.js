/**
 * Сигналы экрану: звук, встряска камеры и то, что видит только своя
 * команда. Всё, что симуляция сообщает зрителю и что зависит от того, КТО
 * смотрит.
 *
 * Раньше симуляция решала это сама — `if (b.isPlayer) addShake`, звук с
 * флагом «это я». На сервере «я» нет, а у каждого клиента оно своё, поэтому
 * симуляция теперь называет бойца, а «я ли это» решает экран: здесь, по
 * `game.player`. Сервер вместо этого объекта ставит запись (net/events.js),
 * и клиент проигрывает её через такой же объект у себя — со своим «я».
 *
 * Эффекты без зрителя (искры, кольца, надписи) идут в `game.fx` напрямую:
 * их видят все одинаково.
 */
import { Sfx } from '@as/core/audio.js';
import { TH } from '@as/render/theme.js';
import { fxRandom } from '@as/core/math.js';
import { TEAMS } from '@as/modes/gemgrab.js';
import { pushKill } from '@as/render/killfeed.js';

export function screenCues(game) {
  const mine = (b) => !!b && b === game.player;
  const teamColor = (team) => TEAMS[game.side(team) ?? 0].color;
  return {
    /** Толчок камеры, если он от своего удара или по себе. */
    shake(v, ...who) {
      if (who.some(mine)) game.fx.addShake(v);
    },
    /* Цифра лечения — только своей команде: чужой Аурис, вылечивший
       напарника из зарослей, иначе выдавал бы обоих. */
    healed(b, amount) {
      if (b && game.alliedToPlayer(b)) game.fx.floater(b.x, b.y - b.r - 12, '+' + amount, TH.healText);
    },
    /* Цифра урона над задетым: цвет — глазами зрителя, поэтому здесь, а не
       в симуляции. Свой урон красный, чужой белый.
       Задетого может не быть: компаньон, убитый в том же шаге, по сети
       приходит пустым (net/events.js) — рисовать цифру уже не над кем. */
    damage(b, dmg) {
      if (!b) return;
      game.fx.floater(b.x, b.y - b.r - 12, '-' + Math.round(dmg), mine(b) ? TH.hurtText : TH.dmgText);
    },
    /* Регенерация вне боя — искрами только себе: над кустом они показали бы
       всем, кто там сидит. */
    superReady(b) {
      if (!mine(b)) return;
      Sfx.superReady();
      game.fx.ring(b.x, b.y, '#ffe57a', b.r, b.r + 46, 0.35);
    },
    regen(b) {
      if (!mine(b)) return;
      for (let i = 0; i < 5; i++) {
        game.fx.spark(b.x + (fxRandom() - 0.5) * b.r * 1.8, b.y + b.r * 0.4, TH.healText);
      }
    },

    /* Эффекты в цвет команды. Цвет — глазами зрителя (Game.side): своя
       команда у каждого синяя, а по сети свой боец бывает и в команде 1.
       Цвет строкой из симуляции был бы цветом того, чей мир считал сервер. */
    teamFloater: (team, x, y, text, size) => game.fx.floater(x, y, text, teamColor(team), size),
    teamRing: (team, x, y, r0, r1, life) => game.fx.ring(x, y, teamColor(team), r0, r1, life),
    teamBurst: (team, x, y, n, speed, life) => game.fx.burst(x, y, teamColor(team), n, speed, life),

    shot: (b) => Sfx.shot(b, mine(b)),
    superFire: (x, y, b, id) => Sfx.superFire(x, y, mine(b), id),
    /* Урон по себе — ещё и малиновой заливкой кадра. Одного звука мало: в
       гуще боя его не отличить от чужих попаданий, и игрок замечал, что его
       били, только глянув на полоску. Сила — от доли здоровья: тычок едва
       заметен, выстрел в упор — густо. */
    hit(x, y, dmg, b) {
      Sfx.hit(x, y, dmg, mine(b));
      if (mine(b)) game.fx.addHurt(0.3 + Math.min(0.5, dmg / (b.maxHp || 4000) * 2));
    },
    death: (x, y, b) => Sfx.death(x, y, mine(b)),
    /* Строка ленты выбываний: рамка «свой или чужой» — глазами зрителя. */
    kill: (b, src) => pushKill(game, b, src),
    cube: (x, y, b) => Sfx.cube(x, y, mine(b)),
    gem: (x, y, b) => Sfx.gem(x, y, mine(b)),
    ball: (x, y, b) => Sfx.ball(x, y, mine(b)),
    kick: (x, y, b, strong) => Sfx.kick(x, y, mine(b), strong),
    /* Гол «наш» — это гол команды того, кто смотрит. Без игрока (матч
       смотрят со стороны) своей считается команда 0, как и раньше. */
    goal: (team) => Sfx.goal(team === (game.player?.team ?? 0)),
    poison: (b) => {
      if (!mine(b)) return;
      Sfx.poison();
      game.fx.addHurt(0.25);
    },
    crate: (x, y) => Sfx.crate(x, y),
    wall: (x, y) => Sfx.wall(x, y),
    bounce: (x, y, power) => Sfx.bounce(x, y, power),
    ricochet: (x, y, n) => Sfx.ricochet(x, y, n),
    lullaby: (x, y) => Sfx.lullaby(x, y),
    checker: (x, y) => Sfx.checker(x, y),
    cheer: () => Sfx.cheer(),
  };
}
