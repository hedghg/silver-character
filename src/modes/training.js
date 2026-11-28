import { TH, rr, circ, ink } from '@as/render/theme.js';
import { getHero } from '@as/heroes/index.js';
import { spawnCube } from '@as/entities/pickup.js';
import { lineOfSight } from '@as/world/collision.js';
import { TAU } from '@as/core/math.js';

/* Посты болванок и отметки — в мировых координатах карты training_yard.
   Числа не случайные: ближняя стоит в трёх тайлах, дальняя в девяти.
   Три — дистанция, на которой клик с авто-прицелом и придуман; девять —
   та, на которой он уже почти бесполезен и приходится целиться руками.
   Весь шаг «зажми и отпусти» держится ровно на этой разнице. */
const START = { x: 600, y: 168 };
const MARK = { x: 984, y: 216 };    // отметка для шага с движением
const POST = {
  near: { x: 600, y: 312 },
  far: { x: 600, y: 600 },
  gun: { x: 600, y: 840 },
};
const BUSH = { x: 264, y: 600 };
const CRATE = { x: 360, y: 504 };

const DUMMY = 'tank';        // болванкам нужен только силуэт и запас здоровья
const GUN_DMG = 0.25;        // болванка-стрелок бьёт вчетверо слабее: это урок, а не казнь
const GUN_CD = 0.9;          // как часто она стреляет
const DUMMY_BACK = 2.0;      // через сколько секунд болванка возвращается на пост
const PLAYER_BACK = 1.5;     // и через сколько возвращается сам игрок

/**
 * Полигон. Не матч: ни таймера, ни поражения, ни счёта — только семь шагов,
 * каждый из которых засчитывается по факту сделанного, а не по нажатой кнопке.
 *
 * Учить приходится потому, что модель наводки в игре своя: выстрел уходит на
 * отпускании, короткий клик наводится сам, зажатие целится руками, супер живёт
 * на Shift. Всё это описано одной строкой в углу экрана, и по одной строке
 * никто этого не поймёт — человек кликнет, выстрел уйдёт не туда, куда он
 * смотрел, и вывод будет «игра не слушается», а не «я не так целюсь».
 *
 * Шаги устроены как проверка результата, а не как чтение: «попади три раза
 * зажатием» нельзя пройти, нажимая наугад. Провалить их тоже нельзя — счётчик
 * стоит на месте, пока не получится.
 */
export class Training {
  constructor(game) {
    this.id = 'training';
    this.game = game;
    this.step = 0;
    this.hits = 0;        // сколько раз выполнено условие текущего шага
    this.holdT = 0;       // накопленное время для шагов «продержись»
    this.doneT = 0;       // пауза между шагами, чтобы засчитанное успели заметить
    this.lastHeld = 0;    // сколько держали ЛКМ на последнем выстреле игрока
    this.dummies = [];
    this.gun = null;
    this.gunCd = 0;
    this.finished = false;
  }

  /* ---------- расстановка ---------- */

  spawn(heroId, level = 1) {   // трофеи полигону не нужны: противников тут нет
    const game = this.game;
    /* Полигон — единственное место, где болванки нарочно остаются первого
       уровня: по ним меряют собственный урон, и цифра должна расти вместе
       с прокачкой, а не стоять на месте. */
    game.addBrawler({
      hero: getHero(heroId), x: START.x, y: START.y,
      isPlayer: true, name: 'ТЫ', team: 0, level,
    });

    const hero = getHero(DUMMY);
    for (const [key, p] of Object.entries(POST)) {
      const d = game.addBrawler({
        hero, x: p.x, y: p.y, name: 'БОЛВАНКА', team: 1,
        color: '#8d97a6',                     // серая: её не должны путать с бойцом
      });
      d.post = key;
      d.aim = -Math.PI / 2;                   // смотрит на игрока, а не в небо
      this.dummies.push(d);
      if (key === 'gun') { this.gun = d; d.dmgMul *= GUN_DMG; }
    }
    game.cam.follow(game.player.x, game.player.y, game.map);
  }

  /* ---------- шаги ---------- */

  get current() { return STEPS[this.step] || null; }

  /** Условие шага выполнено ещё раз. */
  credit(n = 1) {
    const s = this.current;
    if (!s || this.doneT > 0) return;
    this.hits = Math.min(s.need, this.hits + n);
    if (this.hits >= s.need) this.finishStep();
  }

  finishStep() {
    const game = this.game;
    const s = this.current;
    this.doneT = 1.2;
    game.fx.beacon(game.player.x, game.player.y, TH.superReady, 40, 0.9);
    game.fx.floater(game.player.x, game.player.y - 62, s.cheer || 'ЕСТЬ!', TH.superReady, 30);
    game.onStepDone();
  }

  nextStep() {
    this.step++;
    this.hits = 0;
    this.holdT = 0;
    const s = this.current;
    if (!s) return this.complete();
    if (s.enter) s.enter(this, this.game);
  }

  complete() {
    if (this.finished) return;
    this.finished = true;
    this.game.endMatch(1.2);
  }

