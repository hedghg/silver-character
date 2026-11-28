import { TH, rr, circ, ink } from '@as/render/theme.js';

/**
 * Детали капитана буксира (Финн). Облик выбран по макету
 * mockups/finn-concepts.html — вариант B, «Старый шкипер». Вариант C,
 * «Портовый капитан», стал скином (heroes/skins.js) и нарисован внизу
 * файла; вариант A остаётся в макете.
 *
 * Все размеры — в тех же локальных единицах, что и в render/hero.js (R = 16),
 * и внутри тех же контуров торса и головы: другой костюм не меняет ни видимых
 * габаритов бойца, ни точки, откуда вылетает атака.
 *
 * Тельняшка в вырезе кителя — единственная намеренная перекличка с Коржиком
 * (см. drawVest в render/cat.js). Трио бойцов и есть только это: общий флот
 * в одежде и в описаниях, ноль общих механик.
 *
 * Китель тёмно-синий, а не оттенок бирюзы бойца, как торс у большинства.
 * Само по себе это ломало фигуру надвое — пробовали, и Финн выходил бледным
 * пятном в ряду с ростером. Держат его вместе две вещи: тулья фуражки того же
 * синего, что и китель, так что синее есть и на голове, и седая борода с белой
 * тельняшкой, которые проходят светлой полосой сверху вниз через оба цвета.
 * Убрать любую из них — и голова снова отклеится от тела.
 */

const COAT = '#27476b';
const COAT_DARK = '#1a3350';
const BAND = '#16283f';        // околыш и козырёк темнее кителя
const VISOR = '#16233a';
const GOLD = '#ffd23f';
const GOLD_DARK = '#8a6a12';
const HAIR = '#f4f8fa';
const HAIR_DARK = '#d5dee3';
const VEST = '#f2efe6';
const ROPE = '#c8a86a';
const ROPE_DARK = '#8d6f3c';

/* ---------------- китель ---------------- */
function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/* Цвета кителя: шкиперский синий и бирюзовый портового капитана. Покрой
   один — у скина меняется ткань и то, что в вырезе, а не силуэт. */
const SKIPPER = { coat: COAT, dark: COAT_DARK, vest: true };
const HARBOR = { coat: '#2b8090', dark: '#1d6170', vest: false };

/**
 * Двубортный бушлат. Погоны — главная прибавка к «весу» силуэта: золото на
 * плечах читается как звание, а габарита не прибавляет ни пикселя.
 */
export function drawPeacoat(ctx, R, lw, face, pal = SKIPPER) {
  torsoPath(ctx, R);
  ctx.fillStyle = pal.coat; ctx.fill();

  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = pal.dark; ctx.fillRect(-R, R * 0.46, R * 2, R);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(-R, R * 0.44, R * 2, 1.6);

  // в вырезе — тельняшка у шкипера, белая рубаха с чёрным галстуком у портового
  ctx.fillStyle = VEST;
  ctx.beginPath();
  ctx.moveTo(-R * 0.3, -R * 0.12); ctx.lineTo(0, R * 0.44); ctx.lineTo(R * 0.3, -R * 0.12);
  ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip();
  if (pal.vest) {
    ctx.fillStyle = pal.coat;
    for (let y = -R * 0.1; y < R * 0.5; y += R * 0.14) ctx.fillRect(-R, y, R * 2, R * 0.06);
  } else {
    ctx.fillStyle = VISOR;
    ctx.beginPath(); ctx.moveTo(-R * 0.07, -R * 0.12); ctx.lineTo(R * 0.07, -R * 0.12);
    ctx.lineTo(R * 0.05, R * 0.3); ctx.lineTo(0, R * 0.38); ctx.lineTo(-R * 0.05, R * 0.3); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // два ряда пуговиц — то, чем двубортный китель отличается от куртки
  ctx.fillStyle = GOLD;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) { circ(ctx, s * R * 0.32, R * 0.16 + i * R * 0.26, R * 0.077); ctx.fill(); }
  }
  ctx.restore();

  torsoPath(ctx, R); ink(ctx, lw);

  // погоны идут поверх контура торса, иначе обводка режет их пополам
  for (const s of [-1, 1]) {
    ctx.fillStyle = GOLD;
    rr(ctx, s * R * 0.72 - (s > 0 ? R * 0.3 : 0), -R * 0.1, R * 0.3, R * 0.17, R * 0.06);
    ctx.fill(); ink(ctx, lw * 0.6);
    ctx.fillStyle = GOLD_DARK;
    rr(ctx, s * R * 0.66 - (s > 0 ? R * 0.18 : 0), -R * 0.06, R * 0.12, R * 0.04, 1); ctx.fill();
  }

  // эмблема Танка на штанине: на кителе её съели бы пуговицы и тельняшка
  const x = face * R * 0.34, y = R * 0.74, s = R * 0.12;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.85, y - s * 0.5); ctx.lineTo(x + s * 0.85, y + s * 0.3);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.85, y + s * 0.3); ctx.lineTo(x - s * 0.85, y - s * 0.5);
  ctx.closePath(); ctx.fill();
}

