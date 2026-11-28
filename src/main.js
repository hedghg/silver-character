import { storage, platform, applyFeatures, applyLang } from '@as/platform/index.js';
import { onHold, watchFocus } from '@as/platform/hold.js';
import { startLeaderboardSync } from '@as/ui/leaderboard-sync.js';
import { Input } from '@as/core/input.js';
import { Camera, VIEW_W } from '@as/core/camera.js';
import { lerp } from '@as/core/math.js';
import { startLoop } from '@as/core/loop.js';
import { drawWorld, renderSkip } from '@as/render/renderer.js';
import { drawHud } from '@as/render/hud.js';
import { Game } from '@as/game.js';
import { initMenu } from '@as/ui/menu.js';
import { initBackground } from '@as/ui/bg.js';
import { Profile, matchReward } from '@as/ui/profile.js';
import { recordBattle } from '@as/progression/battlelog.js';
import { loadLibrary, mapFor, copyMap, entry } from '@as/ui/maps.js';
import { makeNetGame } from '@as/net/client.js';
import { NetLog } from '@as/net/netlog.js';
import { botLines } from '@as/render/botdebug.js';
import { Sfx } from '@as/core/audio.js';
import { forgetPaths } from '@as/ai/navgrid.js';
import { makeLineup } from '@as/ui/lineup.js';
import { makePinDock } from '@as/ui/pindock.js';
import { makeTouchLayer } from '@as/ui/touchpad.js';
import * as FrameProf from '@as/core/frameprof.js';
import { drawFrameStats } from '@as/render/framestats.js';
import { setLabelScale } from '@as/render/label.js';
import { Replay } from '@as/core/replay.js';
import { syncRecording } from '@as/ui/recbadge.js';
import { syncWatch } from '@as/ui/watchbar.js';
import { makeBench } from '@as/ui/bench.js';
import { Account } from '@as/net/account.js';
import { Reports } from '@as/net/reports.js';
import { showWelcome, mountAccountCard } from '@as/ui/account-ui.js';
import { offerFullscreen, runTutorial, tutorialDone } from '@as/ui/firstrun.js';
import { adminAllowed } from '@as/ui/admin.js';
import { bootStep, bootNote, bootFail, bootDone } from '@as/ui/bootscreen.js';

/* Отчёту об ошибке — кто играет и где: без этого «упало» не с чем
   сопоставить (net/reports.js). Спрашивается в миг ошибки, а не сейчас. */
Reports.about(() => ({
  tag: Profile.tag, name: Profile.name,
  where: !game ? 'меню' : `${game.net ? 'сетевой бой' : 'бой'} ${game.mode?.id || ''} ${game.player?.hero.id || ''}${game.finished ? ', итог' : ''}`,
}));

const canvas = document.getElementById('game');
/* Холст непрозрачный: каждый кадр и так начинается с заливки на весь экран,
   а прозрачный холст браузер вынужден ещё и смешивать со страницей под ним. */
const ctx = canvas.getContext('2d', { alpha: false });
const input = new Input(canvas);
const cam = new Camera();

let game = null;
let menu = null;
let loop = null;   // игровой цикл: сетевому бою нужно, сколько шагов он выбросил
let dpr = 1;
let showFps = false;
/* Замер кадра из настроек — F3 без хитбоксов, для телефона. Помнится между
   заходами: ради него человек и открыл настройки, и включать его перед
   каждым боем заново незачем. */
const METER_KEY = 'azurestars.meter';
let meter = (() => { try { return storage.getItem(METER_KEY) === '1'; } catch { return false; } })();
let showBots = false;
let fpsAcc = 0, fpsFrames = 0, fps = 0;
let resultShown = false;
/* Боевые карточки перед боем. Пока они висят, мир стоит: `game.update` не
   зовётся вовсе, камерой водит сам кадр карточек. */
let lineup = null;
/* Три пина бойца на этот матч. Берутся на старте: смена набора в меню
   посреди боя до кнопки всё равно не доберётся. */
let matchPins = [];

const pinDock = makePinDock({
  onPin(id) {
    const p = game?.player;
    if (!p || !p.alive) return false;
    /* В сетевом бою бойца пишет сервер: пин уходит ему, а над головой
       показывается сразу (net/client.js). */
    if (game.net) {
      if (!game.net.pin(id)) return false;
      Sfx.tap();
      return true;
    }
    p.pin = { id, at: performance.now() / 1000 };
    Replay.event(game, 'pin', { id });
    Sfx.tap();
    return true;
  },
});

