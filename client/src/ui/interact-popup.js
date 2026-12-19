/**
 * Interaction popups, drawn by the pure view (ui/playtogether-view.js) through ui/playtogether.js; this file keeps what the
 * game does around them:
 *   - the invitation card someone sent me: Đồng ý / Từ chối (Y / N), gone after the countdown;
 *     several queue oldest first and only the first shows (the one about to expire), with
 *     "+N lời mời nữa" on it: a stack of cards would cover the player and the toasts
 *   - my own waiting card after I invite someone: who, what, the same countdown, Hủy (also one at a time)
 * and the link bar while tied to someone (holding hands, piggyback, train): who with, how long is left, how to let go,
 * and the release button.
 */
import { hudTouch } from './screen.js';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Sound } from '../audio/sound.js';
import { isTyping } from './dom.js';
import { EventHold } from './event-hold.js';
import { Games } from '../game/games.js';
import { inviteLeftSec } from './notice-rules.js';
import { PlayTogether } from './playtogether.js';

EventHold.source('games', () => Games.joined()); // waiting in a booth lobby counts as an event: invitations wait till it is over

const IX = gameData.interact;
const KINDS = IX.kinds;

/* ── Cards: invitations to me and my own pending invitations ──── */
const incoming = []; // oldest first: { inviteId, fromName, kind, secondsTotal, at, timer }
const outgoing = []; // { inviteId, to, toName, kind, secondsTotal, at, timer }

const secondsLeft = c => Math.max(0, c.secondsTotal - (performance.now() - c.at) / 1000);
const incomingRow = c => ({ inviteId: c.inviteId, fromName: c.fromName, kind: c.kind, kindName: KINDS[c.kind].name, kindIcon: KINDS[c.kind].icon, secondsTotal: c.secondsTotal, secondsLeft: secondsLeft(c) });
const outgoingRow = c => ({ inviteId: c.inviteId, toName: c.toName, kind: c.kind, kindName: KINDS[c.kind].name, kindIcon: KINDS[c.kind].icon, secondsTotal: c.secondsTotal, secondsLeft: secondsLeft(c) });

/** Feed the view the two lists as they are now (the view runs the bars by itself from the time left). */
function feed() {
  PlayTogether.set({ incoming: incoming.map(incomingRow), outgoing: outgoing.map(outgoingRow), hasKeyboard: !hudTouch() });
}

/** A card that goes when its time is up (the server says what happened in a toast). */
function addCard(list, card, seconds) {
  card.secondsTotal = seconds || IX.inviteSec;
  card.at = performance.now();
  card.timer = setTimeout(() => dropCard(list, card), card.secondsTotal * 1000);
  list.push(card);
  feed();
}

function dropCard(list, card) {
  clearTimeout(card.timer);
  const i = list.indexOf(card);
  if (i < 0) return;
  list.splice(i, 1);
  feed();
}

/* ── Invitations to me ────────────────────────────────────────── */
function respond(card, accept) {
  if (!incoming.includes(card)) return;
  Network.send(MSG.INTERACT_RESPOND, { inviteId: card.inviteId, accept });
  dropCard(incoming, card);
}
const incomingBy = id => incoming.find(c => c.inviteId === id);
const outgoingBy = id => outgoing.find(c => c.inviteId === id);

/** @param {{ inviteId, from, fromName, kind, expiresIn } | { inviteId, cancelled: true }} data */
export function showInvite(data) {
  if (data.cancelled) { heldInvites.delete(data.inviteId); removeInvite(data.inviteId); return; }
  const def = KINDS[data.kind];
  if (!def) return;
  if (EventHold.on()) { holdInvite(data, def); return; }
  addCard(incoming, { inviteId: data.inviteId, fromName: data.fromName, kind: data.kind }, data.expiresIn);
  Sound.play('pop');
}

/** Invitations that came in an event: a bell line now, the card after the event only while it still has time to answer. */
const heldInvites = new Map();
function holdInvite(data, def) {
  heldInvites.set(data.inviteId, { data, at: Date.now() });
  EventHold.whenFree(() => {
    for (const [id, h] of [...heldInvites]) {
      heldInvites.delete(id);
      const left = inviteLeftSec(h.data.expiresIn, Date.now() - h.at);
      if (left) showInvite({ ...h.data, expiresIn: left }); // expired while held: only the bell line stays
    }
  });
}

function removeInvite(inviteId) {
  const card = incomingBy(inviteId);
  if (card) dropCard(incoming, card);
}

export function clearInvites() {
  heldInvites.clear();
  for (const card of [...incoming]) dropCard(incoming, card);
  for (const card of [...outgoing]) dropCard(outgoing, card);
}

// Y / N answer the top invitation from the keyboard
document.addEventListener('keydown', e => {
  if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k !== 'y' && k !== 'n') return;
  const card = incoming[0];
  if (!card) return;
  e.preventDefault();
  respond(card, k === 'y');
});

/* ── My own pending invitations ───────────────────────────────── */
/** @param {{ inviteId, to, name, kind, expiresIn }} r the server's answer to my invite */
export function showPending(r) {
  if (!KINDS[r.kind]) return;
  addCard(outgoing, { inviteId: r.inviteId, to: r.to, toName: r.name, kind: r.kind }, r.expiresIn);
}

/** The invitation was answered, expired or cancelled: its card goes. */
export function clearPending(inviteId) {
  const card = inviteId !== undefined ? outgoingBy(inviteId) : null;
  if (card) dropCard(outgoing, card);
}

/** An activity started with any of `ids`: my pending invitations to them are over. */
export function clearPendingFor(ids) {
  for (const card of [...outgoing]) if (ids.includes(Number(card.to))) dropCard(outgoing, card);
}

/* ── Link bar: while holding hands / carrying / in a train ────── */
let linkTimer = 0;

/** @param {Object|null} link app.link (kind, role, size, partner, startedAt, maxSec), or null */
export function showLink(link) {
  clearInterval(linkTimer);
  if (!link) { PlayTogether.set({ link: null }); return; }
  const def = KINDS[link.kind];
  const data = { kind: link.kind, role: link.role, who: link.partner || '', size: link.size, kindIcon: def ? def.icon : '', maxSecLeft: null };
  const tick = () => {
    data.maxSecLeft = link.maxSec ? Math.max(0, link.maxSec - (performance.now() - (link.startedAt || performance.now())) / 1000) : null;
    PlayTogether.set({ link: { ...data }, hasKeyboard: !hudTouch() });
  };
  tick();
  if (link.maxSec) linkTimer = setInterval(tick, 500);
}

PlayTogether.on({
  accept(inviteId) { const c = incomingBy(inviteId); if (c) respond(c, true); },
  decline(inviteId) { const c = incomingBy(inviteId); if (c) respond(c, false); },
  cancel(inviteId) {
    const c = outgoingBy(inviteId);
    if (!c) return;
    Network.send(MSG.INTERACT_CANCEL, { inviteId });
    dropCard(outgoing, c);
  },
  release() { Network.send(MSG.INTERACT_END, {}); },
});
