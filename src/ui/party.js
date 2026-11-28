/**
 * Комната прямо на главном экране. Друзья стоят бойцами по бокам от своего,
 * такими же, как он: над каждым ранг, трофеи и сила, под ногами имя, поверх
 * бойца — полоса состояния («готов», «выбирает бойца», «в бою»), над головой —
 * пузырёк с тем, что человек только что написал в чат или каким пином
 * ответил. Нажатие на друга открывает окошко с действиями (ui/mate.js).
 * Пустое место — прозрачный «+»: он открывает панель «Команда» (ui/team.js).
 * Код комнаты — в верхней строке рядом с кошельком: он нужен, пока ждёшь
 * друзей, и не должен прыгать вслед за занятыми местами.
 *
 * Своего человека среди мест нет: свой боец стоит в середине, а его полоса
 * и пузырёк лежат в разметке главного (`mine`). Состояние комнаты целиком
 * живёт в ui/netroom.js; здесь только картинка.
 */
import { getHero } from '@as/heroes/index.js';
import { lineupOf } from '@as/net/protocol.js';
import { featureOn } from '@as/platform/index.js';
import { heroRank, rankProgress } from '@as/progression/trophies.js';
import { rankBadge } from '@as/ui/rankbadge.js';
import { iconEl } from '@as/ui/icons.js';
import { preview, dropDeadPreviews } from '@as/ui/previews.js';
import { CROP, heroTop } from '@as/ui/portrait.js';
import { sideName } from '@as/ui/netroom.js';
import { Sfx } from '@as/core/audio.js';
import { Profile } from '@as/ui/profile.js';
import { drawPin } from '@as/ui/cosmetics.js';
import { canvasOf } from '@as/ui/lobby.js';

/* Пузырёк с сообщением живёт столько: короткое «gg» исчезает быстро, длинное
   читается дольше, но не дольше потолка — бойцу над головой нечего застить. */
const TALK_MIN = 3500;
const TALK_PER_CHAR = 55;
const TALK_MAX = 7000;
/* Длиннее — режется с многоточием: пузырёк не простыня, полный текст
   остаётся в чате. */
const TALK_CUT = 44;

/* Кадр бойца на главном. Друзья того же роста, что и свой: вы одна команда,
   и мелкий друг рядом с крупным собой читался бы как «запасной». На низкой
   сцене кадр ниже — ряд бойцов опущен под Trophy Road и кончается над
   нижней полосой. */
const HERO_W = 320;
export const heroH = () => (document.getElementById('stage')?.classList.contains('short') ? 250 : 370);

/* Насколько близко к плашке стоит голова. Не ноль: вплотную фигура читается
   как приклеенная. */
const HERO_GAP = 4;

/**
 * Живое превью бойца на главном. Кадр у всех общий и рассчитан на самого
 * высокого, поэтому у каждого над головой своя доля пустоты.
 *
 * Бойцы стоят на одном полу: кадр у всех на одной высоте, и ноги сходятся
 * сами. Раньше кадр подтягивали вверх на эту пустоту, чтобы голова вставала
 * под плашку, — и низкий Трубик рядом с Тиной висел на сотню пикселей выше
 * неё. Теперь к голове едет не боец, а плашка и облачко: пустота уходит
 * в `--drop` места (game.css), и всё над головой спускается на неё.
 */
export function lobbyHero(canvas, hero, phase = 0, skin = '') {
  const p = preview(canvas, hero, HERO_W, heroH(), 'lobby', false, { phase, skin });
  canvas.style.marginTop = HERO_GAP + 'px';
  canvas.dataset.drop = Math.round((heroTop(hero, skin) - CROP.lobby.y0) * p.scale);
  standUnder(canvas);
  return p;
}

/* Место узнаёт пустоту над головой своего бойца. Холст друга создаётся
   раньше, чем попадает в место, поэтому зовётся и после вставки. */
function standUnder(canvas) {
  canvas.parentElement?.style.setProperty('--drop', canvas.dataset.drop + 'px');
}

