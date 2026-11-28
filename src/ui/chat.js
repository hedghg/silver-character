/**
 * Чат команды: панель выезжает справа по плитке «Чат» на главном, как
 * панель «Команда» (ui/team.js), и живёт в её же оформлении. Пишут друг
 * другу те, кто сидит в одной комнате; общего чата нет (server/chat.js).
 *
 * Сообщения приходят по сокету комнаты (ui/netroom.js) в любой момент,
 * и в бою тоже, — пока панель закрыта, чужие копятся счётчиком на плитке.
 * Мат закрыт решётками ещё на сервере: здесь текст только показывается,
 * и через textContent — сообщение чужого человека разметкой не бывает.
 *
 * Кроме слов в чате живут пины (кнопка слева от поля — те же картинки,
 * что в бою), строки о том, кто вошёл и вышел, и предложения бойца: строка
 * «X предлагает Y бойца …», на которую адресат нажимает и подтверждает смену.
 */
import { CHAT_MAX } from '@as/net/chat.js';
import { Account } from '@as/net/account.js';
import { Profile } from '@as/ui/profile.js';
import { Sfx } from '@as/core/audio.js';
import { getHero } from '@as/heroes/index.js';
import { PINS, drawPin } from '@as/ui/cosmetics.js';
import { canvasOf } from '@as/ui/lobby.js';
import { drawPortrait } from '@as/ui/portrait.js';

/* Уход панели — столько же, сколько переход .tu в game.css. */
const LEAVE_MS = 320;
/* Сообщения одного человека подряд идут под одним именем, если между
   ними меньше стольких минут: так разговор читается репликами, а не
   анкетами. */
const GROUP_MIN = 3;
/* Ближе стольких пикселей к низу — читающий «внизу», и новое сообщение
   прокручивает к себе. Выше — он листает историю, и дёргать его нельзя. */
const STICK_PX = 40;
/* Предложение бойца живёт столько: потом строка остаётся в истории, но
   нажатие уже ничего не значит — человек давно играет другим. */
const OFFER_TTL = 3 * 60 * 1000;
/* Всплывающая подсказка о предложении, пока чат закрыт. */
const TOAST_MS = 8000;
/* Подписи служебных строк: зелёное — пришли, красное — ушли. */
const SYS_TEXT = { join: ' вошёл в команду', leave: ' вышел из команды', kick: ' исключён из команды' };

