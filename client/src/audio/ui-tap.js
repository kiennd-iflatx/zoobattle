/**
 * The sound of a tap by its KIND, in one place. A <button> is heard by the global click in sound.js; a kit tappable that is
 * not a <button> (a tile, a beast card) is heard through `tapSound` (ui2/live.js listen). Either way one tap = one sound.
 * No audio import here: sound.js hands over its player, so a pure view test never loads WebAudio.
 */
const CLOSE = new Set(['close', 'back', 'decline', 'cancel', 'dismiss', 'later']);
const TAB = new Set(['tab', 'chip', 'seg', 'kind', 'region', 'way', 'book', 'sort', 'filter']);
const BUY = new Set(['buy', 'price', 'shop-buy']);
const REWARD = new Set(['claim', 'redeem', 'take', 'collect', 'reward']);
const OPEN = new Set(['open', 'info', 'pop-info', 'menu', 'more']);

/** @param {Element} el @returns {string} the sound name for a tap on `el` */
export function kindOf(el) {
  if (!el || !el.getAttribute) return 'click';
  const cl = el.classList, act = el.getAttribute('data-act') || '';
  if (cl.contains('is-poor') || el.getAttribute('aria-disabled') === 'true') return 'ui_poor';
  if (CLOSE.has(act) || cl.contains('ui-close')) return 'ui_close';
  if (TAB.has(act)) return 'ui_tab';
  const pressed = el.tagName === 'BUTTON' ? el.getAttribute('aria-pressed') : null; // (a picked tile is a choice, not a switch)
  if (pressed === 'false') return 'ui_on'; // (the tap has not flipped it yet: now off = turning on)
  if (pressed === 'true') return 'ui_off';
  if (BUY.has(act) || cl.contains('ui-btn-price')) return 'ui_buy';
  if (REWARD.has(act) || cl.contains('ui-btn-gold')) return 'ui_reward';
  if (OPEN.has(act)) return 'ui_open';
  return 'click';
}

let player = null;
/** sound.js registers how a name is played. */
export const setTapPlayer = fn => { player = fn; };
/** A tap on a kit tappable that is no <button> (a button is heard by the global click: never twice). */
export function tapSound(el) {
  if (player && el && el.tagName !== 'BUTTON') player(kindOf(el));
}
