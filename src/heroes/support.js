import { fireBullet } from '@as/entities/projectile.js';
import { spawnZone } from '@as/entities/zone.js';
import { spawnOrb, lobSpot } from '@as/entities/orb.js';
import { SPEED } from '@as/heroes/speed.js';

/* Священный свет — сгусток, летящий по курсу: 5 тайлов, 8.3 тайла/с. Он
   сменил поворотный луч, который за 0.28 с проходил весь конус и бил всех,
   кто в нём стоял на старте: увернуться было нечем, и целиться тоже —
   достаточно было смотреть в сторону врага. Сгусток видно в полёте, и от
   него уходят шагом в сторону; зато он пробивает бойцов насквозь и задевает
   каждого один раз, поэтому в свалке по-прежнему бьёт сразу нескольких, а
   в дуэли надо упреждать. Урон от дистанции не зависит.
   r 22: с узкой линией вместо конуса Аурис мазал бы вдвое чаще, а не дрался
   слабее, — поперёк сгусток шире бойца почти в полтора раза. */
const BOLT = { range: 240, speed: 400, r: 22 };   // 5 тайлов

/* Родник: поле того же радиуса, что и раньше, и то же лечение за жизнь
   (3000), но редкими крупными тиками раз в секунду, и первый — сразу при
   падении, крупнее прочих. Частые мелкие тики лечили «фоном», и было не
   видно, что лечит именно поле; редкий тик виден кольцом и цифрой.
   Бросок — навесом через стены, как у Артиллерии: поддержке надо дотянуться
   до союзника за укрытием, а не только до того, кто стоит на виду. Зато
   недалеко, на 4 тайла: через стену — да, через полкарты — нет. */
const ZONE = { r: 130, life: 5, tick: 1, heal0: 800, heal: 550, range: 192, fly: 0.42 };   // бросок на 4 тайла

/**
 * Класс «Поддержка». Сам по себе дерётся слабо и неторопливо: его сила —
 * в поле, которое он бросает своим, и в том, чтобы держаться за их спинами.
 * В одиночной свалке он выживает, а не побеждает, — и это нарочно.
 */
