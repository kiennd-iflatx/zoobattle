/**
 * Red List species — the endangered animals of the world (IUCN Critically Endangered / Endangered,
 * a few iconic Vulnerable ones) that live only in the Chuồng Quý of the players' worlds (game-data
 * raid.species, speciesSets.precious): never in the public zoo's exhibits nor the village market.
 * Saola, pangolin, red panda and snow leopard keep their models in species-extra.js / species.js.
 * Same archetypes and kit as species.js; each def only states what makes the animal itself
 * (2–4 signature features). Every model stands on the ground (no hover): the pen is a yard.
 */
import { kit, B, grp, limb } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { damp } from './util.js';
import { quadLegs, pairZ } from './builders.js';
import { quadruped, editor } from './species.js';
import { C } from './config.js';

const EYE = C.EYE, W = 0xf4efe6;
/** A shiny eye: the dark eye plus a tiny white highlight in front of it (cute at a distance). */
const shinyEyes = (h, x, y, z, size = 0.06) => pairZ(z, zz => {
  B(0.04, size, size, EYE, x, y, zz, h);
  B(0.02, size * 0.4, size * 0.4, 0xffffff, x + 0.025, y + size * 0.45, zz + (zz > 0 ? -1 : 1) * size * 0.15, h);
});
const FOLD = 1.5;
/** Two wings hanging folded at the sides of a standing bird; `spread` opens them (0 folded .. 1 open). */
function sideWings(g, x, y, z, len, depth, color) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g);
    B(depth, 0.05, len, color, 0, 0, (i ? -1 : 1) * len / 2, w);
    w.userData.side = i ? -1 : 1;
    w.rotation.x = w.userData.side * FOLD;                                     // folded until the AI opens them
    return w;
  });
}
function wingPose(a, open, flap, t) {
  a.wings.forEach(w => { w.rotation.x = w.userData.side * (FOLD * (1 - open) + Math.sin(t * 9 + a.ph) * flap); });
}