  /* Полигон проходят в одиночку, и итог у него один. */
  resultFor() {
    return { win: true, title: 'ПОЛИГОН ПРОЙДЕН',
      text: 'Наводка, укрытия и супер — всё, что нужно, чтобы не разбираться в этом под огнём.' };
  }

  /* ---------- ход ---------- */

  update(dt) {
    const game = this.game;
    const p = game.player;

    this.reviveDummies(dt);
    this.runGun(dt);

    // игрок на полигоне не выбывает: подождал полторы секунды и снова в строю
    if (!p.alive) {
      p.deathT += dt;
      if (p.deathT >= PLAYER_BACK) game.respawn(p, START.x, START.y, 1.5);
      return;
    }

    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) this.nextStep();
      return;
    }

    const s = this.current;
    if (!s) return;
    if (s.watch) s.watch(this, game, dt);
  }

  /** Болванка возвращается на свой пост: полигон не должен кончаться. */
  reviveDummies(dt) {
    for (const d of this.dummies) {
      if (d.alive) continue;
      d.deathT += dt;
      if (d.deathT >= DUMMY_BACK) {
        const p = POST[d.post];
        this.game.respawn(d, p.x, p.y, 0);
        d.aim = -Math.PI / 2;
      }
    }
  }

  /**
   * Болванка-стрелок работает не через ИИ, а вручную: на шаге про укрытие
   * нужно, чтобы огонь был предсказуемым и прекращался ровно тогда, когда
   * стена встала между вами. Бот с его характером и паузами тут только мешал бы.
   */
  runGun(dt) {
    const g = this.gun, p = this.game.player;
    if (!g || !g.alive) return;
    const active = this.current && this.current.id === 'cover' && this.doneT <= 0;
    if (!active || !p.alive) { g.wantFire = false; return; }

    const see = lineOfSight(this.game.map, g.x, g.y, p.x, p.y);
    g.aim = Math.atan2(p.y - g.y, p.x - g.x);
    this.gunCd -= dt;
    g.wantFire = false;
    if (see && this.gunCd <= 0) { this.gunCd = GUN_CD; g.wantFire = true; }
  }

  /** Сколько ждать возвращения — по этому числу HUD считает секунды. */
  respawnLeft(b) { return Math.max(0, PLAYER_BACK - b.deathT); }

  /* ---------- события ---------- */

  /* Клик от зажатия отличается только длительностью удержания, а до попадания
     эта величина не доживает: снаряд о ней ничего не знает. Поэтому запоминаем
     её на выстреле и читаем на попадании. Точность приблизительная — при двух
     снарядах в воздухе засчитается последний выстрел, — но для полигона с
     неподвижной болванкой этого хватает, а главное свойство сохраняется:
     кликом шаг про ручной прицел не пройти. */
  onShot(b) {
    if (b.isPlayer) this.lastHeld = b.shotHeld;
  }

  onHit(target, dmg, src) {
    if (!src || !src.isPlayer || target.team !== 1) return;
    const s = this.current;
    if (!s || !s.hit) return;
    s.hit(this, target);
  }

  onCubePicked(b) {
    if (b.isPlayer && this.current && this.current.id === 'crate') this.credit();
  }

  onSuper(b) {
    if (b.isPlayer && this.current && this.current.id === 'super') this.credit();
  }

  /** Ящик на полигоне роняет куб силы — иначе шаг про него нечем закончить. */
  onCrateBroken(x, y) {
    spawnCube(this.game, x, y, 0, 0);
  }

  onKill() {}

  /* ---------- отрисовка ---------- */

  /** Отметка шага лежит на земле: она подсказка, а не предмет. */
  drawFloor(ctx, t) {
    const s = this.current;
    const spot = s && s.spot;
    if (!spot) return;
    const pulse = 0.5 + Math.sin(t * 4) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = TH.superReady;
    circ(ctx, spot.x, spot.y, 30);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = TH.superReady;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 9]);
    ctx.lineDashOffset = -t * 40;
    circ(ctx, spot.x, spot.y, 44);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** Яда на полигоне нет — рисовать поверх мира нечего. */
  drawZone() {}

  drawHud(ctx, w) {
    const s = this.current;
    ctx.save();
    ctx.textAlign = 'center';

    const bw = 720, bx = (w - bw) / 2;
    ctx.fillStyle = TH.panel;
    rr(ctx, bx, 16, bw, s ? 84 : 52, 14); ctx.fill();

    ctx.fillStyle = '#9fb79a';
    ctx.font = 'bold 14px ' + TH.font;
    ctx.fillText(s ? 'ШАГ ' + (this.step + 1) + ' ИЗ ' + STEPS.length + ' · ' + s.title
                   : 'ПОЛИГОН', w / 2, 38);

    if (!s) { ctx.restore(); return; }

    ctx.fillStyle = this.doneT > 0 ? TH.superReady : '#ffffff';
    ctx.font = 'bold 21px ' + TH.font;
    // у шагов про управление свой текст для пальца: учат ровно тем жестам, что меняются
    ctx.fillText((this.game.input?.touchOn && s.touch) || s.text, w / 2, 66);

    ctx.fillStyle = '#cfe0c0';
    ctx.font = '15px ' + TH.font;
    ctx.fillText(s.count ? s.count(this) : (s.note || ''), w / 2, 90);

    ctx.restore();
  }
}