export default {
  id: 'support',
  name: 'АУРИС',
  cls: 'Поддержка',
  rarity: 'superrare',
  color: '#7ee06a',
  skin: { hat: 'haloGlow', eyes: 'happy', acc: 'pilgrimPack', wpn: 'crystalStaff', body: 'robe' },

  desc: 'Аурис светится с рождения — буквально. В детстве его не могли потерять в темноте, в школе не пускали сидеть у проектора, а на ночёвках просили дышать потише. Теперь он работает поддержкой: светит своим, слепит чужих и искренне обижается, когда его называют ночником.',
  attackName: 'СВЯЩЕННЫЙ СВЕТ',
  attackDesc: 'Аурис пускает сгусток света. Он летит прямо, не быстро, и пролетает сквозь бойцов, задевая каждого один раз. От него можно уйти шагом в сторону, а в строю он бьёт сразу нескольких.',
  superName: 'РОДНИК',
  superDesc: 'Аурис бросает святой шар прямо через стены. Там, куда он упал, открывается целебное поле на пять секунд — оно лечит своих раз в секунду, и первый раз сильнее всех.',

  /* Обе силы продолжают его роль, а не превращают в стрелка: одна делает
     полезной для команды обычную атаку, вторая — позволяет полю не только
     держать своих, но и выгонять из него чужих. */
  starPowers: [
    {
      id: 'warmlight', name: 'ТЁПЛЫЙ СВЕТ', icon: 'warmlight',
      desc: 'Священный свет лечит союзников, сквозь которых пролетел, на {mendHeal} — каждого один раз за атаку.',
    },
    {
      id: 'scorch', name: 'ОБЖИГАЮЩАЯ АУРА', icon: 'scorch',
      desc: 'Родник на каждом тике наносит врагам в поле {burnDmg} урона.',
    },
  ],

  aimShape: 'line',
  superAim: { type: 'lob', radius: ZONE.r, range: ZONE.range, heal: true },

  /* Баланс в тайлах (тайл = 48 px): скорость средняя, дальность 5 тайлов.
     Цифры урона и патронов прежние: уворачиваемым стал сам удар, а не его
     сила. Если сгусток начнёт мазать слишком часто — править r у BOLT, а
     не dmg. */
  stats: {
    hp: 7600,
    speed: SPEED.med,
    ammo: 3,
    reload: 1.8,
    fireCd: 0.6,
    range: BOLT.range,
    dmg: 1300,
    aimWidth: BOLT.r * 2,  // прицел — полоса ровно той ширины, в которой сгусток задевает
    bulletSpeed: BOLT.speed,   // по ней бот берёт упреждение
    superHeal: ZONE.heal,  // за тик поля
    superTick: ZONE.tick,
    superHealTotal: ZONE.heal0 + ZONE.heal * (Math.ceil(ZONE.life / ZONE.tick) - 1),   // 3000
    superNeed: 100,
    superGain: 1.0,
    superCd: 3.0,
    botRange: 190,
    superRange: ZONE.range,

    /* Тёплый свет: 400 — на девятом уровне, где сила только и есть. */
    mendHeal: 400,
    /* Обжигающая аура */
    burnDmg: 220,
  },

  attack(game, b, ang) {
    const s = b.hero.stats;
    fireBullet(game, b, ang, {
      speed: s.bulletSpeed, range: s.range, r: BOLT.r, dmg: s.dmg,
      color: '#fff3b0', visual: 'holy', pierce: true,
      mend: b.starPower === 'warmlight' ? s.mendHeal : 0,
    });
    /* Вспышка на посохе и россыпь вперёд по курсу: выстрел начинается
       светом, а не просто появлением снаряда. */
    const mx = b.x + Math.cos(ang) * b.r * 1.1, my = b.y + Math.sin(ang) * b.r * 1.1;
    game.fx.burst(mx, my, '#ffffff', 5, 110, 0.2);
    game.fx.ring(b.x, b.y, '#fff3b0', b.r * 0.4, b.r * 1.3, 0.2);
    game.fx.ring(mx, my, '#8bffd0', BOLT.r * 0.4, BOLT.r * 1.8, 0.24);
    game.fx.burst(mx, my, '#fff3b0', 7, 150, 0.3);
    for (let i = -1; i <= 1; i++) game.fx.charge(mx, my, i ? '#8bffd0' : '#ffffff', BOLT.r * 1.8);
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const burn = b.starPower === 'scorch' ? s.burnDmg : 0;
    /* Навесом: точка берётся по курсору и стен не замечает. Замаха нет — всё
       время полёта Аурис свободен, на нём висит один откат супера. */
    const spot = lobSpot(game.map, b, ang, ZONE.range);
    spawnOrb(game, {
      x0: b.x + Math.cos(ang) * b.r * 0.8,
      y0: b.y + Math.sin(ang) * b.r * 0.8 - 8,
      x: spot.x, y: spot.y,
      time: ZONE.fly, r: 12, color: '#8bffd0', owner: b,
      onLand(g, o) {
        /* Столб при падении — вспышка, а не прожектор: в бою он перекрывал
           бойцов под собой, поэтому свечение приглушено. */
        g.fx.beacon(o.tx, o.ty, '#eaffd8', ZONE.r * 0.6, 0.8, 0.5);
        g.fx.ring(o.tx, o.ty, '#ffffff', 4, ZONE.r * 0.65, 0.3);
        g.fx.ring(o.tx, o.ty, '#8bffd0', 10, ZONE.r, 0.5);
        g.fx.burst(o.tx, o.ty, '#eaffd8', 14, 200, 0.5);
        g.cues.shake(1.8, b);
        spawnZone(g, {
          x: o.tx, y: o.ty, r: ZONE.r, life: ZONE.life, tick: ZONE.tick,
          heal0: ZONE.heal0, heal: ZONE.heal, burn,
          friendly: true, color: '#8bffd0', icon: 'holy', owner: b,
        });
      },
    });
    game.fx.ring(b.x, b.y, '#8bffd0', b.r * 0.5, b.r * 1.5, 0.3);
  },
};
