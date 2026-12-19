/**
 * Voxel look (sample/animals.png), set 1: the water animals (only the picked ones are exported). Each entry returns the same handles as the
 * species' original model (species.js), with the same pivots and axes, so the defs' pose code keeps working:
 *  - fish/whales: `head` at the front of the body (look y, tilt z), `fin` at the back (wagged about y by swimTail)
 *  - sea turtle `flippers`, manta `wings` (rotation.x, wings carry userData.side), seal `flippers` (rotation.z)
 *  - jellyfish `bell` (scaled) + `tentacles` (rotation.z) in its own transparent glowing `skin`
 *  - octopus `arms` (rotation.z about a pivot turned round y) in its own recolourable `skin` + `colorTmp`
 *  - crab `claws` (rotation.y) + `legsL` (rotation.z), pufferfish `body` (scaled about its centre), starfish `arms`
 */
import { kit, B, grp } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01;                         // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE, W = 0xf4f3ef, K = 0x26272b;

/** A material this animal alone owns (colour changes / glow), like species.js ownMat. */
const ownMat = (color, emissive = 0) => {
  const m = kit.mat(color).clone();
  if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 0; }
  return m;
};


/* ── Whales and fish ───────────────────────────────────────── */





function pufferfish(s) {
  const g = grp(0, 0, 0, 0, s, null), Y = 0xe8c64a, Pb = 0xf4e8c0, Sp = 0x9a7a34;
  const body = grp(0, 0, 0, 0, 1, g);                                 // scaled about its centre to puff up
  B(0.6, 0.5, 0.52, Y, 0, -0.25, 0, body);                            // round-ish block: x ±0.3
  B(0.46, 0.06, 0.4, Y, 0, 0.25, 0, body);                            // stepped top
  B(0.46, 0.06, 0.4, Pb, 0, -0.31, 0, body);                          // stepped belly
  B(0.6 + P1 * 2, 0.1, 0.52 + P1 * 2, Pb, 0, -0.25 - P1, 0, body);    // pale belly round the sides
  [[-0.12, 0.1], [0.06, -0.1], [-0.2, -0.1]].forEach(([x, z]) =>
    B(0.06, 0.02, 0.06, Sp, x, 0.31 - P1, z, body));                  // spots on top
  pairZ(0.26 + P1, z => B(0.06, 0.06, 0.02, Sp, -0.14, 0.12, z, body)); // one spot on each side
  [[-0.08, 0.04], [-0.08, -0.08], [0.06, 0.0]].forEach(([x, z]) =>
    B(0.04, 0.05, 0.04, Pb, x, 0.31, z, body));                       // a few short spines on top
  pairZ(0.27, z => B(0.08, 0.1, 0.02, Y, 0.12, -0.08, z, body));      // little pectoral fins
  const head = grp(0.3, 0.04, 0, 0, 1, body);                         // the face sits on the body: it puffs too
  pairZ(0.13, z => {
    B(0.02, 0.13, 0.11, W, P1, -0.02, z, head);                       // big eyes on the front face
    B(0.02, 0.07, 0.06, EYE, P1 * 2, 0.0, z + (z > 0 ? -0.01 : 0.01), head);
  });
  B(0.04, 0.06, 0.1, 0xd9894a, 0.02, -0.2, 0, head);                  // pursed lips
  const fin = grp(-0.3, 0, 0, 0, 1, body);
  B(0.06, 0.12, 0.08, Y, -0.03, -0.06, 0, fin);                       // tail stock
  B(0.08, 0.24, 0.04, Y, -0.1, -0.12, 0, fin);                        // tail fin
  return { g, head, legs: [], fin, legH: 0, s, body };
}


/* ── Turtle, ray, jelly, octopus, star ──────────────────────── */



function jellyfish(s) {
  const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xd68ae0, 0xe0a0f0);
  Object.assign(skin, { transparent: true, opacity: 0.78 });
  const bell = grp(0, 0, 0, 0, 1, g);                                 // scaled to pulse
  B(0.62, 0.1, 0.62, skin, 0, 0.0, 0, bell);                          // bell as a stepped box stack
  B(0.54, 0.12, 0.54, skin, 0, 0.1, 0, bell);
  B(0.38, 0.12, 0.38, skin, 0, 0.22, 0, bell);
  const core = ownMat(0xf6c8f2);                                      // denser core seen through the bell
  Object.assign(core, { transparent: true, opacity: 0.92 });
  B(0.28, 0.16, 0.28, core, 0, 0.04, 0, bell);
  const head = grp(0, 0, 0, 0, 1, g);
  const tentacles = [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24], [0, 0]]
    .map(([x, z], i) => {
      const tn = grp(x, 0, z, 0, 1, g), c = i === 8, len = c ? 0.42 : 0.44 + (i % 3) * 0.06;
      B(c ? 0.1 : 0.04, len, c ? 0.1 : 0.04, skin, 0, -len, 0, tn);   // one box each (own material: one draw each)
      return tn;
    });
  return { g, head, legs: [], legH: 0, s, skin, core, bell, tentacles };
}

