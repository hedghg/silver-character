import { shade, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Трубика «Капельмейстер» (heroes/skins.js): высокий кивер с султаном,
 * алый мундир с золотым шнуром и большой барабан за спиной. Размеры — в тех же
 * локальных единицах, что drawHero (R = 16), и внутри тех же контуров торса
 * и головы: скин не меняет ни габарита, ни точки, откуда звучит горн.
 *
 * Горн остаётся латунным по форме, но золотым по цвету (`hornKind: 'gold'`
 * в render/trubik.js): им дуют, а не носят, и дуга сигнала должна читаться так же.
 */

const COAT = '#c7352f';
const COAT_DARK = '#8e2420';
const GOLD = '#f2c744';
const GOLD_DARK = '#9a7414';
const SHAKO = '#25324f';
const PLUME = '#f4f1e8';
const SKIN = '#f6efe0';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Мундир: алое сукно, золотые шнуры «в ёлочку» на груди, пуговицы и белый ремень. */
export function drawBandCoat(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = COAT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = COAT_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);

  // шнуры поперёк груди — по три с каждой стороны, как у гусарского доломана
  ctx.strokeStyle = GOLD; ctx.lineWidth = lw * 0.9; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = R * (0.0 + i * 0.17);
      ctx.beginPath(); ctx.moveTo(s * R * 0.08, y); ctx.lineTo(s * R * (0.5 - i * 0.04), y + R * 0.02); ctx.stroke();
    }
  }
  // пуговицы по центру
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 3; i++) { circ(ctx, 0, R * (0.0 + i * 0.17), R * 0.05); ctx.fill(); }
  // белый ремень наискось
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.moveTo(-face * R * 0.7, -R * 0.12); ctx.lineTo(-face * R * 0.5, -R * 0.12);
  ctx.lineTo(face * R * 0.7, R * 0.7); ctx.lineTo(face * R * 0.5, R * 0.7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
}

/**
 * Кивер: тёмно-синий цилиндр, золотой шнур-аксельбант, латунная бляха
 * и белый султан, склонённый назад. Султан выше головы, но тянется назад по
 * ходу взгляда, а не вверх: так он не вылезает за верхний край кадра в меню.
 */
export function drawShako(ctx, r, lw) {
  const top = -r;
  const body = () => rr(ctx, -r * 0.64, top - r * 0.82, r * 1.28, r * 1.0, r * 0.12);
  // султан — позади кивера
  ctx.fillStyle = PLUME;
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, top - r * 0.7);
  ctx.quadraticCurveTo(-r * 0.9, top - r * 1.35, -r * 1.25, top - r * 0.5);
  ctx.quadraticCurveTo(-r * 0.7, top - r * 0.85, -r * 0.2, top - r * 0.5);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.8);

  ctx.fillStyle = SHAKO; body(); ctx.fill(); ink(ctx, lw);
  // верхний обод светлее: сукно ловит свет
  ctx.fillStyle = shade(SHAKO, 1.35); rr(ctx, -r * 0.64, top - r * 0.82, r * 1.28, r * 0.12, 3); ctx.fill();
  // золотой кант и козырёк
  ctx.fillStyle = GOLD; ctx.fillRect(-r * 0.64, top - r * 0.02, r * 1.28, r * 0.14);
  ctx.fillStyle = shade(SHAKO, 0.7);
  ctx.beginPath(); ctx.ellipse(r * 0.4, top + r * 0.2, r * 0.78, 2.6, 0, 0, TAU); ctx.fill(); ink(ctx, lw * 0.8);
  // бляха с короной
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(-r * 0.2, top - r * 0.58); ctx.lineTo(r * 0.2, top - r * 0.58); ctx.lineTo(r * 0.28, top - r * 0.2);
  ctx.lineTo(0, top - r * 0.02); ctx.lineTo(-r * 0.28, top - r * 0.2); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.55);
  ctx.fillStyle = GOLD_DARK; circ(ctx, 0, top - r * 0.34, r * 0.07); ctx.fill();
  // аксельбант свисает на лицо с одной стороны
  ctx.strokeStyle = GOLD; ctx.lineWidth = lw * 0.55; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.64, top + r * 0.1); ctx.quadraticCurveTo(-r * 0.95, top + r * 0.5, -r * 0.7, top + r * 0.8); ctx.stroke();
  ctx.fillStyle = GOLD; circ(ctx, -r * 0.7, top + r * 0.82, r * 0.08); ctx.fill();
}

/**
 * Большой барабан за спиной: алый обод с белыми зигзагами и золотой
 * ремень. Рисуется боком — как стоячий цилиндр, а не диск, чтобы не терялся.
 */
export function drawBassDrum(ctx, R, lw) {
  ctx.save();
  ctx.translate(-R * 0.92, R * 0.08);
  ctx.fillStyle = SKIN; rr(ctx, -R * 0.3, -R * 0.62, R * 0.6, R * 1.24, R * 0.12); ctx.fill(); ink(ctx, lw * 0.85);
  // обечайки
  for (const y of [-R * 0.62, R * 0.5]) { ctx.fillStyle = COAT; rr(ctx, -R * 0.3, y, R * 0.6, R * 0.14, 3); ctx.fill(); ink(ctx, lw * 0.6); }
  // зигзаг-стяжки
  ctx.strokeStyle = COAT_DARK; ctx.lineWidth = lw * 0.5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) { ctx.lineTo(i % 2 ? -R * 0.22 : R * 0.22, -R * 0.46 + i * R * 0.24); }
  ctx.stroke();
  // золотая бляха посередине
  ctx.fillStyle = GOLD; circ(ctx, 0, -R * 0.08, R * 0.1); ctx.fill(); ink(ctx, lw * 0.5);
  ctx.restore();
}
