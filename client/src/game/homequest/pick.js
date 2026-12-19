/**
 * What the quest line may pick: a task she can act on NOW. A task that hangs on something not happening this minute (a Sở Thú moment
 * that is not on, nobody there to challenge, an egg still hatching) is never the line's pick: it stays
 * in the panel with a short muted "when" note and is not tappable. Pure; the world's facts come in as `ctx`.
 */

/** The text key of the "when" note of a Sở Thú task that cannot be done now, or null when it can. ctx: { moment, people } (a count or a flag). */
export function whenKey(id, ctx) {
  if (!ctx) return null;
  if (id === 'zooMoment') return ctx.moment ? null : 'homequest.whenMoment';
  if (id === 'zooDuel') return ctx.people > 0 ? null : 'homequest.whenPeople';
  return null;
}

/** The first row of the list that is not claimed and not waiting. */
export const firstDoable = rows => rows.find(r => r && !r.claimed && !r.wait) || null;
