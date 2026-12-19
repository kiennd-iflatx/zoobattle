/**
 * What a beast does in a skill's show (act.js), each a pure function: `m` (beast.js, where the move before left it) is
 * changed to how it stands at `k` (0..1) of the move. `p` = the beat's own numbers (game-data duelActs), `c` = the one who moves:
 * { beast, home, x, z (the way to the other, one long), spot(a name or [along, aside, up], act.js) → { x, y, z }, small (the duel's size of beasts) }.
 */
import { E } from './clock.js';

const TAU = Math.PI * 2, PI = Math.PI;
const lerp = (a, b, k) => a + (b - a) * k;
const till = (k, at) => Math.min(1, k / at);
const after = (k, at) => Math.max(0, (k - at) / (1 - at));
/** Its pose goes back to rest as `k` does. */
function ease(m, k) {
  for (const key of ['tilt', 'paw', 'wing', 'head', 'roll', 'spin']) m[key] *= 1 - k;
  m.sx = lerp(m.sx, 1, k); m.sy = lerp(m.sy, 1, k);
}
const hit = (m, k, deep) => { const u = 1 - E.spring(k); m.sy *= 1 - deep * u; m.sx *= 1 + deep * 0.5 * u; };

/** Reared up (a bird spreads, a swimmer coils): `u` how far, `k` 0..1 the time. */
export function rear(m, manner, u, k) {
  const tremble = Math.sin(k * 60) * 0.02 * u;
  if (manner === 'walk') { m.tilt = u * 0.36 + tremble; m.paw = u * 0.9; m.head = u * 0.35; } else if (manner === 'bird') { m.y += u * 0.45; m.wing = u * 1.1; m.tilt = u * 0.3; } else if (manner === 'swim') { m.tilt = u * 0.5; m.y += u * 0.3; m.roll = Math.sin(k * 14) * 0.25 * u; } else { m.y += Math.abs(Math.sin(k * PI * 2)) * 0.3; m.tilt = u * 0.2; }
  m.sy *= 1 + u * 0.14; m.sx *= 1 + u * 0.06;
}