const touchLayer = makeTouchLayer(input.pad);
/* Класс на body — для CSS: экран «поверни телефон» показывается и тогда,
   когда джойстики включены на устройстве, которое не назвалось сенсорным.
   От джойстиков зависит и растяжка кадра (см. core/camera.js), поэтому
   переключатель заодно пересчитывает окно. */
const markTouch = () => {
  document.body.classList.toggle('touch-on', input.touchOn);
  resize();
};

/* Резкость холста — доля от плотности экрана. Телефон рисует кадр в два-три
   раза большим числом пикселей, чем ПК, а видеокарта у него слабее; если
   бой не успевает за экраном, резкость снижается ступенями (см. `pace`).
   Ниже одного пикселя холста на пиксель страницы не опускаемся: дальше
   картинка мылится сильнее, чем выигрывает скорость. */
const QUALITY = [1, 0.8, 0.65];
let quality = 0;
let fixedDpr = 0;     // тест скорости задаёт резкость сам, мимо ступеней

/* Резкость из настроек: 'auto' — ступени сами по `pace`, иначе номер
   ступени, выбранный руками, и автомат его не трогает. Руками выбирают
   в крайних случаях: кому важна чёткость на телефоне, который автомат
   счёл слабым, или кому сразу нужна мягкая картинка, не дожидаясь, пока
   автомат дважды не успеет в бою. */
const SHARP_KEY = 'azurestars.sharp';
const SHARP = ['auto', 'high', 'mid', 'low'];
let sharp = (() => {
  try { const v = storage.getItem(SHARP_KEY); return SHARP.includes(v) ? v : 'auto'; } catch { return 'auto'; }
})();
if (sharp !== 'auto') quality = SHARP.indexOf(sharp) - 1;

function setSharp(v) {
  if (!SHARP.includes(v)) return;
  sharp = v;
  // «авто» начинает сверху: ступени вниз он найдёт сам в первом же бою
  quality = v === 'auto' ? 0 : SHARP.indexOf(v) - 1;
  try { storage.setItem(SHARP_KEY, v); } catch { /* приватный режим */ }
  resize();
}

function resize() {
  dpr = fixedDpr || Math.max(1, Math.min(devicePixelRatio || 1, 2) * QUALITY[quality]);
  const w = innerWidth, h = innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  cam.setViewport(w, h, input.touchOn);
}
addEventListener('resize', resize);
markTouch();

/* Звук поднимается по первому же действию пользователя, каким бы оно ни было:
   до жеста браузер запускать AudioContext не даёт, а первым жестом в игре
   бывает и клик по кнопке меню, и сразу нажатая клавиша. */
/* Выход из прогона. Отдельно от меню: прогон — это не матч, из него не в
   результаты, а обратно в редактор, к той же карте на том же месте. */
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && endTest) stopTest();
  /* F9 — журнал сети файлом (net/netlog.js), в любой момент: и посреди боя,
     пока беда перед глазами, и потом из меню. */
  if (e.key === 'F9') { e.preventDefault(); NetLog.download(); }
});

for (const ev of ['pointerdown', 'keydown']) {
  addEventListener(ev, () => Sfx.unlock(), { passive: true });
}

/* Отладочные ручки в консоли — только там, где отлаживают. На localhost они
   есть всегда, на выложенной странице их надо попросить: ?debug в адресе.
   Иначе `__game` со всем миром внутри висит в окне у любого, кто открыл
   игру, — не беда, но и незачем. F3 и F4 при этом работают всегда: они
   часть игры, а не консольная отладка. */
const DEBUG = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ||
  new URLSearchParams(location.search).has('debug');

/* Пока идёт прогон карты из редактора, здесь лежит «куда вернуться». Матч
   в этом случае заканчивается не наградой, а возвратом к правке. */
let endTest = null;

function stopTest() {
  const back = endTest;
  endTest = null;
  game = null;
  if (back) back();
}

