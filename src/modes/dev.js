import { getHero } from '@as/heroes/index.js';
import { makeBot } from '@as/ai/bot.js';
import { STAR_LEVEL, starPowerOf } from '@as/progression/starpowers.js';
import { skinOf, lookOf, skinsOf } from '@as/heroes/skins.js';

/* Всё, что рождается от бойца и живёт отдельно от него: при смене бойца
   игроку эти хвосты чужого оружия не нужны — шашки Алисы под Финном
   остались бы лежать на полу. */
const TRAILS = ['pets', 'bullets', 'beams', 'sweeps', 'chains', 'discs', 'checkers', 'waves', 'zones', 'orbs'];
const GAP = 72;              // шаг в ряду гардероба: болванки не должны слипаться

/* Где стоит игрок и на каком расстоянии от него появляются болванки.
   Три тайла — та дистанция, с которой начинается размен почти у всех;
   дальше болванку можно отодвинуть руками, панель ставит её по прицелу. */
const START = { x: 600, y: 552 };
const DROP = 144;            // три тайла впереди игрока
const BACK = 1.0;            // через сколько секунд поднимается убитый
const DUMMY_HP = 99999;      // болванка не должна кончаться посреди замера

/**
 * Dev-полигон: комната, где числа подбирают руками.
 *
 * Не режим в смысле игры — тут нет ни цели, ни таймера, ни конца. Она нужна
 * затем, что балансное число вслепую не выбирается: «крюк летит 3.5 тайла/с»
 * ничего не говорит, пока не бросишь его сам и не посмотришь, уворачивается
 * ли болванка. Поэтому полигон живёт вечно, убитые встают через секунду,
 * а всё остальное делает панель (`ui/devpanel.js`): ставит болванок и ботов
 * и правит `stats` прямо во время матча.
 *
 * В список режимов полигон не попадает и с Trophy Road не связан: открывается
 * он только из отладки (`__dev()`), потому что и нужен только тому, кто правит
 * игру. Отсюда же и его единственное правило — ничему не мешать: ни победы,
 * ни поражения, ни выбывания здесь нет, иначе замер обрывался бы на середине.
 */
export class Dev {
  constructor(game) {
    this.id = 'dev';
    this.game = game;
    this.intro = 0;        // полигон начинается сразу: ждать тут нечего
    this.spawned = [];     // всё, что поставила панель, — чтобы было что убрать
  }

  spawn(heroId, level = 1) {
    this.game.addBrawler({
      hero: getHero(heroId), x: START.x, y: START.y,
      isPlayer: true, name: 'ТЫ', team: 0, level,
    });
    this.game.cam.follow(START.x, START.y, this.game.map);
  }

  /**
   * Одеть бойца: звёздная сила и скин. Сила работает только с девятого
   * уровня (как в матче, `Game.equipStarPowers`), поэтому ниже неё молча
   * пропускается — иначе в панели можно было бы «включить» то, чего в бою
   * не бывает. Скин — только картинка, уровень ему не нужен.
   */
  dress(b, { starPower = '', skin = '' } = {}) {
    b.starPower = b.level >= STAR_LEVEL && starPowerOf(b.hero, starPower) ? starPower : '';
    const id = skinOf(b.hero.id, skin) ? skin : '';
    b.skinId = id;
    b.skin = lookOf(b.hero, id);
  }

