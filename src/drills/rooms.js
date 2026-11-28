/**
 * Комнаты — короткие сценарии, в которых записывается игра человека.
 *
 * Зачем они нужны. Запись свободной игры (`core/replay.js`) даёт средние по
 * матчу, а средние прячут то, что боту нужнее всего: редкие ситуации почти не
 * встречаются, и по семи матчам не понять, как человек играет клатч 1 на 3
 * или как водит камеру, когда рядом никого нет. Комната ставит ровно одну
 * ситуацию и повторяет её каждый раз одинаково — поэтому вашу запись можно
 * сравнить с ботом в той же самой комнате, а не «в среднем по больнице».
 *
 * Комната — данные, а не код: карта, расстановка и условие конца. Все
 * координаты в тайлах, где 5.5 — середина шестого тайла. Правила исполняет
 * `modes/drill.js`, рисует список `ui/rooms.js`, а `tools/rooms.mjs` проверяет,
 * что никто не стоит в стене и каждую комнату можно пройти.
 *
 * Условие конца (`goal`):
 *   kill    — убить всех врагов; время вышло — не прошёл
 *   survive — дожить до конца времени
 *   time    — просто пройдёт время: комнаты без боя, где смотрят на ходьбу и камеру
 *   reach   — дойти по очереди до всех отметок `points`
 *   hold    — простоять `secs` секунд в круге `spot`
 *
 * Боец в комнате:
 *   bot     — обычный ИИ, `skill` 0.3 новичок … 0.85 потолок игры (docs/bots.md)
 *   dummy   — стоит, смотрит на игрока, здоровье как у бойца — его можно убить
 *   strafe  — болванка ходит туда-сюда (`period` секунд на полный круг);
 *             `fire` — ещё и постреливает вчетверо слабее обычного
 * `hp` — доля здоровья на старте; `at` — через сколько секунд появится.
 */

import { getHero } from '@as/heroes/index.js';

export const CATS = [
  { id: 'move',   title: 'БЕЗ БОЯ',       note: 'ходьба, камера, АФК — как ты двигаешься, когда никто не мешает' },
  { id: 'aim',    title: 'МИШЕНИ',        note: 'наводка: неподвижные, ходящие, стреляющие в ответ' },
  { id: 'duel',   title: 'ДУЭЛИ',         note: 'один на один с ботом разных классов и навыков' },
  { id: 'team',   title: 'ПЕРЕСТРЕЛКИ',   note: 'командные размены 2 на 2, 3 на 3 и с перекосом' },
  { id: 'clutch', title: 'КЛАТЧИ',        note: 'мало здоровья, мало патронов, много врагов' },
  { id: 'cover',  title: 'УКРЫТИЯ',       note: 'кусты, стены, засады и оборона' },
];

/* Шесть выстроенных дуэльных классов: те, у кого своя манера боя. Поддержку
   в дуэли не ставим — её бот лечит союзников, а союзников тут нет. */
const DUEL_HEROES = ['blaster', 'tank', 'assassin', 'damage', 'control', 'artillery',
  'korzhik', 'finn', 'nile', 'mira', 'ferry'];

const nameOf = (id) => getHero(id).name;
const bot = (hero, x, y, skill = 0.6, o = {}) => ({ kind: 'bot', hero, x, y, skill, ...o });
const dummy = (x, y, o = {}) => ({ kind: 'dummy', hero: 'tank', x, y, ...o });
const strafe = (x, y, period, o = {}) => ({ kind: 'strafe', hero: 'tank', x, y, period, ...o });

export const ROOMS = [];

function add(o) {
  ROOMS.push({
    goal: 'kill', time: 60, foes: [], allies: [],
    me: {}, ...o,
  });
}

/* ------------------------------------------------------------- без боя */

