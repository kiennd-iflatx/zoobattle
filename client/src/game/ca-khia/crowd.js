/**
 * The people round a Cà khịa fight act like people (luat §1, owner 19-12): before, the one who picks the fight points and taunts in
 * a bubble, the other turns and starts; during, both owners stand at the edge like coaches (fist pumps and hops, a shout every few
 * seconds, hands over the face when their beast takes a big hit), the helpers pump along; watchers standing near face the fight and
 * clap; after, the winner dances and brags, the loser facepalms and grumbles. Everyone sees the same: every moment and line comes
 * from the fight's seed and script (the script's big blows are the ones every screen plays). Only the bots' walking (up to the
 * target, the ring of watchers, leaving) is the server's (server/src/ca-khia/arena.js).
 * The moves are client-side acts on top of the person's own pose (PersonAI.pose: `overlay` = { act, t } runs beside walking; the arm
 * poses and body moves below are registered here), the facing is set after the poses. A real player's character moves only while
 * it stands still: walking is never taken over.
 *   createCrowd({ modelOf, me }) → { frame(dt, runs, now), clear() }   runs = show.runs() (each { f, stand, drawn })
 */
import { Registry } from '../../engine/registry.js';
import { UI } from '../../ui/hud.js';
import { t } from '../../i18n.js';
import { phaseAt, dueBlows, RUN_MS } from './rules.js';

// the moves (arm swing forward, > 0 up in front; body: y lift, rz lean > 0 back)
Registry.defineArmPose('khia_point', () => [1.55, -0.15]);
Registry.defineArmPose('khia_pump', tt => [2.6 + Math.sin(tt * 10) * 0.4, 0.4]);
Registry.defineActBody('khia_pump', tt => ({ y: Math.abs(Math.sin(tt * 10)) * 0.12 }));
Registry.defineArmPose('khia_cover', () => [2.15, 2.15]);
Registry.defineActBody('khia_cover', tt => ({ rz: 0.14 + Math.sin(tt * 18) * 0.03 }));
Registry.defineArmPose('khia_dance', tt => [2.4 + Math.sin(tt * 8) * 0.6, 2.4 - Math.sin(tt * 8) * 0.6]);
Registry.defineActBody('khia_dance', tt => ({ y: Math.abs(Math.sin(tt * 8)) * 0.22, rz: Math.sin(tt * 4) * 0.12 }));
Registry.defineArmPose('khia_facepalm', () => [2.25, 0.05]);
Registry.defineActBody('khia_facepalm', () => ({ rz: -0.2 }));

const N = { tease: 5, startle: 4, shout: 6, ouch: 5, brag: 5, grumble: 5, watch: 4 };
const SHOUT_MS = 4800, SHOUT_JITTER = 2200, WATCH_M = 7.5, WATCH_MAX = 6, CLAP_MS = [2200, 4200], BUBBLE_GAP_MS = 2500;
const TURN = 6; // rad/s: how fast a person turns to the fight (never a snap)
const headingTo = (dx, dz) => Math.atan2(-dz, dx);
/** The angle after turning from `cur` toward `want` by at most `step` (the short way round). */
export function turnToward(cur, want, step) {
  let d = (want - cur) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= step ? want : cur + Math.sign(d) * step;
}
/** Where the fight is now: the middle of its beasts as drawn (they drift apart as they brawl), else the stand point. */
export function centreOf(R) {
  let x = 0, z = 0, n = 0;
  if (R.beasts) for (const a of R.beasts.keys()) { const p = a && a.g && a.g.position; if (p) { x += p.x; z += p.z; n++; } }
  return n ? { x: x / n, z: z / n } : R.stand;
}
/** A number 0..1 from the fight's seed and a few more (the same on every screen). */
function hash(...n) {
  let x = 2166136261;
  for (const v of n) { x ^= v | 0; x = Math.imul(x, 16777619); x ^= x >>> 13; }
  return ((x >>> 0) % 100003) / 100003;
}
const lineOf = (kind, seed, k) => t(`khia.p_${kind}_${1 + Math.floor(hash(seed, k, kind.length) * N[kind])}`);

