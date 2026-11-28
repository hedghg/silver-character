import { TH, shade, rr, circ, ink } from '@as/render/theme.js';

/** Детали лежат внутри исходных контуров головы, торса и оружия.
 * Так новый костюм не меняет ни видимый размер бойца, ни точки прицеливания. */
export function detailTorso(ctx, id, r, col, lw) {
  if (id !== 'assassin') {
    jersey(ctx, r, col, lw);
    return;
  }
  ctx.save();
  rr(ctx, -r * 0.72, -r * 0.12, r * 1.44, r * 1.02, r * 0.5);
  ctx.clip();
  ctx.fillStyle = shade(col, id === 'assassin' ? 0.32 : 0.55);
  ctx.fillRect(-r, -r, r * 2, r * 3);
  ctx.fillStyle = id === 'assassin' ? col : '#eee6bb';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.58, -r * 0.12);
    ctx.lineTo(s * r * 0.16, r * 0.24);
    ctx.lineTo(s * r * 0.32, r * 0.8);
    ctx.lineTo(s * r * 0.65, r * 0.8);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = id === 'assassin' ? '#302840' : '#795e3a';
  ctx.fillRect(-r, r * 0.53, r * 2, r * 0.16);
  ctx.fillStyle = id === 'assassin' ? '#c9b6ff' : '#ffdb7b';
  rr(ctx, -r * 0.12, r * 0.5, r * 0.24, r * 0.22, 1); ctx.fill();
  ctx.strokeStyle = shade(col, 1.25); ctx.lineWidth = lw * 0.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.51, r * 0.09); ctx.lineTo(-r * 0.36, r * 0.43); ctx.stroke();
  ctx.restore();
}

export function detailFace(ctx, id, r, col, lw, pdx, pdy) {
  ctx.save();
  circ(ctx, 0, 0, r); ctx.clip();
  const dark = shade(col, id === 'assassin' ? 0.3 : 0.72);
  ctx.fillStyle = dark; ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(-r * 0.12, -r * 0.1, r * 0.84, r * 0.97, -0.2, 0, Math.PI * 2); ctx.fill();

  if (id === 'assassin') {
    // Проём и нижняя повязка превращают круглую голову в лицо под капюшоном.
    ctx.fillStyle = '#211c37';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.65);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.35, r * 0.79, r * 0.28);
    ctx.lineTo(0, r * 0.76); ctx.lineTo(-r * 0.79, r * 0.28);
    ctx.quadraticCurveTo(-r * 0.9, -r * 0.35, 0, -r * 0.65);
    ctx.fill();
    ctx.fillStyle = '#eefaff';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.64, -r * 0.18 + pdy * 0.25);
      ctx.lineTo(s * r * 0.12, r * 0.01 + pdy * 0.25);
      ctx.lineTo(s * r * 0.23, r * 0.2 + pdy * 0.25);
      ctx.lineTo(s * r * 0.57, r * 0.15 + pdy * 0.25);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = shade(col, 0.57);
    ctx.beginPath(); ctx.moveTo(-r * 0.73, r * 0.34); ctx.lineTo(0, r * 0.21);
    ctx.lineTo(r * 0.73, r * 0.34); ctx.lineTo(0, r * 0.91); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#bda2ff'; ctx.lineWidth = lw * 0.45;
    ctx.beginPath(); ctx.moveTo(-r * 0.71, -r * 0.17);
    ctx.quadraticCurveTo(-r * 0.68, -r * 0.45, -r * 0.25, -r * 0.66); ctx.stroke();
    ctx.strokeStyle = shade(col, 0.85);
    ctx.beginPath(); ctx.moveTo(-r * 0.41, r * 0.49); ctx.lineTo(r * 0.19, r * 0.67); ctx.stroke();
  }
  ctx.restore();
  circ(ctx, 0, 0, r); ink(ctx, lw);
}