function octopus(s) {
  const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xc8493c), Cr = 0xf1d2b8;
  B(0.46, 0.44, 0.46, skin, 0, 0.14, 0, g);                           // mantle
  B(0.36, 0.1, 0.36, skin, -0.02, 0.58, 0, g);                        // stepped top
  const head = grp(0.23, 0.3, 0, 0, 1, g);
  pairZ(0.12, z => {
    B(0.02, 0.11, 0.1, W, 0, 0, z, head);                             // white eyes on the front face
    B(0.02, 0.06, 0.05, EYE, P1, 0.02, z + (z > 0 ? -0.015 : 0.015), head);
  });
  B(0.02, 0.03, 0.07, 0x7a2a22, 0, -0.11, 0, head);                   // little mouth
  const arms = [];
  for (let i = 0; i < 8; i++) {
    const pivot = grp(0, 0.14, 0, i / 8 * Math.PI * 2, 1, g);
    const arm = grp(0.2, 0, 0, 0, 1, pivot);                          // pose sets arm.rotation.z ≈ 0.5
    const down = grp(0, 0, 0, 0, 1, arm); down.rotation.z = -1.0;     // so the arm leans out and down
    B(0.46, 0.08, 0.09, skin, 0.23, -0.04, 0, down);                  // one box per arm (own material: one draw each)
    B(0.4, 0.01, 0.07, Cr, 0.23, -0.04 - P1, 0, down);                // pale suckers underneath
    arms.push(arm);
  }
  return { g, head, legs: [], legH: 0, s, skin, arms, colorTmp: skin.color.clone() };
}

function starfish(s) {
  const g = grp(0, 0, 0, 0, s, null), O = 0xe8743c, Dt = 0xf6c48a;
  B(0.24, 0.1, 0.24, O, 0, 0, 0, g);                                  // centre
  B(0.08, 0.01, 0.08, Dt, 0, 0.1, 0, g);
  const arms = [];
  for (let i = 0; i < 5; i++) {
    const pivot = grp(0, 0.05, 0, (i / 5) * Math.PI * 2, 1, g);
    const arm = grp(0.1, 0, 0, 0, 1, pivot);
    B(0.14, 0.09, 0.15, O, 0.07, -0.045, 0, arm);                     // tapering arm in three steps
    B(0.12, 0.08, 0.11, O, 0.2, -0.04, 0, arm);
    B(0.08, 0.06, 0.07, O, 0.3, -0.03, 0, arm);
    [0.06, 0.2].forEach(x => B(0.04, 0.01, 0.04, Dt, x, 0.045 + (x > 0.1 ? -0.005 : 0), 0, arm)); // bumps on top
    B(0.04, 0.06 + P1, 0.07 + P1, Dt, 0.32, -0.03 - P1 / 2, 0, arm);  // pale tip
    arms.push(arm);
  }
  return { g, head: grp(0.1, 0.05, 0, 0, 1, g), legs: [], legH: 0, s, arms };
}

/* ── Shore animals (also on land) ───────────────────────────── */

function seal(s) {
  const g = grp(0, 0, 0, 0, s, null), G1 = 0x8a939e, G2 = 0xb4bbc3;
  B(0.56, 0.5, 0.46, G1, 0.18, 0.04, 0, g);                           // chest, propped up: x -0.1..0.46
  B(0.4, 0.38, 0.4, G1, -0.3, 0.04, 0, g);                            // body sloping down…
  B(0.3, 0.26, 0.3, G1, -0.65, 0.04, 0, g);                           // …to the rear
  B(0.02, 0.3, 0.3, G2, 0.46 + P1, 0.06, 0, g);                       // pale chest
  pairZ(0.1, z => { B(0.28, 0.05, 0.16, G1, -0.9, 0.04, z, g).rotation.y = z > 0 ? -0.35 : 0.35; }); // tail flippers
  const flippers = [0.23, -0.23].map(z => {
    const f = grp(0.2, 0.1, z, 0, 1, g), out = grp(0, 0, 0, z > 0 ? -0.5 : 0.5, 1, f); // pointing out and forward
    B(0.14, 0.05, 0.26, G1, 0, -0.06, (z > 0 ? 1 : -1) * 0.13, out);
    return f;
  });
  const head = grp(0.42, 0.5, 0, 0, 1, g);
  B(0.34, 0.32, 0.34, G1, 0.08, -0.06, 0, head);                      // head: front face x 0.25
  B(0.12, 0.14, 0.22, G2, 0.31, -0.08, 0, head);                      // muzzle
  B(0.02, 0.05, 0.08, K, 0.375, 0.0, 0, head);                        // nose
  pairZ(0.05, z => B(0.02, 0.02, 0.03, 0x6a727c, 0.375, -0.05, z * 1.4, head)); // whisker dots
  pairZ(0.1, z => {
    B(0.02, 0.08, 0.06, EYE, 0.255, 0.1, z, head);
    B(0.02, 0.03, 0.03, W, 0.262, 0.14, z + (z > 0 ? -0.012 : 0.012), head);
  });
  return { g, head, legs: [], legH: 0, s, flippers };
}