/* ── Quý ─────────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'pygmy_hippo', speed: 0.6, r: 0.55, reach: 0.9, editor: editor('#5a5560', null),
  behavior: (a, w) => [['wander', 2.5], ['idle', 3], ['graze', 3], ['rest', 2], ['goDrink', 1.2 * w]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' ? -0.6 + Math.sin(t * 4 + a.ph) * 0.06 : m ? -0.05 : 0.05],
  model: s => quadruped(s, {
    coat: 0x5a5560, body: [0.95, 0.55, 0.62], legH: 0.22, legW: 0.18, headSize: [0.42, 0.36, 0.46], headAt: [0.5, 0.66], tail: [0.14, 0.06, 0x4a4650],
    build(g, h) {
      const P = 0xd99a94, D = 0x4a4650;
      B(0.72, 0.05, 0.5, P, 0, 0.165, 0, g);                                   // pinkish belly
      B(0.22, 0.22, 0.5, 0x625d68, 0.37, -0.17, 0, h);                         // wide round muzzle
      B(0.2, 0.05, 0.46, P, 0.38, -0.2, 0, h);                                 // pink lower lip
      pairZ(0.17, z => B(0.1, 0.08, 0.1, P, 0.34, -0.12, z, h));               // rosy cheeks
      pairZ(0.09, z => B(0.05, 0.03, 0.06, D, 0.44, 0.045, z, h));             // nostrils on top
      pairZ(0.14, z => B(0.09, 0.07, 0.1, 0x5a5560, 0.18, 0.18, z, h));        // eye bumps
      shinyEyes(h, 0.24, 0.12, 0.14, 0.055);
      pairZ(0.18, z => B(0.05, 0.07, 0.06, D, 0.0, 0.2, z, h));                // little ears
    }
  })
});

Registry.defineAnimal({
  id: 'tasmanian_devil', speed: 1.0, r: 0.4, reach: 0.7, editor: editor('#2a2628', null),
  behavior: () => [['wander', 3], ['idle', 2], ['run', 1], ['rest', 1.5], ['yawn', 0.8]],
  pose(a, moving, t) {
    // The famous wide-open "scary" yawn (all teeth, mostly a bluff)
    const k = a.state === 'yawn' ? Math.max(0, Math.sin(t * 2 + a.ph)) : 0;
    a.jaw.rotation.z = damp(a.jaw.rotation.z, -k * 0.75, 8, 0.05);
  },
  model: s => quadruped(s, {
    coat: 0x2a2628, body: [0.72, 0.4, 0.4], legH: 0.2, legW: 0.13, headSize: [0.4, 0.34, 0.4], headAt: [0.38, 0.56], tail: [0.32, 0.13, 0x2a2628],
    build(g, h, parts) {
      const Pk = 0xe0908e;
      B(0.07, 0.1, 0.42, W, 0.3, 0.36, 0, g);                                  // white chest blaze
      B(0.06, 0.08, 0.42, W, -0.26, 0.5, 0, g);                                // white rump band
      pairZ(0.15, z => { B(0.06, 0.16, 0.13, 0x2a2628, 0.0, 0.16, z, h); B(0.02, 0.11, 0.08, Pk, 0.035, 0.18, z, h); }); // big pink-lined ears
      B(0.16, 0.12, 0.22, 0x3a3436, 0.32, -0.12, 0, h);                        // snout
      B(0.04, 0.05, 0.1, Pk, 0.41, -0.05, 0, h);                               // pink nose
      const jaw = grp(0.22, -0.14, 0, 0, 1, h);                                // lower jaw: opens wide
      B(0.22, 0.05, 0.2, 0x3a3436, 0.1, -0.05, 0, jaw);
      B(0.2, 0.02, 0.17, 0xc8505a, 0.1, 0.0, 0, jaw);                          // pink mouth
      pairZ(0.07, z => B(0.03, 0.04, 0.03, W, 0.18, 0.01, z, jaw));            // fangs
      parts.jaw = jaw;
      shinyEyes(h, 0.27, 0.04, 0.1, 0.05);
    }
  })
});

Registry.defineAnimal({
  id: 'komodo', speed: 0.6, r: 0.75, reach: 1.2, editor: editor('#7a6e58', null),
  behavior: (a, w) => [['rest', 3], ['idle', 3], ['wander', 2], ['taste', 1.2], ['goDrink', 1 * w]],
  headPose: (a, m) => [0.6, a.state === 'taste' ? 0.15 : m ? -0.05 : 0],
  pose(a, moving, t) {
    // The yellow forked tongue flicks in and out to "smell" the air
    const out = a.state === 'taste' || moving ? Math.max(0, Math.sin(t * 9 + a.ph)) : 0;
    a.tongue.scale.x = 0.05 + out;
    if (a.tail) a.tail.rotation.y = Math.sin(t * (moving ? 5 : 1.2) + a.ph) * 0.25;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x7a6e58, C2 = 0x5f5545, Pa = 0xa89a7a;
    const legs = quadLegs(g, 0.38, 0.26, 0.12, 0.22, C1);
    legs.forEach((l, i) => { l.rotation.x = (i % 2 ? -1 : 1) * 0.35; });       // sprawling lizard legs
    B(1.05, 0.34, 0.52, C1, 0, 0.17, 0, g);                                    // long low body
    B(0.9, 0.05, 0.34, C2, -0.02, 0.49, 0, g);                                 // darker back
    for (let i = 0; i < 5; i++) pairZ(0.18, z => B(0.07, 0.07, 0.04, Pa, -0.38 + i * 0.19, 0.32 + (i % 2) * 0.06, z, g)); // beaded speckles
    const tail = grp(-0.52, 0.32, 0, 0, 1, g);
    B(0.55, 0.24, 0.3, C1, -0.27, -0.13, 0, tail); B(0.5, 0.14, 0.18, C1, -0.75, -0.11, 0, tail);
    const h = grp(0.52, 0.34, 0, 0, 1, g);
    B(0.2, 0.22, 0.32, C1, 0.04, -0.12, 0, h);                                 // thick neck
    B(0.34, 0.18, 0.28, C1, 0.24, -0.06, 0, h);                                // head
    B(0.16, 0.13, 0.22, C1, 0.46, -0.07, 0, h);                                // rounded snout
    B(0.22, 0.06, 0.26, Pa, 0.1, -0.13, 0, h);                                 // pale saggy throat
    const tongue = grp(0.54, -0.04, 0, 0, 1, h);
    B(0.2, 0.02, 0.03, 0xe8c23a, 0.1, 0, 0, tongue);
    pairZ(0.025, z => B(0.07, 0.02, 0.02, 0xe8c23a, 0.22, 0, z, tongue));      // forked tip
    shinyEyes(h, 0.38, 0.05, 0.12, 0.045);
    return { g, head: h, legs, tail, tongue, legH: 0.22, s };
  }
});

Registry.defineAnimal({
  id: 'golden_tamarin', speed: 1.3, r: 0.3, reach: 0.55, editor: editor('#f0a030', null),
  behavior: () => [['wander', 4], ['run', 1.5], ['idle', 2], ['swing', 0.8]],
  pose(a, moving, t) { a.g.position.y += a.state === 'swing' ? Math.abs(Math.sin(t * 4 + a.ph)) * 0.5 * a.s : 0; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), O = 0xf0a030, Od = 0xd98a20, F = 0x6a4a3a;
    const legs = quadLegs(g, 0.12, 0.09, 0.08, 0.24, O);
    B(0.4, 0.26, 0.24, O, 0, 0.2, 0, g);
    const tail = grp(-0.2, 0.4, 0, 0, 1, g), hang = grp(0, 0, 0, 0, 1, tail);  // long tail hanging behind
    hang.rotation.z = 0.8;
    B(0.62, 0.07, 0.07, Od, -0.31, -0.035, 0, hang);
    const h = grp(0.22, 0.5, 0, 0, 1, g);
    B(0.32, 0.36, 0.42, O, -0.02, -0.16, 0, h);                                // the lion's mane round the head
    B(0.14, 0.1, 0.36, 0xf7c050, 0.0, 0.17, 0, h);                             // mane crest, lighter
    B(0.06, 0.24, 0.24, F, 0.15, -0.16, 0, h);                                 // dark bare face
    B(0.05, 0.08, 0.12, 0x8a6a58, 0.18, -0.15, 0, h);                          // muzzle
    shinyEyes(h, 0.185, -0.04, 0.06, 0.05);
    return { g, head: h, legs, tail, legH: 0.24, s };
  }
});

const WILDDOG = kit.patternMat('wild_dog', 32, 32, (c, w, h) => {
  // Painted coat: blotches of tan, black and cream, different on every dog (one pattern here)
  c.fillStyle = '#c89a52'; c.fillRect(0, 0, w, h);
  const blot = (col, list) => { c.fillStyle = col; list.forEach(([x, y, bw, bh]) => c.fillRect(x, y, bw, bh)); };
  blot('#2a2420', [[2, 3, 9, 6], [18, 1, 7, 8], [11, 14, 10, 7], [25, 18, 6, 9], [1, 22, 8, 7], [15, 27, 9, 5]]);
  blot('#ece2c8', [[12, 4, 4, 4], [3, 14, 5, 4], [22, 11, 4, 4], [10, 23, 4, 3], [27, 3, 4, 4]]);
});
Registry.defineAnimal({
  id: 'wild_dog', speed: 1.4, r: 0.5, reach: 0.85, editor: editor('#c89a52', null),
  behavior: () => [['wander', 3], ['run', 2], ['idle', 2], ['rest', 1.5], ['play', 0.6]],
  pose(a, moving, t) { if (a.state === 'play') a.g.position.y += Math.abs(Math.sin(t * 7 + a.ph)) * 0.25 * a.s; },
  model: s => quadruped(s, {
    coat: WILDDOG, legColor: 0x9a7440, body: [0.95, 0.4, 0.36], legH: 0.52, legW: 0.11, headSize: [0.36, 0.3, 0.32], headAt: [0.48, 0.9], tail: [0.42, 0.1, 0x2a2420],
    build(g, h, parts) {
      const K = 0x2a2420;
      B(0.13, 0.13, 0.13, W, -0.44, -0.11, 0, parts.tail);                     // white tail tip
      // The big round "Mickey" ears
      pairZ(0.14, z => { const e = grp(0.0, 0.12, z, 0, 1, h); e.rotation.x = z > 0 ? -0.25 : 0.25; B(0.05, 0.24, 0.2, K, 0, 0, 0, e); B(0.02, 0.16, 0.12, 0x6a5440, 0.03, 0.04, 0, e); });
      B(0.2, 0.14, 0.18, K, 0.3, -0.13, 0, h);                                 // black muzzle
      B(0.04, 0.05, 0.08, 0x111111, 0.4, -0.05, 0, h);
      B(0.05, 0.12, 0.04, K, 0.26, 0.04, 0, h);                                // dark stripe up the forehead
      shinyEyes(h, 0.27, 0.02, 0.09, 0.045);
    }
  })
});

Registry.defineAnimal({
  id: 'pygmy_elephant', speed: 0.6, r: 0.85, reach: 1.3, editor: editor('#8f9094', null),
  behavior: (a, w) => [['wander', 2.5], ['idle', 3], ['graze', 3], ['spray', 0.6], ['goDrink', 1.2 * w]],
  pose(a, moving, t) {
    const up = a.state === 'spray' ? 1.6 + Math.sin(t * 5 + a.ph) * 0.2 : Math.sin(t * 1.4 + a.ph) * 0.25;
    a.trunk.rotation.z = damp(a.trunk.rotation.z, up, 3, 0.05);
    a.ears.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * (0.25 + Math.sin(t * 2.2 + a.ph) * 0.2); });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Gr = 0x8f9094, Gd = 0x7a7b80;
    const legs = quadLegs(g, 0.33, 0.24, 0.24, 0.45, Gr);
    B(1.1, 0.72, 0.8, Gr, 0, 0.38, 0, g);                                      // round belly
    const h = grp(0.55, 0.98, 0, 0, 1, g);
    B(0.5, 0.56, 0.62, Gr, 0.1, -0.3, 0, h);                                   // big round "baby" head
    const ears = [0.33, -0.33].map(z => { const e = grp(0.04, 0.02, z, 0, 1, h); B(0.05, 0.46, 0.38, Gd, 0, -0.38, (z > 0 ? 1 : -1) * 0.16, e); return e; });
    const trunk = grp(0.36, -0.26, 0, 0, 1, h);                                // trunk: two blocks, curls up
    B(0.17, 0.32, 0.17, Gr, 0.02, -0.32, 0, trunk); B(0.13, 0.26, 0.13, Gr, 0.06, -0.56, 0, trunk);
    pairZ(0.13, z => B(0.14, 0.05, 0.05, W, 0.4, -0.42, z, h).rotation.z = 0.5); // small tusks
    shinyEyes(h, 0.35, -0.06, 0.2, 0.07);
    const tail = grp(-0.55, 0.95, 0, 0, 1, g);                                 // long tail with a tuft
    B(0.06, 0.6, 0.06, Gr, -0.04, -0.6, 0, tail).rotation.z = -0.15;
    B(0.08, 0.1, 0.08, 0x3a3a3e, -0.12, -0.66, 0, tail);
    return { g, head: h, legs, tail, trunk, ears, legH: 0.45, s };
  }
});

Registry.defineAnimal({
  id: 'proboscis_monkey', speed: 1.0, r: 0.45, reach: 0.75, editor: editor('#c87840', null),
  behavior: (a, w) => [['wander', 3], ['idle', 3], ['graze', 2], ['rest', 1.5], ['swing', 0.5], ['goDrink', 0.8 * w]],
  pose(a, moving, t) {
    a.g.position.y += a.state === 'swing' ? Math.abs(Math.sin(t * 3 + a.ph)) * 0.6 * a.s : 0;
    a.nose.rotation.z = Math.sin(t * 3 + a.ph) * (moving ? 0.25 : 0.08);      // the big nose wobbles
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), R = 0xc87840, Cr = 0xe2d6bc, Pk = 0xe8a07a;
    const legs = quadLegs(g, 0.18, 0.13, 0.11, 0.34, Cr);
    B(0.56, 0.4, 0.36, R, 0, 0.27, 0, g);
    B(0.34, 0.28, 0.42, 0xe8c48e, 0.06, 0.25, 0, g);                           // round pot belly
    B(0.16, 0.12, 0.4, Cr, 0.18, 0.6, 0, g);                                   // pale collar
    const tail = grp(-0.28, 0.5, 0, 0, 1, g), hang = grp(0, 0, 0, 0, 1, tail);
    hang.rotation.z = 0.75;
    B(0.7, 0.07, 0.07, Cr, -0.35, -0.035, 0, hang);
    const h = grp(0.3, 0.74, 0, 0, 1, g);
    B(0.3, 0.3, 0.32, R, 0.02, -0.08, 0, h);
    B(0.05, 0.18, 0.2, 0xe8b494, 0.17, -0.06, 0, h);                           // pinkish face
    const nose = grp(0.2, -0.02, 0, 0, 1, h);                                  // the long drooping nose
    B(0.11, 0.2, 0.13, Pk, 0.04, -0.2, 0, nose); B(0.13, 0.08, 0.15, Pk, 0.08, -0.24, 0, nose);
    shinyEyes(h, 0.19, 0.04, 0.06, 0.045);
    return { g, head: h, legs, tail, nose, legH: 0.34, s };
  }
});

/* ── Hiếm ────────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'orangutan', speed: 0.6, r: 0.7, reach: 1.1, editor: editor('#c0602a', null),
  behavior: () => [['idle', 4], ['wander', 1.5], ['graze', 2], ['rest', 2.5], ['wave', 0.5]],
  pose(a, moving, t) {
    a.arms.forEach((arm, i) => {
      const goal = a.state === 'wave' && i === 0 ? -2.4 + Math.sin(t * 6 + a.ph) * 0.35 : (i ? -1 : 1) * Math.sin(a.stride) * a.amp * 0.9;
      arm.rotation.z = damp(arm.rotation.z, goal, 6, 0.05);
    });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), O = 0xc0602a, Od = 0xa04a20, F = 0x6a4836;
    const legs = quadLegs(g, 0.2, 0.17, 0.16, 0.24, O);
    B(0.62, 0.62, 0.62, O, -0.02, 0.32, 0, g);                                 // shaggy body
    B(0.5, 0.14, 0.66, Od, -0.06, 0.4, 0, g);                                  // long hair hanging at the sides
    // Very long arms, the hands reach the ground
    const arms = [0.38, -0.38].map(z => { const a = grp(0.06, 0.86, z, 0, 1, g); B(0.16, 0.74, 0.16, O, 0, -0.74, 0, a); B(0.08, 0.46, 0.2, Od, -0.06, -0.62, 0, a); B(0.18, 0.1, 0.18, F, 0, -0.8, 0, a); return a; });
    const h = grp(0.18, 0.96, 0, 0, 1, g);
    B(0.34, 0.34, 0.36, O, 0.0, -0.06, 0, h);
    B(0.05, 0.3, 0.62, 0x8a5a3c, 0.17, -0.16, 0, h);                           // wide flat cheek pads
    B(0.06, 0.24, 0.24, F, 0.2, -0.13, 0, h);                                  // bare dark face
    B(0.06, 0.06, 0.12, 0x4a3426, 0.23, -0.17, 0, h);                          // mouth
    B(0.18, 0.14, 0.3, Od, 0.12, -0.34, 0, h);                                 // throat pouch
    shinyEyes(h, 0.235, 0.0, 0.055, 0.04);
    return { g, head: h, legs, legH: 0.24, s, arms };
  }
});

Registry.defineAnimal({
  id: 'aye_aye', speed: 0.8, r: 0.35, reach: 0.6, editor: editor('#3a342e', null),
  behavior: () => [['wander', 3], ['idle', 2], ['tap', 2.5], ['rest', 1.5]],
  headPose: (a, m) => [0.8, a.state === 'tap' ? -0.35 : 0],
  pose(a, moving, t) {
    // Tap-tap-tap with the long thin middle finger, then listen with the huge ears
    const tap = a.state === 'tap' ? Math.max(0, Math.sin(t * 16 + a.ph)) : 0;
    a.finger.rotation.z = -0.4 - tap * 0.7;
    a.ears.forEach((e, i) => { e.rotation.x = (i ? 1 : -1) * (a.state === 'tap' ? 0.05 : 0.3); });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x3a342e, Kg = 0x5e554c;
    const legs = quadLegs(g, 0.15, 0.1, 0.07, 0.22, K);
    B(0.44, 0.28, 0.28, K, 0, 0.17, 0, g);
    B(0.4, 0.08, 0.3, Kg, -0.02, 0.42, 0, g);                                  // pale guard hairs
    const finger = grp(0.03, -0.2, 0.0, 0, 1, legs[0]);                        // long thin middle finger
    B(0.16, 0.018, 0.018, 0x2a2420, 0.08, 0, 0, finger);
    const tail = grp(-0.22, 0.38, 0, 0, 1, g);                                 // huge bushy tail, held up
    B(0.5, 0.17, 0.17, K, -0.22, 0.02, 0, tail).rotation.z = -0.6;
    B(0.24, 0.2, 0.2, Kg, -0.42, 0.24, 0, tail).rotation.z = -0.9;
    const h = grp(0.24, 0.42, 0, 0, 1, g);
    B(0.26, 0.24, 0.26, Kg, 0.02, -0.08, 0, h);
    B(0.05, 0.14, 0.18, 0xc8bca8, 0.15, -0.1, 0, h);                           // pale face
    B(0.05, 0.05, 0.06, 0xd89a9a, 0.18, -0.14, 0, h);                          // pink nose
    const ears = [0.13, -0.13].map(z => { const e = grp(-0.02, 0.06, z, 0, 1, h); B(0.04, 0.26, 0.22, 0x2a2420, 0, 0, (z > 0 ? 1 : -1) * 0.08, e); B(0.015, 0.18, 0.14, 0x5a4a44, 0.02, 0.03, (z > 0 ? 1 : -1) * 0.08, e); return e; });
    pairZ(0.065, z => { B(0.03, 0.08, 0.08, 0xf0b030, 0.17, -0.01, z, h); B(0.02, 0.05, 0.035, EYE, 0.185, 0.0, z, h); }); // big orange eyes
    return { g, head: h, legs, tail, finger, ears, legH: 0.22, s };
  }
});

Registry.defineAnimal({
  id: 'gharial', speed: 0.45, r: 0.8, reach: 1.3, editor: editor('#6e7a50', null),
  behavior: (a, w) => [['rest', 4], ['idle', 3], ['wander', 1.5], ['snap', 0.6], ['goDrink', 1.5 * w]],
  pose(a, moving, t) {
    const k = a.state === 'snap' ? Math.max(0, Math.sin(t * 5 + a.ph)) : 0;
    a.jaw.rotation.z = damp(a.jaw.rotation.z, -k * 0.35, 10, 0.05);
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x6e7a50, C2 = 0x566040, Pa = 0xd8d0a8;
    const legs = quadLegs(g, 0.5, 0.26, 0.1, 0.16, C1);
    legs.forEach((l, i) => { l.rotation.x = (i % 2 ? -1 : 1) * 0.4; });       // weak legs out to the side
    B(1.3, 0.26, 0.44, C1, 0, 0.14, 0, g);
    B(1.2, 0.04, 0.4, Pa, 0, 0.12, 0, g);                                      // pale belly
    for (let i = 0; i < 6; i++) pairZ(0.08, z => B(0.1, 0.08, 0.07, C2, -0.5 + i * 0.2, 0.38, z, g)); // twin rows of back scutes
    const tail = grp(-0.65, 0.2, 0, 0, 1, g); B(0.7, 0.18, 0.24, C1, -0.35, -0.04, 0, tail); B(0.45, 0.14, 0.1, C1, -0.9, -0.02, 0, tail);
    const h = grp(0.65, 0.22, 0, 0, 1, g);
    B(0.26, 0.2, 0.32, C1, 0.06, -0.06, 0, h);                                 // skull
    pairZ(0.09, z => { B(0.1, 0.1, 0.09, C1, 0.06, 0.1, z, h); B(0.05, 0.05, 0.05, 0xe8c23a, 0.08, 0.15, z, h); }); // raised eyes
    B(0.86, 0.07, 0.11, C1, 0.6, -0.01, 0, h);                                 // the very long, thin snout
    B(0.84, 0.025, 0.13, W, 0.6, -0.035, 0, h);                                // row of little teeth
    B(0.13, 0.11, 0.15, C2, 0.98, 0.0, 0, h);                                  // the "ghara" pot on the tip
    const jaw = grp(0.18, -0.05, 0, 0, 1, h);
    B(0.84, 0.05, 0.1, C1, 0.42, -0.05, 0, jaw);
    return { g, head: h, legs, tail, jaw, legH: 0.16, s };
  }
});

Registry.defineAnimal({
  id: 'okapi', speed: 1.0, r: 0.6, reach: 0.95, editor: editor('#4a2a20', null),
  behavior: (a, w) => [['wander', 2.5], ['graze', 4], ['idle', 2], ['run', 0.6], ['goDrink', 1 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.2 + Math.sin(t * 3 + a.ph) * 0.06 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0x4a2a20, legColor: 0xf0e8dc, body: [1.02, 0.5, 0.42], legH: 0.62, legW: 0.12, headSize: [0.42, 0.26, 0.24], headAt: [0.68, 1.4], tail: [0.32, 0.07, 0x4a2a20],
    build(g, h, parts) {
      const K = 0x4a2a20, Cr = 0xf0e8dc;
      B(0.2, 0.5, 0.22, K, 0.5, 0.92, 0, g).rotation.z = -0.35;                // neck, like a short giraffe's
      // Zebra-like white stripes on the rump and thighs
      pairZ(0.215, z => { for (let i = 0; i < 4; i++) B(0.28, 0.045, 0.02, Cr, -0.36, 0.56 + i * 0.1, z, g); });
      parts.legs.forEach((l, i) => { for (let k = 0; k < (i < 2 ? 1 : 3); k++) B(0.13, 0.045, 0.13, K, 0, -0.18 - k * 0.11, 0, l); }); // dark bands on the white legs
      B(0.14, 0.24, 0.25, Cr, 0.2, -0.13, 0, h);                               // pale cheeks
      B(0.1, 0.12, 0.16, 0x2a1a14, 0.32, -0.12, 0, h);                         // dark muzzle
      pairZ(0.15, z => { const e = grp(-0.04, 0.08, z, 0, 1, h); e.rotation.x = z > 0 ? -0.5 : 0.5; B(0.05, 0.18, 0.12, K, 0, 0, 0, e); }); // big ears
      pairZ(0.06, z => B(0.04, 0.09, 0.04, K, 0.0, 0.13, z, h));               // short ossicones
      shinyEyes(h, 0.28, 0.02, 0.12, 0.045);
    }
  })
});

Registry.defineAnimal({
  id: 'whooping_crane', speed: 0.8, r: 0.4, reach: 0.7, editor: editor('#f4f4f0', null),
  behavior: (a, w) => [['wander', 3], ['graze', 3], ['idle', 2], ['dance', 0.8], ['goDrink', 1 * w]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' || a.state === 'drinking' ? -1.5 : a.state === 'dance' ? 0.4 : Math.sin(t * 0.8 + a.ph) * 0.06],
  pose(a, moving, t) {
    // The crane dance: wings open, little jumps, head up
    const d = a.state === 'dance';
    wingPose(a, d ? 0.9 : 0, d ? 0.35 : 0, t);
    if (d) a.g.position.y += Math.abs(Math.sin(t * 4 + a.ph)) * 0.35 * a.s;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Wh = 0xf6f4ee, K = 0x24262b;
    const legs = [0.08, -0.08].map(z => limb(g, 0, z, 0.045, 0.82, K));
    B(0.52, 0.3, 0.3, Wh, 0, 0.8, 0, g);
    B(0.26, 0.18, 0.3, Wh, -0.3, 0.86, 0, g);                                  // drooping bustle
    const wings = sideWings(g, 0.02, 1.02, 0.15, 0.46, 0.34, Wh);
    wings.forEach(w => B(0.12, 0.052, 0.14, K, -0.12, 0, w.userData.side * 0.4, w)); // black wing tips
    const h = grp(0.22, 1.05, 0, 0, 1, g);
    B(0.06, 0.46, 0.06, Wh, 0.03, 0, 0, h);                                    // long neck
    B(0.15, 0.11, 0.1, Wh, 0.06, 0.44, 0, h);
    B(0.09, 0.035, 0.095, 0xd0302a, 0.05, 0.55, 0, h);                         // red crown
    pairZ(0.051, z => B(0.07, 0.05, 0.01, K, 0.08, 0.44, z, h));               // black cheeks
    B(0.2, 0.035, 0.035, 0xc8a050, 0.22, 0.46, 0, h);                          // long dagger beak
    pairZ(0.052, z => B(0.025, 0.025, 0.012, 0xe8c23a, 0.1, 0.49, z, h));      // yellow eye
    return { g, head: h, legs, wings, legH: 0.82, s };
  }
});

/* ── Huyền thoại ─────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'javan_rhino', speed: 0.55, r: 0.95, reach: 1.3, editor: editor('#8a8a84', null),
  behavior: (a, w) => [['idle', 3], ['wander', 2], ['graze', 4], ['rest', 2], ['goDrink', 1.5 * w]],
  model: s => quadruped(s, {
    coat: 0x8a8a84, body: [1.4, 0.78, 0.8], legH: 0.4, legW: 0.26, headSize: [0.56, 0.46, 0.5], headAt: [0.76, 0.92], tail: [0.2, 0.06, 0x6e6e68],
    build(g, h) {
      const F = 0x6e6e68, T = 0x9a9a94;
      // Skin folds over the shoulders, the hips and the neck: the "armour plates" look
      B(0.05, 0.82, 0.84, F, 0.3, 0.3, 0, g);
      B(0.05, 0.82, 0.84, F, -0.34, 0.3, 0, g);
      B(0.04, 0.5, 0.54, F, -0.06, 0.18, 0, h);
      for (let i = 0; i < 4; i++) pairZ(0.405, z => B(0.14, 0.08, 0.02, T, -0.5 + i * 0.32, 0.6 + (i % 2) * 0.16, z, g)); // mosaic skin
      B(0.12, 0.17, 0.11, 0x9a8e78, 0.5, 0.1, 0, h).rotation.z = -0.15;        // ONE small horn
      B(0.12, 0.1, 0.2, 0x7e7e78, 0.44, -0.26, 0, h);                          // pointed upper lip
      pairZ(0.24, z => { B(0.08, 0.14, 0.1, F, -0.08, 0.24, z, h); B(0.03, 0.04, 0.06, 0x4a4a46, -0.08, 0.38, z, h); }); // tufted ears
      shinyEyes(h, 0.43, -0.03, 0.22, 0.045);
    }
  })
});

const AMUR = kit.patternMat('amur_leopard', 32, 32, (c, w, h) => {
  // Pale winter coat with large, widely spaced rosettes (a ring of dark spots round a darker gold)
  c.fillStyle = '#ecd29a'; c.fillRect(0, 0, w, h);
  [[5, 5], [21, 4], [13, 15], [28, 17], [5, 24], [21, 27]].forEach(([x, y]) => {
    c.fillStyle = '#d9a85a'; c.fillRect(x - 1, y - 1, 4, 4);
    c.fillStyle = '#3a2a1c';
    [[-3, -1], [-1, -3], [3, -2], [4, 1], [2, 4], [-2, 3]].forEach(([dx, dy]) => c.fillRect((x + dx + w) % w, (y + dy + h) % h, 2, 2));
  });
});
Registry.defineAnimal({
  id: 'amur_leopard', speed: 1.3, r: 0.8, reach: 1.15, editor: editor('#ecd29a', null),
  behavior: a => [['wander', 3], ['idle', 2.5], ['run', 1], ['rest', a.state === 'rest' ? 0.5 : 2]],
  model: s => quadruped(s, {
    coat: AMUR, body: [1.4, 0.58, 0.58], legH: 0.48, legW: 0.21, headSize: [0.5, 0.48, 0.56], headAt: [0.76, 1.1], tail: [1.05, 0.16, 0xe6c488],
    build(g, h, parts) {
      const K = 0x3a2a1c;
      [-0.3, -0.58, -0.86].forEach(x => B(0.07, 0.18, 0.18, K, x, -0.09, 0, parts.tail)); // dark rings on the thick tail
      parts.legs.forEach(l => B(0.24, 0.08, 0.26, 0xecd29a, 0.02, -0.48, 0, l)); // big snow paws
      B(0.18, 0.2, 0.38, W, 0.36, -0.36, 0, h);                                // white muzzle
      pairZ(0.24, z => B(0.06, 0.14, 0.12, W, 0.3, -0.24, z, h));              // fluffy cheeks
      B(0.05, 0.07, 0.12, 0x8a5a4a, 0.46, -0.26, 0, h);                        // nose
      pairZ(0.22, z => { B(0.1, 0.14, 0.14, 0xecd29a, 0.0, 0.24, z, h); B(0.02, 0.12, 0.12, K, -0.05, 0.25, z, h); }); // ears, black backs
      pairZ(0.13, z => B(0.04, 0.04, 0.04, K, 0.405, 0.16, z, h));             // spots on the brow
      shinyEyes(h, 0.4, 0.02, 0.15, 0.055);
    }
  })
});

Registry.defineAnimal({
  id: 'kakapo', speed: 0.6, r: 0.35, reach: 0.6, editor: editor('#6a9a3a', null),
  behavior: () => [['wander', 3], ['idle', 2.5], ['graze', 2], ['boom', 0.8], ['rest', 1.5]],
  pose(a, moving, t) {
    // It cannot fly: on 'boom' it puffs up and flaps its short wings anyway
    const b = a.state === 'boom';
    wingPose(a, b ? 0.6 : 0, b ? 0.3 : 0, t);
    a.puff.scale.setScalar(damp(a.puff.scale.x, b ? 1.15 + Math.sin(t * 3) * 0.05 : 1, 4, 0.05));
    if (moving) a.g.rotation.z = Math.sin(t * 9 + a.ph) * 0.12;               // waddle
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Gr = 0x6a9a3a, Gd = 0x3e6424, Y = 0xb8c050;
    const legs = [0.09, -0.09].map(z => limb(g, 0.02, z, 0.07, 0.16, 0x9a8e88));
    const puff = grp(0, 0.14, 0, 0, 1, g);
    B(0.5, 0.42, 0.44, Gr, 0, 0, 0, puff);                                     // chunky round body
    B(0.26, 0.32, 0.46, Y, 0.14, 0.02, 0, puff);                               // yellow-green breast
    for (let i = 0; i < 3; i++) B(0.46, 0.02, 0.45, Gd, -0.03, 0.18 + i * 0.08, 0, puff); // dark barring
    B(0.2, 0.06, 0.22, Gr, -0.32, 0.18, 0, puff);                              // short tail
    const wings = sideWings(g, 0.02, 0.48, 0.23, 0.26, 0.3, Gr);
    const h = grp(0.2, 0.52, 0, 0, 1, g);
    B(0.3, 0.28, 0.32, Gr, 0.02, 0.0, 0, h);
    B(0.04, 0.22, 0.3, Y, 0.17, 0.0, 0, h);                                    // owl-like face disc
    pairZ(0.12, z => B(0.06, 0.02, 0.06, 0xd8d0a0, 0.2, 0.06, z, h));          // whisker feathers
    B(0.08, 0.1, 0.08, 0xd8d0c0, 0.21, 0.02, 0, h); B(0.05, 0.05, 0.05, 0xd8d0c0, 0.24, -0.02, 0, h); // hooked pale beak
    shinyEyes(h, 0.195, 0.14, 0.08, 0.045);
    return { g, head: h, legs, wings, puff, legH: 0.16, s };
  }
});

Registry.defineAnimal({
  id: 'philippine_eagle', speed: 0.8, r: 0.45, reach: 0.75, editor: editor('#6a4a2a', null),
  behavior: () => [['idle', 3], ['wander', 2.5], ['spread', 1], ['rest', 1.5]],
  headPose: (a, m, t) => [0.8, a.state === 'spread' ? 0.25 : Math.sin(t * 0.6 + a.ph) * 0.05],
  pose(a, moving, t) {
    const sp = a.state === 'spread';
    wingPose(a, sp ? 1 : 0, sp ? 0.12 : 0, t);
    a.crest.rotation.z = damp(a.crest.rotation.z, sp ? -0.35 : 0, 4, 0.05);  // the crest stands up
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Br = 0x6a4a2a, Cr = 0xf2ead8, Bg = 0x7a8a9a;
    const legs = [0.09, -0.09].map(z => limb(g, 0, z, 0.07, 0.3, 0xe8c040));
    B(0.48, 0.46, 0.38, Br, -0.02, 0.28, 0, g);
    B(0.2, 0.4, 0.32, Cr, 0.16, 0.3, 0, g);                                    // cream chest
    B(0.34, 0.06, 0.24, Br, -0.36, 0.34, 0, g);                                // tail
    [-0.28, -0.42].forEach(x => B(0.04, 0.065, 0.25, 0x3a2a1a, x, 0.34, 0, g)); // tail bars
    const wings = sideWings(g, 0.0, 0.66, 0.2, 0.56, 0.36, Br);
    const h = grp(0.16, 0.76, 0, 0, 1, g);
    B(0.26, 0.26, 0.26, Cr, 0.02, 0, 0, h);
    const crest = grp(-0.06, 0.2, 0, 0, 1, h);                                 // shaggy mane of long feathers
    [[0.0, 0.0, -0.55], [-0.06, -0.03, -0.9], [-0.1, -0.1, -1.2]].forEach(([x, y, r]) => B(0.06, 0.22, 0.3, 0xc8a070, x, y, 0, crest).rotation.z = r);
    [0.11, -0.11].forEach(z => B(0.05, 0.16, 0.06, 0x3a2a1a, -0.08, -0.02, z, crest).rotation.z = -0.8);
    B(0.14, 0.17, 0.1, Bg, 0.17, -0.02, 0, h);                                 // huge, high, arched blue-grey beak
    B(0.06, 0.09, 0.07, 0x5a6a7a, 0.25, -0.08, 0, h);                          // hooked tip
    pairZ(0.1, z => { B(0.04, 0.06, 0.06, 0x9ab0c8, 0.1, 0.08, z, h); B(0.02, 0.03, 0.03, EYE, 0.12, 0.09, z, h); }); // blue-grey eyes
    return { g, head: h, legs, wings, crest, legH: 0.3, s };
  }
});