function node(tag, cls = '', text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** Плашка над бойцом: ранг, трофеи бойца, уровень силы. */
function idBar(trophies, level) {
  const bar = node('span', 'hub-id');
  const rank = node('span', 'id-rank');
  rank.appendChild(rankBadge(heroRank(trophies), 40));
  const tro = node('span', 'hub-id-tro');
  tro.append(iconEl('trophy', 18), document.createTextNode(String(trophies)));
  tro.style.setProperty('--fill', rankProgress(trophies));
  const pw = node('span', 'hub-id-pw');
  pw.append(node('small', '', 'СИЛА'), node('b', '', String(level)));
  bar.append(rank, tro, pw);
  return bar;
}

/**
 * `slots` — два боковых места, `code` — плашка кода в верхней строке,
 * `say` — строка состояния, `net` — комната (ui/netroom.js), `team()` —
 * открыть панель «Команда» (ui/team.js), `mine` — полоса и пузырёк своего
 * бойца, `mate(p, canvas)` — нажали на друга (ui/mate.js). Число на плитке «Друзья» —
 * запросы в друзья, его ведёт ui/friends.js: кто в комнате, и так видно
 * по бойцам рядом.
 */
export function makeParty({ slots, code, say, net, team, mine, mate = () => {} }) {
  /* Превью пересобирать на каждое сообщение комнаты незачем: готовность
     приходит часто, а боец и рост кадра меняются редко. Холст держим,
     пока на месте тот же человек с тем же бойцом. */
  const kept = slots.map(() => ({ key: '', canvas: null }));
  /* Что люди сказали последним: тег → {text | pin, timer}. Пузырёк держится,
     пока не истечёт срок, и переживает перерисовку места. */
  const talks = new Map();

  /** Человек написал в чат (ui/chat.js): показать пузырёк над его бойцом. */
  function talk(row) {
    const old = talks.get(row.tag);
    if (old) clearTimeout(old.timer);
    const text = row.pin ? '' : [...row.text].length > TALK_CUT ? [...row.text].slice(0, TALK_CUT - 1).join('').trimEnd() + '…' : row.text;
    const ms = row.pin ? TALK_MIN : Math.min(TALK_MAX, TALK_MIN + [...text].length * TALK_PER_CHAR);
    const entry = { text, pin: row.pin || '', timer: setTimeout(() => { if (talks.get(row.tag) === entry) { talks.delete(row.tag); paint(); } }, ms) };
    talks.set(row.tag, entry);
    paint();
  }

  /* Пузырёк с речью: текст или пин. */
  function bubble(entry) {
    const b = node('span', 'hub-talk' + (entry.pin ? ' hub-talk--pin' : ''));
    if (entry.pin) b.append(canvasOf(64, 64, (ctx) => drawPin(ctx, entry.pin, 0, 0, 64)));
    else b.textContent = entry.text;
    return b;
  }

  /* Полоса состояния поверх бойца. Что показывать, решает порядок: связь,
     потом бой и поиск (они у всей комнаты разом), потом соперник, потом
     личное — «готов», «выбирает». Нечего сказать — полосы нет. */
  function stateOf(p, room, count, me, own) {
    if (p.away) return ['НЕТ СВЯЗИ', 'away'];
    if (room?.playing) return ['В БОЮ', 'busy'];
    if (room?.searching) return ['В ПОИСКЕ', 'busy'];
    const foe = !own && count > 1 && me && p.side !== me.side;
    if (foe) return [count > 2 ? sideName(count, false, p.side) : 'СОПЕРНИК', 'foe'];
    if (p.ready) return ['ГОТОВ!', 'go'];
    if (!own && p.picking) return ['ВЫБИРАЕТ БОЙЦА', 'pick'];
    return null;
  }

  /* Свой боец: полоса и пузырёк уже лежат в разметке главного. */
  function paintMine(room, count, me) {
    const [text, tone] = (room && me && stateOf(me, room, count, me, true)) || ['', ''];
    mine.state.hidden = !text;
    mine.state.textContent = text;
    mine.state.className = 'hub-state' + (tone ? ' hub-state--' + tone : '');
    const entry = talks.get(Profile.tag);
    mine.talk.hidden = !entry || !room;
    if (entry && room) mine.talk.replaceChildren(...bubble(entry).childNodes);
    mine.talk.classList.toggle('hub-talk--pin', !!entry?.pin);
  }

  function paint() {
    const room = net.room;
    const others = room ? room.people.filter((p) => p.id !== net.id) : [];
    const me = net.mine;
    /* Свои — ближе к середине: с ними идёшь в бой. */
    others.sort((a, b) => (a.side === me?.side ? 0 : 1) - (b.side === me?.side ? 0 : 1));
    const { sides: count } = room ? lineupOf(room.mode) : { sides: 1 };
    slots.forEach((slot, i) => {
      if (others[i]) fighter(slot, kept[i], others[i], room, count, me, i);
      else invite(slot, kept[i], room);
    });
    dropDeadPreviews();
    paintMine(room, count, me);

    code.hidden = !room;
    if (room) {
      const leave = node('button', 'hub-code-x', '✕');
      leave.type = 'button';
      leave.setAttribute('aria-label', 'Выйти из комнаты');
      leave.onclick = () => { Sfx.tap(); net.leave(); };
      const text = node('span', 'hub-code-txt');
      text.append(node('small', '', 'КОМНАТА'), node('b', '', room.code));
      code.replaceChildren(text, leave);
    }
    say.hidden = !net.say;
    say.textContent = net.say || '';
  }

  function fighter(slot, keep, p, room, count, me, i) {
    const hero = getHero(p.hero);
    /* Скин друга приходит с комнатой (server/rooms.js) — друг стоит рядом
       в том облике, в котором выйдет в бой. */
    const skin = p.skin || '';
    const key = p.id + ':' + hero.id + ':' + skin + ':' + heroH();
    if (keep.key !== key) {
      keep.key = key;
      keep.canvas = node('canvas', 'hub-hero');
      lobbyHero(keep.canvas, hero, 1.3 + i * 1.3, skin);
    }
    slot.classList.add('is-friend');
    slot.classList.toggle('is-away', !!p.away);
    slot.replaceChildren(idBar(p.trophies ?? 0, p.level), keep.canvas,
      node('span', 'hub-name', p.name + (p.id === room.host ? ' ★' : '')));
    standUnder(keep.canvas);

    /* Полоса поверх бойца: с первого взгляда видно, кого ещё ждём. Соперник
       из той же комнаты помечен — иначе боец рядом читался бы как «со мной». */
    const state = stateOf(p, room, count, me, false);
    if (state) slot.appendChild(node('span', 'hub-state' + (state[1] ? ' hub-state--' + state[1] : ''), state[0]));
    const said = talks.get(p.tag);
    if (said && p.tag) slot.appendChild(bubble(said));
    /* Нажатие на друга — окошко с действиями. Человек в замене — свежий на
       каждую перерисовку, поэтому обработчик ставится заново. */
    keep.canvas.onclick = () => { Sfx.tap(); mate(p, keep.canvas); };
  }

  function invite(slot, keep, room) {
    keep.key = '';
    keep.canvas = null;
    slot.classList.remove('is-friend', 'is-away');
    slot.style.removeProperty('--drop');
    /* Звать некого: без сети команды нет, и пустое место осталось бы кнопкой в никуда. */
    if (!featureOn('net')) { slot.replaceChildren(); return; }
    const b = node('button', 'hub-invite', '+');
    b.type = 'button';
    b.setAttribute('aria-label', 'Команда: позвать друзей');
    b.disabled = !!room?.playing;
    /* «+» — панель «Команда»: позвать друга, попроситься к нему, создать
       команду или войти по коду. */
    b.onclick = () => { Sfx.tap(); team(); };
    slot.replaceChildren(b);
  }

  return { paint, talk };
}