/* ---------------- голова ---------------- */

/**
 * Лицо шкипера: глаза, брови и борода одним вызовом. Порядок тут важен —
 * борода ложится поверх глаз, а не наоборот, иначе усы оказываются под
 * белком и лицо разваливается.
 */
export function drawCaptainFace(ctx, r, lw, pdx, pdy) {
  /* Глаза сидят в верхней половине лица: снизу их поджимают усы, сверху —
     околыш фуражки, и между ними остаётся вся мимика. */
  const ey = -r * 0.10;
  for (const s of [-1, 1]) {
    ctx.fillStyle = TH.eyeWhite;
    ctx.beginPath(); ctx.ellipse(s * r * 0.34, ey, r * 0.22, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, lw * 0.7);
    ctx.fillStyle = TH.pupil;
    circ(ctx, s * r * 0.34 + pdx * 0.5, ey + pdy * 0.5, r * 0.12); ctx.fill();
  }
  /* Брови сведены к переносице: к вискам они идут вверх, а не вниз. Обратный
     наклон давал не хмурого капитана, а расстроенного. */
  ctx.strokeStyle = HAIR; ctx.lineWidth = lw * 1.3; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.18, -r * 0.30); ctx.lineTo(s * r * 0.60, -r * 0.44);
    ctx.stroke();
  }
  drawBeard(ctx, r, lw);
}

/**
 * Борода лопатой — одним силуэтом. Бакенбарды, усы и борода это не три фигуры,
 * а один контур с вырезом под рот: порознь они на игровом масштабе слипались
 * в белое пятно и читались оскалом.
 *
 * Бакенбарды идут по самому краю лица и упираются в околыш. При ширине
 * в 0.78 радиуса по щекам оставались полоски голой кожи, и борода выглядела
 * наклеенной, а не растущей.
 */
function drawBeard(ctx, r, lw) {
  const bot = r * 1.14;   // ниже круга головы свисает едва-едва

  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-r * 0.88, -r * 0.48);
  ctx.quadraticCurveTo(-r * 1.0, r * 0.44, -r * 0.54, r * 0.86);
  ctx.quadraticCurveTo(-r * 0.3, bot, 0, bot);
  ctx.quadraticCurveTo(r * 0.3, bot, r * 0.54, r * 0.86);
  ctx.quadraticCurveTo(r * 1.0, r * 0.44, r * 0.88, -r * 0.48);
  // верхняя кромка: усы горкой, между ними провал под рот
  ctx.quadraticCurveTo(r * 0.72, -r * 0.02, r * 0.46, r * 0.12);
  ctx.quadraticCurveTo(r * 0.2, r * 0.14, r * 0.06, r * 0.3);
  ctx.lineTo(-r * 0.06, r * 0.3);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.14, -r * 0.46, r * 0.12);
  ctx.quadraticCurveTo(-r * 0.72, -r * 0.02, -r * 0.88, -r * 0.48);
  ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.75);

  // тень по нижней трети — без неё борода плоская, как наклейка
  ctx.save(); ctx.clip();
  ctx.fillStyle = HAIR_DARK;
  ctx.beginPath(); ctx.ellipse(0, bot + r * 0.06, r * 0.9, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // рот: тёмная щель в вырезе усов, иначе там светится голая кожа
  ctx.fillStyle = VISOR;
  rr(ctx, -r * 0.2, r * 0.3, r * 0.4, r * 0.11, r * 0.055); ctx.fill();
}

/**
 * Фуражка. Тулья — половина эллипса, а не круга: круглая поднималась на семь
 * единиц вверх и тянула за собой околыш с козырьком, из-за чего козырёк
 * накрывал передний глаз целиком и боец выходил одноглазым. Низ козырька
 * обязан кончаться выше бровей.
 */