export function createCrowd({ modelOf, me }) {
  const heads = new WeakMap(); // model → the heading it is turning (the pose sets its own each frame)
  const runs = new Map(); // fight id → { last, began, ended, saidAt: Map(agent → ms), watchers: [model], lookAt }

  /** Only while it stands (a real player walking is never taken over). */
  const still = m => !!m && !!m.g && (m.vel || 0) < 0.05 && !m.seat && !m.busy && !m.riding && m.state !== 'sit';
  function act(m, a, sec) {
    if (!still(m) || (m.overlay && !m.overlay._khia)) return;
    m.overlay = { act: a, t: sec, _khia: true };
  }
  function say(S, agent, m, text, now, force = false) {
    if (!m || !text || (!force && now - (S.saidAt.get(agent) || -1e9) < BUBBLE_GAP_MS) || (agent === me() && !still(m))) return;
    S.saidAt.set(agent, now);
    UI.say(m, text, 3);
  }
  const sideOf = (f, s) => ({ owner: f.sides[s].a, helpers: f.helpers[s] || [] });

  function frame(dt, list, now) {
    const seen = new Set();
    for (const R of list.values()) {
      if (!R.drawn) continue;
      const f = R.f, ph = phaseAt(f, now);
      if (ph === 'wait' || ph === 'gone') continue;
      seen.add(f.id);
      let S = runs.get(f.id);
      if (!S) { S = { last: now, began: false, ended: false, saidAt: new Map(), watchers: [], lookAt: 0 }; runs.set(f.id, S); }
      const seed = f.seed | 0, from = modelOf(f.sides[0].a), to = modelOf(f.sides[1].a);
      // before: a taunt with a finger, a start (only for a fight seen from its beginning)
      if (!S.began) {
        S.began = true;
        if (now - f.at < RUN_MS + 1500) {
          act(from, 'khia_point', 1.6); say(S, f.sides[0].a, from, lineOf('tease', seed, 1), now, true);
          act(to, 'life_shock', 0.8); say(S, f.sides[1].a, to, lineOf('startle', seed, 2), now + 1, true);
        }
      }
      if (ph === 'blows' || ph === 'cloud' || ph === 'run') {
        // a shout every few seconds from each owner, a pump with it
        for (let s = 0; s < 2; s++) {
          const base = f.at + RUN_MS + 1200 + s * 1700;
          for (let k = Math.max(0, Math.floor((S.last - base) / SHOUT_MS) - 1); ; k++) {
            const at = base + k * SHOUT_MS + Math.floor(hash(seed, s, k) * SHOUT_JITTER);
            if (at > now) break;
            if (at <= S.last) continue;
            const o = sideOf(f, s), m = modelOf(o.owner);
            act(m, 'khia_pump', 1.2); say(S, o.owner, m, lineOf('shout', seed, s * 100 + k), now);
          }
        }
        // the script's big blows: the hitter's side pumps, the hit one's covers its eyes (now and then: "Ối giời ơi!")
        for (const h of dueBlows(f, f.script, S.last, now)) {
          if (!h[4]) continue;
          const hit = sideOf(f, h[1]), got = sideOf(f, 1 - h[1]);
          for (const a of [hit.owner, ...hit.helpers]) act(modelOf(a), 'khia_pump', 0.9);
          for (const a of [got.owner, ...got.helpers]) act(modelOf(a), 'khia_cover', 1.0);
          if (hash(seed, h[0]) < 0.45) say(S, got.owner, modelOf(got.owner), lineOf('ouch', seed, h[0]), now);
        }
      }
      // after: the winner dances and brags, the loser facepalms and grumbles
      if (ph === 'done' && !S.ended) {
        S.ended = true;
        if (f.win === 0 || f.win === 1) {
          const w = sideOf(f, f.win), l = sideOf(f, 1 - f.win);
          for (const a of [w.owner, ...w.helpers]) act(modelOf(a), 'khia_dance', 2.8);
          for (const a of [l.owner, ...l.helpers]) act(modelOf(a), 'khia_facepalm', 2.6);
          say(S, w.owner, modelOf(w.owner), lineOf('brag', seed, 7), now, true);
          say(S, l.owner, modelOf(l.owner), lineOf('grumble', seed, 8), now + 1, true);
        }
      }
      // who watches (twice a second): people standing near who are not in it
      if (now >= S.lookAt) { S.lookAt = now + 500; S.watchers = watchersOf(R); }
      for (const w of S.watchers) {
        const k = Math.floor((now - f.at) / CLAP_MS[1]), at = f.at + k * CLAP_MS[1] + Math.floor(hash(seed, w.id, k) * (CLAP_MS[1] - CLAP_MS[0]));
        if (at > S.last && at <= now && ph !== 'done') {
          act(w.m, hash(seed, w.id, k, 3) < 0.3 ? 'khia_pump' : 'life_cheer', 1.1);
          if (hash(seed, w.id, k, 5) < 0.12) say(S, w.id, w.m, lineOf('watch', seed, w.id + k), now);
        }
      }
      // everybody in it or watching faces the fight while standing (the target faces the one who picked on it at first)
      const early = now - f.at < RUN_MS + 1000, mid = centreOf(R);
      for (let s = 0; s < 2; s++) {
        const o = sideOf(f, s);
        for (const a of [o.owner, ...o.helpers]) {
          const m = modelOf(a);
          const at = early && s === 1 && from ? from.g.position : early && s === 0 && to ? to.g.position : mid;
          face(m, at, dt);
        }
      }
      for (const w of S.watchers) face(w.m, mid, dt);
      S.last = now;
    }
    for (const id of [...runs.keys()]) if (!seen.has(id)) runs.delete(id);
  }
  function face(m, at, dt) {
    if (!still(m) || !at) { if (m) heads.delete(m); return; } // (walking: never turned; it starts from its own heading when it stops)
    const p = m.g.position, dx = at.x - p.x, dz = at.z - p.z;
    if (dx * dx + dz * dz < 0.25) return;
    const h = turnToward(heads.has(m) ? heads.get(m) : m.g.rotation.y, headingTo(dx, dz), TURN * Math.max(0, dt || 0));
    heads.set(m, h);
    m.g.rotation.y = h; // (after the pose: next frame the pose sets its own heading again)
  }
  /** The nearest few people standing near the fight who are not in it. */
  function watchersOf(R) {
    const f = R.f, inIt = new Set([f.sides[0].a, f.sides[1].a, ...f.helpers[0], ...f.helpers[1]]), out = [];
    for (const [id, m] of peopleNear(R.stand)) if (!inIt.has(id) && still(m)) out.push({ id, m, d: Math.hypot(m.g.position.x - R.stand.x, m.g.position.z - R.stand.z) });
    return out.sort((a, b) => a.d - b.d).slice(0, WATCH_MAX);
  }
  function peopleNear(at) {
    const out = [];
    for (const id of agentsNear()) { const m = modelOf(id); if (m && m.g && Math.hypot(m.g.position.x - at.x, m.g.position.z - at.z) < WATCH_M) out.push([id, m]); }
    return out;
  }
  let agentsNear = () => [];
  return {
    frame,
    /** Who may watch: the agent ids of the people here (the host knows them). */
    people(fn) { agentsNear = fn; },
    clear() { runs.clear(); },
  };
}
