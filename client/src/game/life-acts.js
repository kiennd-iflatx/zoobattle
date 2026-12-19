/**
 * Everyday acts of a person at home (NANA-ASSETS §1): what Nana (and anyone) does through a day in the homestead:
 * cooking, stirring, sweeping, watering, feeding the hens, writing the diary, reading, yawning, sulking, hugging a
 * small animal, sitting on the porch, dancing, clapping, hiding the face. Each is an `act` (the server sets it, so
 * everyone sees it; a client overlay can play it too): an arm pose (Registry.defineArmPose: the swing of each arm,
 * 0 hanging, ~1.55 held out in front, ~3 straight up, < 0 behind; [right, left]) and, where the whole body moves,
 * a body move (Registry.defineActBody: y lift in m, rx roll, rz lean > 0 back). Sitting on the porch is a posture
 * too (legs out over the edge), so an action that plays it sets `posture: 'life_sit_porch'` beside the act.
 * Every move is a function of the act's clock only (the same on every screen); `a.ph` staggers people a little.
 *
 *   LIFE_ACTS: the ids, in the order the character lab lists them.
 */
import { Registry } from '../engine/registry.js';
import { onFrame } from './frame-hooks.js';
import { LIFE_ITEMS } from './life-items.js';

const ph = a => (a && a.ph) || 0;
/** 0..1..0 bump that peaks once every `period` s for `width` s (a flick, a toss, a page turn). */
const bump = (t, period, width) => { const u = (t % period) / width; return u < 1 ? Math.sin(u * Math.PI) : 0; };

export const LIFE_ACTS = ['life_cook', 'life_stir', 'life_sweep', 'life_water', 'life_feed_hens', 'life_write', 'life_read',
  'life_yawn', 'life_sulk', 'life_hug_pet', 'life_sit_porch', 'life_dance', 'life_clap', 'life_cover_face'];

