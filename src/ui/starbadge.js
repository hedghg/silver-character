/**
 * Значок звёздной силы: у всех одна основа — золотая восьмиконечная звезда
 * с гранями и бордовое гнездо — и свой символ в гнезде. Основа говорит «это
 * звёздная сила» издалека, символ — какая именно, уже вблизи. Поэтому символ
 * плоский и без обводки: в слоте на экране бойца значок всего полсотни
 * пикселей, и обводка съела бы его целиком.
 *
 * Рисуется в квадрате 120×120, центр звезды в (60, 60). Закрытая сила — та же
 * картинка в сером с замком в углу: видно, что это за сила, но не то, что
 * она уже твоя.
 */

const INK = '#0b1a26';
const GOLD = '#ffc93c';
const PIT = '#6a0f2c';
const GREY = '#9aa4ad';
const PIT_LOCKED = '#3d434a';

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function outline(ctx, lw) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/* Вершины звезды: чётные — лучи, нечётные — впадины. */
function starPts(outer, inner) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    pts.push([60 + Math.cos(a) * r, 60 + Math.sin(a) * r]);
  }
  return pts;
}

/**
 * Звезда с гранями. Грань между внешним и внутренним контуром светлеет,
 * если смотрит на свет сверху слева, и темнеет, если от него: так плоский
 * многоугольник читается как огранённый металл без единой текстуры.
 */
function base(ctx, locked) {
  const outer = starPts(54, 42);
  const inner = starPts(44, 34);

  ctx.save();
  ctx.translate(0, 4);
  poly(ctx, outer);
  ctx.fillStyle = 'rgba(11, 26, 38, .35)';
  ctx.fill();
  ctx.restore();

  poly(ctx, outer);
  ctx.fillStyle = locked ? GREY : '#f6a623';
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16;
    const mx = (outer[i][0] + outer[j][0]) / 2 - 60;
    const my = (outer[i][1] + outer[j][1]) / 2 - 60;
    const light = (-mx * 0.55 - my * 0.83) / Math.hypot(mx, my);
    poly(ctx, [outer[i], outer[j], inner[j], inner[i]]);
    if (light > 0) ctx.fillStyle = locked ? `rgba(255,255,255,${0.15 + light * 0.5})` : `rgba(255,248,200,${0.15 + light * 0.55})`;
    else ctx.fillStyle = locked ? `rgba(40,50,60,${-light * 0.45})` : `rgba(150,60,0,${-light * 0.45})`;
    ctx.fill();
  }
  poly(ctx, inner);
  const g = ctx.createLinearGradient(0, 20, 0, 100);
  g.addColorStop(0, locked ? '#c9d0d6' : '#ffd84a');
  g.addColorStop(1, locked ? '#7d8791' : '#f08a1c');
  ctx.fillStyle = g;
  ctx.fill();
  poly(ctx, outer);
  outline(ctx, 5);

  ctx.beginPath();
  ctx.arc(60, 60, 31, 0, Math.PI * 2);
  ctx.fillStyle = locked ? PIT_LOCKED : PIT;
  ctx.fill();
  outline(ctx, 4);
  // тень от верхнего края гнезда: символ лежит в углублении, а не на крышке
  ctx.beginPath();
  ctx.arc(60, 60, 28, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(0, 0, 0, .3)';
  ctx.lineWidth = 4;
  ctx.stroke();
}

/** Молния-зигзаг с центром (x, y) и высотой h. */
function bolt(ctx, x, y, h) {
  const s = h / 40;
  poly(ctx, [[4, -20], [-10, 3], [-1, 3], [-5, 20], [10, -4], [1, -4], [6, -20]]
    .map(([px, py]) => [x + px * s, y + py * s]));
}

