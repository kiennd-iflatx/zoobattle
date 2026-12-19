/**
 * The play area's toys, brought back from the old game's world-props-play.js / world-toys.js (tag old-zoo-game): the seesaw (two
 * seats, the beam tips while two sit, rests on the side of one) and the wooden-horse carousel (six horses on a platform that
 * turns while ridden). Built like the swing (./swing.js): seats in `world.pathSeats` (Space sits), the moving part is a live group,
 * driven here from the shared world clock so everyone sees the same toy move. A Linh Thú of the yard comes to play along while the
 * local player is on any toy (`startToys`). The pieces are in game-data homestead `pieces` (kinds seesaw, carousel).
 */
import { C } from '../config.js';
import { TAU, toWorld, headingTo, wrapAngle, damp } from '../util.js';
import { B, grp, add, G, mergeParts } from '../../engine/kit.js';
import { onFrame } from '../frame-hooks.js';
import { worldNow } from '../ambience.js';
import { AnimalAI } from '../ai.js';
import { t as tt } from '../../i18n.js';

const SUN = 0xffd23f, SUN_D = 0xe39a1c, RED = 0xd8483c, BLUE = 0x4fb0e6, GREEN = 0x6cb33a, PINK = 0xe86e8f, CREAM = 0xfff8e7, INK = 0x33261a;
const SEESAW_HALF = 1.35, SEESAW_MAX = 0.28;
const CAROUSEL_R = 1.55, HORSE_Y = 0.62, HORSE_S = 1.25, CAROUSEL_K = 0.8, CAROUSEL_SPEED = 0.7; // (K: the old carousel was 4.7 m wide: the yard's is a little smaller)
const HORSE_COLORS = [CREAM, PINK, BLUE, SUN, CREAM, GREEN];
const seatBase = { ob: null, occ: null, pair: null };

/** The seesaw at (x, z) turned `yaw`, standing on `y`: two seats; returns { seats, beam, ...rig }. */
export function buildSeesaw(y, x, z, yaw) {
  const g = grp(x, y, z, yaw, 1);
  B(0.56, 0.12, 0.74, RED, 0, 0, 0, g);                                                  // foot
  [-0.24, 0.24].forEach(pz => { const leg = B(0.12, 0.6, 0.12, RED, 0, 0.06, pz, g); leg.rotation.x = pz > 0 ? -0.22 : 0.22; });
  add(G.cyl(0.08, 0.08, 0.62, 8), C.METAL, 0, 0.6, 0, g).rotation.x = Math.PI / 2;     // axle
  const beam = grp(0, 0.6, 0, 0, 1, g); beam.userData.live = true;
  B(3.3, 0.1, 0.34, SUN, 0, 0, 0, beam); B(3.3, 0.03, 0.36, SUN_D, 0, 0.1, 0, beam);
  [-1, 1].forEach(e => {
    B(0.48, 0.08, 0.42, e < 0 ? BLUE : PINK, e * SEESAW_HALF, 0.12, 0, beam);           // seat pad
    B(0.07, 0.36, 0.07, C.METAL, e * 0.98, 0.12, 0, beam);                               // handle post
    B(0.07, 0.07, 0.42, C.METAL, e * 0.98, 0.46, 0, beam);                               // handle bar
    B(0.22, 0.12, 0.3, INK, e * 1.58, -0.12, 0, beam);                                   // rubber bumper
  });
  mergeParts(g, 'toy|seesaw|base'); mergeParts(beam, 'toy|seesaw|beam'); // (a handful of draw calls, not one per box)
  const ends = [-1, 1].map(e => toWorld(x, z, yaw, e * SEESAW_HALF, 0));
  const seats = [-1, 1].map((e, i) => {
    const p = ends[i], q = toWorld(x, z, yaw, e * SEESAW_HALF, 1.1), o = ends[1 - i];
    return { x: p.x, z: p.z, ax: q.x, az: q.z, h: headingTo(o.x - p.x, o.z - p.z), y: y + 0.27, ...seatBase, label: tt('home.sitSeesaw') };
  });
  seats[0].pair = seats[1]; seats[1].pair = seats[0];
  return { kind: 'tilt', beam, seats, seatY: y + 0.27, t: 0 };
}