function startBattle(modeId, heroId, opts = {}) {
  if (opts.net) { startNet(heroId, opts.net); return; }
  /* Карта между матчами та же, а состояние ящиков уже нет: посчитанные
     пути надо забыть, иначе бот будет обходить давно снесённый ящик. */
  forgetPaths();
  /* Какая карта у режима, знает библиотека: встроенная или выбранная игроком.
     Матчу всё равно — он получает готовую карту. */
  /* Матч ломает ящики и в овертайме убирает укрытия. Библиотечный экземпляр
     остаётся эталоном карты, а каждый бой получает свежую рабочую копию. */
  /* Dev-полигон играет на карте обычного полигона: своей ему не нужно,
     а лишняя запись в библиотеке засветила бы её в выборе карт. */
  const mapId = modeId === 'dev' ? 'training' : modeId;
  /* ?seed=N в отладке повторяет бой с тем же зерном: тот же расклад, те же
     ники, уровни и характеры ботов. Дальше бой совпадает, пока совпадает
     ввод, — живой игрок каждый раз ходит по-своему, а просмотр со стороны
     повторяется целиком. */
  const seed = opts.seed ?? (DEBUG ? Number(new URLSearchParams(location.search).get('seed')) || undefined : undefined);
  game = new Game({ map: copyMap(opts.map || mapFor(mapId)), input, cam, mode: modeId, seed });
  // комнату знает тот, кто запускает бой (ui/rooms.js); режиму она нужна до расстановки
  if (opts.room) game.mode.room = opts.room;
  /* Трофеи бойца — единственная ручка сложности: игра изображает сетевой
     матч, а там соперников выбирает таблица, а не пункт меню. Берутся они
     у того бойца, которым идёшь в бой, — новый боец начинает с новичковой
     ступени, даже если хозяин давно не новичок. */
  game.spawn(heroId, {
    watch: !!opts.watch,
    level: Profile.level(heroId),
    starPower: Profile.starPower(heroId),
    trophies: Profile.trophies(heroId),
    skin: Profile.skin(heroId),
  });
  endTest = opts.onEnd || null;
  game.debugBots = showBots;
  if (DEBUG) {
    globalThis.__game = game;
    console.info(`матч ${modeId}, зерно ${game.seed} — повторить: ?seed=${game.seed}`);
  }
  resultShown = false;
  /* Карточки — только перед настоящим матчем. Прогон карты из редактора
     запускают, чтобы сразу бегать, а на полигоне показывать некого. */
  matchPins = Profile.battlePins;
  const card = { name: Profile.name, icons: Profile.cardIcons, pin: Profile.pin };
  lineup = opts.onEnd || opts.watch || modeId === 'training' || modeId === 'dev'
    ? null : makeLineup(game, card, dpr * cam.scale);
  canvas.focus();
}

/**
 * Сетевой бой: мир считает сервер, здесь — зеркало (net/client.js). Карта —
 * та же встроенная, что взял сервер, по её id. Карточек перед боем нет:
 * отсчёт уже идёт на сервере, и ждать их было бы некому.
 */
function startNet(heroId, { go, link }) {
  forgetPaths();
  const g = makeNetGame({
    go, map: copyMap(entry(go.map).map), input, cam, send: link.send,
    live: () => !link.down, benched: () => menu.benched, lost: () => loop.lost,
    ping: (c) => link.send({ t: 'ping', c }),
  });
  /* Снимки из сети — через буфер (hear), а не сразу: связь приносит их
     неровно, а показывать их надо ровно. */
  link.on('snap', (m, size) => g.hear(m, size));
  link.on('pong', (m) => g.pong(m));
  NetLog.begin({ mode: go.mode, map: go.map, seed: go.seed, hero: heroId, seat: go.seat, server: link.url, touch: input.touchOn,
    view: `${innerWidth}×${innerHeight}@${devicePixelRatio}` });
  game = g;
  endTest = null;
  lineup = null;
  resultShown = false;
  matchPins = Profile.battlePins;
  if (DEBUG) globalThis.__game = game;
  canvas.focus();
}

/** Панель полигона грузится при первом нажатии F2 и дальше живёт в памяти. */
async function openDevPanel() {
  const { toggleDevPanel } = await import('@as/ui/devpanel.js');
  toggleDevPanel(game);
}

/* Тест скорости (ui/bench.js). Бой каждого прогона — один и тот же: то же
   зерно, та же карта, боты вместо игрока, и сразу середина матча: первые
   секунды боя — расход по базам, рывкам там взяться неоткуда. */