add({
  id: 'run_big', cat: 'move', title: 'Пробежка по большому полю', map: 'big', time: 90,
  brief: 'Пробеги по всем отметкам в любом темпе. Врагов нет — так видно, как ты ходишь и водишь камеру.',
  me: { x: 3.5, y: 3.5 },
  goal: 'reach', points: [{ x: 44.5, y: 3.5 }, { x: 44.5, y: 26.5 }, { x: 3.5, y: 26.5 }, { x: 24.5, y: 15.5 }],
});
add({
  id: 'run_maze', cat: 'move', title: 'Змейка', map: 'maze', time: 60,
  brief: 'Пройди змейку до выхода: то вправо, то влево. Повороты и упор в стены.',
  me: { x: 2.5, y: 2.5 },
  goal: 'reach', points: [{ x: 27.5, y: 6.5 }, { x: 2.5, y: 10.5 }, { x: 27.5, y: 14.5 }, { x: 2.5, y: 18.5 }],
});
add({
  id: 'run_bushes', cat: 'move', title: 'Пробежка по кустам', map: 'bushes', time: 60,
  brief: 'Кусты по краям и в центре. Пробеги через них к отметкам — обойти можно, а можно напрямик.',
  me: { x: 2.5, y: 9.5 },
  goal: 'reach', points: [{ x: 27.5, y: 9.5 }, { x: 5.5, y: 4.5 }, { x: 24.5, y: 13.5 }],
});
add({
  id: 'afk_stand', cat: 'move', title: 'АФК', map: 'open', time: 30, goal: 'time',
  brief: 'Стой и ничего не делай 30 секунд — как будто отошёл от компьютера. Мышь можно не трогать.',
  me: { x: 15.5, y: 9.5 },
});
add({
  id: 'look_around', cat: 'move', title: 'Осмотреться', map: 'big', time: 45, goal: 'time',
  brief: 'Води мышью по карте, будто высматриваешь врагов. Ходи как хочешь; главное — привычный взгляд.',
  me: { x: 24.5, y: 15.5 },
});
add({
  id: 'free_walk', cat: 'move', title: 'Вольная прогулка', map: 'big', time: 60, goal: 'time',
  brief: 'Просто ходи 60 секунд как в начале матча, когда идёшь к центру и никого не видно.',
  me: { x: 3.5, y: 26.5 },
});
add({
  id: 'bush_sit', cat: 'move', title: 'Посидеть в кусте', map: 'bushes', time: 40, goal: 'hold',
  brief: 'Заберись в центральный куст и посиди 12 секунд — как в засаде.',
  me: { x: 4.5, y: 9.5 }, spot: { x: 15, y: 9, r: 2 }, secs: 12,
});
add({
  id: 'strafe_dance', cat: 'move', title: 'Страф без цели', map: 'open', time: 30, goal: 'time',
  brief: 'Двигайся влево-вправо и вперёд-назад, как в бою, но врагов нет. Так видно, как ты страфишь сам по себе.',
  me: { x: 15.5, y: 9.5 },
});

/* ------------------------------------------------------------- мишени */