function otter(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x6e4a2e, Bl = 0xcda57c;
  B(0.84, 0.3, 0.3, Br, -0.02, -0.16, 0, g);                          // long body: x -0.44..0.4
  B(0.38, 0.12, 0.3 + P1 * 2, Bl, 0.2, -0.16 - P1, 0, g);             // pale chest
  const head = grp(0.4, -0.06, 0, 0, 1, g);
  B(0.26, 0.24, 0.28, Br, 0.11, -0.08, 0, head);                      // head: front face x 0.24
  B(0.02, 0.12, 0.26, Bl, 0.24 + P1, -0.08, 0, head);                 // pale face below the eyes
  B(0.1, 0.11, 0.18, Bl, 0.29, -0.08, 0, head);                       // muzzle
  B(0.02, 0.05, 0.08, K, 0.345, -0.01, 0, head);                      // nose
  pairZ(0.08, z => B(0.02, 0.05, 0.05, EYE, 0.245, 0.07, z, head));
  pairZ(0.12, z => B(0.06, 0.06, 0.05, Br, 0.02, 0.16, z, head));     // ears
  pairZ(0.1, z => [0.26, -0.3].forEach(x => B(0.1, 0.08, 0.08, 0x5a3a22, x, -0.22, z, g))); // stubby paws
  const fin = grp(-0.44, -0.08, 0, 0, 1, g);
  B(0.18, 0.14, 0.16, Br, -0.09, -0.08, 0, fin);                      // tail tapering in steps
  B(0.16, 0.1, 0.12, Br, -0.26, -0.07, 0, fin);
  B(0.12, 0.07, 0.08, Br, -0.4, -0.06, 0, fin);
  return { g, head, legs: [], fin, legH: 0, s };
}

function crab(s) {
  const g = grp(0, 0, 0, 0, s, null), R = 0xd8442f, Rd = 0xb5352a;
  B(0.44, 0.22, 0.54, R, 0, 0.14, 0, g);                              // wide shell
  B(0.34, 0.06, 0.42, R, -0.02, 0.36, 0, g);                          // stepped top
  B(0.02, 0.04, 0.16, Rd, 0.22 + P1, 0.2, 0, g);                      // mouth
  const head = grp(0.2, 0.36, 0, 0, 1, g);
  pairZ(0.1, z => {
    B(0.04, 0.06, 0.04, R, 0, 0, z, head);                            // short stalks
    B(0.07, 0.07, 0.07, K, 0, 0.06, z, head);                         // black eyes
    B(0.02, 0.025, 0.025, W, 0.035, 0.1, z, head);
  });
  const claws = [0.24, -0.24].map(z => {
    const cl = grp(0.2, 0.22, z, 0, 1, g);
    B(0.16, 0.08, 0.08, R, 0.08, -0.04, 0, cl);                       // arm
    B(0.14, 0.14, 0.13, R, 0.22, -0.07, 0, cl);                       // palm
    B(0.11, 0.04, 0.1, R, 0.34, 0.03, 0, cl);                         // open pincer: upper finger…
    B(0.11, 0.04, 0.1, Rd, 0.34, -0.07, 0, cl);                       // …and lower finger
    return cl;
  });
  const legsL = [];
  [0.27, -0.27].forEach(zs => {
    const sd = zs > 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const lg = grp(-0.14 + i * 0.12, 0.22, zs, 0, 1, g);
      B(0.05, 0.05, 0.16, Rd, 0, 0, sd * 0.08, lg);                   // out to the side…
      B(0.05, 0.16, 0.05, Rd, 0, -0.12, sd * 0.155, lg);              // …and down
      legsL.push(lg);
    }
  });
  return { g, head, legs: [], legH: 0, s, claws, legsL };
}

export default {
  otter,
};