const BENCH_SEED = 424242;
const BENCH_SKIP = 25;          // секунд боя, проматываемых без рисования
let benchWorld = true;          // рисовать ли мир и HUD — выключает сценарий «без рисования»

const bench = makeBench({
  start(scn) {
    Sfx.hush({ sfx: true, music: true });   // промотка не должна греметь полминуты звука разом
    menu.play('gems', Profile.hero, { watch: true, seed: BENCH_SEED });
    for (let i = 0; i < BENCH_SKIP * 60 && !game.finished; i++) game.update(1 / 60);
    Sfx.hush({ sfx: scn.sfx === false, music: scn.music === false });
    renderSkip.heroes = scn.heroes === false;
    renderSkip.overlay = scn.overlay === false;
    benchWorld = scn.world !== false;
    fixedDpr = scn.dpr || Math.min(devicePixelRatio || 1, 2);
    resize();
  },
  finish() {
    Sfx.hush({});
    renderSkip.heroes = renderSkip.overlay = false;
    benchWorld = true;
    fixedDpr = 0;
    resize();
    game = null;
    lineup = null;
    menu.home();
    Sfx.music('menu');
  },
  info: () => `${innerWidth}×${innerHeight} css · плотность ${devicePixelRatio} · холст ${canvas.width}×${canvas.height}` +
    ` · ядер ${navigator.hardwareConcurrency || '?'} · память ${navigator.deviceMemory || '?'} ГБ
${navigator.userAgent}`,
});

function update(dt) {
  if (input.takeDebug()) showFps = !showFps;
  // прогон карты кончился сам — возвращаемся к правке, а не к экрану награды
  if (endTest && game && game.finished) { stopTest(); return; }
  if (input.takeBotDebug()) showBots = !showBots;
  /* L — запись живой игры для калибровки ботов. Только в отладке: обычному
     игроку она не нужна, а забытая включённой копила бы кадры весь сеанс. */
  if (input.takeRec() && DEBUG) Replay.toggle();
  /* F2 — панель полигона. Грузится по требованию: обычной игре она не нужна,
     и держать её в памяти каждого матча незачем. */
  if (input.takeDev() && DEBUG) openDevPanel();
  if (input.takeMute()) Sfx.toggleMute();
  if (game) game.debugBots = showBots;
  if (game && lineup) {
    if (lineup.update(dt)) lineup = null;
    return;
  }
  if (game && !resultShown) {
    FrameProf.begin();
    game.update(dt);
    FrameProf.mark(FrameProf.PART.SIM);
  }
}

/* Успевает ли бой за экраном. Окно в полторы секунды; «не успевает» —
   средний кадр длиннее 60 Гц с запасом в пятую часть **и** большую часть
   этого кадра занимает код игры. Планка именно 60, а не частота экрана:
   экран на 120 Гц не повод мылить картинку, если бой ровно держит 60, а по
   лучшему увиденному мерить нельзя — телефон, который тормозит с первой
   секунды, лучшим и считал бы свой тормозящий кадр.
   Код в условии потому, что по одному интервалу медленный телефон не
   отличить от медленного экрана: телефон сам ставит экран на 45 Гц (22 мс)
   при 7 мс работы игры, и без этой проверки резкость падала до дна за
   первые секунды боя — картинка мылилась, а каждая ступень перестраивала
   холст посреди стычки. Ожидание видеокарты тоже попадает в код: холст
   ждёт её внутри вызовов рисования (см. core/frameprof.js).
   Два плохих окна подряд — ступень резкости вниз. Обратно не поднимаемся:
   телефон, который не успел раз, не успеет и в следующей стычке, а прыжки
   резкости туда-сюда заметнее, чем чуть мягкий кадр. */
const pace = { t: 0, n: 0, work: 0, bad: 0 };
const PACE_WINDOW = 1.5;
const PACE_GAP = 1.2 / 60;
const PACE_BUSY = 0.6;      // доля кадра под кодом игры, с которой медленно — это мы

