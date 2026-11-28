import { MAX_LEVEL } from '@as/progression/levels.js';

/**
 * Звёздные силы — пассивные способности бойца. Открываются на последнем
 * уровне силы: до девятого прокачка растит числа, после — меняет то, как
 * бойцом играют. Сила не прибавка к урону, а правило поверх атаки или супера,
 * поэтому до неё доходят, уже зная бойца.
 *
 * В бой идёт одна сила — выбранная. Их несколько не для того, чтобы собрать
 * все и сложить, а чтобы выбрать под карту и под себя.
 *
 * Сами силы описаны у бойца (`hero.starPowers`), их числа — в его `stats`,
 * как и остальной баланс. Здесь только общие правила: когда открывается,
 * сколько стоит и как описание подставляет числа.
 */

export const STAR_LEVEL = MAX_LEVEL;

/* Цена одной силы. Весь путь до девятого уровня стоит 3090 монет, сила —
   ещё около двух третей этого: заметная покупка, но не вторая прокачка. */
export const STAR_PRICE = 2000;

export const starPowersOf = (hero) => hero?.starPowers || [];

export const starPowerOf = (hero, id) => starPowersOf(hero).find((sp) => sp.id === id) || null;

/**
 * Описание силы по частям: `[{ text, num }]`, где `num` — число из `stats`.
 * В описании числа записаны ссылками: `{capIdle}` — как есть, `{capDmg%}` —
 * долей в процентах, `{+capDmg%}` — с плюсом, который подсвечивается вместе
 * с числом. Так текст не расходится с балансом: правишь `stats` —
 * меняется и то, что написано на экране.
 *
 * Числа подставляются как есть. Сила работает только с STAR_LEVEL — девятого,
 * а в `stats` лежат числа именно девятого уровня (progression/levels.js),
 * поэтому от уровня силы не растут: расти им некуда. Растут они только от
 * кубов Столкновения (`starMul` в entities/brawler.js), а кубов вне матча
 * нет, — так что описание обещает ровно то, что сила делает на входе в бой.
 */
export function starText(sp, stats) {
  const parts = [];
  const re = /\{(\+?)(\w+)(%?)\}/g;
  let last = 0;
  for (let m; (m = re.exec(sp.desc));) {
    if (m.index > last) parts.push({ text: sp.desc.slice(last, m.index), num: false });
    const v = stats[m[2]];
    const text = m[3] ? Math.round(v * 100) + '%'
      : String(Number(Number(v).toFixed(2))).replace('.', ',');
    parts.push({ text: m[1] + text, num: true });
    last = re.lastIndex;
  }
  if (last < sp.desc.length) parts.push({ text: sp.desc.slice(last), num: false });
  return parts;
}
