import { HERO_LIST, getHero } from '@as/heroes/index.js';
import { rarityOf } from '@as/heroes/rarity.js';
import { speedName, speedRatio } from '@as/heroes/speed.js';
import { mapFor } from '@as/ui/maps.js';
import { Profile } from '@as/ui/profile.js';
import { iconEl } from '@as/ui/icons.js';
import { Sfx } from '@as/core/audio.js';
import { openPicker, pinItems, canvasOf } from '@as/ui/lobby.js';
import { unlockStep } from '@as/progression/road.js';
import { drawPin } from '@as/ui/cosmetics.js';
import { rankFill, RANK_STEPS } from '@as/progression/trophies.js';
import { MAX_LEVEL } from '@as/progression/levels.js';
import { makeBrawler, superDmgOf, healMul } from '@as/entities/brawler.js';
import { rankBadge } from '@as/ui/rankbadge.js';
import { starBadge } from '@as/ui/starbadge.js';
import { STAR_LEVEL, STAR_PRICE, starPowersOf, starPowerOf, starText } from '@as/progression/starpowers.js';
import { TICK as ZONE_TICK } from '@as/entities/zone.js';
import { preview, previews, dropDeadPreviews } from '@as/ui/previews.js';
import { skinsOf, skinOf, tierOf, skinPrice } from '@as/heroes/skins.js';
import { heroOffer } from '@as/progression/shop.js';
import { revealHero } from '@as/ui/boxopen.js';
import { drawBattlePortrait } from '@as/ui/portrait.js';
import { masteryBadge } from '@as/ui/masterybadge.js';
import { masteryName, MASTERY_AT } from '@as/progression/mastery.js';

/* Карточка бойца: кто он, прокачка, звёздные силы, пины и окно подробностей. */

/* Навигация, кошелёк, запуск боя и узлы экранов остаются в меню, и сюда меню
   отдаёт их само, один раз при сборке. Импортом их не взять: menu.js сам
   импортирует карточку, и модули стали бы тянуть друг друга по кругу. */
let el, show, home, paintPurses, openRoad, openMastery, start;

export function bindHeroCard(menu) {
  ({ el, show, home, paintPurses, openRoad, openMastery, start } = menu);
}

/**
 * Экран бойца собран по раскладке оригинала: слева — кто он и что с ним
 * делать, в центре — сам боец, справа — насколько он силён и сколько стоит
 * сделать его сильнее. Подробности (урон, патроны, перезарядка) убраны
 * в окно по кнопке «i»: на самом экране им тесно, а нужны они реже, чем
 * «выбрать» и «улучшить».
 */
export function openHero(id) {
  dropDeadPreviews();
  const hero = getHero(id);
  const root = document.getElementById('heroDetail');
  root.innerHTML =
    '<div class="detail-left">' +
      '<div class="detail-ribbon"><div class="detail-name"></div><div class="detail-cls"></div></div>' +
      '<div class="detail-rarity"></div>' +
      '<div class="detail-rank">' +
        '<button class="detail-mastery" type="button" data-act="mastery"></button>' +
        '<span class="detail-rank-badge"></span>' +
        '<span class="detail-rank-bar"><i></i><em></em></span>' +
      '</div>' +
      '<p class="detail-desc"></p>' +
      '<div class="detail-actions">' +
        '<button class="btn btn--gold btn--wide detail-pick" data-act="pick">ВЫБРАТЬ</button>' +
        '<button class="btn btn--wide detail-try" data-act="try">ПОПРОБОВАТЬ</button>' +
      '</div>' +
    '</div>' +
    '<div class="detail-stage"><canvas></canvas>' +
      '<button class="detail-pin" type="button" aria-label="Пины в бою"></button>' +
      '<button class="detail-skin" type="button"></button>' +
    '</div>' +
    '<div class="detail-right"></div>';

  root.querySelector('.detail-name').textContent = hero.name;
  root.querySelector('.detail-cls').textContent = hero.cls;
  /* Редкость — подпись под лентой, а не плашка рядом с именем: цветом она
     и так заметна, а размером спорить с именем ей незачем. */
  const rarity = rarityOf(hero);
  const tag = root.querySelector('.detail-rarity');
  tag.textContent = rarity.name;
  /* Лента с именем — в цвет редкости, как и карточка в сетке: боец узнаётся
     цветом раньше, чем прочитано имя. */
  root.querySelector('.detail-left').style.setProperty('--rc', rarity.color);
  root.querySelector('.detail-desc').textContent = hero.desc || '';

  /* Полоска у ранга идёт до следующего ранга, а не до следующего этапа пути:
     ранг — число этого бойца, и расти он должен у него же на экране. */
  const trophies = Profile.trophies(hero.id);
  const rank = Profile.rank(hero.id);
  const next = RANK_STEPS[rank];
  root.querySelector('.detail-rank-badge').replaceChildren(rankBadge(rank, 76));
  root.querySelector('.detail-rank-bar i').style.width = rankFill(rank, trophies) * 100 + '%';
  root.querySelector('.detail-rank-bar em')
    .replaceChildren(iconEl('trophy', 24), document.createTextNode(next ? `${trophies}/${next}` : String(trophies)));

  shownHero = hero;
  paintHeroMastery();
  buildHeroSide(root.querySelector('.detail-right'), hero);
  paintPinBubble(root.querySelector('.detail-pin'), hero);

  paintStage(root, hero);
  paintSkinButton(root.querySelector('.detail-skin'), hero, () => paintStage(root, hero));
  const pick = root.querySelector('[data-act="pick"]');
  if (Profile.unlocked(hero.id)) {
    pick.onclick = () => {
      Sfx.tap();
      Profile.hero = hero.id;
      home();
    };
  } else if (unlockStep('hero', hero.id)) {
    const step = unlockStep('hero', hero.id);
    pick.replaceChildren(iconEl('lock', 22), document.createTextNode(` ПУТЬ ТРОФЕЕВ · ${step.at}`));
    pick.onclick = () => { Sfx.tap(); openRoad(step); };
  } else if (heroOffer(hero.id)) {
    /* Бойца из ящиков можно купить за гемы — здесь, рядом с ним самим.
       Кнопка только открывает окно: гемы редки, и тратить их одним
       нажатием по кнопке, где у открытого бойца «Выбрать», нельзя. */
    const offer = heroOffer(hero.id);
    pick.className = 'btn btn--green btn--wide detail-pick';
    pick.replaceChildren(document.createTextNode('КУПИТЬ '), iconEl('gems', 26), document.createTextNode(String(offer.price.gems)));
    pick.onclick = () => { Sfx.tap(); openBuyHeroDialog(hero, offer); };
  } else {
    /* Идти некуда: ящик не купишь, он приходит с пути и пасса. Кнопка
       честно говорит, откуда ждать бойца, и ничего не делает. */
    pick.replaceChildren(iconEl('lock', 22), document.createTextNode(' ВЫПАДАЕТ ИЗ ЯЩИКОВ'));
    pick.disabled = true;
  }
  /* Попробовать можно и закрытого: полигон не матч, трофеев и наград за него
     нет. Выбранным боец при этом не становится — профиль закрытого не примет. */
  root.querySelector('[data-act="try"]').onclick = () => {
    Profile.hero = hero.id;
    start('training', hero.id);
  };

  show('hero');
}