export function drawCaptainCap(ctx, r, lw) {
  const top = -r;
  const crown = () => {
    ctx.beginPath(); ctx.ellipse(0, top + 2.0, r * 0.98, r * 0.6, 0, Math.PI, 0); ctx.closePath();
  };
  ctx.fillStyle = COAT;
  crown(); ctx.fill(); ink(ctx, lw);
  ctx.save();
  crown(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, top - 2.6, r * 0.42, r * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(-r, top - 0.4, r * 2, 2.6);
  ctx.restore();

  ctx.fillStyle = BAND; rr(ctx, -r * 1.02, top + 1.6, r * 2.04, 5.2, 2.5); ctx.fill(); ink(ctx, lw);

  const visor = () => {
    ctx.beginPath(); ctx.ellipse(r * 0.44, top + 4.2, r * 0.82, 2.7, 0, 0, Math.PI * 2);
  };
  ctx.fillStyle = VISOR; visor(); ctx.fill(); ink(ctx, lw * 0.9);
  /* Шитьё идёт по козырьку, поэтому и рисуется внутри него: вынесенная наружу
     дуга висела у головы отдельной золотой запятой. */
  ctx.save();
  visor(); ctx.clip();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(r * 0.44, top + 4.5, r * 0.64, 2.0, 0, 0.15, Math.PI - 0.15); ctx.stroke();
  ctx.restore();

  // краб: якорёк в венке, но на игровом масштабе это точка — точкой и рисуем
  ctx.fillStyle = GOLD; circ(ctx, -r * 0.04, top + 4.1, 2.5); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.fillStyle = GOLD_DARK; circ(ctx, -r * 0.04, top + 4.1, 1.1); ctx.fill();
}

/* ---------------- снаряжение ---------------- */

/** Бухта каната за спиной: даёт плечам ширины, не выходя за габарит бойца. */
export function drawRopeCoil(ctx, R, lw) {
  ctx.save();
  ctx.translate(-R * 0.88, R * 0.12);
  ctx.fillStyle = ROPE; circ(ctx, 0, 0, R * 0.34); ctx.fill(); ink(ctx, lw * 0.85);
  ctx.strokeStyle = ROPE_DARK; ctx.lineWidth = lw * 0.6;
  circ(ctx, 0, 0, R * 0.2); ctx.stroke();
  ctx.restore();
}

/**
 * Якорь: веретено вдоль прицела, рога — полукруг, открытый назад. Полный круг
 * читался кольцом; якорь узнаётся именно по раскрытой «подкове». Вылет от кисти
 * тот же, что у проломника Брана, — дальше оружие не уходит ни у кого.
 */
export function drawAnchor(ctx, r, lw, kind = '') {
  /* Якорь скина «Глубинный» — тот же предмет, но десять лет на дне: медная
     зелень вместо стали. Форма и размер те же, иначе по нему не прочитать замах. */
  const metal = kind === 'deep' ? '#4f9d8c' : TH.metal;
  const dark = kind === 'deep' ? '#2c6a5c' : TH.metalDark;
  ctx.strokeStyle = dark; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r * 0.1, 0); ctx.lineTo(r * 0.6, 0); ctx.stroke();

  ctx.save(); ctx.translate(r * 0.95, 0);
  const horns = () => {
    ctx.beginPath(); ctx.arc(r * 0.52, 0, r * 0.46, Math.PI * 0.44, Math.PI * 1.56);
  };
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 8.4; ctx.lineCap = 'round';
  horns(); ctx.stroke();
  ctx.strokeStyle = metal; ctx.lineWidth = 5;
  horns(); ctx.stroke();

  // лапы на концах рогов
  ctx.fillStyle = metal;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 0.36, s * r * 0.46);
    ctx.lineTo(r * 0.72, s * r * 0.72);
    ctx.lineTo(r * 0.68, s * r * 0.4);
    ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7);
  }

  ctx.fillStyle = metal; rr(ctx, -r * 0.34, -2.7, r * 1.1, 5.4, 2.5); ctx.fill(); ink(ctx, lw * 0.8);
  ctx.fillStyle = dark; rr(ctx, -r * 0.16, -r * 0.42, 4.4, r * 0.84, 2); ctx.fill(); ink(ctx, lw * 0.7);

  // рым, к которому вяжется цепь Супера
  ctx.strokeStyle = TH.outline; ctx.lineWidth = 5.2;
  ctx.beginPath(); ctx.arc(-r * 0.42, 0, 4.2, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = dark; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.arc(-r * 0.42, 0, 4.2, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/* ---------------- скин «Портовый капитан» (heroes/skins.js) ---------------- */

/** Бирюзовый китель с белой рубахой и галстуком в вырезе — тот же покрой. */
export function drawHarborCoat(ctx, R, lw, face) { drawPeacoat(ctx, R, lw, face, HARBOR); }

/**
 * Парадная фуражка набекрень: белая тулья, бирюзовый околыш. Та же форма,
 * что у шкиперской, и то же правило — козырёк кончается выше бровей.
 */
export function drawHarborCap(ctx, r, lw) {
  const top = -r;
  ctx.save();
  ctx.translate(0, top); ctx.rotate(0.2); ctx.translate(0, -top);
  const crown = () => {
    ctx.beginPath(); ctx.ellipse(0, top + 2.0, r * 0.98, r * 0.6, 0, Math.PI, 0); ctx.closePath();
  };
  ctx.fillStyle = '#e8eef0';
  crown(); ctx.fill(); ink(ctx, lw);
  ctx.save();
  crown(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, top - 2.6, r * 0.42, r * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(-r, top - 0.4, r * 2, 2.6);
  ctx.restore();
  ctx.fillStyle = HARBOR.dark; rr(ctx, -r * 1.02, top + 1.6, r * 2.04, 5.2, 2.5); ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = VISOR;
  ctx.beginPath(); ctx.ellipse(r * 0.44, top + 4.2, r * 0.82, 2.7, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw * 0.9);
  ctx.fillStyle = GOLD; circ(ctx, -r * 0.04, top + 4.1, 2.5); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.fillStyle = GOLD_DARK; circ(ctx, -r * 0.04, top + 4.1, 1.1); ctx.fill();
  ctx.restore();
}

/**
 * Лицо портового капитана: те же глаза и брови, что у шкипера, но вместо
 * бороды — бакенбарды с усами одной скобкой, подбородок открыт. Порознь
 * усы и бакенбарды на игровом масштабе слипались бы, как борода (см. drawBeard).
 */
export function drawHarborFace(ctx, r, lw, pdx, pdy) {
  const ey = -r * 0.10;
  for (const s of [-1, 1]) {
    ctx.fillStyle = TH.eyeWhite;
    ctx.beginPath(); ctx.ellipse(s * r * 0.34, ey, r * 0.22, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fill(); ink(ctx, lw * 0.7);
    ctx.fillStyle = TH.pupil;
    circ(ctx, s * r * 0.34 + pdx * 0.5, ey + pdy * 0.5, r * 0.12); ctx.fill();
  }
  ctx.strokeStyle = HAIR; ctx.lineWidth = lw * 1.3; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.18, -r * 0.30); ctx.lineTo(s * r * 0.60, -r * 0.44);
    ctx.stroke();
  }
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-r * 0.88, -r * 0.46);
  ctx.quadraticCurveTo(-r * 1.0, r * 0.16, -r * 0.62, r * 0.44);
  ctx.quadraticCurveTo(-r * 0.36, r * 0.3, -r * 0.05, r * 0.26);
  ctx.lineTo(r * 0.05, r * 0.26);
  ctx.quadraticCurveTo(r * 0.36, r * 0.3, r * 0.62, r * 0.44);
  ctx.quadraticCurveTo(r * 1.0, r * 0.16, r * 0.88, -r * 0.46);
  ctx.quadraticCurveTo(r * 0.7, r * 0.02, r * 0.5, r * 0.06);
  ctx.lineTo(-r * 0.5, r * 0.06);
  ctx.quadraticCurveTo(-r * 0.7, r * 0.02, -r * 0.88, -r * 0.46);
  ctx.closePath();
  ctx.fill(); ink(ctx, lw * 0.75);
  // рот — короткая линия под усами, как у всего ростера
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.6;
  ctx.beginPath(); ctx.moveTo(-r * 0.14, r * 0.46); ctx.lineTo(r * 0.14, r * 0.46); ctx.stroke();
}

/**
 * Спасательный круг за спиной вместо бухты каната: тот же вылет за плечо,
 * но круг с красными четвертями узнаётся издалека.
 */
export function drawLifebuoy(ctx, R, lw) {
  ctx.save();
  ctx.translate(-R * 0.82, R * 0.08);
  const ring = (col, a0, a1) => {
    ctx.beginPath(); ctx.arc(0, 0, R * 0.42, a0, a1); ctx.strokeStyle = col; ctx.lineWidth = R * 0.24; ctx.stroke();
  };
  ctx.beginPath(); ctx.arc(0, 0, R * 0.42, 0, Math.PI * 2);
  ctx.strokeStyle = TH.outline; ctx.lineWidth = R * 0.24 + lw * 2; ctx.stroke();
  for (let i = 0; i < 4; i++) ring(i % 2 ? '#f4f1ea' : '#e0453a', i * Math.PI / 2, (i + 1) * Math.PI / 2);
  ctx.strokeStyle = ROPE; ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.42, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