export const MOVES = {
  /** Low and drawn back, trembling: about to spring. */
  crouch(m, k, p, c) {
    const u = E.out(till(k, 0.6)), way = c.beast.manner, back = (p.back ?? 0.3) * u;
    m.x -= c.x * back; m.z -= c.z * back;
    m.x += Math.sin(k * 80) * 0.012 * u;
    m.sy *= 1 - 0.26 * u; m.sx *= 1 + 0.1 * u;
    if (way === 'walk') { m.tilt = 0.14 * u; m.head = -0.3 * u; } else if (way === 'bird') { m.y += 0.35 * u; m.wing = u; m.tilt = 0.3 * u; m.sy = 1; } else if (way === 'swim') { m.tilt = 0.28 * u; m.y += 0.15 * u; } else m.tilt = 0.26 * u;
  },
  /** Through the air to a spot; `high` the arc, `turns` whole turns on the way. */
  leap(m, k, p, c) {
    const to = c.spot(p.to || 'other'), u = p.ease === 'out' ? E.out(k) : k * k * (1.6 - 0.6 * k), s = Math.sin(k * PI), way = c.beast.manner, x = m.x, y = m.y, z = m.z;
    ease(m, u);
    m.x = lerp(x, to.x, u); m.z = lerp(z, to.z, u); m.y = lerp(y, to.y, u) + E.hop(u) * (p.high ?? 0.8);
    m.sx *= 1 + 0.2 * s; m.sy *= 1 - 0.1 * s;
    if (way === 'walk') { m.tilt += lerp(0.5, -0.1, k) * till(k, 0.2) * (1 - after(k, 0.85)); m.paw += 1.1 * s; } else if (way === 'bird') { m.wing += s; m.tilt += 0.35 * s; } else if (way === 'swim') m.roll += k * TAU; else m.tilt += 0.35 * s;
    if (p.turns) m.spin = k * TAU * p.turns;
  },
  /** Low and fast to a spot ('behind' = right through the other), from where it is or `from` another. */
  dash(m, k, p, c) {
    const to = c.spot(p.to || 'behind'), u = (E[p.ease] || E.in)(k), s = Math.sin(k * PI), { x, y, z } = p.from ? c.spot(p.from) : m;
    ease(m, till(k, 0.4));
    m.x = lerp(x, to.x, u); m.z = lerp(z, to.z, u); m.y = lerp(y, to.y, u) + s * (p.high ?? 0.16);
    if (p.from && !c.rigged) m.h = Math.atan2(z - to.z, to.x - x); // (it looks where it goes)
    m.sx *= 1 + 0.34 * s; m.sy *= 1 - 0.16 * s;
    m.tilt -= 0.16 * s; m.wing += 0.8 * s;
    if (c.beast.manner === 'swim') m.roll += k * TAU;
    if (p.turns) m.roll += k * TAU * p.turns;
  },
  /** Down onto the ground, flattened; from where it is, or `from: 'sky'` right over the spot. */
  slam(m, k, p, c) {
    const to = p.to ? c.spot(p.to) : { x: m.x, z: m.z }, f = till(k, 0.42), u = E.in(f), sky = p.from === 'sky', y = sky || m.y < 0.4 ? p.high ?? 3.4 : m.y;
    const x = sky ? to.x : m.x, z = sky ? to.z : m.z;
    ease(m, f);
    m.h = c.face;
    m.x = lerp(x, to.x, u); m.z = lerp(z, to.z, u); m.y = y * (1 - u);
    if (f < 1) { m.sy *= 1.16; m.sx *= 0.94; m.tilt -= 0.2 * (1 - f); m.paw += 0.9; m.wing += 1; } else hit(m, after(k, 0.42), p.deep ?? 0.42);
  },
  /** Up and roaring. */
  roar(m, k, p, c) { ease(m, till(k, 0.2)); rear(m, c.beast.manner, Math.sin(Math.min(1, k * 1.15) * PI), k); },
  /** Knocked through the air, `far` m away, down with a bounce. */
  thrown(m, k, p, c) {
    const far = (p.far ?? 0.9) * E.out(k), air = till(k, 0.55), bounce = till(after(k, 0.55), 0.8), high = p.high ?? 1, turn = p.turns ?? 1;
    m.x -= c.x * far; m.z -= c.z * far;
    m.y += E.hop(air) * high + E.hop(bounce) * high * 0.18;
    m.roll += air * TAU * turn; m.tilt += 0.5 * Math.sin(air * PI);
    if (air >= 1) { m.roll = 0; hit(m, after(k, 0.55), 0.3); }
  },
  /** A quick knock, and back. */
  flinch(m, k, p, c) {
    const u = Math.sin(k * PI), far = (p.far ?? 0.22) * u;
    m.x -= c.x * far; m.z -= c.z * far; m.y += u * 0.1;
    m.tilt += 0.3 * u; m.roll += Math.sin(k * 18) * 0.14 * (1 - k);
    m.sy *= 1 - 0.2 * u; m.sx *= 1 + 0.1 * u;
  },
  /** Turned to the one who watches (`far` 1 = right at him). */
  front(m, k, p, c) { let d = -PI / 2 - c.face; d = Math.atan2(Math.sin(d), Math.cos(d)); m.h += d * (p.far ?? 0.7) * E.out(k); },
  shiver(m, k) { m.x += Math.sin(k * 90) * 0.03; m.sy *= 0.93 + Math.sin(k * 70) * 0.02; },
  /** Up off the ground, round and round, and held there. */
  lift(m, k, p) { const u = E.out(k); m.y += (p.high ?? 1.4) * u; m.spin += k * TAU * (p.turns ?? 2); m.roll += Math.sin(k * TAU * 2) * 0.25; m.sx *= 0.94; m.sy *= 1.06; },
  /** ×`to` its real size (the duel's smaller beasts forgotten), and it stays so; `to` 1: back to the duel's. The camera makes room. */
  grow(m, k, p, c) { m.s = lerp(m.s, p.to > 1 ? p.to / c.small : 1, p.to > 1 ? E.back(k) : E.both(k)); m.sy *= 1 + 0.16 * Math.sin(k * PI * 3) * (1 - k); },
  /** Up out of the picture it stands on. */
  rise(m, k, p) { const u = E.out(k); m.s *= lerp(0.06, 1, E.back(k)); m.y += (1 - u) * -(p.deep ?? 0.6); m.spin -= (1 - u) * TAU * (p.turns ?? 1); },
  /** Back to its place in a hop. */
  home(m, k, p, c) {
    const u = E.out(k), x = m.x, y = m.y, z = m.z, s = m.s;
    ease(m, u);
    m.x = lerp(x, c.home.x, u); m.z = lerp(z, c.home.z, u); m.y = lerp(y, 0, u) + E.hop(k) * (p.high ?? 0.3); m.s = lerp(s, 1, u);
  },
  /** Round the other, `turns` times, `r` m off it, up to `high`: the first part of the way takes it there. */
  orbit(m, k, p, c) {
    const o = c.spot('on'), r = p.r ?? 1, a = Math.atan2(-c.z, -c.x) + E.both(k) * TAU * (p.turns ?? 1) * (p.way ?? 1), u = E.out(till(k, 0.25)), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
    ease(m, u);
    m.x = lerp(m.x, x, u); m.z = lerp(m.z, z, u); m.y = lerp(m.y, 0, u) + (p.high ?? 0.3) * u * (p.climb ? k : 1);
    m.h = -a - (p.way ?? 1) * PI / 2; m.wing += 0.7; m.roll += (c.beast.manner === 'walk' ? 0.2 : 0.5) * u * (p.way ?? 1);
  },
  /** Head over heels or round and round, whole turns: `spin` (upright), `roll` (over on its side), `flip` (nose over tail). */
  whirl(m, k, p) { const u = (E[p.ease] || E.line)(k), at = n => (n ? (u * n) % 1 : 0) * TAU; m.spin += at(p.spin); m.roll += at(p.roll); m.tilt += at(p.flip); },
  /** `n` hops where it stands, landing flat each time; `sway`: from side to side, m. */
  hops(m, k, p, c) {
    const n = p.n ?? 3, f = (k * n) % 1, s = Math.sin(f * PI), side = Math.floor(k * n) % 2 ? 1 : -1, d = k < 1 ? side * (p.sway ?? 0) * s : 0;
    m.y += s * (p.high ?? 0.5); m.x -= c.z * d; m.z += c.x * d;
    m.sy *= 0.82 + 0.28 * s; m.sx *= 1.1 - 0.14 * s; m.roll += side * 0.22 * s * (p.sway ? 1 : 0); m.paw += 0.8 * s;
  },
  /** `n` quick pecks, bites or butts: thrown forward and back. */
  jab(m, k, p, c) {
    const u = Math.abs(Math.sin(k * PI * (p.n ?? 4))), far = (p.far ?? 0.3) * u;
    m.x += c.x * far; m.z += c.z * far; m.tilt -= (p.deep ?? 0.5) * u; m.head -= 0.5 * u; m.sx *= 1 + 0.12 * u; m.wing += 0.4;
  },
  /** Any of beast.js's own numbers, eased to what `to` says. */
  pose(m, k, p) { const u = E.both(k); for (const key of Object.keys(p.to)) m[key] = lerp(m[key], p.to[key], u); },
};
