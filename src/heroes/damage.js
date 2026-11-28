import { fireBullet } from '@as/entities/projectile.js';
import { addHaste, superDmgOf } from '@as/entities/brawler.js';
import { SPEED } from '@as/heroes/speed.js';

const PELLETS = 6;
const SPREAD = 0.26;         // полуугол разлёта дроби, рад (~15°)
/* Перегрузка бьёт недалеко нарочно: дробины проламывают стену и гаснут,
   а короткая дальность не даёт им после пролома долететь до того, кто за
   стеной стоял. Четыре клетки — ровно «подошёл и отдал в упор». */
const SUPER = { pellets: 11, spread: 0.36, range: 192, knock: 100 };

/**
 * Класс «Урон»: самый простой боец в ростере и лучший первый герой.
 * Одна кнопка, одна идея — подойти и высыпать дробь.
 *
 * Вся его сила — в упоре. Урон за дробину от дистанции не зависит (с края
 * просто долетает меньше дроби), зато заряд супера зависит: дробина,
 * попавшая вблизи, копит его в nearCharge раз быстрее. Отсюда цепочка
 * «Перегрузка → атака → атака → Перегрузка», которая работает только
 * вплотную; с пяти клеток супер копится так же неторопливо, как раньше.
 * Отбрасывание у Перегрузки маленькое по той же причине: отброшенная цель
 * уже не в упоре, и цепочка рвалась бы на первом же звене.
 */
export default {
  id: 'damage',
  name: 'АМПЕР',
  cls: 'Урон',
  rarity: 'starter',
  color: '#ff8c42',
  skin: { hat: 'bandana', eyes: 'plain', acc: 'backpack', wpn: 'coilShotgun' },

  desc: 'Ампер был подмастерьем придворного изобретателя и отвечал за самую важную часть опытов: чтобы они громко заканчивались. Когда мастерскую закрыли, он унёс рюкзак батарей и дробовик, который он заряжает всем, что искрит. Его кузен Вольт бьёт молнией через всю карту, но Ампер считает, что это пустая трата тока: гораздо надёжнее подойти и отдать всё в упор.',
  superName: 'ПЕРЕГРУЗКА',
  superDesc: 'Одиннадцать дробин широким веером на четыре клетки. Дробины проламывают стены, но гаснут о первую же. Вплотную заряжает следующую Перегрузку почти наполовину.',
  attackName: 'КАРТЕЧЬ',
  attackDesc: 'Шесть дробин веером на пять клеток. Вплотную заходит вся дробь и быстро копит Перегрузку, с края дальности долетает половина.',

  /* Обе силы достраивают цепочку в упор, а не дают урона с дистанции.
     Короткое замыкание не даёт задетому выйти из упора ногами, Импульс даёт
     догнать того, кто вышел. */
  starPowers: [
    {
      id: 'shortcircuit', name: 'КОРОТКОЕ ЗАМЫКАНИЕ', icon: 'shortcircuit',
      desc: 'Враги, задетые Перегрузкой, замедляются на {shortSlow} с.',
    },
    {
      id: 'impulse', name: 'ИМПУЛЬС', icon: 'impulse',
      desc: 'После Перегрузки Ампер {impulseTime} с бежит на {impulseSpeed%} быстрее.',
    },
  ],

  aimShape: 'cone',
  superAim: { type: 'cone', spread: SUPER.spread, range: SUPER.range },

  /* Баланс в тайлах (тайл = 48 px): скорость средняя, дальность 4.5 тайла.
     Здоровья как у Ауриса: боец, которому надо дойти до упора, должен
     переживать дорогу. */
  stats: {
    hp: 7600,
    speed: SPEED.med,
    ammo: 3,
    reload: 1.30,
    fireCd: 0.40,
    range: 216,        // 4.5 тайла
    dmg: 2400,         // залп; за дробину — dmg / pellets, 400
    pellets: PELLETS,
    superDmg: 450,     // за дробину Перегрузки
    superPellets: SUPER.pellets,
    spread: SPREAD,    // полуугол конуса, по нему же рисуется прицел
    bulletSpeed: 700,
    superNeed: 100,
    superGain: 0.35,   // с дистанции супер копится небыстро — ускоряет его только упор
    /* Заряд вблизи. Атака в упор даёт около 41%, Перегрузка в упор — около 43%:
       после супера хватает двух атак, а не шести. К farDist множитель сходит
       к единице, и с края дальности всё как было. */
    nearCharge: 2.5,
    nearDist: 96,      // 2 тайла
    farDist: 192,      // 4 тайла
    superChargeMul: 0.5,  // доля заряда за урон самой Перегрузки
    superCd: 2.0,
    botRange: 175,
    superRange: 180,   // бот жмёт Перегрузку, когда цель в её четырёх клетках

    /* Короткое замыкание */
    shortSlow: 2.5,    // на столько секунд Перегрузка замедляет задетых
    /* Импульс */
    impulseTime: 2,
    impulseSpeed: 0.25,
  },

  attack(game, b, ang) {
    const s = b.hero.stats;
    for (let i = 0; i < PELLETS; i++) {
      const k = (i / (PELLETS - 1)) * 2 - 1;   // от -1 до 1
      fireBullet(game, b, ang + k * SPREAD, {
        dmg: s.dmg / s.pellets, speed: s.bulletSpeed * (1 + Math.abs(k) * 0.05),
        range: s.range, r: 7, color: '#ffc27a',
        nearCharge: s.nearCharge, nearDist: s.nearDist, farDist: s.farDist,
      });
    }
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const volley = new Set();   // клетки, снесённые этой Перегрузкой, — см. projectile.js
    for (let i = 0; i < SUPER.pellets; i++) {
      const k = (i / (SUPER.pellets - 1)) * 2 - 1;
      fireBullet(game, b, ang + k * SUPER.spread, {
        dmg: superDmgOf(b), speed: 780, range: SUPER.range, r: 9,
        color: '#fff36b', visual: 'lightning', knock: SUPER.knock, crateDmg: 3000,
        charge: s.superChargeMul, nearCharge: s.nearCharge, nearDist: s.nearDist, farDist: s.farDist,
        breakWalls: true, volley,
        slow: b.starPower === 'shortcircuit' ? s.shortSlow : 0,
      });
    }
    if (b.starPower === 'impulse') addHaste(b, 1 + s.impulseSpeed, s.impulseTime);
    game.fx.ring(b.x, b.y, '#fff36b', b.r, b.r + 90, 0.35);
    game.cues.shake(4, b);
  },
};
