/** What the player sees of taking part, from what the server says (never counted on the client): pure state, no DOM. */
export const FRESH_SEC = 0.7; // a `prog` message older than this means "not in the zone now" (the server sends it 4 times a second while inside)

export function newState() { return { kind: null, joined: false, full: false, t: 0, need: 0, at: -1e9 }; }

/** MSG.MOMENT of the room into the state; `now` in seconds. */
export function apply(s, d, now) {
  if (d.op === 'start') { s.kind = d.kind; s.joined = false; s.full = false; s.t = 0; s.need = 0; s.at = -1e9; }
  else if (d.op === 'prog' && s.kind === d.kind && !s.joined) { s.t = d.t; s.need = d.need; s.at = now; }
  else if (d.op === 'joined') { s.joined = true; s.full = !!d.full; s.at = -1e9; }
  else if (d.op === 'end') { s.kind = null; s.at = -1e9; }
  return s;
}

/** Inside the counted zone right now? */
export const inside = (s, now) => !s.joined && now - s.at <= FRESH_SEC;

/** { n, need } whole seconds to show ("8/15"), or null when not inside. */
export function shown(s, now) { return inside(s, now) ? { n: Math.min(s.need, Math.floor(s.t)), need: Math.ceil(s.need) } : null; }