add({
  id: 'aim_near', cat: 'aim', title: 'Три мишени рядом', map: 'open',
  brief: 'Три неподвижные болванки в 3–4 тайлах. Убей их в удобном порядке.',
  me: { x: 12.5, y: 9.5 },
  foes: [dummy(16, 8), dummy(15.5, 12), dummy(8, 7.5)],
});
add({
  id: 'aim_mid', cat: 'aim', title: 'Мишени в среднем радиусе', map: 'open',
  brief: 'Болванки в 6–8 тайлах. Нужен боец, который достаёт (не Танк).',
  me: { x: 8.5, y: 9.5 },
  foes: [dummy(16, 5, { hp: 0.4 }), dummy(15.5, 14, { hp: 0.4 }), dummy(22.5, 9.5, { hp: 0.4 })],
});
add({
  id: 'aim_far', cat: 'aim', title: 'Дальние мишени', map: 'long',
  brief: 'Болванки на 9–12 тайлах в коридоре. Нужен дальнобойный боец (Стрелок, Град).',
  me: { x: 4.5, y: 6.5 },
  foes: [dummy(14.5, 6.5, { hp: 0.4 }), dummy(15.5, 2.5, { hp: 0.4 }), dummy(16, 10.5, { hp: 0.4 })],
});
add({
  id: 'aim_flick', cat: 'aim', title: 'Рывок между мишенями', map: 'open',
  brief: 'Шесть болванок вокруг тебя по кругу. Быстро переводи прицел с одной на другую.',
  me: { x: 15.5, y: 9.5 },
  foes: [dummy(15.5, 5.5, { hp: 0.3 }), dummy(19.5, 7.5, { hp: 0.3 }), dummy(19.5, 11.5, { hp: 0.3 }),
    dummy(15.5, 13.5, { hp: 0.3 }), dummy(11.5, 11.5, { hp: 0.3 }), dummy(11.5, 7.5, { hp: 0.3 })],
});
add({
  id: 'aim_strafe_slow', cat: 'aim', title: 'Ходящие мишени: медленно', map: 'long',
  brief: 'Две болванки ходят поперёк коридора не спеша. Лови упреждение.',
  me: { x: 6.5, y: 6.5 },
  foes: [strafe(16.5, 6.5, 3.4, { axis: 'y', hp: 0.4 }), strafe(20.5, 6.5, 3.4, { axis: 'y', hp: 0.4 })],
});
add({
  id: 'aim_strafe_fast', cat: 'aim', title: 'Ходящие мишени: быстро', map: 'long',
  brief: 'То же, но резче меняют направление. Упреждением почти не взять — нужен темп.',
  me: { x: 6.5, y: 6.5 },
  foes: [strafe(16.5, 6.5, 1.5, { axis: 'y', hp: 0.4 }), strafe(20.5, 6.5, 1.9, { axis: 'y', hp: 0.4 })],
});
add({
  id: 'aim_strafe_x', cat: 'aim', title: 'Мишень идёт на тебя и обратно', map: 'long',
  brief: 'Болванка ходит вдоль линии огня: то ближе, то дальше. Так меняется дистанция при том же угле.',
  me: { x: 4.5, y: 6.5 },
  foes: [strafe(15.5, 6.5, 3, { axis: 'x', hp: 0.4 }), strafe(15.5, 2.5, 2.4, { axis: 'x', hp: 0.4 })],
});
add({
  id: 'aim_gun_dodge', cat: 'aim', title: 'Стреляющая мишень', map: 'open', time: 75,
  brief: 'Болванка ходит и постреливает вчетверо слабее. Уворачивайся и попадай.',
  me: { x: 6.5, y: 9.5 },
  foes: [strafe(16.5, 9.5, 2.6, { axis: 'y', fire: true, hp: 0.6 })],
});
add({
  id: 'aim_two_guns', cat: 'aim', title: 'Две стреляющие мишени', map: 'open', time: 90,
  brief: 'Две болванки стреляют с разных сторон. Приоритет целей выбираешь сам.',
  me: { x: 12.5, y: 9.5 },
  foes: [strafe(20.5, 5.5, 2.4, { axis: 'y', fire: true, hp: 0.5 }), strafe(23.5, 14.5, 2.9, { axis: 'y', fire: true, hp: 0.5 })],
});
add({
  id: 'aim_door', cat: 'aim', title: 'Мишени за дверью', map: 'door',
  brief: 'Болванки в другой комнате: видно только через проход. Выглядывай и бей.',
  me: { x: 4.5, y: 6.5 },
  foes: [dummy(22.5, 4.5, { hp: 0.4 }), dummy(24.5, 8.5, { hp: 0.4 }), dummy(21.5, 11, { hp: 0.4 })],
});

/* ------------------------------------------------------------- дуэли */

for (const hero of DUEL_HEROES) {
  add({
    id: 'duel_' + hero, cat: 'duel', title: 'Дуэль · ' + nameOf(hero), map: 'open', time: 90,
    brief: 'Один на один с ботом среднего навыка. Он появится в другом конце поля.',
    me: { x: 3.5, y: 9.5 },
    foes: [bot(hero, 26.5, 8.5, 0.6)],
  });
}
for (const [skill, name] of [[0.3, 'новичок'], [0.85, 'потолок']]) {
  add({
    id: 'duel_skill_' + skill, cat: 'duel', title: 'Дуэль · ' + name, map: 'open', time: 90,
    brief: 'Тот же Ампер, но бот ' + (skill < 0.5 ? 'слабый' : 'самый сильный, какого игра выдаёт') + '.',
    me: { x: 3.5, y: 9.5 },
    foes: [bot('damage', 26.5, 8.5, skill)],
  });
}
for (const hero of ['blaster', 'assassin', 'artillery']) {
  add({
    id: 'duel_walls_' + hero, cat: 'duel', title: 'Дуэль за стенами · ' + nameOf(hero), map: 'walls', time: 90,
    brief: 'Между вами две стены с проходом. Бот в другой половине; обходи и выцеливай.',
    me: { x: 3.5, y: 9.5 },
    foes: [bot(hero, 26.5, 8.5, 0.7)],
  });
}
for (const hero of ['tank', 'assassin']) {
  add({
    id: 'duel_bush_' + hero, cat: 'duel', title: 'Дуэль в кустах · ' + nameOf(hero), map: 'bushes', time: 90,
    brief: 'Кусты по углам и посередине: бот может ждать в засаде, а можешь и ты.',
    me: { x: 2.5, y: 9.5 },
    foes: [bot(hero, 27.5, 9.5, 0.7)],
  });
}
add({
  id: 'duel_long_range', cat: 'duel', title: 'Дуэль двух дальнобойных', map: 'long', time: 90,
  brief: 'Длинный коридор и бот-стрелок. Дистанцию держат оба.',
  me: { x: 3.5, y: 6.5 },
  foes: [bot('blaster', 40.5, 6.5, 0.7)],
});

