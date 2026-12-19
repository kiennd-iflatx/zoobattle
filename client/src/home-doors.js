/**
 * The home game's doors to two old modules it reuses, downloaded when first needed: the Linh Thú ride (game/linh-ride) and the
 * two-player actions (game/home-social). Until a door is opened the core's calls here do nothing (the core calls them
 * without asking whether the feature is there).
 */
/** @type {any} */
const off = () => {};
/** @type {any} */
const none = new Proxy({}, { get: () => off }); // any method of a module that is not there

export let ridingId = off, setDuoDeps = off, resetDuo = off, showInvite = off, clearInvites = off, showLink = off,
  showPending = off, clearPending = off, clearPendingFor = off, updatePlayerIcons = off;
export let SocialPair = none, SpiritRide = none;

/** The ride's module (game/linh-ride: multiplayer.js SpiritRide.set / update / reset…, feed-toss.js ridingId reach it). */
export function useSpiritRide(door, riding) {
  SpiritRide = door;
  if (riding) ridingId = riding;
}

/**
 * The two-player actions (game/home-social/plugin.js): the invitation cards, the link bar, the poses and the card over a
 * player's head. The core's calls (multiplayer.js showInvite / showLink / resetDuo…, app.js updatePlayerIcons,
 * plaza/zoo.js SocialPair.open) reach them once they are there.
 */
let duoDeps = null;
setDuoDeps = d => { duoDeps = { ...duoDeps, ...d }; }; // (wired at start, before the download ends: kept and handed over)
export function useSocialPair(m) {
  ({ setDuoDeps, resetDuo, showInvite, clearInvites, showLink, showPending, clearPending, clearPendingFor, updatePlayerIcons } = m);
  SocialPair = m.SocialPair;
  if (duoDeps) setDuoDeps(duoDeps);
}
