import { shade, ink } from '@as/render/theme.js';

/**
 * Волосы «из-под шапки» для скинов: шапка рисуется поверх, и наружу остаются
 * виски, бакенбарды и пряди за ушами. Без них голова под шапкой читается
 * лысой — на это жаловались у Брана, Трубика и Финна без шлема.
 *
 * Рисуются в осях головы после лица и до шапки (drawHeadTop в render/hero.js),
 * по полю облика `hairCap` — цвету волос. `hairLong` — длинные пряди по бокам
 * лица, до плеч; без него — короткая стрижка с бакенбардами.
 *
 * Линия лба выбрана выше бровей (−0.52 r): брови держат выражение лица,
 * и чёлка, севшая на них, делала бойца сонным.
 */
export function drawHairCap(ctx, r, lw, col, long = false) {
  const line = -r * 0.52;
  const side = long ? r * 0.62 : r * 0.14;     // докуда спускается бакенбард
  const out = long ? 1.14 : 1.04;              // длинные пряди шире головы
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-r * 1.0, side);
    if (long) ctx.lineTo(-r * 0.9, side + r * 0.28);   // рваный конец пряди
    ctx.lineTo(-r * out, long ? side * 0.3 : 0);
    ctx.arc(0, 0, r * 1.04, Math.PI, Math.PI * 2);
    ctx.lineTo(r * out, long ? side * 0.3 : 0);
    if (long) ctx.lineTo(r * 0.9, side + r * 0.28);
    ctx.lineTo(r * 1.0, side);
    ctx.lineTo(r * 0.86, side * 0.55);
    ctx.lineTo(r * 0.78, -r * 0.14);
    ctx.quadraticCurveTo(r * 0.6, line - r * 0.02, r * 0.4, line);
    ctx.lineTo(r * 0.2, line + r * 0.1);
    ctx.lineTo(0, line - r * 0.02);
    ctx.lineTo(-r * 0.2, line + r * 0.1);
    ctx.lineTo(-r * 0.4, line);
    ctx.quadraticCurveTo(-r * 0.6, line - r * 0.02, -r * 0.78, -r * 0.14);
    ctx.lineTo(-r * 0.86, side * 0.55);
    ctx.closePath();
  };
  path(); ctx.fillStyle = col; ctx.fill(); ink(ctx, lw * 0.8);
  // пряди: две-три полосы потемнее по ходу волос
  ctx.save(); path(); ctx.clip();
  ctx.strokeStyle = shade(col, 0.82); ctx.lineWidth = lw * 0.5; ctx.lineCap = 'round';
  for (const x of [-0.62, -0.3, 0.05, 0.4, 0.7]) {
    ctx.beginPath(); ctx.moveTo(r * x * 0.6, -r * 1.02); ctx.quadraticCurveTo(r * x * 1.1, -r * 0.7, r * x * 1.3, line); ctx.stroke();
  }
  ctx.restore();
}
