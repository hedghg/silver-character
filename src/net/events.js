/**
 * События — вторая половина того, что сервер шлёт клиенту. Снимок говорит,
 * где что стоит; события — что случилось между снимками: искры, кольца,
 * надписи, звук, встряска. В снимок они не входят: это не состояние мира,
 * а то, что клиент должен сыграть у себя один раз.
 *
 * Симуляция сообщает о них через два объекта — `game.fx` (одинаково для всех)
 * и `game.cues` (зависит от зрителя, core/cues.js). На сервере оба
 * подменяются записью: вызов запоминается вместе с аргументами, а клиент
 * вызывает то же самое на своих `fx` и `cues`. Поэтому эффекты не нужно
 * переписывать в события по одному — их язык и есть вызовы.
 *
 * Аргументы — числа, строки, флаги и бойцы. Боец едет номером, как в снимке,
 * и у клиента становится своим бойцом — так `cues` решает «я ли это» уже
 * за своего зрителя. Любой другой объект в аргументах — ошибка: он не
 * пережил бы пересылку, и записывающий падает сразу, а не по сети.
 */
import { Fx } from '@as/render/fx.js';
import { screenCues } from '@as/core/cues.js';
import { refTable, resolveRef } from '@as/net/snapshot.js';

/* Рисование и течение времени эффектов — дело клиента, записывать нечего. */
const LOCAL = new Set(['constructor', 'update', 'draw', 'drawUnder', 'drawBeacons']);
const FX_CALLS = Object.getOwnPropertyNames(Fx.prototype).filter((k) => !LOCAL.has(k));
const CUE_CALLS = Object.keys(screenCues({}));

/**
 * Поставить миру запись вместо эффектов и сигналов. Мир от этого не меняется:
 * эффекты тратят только косметическую случайность, не случайность боя.
 */
export function recordEvents(game) {
  const log = [];
  const { fx, cues } = recorders(log);
  game.fx = fx;
  game.cues = cues;
  game.eventLog = log;
}

/**
 * Пара `fx` и `cues`, которая только пишет вызовы в `log` как
 * [0 — fx или 1 — cues, имя, аргументы]. Нужна и серверу, и клиенту:
 * предсказанный выстрел (net/shots.js) сначала пишет свои эффекты,
 * а играет их, только если выстрел годится для предсказания.
 */
export function recorders(log) {
  const fx = { shake: 0 };   // камеры на сервере нет — трясти нечего
  for (const k of LOCAL) fx[k] = () => {};
  for (const k of FX_CALLS) fx[k] = (...a) => { log.push([0, k, a]); };
  const cues = {};
  for (const k of CUE_CALLS) cues[k] = (...a) => { log.push([1, k, a]); };
  return { fx, cues };
}

/**
 * Забрать накопленное простыми данными. Бойцы превращаются в номера здесь,
 * в момент отправки, а не в момент вызова: номер должен совпасть со снимком,
 * который уходит вместе с событиями, — а компаньон, погибший посреди шага,
 * к концу шага из списка уже выбыл.
 */
export function takeEvents(game) {
  const refs = refTable(game);
  const out = game.eventLog.map(([kind, k, a]) => [kind, k, packArgs(a, refs, k)]);
  game.eventLog.length = 0;
  return out;
}

function packArgs(a, refs, name) {
  let n = a.length;
  while (n && a[n - 1] === undefined) n--;   // хвост из undefined — умолчания и так подставятся
  const out = [];
  for (let i = 0; i < n; i++) {
    const v = a[i];
    if (v === undefined) { out.push({ $u: 1 }); continue; }   // null вместо него умолчание бы не взял
    if (v === null || typeof v === 'string' || typeof v === 'boolean') { out.push(v); continue; }
    if (typeof v === 'number') { out.push(Number.isFinite(v) ? v : { $num: String(v) }); continue; }
    const ref = refs.get(v);
    /* Боец, выбывший из списков к концу шага (компаньон), — уже никто:
       его звук или встряска клиенту не нужны. */
    if (ref) { out.push(ref); continue; }
    if (v.alive === false && 'hero' in v) { out.push(null); continue; }
    throw new Error(`events: ${name}() получил объект, который нельзя переслать`);
  }
  return out;
}

/** Сыграть события у клиента — после снимка того же шага. */
export function playEvents(game, events) {
  for (const [kind, k, a] of events) {
    const args = a.map((v) => {
      if (v === null || typeof v !== 'object') return v;
      if ('$u' in v) return undefined;
      if ('$num' in v) return Number(v.$num);
      return resolveRef(game, v) ?? null;
    });
    (kind ? game.cues : game.fx)[k](...args);
  }
}
