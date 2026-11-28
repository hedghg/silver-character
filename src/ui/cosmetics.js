import { HEROES, HERO_LIST } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { drawPortraitArt } from '@as/render/portrait-art.js';
import { shade } from '@as/render/theme.js';
import { ICONS } from '@as/ui/icons.js';
import { drawBox } from '@as/ui/boxart.js';
import { masteryIconHero, decorHero, masteryIcons } from '@as/progression/mastery.js';

/**
 * Украшения игрока: иконки профиля и пины. И то и другое — чистый показ,
 * на бой не влияет ничем. Иконка стоит на аватарке и до двух штук на боевой
 * карточке, пин — один, в облачке на карточке.
 *
 * Модуль не знает ни профиля, ни документа: рисует в любой контекст по id.
 * Так одни и те же картинки попадают и в меню, и на кадр перед боем, а профиль
 * может проверять сохранённые id, не таща за собой DOM.
 *
 * Всё описано в квадрате 100×100, как и иконки интерфейса.
 */

const INK = '#0b1a26';

/* ---- иконки профиля ---- */

/* Череп на синем — та самая аватарка, что стояла в профиле до выбора.
   Её оставляем значением по умолчанию: у игрока, который ничего не менял,
   профиль не должен внезапно выглядеть иначе. */
export const DEFAULT_ICON = 'skull';

const HERO_PREFIX = 'hero:';
export const heroIcon = (heroId) => HERO_PREFIX + heroId;

/** Боец, чей портрет на иконке, или null для рисованных. */
export function iconHero(id) {
  if (typeof id !== 'string' || !id.startsWith(HERO_PREFIX)) return null;
  const heroId = id.slice(HERO_PREFIX.length);
  return Object.hasOwn(HEROES, heroId) ? HEROES[heroId] : null;
}

/* Сезонные иконки — награды Azure Pass. Рисуются здесь же, но в отличие от
   портретов бойцов открываются не бойцом, а наградой: владеет ли ими игрок,
   помнит профиль (`Profile.owns`). */
