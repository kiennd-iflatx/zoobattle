/**
 * Duo — two-player interactions on the client: the poses, the one-shot animations and
 * the local side of a link (holding hands, piggyback, train).
 *
 * Each client animates only its own player; other players' poses arrive in snapshots.
 * The server sets act/posture on both agents for a one-shot (game-data `interact.kinds`
 * `act`/`posture`, which must match the ONE_SHOT table below) as well as for links, so a
 * partner whose tab draws nothing (hidden, covered) still greets on everyone's screen.
 * While the local player follows someone, the server decides where they are: player.js
 * stops reading movement for them, and holding a movement key lets go.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { SIM_SPEED } from './config.js';
import { Registry } from '../engine/registry.js';
import { Network } from '../network.js';
import { app, Player } from './player.js';
import { startDuoPhoto, resetDuoPhoto } from './duo-photo.js';

import { t as tt } from '../i18n.js';
const IX = gameData.interact;
const KINDS = IX.kinds;

/* ── Poses ───────────────────────────────────────────────────── */
Registry.definePosture('carry_back', { // bent forward, someone on the back, still walking
  blend: 8, walk: true,
  apply(a, k) { a.g.rotation.z = -0.28 * k; }
});
Registry.definePosture('carried', { // riding piggyback: up on the back, legs out
  blend: 10, lift: 0.62,
  apply(a, k) { a.legs[0].rotation.z += 1.1 * k; a.legs[1].rotation.z += 1.1 * k; a.g.rotation.z = -0.15 * k; }
});
Registry.definePosture('bow', { // the "animal greeting": a little nod-bow
  blend: 8,
  apply(a, k, t) { a.g.rotation.z = -(0.35 + Math.sin(t * 6 + a.ph) * 0.12) * k; }
});
// Hand in hand (spot: shared linkSpot): the leader reaches back with the right arm (arms[1]),
// the one behind reaches forward with the left (arms[0]); the free arm swings with the walk.
// 0.85 rad from both shoulders 0.9 apart puts the two hands (0.6 down the arm) together.
const HAND_REACH = 0.85;
const swing = a => Math.sin(a.stride || 0) * (a.amp || 0) * 0.8;
Registry.defineArmPose('hold_hand', (t, a) => [-swing(a), -HAND_REACH]);
Registry.defineArmPose('hold_hand_follow', (t, a) => [HAND_REACH, swing(a)]);
Registry.defineArmPose('train', () => [1.35, 1.35]);
Registry.defineArmPose('carry_back', () => [-0.7, -0.7]);
Registry.defineArmPose('carried', () => [1.5, 1.5]);

const DANCES = [
  (t, a) => { const s = Math.sin(t * 6 + a.ph); return [2.2 + s * 0.6, 2.2 - s * 0.6]; },
  (t) => { const s = Math.sin(t * 8); return [1.3 + s * 1.2, 1.3 - s * 1.2]; },
  (t) => [2.9, 2.9 + Math.sin(t * 10) * 0.3],
];

/** One-shot animations, one action each (no button: they only start from the server). */
const ONE_SHOT = {
  handshake: { act: 'duo_handshake', armPose: t => [1.25 + Math.sin(t * 16) * 0.22, 0] },
  highfive: { act: 'duo_highfive', posture: 'jump', armPose: () => [2.8, 0] },
  hug: { act: 'duo_hug', armPose: () => [1.45, 1.45] },
  photo: { act: 'duo_photo', armPose: (t, a) => [2.6, a.ph > 3 ? 0.3 : 2.6] },
  animal_greet: { act: 'duo_greet', posture: 'bow', armPose: () => [0.3, 0.3] },
  dance0: { act: 'duo_dance0', posture: 'dance', armPose: DANCES[0] },
  dance1: { act: 'duo_dance1', posture: 'dance', armPose: DANCES[1] },
  dance2: { act: 'duo_dance2', posture: 'dance', armPose: DANCES[2] },
};
for (const [id, def] of Object.entries(ONE_SHOT)) {
  Registry.defineAction({ id: `duo_${id}`, label: id, act: def.act, posture: def.posture, armPose: def.armPose, duration: 2 });
}