/**
 * Семь шагов. Порядок не декоративный: сначала ноги, потом две наводки —
 * от той, что прощает, к той, что требует, — потом карта как инструмент
 * (ящик, стена, куст) и только в конце супер. Так каждый следующий шаг
 * опирается на предыдущий, а не вводит всё сразу.
 */
const STEPS = [
  {
    id: 'move',
    title: 'ДВИЖЕНИЕ',
    text: 'WASD — дойди до отметки',
    touch: 'Левый джойстик — дойди до отметки',
    note: 'Разгон и разворот занимают время: боец весит, и это не лаг.',
    need: 1,
    spot: MARK,
    watch(m, game) {
      const p = game.player;
      if (Math.hypot(p.x - MARK.x, p.y - MARK.y) < 46) m.credit();
    },
  },
  {
    id: 'click',
    title: 'КЛИК — АВТО-ПРИЦЕЛ',
    text: 'Короткий клик ЛКМ — выстрел сам найдёт ближайшего',
    touch: 'Тап справа — выстрел сам найдёт ближайшего',
    cheer: 'ТАК И НАДО',
    need: 3,
    count: (m) => 'попаданий: ' + m.hits + ' из 3 · упреждения у клика нет, он для ближнего боя',
    hit(m, target) {
      if (target.post === 'near' && m.lastHeld < 0.16) m.credit();
    },
  },
  {
    id: 'hold',
    title: 'ЗАЖАТИЕ — РУЧНОЙ ПРИЦЕЛ',
    text: 'Зажми ЛКМ, доведи прицел, отпусти — выстрел уйдёт по нему',
    touch: 'Веди правый джойстик, отпусти — выстрел уйдёт по прицелу',
    cheer: 'ВОТ ОНО',
    need: 3,
    count: (m) => 'попаданий: ' + m.hits + ' из 3 · зажатие даёт довести мушку, клик просто берёт ближайшего',
    hit(m, target) {
      if (target.post === 'far' && m.lastHeld >= 0.16) m.credit();
    },
  },
  {
    id: 'crate',
    title: 'ЯЩИК И КУБ СИЛЫ',
    text: 'Расстреляй ящик и подбери то, что из него выпадет',
    note: 'Куб даёт +10% урона и здоровья. В столкновении их собирают весь матч.',
    cheer: 'СИЛЬНЕЕ',
    need: 1,
    spot: CRATE,
  },
  {
    id: 'cover',
    title: 'УКРЫТИЕ',
    text: 'По тебе стреляют — уйди за стену',
    note: 'Стена рвёт линию огня. Вода и яма — нет: через них видно и достаёт.',
    cheer: 'ЛИНИЯ РАЗОРВАНА',
    need: 1,
    count: (m) => m.holdT > 0
      ? 'в укрытии: ' + m.holdT.toFixed(1) + ' из 2.0 с'
      : 'Стена рвёт линию огня. Вода и яма — нет: через них видно и достаёт.',
    watch(m, game, dt) {
      const p = game.player, g = m.gun;
      if (!g || !g.alive) return;
      const safe = !lineOfSight(game.map, g.x, g.y, p.x, p.y);
      m.holdT = safe ? m.holdT + dt : 0;
      if (m.holdT >= 2) m.credit();
    },
  },
  {
    id: 'bush',
    title: 'КУСТ',
    text: 'Залезь в куст и постой в нём',
    note: 'Куст прячет целиком, но ничего не блокирует. Выстрел выдаёт на 1.1 с.',
    cheer: 'ТЕБЯ НЕ ВИДНО',
    need: 1,
    spot: BUSH,
    count: (m) => m.holdT > 0
      ? 'в кустах: ' + m.holdT.toFixed(1) + ' из 2.0 с'
      : 'Куст прячет целиком, но ничего не блокирует. Выстрел выдаёт на 1.1 с.',
    watch(m, game, dt) {
      const p = game.player;
      m.holdT = (p.inBush && p.exposeT <= 0) ? m.holdT + dt : 0;
      if (m.holdT >= 2) m.credit();
    },
  },
  {
    id: 'super',
    title: 'СУПЕР',
    text: 'Держи SHIFT, наведи, отпусти ЛКМ',
    touch: 'Веди жёлтую кнопку супера и отпусти',
    note: 'Заряд выдан. В бою он копится с нанесённого урона, а со смертью сгорает.',
    cheer: 'ПОЛИГОН ПРОЙДЕН',
    need: 1,
    enter(m, game) {
      const p = game.player;
      p.superCharge = p.superNeed;   // на полигоне учим кнопке, а не терпению
      p.superCdT = 0;
    },
  },
];
