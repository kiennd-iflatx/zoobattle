/**
 * Where a person's name tag sits over them: hud.js places the tag's bottom edge at this height
 * above the model (g.position, which already rises with a ridden mount) and scales it with the
 * camera; the arena puts each fighter's health bar right under it. A Phong cách look standing up over
 * the head (game/flair: model.flairLift, metres) raises it.
 */
export function nameTagTop(a, isMe) {
  const lie = (a.pw && (a.pw.lie || a.pw.sleep)) || 0, s = a.g.scale.x, up = ((a.flairLift || 0) + (a.headLift || 0)) * (1 - lie) * s; // headLift: the body shape and big hair (world.js personModel)
  if (a.tagTop) return a.tagTop * s + 0.3; // a creature that knows its height (Linh Thú)
  return isMe ? (2.3 - 1.7 * lie) * s + 0.5 + up : (2.0 - 1.5 * lie) * s + 0.1 + up; // the player's: over the arrow
}
/** The tags shrink when the camera pulls back. */
export const tagScale = camera => Math.max(0.7, Math.min(1, camera.zoom / 1.6));

/** A fight that crowds the screen (Thú Hoang) shortens how far name tags show: people further than `r` m lose theirs; null gives it back. */
let rangeOverride = null;
export function setTagRange(r) { rangeOverride = r; }
export const tagRange = base => (rangeOverride === null ? base : Math.min(base, rangeOverride));

/** The words of a head tag: a Linh Thú has only a `tagName` (no `name`: its tag would be an empty dark bar), a person a `name`.
 *  A squad's tag is its lead's name and stars, and "+N" for the others; the tag stays on one line (css gives it a max width and an ellipsis). */
export const tagLabel = (a, shown = n => n) => (a.isPet ? petParts(a).join(' ').trim() : shown(a.name));
/** A Linh Thú's tag in two parts: the name (may be cut with an ellipsis) and the tail that always shows (stars, "+N"). */
export function petParts(a) {
  const text = a.tagName || '', m = /\s*(★+)\s*$/.exec(text), name = m ? text.slice(0, m.index) : text;
  return [name, ((m ? m[1] : '') + (a.squadSize > 1 ? ` +${a.squadSize - 1}` : '')).trim()];
}

/* A companion's tag is light. Mine: none (nobody labels their own beasts). Another's: hidden, shown for PET_TAG_SEC when I come
 * within PET_TAG_NEAR_M of it (again after I went past PET_TAG_AWAY_M) or when I tap the beast or its owner (`a.tagShowUntil`). */
const PET_TAG_NEAR_M = 4, PET_TAG_AWAY_M = 8, PET_TAG_SEC = 4, PET_TAG_FADE_SEC = 0.7;
const petIsMine = (a, me) => !!me && (a._mine === true || a.owner === me);
export function petTagShows(a, me, now) {
  if (petIsMine(a, me)) return false;
  const d = me ? Math.hypot(a.g.position.x - me.g.position.x, a.g.position.z - me.g.position.z) : 99;
  if (d > PET_TAG_AWAY_M) a._tagSeen = false;
  else if (d < PET_TAG_NEAR_M && !a._tagSeen) { a._tagSeen = true; a.tagShowUntil = Math.max(a.tagShowUntil || 0, now + PET_TAG_SEC); }
  return (a.tagShowUntil || 0) > now;
}
/** 1 while shown, fading to 0 over the last PET_TAG_FADE_SEC. */
export const petTagFade = (a, now) => Math.min(1, Math.max(0, ((a.tagShowUntil || 0) - now) / PET_TAG_FADE_SEC));
/** Tap on a Linh Thú or its owner: its tag shows for a few seconds. */
export const revealPetTag = (pet, now = performance.now() / 1000) => { if (pet) pet.tagShowUntil = now + PET_TAG_SEC + 1; };