  /**
   * Сменить бойца игрока, не выходя из комнаты: на том же месте и с тем же
   * прицелом. Новый боец рождается заново (здоровье, патроны, заряд — всё
   * с нуля), потому что половина его состояния выставляется при рождении, и
   * перекрасить старого в нового было бы враньём. Место в массиве и id —
   * прежние: игрок всегда нулевой, на этом держится порядок обновления.
   */
  become(heroId, { level = 9, starPower = '', skin = '' } = {}) {
    const game = this.game;
    const old = game.player;
    const at = old ? { x: old.x, y: old.y, aim: old.aim } : { ...START, aim: 0 };
    if (old) game.brawlers = game.brawlers.filter((b) => b !== old);
    for (const k of TRAILS) if (game[k]) game[k].length = 0;
    const b = game.addBrawler({
      id: old ? old.id : 0, hero: getHero(heroId), x: at.x, y: at.y,
      isPlayer: true, name: 'ТЫ', team: 0, level,
    });
    game.brawlers.splice(game.brawlers.indexOf(b), 1);
    game.brawlers.unshift(b);
    b.aim = at.aim;
    this.dress(b, { starPower, skin });
    return b;
  }

  /**
   * Ряд болванок одного бойца: базовый облик и все его скины, слева направо.
   * Скины сравнивают глазами, и рядом это делается за секунду, а по одному
   * через панель — за минуту и по памяти.
   */
  wardrobe(heroId, { foe = true, level = 9 } = {}) {
    const game = this.game;
    const p = game.player;
    const ids = ['', ...skinsOf(heroId).map((s) => s.id)];
    const side = p.aim + Math.PI / 2;
    ids.forEach((id, i) => {
      const off = (i - (ids.length - 1) / 2) * GAP;
      const b = this.put(heroId, { foe, level });
      b.x = p.x + Math.cos(p.aim) * DROP * 1.6 + Math.cos(side) * off;
      b.y = p.y + Math.sin(p.aim) * DROP * 1.6 + Math.sin(side) * off;
      b.devSpot = { x: b.x, y: b.y };
      this.dress(b, { skin: id });
    });
  }

  /**
   * Поставить бойца перед игроком. `bot` — со своим ИИ, иначе болванка:
   * стоит, смотрит на игрока и держит удар, сколько понадобится.
   */
  put(heroId, { bot = false, foe = true, level = 9, skill = 0.75, starPower = '', skin = '' } = {}) {
    const game = this.game;
    const p = game.player;
    const ang = p.aim;
    const b = game.addBrawler({
      hero: getHero(heroId),
      x: p.x + Math.cos(ang) * DROP,
      y: p.y + Math.sin(ang) * DROP,
      name: bot ? 'БОТ' : 'БОЛВАНКА',
      team: foe ? 1 : 0, ally: !foe,   // кольцо и полоска — по «за нас», как у всех
      level,
      bot: bot ? makeBot(skill, game.botRng()) : null,
      color: bot ? undefined : '#8d97a6',   // серая: болванку не путают с бойцом
    });
    b.aim = ang + Math.PI;                  // смотрит на того, кто её поставил
    if (!bot) { b.hp = b.maxHp = DUMMY_HP; }
    b.devSpot = { x: b.x, y: b.y };         // сюда его и вернём, если убьют
    this.dress(b, { starPower, skin });
    this.spawned.push(b);
    return b;
  }

  /** Убрать всех, кого поставили. Игрока — никогда. */
  clear() {
    const game = this.game;
    for (const b of this.spawned) b.alive = false;
    game.brawlers = game.brawlers.filter((b) => b.isPlayer || !this.spawned.includes(b));
    this.spawned.length = 0;
  }

  update(dt) {
    const game = this.game;
    /* Никто не выбывает: и игрок, и болванки встают там же, где стояли.
       Полигон, который кончается, не полигон. */
    for (const b of game.brawlers) {
      if (b.alive) continue;
      b.deathT += dt;
      if (b.deathT < BACK) continue;
      const spot = b.isPlayer ? START : (b.devSpot || START);
      game.respawn(b, spot.x, spot.y, 0.5);
    }
  }

  respawnLeft(b) { return Math.max(0, BACK - b.deathT); }

  /* Рисовать полигону нечего: ни зоны, ни счёта. Пустые методы нужны
     потому, что эти два движок зовёт без проверки — у всех настоящих
     режимов рисовать есть что. */
  drawZone() {}
  drawHud() {}
}
