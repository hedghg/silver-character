import { TH, rr, circ, ink } from '@as/render/theme.js';
import { TAU } from '@as/core/math.js';

/**
 * Скин Брана «Парадный привратник» (heroes/skins.js): медвежья шапка караула,
 * алый мундир с золотыми пуговицами и погонами, короткий плащ с горностаем.
 * Размеры — в тех же локальных единицах, что drawHero (R = 16), и внутри тех
 * же контуров торса и головы: скин не меняет ни габарита, ни точки, откуда
 * бьёт дробовик. Позолоченные стволы — `gilt` в drawWeapon (render/hero.js).
 *
 * Красное у базового Брана — лицо и форма. Здесь кожа естественного тона,
 * а красное уходит в мундир и плащ: опознаётся он по высокой шапке и золоту.
 */

const COAT = '#bf2f2c';
const COAT_DARK = '#7f1f1f';
const GOLD = '#f0c04a';
const GOLD_DARK = '#94701a';
const FUR = '#2a2420';
const FUR_LIGHT = '#4a413a';
const ERMINE = '#f4f1e8';

function torsoPath(ctx, R) { rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); }

/** Мундир: два ряда пуговиц, золотой кант воротника, белый ремень и погоны. */
export function drawParadeCoat(ctx, R, lw, face) {
  torsoPath(ctx, R);
  ctx.fillStyle = COAT; ctx.fill();
  ctx.save(); torsoPath(ctx, R); ctx.clip();
  ctx.fillStyle = COAT_DARK; ctx.fillRect(-R, R * 0.5, R * 2, R);
  // белый ремень по поясу и золотая пряжка со стороны взгляда
  ctx.fillStyle = ERMINE; ctx.fillRect(-R, R * 0.44, R * 2, R * 0.1);
  ctx.fillStyle = GOLD; rr(ctx, face * R * 0.1 - R * 0.1, R * 0.4, R * 0.2, R * 0.18, 2); ctx.fill();
  // два ряда пуговиц
  ctx.fillStyle = GOLD;
  for (const x of [-0.2, 0.2]) for (let i = 0; i < 3; i++) { circ(ctx, x * R, R * (0.0 + i * 0.14), R * 0.045); ctx.fill(); }
  // золотой кант воротника
  ctx.strokeStyle = GOLD; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(-R * 0.5, -R * 0.1); ctx.quadraticCurveTo(0, R * 0.12, R * 0.5, -R * 0.1); ctx.stroke();
  ctx.restore();
  torsoPath(ctx, R); ink(ctx, lw);
  // погоны: золотые подушки на плечах, с бахромой
  for (const s of [-1, 1]) {
    ctx.fillStyle = GOLD; rr(ctx, s * R * 0.62 - R * 0.17, -R * 0.12, R * 0.34, R * 0.2, R * 0.08); ctx.fill(); ink(ctx, lw * 0.6);
    ctx.strokeStyle = GOLD_DARK; ctx.lineWidth = lw * 0.4;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(s * R * 0.62 + i * R * 0.09, R * 0.08); ctx.lineTo(s * R * 0.62 + i * R * 0.09, R * 0.17); ctx.stroke(); }
  }
}

/**
 * Медвежья шапка: высокий меховой цилиндр, золотая бляха и красный
 * султанчик сбоку. Мех — штрихами по краю, иначе гладкий овал читается
 * шлемом. Козырька нет: лицо Брана открыто целиком, а сердитый взгляд —
 * половина его облика.
 */
export function drawBearskin(ctx, r, lw) {
  const top = -r;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, top + r * 0.42);
    ctx.quadraticCurveTo(-r * 0.95, top - r * 0.6, -r * 0.55, top - r * 1.0);
    ctx.quadraticCurveTo(0, top - r * 1.22, r * 0.55, top - r * 1.0);
    ctx.quadraticCurveTo(r * 0.95, top - r * 0.6, r * 0.78, top + r * 0.42);
    ctx.quadraticCurveTo(0, top + r * 0.2, -r * 0.78, top + r * 0.42);
    ctx.closePath();
  };
  ctx.fillStyle = FUR; body(); ctx.fill(); ink(ctx, lw);
  ctx.save(); body(); ctx.clip();
  // мех: короткие штрихи вразнобой, детерминированно
  ctx.strokeStyle = FUR_LIGHT; ctx.lineWidth = lw * 0.5; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const a = ((i * 37) % 100) / 100, b = ((i * 61) % 100) / 100;
    const x = -r * 0.7 + a * r * 1.4, y = top - r * 1.0 + b * r * 1.3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (a - 0.5) * 3, y + 3.4); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, top - r * 0.7, r * 0.22, r * 0.4, -0.3, 0, TAU); ctx.fill();
  ctx.restore();
  // золотая бляха и красный султанчик сбоку
  ctx.fillStyle = GOLD; circ(ctx, r * 0.02, top + r * 0.12, r * 0.15); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = GOLD_DARK; circ(ctx, r * 0.02, top + r * 0.12, r * 0.06); ctx.fill();
  ctx.fillStyle = COAT; rr(ctx, r * 0.55, top - r * 0.7, r * 0.18, r * 0.5, r * 0.08); ctx.fill(); ink(ctx, lw * 0.6);
  // подбородный ремешок — тонкая золотая цепочка вдоль щёк
  ctx.strokeStyle = GOLD; ctx.lineWidth = lw * 0.45;
  ctx.beginPath(); ctx.moveTo(-r * 0.78, top + r * 0.42); ctx.quadraticCurveTo(-r * 0.7, top + r * 1.2, 0, top + r * 1.84); ctx.stroke();
}

/**
 * Короткий плащ за спиной вместо наплечников: алое сукно, горностаевая
 * опушка и золотая застёжка. Вылет за плечо тот же, что у баллона пожарного.
 */
export function drawRoyalCape(ctx, R, lw, t) {
  ctx.save();
  ctx.translate(-R * 0.6, 0);
  const sway = Math.sin(t * 3) * 0.8;
  ctx.fillStyle = COAT_DARK;
  ctx.beginPath();
  ctx.moveTo(R * 0.1, -R * 0.2);
  ctx.quadraticCurveTo(-R * 0.55, -R * 0.1, -R * 0.55 + sway, R * 0.9);
  ctx.lineTo(R * 0.2, R * 0.8);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.9);
  // горностаевая опушка по нижнему краю
  ctx.fillStyle = ERMINE;
  ctx.beginPath(); ctx.moveTo(-R * 0.55 + sway, R * 0.9); ctx.lineTo(R * 0.2, R * 0.8); ctx.lineTo(R * 0.2, R * 0.62); ctx.lineTo(-R * 0.5 + sway, R * 0.72);
  ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.6);
  ctx.fillStyle = TH.outline;
  for (const x of [-0.3, 0, 0.12]) { circ(ctx, R * x + sway * (x < 0 ? 0.6 : 0.2), R * (0.8 - x * 0.1), 1.2); ctx.fill(); }
  ctx.restore();
}