/* ------------------------------------------------------------- команды */

add({
  id: 'team_2v2', cat: 'team', title: '2 на 2', map: 'open', time: 120,
  brief: 'Ты и союзник-бот против двух ботов среднего навыка.',
  me: { x: 3.5, y: 9.5 },
  allies: [bot('damage', 3.5, 11.5, 0.6)],
  foes: [bot('blaster', 26.5, 7.5, 0.6), bot('tank', 26.5, 10.5, 0.6)],
});
add({
  id: 'team_3v3', cat: 'team', title: '3 на 3', map: 'walls', time: 150,
  brief: 'Трое на трое с обходом стен. Держись команды или иди в обход — как привык.',
  me: { x: 3.5, y: 9.5 },
  allies: [bot('tank', 3.5, 6.5, 0.6), bot('artillery', 3.5, 12.5, 0.6)],
  foes: [bot('assassin', 26.5, 6.5, 0.6), bot('blaster', 26.5, 9.5, 0.6), bot('control', 26.5, 12.5, 0.6)],
});
add({
  id: 'team_2v3', cat: 'team', title: '2 на 3', map: 'court', time: 150,
  brief: 'Ты с союзником против троих. Нужно размениваться грамотно.',
  me: { x: 3.5, y: 9.5 },
  allies: [bot('damage', 3.5, 12, 0.6)],
  foes: [bot('tank', 26.5, 6.5, 0.6), bot('blaster', 26.5, 9.5, 0.6), bot('assassin', 26.5, 12.5, 0.6)],
});
add({
  id: 'team_3v2', cat: 'team', title: '3 на 2', map: 'bushes', time: 120,
  brief: 'Перевес на твоей стороне. Как ты играешь, когда сильнее?',
  me: { x: 2.5, y: 9.5 },
  allies: [bot('tank', 2.5, 6.5, 0.6), bot('blaster', 2.5, 12.5, 0.6)],
  foes: [bot('damage', 27.5, 8, 0.6), bot('control', 27.5, 11, 0.6)],
});
add({
  id: 'team_2v2_vet', cat: 'team', title: '2 на 2 против сильных', map: 'open', time: 120,
  brief: 'Соперники — самые сильные боты. Союзник обычный.',
  me: { x: 3.5, y: 9.5 },
  allies: [bot('damage', 3.5, 11.5, 0.6)],
  foes: [bot('blaster', 26.5, 7.5, 0.85), bot('tank', 26.5, 10.5, 0.85)],
});
add({
  id: 'team_1v2', cat: 'team', title: '1 на 2', map: 'walls', time: 120,
  brief: 'Один против двоих ботов, зато здоровье полное.',
  me: { x: 3.5, y: 9.5 },
  foes: [bot('assassin', 26.5, 7.5, 0.6), bot('artillery', 26.5, 10.5, 0.6)],
});
add({
  id: 'team_support', cat: 'team', title: 'С союзником-лекарем', map: 'open', time: 120,
  brief: 'С тобой Аурис, против — двое. Смотрим, как ты играешь рядом с лекарем.',
  me: { x: 3.5, y: 9.5 },
  allies: [bot('support', 2.5, 11.5, 0.6)],
  foes: [bot('damage', 26.5, 8, 0.6), bot('tank', 26.5, 11, 0.6)],
});
add({
  id: 'team_kill_medic', cat: 'team', title: 'Убей лекаря', map: 'court', time: 120,
  brief: 'Во вражеской паре есть Аурис. Выбирай: лекаря первым или бойца.',
  me: { x: 3.5, y: 9.5 },
  foes: [bot('support', 26.5, 8.5, 0.6), bot('damage', 25.5, 10.5, 0.6)],
});

