import { spawnWave } from '@as/entities/wave.js';
import { addHaste, healMul, isFoe, starMul } from '@as/entities/brawler.js';
import { angDiff } from '@as/core/math.js';
import { SPEED } from '@as/heroes/speed.js';

/* Побудка: широкий сигнал конусом. Урон от дистанции не зависит (near 1) —
   у поддержки нет повода подходить вплотную, а спад наказывал бы ровно того,
   кто держится за спинами. Фронт идёт до края 0.6 с, как у волны Мороза:
   прежний сигнал за треть секунды читался мгновенным выстрелом, и широкий
   конус в придачу к нему не оставлял врагу шанса отойти. */
const WAKE = { range: 240, spread: 0.44, speed: 400, wind: 0.06 };   // 5 тайлов

/* Общий сбор: в полтора раза дальше и шире Побудки и срабатывает сразу —
   без вдоха и без бегущего фронта: лечение, которое приходит через полсекунды,
   опаздывает ровно к тому союзнику, ради которого жали. По той же причине
   сквозь стены: свой за углом — главный, кого надо спасать. Врагов Супер
   не трогает, так что стену ему не за что уважать. */
const RALLY = { range: WAKE.range * 1.5, spread: WAKE.spread * 1.5 };   // 7.5 тайла

/* Сколько длятся надутые щёки и дрожание флажков после сигнала — картинка,
   ни на что в бою не влияет. */
const BLOW = { wake: 0.3, rally: 0.7 };

/**
 * Класс «Поддержка», второй после Ауриса и устроенный наоборот: Аурис лечит
 * полем, куда его положили, а Трубик — той же атакой, которой бьёт. Один
 * сигнал из горна ранит врагов в конусе и лечит своих в нём же, поэтому
 * играть им — значит стоять так, чтобы в конус попадали и те, и другие.
 * Супер — тот же сигнал, только громче: шире, дальше, сразу и сквозь стены
 * лечит всех своих, включая самого трубача, а врагов не трогает вовсе.
 */
export default {
  id: 'trubik',
  name: 'ТРУБИК',
  cls: 'Поддержка',
  rarity: 'rare',
  /* Латунь горна, а не цвет кожи: этим цветом красятся аура баффа, осколки
     при смерти и команда в меню, и телесная аура на траве не читалась бы.
     Горн — его главный признак, пусть и бафф говорит, чей он. */
  color: '#efc24e',
  /* Облик D из mockups/trubik-concepts.html, нарисован в render/trubik.js:
     синяя бандана в горох, рыжий чуб, зелёная жилетка в заплатках, рваные
     штаны, вещмешок с флажком и латунный горн с флажками на шнурке.
     tone — кожа: ею же рисуются руки, а не цветом бойца. */
  skin: { hat: 'dotBandana', eyes: 'bugler', acc: 'duffel', wpn: 'horn', body: 'patchwork', tone: '#f2c29b', hair: '#d8622a' },

  desc: 'Корабельный горнист, который однажды перепутал сигнал «тревога» с сигналом «обед» и с тех пор трубит оба сразу — на всякий случай. Горн он собрал сам из того, что отвалилось от корабля, флажки нашил из чужих рубашек, а подъём играет так, что просыпается соседний флот.',
  attackName: 'ПОБУДКА',
  attackDesc: 'Трубик дует в горн, и сигнал расходится широким конусом: врагов ранит, а своих, до кого долетел, лечит. Каждого задевает один раз, стены сигнал не пропускают.',
  superName: 'ОБЩИЙ СБОР',
  superDesc: 'Громкий сигнал в полтора раза шире и дальше обычного, и слышно его даже за стенами. Врагов не трогает вовсе, зато всех своих в конусе — и самого Трубика — мгновенно лечит.',

  starPowers: [
    {
      id: 'march', name: 'БОЕВОЙ МАРШ', icon: 'march',
      desc: 'Союзник, которого вылечила Побудка, на {marchTime} с получает {+marchSpeed%} скорости. Один и тот же — не чаще раза в {marchCd} с.',
    },
    {
      id: 'fullhorn', name: 'ПОЛНЫЙ ГОРН', icon: 'fullhorn',
      desc: 'Общий сбор лечит тех, у кого меньше половины здоровья, на {fullHorn} вместо обычного.',
    },
  ],

  aimShape: 'cone',
  /* heal — прицел супера про своих: быстрый клик наводит его туда, где он
     вернёт больше здоровья (healAim ниже), а не в ближайшего врага. */
  superAim: { type: 'cone', spread: RALLY.spread, range: RALLY.range, heal: true },

  /* Баланс в тайлах (тайл = 48 px): скорость средняя, дальность 5 тайлов,
     Супер — 7.5. Урон и лечение растут с уровнем одним множителем: к
     девятому 1200 урона, 720 лечения атакой и 2300 Супером. */
  stats: {
    hp: 7200,
    speed: SPEED.med,
    ammo: 3,
    reload: 1.7,
    fireCd: 0.55,
    range: WAKE.range,
    dmg: 1300,
    spread: WAKE.spread,     // полуугол конуса, по нему же рисуется прицел
    mend: 600,               // лечение союзнику Побудкой
    bulletSpeed: WAKE.speed, // по ней бот берёт упреждение
    superNeed: 100,
    superGain: 1.0,
    /* Заряд и за лечение, по той же ставке, что за урон: поддержка, которая
       весь бой держится за своими и лечит их, иначе копила бы Супер только
       теми редкими сигналами, что долетели до врага. */
    healCharge: 1.0,
    superHealTotal: 2300,    // лечение Общим сбором каждому в конусе
    superCd: 2.5,
    botRange: 205,
    superRange: RALLY.range,

    /* Боевой марш */
    marchSpeed: 0.15,
    marchTime: 1.5,
    marchCd: 3,
    /* Полный горн — на девятом уровне, где сила только и есть. */
    fullHorn: 3000,
  },

  /* Щёки и флажки после сигнала: hornT тает сам, рендер берёт из него силу
     «дутья». Своего таймера у бойца нет, поэтому держит его этот хук. */
  tick(game, b, dt) {
    if (b.hornT > 0) b.hornT = Math.max(0, b.hornT - dt);
  },

  attack(game, b, ang) {
    const s = b.hero.stats;
    const march = b.starPower === 'march';
    spawnWave(game, b, ang, {
      range: s.range, spread: s.spread, speed: s.bulletSpeed, wind: WAKE.wind,
      dmg: s.dmg, near: 1, far: 1,
      heal: s.mend, healCharge: s.healCharge,
      onHeal: march ? (g, t, got) => marchOn(g, b, t, got) : null,
      color: '#ffffff', visual: 'horn', fade: 0.3,
    });
    blow(b, BLOW.wake);
  },

  onSuper(game, b, ang) {
    const s = b.hero.stats;
    const full = b.starPower === 'fullhorn' ? fullHornHeal(b) : 0;
    spawnWave(game, b, ang, {
      range: RALLY.range, spread: RALLY.spread, instant: true, walls: false,
      dmg: 0, heal: s.superHealTotal, self: true, big: true,
      healFor: full ? (t, heal) => (t.hp < t.maxHp / 2 ? full : heal) : null,
      color: '#7dffa8', visual: 'horn', fade: 0.5,
    });
    blow(b, BLOW.rally);
    game.fx.ring(b.x, b.y, '#7dffa8', b.r * 0.5, b.r * 1.6, 0.35);
  },

  healAim,
};

