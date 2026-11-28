import { fireBullet } from '@as/entities/projectile.js';
import { explode } from '@as/entities/blast.js';
import { schedule, startJump, jumpSpot, addGuard, superDmgOf } from '@as/entities/brawler.js';
import { SPEED } from '@as/heroes/speed.js';

/* Три коржика уходят слева направо с паузой GAP. Полуугол SPREAD подобран так,
   чтобы на всей дальности в одну цель могли зайти все три: крайний коржик на
   трёх клетках отходит от оси на 144 × sin 0.18 ≈ 26 px, а попадает он, пока
   до центра цели не больше 17 + 9. При прежних 0.28 крайние на краю дальности
   проходили мимо, и Полная тарелка случалась только в упор. */
const COOKIES = 3;
const SPREAD = 0.18;
const GAP = 0.07;
const JUMP = { range: 288, time: 0.5, radius: 58, arc: 70 };   // 6 тайлов, воронка 1.2 тайла

/**
 * Коржик — второй Убийца. Сайлас бьёт собой и тратит всё за один заход;
 * Коржик стреляет, но в упор: три коржика на три клетки — это дальность,
 * с которой уже видно лицо. Добираться туда ему помогают ноги (очень быстрый)
 * и Абордаж — прыжок через стены прямо в драку.
 *
 * Прыжок честный в обе стороны: пока Коржик в воздухе, место приземления
 * нарисовано на земле для всех. Кто успел отойти из круга — урона не получит.
 */
export default {
  id: 'korzhik',
  name: 'КОРЖИК',
  cls: 'Убийца',
  rarity: 'mythic',
  color: '#f39a3d',
  skin: { hat: 'beskozyrka', eyes: 'cat', acc: 'tail', wpn: 'tray', body: 'vest' },

  desc: 'Коржик ходил юнгой на королевском фрегате и отвечал за сухари для дальнего плавания. Он настолько увлёкся данным делом, что ими можно было отстреливаться. С тех пор карманы набиты выпечкой, а в любую драку он прыгает первым: коты всегда приземляются на лапы.',
  attackName: 'ГОРЯЧАЯ ВЫПЕЧКА',
  attackDesc: 'Три коржика один за другим слева направо узким веером на три клетки. Вблизи в одного врага заходят все три.',
  superName: 'АБОРДАЖ',
  superDesc: 'Прыжок в выбранную точку на шесть клеток — прямо через стены. Место приземления видно всем, и каждый, кто в нём останется, получает урон.',

  /* Обе силы про то же, что и сам боец: подойти и отдать всё в одного.
     Полная тарелка награждает точность в упор, а не дальний выстрел;
     На четыре лапы делает прыжок в толпу не самоубийством, но ненадолго. */
  starPowers: [
    {
      id: 'fullplate', name: 'ПОЛНАЯ ТАРЕЛКА', icon: 'fullplate',
      desc: 'Если все три коржика одной атаки попали в одного врага, третий наносит {+plateDmg%} урона.',
    },
    {
      id: 'fourpaws', name: 'НА ЧЕТЫРЕ ЛАПЫ', icon: 'fourpaws',
      desc: 'В прыжке Абордажа Коржик не получает урона, а после приземления ещё {pawsTime} с получает на {pawsArmor%} меньше.',
    },
  ],

  aimShape: 'cone',
  superAim: { type: 'jump', range: JUMP.range, radius: JUMP.radius },

  /* Баланс в тайлах (тайл = 48 px): скорость очень быстрая, дальность 3 тайла.
     Здоровья меньше, чем у Сайласа: 6600 против 6800. Прыжок
     через стены и так дарит ему выбор, когда вступать в драку, а плотный
     и быстрый боец, который сам выбирает момент, переигрывал всех. */
  stats: {
    hp: 6600,
    speed: SPEED.vfast,  // единственный очень быстрый: дальность в три клетки надо ещё добежать
    ammo: 3,
    reload: 1.5,
    fireCd: 0.35,        // три коржика вылетают за 0.14 с — пауза после связки чуть длиннее её
    range: 144,          // 3 тайла
    dmg: 1950,           // связка; за коржик — dmg / pellets, 650
    pellets: COOKIES,
    spread: SPREAD,      // полуугол веера, по нему же рисуется прицел
    bulletSpeed: 560,
    /* Прыжок — вход в драку, а не убийство: добивать приходится коржиками,
       в упор и на виду. */
    superDmg: 1000,
    superNeed: 100,
    superGain: 0.65,     // около четырёх полных связок до Абордажа
    superCd: 2.0,
    botRange: 110,
    superRange: JUMP.range,

    /* Полная тарелка */
    plateDmg: 0.5,
    /* На четыре лапы */
    pawsTime: 2,
    pawsArmor: 0.35,
  },

  attack(game, b, ang) {
    const s = b.hero.stats;
    const plate = new Map();   // сколько коржиков этой связки попало в каждого
    const full = b.starPower === 'fullplate';
    for (let i = 0; i < COOKIES; i++) {
      /* Слева направо относительно прицела: в экранных координатах y смотрит
         вниз, и «левее прицела» — это меньший угол. */
      const a = ang + (i - (COOKIES - 1) / 2) * SPREAD;
      const throwCookie = () => {
        if (!b.alive || b.jump) return;
        fireBullet(game, b, a, {
          dmg: s.dmg / s.pellets, speed: s.bulletSpeed, range: s.range, r: 9,
          color: '#f2b75a', visual: 'cookie',
          hitMul(target) {
            const n = (plate.get(target) || 0) + 1;
            plate.set(target, n);
            return full && n === COOKIES ? 1 + s.plateDmg : 1;
          },
        });
      };
      if (i === 0) throwCookie();
      else schedule(b, GAP * i, throwCookie);
    }
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const paws = b.starPower === 'fourpaws';
    const spot = jumpSpot(game.map, b, ang, JUMP.range);
    startJump(b, {
      x: spot.x, y: spot.y, time: JUMP.time, arc: JUMP.arc,
      immune: paws,
      onLand(g, me) {
        explode(g, {
          x: me.x, y: me.y, r: JUMP.radius, dmg: superDmgOf(me),
          /* Без отбрасывания: разбросанные прыжком враги уходили из трёх
             клеток, и приземление в упор теряло смысл. */
          owner: me, charge: 0.25, crateDmg: 0, color: '#ffd06b',
        });
        if (paws) addGuard(me, s.pawsArmor, s.pawsTime);
        g.fx.ring(me.x, me.y, '#ffd06b', me.r * 0.6, JUMP.radius + 10, 0.35);
        for (let i = 0; i < 10; i++) g.fx.puff(me.x, me.y + me.r * 0.5, (i / 10) * Math.PI * 2, 160);
        g.cues.shake(4, me);
      },
    });
    game.fx.puff(b.x, b.y + b.r * 0.5, -Math.PI / 2, 90);
  },
};