/* ── Late-bound: models of other players, UI ─────────────────── */
let modelOf = () => null;     // agentId → person model (local or remote)
let localId = () => null;
let _UI = null;
let onLinkChange = () => {};  // (link|null) => void (shows/hides "Buông tay")
export function setDuoDeps({ model, me, UI, linkChanged }) {
  if (model) modelOf = model;
  if (me) localId = me;
  if (UI) _UI = UI;
  if (linkChanged) onLinkChange = linkChanged;
}

/** 'train_lead' when the local player heads a train with room, true when busy otherwise. */
export function localBusy() {
  const link = app.link;
  if (link && link.role === 'lead' && link.kind === 'train' && link.size < KINDS.train.maxLen) return 'train_lead';
  return !!link || (app.player && app.player._duoUntil > performance.now());
}

function release() {
  Network.send(MSG.INTERACT_END, {});
}

const POSE_FOR = {
  hold_hand: { lead: { act: 'hold_hand' }, follow: { act: 'hold_hand_follow' } },
  train: { lead: { act: 'train_lead' }, follow: { act: 'train' } },
  piggyback: { lead: { posture: 'carry_back', act: 'carry_back' }, follow: { posture: 'carried', act: 'carried' } },
};

function nameOf(id) {
  const m = modelOf(id);
  return (m && m.name) || tt('play.ban2');
}

/**
 * One beat for both: the jump, dance and bow poses swing on `t + a.ph`, and `ph` is a random
 * offset per character (so a crowd does not move in lockstep). For the greeting the two
 * models on this screen share a phase, then get their own back.
 */
function sharePhase(ids, sec) {
  for (const id of ids) {
    const m = modelOf(id);
    if (!m) continue;
    if (m._phOwn === undefined) m._phOwn = m.ph || 0;
    m.ph = 0;
    clearTimeout(m._phTimer);
    m._phTimer = setTimeout(() => { m.ph = m._phOwn; m._phOwn = undefined; }, sec * 1000 + 500);
  }
}

/**
 * The other player's pose is the server's and ends there after `sec`, but the clear only
 * reaches this screen a tick and a trip later. Drop it here at the same moment our own
 * animation ends; the server does not send it again (the agent is not dirty).
 */
const endTimers = new Map(); // agentId → timer
let ownEndTimer = 0;
function endOtherPoseAt(ids, sec) {
  for (const id of ids) {
    clearTimeout(endTimers.get(id));
    endTimers.set(id, setTimeout(() => {
      endTimers.delete(id);
      const m = modelOf(id);
      if (!m || m === app.player) return;
      if (m.act && m.act.startsWith('duo_')) m.act = null;
      if (m.posture === 'jump' || m.posture === 'dance' || m.posture === 'bow') m.posture = null;
    }, sec * 1000));
  }
}