function horse(parent, x, z, ry, c) {
  const h = grp(x, HORSE_Y, z, ry, HORSE_S, parent);
  B(0.7, 0.3, 0.26, c, 0, 0, 0, h);                                                      // body (faces +x)
  const neck = B(0.16, 0.36, 0.2, c, 0.3, 0.2, 0, h); neck.rotation.z = -0.35;
  B(0.32, 0.18, 0.2, c, 0.46, 0.48, 0, h);                                               // head
  B(0.06, 0.06, 0.02, C.EYE, 0.5, 0.56, 0.11, h); B(0.06, 0.06, 0.02, C.EYE, 0.5, 0.56, -0.11, h);
  B(0.06, 0.1, 0.06, c, 0.36, 0.64, 0.06, h); B(0.06, 0.1, 0.06, c, 0.36, 0.64, -0.06, h); // ears
  B(0.08, 0.4, 0.06, RED, 0.22, 0.3, 0, h).rotation.z = -0.35;                           // mane
  B(0.3, 0.06, 0.3, RED, -0.02, 0.3, 0, h);                                              // saddle
  B(0.08, 0.3, 0.08, SUN, -0.38, 0.02, 0, h).rotation.z = 0.7;                           // tail
  [[0.26, -0.6], [-0.26, 0.6]].forEach(([lx, rz]) => [-0.08, 0.08].forEach(lz => { B(0.07, 0.3, 0.07, c, lx, -0.26, lz, h).rotation.z = rz; })); // galloping legs
  mergeParts(h, 'toy|horse|' + c.toString(16));
  return h;
}

/** The wooden-horse carousel at (x, z): a fixed base, a platform + six horses that turn while ridden; returns the rig. */
export function buildCarousel(y, x, z, yaw) {
  const K = CAROUSEL_K, g = grp(x, y, z, yaw, K);
  add(G.cyl(2.35, 2.42, 0.22, 16), C.WOOD_D, 0, 0.11, 0, g);                             // fixed base
  const turn = grp(0, 0.22, 0, 0, 1, g); turn.userData.live = true;                      // everything above turns
  add(G.cyl(2.2, 2.2, 0.1, 16), CREAM, 0, 0.05, 0, turn);                                // deck
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; B(0.82, 0.12, 0.12, i % 2 ? RED : SUN, Math.cos(a) * 2.16, 0, -Math.sin(a) * 2.16, turn).rotation.y = a + Math.PI / 2; }
  add(G.cyl(0.3, 0.34, 2.5, 10), RED, 0, 1.35, 0, turn);                                 // centre column
  [0.6, 1.3, 2.0].forEach(py => add(G.cyl(0.36, 0.36, 0.1, 10), SUN, 0, py, 0, turn));
  add(G.cone(1.3, 0.8, 12), RED, 0, 3.05, 0, turn);                                      // umbrella top
  add(G.cyl(1.28, 1.28, 0.12, 12), SUN, 0, 2.62, 0, turn);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B(0.5, 0.18, 0.08, i % 2 ? CREAM : RED, Math.cos(a) * 1.26, 2.44, -Math.sin(a) * 1.26, turn).rotation.y = a + Math.PI / 2; }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + Math.PI / 12; B(0.84, 0.07, 0.07, SUN, Math.cos(a) * CAROUSEL_R, 2.4, -Math.sin(a) * CAROUSEL_R, turn).rotation.y = a + Math.PI / 2; }
  [0, 1, 2].forEach(i => { B(CAROUSEL_R * 2, 0.05, 0.05, SUN_D, 0, 2.42, 0, turn).rotation.y = i / 3 * Math.PI + Math.PI / 6; });
  add(G.ico(0.2), SUN, 0, 3.55, 0, turn); B(0.04, 0.5, 0.04, C.WOOD_D, 0, 3.55, 0, turn); B(0.34, 0.2, 0.02, BLUE, 0.17, 3.85, 0, turn);
  const horses = [], seats = [], R = CAROUSEL_R * K, reach = 1.87, seatY = y + 0.74 * K;
  for (let i = 0; i < 6; i++) {
    const a0 = i / 6 * TAU, lx = Math.cos(a0) * CAROUSEL_R, lz = -Math.sin(a0) * CAROUSEL_R;
    B(0.06, 2.32, 0.06, SUN, lx, 0.1, lz, turn);                                         // brass pole
    horses.push(horse(turn, lx, lz, a0 + Math.PI / 2, HORSE_COLORS[i]));
    seats.push({ x, z, ax: x, az: z, h: 0, y: seatY, ...seatBase, label: tt('home.sitHorse') });
  }
  mergeParts(turn, 'toy|carousel|turn'); mergeParts(g, 'toy|carousel|base');
  const rig = { kind: 'spin', turn, seats, horses, x, z, yaw, radius: R, reach, seatY, angle: 0 };
  placeHorses(rig, 0, false);
  return rig;
}