function lock(ctx) {
  ctx.beginPath();
  ctx.arc(88, 86, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#e9eef5';
  ctx.fill();
  outline(ctx, 4);
  ctx.beginPath();
  ctx.arc(88, 82, 5, Math.PI, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(81, 82, 14, 10);
}

export const STAR_GLYPHS = {
  /* Конденсатор: молния в шкале заряда. Шкала заполнена не до конца — та же
     полоска, что копится над здоровьем Вольта в бою. */
  capacitor(ctx, color, locked) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(60, 60, 21, -Math.PI / 2 + 0.35, Math.PI * 1.5 - 0.35);
    ctx.strokeStyle = locked ? 'rgba(154, 164, 173, .3)' : 'rgba(255, 201, 60, .28)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(60, 60, 21, -Math.PI / 2 + 0.35, Math.PI * 0.95);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    bolt(ctx, 60, 60, 28);
    ctx.fill();
  },
  /* На ходу: две шевроны вперёд и полоса скорости за ними — прицел в движении. */
  onrun(ctx, color) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 7;
    for (const x of [44, 66]) {
      ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x + 18, 60); ctx.lineTo(x, 80); ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, 60); ctx.lineTo(40, 60); ctx.stroke();
  },
  /* Охотничий азарт: прицельное кольцо с засечками и точкой в центре. */
  huntzeal(ctx, color) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(60, 60, 20, 0, Math.PI * 2); ctx.stroke();
    for (const [x1, y1, x2, y2] of [[60, 34, 60, 46], [60, 74, 60, 86], [34, 60, 46, 60], [74, 60, 86, 60]]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(60, 60, 5, 0, Math.PI * 2); ctx.fill();
  },
  /* Заземление: знак заземления, стойка которого — сама молния. */
  grounding(ctx, color) {
    ctx.fillStyle = color;
    bolt(ctx, 60, 49, 30);
    ctx.fill();
    for (const [x, y, w, h] of [[42, 64, 36, 6], [48, 73, 24, 5], [54, 81, 12, 4]]) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, h / 2);
      ctx.fill();
    }
  },
  /* Короткое замыкание: два оборванных провода и искра между ними. */
  shortcircuit(ctx, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(36, 78); ctx.quadraticCurveTo(40, 62, 50, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(84, 42); ctx.quadraticCurveTo(80, 58, 70, 56); ctx.stroke();
    bolt(ctx, 60, 60, 30);
    ctx.fill();
  },
  /* Импульс: молния, за которой тянутся полосы скорости. */
  impulse(ctx, color) {
    ctx.fillStyle = color;
    bolt(ctx, 67, 60, 36);
    ctx.fill();
    for (const [x, y, w] of [[36, 48, 18], [32, 60, 22], [36, 72, 18]]) {
      ctx.beginPath();
      ctx.roundRect(x, y - 2.5, w, 5, 2.5);
      ctx.fill();
    }
  },
  /* Полная тарелка: три коржика на блюде — третий крупнее, он и бьёт больнее. */
  fullplate(ctx, color) {
    shrink(ctx, 0.66);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(24, 76, 72, 7, 3.5);
    ctx.fill();
    // коржики отдельно друг от друга и от блюда: слитые в одно пятно, они не читались
    for (const [x, y, r] of [[36, 63, 9.5], [59, 63, 9.5], [84, 60, 12.5]]) {
      scallop(ctx, x, y, r);
      ctx.fill();
    }
    ctx.restore();
  },
  /* Хрупкий лёд: льдинка, расколотая надвое. Трещина — просвет между
     половинками, а не линия поверх: без обводки линию съел бы маленький слот. */
  frail(ctx, color) {
    shrink(ctx, 0.74);
    ctx.fillStyle = color;
    poly(ctx, [[60, 24], [86, 40], [72, 52], [64, 66], [52, 78], [36, 88], [32, 42]]);
    ctx.fill();
    poly(ctx, [[92, 46], [88, 82], [60, 98], [44, 92], [58, 84], [70, 72], [78, 58]]);
    ctx.fill();
    ctx.restore();
  },
  /* Стужа: снежинка — тот же знак, что лежит на самом поле. Лучи толстые:
     тонкие в слоте на полсотни пикселей сливались в кляксу. */
  stuzha(ctx, color) {
    shrink(ctx, 0.78);
    ctx.strokeStyle = color; ctx.lineCap = 'round';
    ctx.translate(60, 62);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.stroke();
      ctx.lineWidth = 6;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 20, 0); ctx.lineTo(s * 30, -10);
        ctx.moveTo(s * 20, 0); ctx.lineTo(s * 30, 10);
        ctx.stroke();
      }
    }
    ctx.restore();
  },
  /* На четыре лапы: отпечаток кошачьей лапы. */
  fourpaws(ctx, color) {
    shrink(ctx, 0.76);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(60, 70, 17, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, rx, ry, a] of [[38, 52, 7, 9, -0.35], [51, 40, 7, 10, -0.12], [69, 40, 7, 10, 0.12], [82, 52, 7, 9, 0.35]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
  /* Тёплый свет: сердце, от которого расходятся лучи. */
  warmlight(ctx, color) {
    shrink(ctx, 0.72);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(60, 84);
    ctx.bezierCurveTo(30, 64, 36, 38, 60, 50);
    ctx.bezierCurveTo(84, 38, 90, 64, 60, 84);
    ctx.fill();
    for (const a of [-2.4, -1.57, -0.74]) {
      ctx.save();
      ctx.translate(60 + Math.cos(a) * 36, 58 + Math.sin(a) * 36);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.roundRect(-3, -8, 6, 16, 3);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  },
  /* Обжигающая аура: язык пламени внутри кольца поля. */
  scorch(ctx, color) {
    shrink(ctx, 0.72);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(60, 78, 34, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(60, 80);
    ctx.bezierCurveTo(40, 76, 42, 52, 56, 30);
    ctx.bezierCurveTo(58, 46, 66, 46, 68, 38);
    ctx.bezierCurveTo(82, 56, 78, 78, 60, 80);
    ctx.fill();
    ctx.restore();
  },
  /* Второе дыхание: перемотка вперёд. Сила меняет одно — темп, и значок
     говорит ровно это, без попыток нарисовать ещё и порог здоровья:
     в гнезде шириной в шестьдесят пикселей второй смысл не читается. */
  secondwind(ctx, color) {
    ctx.fillStyle = color;
    poly(ctx, [[42, 42], [42, 78], [61, 60]]);
    ctx.fill();
    poly(ctx, [[59, 42], [59, 78], [78, 60]]);
    ctx.fill();
  },
  /* Последний рубеж: щит с поперечиной внизу — та самая черта, ниже которой
     он включается. Поперечина приглушена, чтобы издалека значок читался
     щитом, а вблизи — щитом с рубежом. */
  lastline(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(60, 38);
    ctx.lineTo(79, 45);
    ctx.quadraticCurveTo(79, 73, 60, 84);
    ctx.quadraticCurveTo(41, 73, 41, 45);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = INK;
    ctx.fillRect(43, 66, 34, 6);
    ctx.restore();
  },
  /* Зазубренный крюк: тот же крюк с буксира, только с зубьями на жале. */
  barbed(ctx, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    // ушко вместо поперечины: с поперечиной крюк читался вторым якорем,
    // а якорь у Финна уже занят соседней силой
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(60, 40, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(60, 46);
    ctx.lineTo(60, 66);
    ctx.arc(55, 66, 11, 0, Math.PI * 0.95);
    ctx.stroke();
    // зубья на самом древке: по ним и видно, что крюк снова кусается
    for (const y of [54, 66]) {
      poly(ctx, [[60, y], [73, y - 6], [60, y - 8]]);
      ctx.fill();
    }
  },
  /* Живо на палубу: якорь, уходящий в удар, — занос снят, остался сам удар. */
  ondeck(ctx, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(68, 41, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(68, 46); ctx.lineTo(68, 78); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(57, 53); ctx.lineTo(79, 53); ctx.stroke();
    ctx.beginPath();
    ctx.arc(68, 62, 16, Math.PI * 0.16, Math.PI * 0.84);
    ctx.stroke();
    for (const [x, y, w] of [[38, 52, 12], [34, 66, 16]]) {
      ctx.beginPath();
      ctx.roundRect(x, y - 3, w, 6, 3);
      ctx.fill();
    }
  },
  /* Булька-Барабулька: жаба, свернувшаяся в ком, падает сверху — след
     в воздухе и удар о землю под ней. Про падение, а не про саму жабу. */
  barabulka(ctx, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(62, 58, 13, 0, Math.PI * 2); ctx.fill();
    for (const x of [55, 69]) { ctx.beginPath(); ctx.arc(x, 46, 5.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.lineWidth = 5;
    for (const [x0, y0, x1, y1] of [[42, 36, 49, 45], [52, 32, 56, 40], [36, 44, 45, 50]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    for (const [x0, y0, x1, y1] of [[42, 78, 49, 74], [62, 84, 62, 78], [80, 78, 74, 74]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  },
  /* Жабий гоп: отпечаток лапы с полосами скорости — про бег, а не про удар. */
  zeal(ctx, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(68, 66, 13, 11, 0, 0, Math.PI * 2); ctx.fill();
    for (const [x, y] of [[54, 48], [67, 42], [80, 48]]) {
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 5;
    for (const [x0, x1, y] of [[32, 46, 56], [32, 46, 68], [38, 50, 80]]) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
  },
  /* Ой: кислотная капля и разъеденные пузыри вокруг — дорожка, что расползается
     под ногами. Символ про след, а не про урон, поэтому это лужа, а не клякса. */
  oops(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(60, 40);
    ctx.bezierCurveTo(73, 58, 71, 76, 60, 76);
    ctx.bezierCurveTo(49, 76, 47, 58, 60, 40);
    ctx.closePath();
    ctx.fill();
    for (const [x, y, r] of [[43, 72, 6], [78, 68, 5], [80, 79, 3.5]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  },
  /* Взаимно: сердце с целебным крестом. Крест приглушён до чернил, чтобы
     издалека читалось сердце (это про любовь), а вблизи — что оно ещё и лечит. */
  mutual(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(60, 82);
    ctx.bezierCurveTo(34, 62, 40, 40, 52, 44);
    ctx.bezierCurveTo(57, 45.5, 60, 49, 60, 53);
    ctx.bezierCurveTo(60, 49, 63, 45.5, 68, 44);
    ctx.bezierCurveTo(80, 40, 86, 62, 60, 82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(56, 55, 8, 19);
    ctx.fillRect(50, 60.5, 20, 8);
  },
  /* Тяжёлый заряд: бомба с запалом и стрелкой вниз по боку — тяжелее
     обычной. Стрелка приглушена до чернил, как крест у Взаимно: издалека
     читается бомба, вблизи — что она тяжёлая. */
  heavy(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(58, 65, 17, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(58, 65); ctx.rotate(0.6);
    ctx.fillRect(-5, -24, 10, 7);
    ctx.restore();
    ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(71, 45); ctx.quadraticCurveTo(76, 40, 75, 36); ctx.stroke();
    ctx.fillStyle = INK;
    poly(ctx, [[54, 57], [62, 57], [62, 65], [67, 65], [58, 75], [49, 65], [54, 65]]);
    ctx.fill();
  },
  /* Кассета: малая бомба в центре и три заряда вокруг — ровно так, как они
     ложатся в бою: кольцом, поровну, первый по ходу броска. */
  cluster(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(60, 60, 9, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i / 3) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(60 + Math.cos(a) * 21, 60 + Math.sin(a) * 21, 7, 0, Math.PI * 2); ctx.fill();
    }
  },
  /* Теневой покров: сердце под куполом. Купол отстоит от сердца — это
     не второе сердце, а то, что лишнее лечение легло поверх. */
  veil(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(60, 84);
    ctx.bezierCurveTo(40, 70, 44, 52, 53, 55);
    ctx.bezierCurveTo(57, 56, 60, 59, 60, 62);
    ctx.bezierCurveTo(60, 59, 63, 56, 67, 55);
    ctx.bezierCurveTo(76, 52, 80, 70, 60, 84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(60, 64, 25, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  },
  /* Жатва: серп. Лезвие — полумесяц из двух дуг, рукоять уходит вниз;
     сила про добивание, и значок говорит «срезать», а не «лечить». */
  reap(ctx, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(58, 58, 22, Math.PI * 1.05, Math.PI * 0.2);
    ctx.arc(52, 62, 16, Math.PI * 0.15, Math.PI * 1.1, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(74, 72);
    ctx.lineTo(79, 81);
    ctx.stroke();
  },
  /* Боевой марш: нота на бегу — три черты скорости позади неё. Нота говорит,
     чья это сила (горн), черты — что она про скорость. */
  march(ctx, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(62, 75, 10, 7.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(70, 73); ctx.lineTo(70, 40);
    ctx.quadraticCurveTo(84, 46, 82, 58);
    ctx.stroke();
    ctx.lineWidth = 5;
    for (const [y, len] of [[48, 16], [60, 22], [72, 14]]) {
      ctx.beginPath(); ctx.moveTo(52 - len, y); ctx.lineTo(50, y); ctx.stroke();
    }
  },
  /* Полный горн: раструб горна с целебным крестом в зеве. Крест приглушён
     до чернил, как у «Взаимно»: издалека читается горн, вблизи — что лечит. */
  fullhorn(ctx, color) {
    shrink(ctx, 0.9);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(34, 55); ctx.lineTo(56, 55);
    ctx.quadraticCurveTo(70, 55, 84, 38);
    ctx.lineTo(84, 82);
    ctx.quadraticCurveTo(70, 65, 56, 65);
    ctx.lineTo(34, 65);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.roundRect(29, 52, 9, 16, 3); ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(72, 53, 6, 14);
    ctx.fillRect(68, 57, 14, 6);
    ctx.restore();
  },
  /* Звёздная чехарда: звезда, ударившая в одну цель, дугой перелетает
     во вторую. Две цели — два кружка, дуга точками — прыжок: символ
     читается как «попал и перескочил». (id силы остался от третьего
     отскока — см. heroes/mira.js.) */
  lucky(ctx, color) {
    shrink(ctx, 0.86);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    for (const [x, y] of [[36, 74], [78, 74]]) { ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); }
    // дуга прыжка — точками по кривой (40,60) → (57,26) → (74,60)
    for (let i = 1; i <= 5; i++) {
      const k = i / 6;
      const x = (1 - k) ** 2 * 40 + 2 * (1 - k) * k * 57 + k * k * 74;
      const y = (1 - k) ** 2 * 60 + 2 * (1 - k) * k * 26 + k * k * 60;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    fiveStar(ctx, 40, 50, 14);
    ctx.fill();
    ctx.restore();
  },
  /* Двойной ход: две шашки веером, у каждой бороздка чернилами. Две
     и разведены углом — значок читается «два броска сразу». */
  double(ctx, color) {
    for (const [x, y, a] of [[48, 70, -0.5], [72, 56, -0.2]]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y, 14, 10, a, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x, y, 14, 10, a, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, 8, 5.5, a, 0, Math.PI * 2); ctx.stroke();
    }
  },
  /* В дамки: две шашки стопкой и корона сверху — та же дамка, что лежит
     на полу. Шашки чернилами разделены, иначе стопка сливалась в бочку. */
  crown(ctx, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    for (const y of [75, 63]) {
      ctx.beginPath();
      ctx.ellipse(60, y + 6, 20, 8, 0, 0, Math.PI);
      ctx.lineTo(40, y);
      ctx.ellipse(60, y, 20, 8, 0, Math.PI, 0, true);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(60, y, 20, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(47, 59); ctx.lineTo(45, 39); ctx.lineTo(53, 48); ctx.lineTo(60, 34);
    ctx.lineTo(67, 48); ctx.lineTo(75, 39); ctx.lineTo(73, 59);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  },
  /* Звездопад: звезда падает со следом на сонное «z» — удар по спящему.
     «z» чернилами, как крест у «Полного горна»: издалека читается звезда. */
  starfall(ctx, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    for (const [x0, y0, x1, y1] of [[40, 39, 49, 48], [49, 35, 56, 42], [37, 48, 44, 54]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    fiveStar(ctx, 64, 60, 18);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(59, 56); ctx.lineTo(69, 56); ctx.lineTo(59, 66); ctx.lineTo(69, 66); ctx.stroke();
  },
};

/* Пятиконечная звезда без скруглений — в значке она крупная, и острия
   на кривых только размывали бы её. */
function fiveStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/* Символ обязан целиком лежать в гнезде радиусом 31 (кромка — ещё 2 px
   обводки). Блюдо и пальцы лапы рисовались с запасом до 36 px от центра
   и налезали на золото; проще ужать символ вокруг центра, чем пересчитывать
   каждую координату. Парный `ctx.restore()` — в конце символа. */
function shrink(ctx, k) {
  ctx.save();
  ctx.translate(60, 62);
  ctx.scale(k, k);
  ctx.translate(-60, -62);
}

/** Фигурный край печенья — тот же, что у коржика в бою. */
function scallop(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const k = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos(5 * a)), 0.55);
    const px = x + Math.cos(a) * r * k, py = y + Math.sin(a) * r * k;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/** Нарисовать значок в текущей системе координат (квадрат 120×120). */
export function drawStarBadge(ctx, glyph, locked = false) {
  base(ctx, locked);
  (STAR_GLYPHS[glyph] || STAR_GLYPHS.capacitor)(ctx, locked ? GREY : GOLD, locked);
  if (locked) lock(ctx);
}

/** Готовый канвас со значком; размер — в CSS-пикселях. */
export function starBadge(glyph, size, locked = false) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = size + 'px';
  cv.className = 'star-badge';
  const ctx = cv.getContext('2d');
  ctx.setTransform((size / 120) * dpr, 0, 0, (size / 120) * dpr, 0, 0);
  drawStarBadge(ctx, glyph, locked);
  return cv;
}
