/**
 * The live view's film director (pure: no THREE, no DOM, no game state; tested in __tests__/live-director.test.js).
 * docs/nana-live/camera-film-research.md §7 turned into code: it watches what Nana does each tick and decides which
 * shot (./shots.js) is on screen, where the camera stands, and when and how it changes.
 *
 *   const d = createDirector({ seed, sight, aspect });
 *   d.hint({ mood: 'calm'|'happy'|'emotional', focus: personId|null })   ← the brain (soft: used at the next cut)
 *   d.event({ kind: 'chat'|'guest', priority: 1|2|3, focus })            ← a surprise (a chat line, a guest arriving)
 *   const out = d.tick(state, dt) → { shot, pose: { pos, target, fov }, curtain, transition, cut, entry }
 *
 * `state` each tick: { nana: { x, y, z, heading, height, act, moving, talking }, people: [{ id, x, y, z, heading,
 * height, talking }], place, indoor, room: [x1, z1, x2, z2] | null, openAz, day, phase }.
 * `sight(from, to)` → true when the drawn scene hides `to` from `from` (the game's back-camera solid grid); none = clear.
 *
 * The rules (each logged with its reason in `d.log`):
 *   - straight cuts: a new shot puts the camera at its place at once (no glide); within a shot only a slow pan, a slow
 *     push-in, or a walk followed (FOLLOW);
 *   - a cut only at a cut point (an act starts or ends, she starts or stops walking, a line of speech ends, a guest comes
 *     or goes) and only once the shot has held its own target (between hold min and max: a seeded pick); a cut point
 *     that the current shot no longer fits (FOLLOW once she stopped, a close-up once she walks off) needs the min only;
 *     no cut point by hold max + 5 s: cut anyway;
 *   - cut on action: the cut comes 0.3 s into the move that made the point;
 *   - never while she (or the one she talks to) speaks, nor in the 1.5 s after a line starts; never two cuts within 4 s;
 *     never the same shot twice in a row; the size ladder moves at most two steps;
 *   - 30°: two shots in a row on the same subject at the same size step stand at least 30° apart;
 *   - 180°: with a guest, the first shot picks a side of the line between them and every shot keeps it until the guest goes;
 *   - a place or time-of-day change dips through dark (1.5–2.5 s, the cut in the middle); a new day goes to black;
 *   - a surprise waits for a cut point at most 8 s, then a short shot (4–5 s) goes in, and the cut after it comes back
 *     to the shot it left, from another angle (a fresh pick if the scene moved on); at most one such cut per 10 s
 *     (events in between merge);
 *   - a candidate camera that the scene or a person hides her from is refused, and a shot that gets hidden (she walks
 *     behind the cabin) is a cut point like an empty frame (after 1 s); inside (the dollhouse: roof lifted,
 *     near walls sunk) the camera looks down and stands on the open side or inside the room;
 *   - every choice among options uses the seeded generator: the same seed and the same input give the same film.
 */
import { SHOTS, IDIOMS, MOODS, RULES, deg } from './shots.js';
import { wrap, facingAz, azOf, angleDeg, lineSide, project, poseFor, otsPose, aimAt, focusOf, blockedShare, foreground } from './frame.js';