const node = (tag, cls = '', text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

const hhmm = (at) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const dayTime = (at) => new Date(at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * `net` — комната (ui/netroom.js), `stage` — куда класть панель, `badge` —
 * счётчик непрочитанного на плитке, `team()` — открыть панель «Команда»:
 * без команды писать некому, и туда ведёт пустой чат. `talked(row)` — пришло
 * чьё-то сообщение или пин: главный экран показывает его пузырьком над бойцом
 * (ui/party.js). `picked()` — игрок принял предложенного бойца.
 */
export function makeChat({ net, stage, badge, team, talked = () => {}, picked = () => {} }) {
  let layer = null;
  let code = '';          // комната, чья история на руках
  let rows = [];
  let unread = 0;
  let hint = '';          // отказ сервера: частота, запрет, нет логина
  let draft = '';         // набранное переживает закрытие панели
  let pinsOpen = false;   // ряд пинов над полем ввода раскрыт
  let asking = null;      // открытое окно «сменить бойца?»
  let toast = null;       // всплывшая подсказка о предложении
  const taken = new Set();   // номера предложений, которые игрок уже принял

  function paintBadge() {
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  }

  /* Комната сменилась — прежний разговор больше не наш. */
  function follow() {
    const now = net.room?.code || '';
    if (now === code) return false;
    code = now;
    rows = [];
    unread = 0;
    hint = '';
    paintBadge();
    return true;
  }

  function open() {
    if (layer) return;
    follow();
    unread = 0;
    paintBadge();
    layer = node('div', 'tu ch');
    const scrim = node('div', 'tu-scrim');
    const panel = node('section', 'tu-panel ch-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Чат команды');
    const head = node('div', 'tu-head');
    head.append(node('h2', '', 'ЧАТ КОМАНДЫ'));
    const x = node('button', 'btn btn--red tu-close', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', 'Закрыть');
    x.onclick = () => { Sfx.tap(); close(); };
    head.append(x);
    panel.append(head, node('div', 'tu-body ch-body'), node('div', 'tu-say ch-say'), node('div', 'tu-foot ch-foot'));
    layer.append(scrim, panel);
    scrim.onclick = close;
    layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    stage.append(layer);
    paint(true);
    requestAnimationFrame(() => requestAnimationFrame(() => layer?.classList.add('open')));
    net.online();
  }

  function close() {
    if (!layer) return;
    const old = layer;
    layer = null;
    old.classList.remove('open');
    setTimeout(() => old.remove(), LEAVE_MS);
  }

  /* `bottom` — прокрутить к последнему сообщению в любом случае. */
  function paint(bottom = false) {
    if (!layer) return;
    const body = layer.querySelector('.ch-body');
    const stick = bottom || body.scrollHeight - body.scrollTop - body.clientHeight < STICK_PX;
    body.replaceChildren(...(net.room ? messages() : [lonely()]));
    if (stick) body.scrollTop = body.scrollHeight;
    layer.querySelector('.ch-say').textContent = hint;
    paintFoot();
  }

  function messages() {
    if (!rows.length) return [node('p', 'tu-empty', 'Сообщений пока нет — напиши первым')];
    const out = [];
    let prev = null;
    for (const r of rows) {
      if (r.sys) {
        out.push(node('div', 'ch-sys ch-sys--' + (r.sys === 'join' ? 'in' : 'out'), r.name + (SYS_TEXT[r.sys] || '')));
        prev = null;
        continue;
      }
      if (r.kind === 'offer') {
        out.push(offerRow(r));
        prev = null;
        continue;
      }
      const mine = r.tag === Profile.tag;
      const box = node('div', 'ch-msg' + (mine ? ' mine' : ''));
      const joined = prev && prev.tag === r.tag && r.at - prev.at < GROUP_MIN * 60 * 1000;
      if (!joined) {
        const top = node('div', 'ch-top');
        top.append(node('b', '', mine ? 'Ты' : r.name), node('small', '', hhmm(r.at)));
        box.append(top);
      } else box.classList.add('joined');
      if (r.pin) box.append(pinCanvas(r.pin, 64));
      else box.append(node('p', 'ch-text', r.text));
      out.push(box);
      prev = r;
    }
    return out;
  }

  const pinCanvas = (id, size) => {
    const c = canvasOf(size, size, (ctx) => drawPin(ctx, id, 0, 0, size));
    c.classList.add('ch-pin');
    return c;
  };

  const stale = (r) => Date.now() - r.at > OFFER_TTL;

  /* «X предлагает Y бойца …». Адресату — кнопка, пока предложению не вышел
     срок и боец ещё не его; остальным — просто строка. */
  function offerRow(r) {
    const mine = r.to === net.id;
    const hero = getHero(r.hero);
    const done = taken.has(r.id);
    const live = mine && !done && !stale(r) && Profile.hero !== r.hero;
    const box = node(live ? 'button' : 'div', 'ch-offer' + (live ? ' live' : done ? ' done' : ''));
    if (live) {
      box.type = 'button';
      box.onclick = () => { Sfx.tap(); ask(r); };
    }
    /* Имена — как в комнате, и своё тоже: игрок знает свой ник, а «ты
       предлагает» читается криво. */
    const to = mine ? 'тебе' : r.toName;
    box.append(node('span', 'ch-offer-text', `${r.name} предлагает ${to} бойца ${hero.name}`));
    if (live) box.append(node('b', 'ch-offer-go', 'ОТКРЫТЬ'));
    else if (done) box.append(node('small', 'ch-offer-note', 'принято'));
    else if (mine && stale(r)) box.append(node('small', 'ch-offer-note', 'устарело'));
    return box;
  }

  /* Окно подтверждения — в оформлении приглашения в команду (ui/team.js). */
  function ask(r) {
    if (asking) return;
    const hero = getHero(r.hero);
    const box = node('div', 'ti');
    const panel = node('section', 'ti-panel');
    panel.setAttribute('role', 'alertdialog');
    panel.append(node('h2', 'ti-head', 'СМЕНИТЬ БОЙЦА?'));
    panel.append(node('p', 'ti-text', `${r.name} предлагает тебе сыграть за бойца ${hero.name}.`));
    const card = node('div', 'ti-card ch-ask-card');
    const cv = node('canvas', 'ch-ask-art');
    cv.width = 220; cv.height = 160;
    drawPortrait(cv, hero, 220, 160);
    card.append(cv, node('b', 'ch-ask-name', hero.name));
    panel.append(card);
    const done = (after) => {
      box.classList.add('out');
      setTimeout(() => { box.remove(); asking = null; after?.(); }, 220);
    };
    const pair = node('div', 'ti-pair');
    const no = node('button', 'btn btn--red', 'ОТМЕНА');
    no.type = 'button';
    no.onclick = () => { Sfx.tap(); done(); };
    const yes = node('button', 'btn btn--green', 'СМЕНИТЬ');
    yes.type = 'button';
    yes.onclick = () => {
      Sfx.tap();
      done(() => {
        if (!Profile.unlocked(r.hero)) return;
        Profile.hero = r.hero;
        taken.add(r.id);
        picked();
        paint();
      });
    };
    pair.append(no, yes);
    panel.append(pair);
    box.append(panel);
    stage.append(box);
    asking = box;
    requestAnimationFrame(() => box.classList.add('open'));
    yes.focus();
  }

  /* Пока чат закрыт, предложение всплывает над сценой: без этого его
     заметили бы только по цифре на плитке. */
  function pop(r) {
    toast?.remove();
    const hero = getHero(r.hero);
    const t = node('button', 'ch-toast', `${r.name} предлагает тебе бойца ${hero.name}`);
    t.type = 'button';
    t.onclick = () => { Sfx.tap(); t.remove(); if (toast === t) toast = null; ask(r); };
    stage.append(t);
    toast = t;
    setTimeout(() => { t.remove(); if (toast === t) toast = null; }, TOAST_MS);
  }

  /* Команды нет — писать некому. Вместо пустоты — путь к ней. */
  function lonely() {
    const box = node('div', 'tu-empty ch-lonely');
    box.append(node('p', '', 'Чат — для твоей команды. Собери её из друзей или войди к ним по коду, и пишите друг другу.'));
    const b = node('button', 'btn btn--gold', 'КОМАНДА');
    b.type = 'button';
    b.onclick = () => { Sfx.tap(); close(); team(); };
    box.append(b);
    return box;
  }

  /* Низ панели перестраивается, только когда меняется, что в нём должно
     быть: поле ввода, пересозданное на каждое сообщение, теряло бы фокус
     посреди набора. */
  function paintFoot() {
    const foot = layer.querySelector('.ch-foot');
    const kind = !net.room ? 'none' : Account.login ? 'input' : 'guest';
    if (foot.dataset.kind === kind) return;
    foot.dataset.kind = kind;
    foot.hidden = kind === 'none';
    if (kind === 'guest') {
      foot.replaceChildren(node('p', 'ch-note', 'Писать в чат можно с логином. Привяжи его в профиле, в AzureStars ID, — и пиши.'));
      return;
    }
    if (kind !== 'input') { foot.replaceChildren(); return; }
    const form = node('form', 'ch-form');
    const pins = node('button', 'btn ch-pinbtn', '');
    pins.type = 'button';
    pins.setAttribute('aria-label', 'Пины');
    pins.append(canvasOf(34, 34, (ctx) => drawPin(ctx, 'smile', 0, 0, 34)));
    pins.onclick = () => { Sfx.tap(); pinsOpen = !pinsOpen; paintPins(); };
    const input = node('input', 'ch-input');
    input.type = 'text';
    input.maxLength = CHAT_MAX;
    input.placeholder = 'Сообщение команде…';
    input.autocomplete = 'off';
    input.enterKeyHint = 'send';
    input.value = draft;
    input.oninput = () => { draft = input.value; };
    const go = node('button', 'btn btn--gold ch-send', 'ОТПРАВИТЬ');
    go.type = 'submit';
    form.onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      Sfx.tap();
      net.talk(text);
      input.value = draft = '';
      hint = '';
      layer.querySelector('.ch-say').textContent = '';
    };
    form.append(pins, input, go);
    foot.replaceChildren(node('div', 'ch-pins'), form);
    paintPins();
  }

  /* Ряд пинов над полем: свои, те же, что открыты в профиле. Нажатие —
     пин уходит в чат, и ряд закрывается: он не должен занимать место,
     пока переписка идёт словами. */
  function paintPins() {
    const row = layer?.querySelector('.ch-pins');
    if (!row) return;
    row.hidden = !pinsOpen;
    if (!pinsOpen) return;
    row.replaceChildren(...PINS.filter((p) => Profile.owns(p.id)).map((p) => {
      const b = node('button', 'ch-pinpick');
      b.type = 'button';
      b.setAttribute('aria-label', p.name);
      b.append(pinCanvas(p.id, 46));
      b.onclick = () => {
        Sfx.tap();
        net.talkPin(p.id);
        hint = '';
        layer.querySelector('.ch-say').textContent = '';
        pinsOpen = false;
        paintPins();
      };
      return b;
    }));
  }

  return {
    open,
    /** Пришло по сокету: история (chat), новое (say), удалённое (unsay), отказ (chatno). */
    receive(m) {
      if (m.t === 'chat') {
        if (m.code !== (net.room?.code || '')) return;
        code = m.code;
        rows = m.rows.slice();
        paint(true);
        return;
      }
      if (m.t === 'say') {
        follow();
        rows.push(m);
        const mineOffer = m.kind === 'offer' && m.to === net.id;
        if (!layer && !m.sys && (m.tag !== Profile.tag || mineOffer)) { unread++; paintBadge(); }
        if (!m.sys && !m.kind) talked(m);
        if (mineOffer && !layer) pop(m);
        /* Своё сообщение прокручивает к себе всегда: его только что отправили. */
        paint(m.tag === Profile.tag);
        return;
      }
      if (m.t === 'unsay') {
        rows = rows.filter((r) => r.id !== m.id);
        paint();
        return;
      }
      if (m.t === 'chatno') {
        hint = m.why + (m.until ? ' до ' + dayTime(m.until) : '');
        Sfx.tap();
        paint();
      }
    },
    /** Комната поменялась или вход сменился: панели есть что перерисовать. */
    changed() {
      follow();
      paint();
    },
  };
}