/* Лечение Полного горна у этого бойца. Это число силы, поэтому растёт
   только от кубов (`starMul`), а не от уровня, как обычное лечение. */
const fullHornHeal = (b) => b.hero.stats.fullHorn * starMul(b);

function blow(b, time) {
  b.hornT = time;
  b.hornDur = time;
}

/* Боевой марш: ускорение союзнику, которого Побудка на самом деле вылечила.
   Полного здоровья сигнал не прибавил — и марша нет: сила про то, чтобы
   раненый успел уйти или догнать, а не про бесплатный разгон всей команды. */
function marchOn(game, b, t, got) {
  if (got <= 0 || t === b) return;
  if (game.time < (t.marchReadyAt ?? 0)) return;
  const s = b.hero.stats;
  t.marchReadyAt = game.time + s.marchCd;
  addHaste(t, 1 + s.marchSpeed, s.marchTime, 'march');
}

/**
 * Куда трубить Общий сбор, чтобы вернуть больше здоровья. Кандидаты — угол
 * на каждого союзника в досягаемости; цена угла — сколько здоровья вернётся
 * всем, кого накроет конус, плюс самому Трубику (его сигнал лечит всегда,
 * куда ни дуй). Возвращает точку, куда целиться, и цену; если лечить некого,
 * кроме себя, точка — сам боец.
 */
function healAim(game, b) {
  const s = b.hero.stats;
  const heal = s.superHealTotal * healMul(b);
  const full = b.starPower === 'fullhorn' ? fullHornHeal(b) : 0;
  const gain = (t) => Math.min(t.maxHp - t.hp, full && t.hp < t.maxHp / 2 ? full : heal);
  const reach = RALLY.range;
  // стены не в счёт: Общий сбор их не замечает
  const mates = game.brawlers.filter((t) => t !== b && t.alive && !isFoe(b, t)
    && Math.hypot(t.x - b.x, t.y - b.y) <= reach + t.hitR);
  const own = gain(b);
  let best = { x: b.x, y: b.y, value: own };
  for (const c of mates) {
    const ang = Math.atan2(c.y - b.y, c.x - b.x);
    let value = own;
    for (const t of mates) {
      const d = Math.hypot(t.x - b.x, t.y - b.y);
      const a = Math.atan2(t.y - b.y, t.x - b.x);
      // с запасом внутрь: пока палец отпускает кнопку, союзник делает шаг
      if (Math.abs(angDiff(ang, a)) > RALLY.spread * 0.85) continue;
      if (d > reach) continue;
      value += gain(t);
    }
    if (value > best.value) best = { x: c.x, y: c.y, value };
  }
  return best;
}