// đảo chảo: the pan hand out in front, flipped up every second; the other hand on the counter
Registry.defineArmPose('life_cook', (t, a) => [1.15 + bump(t + ph(a), 1.1, 0.35) * 0.7, 0.85]);
Registry.defineActBody('life_cook', (t, a) => ({ rz: -0.05 - bump(t + ph(a), 1.1, 0.35) * 0.04 }));
// khuấy nồi: a small round stir, the other hand holding the pot's rim, leaning over it
Registry.defineArmPose('life_stir', (t, a) => [1.0 + Math.sin(t * 6 + ph(a)) * 0.22, 0.75]);
Registry.defineActBody('life_stir', (t, a) => ({ rz: -0.1, rx: Math.cos(t * 6 + ph(a)) * 0.03 }));
// quét: both hands low on the handle, swept from side to side with the hips
Registry.defineArmPose('life_sweep', (t, a) => { const s = Math.sin(t * 3.2 + ph(a)); return [0.75 + s * 0.4, 0.55 + s * 0.4]; });
Registry.defineActBody('life_sweep', (t, a) => ({ rz: -0.14, rx: Math.sin(t * 3.2 + ph(a)) * 0.07 }));
// tưới: the can held out and tipped slowly, the other hand at the side
Registry.defineArmPose('life_water', (t, a) => [1.05 + Math.sin(t * 1.6 + ph(a)) * 0.18, 0.25]);
Registry.defineActBody('life_water', () => ({ rz: -0.07 }));
// rắc thóc: the bowl held at the waist, the other hand flicking grain out in an arc
Registry.defineArmPose('life_feed_hens', (t, a) => [0.55 + bump(t + ph(a), 0.9, 0.4) * 1.1, 1.05]);
Registry.defineActBody('life_feed_hens', (t, a) => ({ rz: -0.04, rx: bump(t + ph(a), 0.9, 0.4) * 0.05 }));
// viết sổ: bent over the page, the pen hand scribbling, the other holding the book
Registry.defineArmPose('life_write', (t, a) => [1.0 + Math.sin(t * 14 + ph(a)) * 0.05 + Math.sin(t * 1.3) * 0.06, 0.9]);
Registry.defineActBody('life_write', () => ({ rz: -0.16 }));
// đọc: the book held up in both hands, a page turned every few seconds
Registry.defineArmPose('life_read', (t, a) => [1.2 + bump(t + ph(a), 4.2, 0.6) * 0.35, 1.2]);
Registry.defineActBody('life_read', t => ({ rz: -0.04, rx: Math.sin(t * 0.7) * 0.025 }));
// ngáp: arms up in a long stretch, leaning back, then down again (a yawn every 3.2 s)
const yawn = t => { const u = (t % 3.2) / 3.2; return u < 0.15 ? u / 0.15 : u < 0.6 ? 1 : u < 0.8 ? 1 - (u - 0.6) / 0.2 : 0; };
Registry.defineArmPose('life_yawn', (t, a) => { const k = yawn(t + ph(a)), w = Math.sin(t * 5) * 0.06 * k; return [0.1 + k * 2.75 + w, 0.1 + k * 2.75 - w]; });
Registry.defineActBody('life_yawn', (t, a) => { const k = yawn(t + ph(a)); return { y: k * 0.04, rz: k * 0.12 }; });
// dỗi: arms folded in front (both held high across the chest), leaning back, a huff every couple of seconds
Registry.defineArmPose('life_sulk', () => [1.3, 1.3]);
Registry.defineActBody('life_sulk', (t, a) => ({ rz: 0.1, rx: 0.06, y: bump(t + ph(a), 2.4, 0.3) * 0.03 }));
// ôm thú nhỏ: both arms round a small animal held to the chest, rocking it
Registry.defineArmPose('life_hug_pet', (t, a) => { const s = Math.sin(t * 2 + ph(a)) * 0.08; return [1.05 + s, 1.05 - s]; });
Registry.defineActBody('life_hug_pet', (t, a) => ({ rx: Math.sin(t * 2 + ph(a)) * 0.07, rz: 0.03 }));
// ngồi hiên: sitting on the porch's edge, hands on the boards beside her, legs swinging over the edge
Registry.defineArmPose('life_sit_porch', () => [-0.35, -0.35]);
Registry.definePosture('life_sit_porch', {
  blend: 5, lift: -0.46, arms: [-0.35, -0.35],
  apply(a, k, t) {
    const s = Math.sin(t * 2.4 + ph(a)) * 0.16;
    a.legs[0].rotation.z += (1.2 + s) * k; a.legs[1].rotation.z += (1.2 - s) * k;
  },
});
// nhảy múa: arms up in turn, a bounce on every beat, the hips swaying
Registry.defineArmPose('life_dance', (t, a) => { const s = Math.sin(t * 6 + ph(a)); return [1.9 + s * 0.9, 1.9 - s * 0.9]; });
Registry.defineActBody('life_dance', (t, a) => ({ y: Math.abs(Math.sin(t * 6 + ph(a))) * 0.14, rx: Math.sin(t * 3 + ph(a)) * 0.1 }));
// vỗ tay: both hands out in front, clapping together
Registry.defineArmPose('life_clap', (t, a) => { const s = 1.45 + Math.sin(t * 14 + ph(a)) * 0.12; return [s, s]; });
Registry.defineActBody('life_clap', (t, a) => ({ y: Math.abs(Math.sin(t * 7 + ph(a))) * 0.02 }));
// che mặt: both hands up and turned in to meet over the face (a swing alone leaves them at the sides of the head),
// hunched forward, shaking a little. The turn in is about the arm's forward axis (rotation.x), added on top of what
// else turns it (a data character's rig leans a raised arm out: the turn is a delta, so the two add up)
export const COVER = { swing: 2.47, meet: 0.05, ease: 10, duck: 0.7, back: 0.2 }; // the arm's swing; how far from the middle the hands stop (m); s⁻¹; a data character's head down and back (× her scale)
const covering = new Set(); // people whose arms are turned in, or easing back
/** The turn in (rad, about x) that brings the hand of arm `i` to COVER.meet from the middle at swing `sw`. */
export function coverTurn(a, i, sw = COVER.swing) {
  const arm = a.arms[i], hand = a.hand, len = Math.abs(hand ? hand.position.y : 0.66) * (arm.scale.y || 1);
  const out = Math.abs(arm.position.z), reach = len * Math.abs(Math.cos(sw));
  if (!reach || out <= COVER.meet) return 0;
  const th = Math.asin(Math.min(1, (out - COVER.meet) / reach));
  return arm.position.z > 0 ? -th : th; // the +z arm turns toward -z and the other the other way
}
function turnArms(a, k) {
  const done = a._coverIn || (a._coverIn = [0, 0, 0, 0]), cx = a.cx;
  for (let i = 0; i < 2; i++) {
    // a data character's rig leans a raised arm out from her big head (cx.lean): the turn in takes that back too
    const want = (coverTurn(a, i) - (cx ? cx.lean[i] : 0)) * k;
    a.arms[i].rotation.x += want - done[i];
    done[i] = want;
  }
  // her arms are short (a chibi): the hands reach her chin, so she pulls her head down and back into them (a cower)
  if (cx && a.headG) {
    const s = cx.def.scale || 0.46, dy = -COVER.duck * s * k, dx = -COVER.back * s * k;
    a.headG.position.y += dy - done[2]; a.headG.position.x += dx - done[3];
    done[2] = dy; done[3] = dx;
  }
}
Registry.defineArmPose('life_cover_face', (t, a) => {
  if (a && a.arms && a.arms[1]) {
    a._coverK = a._coverK === undefined ? 0 : a._coverK;
    a._coverSeen = t;
    if (!covering.size) startEase();
    covering.add(a);
  }
  const w = Math.sin(t * 16) * 0.04;
  return [COVER.swing + w, COVER.swing - w];
});
Registry.defineActBody('life_cover_face', t => ({ rz: -0.12, rx: Math.sin(t * 16) * 0.02 }));
/** Each frame: the turn in eases in while the act plays and back out after it (no other code turns a person's arm about x). */
let stopEase = null;
function startEase() {
  if (stopEase) return;
  stopEase = onFrame('lifeCoverFace', dt => {
    for (const a of covering) {
      const on = ((a.overlay && a.overlay.act) || a.act) === 'life_cover_face';
      a._coverK += ((on ? 1 : 0) - a._coverK) * Math.min(1, (dt || 1 / 60) * COVER.ease);
      if (!on && a._coverK < 0.01) { a._coverK = 0; turnArms(a, 0); covering.delete(a); continue; }
      turnArms(a, a._coverK);
    }
    if (!covering.size) { stopEase(); stopEase = null; }
  });
}