/* Боец, чей экран открыт: кнопка мастерства перерисовывается при возврате
   со страницы мастерства, где награды могли забрать. */
let shownHero = null;

/**
 * Значок мастерства слева от ранга: нажатие открывает страницу мастерства.
 * Только значок, без подписи: слева от ранга места мало, а уровень и так
 * читается по металлу и цифре; название и очки — в подсказке. Красная точка
 * в углу — есть награда, которую ещё не забрали. У закрытого бойца значка
 * нет вовсе: очков без боёв не бывает.
 */
export function paintHeroMastery() {
  const button = document.querySelector('#heroDetail .detail-mastery');
  if (!button || !shownHero) return;
  const hero = shownHero;
  button.hidden = !Profile.unlocked(hero.id);
  if (button.hidden) return;
  const level = Profile.masteryLevel(hero.id);
  const points = Profile.mastery(hero.id);
  const next = MASTERY_AT[level];
  const dot = document.createElement('i');
  dot.className = 'dm-dot';
  dot.hidden = !Profile.masteryReady(hero.id);
  button.replaceChildren(masteryBadge(level, 76), dot);
  button.title = `Мастерство: ${masteryName(level)} · ${next ? `${points} / ${next}` : points}`;
  button.setAttribute('aria-label', `Мастерство: ${masteryName(level)}${dot.hidden ? '' : ', есть награды'}`);
  button.onclick = () => { Sfx.tap(); openMastery(hero.id); };
}

/* Боец на сцене карточки — в надетом скине. Превью на тот же холст
   заводится заново при смене скина, а прежнее снимается: два превью на
   одном холсте рисовали бы бойца поверх друг друга. */
let stagePreview = null;

function paintStage(root, hero) {
  if (stagePreview) {
    const i = previews.indexOf(stagePreview);
    if (i >= 0) previews.splice(i, 1);
  }
  stagePreview = preview(root.querySelector('.detail-stage canvas'), hero, 380, 470, 'lobby', false, { skin: Profile.skin(hero.id) });
}

/**
 * Кнопка скинов под бойцом: сколько обликов у бойца есть из всех. У бойца
 * без скинов её нет вовсе — пустое окно «скинов пока нет» ничего бы
 * не дало, кроме лишнего нажатия.
 */
function paintSkinButton(button, hero, onChange) {
  const list = skinsOf(hero.id);
  button.hidden = !list.length;
  if (!list.length) return;
  const own = list.filter((s) => Profile.ownsSkin(s.id)).length;
  button.replaceChildren(document.createTextNode('СКИНЫ'), textEl('small', '', `${own + 1}/${list.length + 1}`));
  button.setAttribute('aria-label', `Скины бойца: есть ${own + 1} из ${list.length + 1}`);
  button.onclick = () => {
    Sfx.tap();
    openSkinsDialog(hero, () => { onChange(); paintSkinButton(button, hero, onChange); });
  };
}

/**
 * Окно покупки бойца: портрет, цена и одна кнопка. Покупка — та же, что
 * в магазине (`Profile.buy`): цену назначает магазин, а боец, купленный
 * здесь, ничем не отличается от выпавшего из ящика. После покупки — тот же
 * переворот карточки, что у ящика (`revealHero`), а под ним экран бойца уже
 * собран заново: на месте «Купить» встаёт «Выбрать».
 */