function trackPace(realDt, fighting) {
  if (sharp !== 'auto') return;   // резкость выбрана руками
  if (!fighting) { pace.t = pace.n = pace.work = pace.bad = 0; return; }
  /* Кадр длиннее десятой секунды — это не медленный телефон, а заминка
     снаружи: шторка уведомлений, свёрнутая вкладка. Такое окно не в счёт. */
  if (realDt > 0.1) { pace.t = pace.n = pace.work = 0; return; }
  const p = FrameProf.closedParts();
  for (let i = 0; i < p.length; i++) pace.work += p[i];
  pace.t += realDt; pace.n++;
  if (pace.t < PACE_WINDOW) return;
  const gap = pace.t / pace.n;
  const busy = pace.work / 1000 / pace.t;
  pace.t = pace.n = pace.work = 0;
  pace.bad = gap > PACE_GAP && busy > PACE_BUSY ? pace.bad + 1 : 0;
  if (pace.bad < 2 || quality >= QUALITY.length - 1) return;
  pace.bad = 0;
  const was = dpr;
  quality++;
  resize();
  if (dpr === was) quality = QUALITY.length - 1;   // дальше снижать некуда: уже 1
}

/* Кадр всегда рисуется в одних и тех же координатах VIEW_W x cam.vh, а на экран
   выводится растянутым и по центру. Всё, что не влезло в его пропорции, остаётся
   полями по краям — обзор от размера окна не растёт никогда. Высота кадра
   меньше VIEW_H только на джойстиках, см. core/camera.js. */
function render(alpha, realDt) {
  fpsAcc += realDt; fpsFrames++;
  FrameProf.frame(realDt * 1000);
  FrameProf.begin();
  if (fpsAcc >= 0.5) { fps = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0; }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b1a26';
  ctx.fillRect(0, 0, innerWidth, innerHeight);

  /* Кнопка пинов — пока идёт бой и есть кому показать пин: не под
     карточками, не на экране результата и не в матче, который смотрят
     со стороны. */
  const fighting = !!game && !lineup && !resultShown && !game.finished && !game.watch;
  platform.gameplay(fighting);   // площадке: идёт бой или нет (повторы схлопываются)
  pinDock.sync({
    /* В обучении пины некому показывать, а новичку это лишняя кнопка.
       Бойца отошедшего ведёт бот — пины за него кидает он. */
    visible: fighting && !!game.player?.alive && !game.net?.watching && !game.net?.benched && game.mode.id !== 'tutorial',
    pins: matchPins,
    cam,
    touch: input.touchOn,
  });
  /* Джойстики — весь бой, и мёртвому тоже: возрождение приходит посреди
     касания, и палец, лежащий на стике, должен сразу вести бойца. */
  /* Зрителю джойстики не нужны: вести ему некого, а полосу с кнопкой
     они бы закрыли. */
  touchLayer.sync({ visible: fighting && input.touchOn && !game.net?.watching, cam });
  syncWatch(!resultShown && game);
  trackPace(realDt, fighting && !!game.player?.alive);
  if (fighting && game.net) NetLog.frame(realDt * 1000, FrameProf.closedParts(), dpr);
  /* Тест скорости может завести новый бой или закрыть текущий — поэтому он
     здесь, до проверки, есть ли что рисовать. */
  bench.frame(realDt * 1000, fighting);

  FrameProf.mark(FrameProf.PART.UI);
  if (!game) { recDot(); return; }
  /* Сетевой бой до первого снимка: мира ещё нет, рисовать нечего. */
  if (game.net && !game.net.ready) { recDot(); return; }
  /* Сетевой мир течёт от снимка к снимку, а не от шага к шагу: доля пути
     считается по времени с последнего снимка (net/client.js). Свой боец —
     исключение: он ходит сам, раз в шаг, и ему нужна доля шага. */
  if (game.net) { game.net.tickAlpha = alpha; alpha = game.netAlpha(); }
  const t = performance.now() / 1000;
  const s = cam.scale;
  setLabelScale(dpr * s);

  /* Камера — по той же сглаженной точке, что и сам боец на экране. Мир
     считает её раз в шаг (60 в секунду), а экран бывает и 45, и 90 Гц:
     тогда на кадр приходится то один шаг, то два, то ни одного, и камера,
     стоящая на шагах, двигала бы всю картинку рывками 1-1-2 при ровном FPS,
     а боец дрожал бы относительно неё. Под карточками камеру ведут они. */
  const lead = !lineup && (game.spectator || game.player);
  const own = lead && game.net?.place(lead);
  if (own) cam.follow(own.x, own.y, game.map);
  else if (lead) {
    /* Режим может сдвинуть взгляд с бойца (обучение смотрит вперёд, на
       цель): размер кадра это не трогает, только куда он направлен. */
    const shift = game.mode.camShift;
    cam.follow(lerp(lead.px, lead.x, alpha) + (shift?.x || 0), lerp(lead.py, lead.y, alpha) + (shift?.y || 0), game.map);
  }

  ctx.save();
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * cam.ox, dpr * cam.oy);
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, cam.vh);
  ctx.clip();
  if (benchWorld) drawWorld(ctx, game, alpha, t, showFps);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * cam.ox, dpr * cam.oy);
  // замер на экране сам стоит времени — тест скорости меряет без него
  /* Замер из настроек — только у админов (ui/menu.js). Включённый раньше,
     когда строка была у всех, он без прав не рисуется: выключить его
     обычному игроку теперь нечем. */
  const stats = (showFps || (meter && adminAllowed())) && !bench.running;
  // HUD под карточками не нужен: отсчёт и счёт матча появятся, когда они уйдут
  if (lineup) lineup.draw(ctx);
  else if (benchWorld) drawHud(ctx, game, VIEW_W, cam.vh, stats ? fps : null);
  if (stats) drawFrameStats(ctx, dpr);
  bench.draw(ctx, VIEW_W, cam.vh);
  ctx.restore();
  FrameProf.mark(FrameProf.PART.HUD);

  drawFrame();
  recDot();
  if (game.finished && !resultShown && !bench.running) {
    resultShown = true;
    /* Награда начисляется один раз, ровно здесь — и сразу показывается.
       Сетевой бой — кроме трофеев и серии: их начислил сервер по своему
       итогу, и они пришли очередью правок раньше, чем бой кончился на
       экране (server/rooms.js, reward). Здесь они только показываются,
       а счётчики и задания — те же, что в обычном бою: `game.player`
       у зеркала — свой боец, `game.finished` — свой итог
       (net/client.js, ownResult). */
    const reward = Profile.award(matchReward(game));
    // журнал пишется до показа результата: мир ещё цел, состав команд ещё есть
    recordBattle(game, reward);
    statBattle(game, reward);
    menu.result(game, reward);
  }
}