/*
 * What the hand holds (NANA-LIVE-DEV §2; the items and their holds: life-items.js). Every arm pose of an act that has
 * an item puts it in the hand (`tempItem`, only if the hand holds nothing of the moment: what an action gave, or the
 * player's own carry / tool, stays) and keeps an upright one level; a frame hook takes it back once the act is over.
 */
const holding = new Set();
let stopHold = null;
const actOf = a => (a.overlay && a.overlay.act) || a.act;
/** Hold the act's item now (called from its arm pose, every frame it plays). */
export function holdFor(a, act, t) {
  const spec = LIFE_ITEMS[act];
  if (!spec || !a || !a.arms || !Registry.items.has(spec.item)) return;
  if (!a.tempItem || a.tempItem === a._lifeItem) { a.tempItem = spec.item; a._lifeItem = spec.item; a._lifeAct = act; }
  if (spec.upright && a.held && a.heldId === spec.item) a.held.rotation.z = -a.arms[0].rotation.z + (spec.tilt ? spec.tilt(t) : 0);
  if (!holding.has(a)) {
    holding.add(a);
    if (!stopHold) stopHold = onFrame('lifeItems', () => {
      for (const p of holding) if (actOf(p) !== p._lifeAct) release(p);
      if (!holding.size) { stopHold(); stopHold = null; }
    });
  }
}
/** Give the hand back (the act is over or changed): only the item this file put there. */
export function release(a) {
  if (a.tempItem && a.tempItem === a._lifeItem) a.tempItem = null;
  if (a.held && a.heldId === a._lifeItem) a.held.rotation.z = 0;
  a._lifeItem = null; a._lifeAct = null;
  holding.delete(a);
}
// wrap the arm pose of every act that has an item (the pose runs each frame the act plays, on every screen)
for (const act of Object.keys(LIFE_ITEMS)) {
  const pose = Registry.armPoses.get(act);
  if (pose) Registry.defineArmPose(act, (t, a) => { holdFor(a, act, t); return pose(t, a); });
}