/** A seeded generator (mulberry32): 0..1. */
export function seeded(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOG_MAX = 200;
const copy = p => ({ x: p.x, y: p.y, z: p.z });
const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
const easeK = (rate, dt) => 1 - Math.exp(-rate * dt);
const r2 = v => Math.round(v * 100) / 100;

/** Which kind of scene a state is (IDIOMS key). */
export function sceneOf(st, guest, focus) {
  if (st.nana.moving) return 'walk';
  if (guest && (st.nana.talking || guest.talking || focus === guest.id || guest.d <= RULES.talkM)) return 'talk';
  if (st.nana.act) return 'task';
  return 'idle';
}

/** @param {{ seed?: number, sight?: Function|null, aspect?: number, shots?: object, rules?: object }} [o] */
export function createDirector(o = {}) {
  const S = o.shots || SHOTS, R = { ...RULES, ...(o.rules || {}) };
  let rnd = seeded(o.seed == null ? 1 : o.seed);
  let sight = o.sight || null, aspect = o.aspect || 16 / 9;
  let T = 0, mood = 'calm', focus = null, locked = false, forced = null;
  let cur = null, lastCutT = -Infinity, lastEventCutT = -Infinity, lastEventPri = 0, retryAt = 0;
  let prev = null, guest = null, line = null, lastSpeaker = null, speechAt = -Infinity;
  let points = [], events = [], wantTrans = null, trans = null, lastTransEnd = -Infinity, noAngleLogged = false;
  const seen = new Map(); // person id → last time within arriveM (a guest arriving is a surprise once per visit)
  const autoGuest = o.autoGuest !== false;
  let api = null;
  const hist = [], log = [];
  const stats = { cuts: 0, fades: 0, blacks: 0, events: 0, merged: 0, eventMaxWait: 0, minGap: Infinity, cutsTalking: 0, earlyCuts: 0, byType: {}, lengths: [] };

  const people = st => st.people || [];
  const personById = (st, id) => (id === 'nana' ? st.nana : people(st).find(p => p.id === id) || null);
  const nanaAsPerson = st => ({ ...st.nana, id: 'nana' });

  /** The guest of the scene: the nearest person within guestM (kept while within guestKeepM). */
  function findGuest(st) {
    const n = st.nana;
    let best = null, bd = Infinity;
    for (const p of people(st)) {
      const d = Math.hypot(p.x - n.x, p.z - n.z), keep = guest && p.id === guest.id;
      if (d <= (keep ? R.guestKeepM : R.guestM) && d < bd - (keep ? 0 : 0.5)) { best = p; bd = d; }
    }
    return best ? { ...best, d: bd } : null;
  }

  function entry(e) {
    const row = { t: r2(T), ...e };
    log.push(row);
    if (log.length > LOG_MAX) log.shift();
    return row;
  }
  function point(reason, at, extra = {}) { points.push({ reason, at, ...extra }); }

  /** Candidate poses of shot `type` (best first), or []. */
  function candidates(type, st, sc, opt = {}) {
    const spec = S[type], n = st.nana, out = [];
    if (!spec) return out;
    const inside = !!st.indoor;
    const base = { aspect, floor: R.camFloor, pitchMin: inside ? (R.indoorPitch[type] != null ? R.indoorPitch[type] : R.indoorPitch.other) : undefined };
    const g = guest;
    const lineOf = g ? { a: n, b: g } : null;
    const why = opt.why || null, no = r => { if (why) why.push(r); };
    const tryPose = (pose, subjId, extra = {}) => {
      const subj = personById(st, subjId) || n;
      // the 180° line: with a guest, stay on the side taken (a camera on the line itself is no side)
      if (lineOf && !extra.ots) {
        const s = lineSide(n, g, pose.pos);
        if (Math.abs(s) < R.lineMinM) return no('on the line');
        if (line && Math.sign(s) !== line.side) return no('180°');
      }
      // inside: on the open side of the dollhouse, or inside the room
      if (inside) {
        const inRoom = st.room && pose.pos.x > st.room[0] + R.roomInset && pose.pos.x < st.room[2] - R.roomInset && pose.pos.z > st.room[1] + R.roomInset && pose.pos.z < st.room[3] - R.roomInset;
        const open = st.openAz == null || angleDeg(azOf(subj, pose.pos), st.openAz) <= R.openSpan;
        if (!inRoom && !open) return no('closed side of the house');
      }
      // the 30° rule: same subject, same size step → at least 30° round her
      let turn = 180;
      if (cur) {
        turn = angleDeg(azOf(subj, pose.pos), azOf(subj, cur.pose.pos)); // the camera's turn round this subject
        const sameSubject = cur.subject === subjId, sameStep = Math.abs(spec.size - S[cur.type].size) < 1;
        if (sameSubject && sameStep && turn < R.angleMin) return no('30°');
      }
      // hidden? (indoors the near walls are sunk and the roof is off: nothing of the house stands between)
      const blocked = blockedShare(pose.pos, subj, inside ? null : sight, people(st).concat(subjId === 'nana' ? [] : [nanaAsPerson(st)]), [subjId, ...(extra.skip || [])]);
      if (blocked > (spec.size >= 2 ? R.blockMaxNear : R.blockMax)) return no(`hidden ${Math.round(blocked * 100)}%`);
      // the near edge of the picture: a trunk or a bush right before the lens (not for the shoulder of an over-the-shoulder)
      const fg = extra.ots ? 0 : foreground(pose, sight, Math.min(R.fgReach, 0.5 * Math.hypot(pose.pos.x - subj.x, pose.pos.z - subj.z)), aspect);
      if (fg >= R.fgMax) return no(`foreground ${Math.round(fg * 100)}%`);
      out.push({ type, pose, subject: subjId, onto: extra.onto || null, side: extra.side || 0, score: (turn >= R.angleMin ? 1 : 0) - blocked * 3 - fg * 2.5 + rnd() * 0.6 });
    };
    if (type === 'OTS') {
      if (!g) return out;
      const far = opt.onto || (lastSpeaker === 'nana' ? g.id : 'nana'); // show the one who did not speak last (the next to speak)
      const sides = line ? [line.side] : (rnd() < 0.5 ? [1, -1] : [-1, 1]);
      const both = [far, far === 'nana' ? g.id : 'nana'];
      const ontos = cur && cur.type === 'OTS' ? both.filter(id => id !== cur.subject) : both; // a reverse shot turns to the other one
      for (const ontoId of ontos) for (const side of sides) {
        const farP = personById(st, ontoId), nearP = ontoId === 'nana' ? g : n;
        tryPose(otsPose(spec, nearP, farP, side, { a: n, b: g }, { aspect }), ontoId, { ots: true, onto: ontoId, side, skip: [nearP.id || 'nana'] });
      }
    } else if (type === 'EST' && inside && st.room) {
      // the dollhouse: the whole room from its open corner, looking down
      const [x1, z1, x2, z2] = st.room, r = Math.hypot(x2 - x1, z2 - z1) / 2;
      const c = { x: (x1 + x2) / 2, y: n.y + 0.7, z: (z1 + z2) / 2 }, dist = r / Math.tan(deg(spec.fov) / 2) * 1.05;
      const az0 = st.openAz == null ? Math.PI / 4 : st.openAz;
      for (const da of [0, 12, -12, 24, -24, 36, -36]) tryPose(poseFor({ ...spec, pitch: R.indoorPitch.EST }, n, az0 + deg(da), { ...base, focus: c, dist, sx: 0 }), 'nana');
    } else {
      // the subject: Nana; in a talk scene a single may be of the guest (the one about to speak / the brain's focus)
      let subjId = 'nana';
      if (g && sc === 'talk' && (type === 'MED' || type === 'CLOSE') && (focus === g.id || (g.talking && !n.talking)) && !(cur && cur.subject === g.id && cur.type === type)) subjId = g.id;
      if (opt.subject) subjId = opt.subject;
      const subj = personById(st, subjId) || n;
      const fa = facingAz(subj.heading || 0);
      const yaws = spec.yaw.flatMap(y => (rnd() < 0.5 ? [y, -y] : [-y, y]));
      for (const y of yaws) tryPose(poseFor(spec, subj, fa + deg(y), base), subjId);
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  /** The weights of the next shot for this scene (0 = not allowed). */
  function weights(st, sc) {
    const M = MOODS[mood] || MOODS.calm, w = {};
    for (const id of Object.keys(S)) {
      let v = (IDIOMS[sc] || IDIOMS.idle)[id] || 0;
      v *= M.w[id] == null ? 1 : M.w[id];
      if (cur && id === cur.type && !(id === 'OTS' && guest)) v = 0;         // never the same shot twice in a row (but shot / reverse shot)
      if (cur && Math.abs(S[id].size - S[cur.type].size) > R.maxStep) v = 0; // no EST straight to CLOSE
      if (id === 'OTS' && !guest) v = 0;
      if (st.indoor && id === 'FOLLOW') v = 0;                                 // a room is small for a walk (and its walls sink only once she is in)
      const n = hist.slice(-3).filter(h => h === id).length;
      if (!(id === 'OTS' && sc === 'talk')) v /= 1 + 1.2 * n; // (shot / reverse shot repeats on purpose)
      if (focus && guest && focus === guest.id && (id === 'OTS' || id === 'CLOSE')) v *= 1.4;
      w[id] = v;
    }
    return w;
  }

  /** Choose the next shot: weighted among the best three, then the next best while none has a clean angle. */
  function choose(st, sc, want = null, opt = {}) {
    if (want) { const c = candidates(want, st, sc, opt); return c.length ? c[0] : null; }
    const w = weights(st, sc), order = Object.keys(w).filter(k => w[k] > 0).sort((a, b) => w[b] - w[a]);
    const top = order.slice(0, 3), sum = top.reduce((s, k) => s + w[k], 0);
    let k = rnd() * sum, first = top[0];
    for (const id of top) { if ((k -= w[id]) < 0) { first = id; break; } }
    for (const id of [first, ...order.filter(x => x !== first)]) {
      const c = candidates(id, st, sc, opt);
      if (c.length) return c[0];
    }
    return null;
  }

  /** Put the camera on `c` now (a straight cut), with its hold. */
  function place(c, st, reason, kind = 'cut', extra = {}) {
    const spec = S[c.type], M = MOODS[mood] || MOODS.calm;
    const subj = personById(st, c.subject) || st.nana;
    const short = !!extra.short;
    // a talk: shot / reverse shot at the pace of the lines (every shot but the establishing one holds talkHold)
    const talkScene = !!guest && !!guest.talkScene && c.type !== 'EST';
    const [mn, mx] = short ? R.shortHold : talkScene ? R.talkHold : spec.hold;
    const was = cur;
    const turn = was ? Math.round(angleDeg(azOf(subj, c.pose.pos), azOf(subj, was.pose.pos))) : null;
    if (was) {
      stats.lengths.push(T - was.at);
      if (T - lastCutT < stats.minGap) stats.minGap = T - lastCutT;
      // a cut before the min hold: only an event, a place / day change, an empty frame or the lab's force may do it
      if (T - was.at < was.holdMin - 1e-6 && kind === 'cut' && !/^(event:|exit-frame|hidden|place:|force)/.test(reason)) stats.earlyCuts++;
    }
    if ((st.nana.talking || (guest && guest.talking)) && reason !== 'start' && reason !== 'force') stats.cutsTalking++;
    stats.cuts++;
    stats.byType[c.type] = (stats.byType[c.type] || 0) + 1;
    cur = {
      type: c.type, subject: c.subject, onto: c.onto, at: T, short, back: extra.back || null,
      holdMin: mn, holdMax: mx, holdTarget: short ? mn + rnd() * (mx - mn) : Math.min(mx, (mn + rnd() * (mx - mn)) * M.hold),
      pose: { pos: copy(c.pose.pos), target: copy(c.pose.target), fov: c.pose.fov }, pose0: c.pose,
      subjectPos: copy(subj), faceAz: facingAz(subj.heading || 0), trackOff: wrap(c.pose.az - facingAz(subj.heading || 0)), exitT: 0, hiddenT: 0, lookAt: T + 0.5,
    };
    if (cur.holdTarget < mn) cur.holdTarget = mn;
    lastCutT = T; noAngleLogged = false;
    hist.push(c.type); if (hist.length > 6) hist.shift();
    if (guest && !line && c.type !== 'OTS') { const s = lineSide(st.nana, guest, c.pose.pos); if (Math.abs(s) >= R.lineMinM) line = { id: guest.id, side: Math.sign(s) }; }
    if (guest && !line && c.type === 'OTS' && c.side) line = { id: guest.id, side: c.side };
    points = [];
    return entry({ from: was ? was.type : null, to: c.type, subject: c.subject, reason, transition: kind, turn, side: line ? line.side : 0, ...(extra.log || {}) });
  }

  /** Keep the current shot's camera moving as its shot moves (pan, push, track). */
  function move(st, dt) {
    if (!cur) return;
    const spec = S[cur.type], subj = personById(st, cur.subject) || st.nana;
    if (cur.type === 'EST' && st.indoor) return; // the dollhouse frame stays on the room
    const held = T - cur.at;
    if (spec.move === 'pan') {
      const want = aimAt(cur.pose.pos, focusOf(spec, subj), cur.pose0.sx, cur.pose0.sy, spec.fov, aspect);
      cur.pose.target = lerp3(cur.pose.target, want, easeK(1.2, dt));
    } else if (spec.move === 'push') {
      const k = Math.min(1, held / Math.max(1, cur.holdTarget)) * (spec.push || 0), f = cur.pose0.focus;
      cur.pose.pos = lerp3(cur.pose0.pos, f, k);
      cur.pose.target = aimAt(cur.pose.pos, f, cur.pose0.sx, cur.pose0.sy, spec.fov, aspect);
    } else if (spec.move === 'track') {
      cur.faceAz += wrap(facingAz(subj.heading || 0) - cur.faceAz) * easeK(1.1, dt);
      const p = poseFor(spec, subj, cur.faceAz + cur.trackOff, { aspect, floor: R.camFloor, sx: 0 });
      const k = easeK(1 / (spec.lag || 0.5), dt);
      cur.pose.pos = lerp3(cur.pose.pos, p.pos, k);
      cur.pose.target = lerp3(cur.pose.target, p.target, k);
    }
  }

  /** Start the shot of a fade or black's middle (the new place / time / day opens wide). */
  function openingShot(st, sc) {
    const est = !cur || cur.type !== 'EST' || trans; // (across a fade the same size is a new scene; a plain cut changes it)
    return (est && choose(st, sc, 'EST')) || choose(st, sc, 'WIDE') || choose(st, sc, sc === 'walk' && !st.indoor ? 'FOLLOW' : 'MED') || choose(st, sc);
  }

  function tick(st, dt = 0) {
    T += Math.max(0, dt);
    const n = st.nana;
    const g = findGuest(st);
    const guestChanged = (g ? g.id : null) !== (guest ? guest.id : null);
    guest = g;
    if (guestChanged) line = null;
    const sc = sceneOf(st, guest, focus);
    if (guest) guest.talkScene = sc === 'talk';
    const talking = !!(n.talking || (guest && guest.talking));
    let cutNow = false, row = null;

    // what changed since the last tick: cut points, place / time / day changes
    if (prev) {
      if (n.act !== prev.act) {
        if (n.act) point(`act-start:${n.act}`, T + R.cutDelay, { strong: !!prev.act });
        else point(`act-end:${prev.act}`, T + R.cutDelay);
      }
      if (n.moving !== prev.moving) point(n.moving ? 'move-start' : 'move-stop', T + (n.moving ? R.cutDelay : 0));
      if (n.talking && !prev.talking) { speechAt = T; lastSpeaker = 'nana'; }
      if (!n.talking && prev.talking) point('line-end', T + 0.2);
      const gt = !!(guest && guest.talking);
      if (gt && !prev.guestTalking) { speechAt = T; lastSpeaker = guest.id; }
      if (!gt && prev.guestTalking && !guestChanged) point('line-end', T + 0.2);
      if (guestChanged) point(guest ? 'guest-in' : 'guest-out', T, { strong: true });
      // a place / time change during a fade's dark half is the fade's own (its middle cut opens on the new scene); one
      // that comes right after a fade is no second fade: a place change is then a cut point, a time change nothing
      const inDark = trans && !trans.cut, justFaded = T - lastTransEnd < R.fadeGap;
      if (st.day !== prev.day) wantTrans = inDark && trans.kind === 'black' ? null : { kind: 'black', reason: 'day' };
      else if (st.place !== prev.place && !(wantTrans && wantTrans.kind === 'black')) {
        if (inDark) { /* absorbed */ } else if (justFaded || trans) point(`place:${st.place}`, T + R.openSec, { strong: true, exit: true, keep: true }); // (once the dollhouse has opened)
        else wantTrans = { kind: 'fade', reason: `place:${st.place}` };
      } else if (st.phase !== prev.phase && !wantTrans && !inDark && !justFaded && !trans) wantTrans = { kind: 'fade', reason: `phase:${st.phase}` };
    }
    // a person coming into her home (within arriveM, not seen for arriveForget s): a surprise, shown at the next cut point
    if (autoGuest) for (const p of people(st)) {
      if (Math.hypot(p.x - n.x, p.z - n.z) > R.arriveM) continue;
      const last = seen.get(p.id);
      if (prev && (last === undefined || T - last > R.arriveForget)) api.event({ kind: 'guest', focus: p.id });
      seen.set(p.id, T);
    }
    prev = { act: n.act || null, moving: !!n.moving, talking: !!n.talking, guestTalking: !!(guest && guest.talking), place: st.place, phase: st.phase, day: st.day };

    // the first shot
    if (!cur) {
      const c = openingShot(st, sc);
      if (c) { row = place(c, st, 'start'); cutNow = true; }
      return output(row, cutNow);
    }

    // a fade or black in progress: the cut in its middle
    if (trans) {
      const k = T - trans.t0;
      if (!trans.cut && k >= trans.mid) {
        trans.cut = true;
        const c = openingShot(st, sc);
        if (c) { row = place(c, st, trans.reason, trans.kind, { log: { dur: r2(trans.end) } }); cutNow = true; }
      }
      if (k >= trans.end) { trans = null; lastTransEnd = T; }
      move(st, dt);
      return output(row, cutNow);
    }
    const gapOK = T - lastCutT >= R.minGap;
    const quiet = !talking && T - speechAt >= R.speechGuard;
    if (wantTrans && gapOK && !talking) {
      const M = MOODS[mood] || MOODS.calm;
      if (wantTrans.kind === 'black') { const b = R.black; trans = { ...wantTrans, t0: T, mid: b.out + b.hold / 2, end: b.out + b.hold + b.in, outEnd: b.out, inStart: b.out + b.hold }; stats.blacks++; }
      else { const dur = Math.max(R.fade[0], Math.min(R.fade[1], M.fade)); trans = { ...wantTrans, t0: T, mid: dur / 2, end: dur, outEnd: dur / 2, inStart: dur / 2 }; stats.fades++; }
      wantTrans = null; events = []; points = [];
      move(st, dt);
      return output(null, false);
    }

    // the lab's "show me this shot": a cut now, whatever the rules say
    if (forced) {
      const c = choose(st, sc, forced);
      if (c) { row = place(c, st, 'force'); cutNow = true; }
      else row = entry({ from: cur.type, to: forced, reason: 'force: no clean angle', transition: 'none' });
      forced = null;
      move(st, dt);
      return output(row, cutNow);
    }

    const held = T - cur.at;
    // the subject out of the frame: a cut point (after a second of empty frame)
    const subj = personById(st, cur.subject) || n;
    const scr = project(cur.pose, focusOf(S[cur.type], subj), aspect);
    if (scr.behind || Math.abs(scr.x) > 1.05 || Math.abs(scr.y) > 1.05) cur.exitT += dt; else cur.exitT = 0;
    if (cur.exitT >= R.exitSec && !points.some(p => p.exit)) point('exit-frame', T, { exit: true, strong: true });
    // something came between the lens and her (she walked behind the cabin, a guest stepped in): like an empty frame
    if (T >= cur.lookAt) {
      cur.lookAt = T + 0.5;
      const hid = blockedShare(cur.pose.pos, subj, st.indoor ? null : sight, people(st).concat(cur.subject === 'nana' ? [] : [nanaAsPerson(st)]), [cur.subject, cur.type === 'OTS' ? (cur.subject === 'nana' ? (guest && guest.id) : 'nana') : '']);
      cur.hiddenT = hid > R.hiddenShare ? cur.hiddenT + 0.5 : 0;
      if (cur.hiddenT >= R.hiddenSec && !points.some(p => p.exit)) point('hidden', T, { exit: true, strong: true });
    }
    points = points.filter(p => p.keep || T - p.at <= R.pointLife || p.at > T);
    const ready = points.find(p => p.at <= T) || null;

    if (!locked && quiet && gapOK && T >= retryAt) {
      // 1. the short shot an event put in ends: back to the shot it left, from another angle
      if (cur.short && held >= cur.holdTarget) {
        const back = cur.back;
        const c = (back && back.scene === sc && IDIOMS[sc][back.type] > 0 && choose(st, sc, back.type)) || choose(st, sc); // the scene moved on meanwhile: a fresh pick
        if (c) { row = place(c, st, 'insert-end'); cutNow = true; }
        else retryAt = T + R.retry;
      }
      // 2. a surprise: at the next cut point, or after eventWait at the latest
      if (!cutNow && events.length && !cur.short) {
        const ev = events[0], waited = T - ev.at;
        const take = (ready && held >= Math.min(cur.holdMin, R.minGap)) || waited >= R.eventWait || (ev.priority >= 3 && held >= cur.holdMin);
        if (take) {
          const c = eventShot(ev, st, sc);
          if (c) {
            row = place(c, st, `event:${ev.kind}`, 'cut', { short: true, back: { type: cur.type, scene: sc }, log: { wait: r2(waited), at: ready && waited < R.eventWait ? ready.reason : 'deadline' } });
            cutNow = true; stats.events++; stats.eventMaxWait = Math.max(stats.eventMaxWait, waited);
            lastEventCutT = T; lastEventPri = ev.priority; events.shift();
          } else retryAt = T + R.retry;
        }
      }
      // 3. the usual cut: a cut point once the shot has held long enough; or held far too long
      if (!cutNow && !cur.short) {
        const fits = (IDIOMS[sc][cur.type] || 0) > 0 && !(cur.type === 'OTS' && !guest) && !(cur.subject !== 'nana' && !personById(st, cur.subject));
        const need = ready ? (ready.exit ? 0 : (ready.strong || !fits) ? cur.holdMin : cur.holdTarget) : Infinity;
        let reason = null;
        if (ready && held >= need) reason = ready.reason;
        else if (held >= cur.holdMax + R.pastMax) reason = 'hold-max';
        else if (!fits && held >= cur.holdMax) reason = `no-fit:${sc}`;
        if (reason) {
          const c = /^place:/.test(reason) ? openingShot(st, sc) : choose(st, sc); // a new place opens wide
          if (c) { row = place(c, st, reason); cutNow = true; }
          else { retryAt = T + R.retry; if (!noAngleLogged) row = entry({ from: cur.type, to: cur.type, subject: cur.subject, reason: `hold: no clean angle (${reason})`, transition: 'none' }); noAngleLogged = true; }
        }
      }
    }
    move(st, dt);
    return output(row, cutNow);
  }

  /** The short shot of an event: the guest who arrives (a single of them), or her face reading a chat line (her hands if busy). */
  function eventShot(ev, st, sc) {
    if (ev.kind === 'guest') {
      const who = (ev.focus && personById(st, ev.focus)) || guest || null;
      if (who && who !== st.nana) return choose(st, sc, 'WIDE', { subject: who.id }) || choose(st, sc, 'MED', { subject: who.id });
    }
    const order = st.nana.act && !st.nana.moving ? ['CLOSE', 'INSERT', 'MED'] : st.nana.moving ? ['WIDE', 'MED'] : ['CLOSE', 'MED', 'INSERT'];
    for (const t of order) { if (cur && t === cur.type) continue; const c = choose(st, sc, t); if (c) return c; }
    return null;
  }

  function curtainAt() {
    if (!trans) return 0;
    const k = T - trans.t0;
    if (k <= trans.outEnd) return Math.min(1, k / Math.max(1e-6, trans.outEnd));
    if (k <= trans.inStart) return 1;
    return Math.max(0, 1 - (k - trans.inStart) / Math.max(1e-6, trans.end - trans.inStart));
  }
  function output(row, cut) {
    return {
      t: T,
      shot: cur ? { type: cur.type, subject: cur.subject, short: cur.short, held: T - cur.at, holdMin: cur.holdMin, holdTarget: cur.holdTarget } : null,
      pose: cur ? { pos: copy(cur.pose.pos), target: copy(cur.pose.target), fov: cur.pose.fov } : null,
      curtain: curtainAt(),
      transition: trans ? { kind: trans.kind, reason: trans.reason, t: T - trans.t0, end: trans.end } : null,
      cut, entry: row,
    };
  }

  api = {
    tick,
    /** The brain's hint: a mood ('calm' | 'happy' | 'emotional') and a person to favour (an id, or null). Soft: read at the next cut. */
    hint(h = {}) {
      if (h.mood && MOODS[h.mood]) mood = h.mood;
      if (h.focus !== undefined) focus = h.focus == null ? null : String(h.focus);
      return { mood, focus };
    },
    /** A surprise: { kind: 'chat'|'guest', priority 1..3 (1 = no cut: the subtitle is enough), focus? }. */
    event(e = {}) {
      const pri = Math.max(1, Math.min(3, e.priority || 2));
      if (pri <= 1) { entry({ from: cur && cur.type, to: cur && cur.type, reason: `event:${e.kind || 'chat'} (no cut)`, transition: 'none' }); return false; }
      if (T - lastEventCutT < R.eventEvery && pri <= lastEventPri) { stats.merged++; entry({ from: cur && cur.type, to: cur && cur.type, reason: `event:${e.kind || 'chat'} merged`, transition: 'none' }); return false; }
      if (events.length) { // one waits already: the most important one stays, keeping its own clock
        stats.merged++;
        if (pri > events[0].priority) events[0] = { ...events[0], kind: e.kind || 'chat', priority: pri, focus: e.focus || null };
        return false;
      }
      events.push({ kind: e.kind || 'chat', priority: pri, focus: e.focus == null ? null : String(e.focus), at: T });
      return true;
    },
    /** Why shot `type` has no clean angle in `state` now (the lab): the refusals of each candidate. */
    explain(type, st) { const why = []; const c = candidates(type, st, sceneOf(st, guest, focus), { why }); return { ok: c.length, why }; },
    /** Cut to `type` at the next tick, whatever the rules (the lab's buttons). */
    force(type) { if (S[type]) forced = type; },
    /** No automatic cut while on (fades and forced cuts still happen): to look at one shot. */
    lock(on) { locked = !!on; },
    setSight(fn) { sight = fn || null; },
    setAspect(a) { if (a > 0) aspect = a; },
    get current() { return cur ? { type: cur.type, subject: cur.subject, short: cur.short, at: cur.at, holdMin: cur.holdMin, holdTarget: cur.holdTarget, holdMax: cur.holdMax } : null; },
    get mood() { return mood; },
    get time() { return T; },
    log,
    stats() {
      const L = stats.lengths;
      return { cuts: stats.cuts, fades: stats.fades, blacks: stats.blacks, events: stats.events, merged: stats.merged,
        eventMaxWait: r2(stats.eventMaxWait), minGap: stats.minGap === Infinity ? null : r2(stats.minGap), cutsTalking: stats.cutsTalking, earlyCuts: stats.earlyCuts,
        asl: L.length ? r2(L.reduce((s, v) => s + v, 0) / L.length) : null, byType: { ...stats.byType }, time: r2(T) };
    },
    /** Start again (a new seed: the same input gives the same film again). */
    reset(seed = o.seed == null ? 1 : o.seed) {
      rnd = seeded(seed); T = 0; cur = null; lastCutT = -Infinity; lastEventCutT = -Infinity; lastEventPri = 0; retryAt = 0;
      prev = null; guest = null; line = null; lastTransEnd = -Infinity; noAngleLogged = false; lastSpeaker = null; speechAt = -Infinity; points = []; events = []; wantTrans = null; trans = null; forced = null;
      hist.length = 0; log.length = 0;
      Object.assign(stats, { cuts: 0, fades: 0, blacks: 0, events: 0, merged: 0, eventMaxWait: 0, minGap: Infinity, cutsTalking: 0, earlyCuts: 0, byType: {}, lengths: [] });
      seen.clear();
    },
  };
  return api;
}
