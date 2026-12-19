/**
 * The yard's swing: a seat (Space) on two ropes hung from a bar. With someone sitting, the ropes swing like a pendulum
 * and carry the rider (sideways, up at both ends of the arc, tilted with the ropes); empty, it settles back to rest.
 * Restored from the old game's zone-props.js (tag old-zoo-game). The piece is in game-data homestead `pieces` (kind swing).
 */
import { B, grp, mergeParts } from '../../engine/kit.js';
import { Registry } from '../../engine/registry.js';
import { toWorld, damp } from '../util.js';
import { onFrame } from '../frame-hooks.js';
import { t as tt } from '../../i18n.js';

const SWING_LEN = 1.55; // rope length (bar to seat)
const SWING_BAR = 2.0;  // height of the bar: the rider's feet (model origin) hang this far below the pivot
const SWING_AMP = 0.5, SWING_RATE = 2.2; // swing size (rad) and speed (rad/s) with a rider

/** The ropes' angle now: from the clock, so the rider's pose and the swing agree whichever runs first in a frame. */
const swingAngle = s => (s && s.arm && s.amp ? s.amp * Math.sin(performance.now() / 1000 * SWING_RATE) : 0);

Registry.definePosture('swing', {
  blend: 6, arms: [2.75, 2.75], // both hands up on the ropes
  yOffset: (a, k) => k * (a.seat && a.seat.arm ? a.seat.bar * (1 - Math.cos(swingAngle(a.seat))) : 0),
  apply(a, k) {
    a.legs[0].rotation.z += 1.4 * k; // knees bent
    a.legs[1].rotation.z += 1.4 * k;
    a.g.rotation.z += (0.12 - swingAngle(a.seat)) * k; // tilts with the ropes, leaning back a little
  },
});

/**
 * Build the swing at (x, z) turned `yaw`, standing on `y`, into the current kit root, and add its seat to `world.pathSeats`.
 * @returns {object} the seat (also what `advanceSwings` turns)
 */
export function buildSwing(world, y, x, z, yaw) {
  const g = grp(x, y, z, yaw, 1);
  const wood = 0x8a5530, woodD = 0x6b3f22, metal = 0x9aa3ab, seatC = 0xc8322f;
  B(2.3, 0.16, 0.16, woodD, 0, SWING_BAR, 0, g); // the top bar, above a head
  [-1.0, 1.0].forEach(ex => [[-0.45, 0.2], [0.45, -0.2]].forEach(([lz, rx]) => {
    const leg = B(0.13, 2.22, 0.13, wood, ex, 0, lz, g); leg.rotation.x = rx; // A-legs splayed front and back
  }));
  const arm = grp(0, SWING_BAR, 0, 0, 1, g); // ropes + seat: turning this group is the swinging
  arm.userData.live = true; // turns after the build: never baked into the static mesh (kit.js bakeStatic)
  [-0.3, 0.3].forEach(cx => B(0.045, SWING_LEN, 0.045, metal, cx, -SWING_LEN, 0, arm));
  B(0.72, 0.1, 0.36, seatC, 0, -SWING_LEN, 0, arm);
  mergeParts(g, 'toy|swing|frame'); mergeParts(arm, 'toy|swing|arm'); // (two draw calls, not eight)
  const q = toWorld(x, z, yaw, 0, 1.6); // the approach point in front
  const seat = {
    x, z, ax: q.x, az: q.z, h: Math.atan2(-(q.z - z), q.x - x), y, ob: null, occ: null, pair: null,
    posture: 'swing', label: tt('home.sitSwing'), arm, cx: x, cz: z, yaw, bar: SWING_BAR, amp: 0,
  };
  world.pathSeats.push(seat);
  return seat;
}

/** Per frame while the yard is up: swing every swing seat (`seats`) that has a rider, settle the empty ones. */
export function startSwings(seats) {
  return onFrame('homesteadSwing', () => {
    const now = performance.now() / 1000;
    for (const s of seats) {
      const dt = s.at ? Math.min(0.1, now - s.at) : 0; s.at = now;
      const rider = s.occ && s.occ.state === 'sit' && s.occ.g ? s.occ : null;
      // the push starts once the rider is on the seat (not while sliding in), grows over a couple of seconds, dies down on getting off
      const seated = rider && Math.hypot(rider.g.position.x - s.x, rider.g.position.z - s.z) < 0.15;
      s.amp = damp(s.amp || 0, rider ? (seated ? SWING_AMP : s.amp) : 0, 1.2, dt);
      if (!rider && s.amp < 1e-3) s.amp = 0;
      const th = swingAngle(s);
      s.arm.rotation.x = th;
      const w = toWorld(s.cx, s.cz, s.yaw, 0, -s.bar * Math.sin(th));
      const dx = w.x - s.x, dz = w.z - s.z;
      s.x = w.x; s.z = w.z;
      if (rider) { rider.g.position.x += dx; rider.g.position.z += dz; } // carried by the seat's own step
    }
  });
}
