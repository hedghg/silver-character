import { HERO_LIST } from '@as/heroes/index.js';
import { Profile } from '@as/ui/profile.js';
import { platform, featureOn } from '@as/platform/index.js';

/**
 * Трофеи игрока — в таблицы площадки. На сайте таблицу ведёт сервер матчей
 * (он сам видит профиль), а на Яндексе сервера нет, и счёт отправляет игра:
 * общий зачёт и по одному на бойца, у которого есть трофеи.
 *
 * Профиль сохраняется на каждое изменение, а таблица принимает не чаще
 * раза в секунду, поэтому правки копятся: отправка — через паузу после
 * последней, и только то, что поменялось (остальное адаптер и так отсеет
 * по запомненному, но считать лишнее незачем).
 */

const PAUSE = 3000;

let timer = 0;
const seen = new Map();   // key → последний счёт, который уже отдали адаптеру

function push() {
  timer = 0;
  const lb = platform.leaderboard;
  if (!lb) return;
  /* Без трофеев в таблице нет никого — как и на сервере, — поэтому нули не шлются. */
  const scores = {};
  if (Profile.totalTrophies > 0) scores.total = Profile.totalTrophies;
  for (const h of HERO_LIST) {
    const n = Profile.trophies(h.id);
    if (n > 0) scores[h.id] = n;
  }
  for (const [key, n] of Object.entries(scores)) {
    if (seen.get(key) === n) continue;
    seen.set(key, n);
    lb.report(key, n);
  }
}

export function startLeaderboardSync() {
  if (!featureOn('leaderboard') || !platform.leaderboard) return;
  const later = () => { if (!timer) timer = setTimeout(push, PAUSE); };
  Profile.watch(later);
  later();   // и то, что накопилось до запуска: игрок мог войти в Яндекс уже после матчей
}

/** После входа в Яндекс — отправить всё заново: до входа принимать было некому. */
export function resendScores() {
  seen.clear();
  push();
}
