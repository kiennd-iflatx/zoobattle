/**
 * The blow moves, as data + pure maths (no THREE, no world): wind-up -> strike -> recover for the five blow kinds, and the
 * knock a hit gives by the weight difference. Lifted from the battle demo's BLOW table, the poses added so one function
 * (blowPose) gives the body offsets of any moment.
 *   w/s/r   seconds of wind-up / strike / recover
 *   kb/up   knock (m/s sideways, m/s up) at weight ratio 1 · strong: a heavy blow (freeze, sparks, shake)
 *   pose    [lean, fwd, lift, squash] at the end of the wind-up (a) and at the strike (b); the recover goes back to 0
 */
export const BLOW = {
  bite:  { w: 0.09, s: 0.07, r: 0.07, kb: 1.4, up: 0.4, strong: false, pose: { a: [-0.25, -0.1, 0, 0.2], b: [0.45, 0.45, 0, -0.1] }, sound: 'bite' },
  ram:   { w: 0.22, s: 0.16, r: 0.14, kb: 7.5, up: 4.5, strong: true, pose: { a: [-0.4, -0.35, 0, 0.3], b: [0.6, 1.1, 0.05, -0.2] }, sound: 'ram' },
  spit:  { w: 0.14, s: 0.04, r: 0.12, kb: 2.2, up: 0.8, strong: false, pose: { a: [-0.5, -0.1, 0, 0.1], b: [0.35, 0.1, 0, -0.1] }, sound: 'spit' },
  dive:  { w: 0.2, s: 0.16, r: 0.26, kb: 3.6, up: 1.4, strong: false, pose: { a: [-0.6, -0.2, 0.8, 0], b: [0.9, 1.0, 0.1, -0.1] }, sound: 'dive' },
  stomp: { w: 0.26, s: 0.1, r: 0.18, kb: 6.5, up: 3.5, strong: true, pose: { a: [-0.2, 0, 1.0, -0.1], b: [0.2, 0.15, 0, 0.5] }, sound: 'stomp' },
  heavy: { w: 0.09, s: 0.07, r: 0.1, kb: 7.0, up: 3.6, strong: true, pose: { a: [-0.35, -0.15, 0, 0.25], b: [0.55, 0.6, 0, -0.15] }, sound: 'heavy' },   // the 3rd bite of a chain
  charge: { w: 0.1, s: 0.18, r: 0.12, kb: 7.0, up: 3.8, strong: true, pose: { a: [-0.3, -0.2, 0, 0.2], b: [0.6, 1.0, 0.05, -0.2] }, sound: 'charge' }, // the first clash: a running crash
};
export const BLOW_KINDS = Object.keys(BLOW);

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = k => k * k * (3 - 2 * k);

/**
 * The body offsets `t` seconds into a blow: { phase: 'windup'|'strike'|'recover'|'done', lean, fwd, lift, squash, struck }
 * where struck is true from the first moment of the strike (the host fires the damage / the spit then, once).
 */
export function blowPose(kind, t) {
  const B = BLOW[kind];
  const zero = { phase: 'done', lean: 0, fwd: 0, lift: 0, squash: 0, struck: true };
  if (!B) return zero;
  const [wa, sa] = [B.pose.a, B.pose.b];
  const mix = (p, q, k) => [0, 1, 2, 3].map(i => p[i] + (q[i] - p[i]) * k);
  let v, phase;
  if (t < B.w) { phase = 'windup'; v = mix([0, 0, 0, 0], wa, ease(clamp(t / (B.w || 1), 0, 1))); }
  else if (t < B.w + B.s) { phase = 'strike'; v = mix(wa, sa, ease(clamp((t - B.w) / (B.s || 1), 0, 1))); }
  else if (t < B.w + B.s + B.r) { phase = 'recover'; v = mix(sa, [0, 0, 0, 0], ease(clamp((t - B.w - B.s) / (B.r || 1), 0, 1))); }
  else return zero;
  return { phase, lean: v[0], fwd: v[1], lift: v[2], squash: v[3], struck: t >= B.w };
}
export const blowSeconds = kind => { const B = BLOW[kind]; return B ? B.w + B.s + B.r : 0; };

/**
 * The knock of a hit on a beast of mass `vm` by one of mass `um`: a light beast hit by a heavy one flies and tumbles.
 * dir is the unit direction away from the hitter. Returns { vx, vz, vy, ratio, tumble }.
 */
export function knockOf(kind, um, vm, dir, look) {
  const B = BLOW[kind] || BLOW.bite, h = look.hit;
  const ratio = clamp(um / (vm || 1), h.ratio[0], h.ratio[1]);
  const kb = B.kb * Math.sqrt(ratio);
  const up = B.up * (B.strong ? Math.max(0.35, ratio - 0.4) : 1);
  return { vx: dir.x * kb, vz: dir.z * kb, vy: up > h.tumbleUp ? up : 0, ratio, tumble: up > h.tumbleUp };
}