function openBuyHeroDialog(hero, offer) {
  const screen = document.getElementById('s-hero');
  if (screen.querySelector('.hero-modal')) return;
  const layer = modalLayer(screen, 'НОВЫЙ БОЕЦ', '.detail-pick', 'hero-modal--buyhero');
  const rarity = rarityOf(hero);

  const card = document.createElement('div');
  card.className = 'skins-pick is-focus buyhero-card';
  card.style.setProperty('--rc', rarity.color);
  const cv = document.createElement('canvas');
  drawBattlePortrait(cv, hero, 134, 150, false, '');
  card.append(cv, textEl('b', '', hero.name), textEl('small', '', rarity.name));

  const panel = document.createElement('div');
  panel.className = 'stars-panel skins-panel';
  panel.style.setProperty('--at', '50%');
  const kind = textEl('small', 'skins-tier', (rarity.name + ' · ' + hero.cls).toUpperCase());
  kind.style.setProperty('--tc', rarity.color);
  panel.append(textEl('h3', '', hero.name), kind,
    textEl('p', '', 'Откроется сразу, с первым уровнем силы. Из ящиков он больше не выпадет — вместо него там будут другие бойцы.'));

  const status = Profile.shopStatus(offer);
  const foot = document.createElement('div');
  foot.className = 'stars-foot';
  const buy = document.createElement('button');
  buy.type = 'button';
  buy.className = 'btn btn--green stars-btn';
  buy.append(document.createTextNode('КУПИТЬ '), iconEl('gems', 28), document.createTextNode(String(offer.price.gems)));
  buy.disabled = status !== 'ready';
  buy.onclick = () => {
    if (!Profile.buy(offer.id)) return;
    paintPurses();
    layer.close();
    openHero(hero.id);
    revealHero(hero.id);
  };
  const why = status === 'short'
    ? `Не хватает гемов: есть ${Profile.gems}. Гемы дают пасс, Trophy Road и ящики.`
    : `Есть ${Profile.gems} гемов.`;
  foot.append(textEl('p', 'stars-note', why), buy);
  panel.appendChild(foot);

  const row = document.createElement('div');
  row.className = 'skins-row';
  row.appendChild(card);
  layer.body.append(row, panel);
}

/**
 * Окно скинов, как окно звёздных сил: облики в ряд — первым базовый, — под
 * выбранным описание, под описанием — что с ним сделать: надеть или купить.
 * Покупка — та же, что в магазине (`Profile.buy`): цену назначает магазин,
 * а не окно, и купленный здесь скин ничем не отличается от купленного там.
 * Купить можно только скин из сегодняшней ротации магазина.
 */
