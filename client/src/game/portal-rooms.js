/**
 * Portal multiplayer (CrazyGames build only; every call goes through the Portal facade, the normal build never gets here
 * past `active()`): the player's "room" is where they are (the public zoo room, or a player's home), reported with
 * updateRoom on every arrival; invite links carry that place; opening an invite (at start or while playing) and instant
 * multiplayer take the player straight there.
 *
 *   invite params   { room: '<zoo room id>' }  or  { home: '<owner id>' }   (strings: the SDK keeps them as text)
 *   instant play    isInstantMultiplayer: the player's OWN home, reported joinable
 */
import { MSG } from '@shared/protocol';
import { Portal } from '../portal/index.js';
import { Network } from '../network.js';
import { Games } from './games.js';

let deps = null;     // { me(): user id, travelRoom(roomId), openInvite(), build: the build tag }
let pending = null;  // a home to walk into after the first arrival: { home: id } | { mine: true }
let startRoom = null;// the zoo room an invite names, used by the first join
let here = null;     // { kind: 'room'|'home', id, roomId, params }
let lastSent = '';
let timer = null;

/** The place an invite names, or null (a bad / foreign param). */
export function targetOf(params) {
  if (!params || typeof params !== 'object') return null;
  const home = Number(params.home);
  if (Number.isInteger(home) && home > 0) return { home };
  if (typeof params.room === 'string' && params.room && params.room.length <= 80) return { room: params.room };
  return null;
}

/** The invite params that name a place. */
export const paramsOf = place => (place.kind === 'home' ? { home: String(place.id) } : { room: String(place.id) });

/** The place of a ROOM_JOINED payload. */
export function placeOf(data) {
  const owner = data && data.meta && data.meta.worldOwnerId;
  if (owner) return { kind: 'home', id: owner, roomId: 'home-' + owner };
  return { kind: 'room', id: data.roomId, roomId: String(data.roomId) };
}

/** Joinable: not in the middle of a booth-game round. */
const joinable = () => !Games.playing();

/** The context sent with a player's feedback on the portal: where they are and what they play (no personal data). */
let lastCtx = '';
function reportContext() {
  const ctx = here ? { place: here.kind, room: here.roomId, game: Games.activeId() || 'none', build: (deps && deps.build) || '' } : null;
  const key = JSON.stringify(ctx);
  if (key === lastCtx) return;
  lastCtx = key;
  Portal.context(ctx);
}

function report(force = false) {
  reportContext();
  if (!here) return;
  const room = { roomId: here.roomId, isJoinable: joinable(), inviteParams: paramsOf(here) };
  const key = JSON.stringify(room);
  if (!force && key === lastSent) return;
  lastSent = key;
  Portal.updateRoom(room);
}

/** Link to where the player is now ('' when there is nothing to share). */
export function currentInviteLink() {
  return here ? Portal.inviteLink(paramsOf(here)) : '';
}

function goTo(t) {
  if (!t) return;
  if (t.room) { if (!here || here.roomId !== t.room) deps.travelRoom(t.room); return; }
  if (t.mine) { Network.send(MSG.ZOO_ENTER_WORLD, { mine: true }); return; }
  if (!here || here.roomId !== 'home-' + t.home) Network.send(MSG.ZOO_ENTER_WORLD, { ownerId: t.home });
}

/** Decide where the first join goes (CrazyGames build). Call once, before the first join. */
let planned = false;
export function plan() {
  if (planned || !Portal.active() || !Portal.multiplayer()) return;
  planned = true;
  const t = targetOf(Portal.inviteParams());
  if (t) { if (t.room) startRoom = t.room; else pending = t; return; }
  if (Portal.instantMultiplayer()) pending = { mine: true }; // the home is where every load lands: nothing to walk to, no invite card
}

/** The zoo room the first join must ask for (an invite's), consumed once. */
export function takeStartRoom() { const r = startRoom; startRoom = null; return r || undefined; }

/** The player arrived in a room / world (ROOM_JOINED). */
export function arrived(data) {
  if (!Portal.active() || !Portal.multiplayer() || !data) return;
  here = placeOf(data);
  const t = pending;
  pending = null;
  const myHome = t && t.mine && deps && String(deps.me()) === String(here.id) && here.kind === 'home';
  if (t && !myHome && !(t.home && here.kind === 'home' && here.id === t.home)) { goTo(t); return; } // report after the next arrival
  report(true);
}

/** The player is back at the menu or the connection dropped. */
export function left() {
  here = null; lastSent = ''; pending = null;
  Portal.leftRoom();
  reportContext();
}

/** Wire once: the join listener (an invite accepted while playing) and the joinable watch. */
export function init(d) {
  if (!Portal.active() || !Portal.multiplayer()) return;
  deps = d;
  Portal.onJoinRoom((params) => {
    const t = targetOf(params);
    if (!t || !here) { if (t) { if (t.room) startRoom = t.room; else pending = t; } return; } // not in a room yet: the first join takes it
    goTo(t);
  });
  if (!timer) { timer = setInterval(() => report(), 3000); if (timer.unref) timer.unref(); }
}

/** Tests: forget everything. */
export function _reset() { pending = null; startRoom = null; here = null; lastSent = ''; lastCtx = ''; planned = false; }

export const PortalRooms = { plan, takeStartRoom, arrived, left, init, currentInviteLink, here: () => here };
