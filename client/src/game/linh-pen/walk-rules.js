/** Who walks beside the player in Sở Thú, as the pen shows it (pure): the server's effective set (the choice, else the strongest), never just the explicit choice. */
export const walkingNow = v => (v && (v.walkNow || v.walk)) || [];

/** The ids to send when `id` is tapped: the walking set minus it (ON), plus it (OFF, with room), or null when the squad is full. */
export function walkAfter(v, id) {
  const now = walkingNow(v);
  if (now.includes(id)) return now.filter(x => x !== id);
  return now.length < v.walkMax ? [...now, id] : null;
}