export const SEASON_ICONS = [
  { id: 'azure', name: 'ЛАЗУРЬ', bg: ['#5fc8ff', '#1d4fb8'], draw: (ctx) => {
    starShape(ctx, 50, 54, 32, '#ffd23f');
    starShape(ctx, 22, 26, 9, '#ffffff');
    starShape(ctx, 80, 30, 7, '#ffffff');
  } },
  { id: 'dawn', name: 'РАССВЕТ', bg: ['#ff9a5a', '#7a3fd0'], draw: (ctx) => {
    ctx.beginPath(); ctx.arc(50, 66, 28, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#ffd23f'; ctx.fill(); stroke(ctx, 6);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i + 0.5) * (Math.PI / 5);
      ctx.beginPath();
      ctx.moveTo(50 + Math.cos(a) * 36, 66 + Math.sin(a) * 36);
      ctx.lineTo(50 + Math.cos(a) * 46, 66 + Math.sin(a) * 46);
      stroke(ctx, 6);
    }
    ctx.fillStyle = '#2a6fd8'; ctx.fillRect(4, 66, 92, 30);
    ctx.beginPath(); ctx.moveTo(4, 66); ctx.lineTo(96, 66); stroke(ctx, 6);
    ctx.beginPath(); ctx.moveTo(22, 80); ctx.lineTo(40, 80); ctx.moveTo(58, 86); ctx.lineTo(78, 86);
    ctx.strokeStyle = '#9fdcff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  } },
  { id: 'megabox', name: 'МЕГАЯЩИК', bg: ['#b37dff', '#4a1f9a'], draw: (ctx) => {
    drawBox(ctx, 'mega', 50, 84, 0.46);
  } },
  { id: 'champion', name: 'ЧЕМПИОН', bg: ['#ffe27a', '#b86a10'], draw: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(18, 74); ctx.lineTo(14, 32); ctx.lineTo(34, 50); ctx.lineTo(50, 22);
    ctx.lineTo(66, 50); ctx.lineTo(86, 32); ctx.lineTo(82, 74); ctx.closePath();
    ctx.fillStyle = '#ffd23f'; ctx.fill(); stroke(ctx, 7);
    ctx.beginPath(); ctx.roundRect(18, 70, 64, 14, 4); ctx.fillStyle = '#e8a21c'; ctx.fill(); stroke(ctx, 6);
    for (const [x, c] of [[34, '#ea3b4c'], [50, '#3d8fe6'], [66, '#3fbf55']]) {
      ctx.beginPath(); ctx.arc(x, 77, 4.5, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); stroke(ctx, 3);
    }
  } },
];

const SEASON_ICON = new Map(SEASON_ICONS.map((i) => [i.id, i]));

/* Иконки мастерства — по одной на бойца, открываются золотом II на его
   шкале (progression/mastery.js). Это тот же портрет, но на золотой подложке
   со звездой: так видно, что бойца не просто открыли, а выучили. В общий
   список иконок для ботов они не входят: у живых игроков это награда за
   тысячи боёв, и на карточке бота она ничего бы не значила. */
export const MASTERY_ICONS = masteryIcons();

export const isIcon = (id) => id === DEFAULT_ICON || !!iconHero(id) || SEASON_ICON.has(id) || !!masteryIconHero(id);

/** Украшение, которое выдаёт мастерство, а не пасс: иконка бойца или титул. */
export const isMasteryCosmetic = (id) => !!decorHero(id);

/** Все иконки по порядку показа. Кто из бойцов открыт и чем владеет игрок, решает вызывающий. */
export const ALL_ICONS = [DEFAULT_ICON, ...HERO_LIST.map((h) => heroIcon(h.id)), ...SEASON_ICONS.map((i) => i.id)];

export function drawIcon(ctx, id, x, y, size) {
  const mastered = masteryIconHero(id);
  const hero = iconHero(id) || (mastered ? HEROES[mastered] : null);
  const season = SEASON_ICON.get(id);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);

  ctx.beginPath();
  ctx.roundRect(4, 4, 92, 92, 16);
  const g = ctx.createLinearGradient(0, 0, 0, 100);
  if (mastered) {
    g.addColorStop(0, '#ffe98a');
    g.addColorStop(1, '#a8650c');
  } else if (hero) {
    g.addColorStop(0, rarityOf(hero).color);
    g.addColorStop(1, '#14293c');
  } else if (season) {
    g.addColorStop(0, season.bg[0]);
    g.addColorStop(1, season.bg[1]);
  } else {
    g.addColorStop(0, '#3aa3dc');
    g.addColorStop(1, '#2179b8');
  }
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();
  if (hero) {
    /* Бюст нарисован в квадрате 160, низ плеч — у нижнего края. Лицо
       поднимаем чуть выше рамки: иконка мелкая, и узнают её по голове. */
    ctx.translate(2, 8);
    ctx.scale(96 / 160, 96 / 160);
    drawPortraitArt(ctx, hero);
  } else if (season) {
    season.draw(ctx);
  } else {
    ctx.translate(14, 12);
    ctx.scale(0.72, 0.72);
    ICONS.brawlers(ctx, '#ffffff');
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(4, 4, 92, 92, 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.stroke();
  if (mastered) starShape(ctx, 80, 22, 15, '#ffd23f');
  ctx.restore();
}

/** Имя иконки для подписи в выборе и в наградах. */
export function iconName(id) {
  const mastered = masteryIconHero(id);
  if (mastered) return HEROES[mastered].name + ' · ЗОЛОТО';
  return iconHero(id)?.name || SEASON_ICON.get(id)?.name || 'ЧЕРЕП';
}

/* ---- пины ---- */

const YELLOW = '#ffc22e', BLUE = '#3d8fe6', RED = '#ea3b4c';

function stroke(ctx, lw = 6) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/* Пятиконечная звезда с контуром — глаза-звёзды, сезонные иконки. */
function starShape(ctx, cx, cy, r, fill, lw = 5) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, lw);
}

function heart(ctx, cx, cy, s, fill) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.4, cy, cx - s * 0.8, cy - s * 1.1, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.8, cy - s * 1.1, cx + s * 1.4, cy, cx, cy + s * 0.9);
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, 4);
}

function dot(ctx, x, y, rx, ry = rx) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
}