export function detailWeapon(ctx, id, r, lw) {
  ctx.save();
  if (id === 'assassin') {
    ctx.fillStyle = '#b5a4f2';
    ctx.beginPath(); ctx.moveTo(r * 0.48, 0); ctx.lineTo(r * 1.25, 0); ctx.lineTo(r * 0.48, 4.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = lw * 0.35;
    ctx.beginPath(); ctx.moveTo(r * 0.57, -3.5); ctx.lineTo(r * 1.12, -0.7); ctx.stroke();
  }
  ctx.restore();
}

function jersey(ctx, r, col, lw) {
  ctx.save();
  rr(ctx, -r * 0.72, -r * 0.12, r * 1.44, r * 1.02, r * 0.5); ctx.clip();
  ctx.fillStyle = shade(col, 0.42); ctx.fillRect(-r, -r, r * 2, r * 3);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.12); ctx.lineTo(0, r * 0.1);
  ctx.lineTo(r * 0.42, -r * 0.12); ctx.lineTo(r * 0.5, r); ctx.lineTo(-r * 0.5, r); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(col, 1.25); ctx.lineWidth = lw * 0.5;
  ctx.beginPath(); ctx.moveTo(-r * 0.54, r * 0.18); ctx.lineTo(-r * 0.48, r * 0.62); ctx.stroke();
  ctx.fillStyle = '#192838'; circ(ctx, 0, r * 0.2, r * 0.28); ctx.fill();
  ctx.restore();
}

/** Рюкзак вынесен из-под торса, но остаётся между краями головы и ступнями.
 * Контрастный клапан и боковые карманы читаются и на игровом масштабе. */
export function detailBackpack(ctx, r, col, lw) {
  ctx.save();
  ctx.fillStyle = '#425468';
  rr(ctx, -r * 0.92, -r * 0.9, r * 1.84, r * 1.5, r * 0.25); ctx.fill(); ink(ctx, lw * 0.8);
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#73889a';
    rr(ctx, s * r * 0.75 - r * 0.12, -r * 0.55, r * 0.24, r * 0.6, r * 0.08); ctx.fill();
    ctx.fillStyle = shade(col, 0.7);
    rr(ctx, s * r * 0.73 - r * 0.13, r * 0.08, r * 0.26, r * 0.32, r * 0.06); ctx.fill();
    ctx.fillStyle = '#ffe49b'; ctx.fillRect(s * r * 0.73 - 1, r * 0.1, 2, r * 0.12);
  }
  ctx.restore();
}

export function detailFeatures(ctx, id, r, col, lw, pdx, pdy) {
  ctx.save();
  circ(ctx, 0, 0, r); ctx.clip();
  if (id === 'blaster') {
    for (const s of [-1, 1]) {
      const x = s * r * 0.34;
      ctx.fillStyle = '#d8eef7'; circ(ctx, x, -r * 0.05, r * 0.3); ctx.fill(); ink(ctx, lw * 0.65);
      ctx.fillStyle = '#4385a5';
      ctx.beginPath(); ctx.ellipse(x + pdx * 0.45, -r * 0.02 + pdy * 0.3, r * 0.14, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; circ(ctx, x - r * 0.09, -r * 0.16, r * 0.07); ctx.fill();
    }
  }
  ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 0.55; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.48); ctx.lineTo(r * 0.03, r * 0.55); ctx.lineTo(r * 0.25, r * 0.43); ctx.stroke();
  ctx.restore();
}

export function detailHat(ctx, id, r, col, lw) {
  ctx.save();
  if (id === 'blaster') {
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(-r * 0.18, -r * 0.68);
    ctx.lineTo(0, -r * 0.68); ctx.lineTo(-r * 0.06, -r * 0.48);
    ctx.lineTo(r * 0.23, -r * 0.78); ctx.lineTo(r * 0.05, -r * 0.78); ctx.closePath(); ctx.fill();
  } else if (id === 'tank') {
    ctx.fillStyle = col;
    rr(ctx, -2, -r - 5, 4, 9, 2); ctx.fill();
    ctx.strokeStyle = '#dce9ef'; ctx.lineWidth = lw * 0.6;
    ctx.beginPath(); ctx.moveTo(-r * 0.62, -r * 0.88); ctx.lineTo(-r * 0.4, -r * 1.03); ctx.stroke();
  } else if (id === 'damage') {
    ctx.fillStyle = '#ffe0ca'; circ(ctx, r * 0.2 - 1.2, -r - 18, 1.5); ctx.fill();   // блик на шарике антенны
  }
  ctx.restore();
}