/**
 * Итог боя с ботами — в статистику бойцов на сервере (server/herostats.js).
 * Только матчи в зачёт: полигон и прогоны о бойце ничего не говорят.
 * Сетевой бой не шлётся — его итог сервер записал сам.
 */
function statBattle(game, reward) {
  const p = game.player;
  const f = game.finished;
  if (!reward.ranked || game.net || !p || !f) return;
  Reports.match({
    hero: p.hero.id, mode: game.mode.id, map: game.map.name || '',
    r: f.draw ? 'd' : f.win ? 'w' : 'l', pl: f.place || 0,
    k: p.kills, d: p.deaths, dmg: p.dealt || 0, heal: p.healed || 0, t: game.time,
    lv: p.level, sp: p.starPower || '', tr: Math.max(0, (reward.heroTrophies ?? 0) - (reward.trophies || 0)),
  });
}

/* Метка записи (L) — и в том числе когда матча нет: запись идёт весь сеанс
   и переживает возврат в лобби, а человек должен видеть, что она включена,
   и там тоже. Метка — DOM поверх всего, см. ui/recbadge.js. */
function recDot() {
  syncRecording();
}

/** Рамка вокруг кадра: поля должны читаться как оправа, а не как обрезка. */
function drawFrame() {
  const s = cam.scale;
  if (cam.ox < 0.5 && cam.oy < 0.5) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = 'rgba(255,255,255,.07)';
  ctx.lineWidth = 2;
  ctx.strokeRect(cam.ox - 1, cam.oy - 1, VIEW_W * s + 2, cam.vh * s + 2);
}

/* Попыток загрузить карты и пауза между ними. С сайта карты отдаёт сервер
   матчей, и если он в этот миг перезапускается, первая загрузка ловит
   обрыв; через пару секунд он уже на месте, и тупик с ошибкой ни к чему. */
const LOAD_TRIES = 6;
const LOAD_PAUSE = 1500;