/* Основа любого пина — рожицы и пальца: круг с тенью снизу. Тень — не
   украшение: без неё плоский круг на пёстром фоне карточки читается как
   кнопка, а не как значок. */
function face(ctx, color, features) {
  ctx.beginPath();
  ctx.arc(50, 50, 38, 0, Math.PI * 2);
  ctx.fillStyle = shade(color, 0.78);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(47, 45, 36, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(50, 50, 38, 0, Math.PI * 2);
  stroke(ctx, 7);
  features(ctx);
}

/* Глаза-дуги «∩»: зажмурился от радости. */
function happyEyes(ctx) {
  for (const x of [37, 63]) {
    ctx.beginPath();
    ctx.arc(x, 47, 7, Math.PI * 1.1, Math.PI * 1.9);
    stroke(ctx, 6);
  }
}

function teeth(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  stroke(ctx, 5);
  ctx.beginPath();
  for (let i = 1; i < 4; i++) {
    ctx.moveTo(x + (w * i) / 4, y);
    ctx.lineTo(x + (w * i) / 4, y + h);
  }
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  stroke(ctx, 3);
}

/* Палец — силуэт из трёх кусков: кулак, торчащий большой палец и манжета.
   Отдельные пальцы в облачке размером с ноготь сливаются в кашу, а силуэт
   читается сразу. Сначала все куски обводятся, потом все заливаются поверх:
   так контур остаётся только снаружи, без швов в местах стыка. */
function thumb(ctx) {
  const parts = [
    () => ctx.roundRect(43, 24, 16, 30, 8),
    () => ctx.roundRect(40, 42, 34, 36, 9),
    () => ctx.roundRect(24, 45, 13, 34, 3),
  ];
  ctx.save();
  // рука целиком внутри круга, с полями: вылезающий за обводку палец читается как ошибка
  ctx.translate(50, 51);
  ctx.scale(0.74, 0.74);
  ctx.translate(-49, -51);
  for (const part of parts) { ctx.beginPath(); part(); stroke(ctx, 11); }
  ctx.fillStyle = '#ffffff';
  for (const part of parts) { ctx.beginPath(); part(); ctx.fill(); }
  // зазор между манжетой и кулаком — иначе они сливаются в одну варежку
  ctx.beginPath(); ctx.moveTo(38.5, 48); ctx.lineTo(38.5, 76); stroke(ctx, 4);
  ctx.restore();
}

/* Три цвета — три настроения, как у референса: жёлтые радуются, синие
   теряются, красные злятся. Цвет читается раньше лица, и по нему пин
   понятен даже в облачке размером с ноготь. */
export const PINS = [
  { id: 'smile', name: 'УЛЫБКА', draw: (ctx) => face(ctx, YELLOW, () => {
    dot(ctx, 38, 42, 5, 8); dot(ctx, 62, 42, 5, 8);
    ctx.beginPath(); ctx.arc(50, 54, 18, Math.PI * 0.18, Math.PI * 0.82); stroke(ctx);
  }) },
  { id: 'laugh', name: 'СМЕХ', draw: (ctx) => face(ctx, YELLOW, () => {
    happyEyes(ctx);
    ctx.beginPath(); ctx.moveTo(28, 57); ctx.lineTo(72, 57); ctx.arc(50, 57, 22, 0, Math.PI); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(28, 57, 44, 7);
    ctx.beginPath(); ctx.ellipse(50, 78, 11, 7, 0, 0, Math.PI * 2); ctx.fillStyle = '#ff6b7d'; ctx.fill();
    ctx.restore();
  }) },
  { id: 'grin', name: 'ОСКАЛ', draw: (ctx) => face(ctx, YELLOW, () => {
    dot(ctx, 38, 40, 5, 7); dot(ctx, 62, 40, 5, 7);
    teeth(ctx, 28, 56, 44, 18);
  }) },
  { id: 'cool', name: 'КРУТОЙ', draw: (ctx) => face(ctx, YELLOW, () => {
    ctx.beginPath(); ctx.moveTo(14, 38); ctx.lineTo(86, 38); stroke(ctx, 5);
    for (const x of [22, 53]) {
      ctx.beginPath(); ctx.roundRect(x, 35, 25, 15, [2, 2, 8, 8]); ctx.fillStyle = INK; ctx.fill();
    }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(26, 38, 5, 3); ctx.fillRect(57, 38, 5, 3);
    ctx.beginPath(); ctx.moveTo(38, 68); ctx.quadraticCurveTo(54, 72, 66, 60); stroke(ctx);
  }) },
  { id: 'joy', name: 'ВОСТОРГ', draw: (ctx) => face(ctx, YELLOW, () => {
    happyEyes(ctx);
    ctx.fillStyle = 'rgba(255, 110, 110, .55)';
    for (const x of [26, 74]) { ctx.beginPath(); ctx.ellipse(x, 60, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.arc(50, 58, 14, Math.PI * 0.1, Math.PI * 0.9); stroke(ctx);
  }) },

  { id: 'blank', name: 'ПУСТОТА', draw: (ctx) => face(ctx, BLUE, () => {
    dot(ctx, 38, 46, 5); dot(ctx, 62, 46, 5);
    ctx.beginPath(); ctx.moveTo(43, 66); ctx.lineTo(57, 66); stroke(ctx);
  }) },
  { id: 'shock', name: 'ШОК', draw: (ctx) => face(ctx, BLUE, () => {
    for (const x of [37, 63]) {
      ctx.beginPath(); ctx.ellipse(x, 42, 9, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill(); stroke(ctx, 4);
      dot(ctx, x, 44, 3.5);
    }
    dot(ctx, 50, 69, 7, 9);
  }) },
  { id: 'dizzy', name: 'НЕТ СЛОВ', draw: (ctx) => face(ctx, BLUE, () => {
    ctx.beginPath();
    for (const x of [37, 63]) {
      ctx.moveTo(x - 6, 40); ctx.lineTo(x + 6, 52);
      ctx.moveTo(x + 6, 40); ctx.lineTo(x - 6, 52);
    }
    stroke(ctx);
    ctx.beginPath(); ctx.moveTo(38, 68);
    ctx.bezierCurveTo(44, 62, 48, 74, 54, 68); ctx.bezierCurveTo(58, 64, 60, 68, 62, 68);
    stroke(ctx, 5);
  }) },
  { id: 'sad', name: 'ГРУСТЬ', draw: (ctx) => face(ctx, BLUE, () => {
    dot(ctx, 38, 44, 5, 7); dot(ctx, 62, 44, 5, 7);
    ctx.beginPath(); ctx.arc(50, 78, 15, Math.PI * 1.2, Math.PI * 1.8); stroke(ctx);
    ctx.beginPath(); ctx.moveTo(66, 54); ctx.quadraticCurveTo(72, 64, 66, 67); ctx.quadraticCurveTo(60, 64, 66, 54);
    ctx.fillStyle = '#bfe6ff'; ctx.fill(); stroke(ctx, 3);
  }) },

  { id: 'rage', name: 'ЯРОСТЬ', draw: (ctx) => face(ctx, RED, () => {
    ctx.beginPath(); ctx.moveTo(26, 34); ctx.lineTo(44, 43); ctx.moveTo(74, 34); ctx.lineTo(56, 43); stroke(ctx, 7);
    dot(ctx, 39, 50, 5, 6); dot(ctx, 61, 50, 5, 6);
    ctx.beginPath(); ctx.arc(50, 80, 15, Math.PI * 1.22, Math.PI * 1.78); stroke(ctx);
  }) },
  { id: 'annoyed', name: 'ДОСАДА', draw: (ctx) => face(ctx, RED, () => {
    for (const x of [38, 62]) {
      ctx.beginPath(); ctx.ellipse(x, 46, 8, 7, 0, 0, Math.PI); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 10, 45); ctx.lineTo(x + 10, 45); stroke(ctx, 5);
    }
    ctx.beginPath(); ctx.moveTo(40, 68); ctx.lineTo(60, 65); stroke(ctx);
  }) },
  { id: 'frenzy', name: 'БЕШЕНСТВО', draw: (ctx) => face(ctx, RED, () => {
    for (const x of [36, 64]) {
      ctx.beginPath(); ctx.arc(x, 41, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill(); stroke(ctx, 4);
      dot(ctx, x, 41, 3);
    }
    teeth(ctx, 29, 58, 42, 15);
  }) },

  { id: 'thumbsup', name: 'КЛАСС', draw: (ctx) => face(ctx, '#2c7ae0', thumb) },
  { id: 'thumbsdown', name: 'ФУ', draw: (ctx) => face(ctx, '#e0392c', () => {
    ctx.save(); ctx.translate(0, 100); ctx.scale(1, -1); thumb(ctx); ctx.restore();
  }) },

  /* Сезонные — награды Azure Pass (`season`). Те же рожицы, но у каждой есть
     деталь, которой нет у базовых: звёзды, сердца, корона, — по ней сезонный
     пин узнают на чужой карточке. */
  { id: 'starry', name: 'ЗВЁЗДЫ', season: 1, draw: (ctx) => face(ctx, YELLOW, () => {
    starShape(ctx, 36, 43, 11, '#ffffff', 4); starShape(ctx, 64, 43, 11, '#ffffff', 4);
    ctx.beginPath(); ctx.moveTo(32, 60); ctx.lineTo(68, 60); ctx.arc(50, 60, 18, 0, Math.PI); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
  }) },
  { id: 'wink', name: 'ПОДМИГНУЛ', season: 1, draw: (ctx) => face(ctx, YELLOW, () => {
    dot(ctx, 38, 44, 5, 8);
    ctx.beginPath(); ctx.moveTo(55, 45); ctx.lineTo(70, 45); stroke(ctx, 6);
    ctx.beginPath(); ctx.moveTo(36, 62); ctx.quadraticCurveTo(54, 74, 68, 58); stroke(ctx);
  }) },
  { id: 'love', name: 'ВЛЮБЛЁН', season: 1, draw: (ctx) => face(ctx, YELLOW, () => {
    heart(ctx, 37, 44, 9, '#ff4f6d'); heart(ctx, 63, 44, 9, '#ff4f6d');
    ctx.beginPath(); ctx.arc(50, 58, 14, Math.PI * 0.15, Math.PI * 0.85); stroke(ctx);
  }) },
  { id: 'frozen', name: 'ЗАМЁРЗ', season: 1, draw: (ctx) => face(ctx, '#8fd8ff', () => {
    dot(ctx, 38, 42, 5); dot(ctx, 62, 42, 5);
    teeth(ctx, 31, 56, 38, 16);
    ctx.beginPath(); ctx.moveTo(30, 16); ctx.lineTo(36, 30); ctx.lineTo(42, 14); ctx.moveTo(58, 14); ctx.lineTo(64, 28); ctx.lineTo(70, 16);
    ctx.fillStyle = '#e6f7ff'; ctx.fill(); stroke(ctx, 4);
  }) },
  { id: 'sleepy', name: 'СОННЫЙ', season: 1, draw: (ctx) => face(ctx, BLUE, () => {
    ctx.beginPath(); ctx.moveTo(30, 46); ctx.lineTo(44, 46); ctx.moveTo(56, 46); ctx.lineTo(70, 46); stroke(ctx, 6);
    dot(ctx, 50, 66, 6, 7);
    ctx.beginPath(); ctx.moveTo(66, 12); ctx.lineTo(82, 12); ctx.lineTo(66, 28); ctx.lineTo(82, 28);
    ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5; ctx.stroke();
  }) },
  { id: 'sunrise', name: 'РАССВЕТ', season: 1, draw: (ctx) => {
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(50 + Math.cos(a - 0.14) * 36, 50 + Math.sin(a - 0.14) * 36);
      ctx.lineTo(50 + Math.cos(a) * 49, 50 + Math.sin(a) * 49);
      ctx.lineTo(50 + Math.cos(a + 0.14) * 36, 50 + Math.sin(a + 0.14) * 36);
      ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill(); stroke(ctx, 4);
    }
    face(ctx, '#ff9a3c', () => {
      happyEyes(ctx);
      ctx.beginPath(); ctx.arc(50, 56, 16, Math.PI * 0.15, Math.PI * 0.85); stroke(ctx);
    });
  } },
  { id: 'tongue', name: 'ДРАЗНИТ', season: 1, draw: (ctx) => face(ctx, YELLOW, () => {
    dot(ctx, 38, 42, 5, 7); dot(ctx, 62, 42, 5, 7);
    ctx.beginPath(); ctx.roundRect(42, 60, 18, 20, [0, 0, 9, 9]); ctx.fillStyle = '#ff6b7d'; ctx.fill(); stroke(ctx, 4);
    ctx.beginPath(); ctx.moveTo(32, 60); ctx.lineTo(68, 60); stroke(ctx);
  }) },
  { id: 'crown', name: 'КОРОНА', season: 1, draw: (ctx) => {
    face(ctx, YELLOW, () => {
      ctx.beginPath(); ctx.moveTo(14, 46); ctx.lineTo(86, 46); stroke(ctx, 5);
      for (const x of [22, 53]) {
        ctx.beginPath(); ctx.roundRect(x, 43, 25, 14, [2, 2, 8, 8]); ctx.fillStyle = INK; ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(38, 72); ctx.quadraticCurveTo(54, 76, 66, 64); stroke(ctx);
    });
    ctx.beginPath();
    ctx.moveTo(28, 26); ctx.lineTo(26, 6); ctx.lineTo(39, 16); ctx.lineTo(50, 2); ctx.lineTo(61, 16); ctx.lineTo(74, 6); ctx.lineTo(72, 26);
    ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill(); stroke(ctx, 5);
  } },
];

/**
 * Пины по настроению. Нужны ботам: они кидают пин на событие, а не выбирают
 * картинку — и торжествовать «ГРУСТЬЮ» после убийства не должны. Группировка
 * живёт здесь, рядом с самим списком: добавляя пин, его классифицируют тут
 * же, а не вспоминают об этом в коде ботов. Сезонные сюда не входят —
 * у ботов нет профиля, и владеть ими они не могут.
 */
export const PIN_MOODS = {
  joy: ['smile', 'laugh', 'grin', 'cool', 'joy', 'thumbsup'],
  grief: ['sad', 'annoyed', 'rage', 'dizzy', 'frenzy', 'thumbsdown'],
  calm: ['blank', 'shock'],
};

const PIN_BY_ID = new Map(PINS.map((p) => [p.id, p]));
export const isPin = (id) => PIN_BY_ID.has(id);
export const pinName = (id) => PIN_BY_ID.get(id)?.name || '';

/**
 * Украшение, которым надо владеть: сезонная иконка или пин. Базовые пины,
 * череп и портреты открытых бойцов есть у всех и в профиле не хранятся.
 */
export const isSeasonCosmetic = (id) => SEASON_ICON.has(id) || !!PIN_BY_ID.get(id)?.season;

export function drawPin(ctx, id, x, y, size) {
  const pin = PIN_BY_ID.get(id);
  if (!pin) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  pin.draw(ctx);
  ctx.restore();
}

/* ---- карточки ботов ---- */

/**
 * Украшения для бота — свои на каждый матч. Иконок у бота от нуля до двух,
 * как и у живого игрока: одинаково обвешанные карточки выдавали бы, где бот,
 * а где человек, ещё до начала боя. Пин есть почти у всех — без него
 * карточка выглядит недособранной.
 *
 * Сезонные иконки и пины — награды Azure Pass, во многом платного, и у живых
 * игроков они редкость. Выбирай их наравне с базовыми, сезонных было бы больше,
 * чем базовых, и премиальная вещь на карточке ничего бы не значила. Поэтому
 * каждый слот сперва решает, сезонный ли он, и только потом — что в нём.
 */
const SEASON_SHARE = 0.12;

function pickCosmetic(random, all, taken) {
  const free = all.filter((id) => !taken.includes(id));
  const season = free.filter(isSeasonCosmetic);
  const base = free.filter((id) => !isSeasonCosmetic(id));
  const pool = season.length && (random() < SEASON_SHARE || !base.length) ? season : base;
  return pool[Math.floor(random() * pool.length)];
}

export function randomCosmetics(random = Math.random) {
  const icons = [];
  const n = Math.floor(random() * 3);
  for (let i = 0; i < n; i++) icons.push(pickCosmetic(random, ALL_ICONS, icons));
  const pin = random() < 0.85 ? pickCosmetic(random, PINS.map((p) => p.id), []) : '';
  return { icons, pin };
}
