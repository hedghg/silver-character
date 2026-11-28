import blaster from '@as/heroes/blaster.js';
import tank from '@as/heroes/tank.js';
import assassin from '@as/heroes/assassin.js';
import damage from '@as/heroes/damage.js';
import control from '@as/heroes/control.js';
import support from '@as/heroes/support.js';
import artillery from '@as/heroes/artillery.js';
import korzhik from '@as/heroes/korzhik.js';
import finn from '@as/heroes/finn.js';
import nile from '@as/heroes/nile.js';
import trubik from '@as/heroes/trubik.js';
import ferry from '@as/heroes/ferry.js';
import mira from '@as/heroes/mira.js';
import alice from '@as/heroes/alice.js';
import sentinel from '@as/heroes/sentinel.js';

/**
 * Реестр героев. Каждый класс — отдельный файл, добавляется одной строкой сюда.
 * Скорость все берут из общей шкалы speed.js, а редкость — из rarity.js:
 * обе шкалы общие, боец выбирает ступень, а не назначает себе число.
 * Все семь классов на месте: Стрелок, Танк, Убийца, Урон, Контроль,
 * Поддержка, Артиллерия. Класс не обязан быть у одного бойца: Коржик —
 * второй Убийца, Финн — второй Танк, Трубик — вторая Поддержка, Тина —
 * второй Урон, Мира — третий Контроль, Алиса — четвёртый, Робин — второй Стрелок, и ключ у бойца
 * свой, а не класса.
 */
export const HEROES = { blaster, tank, assassin, damage, control, support, artillery, korzhik, finn, nile, trubik, ferry, mira, alice, sentinel };
export const HERO_LIST = Object.values(HEROES);
export const getHero = (id) => HEROES[id] || blaster;
