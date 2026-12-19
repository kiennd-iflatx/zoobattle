/**
 * Wear — what worn clothes change on a person's look. An equipment item in game-data `items`
 * may carry `wear: { shirt?, pants?, cap?, backpack? }` (colours "#rrggbb"): wearing it repaints
 * that part of the person model (world.js personModel) instead of only adding boxes on top.
 * The character's own traits — skin, hair, long hair, size (age) — are never changed by clothes.
 */
import gameData from '@shared/game-data';
import { HAIR_COLOURS } from '@shared/config';
import { hairLook } from './hair-styles.js';

/** The only look keys clothes may set (the server-side data test checks the same list). */
export const WEAR_KEYS = ['shirt', 'pants', 'cap', 'backpack'];
/** Slots drawn on the person (tool is held, not worn), in the order the server sends `outfit`. */
const OUTFIT_SLOTS = ['hat', 'body', 'face', 'legs', 'back'];

const colour = v => (typeof v === 'string' ? parseInt(v.replace('#', ''), 16) : v);

/** The worn outfit ({hat, face, body, legs, back}) from a profile's `equipped`. */
export function outfitOf(equipped) {
  const out = {};
  for (const s of OUTFIT_SLOTS) out[s] = (equipped && equipped[s]) || null;
  return out;
}

/**
 * `base` with the worn clothes on: a copy whose shirt / pants / cap / backpack come from the
 * worn items' `wear`, whose hair is the chosen hairstyle / colour (`hair` { style, colour } ids, game-data
 * `hair`; null = the character's own), and that knows a hat is on (`hatOn`: the hair leaves room for it,
 * hair-styles.js). Returns `base` itself when nothing changes the look.
 */
export function dressLook(base, outfit, hair) {
  if (!base) return base;
  let look = base;
  const own = () => { if (look === base) look = { ...base }; return look; };
  const chosen = hair ? hairLook(hair, HAIR_COLOURS) : null;
  if (chosen && Object.keys(chosen).length) Object.assign(own(), chosen);
  if (!outfit) return look;
  for (const id of Object.values(outfit)) {
    const wear = id && gameData.items[id] && gameData.items[id].wear;
    if (!wear) continue;
    for (const k of WEAR_KEYS) {
      if (wear[k] === undefined) continue;
      own()[k] = colour(wear[k]);
    }
  }
  if (outfit.hat && !look.hatOn) own().hatOn = true;
  return look;
}