function placeHorses(r, ang, ridden) {
  const n = r.seats.length;
  r.seats.forEach((s, i) => {
    const a0 = i / n * TAU, lx = Math.cos(a0) * r.radius, lz = -Math.sin(a0) * r.radius;
    const p = toWorld(r.x, r.z, r.yaw + ang, lx, lz), q = toWorld(r.x, r.z, r.yaw + ang, lx * r.reach, lz * r.reach), ahead = toWorld(r.x, r.z, r.yaw + ang + 0.05, lx, lz);
    const bob = ridden ? Math.sin(ang * 3 + i * 1.7) * 0.12 : 0;
    if (r.horses[i]) r.horses[i].position.y = HORSE_Y + bob;
    s.x = p.x; s.z = p.z; s.ax = q.x; s.az = q.z; s.h = headingTo(ahead.x - p.x, ahead.z - p.z); s.y = r.seatY + bob * CAROUSEL_K;
  });
}

function advanceTilt(r, dt) {
  const [a, b] = r.seats, n = (a.occ ? 1 : 0) + (b.occ ? 1 : 0);
  const want = n === 2 ? SEESAW_MAX * Math.sin(worldNow() / 1000 * 2.4) : n === 1 ? (a.occ ? SEESAW_MAX : -SEESAW_MAX) * 0.9 : SEESAW_MAX * 0.35; // both: up and down on the shared clock; one: that side rests down; none: lean gently
  r.t = damp(r.t, want, n === 2 ? 10 : 4, dt);
  r.beam.rotation.z = r.t;
  a.y = r.seatY - SEESAW_HALF * Math.sin(r.t); b.y = r.seatY + SEESAW_HALF * Math.sin(r.t);
}
function advanceSpin(r, dt) {
  const ridden = r.seats.some(s => s.occ);
  if (ridden) {
    const target = (worldNow() / 1000 * CAROUSEL_SPEED) % TAU;
    r.angle += CAROUSEL_SPEED * dt + wrapAngle(target - r.angle) * Math.min(1, dt * 1.5);
  }
  r.turn.rotation.y = r.angle;
  placeHorses(r, r.angle, ridden);
}

/**
 * Per frame while the yard is up: drive the seesaw and the carousel, and while the local player sits on any of `seats` (the swing too)
 * call the nearest Linh Thú of the yard to stand by the toy (`home()` = the homestead state, `me()` = the local player).
 * @returns the stop function
 */
export function startToys(rigs, seats, home, me) {
  let callAt = 0;
  return onFrame('homesteadToys', (dt, now) => {
    for (const r of rigs) { if (r.kind === 'tilt') advanceTilt(r, Math.min(0.1, dt)); else advanceSpin(r, Math.min(0.1, dt)); }
    const p = me(), h = home();
    if (!p || !h || now < callAt) return;
    callAt = now + 1500;
    const on = seats.find(s => s.occ === p);
    if (!on) return;
    const an = h.mine.animals.filter(a => a.isSpirit && a.g && a.g.parent && a.g.visible && !a._pen).sort((u, v) => Math.hypot(u.g.position.x - on.x, u.g.position.z - on.z) - Math.hypot(v.g.position.x - on.x, v.g.position.z - on.z))[0];
    if (an && (!an._toyAt || now - an._toyAt > 9000)) { an._toyAt = now; AnimalAI.callAnimal(an, 10); } // (it comes and stays by the toy while she plays)
  });
}

