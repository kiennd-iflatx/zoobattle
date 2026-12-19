/**
 * The client's own `{name}` params for texts, on top of shared/text-numbers (numbers straight from game-data): the ones that
 * need this player's time zone or the coin format. Read when the text is shown, so a changed number (a server deploy) or the
 * player's zone is never stale. No imports from i18n.js (it is the other way round); `locale` is passed in.
 *   inviteWelcome   "400 🪙 + 🎁 Hộp Vàng": what a new account gets for taking an invite (rewards.referral.welcome)
 *   resetClock      the daily reset (homeQuest.resetUtcHour) as a clock time on the player's own clock
 *   leagueResets    the weekly league close (Monday 00:00 UTC) as weekday + time on the player's own clock
 */
import { formatBig } from '@shared/big-number';
import { localClock } from './local-time.js';

const DAY = 24 * 3600 * 1000;

/** The game's day `ms` belongs to ('YYYY-MM-DD'): it begins at `hour` UTC (homeQuest.resetUtcHour, 0 = 00:00 UTC = 07:00 in Vietnam), as the server's (server/src/day.js). */
export function gameDay(ms, hour) {
  return new Date(ms + ((24 - (hour || 0)) % 24) * 3600 * 1000).toISOString().slice(0, 10);
}

/** The next UTC instant at `hour` of the day (ms), after `now`. */
export function nextDailyReset(now, hour) {
  const d = new Date(now); d.setUTCHours(hour || 0, 0, 0, 0);
  return d.getTime() > now ? d.getTime() : d.getTime() + DAY;
}

/** The next Monday 00:00 UTC after `now` (ms): the league week closes then. */
export function nextLeagueClose(now) {
  const d = new Date(now); d.setUTCHours(0, 0, 0, 0);
  let t = d.getTime();
  while (new Date(t).getUTCDay() !== 1 || t <= now) t += DAY;
  return t;
}

/** The value of one client `{name}`, or undefined. */
export function clientText(name, g, locale, now = Date.now()) {
  if (name === 'inviteWelcome') {
    const W = g.rewards.referral.welcome;
    const parts = [];
    if (W.coins) parts.push(`${formatBig(W.coins)} 🪙`);
    if (W.xp) parts.push(`${W.xp} XP`);
    if (W.box) parts.push(`🎁 ${(g.boxes.tiers[W.box] || {}).name || W.box}`);
    return parts.join(' + ');
  }
  if (name === 'resetClock') return localClock(nextDailyReset(now, g.homeQuest.resetUtcHour), locale);
  if (name === 'leagueResets') {
    const at = nextLeagueClose(now);
    try { return new Date(at).toLocaleString(locale || undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' }); } catch { return `${localClock(at, locale)}`; }
  }
  return undefined;
}