/* ------------------------------------------------------------- клатчи */

add({
  id: 'clutch_1v2', cat: 'clutch', title: 'Клатч 1 на 2', map: 'court', time: 120,
  brief: 'Ты один против двоих, здоровье полное. Двор с укрытиями.',
  me: { x: 15.5, y: 9.5 },
  foes: [bot('blaster', 4.5, 4.5, 0.6), bot('assassin', 26.5, 14, 0.6)],
});
add({
  id: 'clutch_1v3', cat: 'clutch', title: 'Клатч 1 на 3', map: 'court', time: 150,
  brief: 'Трое на одного. Дожить и разобрать по одному.',
  me: { x: 15.5, y: 9.5 },
  foes: [bot('blaster', 3.5, 3.5, 0.55), bot('tank', 26.5, 3.5, 0.55), bot('damage', 15, 16, 0.55)],
});
add({
  id: 'clutch_low_1v1', cat: 'clutch', title: 'Мало здоровья, 1 на 1', map: 'court', time: 90,
  brief: 'У тебя 25% здоровья, у бота полное. Уйти, полечиться или добить — решаешь ты.',
  me: { x: 15.5, y: 9.5, hp: 0.25 },
  foes: [bot('damage', 26.5, 9.5, 0.6)],
});
add({
  id: 'clutch_finish', cat: 'clutch', title: 'Добить слабого', map: 'open', time: 60,
  brief: 'Бот почти мёртв (18%), у тебя 40%. Добей до того, как он уйдёт лечиться.',
  me: { x: 12.5, y: 9.5, hp: 0.4 },
  foes: [bot('assassin', 20.5, 9.5, 0.6, { hp: 0.18 })],
});
add({
  id: 'clutch_equal_low', cat: 'clutch', title: 'Оба на 30%', map: 'court', time: 90,
  brief: 'У обоих по 30% здоровья. Кто ошибётся первым — проиграет.',
  me: { x: 8.5, y: 9.5, hp: 0.3 },
  foes: [bot('blaster', 22.5, 9.5, 0.6, { hp: 0.3 })],
});
add({
  id: 'clutch_2v3_ally_low', cat: 'clutch', title: '2 на 3, союзник при смерти', map: 'court', time: 150,
  brief: 'Ты в порядке, у союзника 20%. Врагов трое.',
  me: { x: 12.5, y: 9.5, hp: 0.7 },
  allies: [bot('damage', 11.5, 11.5, 0.6, { hp: 0.2 })],
  foes: [bot('tank', 26.5, 6.5, 0.6), bot('blaster', 26.5, 9.5, 0.6), bot('assassin', 26.5, 12.5, 0.6)],
});
add({
  id: 'clutch_super', cat: 'clutch', title: 'Клатч с готовым супером', map: 'court', time: 120,
  brief: 'Супер готов, здоровья 50%, врагов трое. Когда его применить?',
  me: { x: 15.5, y: 9.5, hp: 0.5, super: true },
  foes: [bot('damage', 3.5, 4, 0.6), bot('tank', 26.5, 5, 0.6), bot('blaster', 26.5, 14, 0.6)],
});
add({
  id: 'clutch_no_ammo', cat: 'clutch', title: 'Без патронов', map: 'open', time: 60,
  brief: 'Патронов ноль, бот уже идёт. Ты отступаешь, ждёшь перезарядку — что делаешь?',
  me: { x: 12.5, y: 9.5, ammo: 0 },
  foes: [bot('damage', 20.5, 9.5, 0.6)],
});
add({
  id: 'clutch_waves', cat: 'clutch', title: 'Волны по одному', map: 'court', time: 120, goal: 'kill',
  brief: 'Враги приходят по одному через каждые 8 секунд, всего четверо. Сильные.',
  me: { x: 15.5, y: 9.5 },
  foes: [bot('damage', 3.5, 4, 0.8), bot('blaster', 26.5, 4, 0.8, { at: 8 }),
    bot('assassin', 3.5, 14, 0.8, { at: 16 }), bot('tank', 26.5, 14, 0.8, { at: 24 })],
});
add({
  id: 'clutch_1v3_vet', cat: 'clutch', title: '1 на 3 против сильных', map: 'walls', time: 150,
  brief: 'Трое сильных ботов, ты один. Скорее всего проиграешь, и это тоже данные.',
  me: { x: 3.5, y: 9.5 },
  foes: [bot('blaster', 26.5, 6.5, 0.85), bot('damage', 26.5, 9.5, 0.85), bot('assassin', 26.5, 12.5, 0.85)],
});