Network.on('onInteractStart', (d) => {
  const def = KINDS[d.kind];
  if (!def) return;
  const me = localId();
  const ids = d.members || [d.a, d.b];
  // The icon pops over the pair for everyone around
  for (const id of [d.a, d.b]) {
    const m = modelOf(id);
    if (m && _UI) _UI.say(m, def.icon, def.sec || 2);
  }
  if (!def.long) {
    sharePhase([d.a, d.b], def.sec || 2);
    endOtherPoseAt([d.a, d.b].filter(id => id !== me), def.sec || 2);
  }
  if (!ids.includes(me) || !app.player) return;

  if (def.long) {
    const lead = d.lead || d.a;
    const role = me === lead ? 'lead' : 'follow';
    const pose = POSE_FOR[d.kind][role];
    const partner = role === 'lead' ? nameOf(ids[ids.length - 1]) : nameOf(lead);
    app.link = {
      kind: d.kind, role, lead, size: ids.length, holdT: 0,
      posture: pose.posture || null, act: pose.act || null,
      speedMult: role === 'lead' && def.speedMult ? def.speedMult : 1,
      // For the link bar: who with, when it began (a growing train keeps its first start), the time limit
      partner, startedAt: app.link && app.link.kind === d.kind ? app.link.startedAt : performance.now(), maxSec: def.maxSec || 0,
      release,
    };
    if (app.player.busy) Player.endBusyOf && Player.endBusyOf(app.player);
    onLinkChange(app.link);
    return;
  }

  // One-shot: face each other at the meeting point and play the same animation
  const p = app.player.g.position;
  const isA = me === d.a;
  const h = isA ? d.heading : d.heading + Math.PI;
  const fx = Math.cos(d.heading), fz = -Math.sin(d.heading);
  const gap = d.kind === 'hug' ? 0.32 : 0.48;
  p.x = d.x + (isA ? -fx : fx) * gap;
  p.z = d.z + (isA ? -fz : fz) * gap;
  app.player.heading = h;
  app.player.g.rotation.y = h;
  const id = d.kind === 'dance' ? `duo_dance${d.seed % DANCES.length}` : `duo_${d.kind}`;
  const action = Registry.actions.get(id);
  if (action) {
    Player.endBusyOf(app.player);
    // `sec` is wall-clock: the server holds the pose that long and the partner's model is
    // cleared on this screen then. A busy timer counts game seconds (SIM_SPEED × real, and
    // slower when frames are dropped), so the wall clock ends our own pose and the busy
    // duration is only a fallback.
    action.duration = def.sec * SIM_SPEED * 2;
    Player.startAction(app.player, action);
    clearTimeout(ownEndTimer);
    ownEndTimer = setTimeout(() => {
      const b = app.player && app.player.busy;
      if (b && b.act === action.act) Player.endBusyOf(app.player);
    }, def.sec * 1000);
  }
  app.player._duoUntil = performance.now() + def.sec * 1000;
  if (d.kind === 'photo') startDuoPhoto({ models: [d.a, d.b].map(modelOf), names: [d.a, d.b].map(nameOf), UI: _UI, axis: d.heading });
});

Network.on('onInteractEnd', (d) => {
  const me = localId();
  if (!app.link || !(d.members || [d.a, d.b]).includes(me)) return;
  const def = KINDS[app.link.kind];
  const wasLead = app.link.role === 'lead';
  // A follower stands where the server last put them. Socket events run even while the tab
  // draws nothing (hidden, minimised); without this the first input after letting go would
  // send the spot where the link began and drag them back there for everyone.
  const spot = !wasLead && d.spots && d.spots[me];
  if (spot && app.player) {
    const p = app.player.g.position;
    if (Math.hypot(spot.x - p.x, spot.z - p.z) > 0.75) { // a small gap is only lag: no pop
      p.x = spot.x; p.z = spot.z;
      if (typeof spot.h === 'number') { app.player.heading = spot.h; app.player.g.rotation.y = spot.h; }
    }
  }
  app.link = null;
  if (app.player) { app.player.posture = null; app.player.act = null; }
  onLinkChange(null);
  if (!_UI || !def) return;
  const why = { released: tt('play.daBuongTay'), distance: tt('play.matKetNoiVoi'), left: tt('play.nguoiKiaDaRoi'), timeout: tt('play.moiLungQuaCho'), busy: tt('play.daBuongTay') };
  _UI.toast(`${def.icon} ${why[d.reason] || tt('play.daKetThuc')}${wasLead && d.reason === 'timeout' ? '' : ''}`);
});

/** Leaving the room drops whatever link was on. */
export function resetDuo() {
  resetDuoPhoto();
  app.link = null;
  onLinkChange(null);
}