function openSkinsDialog(hero, onChange) {
  const screen = document.getElementById('s-hero');
  if (screen.querySelector('.hero-modal')) return;
  const layer = modalLayer(screen, 'СКИНЫ', '.detail-skin', 'hero-modal--skins');
  const looks = [null, ...skinsOf(hero.id)];
  let focus = Profile.skin(hero.id);

  const row = document.createElement('div');
  row.className = 'skins-row';
  const panel = document.createElement('div');
  panel.className = 'stars-panel skins-panel';
  layer.body.append(row, panel);

  const paint = () => {
    const worn = Profile.skin(hero.id);
    row.replaceChildren();
    for (const skin of looks) {
      const id = skin?.id || '';
      const own = !skin || Profile.ownsSkin(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'skins-pick' + (id === focus ? ' is-focus' : '') + (own ? '' : ' is-locked');
      b.dataset.id = id;
      b.setAttribute('aria-pressed', String(id === focus));
      b.setAttribute('aria-label', (skin?.name || 'Базовый облик') + (own ? '' : ', не куплен'));
      b.style.setProperty('--rc', skin ? tierOf(skin).color : '#8fa6bb');
      const cv = document.createElement('canvas');
      drawBattlePortrait(cv, hero, 134, 150, false, id);
      b.appendChild(cv);
      b.appendChild(textEl('b', '', skin?.name || 'БАЗОВЫЙ'));
      const tag = textEl('small', '', '');
      if (id === worn) tag.textContent = 'НАДЕТ';
      else if (!own) tag.append(iconEl('gems', 18), document.createTextNode(String(skinPrice(skin))));
      b.appendChild(tag);
      b.onclick = () => { Sfx.tap(); focus = id; paint(); row.querySelector(`[data-id="${id}"]`).focus(); };
      row.appendChild(b);
    }

    const skin = skinOf(hero.id, focus);
    const own = !skin || Profile.ownsSkin(focus);
    const name = textEl('h3', '', skin?.name || 'БАЗОВЫЙ ОБЛИК');
    const kind = textEl('small', 'skins-tier', skin ? tierOf(skin).name + ' СКИН' : 'ЕСТЬ У ВСЕХ');
    if (skin) kind.style.setProperty('--tc', tierOf(skin).color);
    const desc = textEl('p', '', skin?.desc || 'Облик, в котором боец пришёл в игру.');
    panel.replaceChildren(name, kind, desc);
    panel.style.setProperty('--at', `${(looks.findIndex((l) => (l?.id || '') === focus) + 0.5) / looks.length * 100}%`);

    const foot = document.createElement('div');
    foot.className = 'stars-foot';
    if (focus === worn) {
      foot.appendChild(textEl('p', 'stars-note', 'Боец выходит в бой в этом облике. На бой облик не влияет ничем.'));
    } else if (own) {
      const put = document.createElement('button');
      put.type = 'button';
      put.className = 'btn btn--gold stars-btn';
      put.textContent = 'НАДЕТЬ';
      put.onclick = () => {
        if (!Profile.selectSkin(hero.id, focus)) return;
        Sfx.tap();
        paint();
        onChange();
      };
      foot.appendChild(put);
    } else if (!Profile.skinOnSale(focus)) {
      /* Скины продаются только ротацией: вне сегодняшней пятёрки кнопки нет,
         иначе окно бойца обходило бы витрину и ротация ничего бы не значила. */
      foot.appendChild(textEl('p', 'stars-note', 'Сейчас не в магазине. Скины приходят в магазин по пять и меняются каждый день.'));
    } else {
      const sale = Profile.skinOnSale(focus);
      const offer = sale.id;
      const status = Profile.shopStatus(sale);
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'btn btn--green stars-btn';
      buy.append(document.createTextNode('КУПИТЬ '), iconEl('gems', 28), document.createTextNode(String(skinPrice(skin))));
      buy.disabled = status !== 'ready';
      buy.onclick = () => {
        if (!Profile.buy(offer)) return;
        Sfx.cheer();
        paintPurses();
        paint();
        onChange();
      };
      let why = 'Сегодня этот скин в магазине. Наденется сразу после покупки.';
      if (status === 'locked') why = 'Сначала открой бойца.';
      else if (status === 'short') why = `Не хватает гемов: есть ${Profile.gems}. Гемы дают пасс, Trophy Road и ящики.`;
      foot.append(textEl('p', 'stars-note', why), buy);
    }
    panel.appendChild(foot);
  };
  paint();
  row.querySelector('.is-focus')?.focus();
}

/**
 * Числа бойца на уровне — у настоящего бойца этого уровня, а не по своей
 * формуле: округление уровня живёт в `applyLevel`, и карточка, считающая
 * сама, рано или поздно показала бы одно, а в бою было бы другое.
 */
function atLevel(hero, level) {
  const b = makeBrawler({ id: 0, hero, x: 0, y: 0, level: Math.min(level, MAX_LEVEL) });
  return {
    hp: b.maxHp,
    dmg: hero.stats.dmg * b.dmgMul,
    superDmg: hero.stats.superDmg ? superDmgOf(b) * b.dmgMul : 0,
    heal: healMul(b),
  };
}

/**
 * Правая колонка: уровень, звёздная сила, четыре строки характеристик и
 * улучшение. Пересобирается целиком после покупки — меняется в ней сразу
 * всё: уровень, здоровье, полоска очков и цена.
 */
function buildHeroSide(box, hero) {
  const ts = mapFor(Profile.mode).ts;
  const level = Profile.level(hero.id);
  const s = hero.stats;
  const hp = atLevel(hero, level).hp;
  box.replaceChildren();

  const plate = document.createElement('div');
  plate.className = 'detail-level';
  plate.innerHTML = '<span>УРОВЕНЬ СИЛЫ</span> <b></b>';
  plate.querySelector('b').textContent = level;

  const abilities = document.createElement('div');
  abilities.className = 'detail-abilities';
  const star = starSlot(hero, () => buildHeroSide(box, hero));
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'detail-more';
  more.setAttribute('aria-label', 'Подробнее о бойце');
  more.appendChild(iconEl('info', 24));
  abilities.append(star, more);

  /* Строки — одна кнопка: нажатие в любое место информации открывает
     подробности, целиться в маленькую «i» для этого не нужно. */
  const info = document.createElement('button');
  info.type = 'button';
  info.className = 'detail-info';
  info.setAttribute('aria-label', 'Характеристики бойца: подробнее');
  /* Деления меряются базой класса против лучшего в ростере, а не текущим
     здоровьем: уровень растит всех одинаково, и полоска от него ползла бы,
     ничего не говоря о том, чем боец отличается от соседей. Больше всех
     здоровья у Брана — у него полная полоска, дальше всех бьёт Вольт. */
  const maxHp = Math.max(...HERO_LIST.map((h) => h.stats.hp));
  const maxRange = Math.max(...HERO_LIST.map((h) => h.stats.range));
  info.append(
    infoRow('heart', '#48c85a', 'ЗДОРОВЬЕ', hp, s.hp / maxHp),
    infoRow('speed', '#3a9ce0', 'СКОРОСТЬ', speedName(s.speed), speedRatio(s.speed)),
    infoRow('target', '#ef5350', 'ДАЛЬНОСТЬ', tiles(s.range / ts), s.range / maxRange),
    infoRow('damage', '#f0a91c', 'СУПЕР', hero.superName || ''),
  );

  const openInfo = () => { Sfx.tap(); openHeroInfo(hero, () => buildHeroSide(box, hero)); };
  more.onclick = openInfo;
  info.onclick = openInfo;
  box.append(plate, abilities, info);

  const cost = Profile.nextCost(hero.id);
  /* Качать закрытого бойца — тратить монеты на того, кем нельзя выйти в бой.
     Объяснять это не нужно: как открыть бойца, уже написано на кнопке слева. */
  if (!Profile.unlocked(hero.id)) return;
  if (!cost) {
    const note = document.createElement('p');
    note.className = 'detail-note';
    note.textContent = 'Максимальный уровень. Дальше растут только трофеи.';
    box.appendChild(note);
    return;
  }

  /* Полоска — свои очки бойца против цены. Банк подписан отдельно: без этой
     строки «30/80» выглядело бы недоступным, хотя в банке лежит ещё сотня. */
  const have = Profile.heroPower(hero.id);
  const strip = document.createElement('div');
  strip.className = 'detail-power';
  const fill = document.createElement('i');
  fill.style.width = Math.min(100, (have / cost.power) * 100) + '%';
  const text = document.createElement('b');
  text.textContent = `${have}/${cost.power}`;
  strip.append(iconEl('power', 30), fill, text);
  if (Profile.power > 0) {
    const bank = document.createElement('small');
    bank.textContent = `+${Profile.power} в банке`;
    strip.appendChild(bank);
  }

  /* Кнопка не гаснет, когда не хватает: она открывает окно улучшения,
     и там видно, чего именно не хватает. Погашенная не объяснила бы ничего. */
  const up = document.createElement('button');
  up.type = 'button';
  up.className = 'btn btn--green btn--wide detail-upgrade' + (Profile.canUpgrade(hero.id) ? '' : ' is-short');
  up.innerHTML = '<small>УЛУЧШИТЬ</small><span></span>';
  up.querySelector('span').append(iconEl('coin', 26), document.createTextNode(String(cost.coins)));
  up.onclick = openInfo;

  box.append(strip, up);
}

/**
 * Слот звёздной силы. У бойца с силами это кнопка: в слоте выбранная сила,
 * а пока ни одной нет — первая серой с замком. Окно открывается и до девятого
 * уровня: посмотреть, к чему идёшь, полезно раньше, чем дошёл. У бойца без
 * сил слот выключен — место под силу занято, но вставать в него пока нечему.
 */
function starSlot(hero, onChange) {
  const list = starPowersOf(hero);
  const star = document.createElement(list.length ? 'button' : 'span');
  star.className = 'detail-star';
  star.innerHTML = '<small>ЗВЁЗДНАЯ СИЛА</small><span class="detail-star-slot"></span>';
  const slot = star.querySelector('.detail-star-slot');
  if (!list.length) {
    star.title = 'Звёздная сила — впереди';
    slot.append(iconEl('star', 38), iconEl('lock', 24));
    return star;
  }
  star.type = 'button';
  const picked = starPowerOf(hero, Profile.starPick(hero.id));
  slot.classList.add('is-real');
  slot.appendChild(starBadge((picked || list[0]).icon, 64, !picked));
  star.setAttribute('aria-label', picked ? `Звёздная сила: ${picked.name}` : 'Звёздные силы');
  star.onclick = () => { Sfx.tap(); openStarsDialog(hero, onChange); };
  return star;
}

/**
 * Окно звёздных сил, как в оригинале: значки в ряд, под выбранным значком —
 * описание, под описанием — что с этой силой можно сделать: купить, выбрать
 * или ничего, если она уже идёт в бой. Числа в описании подсвечены: ради них
 * описание и читают.
 */
function openStarsDialog(hero, onChange) {
  const screen = document.getElementById('s-hero');
  if (screen.querySelector('.hero-modal')) return;
  const layer = modalLayer(screen, 'ЗВЁЗДНЫЕ СИЛЫ', '.detail-star', 'hero-modal--stars');
  const list = starPowersOf(hero);
  let focus = starPowerOf(hero, Profile.starPick(hero.id))?.id || list[0].id;

  const row = document.createElement('div');
  row.className = 'stars-row';
  const panel = document.createElement('div');
  panel.className = 'stars-panel';
  layer.body.append(row, panel);

  const paint = () => {
    row.replaceChildren();
    for (const sp of list) {
      const own = Profile.hasStar(hero.id, sp.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stars-pick' + (sp.id === focus ? ' is-focus' : '');
      b.dataset.id = sp.id;
      b.setAttribute('aria-pressed', String(sp.id === focus));
      b.setAttribute('aria-label', sp.name + (own ? '' : ', не открыта'));
      b.appendChild(starBadge(sp.icon, 104, !own));
      const tag = document.createElement('small');
      tag.textContent = own && Profile.starPick(hero.id) === sp.id ? 'ВЫБРАНА' : '';
      b.appendChild(tag);
      b.onclick = () => { Sfx.tap(); focus = sp.id; paint(); row.querySelector(`[data-id="${sp.id}"]`).focus(); };
      row.appendChild(b);
    }

    const sp = starPowerOf(hero, focus);
    const own = Profile.hasStar(hero.id, sp.id);
    const name = document.createElement('h3');
    name.textContent = sp.name;
    const desc = document.createElement('p');
    for (const part of starText(sp, hero.stats)) {
      const node = part.num ? document.createElement('b') : document.createTextNode(part.text);
      if (part.num) node.textContent = part.text;
      desc.appendChild(node);
    }
    panel.replaceChildren(name, desc);
    // стрелка панели указывает на выбранный значок
    panel.style.setProperty('--at', `${(list.indexOf(sp) + 0.5) / list.length * 100}%`);

    const foot = document.createElement('div');
    foot.className = 'stars-foot';
    if (own && Profile.starPick(hero.id) === sp.id) {
      foot.appendChild(textEl('p', 'stars-note', Profile.level(hero.id) >= STAR_LEVEL
        ? 'Идёт в бой вместе с бойцом.' : `Заработает с ${STAR_LEVEL}-го уровня силы.`));
    } else if (own) {
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'btn btn--gold stars-btn';
      pick.textContent = 'ВЫБРАТЬ';
      pick.onclick = () => {
        if (!Profile.selectStar(hero.id, sp.id)) return;
        Sfx.tap();
        paint();
        onChange();
      };
      foot.appendChild(pick);
    } else {
      /* Купить нельзя — кнопка всё равно на месте и говорит цену, а строка
         над ней — чего не хватает: уровня, монет или открытого бойца. */
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'btn btn--green stars-btn';
      buy.append(document.createTextNode('КУПИТЬ '), iconEl('coin', 28), document.createTextNode(String(STAR_PRICE)));
      buy.disabled = !Profile.canBuyStar(hero.id, sp.id);
      buy.onclick = () => {
        if (!Profile.buyStar(hero.id, sp.id)) return;
        Sfx.cheer();
        paintPurses();
        paint();
        onChange();
      };
      let why = 'Или выпадет из ящика.';
      if (!Profile.unlocked(hero.id)) why = 'Сначала открой бойца.';
      else if (Profile.level(hero.id) < STAR_LEVEL) why = `Открывается на ${STAR_LEVEL}-м уровне силы. Потом — купить или найти в ящике.`;
      else if (Profile.coins < STAR_PRICE) why = `Не хватает монет: есть ${Profile.coins}. Сила может и выпасть из ящика.`;
      foot.append(textEl('p', 'stars-note', why), buy);
    }
    panel.appendChild(foot);
  };
  paint();
  row.querySelector('.is-focus')?.focus();
}

function textEl(tag, cls, value) {
  const t = document.createElement(tag);
  t.className = cls;
  t.textContent = value;
  return t;
}

/* Слот силы на главном экране: выбранная сила, если она уже работает, иначе
   выключенная звезда — как было до сил. */
export function paintHomeStar(hero) {
  const slot = document.querySelector('.id-slot--star');
  if (!slot) return;
  const sp = starPowerOf(hero, Profile.starPower(hero.id));
  slot.classList.toggle('is-on', !!sp);
  slot.title = sp ? `Звёздная сила: ${sp.name}` : 'Звёздная сила — с 9-го уровня';
  slot.replaceChildren(sp ? starBadge(sp.icon, 38) : iconEl('star', 30));
}

const SEGMENTS = 5;

/** Строка характеристики: цветная плитка со значком, подпись, деления. */
function infoRow(icon, tone, label, value, ratio = null) {
  const row = document.createElement('span');
  row.className = 'info-row';
  row.style.setProperty('--tone', tone);
  const tile = document.createElement('span');
  tile.className = 'info-tile';
  tile.appendChild(iconEl(icon, 28));
  const body = document.createElement('span');
  body.className = 'info-body';
  const head = document.createElement('span');
  head.className = 'info-head';
  head.innerHTML = '<small></small><b></b>';
  head.querySelector('small').textContent = label;
  head.querySelector('b').textContent = value;
  body.appendChild(head);
  /* Пять делений вместо сплошной полоски: сравнивать бойцов тут нужно
     «больше-меньше», а не до процента. */
  if (ratio !== null) {
    const segs = document.createElement('span');
    segs.className = 'info-segs';
    const on = Math.max(1, Math.round(Math.max(0, Math.min(1, ratio)) * SEGMENTS));
    for (let i = 0; i < SEGMENTS; i++) {
      const seg = document.createElement('i');
      if (i < on) seg.className = 'on';
      segs.appendChild(seg);
    }
    body.appendChild(segs);
  }
  row.append(tile, body);
  return row;
}

/** Облачко пина у головы бойца — первый пин набора, как его увидят в бою. */
function paintPinBubble(button, hero) {
  button.replaceChildren(canvasOf(50, 50, (ctx) => drawPin(ctx, Profile.battlePins[0], 0, 0, 50)));
  button.onclick = () => { Sfx.tap(); openPinsDialog(hero, () => paintPinBubble(button, hero)); };
}

/**
 * Пины в бою — те три, что открываются по кнопке-облачку. Набор один на всех
 * бойцов, но окно по-прежнему на экране бойца: там облачко у головы, где пин
 * и всплывёт, и игроки привыкли искать его там. На сам экран вынесено только
 * облачко — три слота постоянно занимали бы место, которое нужно бойцу.
 */
function openPinsDialog(hero, onChange) {
  const screen = document.getElementById('s-hero');
  if (screen.querySelector('.hero-modal')) return;
  const layer = modalLayer(screen, 'ПИНЫ В БОЮ', '.detail-pin', 'hero-modal--pins');
  const row = document.createElement('div');
  row.className = 'pins-row';
  const paint = () => {
    row.replaceChildren();
    Profile.battlePins.forEach((id, slot) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pins-slot';
      b.dataset.slot = String(slot);
      b.setAttribute('aria-label', `Пин ${slot + 1}: сменить`);
      b.appendChild(canvasOf(76, 76, (ctx) => drawPin(ctx, id, 0, 0, 76)));
      b.onclick = () => {
        Sfx.tap();
        openPicker({
          title: `ПИН ${slot + 1}`, cols: 7, screen: 's-hero',
          focus: `#s-hero .pins-slot[data-slot="${slot}"]`,
          items: pinItems(id),
          pick: (pin) => Profile.setBattlePin(slot, pin),
          refresh: () => { paint(); onChange(); },
        });
      };
      row.appendChild(b);
    });
  };
  paint();
  const note = document.createElement('p');
  note.className = 'hero-modal-note';
  note.textContent = 'Эти три пина всплывают в бою по кнопке-облачку — у всех бойцов одни и те же. Нажми на слот, чтобы сменить.';
  layer.body.append(row, note);
  row.querySelector('button')?.focus();
}

/**
 * Окно подробностей — оно же подтверждение улучшения. Если расти есть куда,
 * рядом с растущими числами стоит прибавка: видно, за что платишь, до того
 * как заплатил. Растут только урон и здоровье — остальное уровнем не
 * меняется, и прибавки у него нет.
 */
function openHeroInfo(hero, onUpgrade) {
  const screen = document.getElementById('s-hero');
  if (screen.querySelector('.hero-modal')) return;
  const ts = mapFor(Profile.mode).ts;
  const s = hero.stats;
  const level = Profile.level(hero.id);
  const cost = Profile.unlocked(hero.id) ? Profile.nextCost(hero.id) : null;
  const now = atLevel(hero, level);
  const next = cost ? atLevel(hero, level + 1) : now;
  const hp = now.hp;
  const hpNext = next.hp;

  const title = cost ? `УЛУЧШИТЬ ДО УРОВНЯ ${level + 1}?` : `${hero.name} · УРОВЕНЬ ${level}`;
  const layer = modalLayer(screen, title, '.detail-more', 'hero-modal--info');

  const text = (tag, cls, value) => {
    const t = document.createElement(tag);
    t.className = cls;
    t.textContent = value;
    return t;
  };
  const card = (icon, tone, ...children) => {
    const el = document.createElement('div');
    el.className = 'hm-card';
    el.style.setProperty('--tone', tone);
    const tile = document.createElement('span');
    tile.className = 'hm-tile';
    tile.appendChild(iconEl(icon, 36));
    const body = document.createElement('div');
    body.className = 'hm-body';
    body.append(...children);
    el.append(tile, body);
    return el;
  };
  const fact = (label, value, plus = '') => {
    const f = document.createElement('div');
    f.className = 'hm-fact';
    f.append(text('small', '', label));
    const b = text('b', '', value);
    if (plus) b.appendChild(text('ins', '', plus));
    f.appendChild(b);
    return f;
  };
  const facts = (...list) => {
    const g = document.createElement('div');
    g.className = 'hm-facts';
    g.append(...list);
    return g;
  };
  /* Число на текущем уровне и прибавка к следующему. `pick` достаёт его из
     бойца нужного уровня (`atLevel`), поэтому карточка и бой не расходятся.
     У дроби атаки — залп: его игрок и сравнивает, а у дроби Перегрузки —
     «за дробину × сколько»: всю её в одну цель не собрать. */
  const grow = (label, pick, count) => {
    const a = Math.round(pick(now)), b = Math.round(pick(next));
    return fact(label, count ? `${a}×${count}` : String(a), b > a ? '+' + (b - a) : '');
  };
  const heal = (label, base) => grow(label, (v) => base * v.heal);
  /* Урон полей уровнем не растёт (entities/zone.js бьёт без множителя),
     поэтому прибавки у него нет. Лечение растёт, как и урон атаки
     (`healMul`), и прибавка у него есть; у поля в секунды переводится тик. */
  const superFacts = [];
  if (s.superDmg) superFacts.push(grow('Урон', (v) => v.superDmg, s.superPellets));
  if (s.superDps) superFacts.push(fact('Урон в секунду', String(s.superDps)));
  if (s.superHeal) superFacts.push(heal('Лечение в секунду', s.superHeal / (s.superTick ?? ZONE_TICK)));
  if (s.superHealHit) superFacts.push(heal('Лечение за врага', s.superHealHit));
  // лечение разом, а не полем: у поля есть тик, у сигнала горна — нет
  if (s.superHealTotal && !s.superHeal) superFacts.push(heal('Лечение', s.superHealTotal));
  const superRange = hero.superAim?.range ?? hero.superAim?.length;
  if (superRange) superFacts.push(fact('Дальность', tiles(Math.round((superRange / ts) * 2) / 2)));

  const health = card('heart', '#48c85a', facts(
    fact('Здоровье', String(hp), hpNext > hp ? '+' + (hpNext - hp) : ''),
    fact('Скорость', speedName(s.speed)),
  ));

  const grid = document.createElement('div');
  grid.className = 'hm-grid';
  /* Особенность — правило класса сверх атаки и супера, и есть она не у всех.
     Без неё карточка здоровья занимает весь ряд, а не стоит рядом с пустой. */
  grid.appendChild(health);
  if (hero.trait) {
    grid.appendChild(card('star', '#3a9ce0',
      text('small', 'hm-kicker', 'ОСОБЕННОСТЬ'),
      text('p', 'hm-desc', hero.trait),
    ));
  } else {
    health.classList.add('hm-wide');
  }
  grid.append(
    card('target', '#ef5350',
      text('small', 'hm-kicker', 'АТАКА'),
      text('b', 'hm-title', hero.attackName || ''),
      text('p', 'hm-desc', hero.attackDesc || ''),
      facts(
        grow(s.pellets ? 'Урон залпа' : 'Урон', (v) => v.dmg),
        // атака, которая ещё и лечит своих (горн Трубика)
        ...(s.mend ? [heal('Лечение', s.mend)] : []),
        fact('Дальность', tiles(s.range / ts)),
        fact('Патроны', String(s.ammo)),
        fact('Перезарядка', Number(s.reload.toFixed(2)) + ' с'),
      ),
    ),
    card('damage', '#f0a91c',
      text('small', 'hm-kicker', 'СУПЕР'),
      text('b', 'hm-title', hero.superName || ''),
      text('p', 'hm-desc', hero.superDesc || ''),
      facts(...superFacts),
    ),
  );
  layer.body.appendChild(grid);

  if (!cost) return;

  const foot = document.createElement('div');
  foot.className = 'hm-foot';
  const up = document.createElement('button');
  up.type = 'button';
  up.className = 'btn btn--green hm-upgrade';
  up.innerHTML = '<small>УЛУЧШИТЬ</small><span></span>';
  const price = up.querySelector('span');
  const powerHave = Profile.heroPower(hero.id) + Profile.power;
  for (const [kind, need, have] of [['power', cost.power, powerHave], ['coin', cost.coins, Profile.coins]]) {
    const chip = document.createElement('em');
    if (have < need) chip.className = 'short';
    chip.append(iconEl(kind, 30), document.createTextNode(String(need)));
    price.appendChild(chip);
  }
  up.disabled = !Profile.canUpgrade(hero.id);
  up.onclick = () => {
    if (!Profile.upgrade(hero.id)) return;
    Sfx.cheer();
    paintPurses();
    layer.close();
    onUpgrade();
  };

  /* Откуда возьмутся очки: сначала свои у бойца, потом банк. Без этой строки
     цена «80» рядом с банком «30» выглядела бы недоступной, хотя у бойца
     своих лежит ещё шестьдесят. */
  const stock = text('p', 'hm-stock', '');
  stock.append(iconEl('power', 18), document.createTextNode(` У бойца: ${Profile.heroPower(hero.id)} · в банке: ${Profile.power}`));
  if (up.disabled) stock.append(document.createElement('br'), document.createTextNode('Не хватает: очки силы и монеты дают Trophy Road, ящики и магазин.'));
  foot.append(stock, up);
  layer.body.appendChild(foot);
  if (!up.disabled) up.focus();
}

/**
 * Слой-окно поверх экрана бойца: заголовок, крестик, тело. Закрывается
 * крестиком, кликом мимо окна и Escape; фокус возвращается туда, откуда
 * окно открыли. Выбор пина открывается поверх окна пинов — у него свой
 * класс слоя и своя проверка, и это окно ему не мешает.
 */
function modalLayer(screen, title, focus, extra = '') {
  const layer = document.createElement('div');
  layer.className = 'hero-modal ' + extra;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', title);
  const panel = document.createElement('div');
  panel.className = 'hero-modal-panel';
  const head = document.createElement('div');
  head.className = 'hero-modal-head';
  const h = document.createElement('h2');
  h.textContent = title;
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'btn btn--red hero-modal-close';
  x.setAttribute('aria-label', 'Закрыть');
  x.textContent = '✕';
  head.append(h, x);
  const body = document.createElement('div');
  body.className = 'hero-modal-body';
  panel.append(head, body);
  layer.appendChild(panel);

  const close = () => {
    layer.remove();
    screen.querySelector(focus)?.focus();
  };
  x.onclick = () => { Sfx.tap(); close(); };
  layer.onclick = (e) => { if (e.target === layer) close(); };
  layer.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  screen.appendChild(layer);
  x.focus();
  return { body, close };
}

/**
 * Полоска очков силы на карточке в сетке: сколько у бойца своих до следующего
 * уровня. Ящик раздаёт очки разным бойцам, и видно это должно быть сразу
 * в сетке, а не только на экране каждого по отдельности.
 */
export function powerStrip(heroId) {
  const strip = document.createElement('span');
  strip.className = 'hero-power';
  const cost = Profile.nextCost(heroId);
  const have = Profile.heroPower(heroId);
  const fill = document.createElement('i');
  fill.style.width = (cost ? Math.min(100, (have / cost.power) * 100) : 100) + '%';
  const text = document.createElement('b');
  text.textContent = cost ? `${have} / ${cost.power}` : 'МАКС';
  strip.append(iconEl('power', 16), fill, text);
  if (!cost || !Profile.unlocked(heroId)) strip.classList.add('is-muted');
  return strip;
}

/* ---------- пробное открытие ящика ---------- */

/**
 * «3.5 клетки», «4 клетки», «9 клеток» — с правильным окончанием. В коде
 * мера называется тайлом, а игроку — клеткой: так её называют, глядя на поле.
 */
function tiles(n) {
  const num = Number.isInteger(n) ? String(n) : n.toFixed(1);
  const whole = Number.isInteger(n) ? n % 100 : -1;
  let word = 'клетки';
  if (whole >= 5 && whole <= 20) word = 'клеток';
  else if (whole % 10 === 1 && whole !== 11) word = 'клетка';
  else if (whole % 10 === 0 || whole % 10 >= 5) word = 'клеток';
  return num + ' ' + word;
}

/* ---------- настройки ---------- */