/* ------------------------------------------------------------- укрытия */

add({
  id: 'cover_ambush', cat: 'cover', title: 'Засада в кусте', map: 'bushes', time: 90,
  brief: 'Ты в центральном кусте, бот идёт по своим делам. Ждать или выходить?',
  me: { x: 15, y: 9, aim: 0 },
  foes: [bot('damage', 27.5, 9.5, 0.6)],
});
add({
  id: 'cover_hide_heal', cat: 'cover', title: 'Спрятаться и полечиться', map: 'court', time: 30, goal: 'survive',
  brief: 'У тебя 30% здоровья, бот идёт на тебя. Продержись 30 секунд.',
  me: { x: 15.5, y: 9.5, hp: 0.3 },
  foes: [bot('damage', 26.5, 9.5, 0.6)],
});
add({
  id: 'cover_corner', cat: 'cover', title: 'Бой у дверного проёма', map: 'door', time: 90,
  brief: 'Враги в соседней комнате, между вами дверь. Выглядывай или жди.',
  me: { x: 4.5, y: 6.5 },
  foes: [bot('blaster', 24.5, 6.5, 0.65), bot('damage', 25.5, 9.5, 0.65)],
});
add({
  id: 'cover_artillery', cat: 'cover', title: 'Против Града за стеной', map: 'walls', time: 90,
  brief: 'Град бросает через стены. Стоять в укрытии мало — надо что-то сделать.',
  me: { x: 3.5, y: 9.5 },
  foes: [bot('artillery', 26.5, 8.5, 0.7)],
});
add({
  id: 'cover_hold_line', cat: 'cover', title: 'Оборона коридора', map: 'long', time: 120,
  brief: 'Три волны по два бота, каждые 10 секунд. Держись у левой стороны.',
  me: { x: 3.5, y: 6.5 },
  foes: [bot('damage', 40.5, 4.5, 0.55), bot('tank', 40.5, 8.5, 0.55),
    bot('blaster', 40.5, 4.5, 0.55, { at: 10 }), bot('assassin', 40.5, 8.5, 0.55, { at: 10 }),
    bot('control', 40.5, 4.5, 0.55, { at: 20 }), bot('damage', 40.5, 8.5, 0.55, { at: 20 })],
});
add({
  id: 'cover_tank_escape', cat: 'cover', title: 'Убежать от Танка', map: 'big', time: 25, goal: 'survive',
  brief: 'Бран несётся на тебя. Не подпускай его 25 секунд — кайти и убегай.',
  me: { x: 24.5, y: 15.5 },
  foes: [bot('tank', 8.5, 10.5, 0.7)],
});
add({
  id: 'cover_survive_three', cat: 'cover', title: 'Дожить среди троих', map: 'big', time: 45, goal: 'survive',
  brief: 'Трое ботов по полю ищут тебя. Просто оставайся живым 45 секунд.',
  me: { x: 24.5, y: 15.5 },
  foes: [bot('blaster', 5.5, 5.5, 0.6), bot('damage', 42.5, 6.5, 0.6), bot('assassin', 24.5, 27.5, 0.6)],
});
add({
  id: 'cover_bush_hunt', cat: 'cover', title: 'Охота на засевшего', map: 'bushes', time: 90,
  brief: 'Бот-Сайлас стартует в кустах у центра. Найди его и убей, пока он не вышел сам.',
  me: { x: 2.5, y: 9.5 },
  foes: [bot('assassin', 14, 9, 0.7)],
});

export const roomById = (id) => ROOMS.find((r) => r.id === id) || null;
