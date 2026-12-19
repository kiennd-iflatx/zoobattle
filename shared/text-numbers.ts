/**
 * Numbers inside player texts, read from game-data at the moment the text is shown: a text says `{mergeCount}`, never "3",
 * so a balance change (a server deploy) never leaves a stale number in a sentence. Both sides use it: the client's `t()` and the
 * server's `sentence()` ask `textNumber(name, gameData)` for any `{name}` the caller did not pass. Pure; an unknown name is
 * undefined (the gap stays visible, as for any missing param). Names that need the player's time zone or a coin format
 * (`resetClock`, `inviteWelcome`, ...) are the client's own (client/src/text-ambient.js).
 */
type G = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const NUMBERS: Record<string, (g: G) => string | number | undefined> = {
  /** Hunger bar top (hunger.max) and friendship top (friendship.max): "n/100". */
  hungerMax: g => g.hunger.max,
  friendMax: g => g.friendship.max,
  /** Slots of the Thẻ Tân Thủ calendar (welcome.days). */
  /** Animals of one species and star that merge into one (raid.stars.mergeCount). */
  mergeCount: g => g.raid.stars.mergeCount,
  /** Chuồng Quý level where the honour titles start (raid.honor.minLevel). */
  /** Players in one league group (league.groupSize). */
  leagueGroup: g => g.league.groupSize,
  /** How many stops a race route has: "3–4" (race.stopsPerRace). */
  stopsRange: g => { const [a, b] = g.race.stopsPerRace; return a === b ? String(a) : `${a}–${b}`; },
  /** What a guest's mount power counts for, and the top a cared-for animal reaches, in percent (arena.mountPower). */
  powerGuest: () => 100,
  powerMax: g => 100 + g.arena.mountPower.maxPct,
  /** The first levels that pay a Linh Thú summon, "10, 20, 30…" (rewards.levelUp.<level>.spiritRolls). */
  rollLevels: g => {
    const lv = Object.entries(g.rewards.levelUp as Record<string, { spiritRolls?: number }>).filter(([, v]) => v && v.spiritRolls && v.spiritRolls > 0).map(([l]) => Number(l)).sort((a, b) => a - b);
    return lv.slice(0, 3).join(', ') + (lv.length > 3 ? '…' : '');
  },
  /** Slots of the check-in calendar (rewards.homequest.login). */
  calendarDays: g => g.rewards.homequest.login.length,
  /** The top star of an animal card (creatureRules.maxStars) and of a wild photo (wildlife.photoStars). */
  cardStars: g => g.creatureRules.maxStars,
  wildStars: g => g.wildlife.photoStars,
  /** One game day in real minutes: the sum of the clock phases (clock.phases). */
  dayMin: g => (g.clock.phases as { minutes: number }[]).reduce((n, p) => n + p.minutes, 0),
  /** The level the first invite step asks of a new friend (referral.steps level5). */
  referralLevel: g => (g.referral.steps as { id: string; level?: number }[]).find(s => s.id === 'level5')?.level,
  /** UTC hour of the daily reset (homeQuest.resetUtcHour). */
  resetUtcHour: g => g.homeQuest.resetUtcHour,
};

/** The value of `{name}` from game-data, or undefined when it is not a data number. */
export function textNumber(name: string, g: G): string | number | undefined {
  const f = Object.prototype.hasOwnProperty.call(NUMBERS, name) ? NUMBERS[name] : null;
  if (!f) return undefined;
  try { return f(g); } catch { return undefined; }
}

/** Every name this module knows (tests keep the packs and the list in step). */
export const TEXT_NUMBER_NAMES: readonly string[] = Object.keys(NUMBERS);