async function boot() {
  for (let i = 1; ; i++) {
    try {
      await loadLibrary((done, total) => bootStep('maps', done / total, `Карты ${done} из ${total}`));
      break;
    } catch (e) {
      /* С file:// повтор не поможет — там нужен сервер, об этом и сказать. */
      if (location.protocol === 'file:') {
        bootFail('Ошибка загрузки карты: ' + e.message +
          '. Игру нужно открывать через локальный сервер, а не как файл.');
        return;
      }
      if (i >= LOAD_TRIES) {
        bootFail('Не удалось загрузить игру: ' + e.message + '. Обнови страницу через минуту.');
        return;
      }
      bootNote('Сервер не отвечает — пробуем ещё раз…');
      await new Promise((r) => setTimeout(r, LOAD_PAUSE * i));
    }
  }

  initBackground(document.getElementById('bg'));
  applyLang();       // <html lang> — по языку текстов, а не игрока
  applyFeatures();   // что площадка не умеет (сеть, чат, вход) — из меню долой
  /* Аккаунт — до меню: если на сервере профиль новее (играли с другого
     устройства), меню должно сразу собраться из него. Ждёт недолго и без
     сервера просто пропускает ход (net/account.js). */
  bootStep('account', 0, 'Входим в аккаунт…');
  await Account.start();
  bootStep('account', 1);
  menu = initMenu({
    onPlay: startBattle,
    // ушли в меню — матч больше не нужен: он не должен тикать за спиной
    onHome: () => { game = null; lineup = null; },
    touch: { get: () => input.touchOn, set: (on) => { input.setTouch(on); markTouch(); } },
    bench: () => bench.start(),
    liveBench: () => bench.armLive(),
    tutorial: async () => { await playTutorial(); menu.home(); },
    sharp: { get: () => sharp, set: setSharp },
    meter: {
      get: () => meter,
      set: (on) => {
        meter = !!on;
        try { storage.setItem(METER_KEY, meter ? '1' : '0'); } catch { /* приватный режим */ }
      },
    },
  });

  mountAccountCard(document.getElementById('acctCard'));
  startLeaderboardSync();   // на Яндексе счёт в таблицу площадки шлёт сама игра
  await bootDone();
  platform.ready();   // площадке: игра загрузилась, можно показывать (LoadingAPI.ready на Яндексе)
  /* Цикл — до первого запуска: обучение идёт раньше лобби. Без матча
     он только заливает холст, а его и так закрывает экран поверх. */
  loop = startLoop(update, render);
  /* Реклама, меню площадки и потеря фокуса: звук глохнет, на рекламе замирает и мир. */
  onHold(({ silent, frozen }) => { Sfx.hold(silent); loop?.freeze(frozen); });
  if (platform.features.quiet) watchFocus();
  /* Долгое касание по кнопке или картинке в меню открывает меню браузера
     («копировать», «поделиться») поверх игры. Гасим на телефоне и в сборке
     для площадки; поля ввода и мышь на сайте остаются как были. */
  addEventListener('contextmenu', (e) => {
    const coarse = matchMedia?.('(pointer: coarse)').matches;
    if (!coarse && !platform.features.quiet) return;
    if (e.target?.closest?.('input, textarea')) return;
    e.preventDefault();
  });
  /* На Яндексе полный экран — кнопка самой площадки, а страница сидит в её
     iframe: своё предложение дублировало бы чужую кнопку. */
  if (!platform.features.quiet) await offerFullscreen(input.touchOn);
  /* Первый запуск: сначала обучение, потом имя, потом лобби — как в жанре:
     дать побегать до того, как спрашивать, как тебя зовут. Аккаунта ещё
     нет, раз имени нет (net/account.js заводит гостя с именем). */
  if (!Profile.named) {
    if (!tutorialDone()) {
      await playTutorial();
      Profile.markTrainingSeen();   // кнопка полигона в меню — уже не «обучение»
    }
    await showWelcome();
  }
  /* ?unlockall — открыть и прокачать всех бойцов до того, как меню их
     нарисует. Параметр убирается из адреса: перезагрузка не должна снова
     переписывать профиль, который уже успели поменять руками. */
  const params = new URLSearchParams(location.search);
  if (DEBUG && params.has('unlockall')) {
    Profile.unlockAllHeroes();
    params.delete('unlockall');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  menu.home();
}

/* Первое обучение: и при первом запуске, и заново из настроек (у админов). */
function playTutorial() {
  return runTutorial({
    play: (onEnd) => menu.play('tutorial', Profile.hero, {
      onEnd: () => { Sfx.music('menu'); onEnd(); },
    }),
    stop: stopTest,
  });
}

if (DEBUG) {

/* Разбор бота текстом — чтобы странность можно было скопировать из консоли
   и переслать словами, а не скриншотом. Без имени берётся тот, на кого
   наведён курсор при включённом F4. */
globalThis.__bot = (name) => {
  if (!game) return 'матч не идёт';
  const b = name
    ? game.brawlers.find((x) => x.name === String(name).toUpperCase())
    : game.debugBot;
  if (!b || !b.bot) return 'бот не найден — назови ника или наведи курсор при F4';
  return b.name + ' · ' + b.hero.cls + ' · ' + b.hero.name + '\n' +
    botLines(b, game).map((l) => l[0]).join('\n');
};

/* Полигон разработчика: комната с болванками, где числа подбирают руками.
   В меню его нет нарочно — он нужен тому, кто правит игру, а не тому,
   кто в неё играет. Панель открывается по F2 уже внутри. */
globalThis.__dev = (heroId = Profile.hero) => {
  // отладочные ручки объявлены до загрузки карт, а меню появляется после неё
  if (!menu) return 'игра ещё грузится — попробуй через секунду';
  menu.play('dev', heroId);
  return 'полигон открыт: F2 — панель, в ней болванки и числа бойца';
};

/* Сценарные комнаты для записи игры (docs/bots.md, «Комнаты»): список,
   запись и файл одним движением. */
globalThis.__rooms = async () => {
  if (!menu) return 'игра ещё грузится — попробуй через секунду';
  const { openRooms } = await import('@as/ui/rooms.js');
  openRooms(menu, Profile.hero);
  return 'комнаты открыты: запись пошла сама, «СОХРАНИТЬ ЗАПИСЬ» отдаёт файл';
};

/* Все бойцы открыты, девятого уровня и со всеми силами. Меню перерисовываем
   сразу, иначе замки висели бы до следующего захода в сетку. */
globalThis.__unlockAll = () => {
  const n = Profile.unlockAllHeroes();
  if (!game) menu?.home();
  return `открыто и прокачано бойцов: ${n}`;
};

/* Запись игры из консоли — то же, что клавиша L. Возвращает, идёт ли запись:
   иначе по нажатию не понять, начал ты её или только что закончил. */
globalThis.__rec = () => (Replay.toggle()
  ? 'запись пошла — играй как обычно, L или __rec() сохранит файл'
  : Replay.frames
    ? 'запись сохранена: кадров ' + Replay.frames + ', матчей ' + Replay.matches
    : 'писать было нечего — ни одного матча не начиналось');

/* Тест скорости из консоли; число — секунд на прогон вместо обычных двенадцати:
   короткий прогон ничего не скажет о телефоне, но проверит сам тест. */
globalThis.__bench = (sec) => {
  if (!menu) return 'игра ещё грузится';
  bench.start(sec);
  return 'тест пошёл; отчёт — на экране и в __benchReport';
};

/* Журнал провалов кадра текстом — то же, что F3 показывает на экране. */
globalThis.__frames = () => FrameProf.longFramesText();

/* Пинг до сервера матчей (первый этап сети, docs/plans/network.md). Без
   адреса — тот же домен по WSS, если страница открыта по HTTPS, иначе
   localhost:8125. Модуль сети грузится только здесь: в обычной игре
   он пока не нужен. */
globalThis.__ping = async (url, n = 20) => {
  const { connect, measurePing } = await import('@as/net/link.js');
  const { defaultServer } = await import('@as/net/protocol.js');
  const to = url || defaultServer();
  const t0 = performance.now();
  let link;
  try { link = await connect(to); } catch (e) { return e.message; }
  const hello = Math.round(performance.now() - t0);
  const r = await measurePing(link, n);
  link.close();
  return `${to} · соединение ${hello} мс · пинг: мин ${r.min}, медиана ${r.median}, 90% ${r.p90}, макс ${r.max} мс (${r.got}/${r.sent})`;
};

globalThis.__bots = () => {
  if (!game) return 'матч не идёт';
  return game.brawlers.filter((b) => b.bot).map((b) =>
    b.name.padEnd(8) + (b.alive ? '' : '(мёртв) ') + b.bot.state.padEnd(8) +
    ' — ' + b.bot.why).join('\n');
};

}

boot();
