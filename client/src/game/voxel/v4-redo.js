/**
 * Voxel look, set 4: the beasts redrawn to read from the card duel's camera next to their card art (2026-12-12),
 * worst first. Listed last in species-voxel.js: these win. Each returns the handles and pivots of the model it
 * replaces (species.js or wire-data), so the species' own pose code and the duel's motions keep working.
 * Every part is a plain shared-colour box: the rigid skin folds a model into one mesh, one material, one draw.
 * Budget: ≤ ~900 triangles (75 boxes) a small or medium beast.
 */
import { B, grp, limb, mergeParts, vertexColorMat } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01;           // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE, W = 0xf4f3ef;

/** Eyes on the head's side faces (|z| = half): a dark square with a white glint towards the front. */
function sideEyes(h, x, y, half, size) {
  pairZ(half, z => {
    const s = Math.sign(z);
    B(size, size, 0.012, EYE, x, y, z, h);
    B(size * 0.4, size * 0.4, 0.012, W, x + size * 0.18, y + size * 0.45, z + s * P1, h);
  });
}

/** Two folded wings (flapWings: groups at the body sides, rotation.x = side · angle; `draw(w, side)` adds the boxes). */
function wingPair(g, x, y, z, draw) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g), side = i ? -1 : 1;
    w.userData.side = side;
    draw(w, side);
    return w;
  });
}

/* ── the jellyfish: opaque now (a see-through body had no solid part: the duel measured nothing and drew nothing) ── */
function jellyfish(s) {
  // a round see-through bell: a dome of steps, its rim paler than its top (thin there, so lighter), four pink rings and
  // a bright core glowing inside; five wavy strands and a frilly mouth arm hanging under it
  const g = grp(0, 0, 0, 0, s, null), Rim = 0xf3e4fb, L1 = 0xe2c4f6, L2 = 0xd3aaf0, Top = 0xc996ea, Pk = 0xf3a6d6, Core = 0xfff0ff, St = 0xe6ccf8;
  const bell = grp(0, 0, 0, 0, 1, g);                                   // scaled to pulse
  B(0.66, 0.05, 0.66, Rim, 0, 0, 0, bell);                              // the thin pale rim
  B(0.6, 0.1, 0.6, L1, 0, 0.05, 0, bell);                               // the dome, step by step
  B(0.52, 0.1, 0.52, L2, 0, 0.15, 0, bell);
  B(0.42, 0.08, 0.42, L2, 0, 0.25, 0, bell);
  B(0.3, 0.06, 0.3, Top, 0, 0.33, 0, bell);
  B(0.14, 0.03, 0.14, Core, 0, 0.39, 0, bell);                          // the glowing core seen through the top
  [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].forEach(([x, z]) => B(0.07, 0.02, 0.07, Pk, x, 0.34, z, bell)); // four pink rings
  [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].forEach(([x, z]) => B(0.12, 0.04, 0.12, Rim, x, -0.03, z, bell)); // scallops under the rim
  B(0.3, 0.06, 0.3, Core, 0, -0.04, 0, bell);                           // the glow under the bell
  const head = grp(0, 0, 0, 0, 1, g);
  const tentacles = [0, 1, 2, 3, 4].map(i => {                          // five wavy strands from the rim
    const a = i / 5 * Math.PI * 2, x = Math.cos(a) * 0.22, z = Math.sin(a) * 0.22;
    const tn = grp(x, 0, z, 0, 1, g), len = 0.6 + (i % 2) * 0.12;
    for (let k = 0; k < 4; k++) B(0.035, len / 4 + 0.01, 0.035, St, (k % 2 ? 0.025 : -0.01), -len * (k + 1) / 4, 0, tn);
    return tn;
  });
  const arm = grp(0, 0, 0, 0, 1, g);                                    // the frilly mouth arm in the middle
  B(0.08, 0.4, 0.08, Pk, 0, -0.42, 0, arm);
  B(0.13, 0.06, 0.13, Pk, 0, -0.2, 0, arm);
  B(0.11, 0.06, 0.11, Pk, 0.01, -0.36, 0, arm);
  tentacles.push(arm);
  // one glowing material for the whole animal (the pose sets its emissiveIntensity), its colours in the vertices
  const skin = vertexColorMat().clone();
  skin.emissive.setHex(0xe0a0f0); skin.emissiveIntensity = 0;
  [bell, ...tentacles].forEach((part, i) => {
    const m = mergeParts(part, 'v4|jellyfish2|' + i); if (m) m.material = skin;
  });
  return { g, head, legs: [], legH: 0, s, skin, core: skin, bell, tentacles };
}

/* ── the starter animals: on the first cards and at home ── */

/** A rooster: chestnut body, golden hackles and saddle, a dark green sickle tail, a red serrated comb and wattle. */
function chicken(s) {
  const g = grp(0, 0, 0, 0, s, null), Rb = 0xb5562a, Rh = 0xc8642c, Gd = 0xe8a23e, Gk = 0x1f4a3c, K = 0x23282a, Y = 0xf2b13c, R = 0xd8342c;
  const legs = [0.07, -0.07].map(z => {
    const l = limb(g, 0, z, 0.04, 0.18, Y);
    B(0.11, 0.02, 0.06, Y, 0.03, -0.18, 0, l);                          // toes
    return l;
  });
  B(0.36, 0.26, 0.28, Rb, 0, 0.16, 0, g);                               // body: y 0.16..0.42
  B(0.1, 0.2, 0.24, K, 0.15, 0.16, 0, g);                               // dark breast
  B(0.24, 0.03, 0.22, Gd, -0.05, 0.42, 0, g);                           // golden saddle
  B(0.12, 0.08, 0.2, Gd, -0.15, 0.36, 0, g);
  // the sickle tail: feathers rising from the rump and arching over backwards, dark green over black
  const tail = grp(-0.16, 0.36, 0, 0, 1, g);
  tail.rotation.z = 0.25;
  B(0.08, 0.2, 0.16, K, -0.02, 0, 0, tail);
  pairZ(0.05, z => B(0.06, 0.26, 0.05, Gk, -0.05, 0.04, z, tail));
  B(0.06, 0.3, 0.05, Gk, -0.02, 0.06, 0, tail);
  B(0.12, 0.05, 0.05, Gk, -0.1, 0.3, 0, tail);                         // the arching tips
  pairZ(0.05, z => B(0.1, 0.05, 0.05, Gk, -0.12, 0.24, z, tail));
  const h = grp(0.15, 0.4, 0, 0, 1, g);
  B(0.16, 0.16, 0.18, Gd, 0, -0.06, 0, h);                              // golden neck hackles
  B(0.15, 0.14, 0.15, Rh, 0.03, 0.08, 0, h);                            // head: y 0.08..0.22
  B(0.07, 0.035, 0.06, Y, 0.13, 0.13, 0, h);                            // beak
  B(0.05, 0.03, 0.05, 0xd99a2c, 0.12, 0.1, 0, h);
  B(0.13, 0.025, 0.04, R, 0.03, 0.22, 0, h);                            // comb: a base and three points
  [[0.08, 0.06], [0.03, 0.08], [-0.02, 0.06]].forEach(([x, hh]) => B(0.04, hh, 0.04, R, x, 0.24, 0, h));
  B(0.04, 0.07, 0.04, R, 0.1, 0.04, 0, h);                              // wattle
  sideEyes(h, 0.06, 0.15, 0.076, 0.035);
  const wings = wingPair(g, -0.01, 0.38, 0.14, (w, sd) => {
    B(0.26, 0.14, 0.04, 0x8a3c1e, 0, -0.14, sd * 0.02, w);              // folded wing
    B(0.1, 0.06, 0.045, K, -0.08, -0.14, sd * 0.02, w);                 // dark flight feathers
  });
  return { g, head: h, legs, wings, legH: 0.18, s };
}

/** A pig: pink, a pale belly, big ears tipped forward, a wide snout with nostrils, a curly tail, muddy trotters. */
function pig(s) {
  // read from above: a rounded pink body (shoulders and hips stepped in), a snout disc standing out in front, big
  // floppy ears over the eyes, a curly tail on the rump, the belly and lower sides a shade darker
  const g = grp(0, 0, 0, 0, s, null), P = 0xf2aca8, Pl = 0xf8c4be, P2 = 0xdc8e8c, Sn = 0xe8828a, Sr = 0xd06a74, N = 0x7a3a3e, Mud = 0x8a6448, LH = 0.246;
  const legs = [[0.3, 0.16], [0.3, -0.16], [-0.3, 0.16], [-0.3, -0.16]].map(([x, z]) => {
    const l = limb(g, x, z, 0.13, LH, P2);
    B(0.14, 0.06, 0.14, Mud, 0, -LH, 0, l);                             // muddy trotter
    return l;
  });
  B(0.8, 0.36, 0.5, P, -0.02, 0.24, 0, g);                               // body: y 0.24..0.6
  B(0.66, 0.08, 0.42, P, -0.02, 0.6, 0, g);                              // rounded back (one step in)
  B(0.44, 0.03, 0.2, Pl, -0.04, 0.68, 0, g);                             // the light along the spine
  B(0.06, 0.28, 0.4, P, -0.44, 0.28, 0, g);                              // rounded rump
  B(0.06, 0.28, 0.4, P, 0.4, 0.28, 0, g);                                // rounded chest
  B(0.7, 0.06, 0.46, P2, -0.02, 0.22, 0, g);                             // darker belly
  pairZ(0.25 + P1 / 2, z => B(0.62, 0.1, 0.02, P2, -0.02, 0.26, z, g));  // and lower sides
  // a curly tail: a little spiral standing on the rump
  [[-0.48, 0.5, 0], [-0.52, 0.56, 0], [-0.5, 0.62, 0.035], [-0.46, 0.6, 0.06], [-0.47, 0.55, 0.05]].forEach(([x, y, z]) => B(0.045, 0.045, 0.045, Sr, x, y, z, g));
  const h = grp(0.365, 0.678, 0, 0, 1, g);
  B(0.3, 0.3, 0.4, P, 0.06, -0.3, 0, h);                                 // head: y 0.378..0.678 world, front x 0.21
  B(0.08, 0.2, 0.26, Sn, 0.25, -0.28, 0, h);                             // the snout disc, standing out
  B(0.03, 0.22, 0.28, Sr, 0.2, -0.29, 0, h);                             // its darker rim
  pairZ(0.06, z => B(0.02, 0.07, 0.06, N, 0.29 + P1, -0.22, z, h));      // nostrils
  B(0.02, 0.02, 0.18, Sr, 0.22, -0.31, 0, h);                            // smile
  pairZ(0.13, z => {                                                     // big ears: up from the crown, flopping forward over the eyes
    const e = grp(0.02, 0.0, z, 0, 1, h);
    e.rotation.z = -0.9; e.rotation.x = -Math.sign(z) * 0.25;
    B(0.06, 0.12, 0.15, P, 0, 0, 0, e);
    B(0.05, 0.12, 0.13, P2, 0.005, 0.11, 0, e);
  });
  pairZ(0.1, z => { B(0.02, 0.05, 0.04, EYE, 0.21 + P1, -0.12, z, h); B(0.02, 0.02, 0.02, W, 0.21 + P1 * 2, -0.09, z - Math.sign(z) * 0.01, h); });
  pairZ(0.16, z => B(0.02, 0.05, 0.06, Pl, 0.21 + P1, -0.24, z, h));    // cheeks
  return { g, head: h, legs, legH: LH, s };
}

/** A sheep: a cream fleece of lumps, a pale face with a pink nose, ears out sideways, dark hooves. */
function sheep(s) {
  const g = grp(0, 0, 0, 0, s, null), Wo = 0xf6eedc, Wd = 0xe0d2b6, F = 0xeadfd2, Lg = 0xd8cdbc, Hf = 0x4a4038, LH = 0.34;
  const legs = [[0.26, 0.16], [0.26, -0.16], [-0.26, 0.16], [-0.26, -0.16]].map(([x, z]) => {
    const l = limb(g, x, z, 0.1, LH, Lg);
    B(0.11, 0.06, 0.11, Hf, 0, -LH, 0, l);                              // hoof
    return l;
  });
  B(0.76, 0.42, 0.52, Wo, 0, 0.3, 0, g);                                 // fleece: y 0.3..0.72
  // curls all over the fleece in two shades, standing out of every face, so its outline is a cloud and not a box
  [[0.24, 0.1], [0, -0.12], [-0.24, 0.12], [0.24, -0.14], [0, 0.14], [-0.24, -0.1]].forEach(([x, z], i) =>
    B(0.2, 0.06 + (i % 3) * 0.025, 0.2, i % 2 ? Wd : Wo, x, 0.72, z, g)); // the back
  [[0.22, 0.42], [-0.04, 0.5], [-0.26, 0.4], [0.06, 0.34], [-0.18, 0.56]].forEach(([x, y], i) =>
    pairZ(0.27, z => B(0.18, 0.14, 0.05, (i + (z > 0 ? 1 : 0)) % 2 ? Wd : Wo, x, y, z, g))); // the flanks
  [[0.36, 0.5, 0.12], [0.36, 0.38, -0.1], [-0.4, 0.5, -0.1], [-0.4, 0.36, 0.1]].forEach(([x, y, z], i) =>
    B(0.06, 0.16, 0.2, i % 2 ? Wd : Wo, x, y, z, g));                    // chest and rump
  B(0.1, 0.1, 0.12, Wo, -0.46, 0.58, 0, g);                             // stubby tail
  const h = grp(0.48, 0.76, 0, 0, 1, g);
  B(0.26, 0.28, 0.24, F, 0.06, -0.24, 0, h);                            // pale face
  B(0.12, 0.13, 0.18, 0xf3e4d8, 0.18, -0.26, 0, h);                     // muzzle
  B(0.02, 0.05, 0.09, 0xc98482, 0.245, -0.18, 0, h);                    // pink nose
  B(0.24, 0.1, 0.3, Wo, -0.02, 0.0, 0, h);                              // woolly cap
  pairZ(0.18, z => { B(0.1, 0.05, 0.14, F, 0.0, -0.08, z, h); B(0.06, 0.012, 0.08, 0xecb4b0, 0.0, -0.03, z, h); }); // ears, pink inside
  sideEyes(h, 0.1, -0.14, 0.121, 0.045);
  return { g, head: h, legs, tail: null, legH: LH, s };
}

/** A mallard drake: green head, white collar, chestnut breast, grey body, blue wing patch, black curled tail. */
function duck(s) {
  const g = grp(0, 0, 0, 0, s, null), Gn = 0x2f8a56, Gd = 0x226b42, Br = 0x8a4a2e, Gy = 0xc4beb2, Bk = 0x8c7f6c, Bu = 0x3a5fc8, K = 0x26272b, O = 0xf09a32, Bill = 0xe8c23a;
  const legs = [0.08, -0.08].map(z => {
    const l = limb(g, -0.02, z, 0.05, 0.14, O);
    B(0.1, 0.02, 0.09, O, 0.03, -0.14, 0, l);                           // webbed foot
    return l;
  });
  B(0.46, 0.24, 0.32, Gy, -0.02, 0.12, 0, g);                           // grey body: y 0.12..0.36
  B(0.12, 0.22, 0.3, Br, 0.18, 0.13, 0, g);                             // chestnut breast
  B(0.34, 0.04, 0.26, Bk, -0.06, 0.36, 0, g);                           // brown back
  pairZ(0.162, z => {
    B(0.3, 0.12, 0.02, Bk, -0.08, 0.22, z, g);                          // folded wing
    B(0.1, 0.04, 0.025, Bu, -0.1, 0.26, z, g);                          // blue patch with white edges
    B(0.12, 0.012, 0.024, W, -0.1, 0.3, z, g);
    B(0.12, 0.012, 0.024, W, -0.1, 0.25, z, g);
  });
  B(0.1, 0.1, 0.2, W, -0.27, 0.18, 0, g);                               // white tail
  B(0.08, 0.06, 0.12, K, -0.27, 0.28, 0, g);                            // black rump and the curl
  B(0.04, 0.07, 0.04, K, -0.27, 0.34, 0, g).rotation.z = -0.6;
  const h = grp(0.19, 0.34, 0, 0, 1, g);
  B(0.12, 0.03, 0.14, W, 0, -0.02, 0, h);                               // white collar
  B(0.11, 0.12, 0.12, Gn, 0, 0.01, 0, h);                               // neck
  B(0.2, 0.17, 0.18, Gn, 0.03, 0.11, 0, h);                             // head: y 0.11..0.28
  B(0.12, 0.03, 0.14, Gd, 0.02, 0.27, 0, h);                            // darker crown
  B(0.13, 0.05, 0.11, Bill, 0.18, 0.13, 0, h);                          // bill and its dark nail
  B(0.03, 0.03, 0.06, 0x3a3a2a, 0.24, 0.15, 0, h);
  sideEyes(h, 0.09, 0.2, 0.091, 0.035);
  return { g, head: h, legs, legH: 0.14, s };
}

/** A wild rabbit: brown agouti, a pale belly and muzzle, tall ears with dark tips and pink inside, a white puff tail. */
function rabbit(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x9a7a5a, Bd = 0x7a5c40, Bl = 0xdcc6a4, Pk = 0xe9a3aa;
  const legs = [
    ...[0.082, -0.082].map(z => limb(g, 0.2, z, 0.06, 0.128, Br)),     // forelegs
    ...[0.13, -0.13].map(z => { const l = limb(g, -0.1, z, 0.08, 0.092, Br); B(0.17, 0.03, 0.07, Bd, 0.05, -0.092, 0, l); return l; }), // hind feet
  ];
  B(0.34, 0.24, 0.26, Br, -0.03, 0.1, 0, g);                            // body: y 0.1..0.34
  pairZ(0.13, z => B(0.18, 0.2, 0.04, Br, -0.11, 0.1, z, g));           // round haunches
  B(0.14, 0.22, 0.22, Br, 0.14, 0.12, 0, g);                            // chest
  B(0.3, 0.03, 0.2, Bl, 0, 0.09, 0, g);                                 // pale belly
  B(0.26, 0.03, 0.14, Bd, -0.06, 0.34, 0, g);                           // darker back
  const tail = grp(-0.2, 0.31, 0, 0, 1, g);
  B(0.08, 0.08, 0.1, W, -0.03, -0.06, 0, tail);                         // white puff
  const h = grp(0.2, 0.42, 0, 0, 1, g);
  B(0.2, 0.17, 0.18, Br, 0.03, -0.06, 0, h);                            // head: y -0.06..0.11
  B(0.06, 0.08, 0.12, Bl, 0.13, -0.07, 0, h);                           // muzzle
  B(0.02, 0.03, 0.04, Pk, 0.16, 0.0, 0, h);                             // pink nose
  sideEyes(h, 0.06, 0.01, 0.091, 0.05);
  pairZ(0.045, z => {                                                   // tall ears leaning back and out
    const e = grp(-0.01, 0.1, z, 0, 1, h);
    e.rotation.z = 0.18; e.rotation.x = Math.sign(z) * -0.12;
    B(0.06, 0.24, 0.06, Br, 0, 0, 0, e);
    B(0.012, 0.18, 0.04, Pk, 0.03, 0.03, 0, e);
    B(0.065, 0.05, 0.065, Bd, 0, 0.22, 0, e);
  });
  return { g, head: h, legs, tail, legH: 0.11, s };
}

/* ── batch 2 ── */

/** Black patches standing P1 proud of a face: rects [x, y, z, dx, dy, dz] (dx/dz 0.02 on a side, dy 0.02 on top). */
const patches = (g, col, list) => list.forEach(([x, y, z, dx, dy, dz]) => B(dx, dy, dz, col, x, y, z, g));

/** A Holstein cow: white with black patches, a black head with a white blaze, pink muzzle and udder, short horns. */
function cow(s) {
  const g = grp(0, 0, 0, 0, s, null), Wc = 0xf4f0e6, K = 0x2b2622, Pk = 0xe9b3a8, Hf = 0x3a3028, LH = 0.5;
  const legs = [[0.44, 0.2], [0.44, -0.2], [-0.44, 0.2], [-0.44, -0.2]].map(([x, z]) => {
    const l = limb(g, x, z, 0.16, LH, Wc);
    B(0.17, 0.07, 0.17, Hf, 0, -LH, 0, l);                              // hoof
    return l;
  });
  B(1.3, 0.62, 0.62, Wc, 0, 0.48, 0, g);                                // body: y 0.48..1.1, z ±0.31
  B(1.1, 0.05, 0.52, Wc, -0.02, 1.1, 0, g);                             // the back's round top
  const zs = 0.31 + P1 / 2, zo = 0.02;
  patches(g, K, [                                                       // patches over the flanks and the back
    [-0.36, 0.62, zs, 0.34, 0.36, zo], [-0.22, 0.86, zs, 0.2, 0.16, zo], [0.26, 0.74, zs, 0.24, 0.3, zo],
    [-0.1, 0.56, -zs, 0.4, 0.3, zo], [0.34, 0.8, -zs, 0.18, 0.22, zo], [-0.44, 0.84, -zs, 0.18, 0.2, zo],
    [-0.3, 1.14, 0.06, 0.36, 0.02, 0.3], [0.2, 1.14, -0.1, 0.24, 0.02, 0.22], [0.66, 0.7, 0.06, 0.02, 0.24, 0.24],
  ]);
  B(0.3, 0.14, 0.32, Pk, -0.28, 0.36, 0, g);                            // udder and its teats
  pairZ(0.08, z => B(0.04, 0.06, 0.04, Pk, -0.24, 0.3, z, g));
  const tail = grp(-0.65, 1.04, 0, 0, 1, g);
  B(0.05, 0.5, 0.05, Wc, -0.03, -0.5, 0, tail);                         // a hanging tail with a black tuft
  B(0.09, 0.14, 0.09, K, -0.03, -0.62, 0, tail);
  const h = grp(0.7, 1.06, 0, 0, 1, g);
  B(0.36, 0.42, 0.36, K, 0.08, -0.32, 0, h);                            // black head: front x 0.26
  B(0.02, 0.32, 0.12, Wc, 0.26 + P1, -0.2, 0, h);                       // white blaze
  B(0.16, 0.2, 0.34, Pk, 0.32, -0.36, 0, h);                            // pink muzzle and nostrils
  pairZ(0.09, z => B(0.02, 0.05, 0.05, 0x8a5a52, 0.4 + P1, -0.26, z, h));
  pairZ(0.24, z => { B(0.1, 0.08, 0.16, K, 0.02, 0.0, z, h); B(0.06, 0.012, 0.1, Pk, 0.02, 0.08, z, h); }); // ears, pink inside
  pairZ(0.14, z => { B(0.06, 0.12, 0.06, 0xe6dcc0, 0.04, 0.1, z, h); B(0.06, 0.05, 0.06, 0xe6dcc0, 0.04, 0.2, z * 1.3, h); }); // horns curving out
  sideEyes(h, 0.16, -0.08, 0.181, 0.06);
  return { g, head: h, legs, tail, legH: LH, s };
}

/** A mountain goat: brown with a dark stripe and dark legs, a pale belly, a beard, long ridged horns swept back. */
function goat(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x8f6c48, Bd = 0x5a4632, Bl = 0xcdb894, Hn = 0x6b5a48, LH = 0.42;
  const legs = [[0.27, 0.12], [0.27, -0.12], [-0.27, 0.12], [-0.27, -0.12]].map(([x, z]) => {
    const l = limb(g, x, z, 0.1, LH, Br);
    B(0.105, 0.2, 0.105, Bd, 0, -LH, 0, l);                             // dark lower legs and hooves
    return l;
  });
  B(0.78, 0.4, 0.38, Br, 0, 0.36, 0, g);                                // body: y 0.36..0.76
  B(0.6, 0.03, 0.3, Bl, 0, 0.34, 0, g);                                 // pale belly
  B(0.8, 0.04, 0.1, Bd, 0, 0.76, 0, g);                                 // dark stripe along the back
  B(0.22, 0.42, 0.24, Br, 0.32, 0.6, 0, g);                             // neck
  B(0.06, 0.2, 0.25, Bd, 0.42, 0.66, 0, g);                             // dark throat
  const tail = grp(-0.39, 0.74, 0, 0, 1, g);
  B(0.1, 0.12, 0.08, Bd, -0.03, -0.02, 0, tail);                        // short tail, flicked up
  const h = grp(0.46, 0.94, 0, 0, 1, g);
  B(0.26, 0.24, 0.24, Br, 0.04, -0.12, 0, h);                           // head
  B(0.16, 0.16, 0.18, Bl, 0.2, -0.18, 0, h);                            // pale muzzle
  B(0.02, 0.04, 0.08, 0x3a2e24, 0.28 + P1, -0.08, 0, h);                // nose
  B(0.08, 0.16, 0.08, Bl, 0.2, -0.32, 0, h);                            // beard
  pairZ(0.15, z => B(0.12, 0.05, 0.12, Br, 0.0, -0.02, z, h));          // ears out sideways
  pairZ(0.06, z => {                                                    // long ridged horns sweeping up and back
    const hn = grp(0.02, 0.1, z, 0, 1, h);
    hn.rotation.z = 0.35; hn.rotation.x = Math.sign(z) * -0.18;
    B(0.07, 0.16, 0.07, Hn, 0, 0, 0, hn);
    B(0.065, 0.14, 0.065, Hn, -0.05, 0.14, 0, hn).rotation.z = 0.6;
    B(0.06, 0.12, 0.06, Hn, -0.15, 0.22, 0, hn).rotation.z = 1.2;
    B(0.075, 0.02, 0.075, 0x8a7a66, 0, 0.08, 0, hn);                    // ridges
    B(0.07, 0.02, 0.07, 0x8a7a66, -0.06, 0.2, 0, hn);
  });
  sideEyes(h, 0.08, -0.06, 0.121, 0.05);
  return { g, head: h, legs, tail, legH: LH, s };
}

/** A capybara: a round brown barrel, a big blunt head with a dark nose, tiny ears, eyes high up, a bird on its back. */
function capybara(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0xa0703f, Bd = 0x7d5530, Bl = 0xb8875a, Y = 0xf2c335, LH = 0.26;
  const legs = [[0.32, 0.18], [0.32, -0.18], [-0.32, 0.18], [-0.32, -0.18]].map(([x, z]) => limb(g, x, z, 0.15, LH, Bd));
  B(0.96, 0.48, 0.54, Br, 0, 0.22, 0, g);                               // barrel: y 0.22..0.7
  B(0.8, 0.06, 0.44, Br, -0.02, 0.7, 0, g);                             // rounded back and rump
  B(0.06, 0.36, 0.44, Br, -0.5, 0.28, 0, g);
  B(0.7, 0.03, 0.4, Bl, 0, 0.2, 0, g);                                  // paler belly
  pairZ(0.27 + P1 / 2, z => B(0.5, 0.2, 0.02, Bd, -0.06, 0.48, z, g));  // shaggy darker flanks
  const h = grp(0.5, 0.66, 0, 0, 1, g);
  B(0.44, 0.34, 0.34, Br, 0.12, -0.26, 0, h);                           // big blunt head: front x 0.34
  B(0.12, 0.2, 0.3, Bl, 0.3, -0.28, 0, h);                              // muzzle
  B(0.04, 0.1, 0.22, 0x3a2a1c, 0.35, -0.16, 0, h);                      // dark nose
  pairZ(0.12, z => B(0.07, 0.07, 0.07, Bd, -0.04, 0.08, z, h));         // tiny round ears
  sideEyes(h, 0.16, -0.04, 0.171, 0.045);
  // a little bird resting on its back: everyone likes to sit on a capybara
  B(0.14, 0.09, 0.1, Y, -0.12, 0.76, 0, g);
  B(0.08, 0.08, 0.08, Y, -0.04, 0.82, 0, g);
  B(0.04, 0.025, 0.03, 0xe8893c, 0.015, 0.85, 0, g);
  B(0.1, 0.03, 0.06, 0xd9a826, -0.2, 0.82, 0, g);
  pairZ(0.041, z => B(0.02, 0.02, 0.005, EYE, -0.03, 0.865, z, g));
  return { g, head: h, legs, legH: LH, s };
}

/** A bat seen from above: wings spread wide with dark finger bones and a scalloped edge, tall ears, a pug face. */
function bat(s) {
  const g = grp(0, 0, 0, 0, s, null), Bo = 0x7a5442, Bd = 0x4a3226, Mb = 0x5e4036, Ft = 0x2e2018, Pk = 0xd99a96;
  B(0.3, 0.14, 0.16, Bo, -0.02, 0, 0, g);                               // furry body
  B(0.12, 0.1, 0.12, Bd, -0.2, 0.01, 0, g);                             // tail end
  const h = grp(0.14, 0.04, 0, 0, 1, g);
  B(0.14, 0.13, 0.15, Bo, 0.04, -0.03, 0, h);                           // head
  B(0.04, 0.06, 0.08, Pk, 0.12, -0.01, 0, h);                           // pug nose
  pairZ(0.05, z => { const e = B(0.05, 0.14, 0.05, Bo, 0.02, 0.09, z, h); e.rotation.x = Math.sign(z) * -0.25; B(0.012, 0.1, 0.03, Pk, 0.045, 0.1, z * 1.15, h); }); // tall ears
  sideEyes(h, 0.08, 0.03, 0.076, 0.03);
  pairZ(0.03, z => B(0.02, 0.03, 0.015, W, 0.13, -0.04, z, h));         // two little fangs
  // the wings, flat out along z: a broad membrane in strips across the span, its trailing edge dipping between the
  // finger tips (the scallops), dark finger bones fanning from the wrist on the leading edge
  const TIPS = [[0, -0.2], [0.24, -0.34], [0.42, -0.28], [0.56, -0.1], [0.62, 0.08]];
  const trail = z => {
    for (let i = 1; i < TIPS.length; i++) if (z <= TIPS[i][0]) {
      const [z0, x0] = TIPS[i - 1], [z1, x1] = TIPS[i], k = (z - z0) / (z1 - z0);
      return x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * 0.09;          // straight between the tips, dipping in
    }
    return 0.08;
  };
  const lead = z => (z < 0.46 ? 0.12 : 0.12 - (z - 0.46) * 0.4);
  const wings = wingPair(g, 0, 0.08, 0.07, (w, sd) => {
    for (let z = 0; z < 0.6; z += 0.04) {
      const x0 = trail(z + 0.02), x1 = lead(z + 0.02);
      B(x1 - x0, 0.02, 0.041, Mb, (x0 + x1) / 2, 0, sd * (z + 0.02), w);
    }
    const bone = (x0, z0, x1, z1) => { const b = B(Math.hypot(x1 - x0, z1 - z0), 0.03, 0.025, Ft, (x0 + x1) / 2, 0.006, sd * (z0 + z1) / 2, w); b.rotation.y = -Math.atan2(sd * (z1 - z0), x1 - x0); };
    bone(0.11, 0, 0.11, 0.46); bone(0.11, 0.46, 0.08, 0.62);            // the arm along the leading edge
    for (const [z, x] of TIPS.slice(1, 4)) bone(0.11, 0.3, x + 0.02, z); // fingers fanning from the wrist
    B(0.05, 0.04, 0.05, Ft, 0.13, 0.01, sd * 0.3, w);                   // the thumb claw at the wrist
  });
  return { g, head: h, legs: [], wings, legH: 0, s, wingLift: 0.4, flutter: true };
}

/** A brown bear: warm brown, a shoulder hump, darker legs, a pale muzzle with a black nose, round ears. */
function bear(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x8a5a32, Bd = 0x5e3a1e, Bm = 0xc89a6a, Bl = 0xa06c3e, LH = 0.6;
  const legs = [[0.5, 0.28], [0.5, -0.28], [-0.5, 0.28], [-0.5, -0.28]].map(([x, z]) => {
    const l = limb(g, x, z, 0.3, LH, Bd);
    B(0.36, 0.08, 0.32, Bd, 0.04, -LH, 0, l);                           // broad paw
    pairZ(0.08, zz => B(0.04, 0.03, 0.04, 0xe8dcc8, 0.22, -LH + 0.02, zz, l)); // claws
    return l;
  });
  B(1.5, 0.82, 0.9, Br, 0, 0.48, 0, g);                                 // body: y 0.48..1.3
  B(0.5, 0.16, 0.74, Br, 0.38, 1.3, 0, g);                              // shoulder hump
  B(0.6, 0.06, 0.72, Bl, -0.3, 1.3, 0, g);                              // the rump's round top
  pairZ(0.45 + P1 / 2, z => B(0.9, 0.3, 0.02, Bl, -0.1, 0.9, z, g));    // lighter fur along the sides
  B(1.2, 0.04, 0.7, Bd, 0, 0.46, 0, g);                                 // darker belly
  B(0.16, 0.16, 0.2, Br, -0.78, 1.0, 0, g);                             // stubby tail
  const h = grp(0.76, 1.0, 0, 0, 1, g);
  B(0.56, 0.6, 0.66, Br, 0.18, -0.32, 0, h);                            // head: front x 0.46
  B(0.24, 0.26, 0.36, Bm, 0.52, -0.36, 0, h);                           // pale muzzle
  B(0.1, 0.1, 0.18, 0x231a14, 0.66, -0.2, 0, h);                        // black nose
  B(0.02, 0.03, 0.12, 0x3a2a1c, 0.64 + P1, -0.3, 0, h);                 // mouth line
  pairZ(0.26, z => { B(0.14, 0.18, 0.16, Br, 0.08, 0.24, z, h); B(0.03, 0.1, 0.1, Bd, 0.15 + P1, 0.27, z, h); }); // round ears
  sideEyes(h, 0.36, 0.02, 0.331, 0.07);
  return { g, head: h, legs, legH: LH, s };
}

/* ── batch 3 ── */

/** A polar bear: cream white, a long neck and a smaller head than the brown bear, black nose and eyes, big paws. */
function polar_bear(s) {
  const g = grp(0, 0, 0, 0, s, null), Wh = 0xf2ede0, Ws = 0xdcd4c0, K = 0x232326, LH = 0.62;
  const legs = [[0.5, 0.28], [0.5, -0.28], [-0.54, 0.28], [-0.54, -0.28]].map(([x, z]) => {
    const l = limb(g, x, z, 0.28, LH, Wh);
    B(0.36, 0.08, 0.32, Ws, 0.04, -LH, 0, l);                           // broad paw
    pairZ(0.08, zz => B(0.04, 0.03, 0.04, 0x55555a, 0.22, -LH + 0.02, zz, l)); // dark claws
    return l;
  });
  B(1.5, 0.74, 0.84, Wh, -0.04, 0.5, 0, g);                             // body: y 0.5..1.24
  B(0.8, 0.08, 0.68, Wh, -0.3, 1.24, 0, g);                             // the high rump
  pairZ(0.42 + P1 / 2, z => B(1.0, 0.24, 0.02, Ws, -0.1, 0.52, z, g));  // shaded lower flanks
  B(0.14, 0.14, 0.18, Ws, -0.86, 0.96, 0, g);                           // stubby tail
  B(0.5, 0.5, 0.56, Wh, 0.62, 0.78, 0, g);                              // long neck reaching forward
  const h = grp(0.8, 1.06, 0, 0, 1, g);
  B(0.44, 0.4, 0.44, Wh, 0.1, -0.24, 0, h);                             // head: front x 0.32
  B(0.24, 0.22, 0.3, Wh, 0.4, -0.28, 0, h);                             // long muzzle
  B(0.08, 0.08, 0.14, K, 0.53, -0.14, 0, h);                            // black nose
  B(0.02, 0.03, 0.16, 0x4a4a4e, 0.52 + P1, -0.22, 0, h);                // mouth line
  pairZ(0.17, z => B(0.1, 0.1, 0.1, Wh, 0.0, 0.14, z, h));              // small round ears
  sideEyes(h, 0.22, -0.04, 0.221, 0.05);
  return { g, head: h, legs, legH: LH, s };
}

/** A hippo: grey-purple, a huge barrel, a wide head with the mouth open on pink and two tusks, eyes and nostrils on top. */
function hippo(s) {
  const g = grp(0, 0, 0, 0, s, null), Hp = 0x7e6e7e, Hd = 0x625462, Pk = 0xd08e98, Pi = 0xb2606e, LH = 0.5;
  const legs = [[0.72, 0.42], [0.72, -0.42], [-0.72, 0.42], [-0.72, -0.42]].map(([x, z]) => {
    const l = limb(g, x, z, 0.34, LH, Hd);
    pairZ(0.08, zz => B(0.06, 0.06, 0.06, 0xd8cfc6, 0.17, -LH, zz, l)); // toenails
    return l;
  });
  B(2.0, 1.0, 1.2, Hp, 0, 0.42, 0, g);                                  // barrel: y 0.42..1.42
  B(1.6, 0.1, 1.0, Hp, -0.06, 1.42, 0, g);                              // the round back
  B(1.7, 0.06, 1.0, Pk, 0, 0.38, 0, g);                                 // pink belly
  pairZ(0.6 + P1 / 2, z => B(1.4, 0.24, 0.02, 0xa48c98, 0, 0.46, z, g)); // pinkish lower flanks
  const tail = grp(-1.0, 1.2, 0, 0, 1, g);
  B(0.12, 0.24, 0.08, Hd, -0.06, -0.24, 0, tail);
  const h = grp(1.0, 1.24, 0, 0, 1, g);
  B(0.5, 0.62, 0.86, Hp, 0.15, -0.5, 0, h);                             // head: back of the jaws
  const jaw = grp(0.36, -0.06, 0, 0, 1, h);                             // the upper jaw, lifted open on its hinge
  jaw.rotation.z = 0.42;
  B(0.6, 0.3, 1.04, Hp, 0.3, 0.02, 0, jaw);
  B(0.54, 0.02, 0.92, Pi, 0.3, 0.0, 0, jaw);                            // pink roof of the mouth
  pairZ(0.2, z => B(0.06, 0.04, 0.08, 0x4a3a48, 0.5, 0.32, z, jaw));    // nostrils on top of the snout
  pairZ(0.36, z => B(0.06, 0.12, 0.06, W, 0.5, -0.1, z, jaw));          // upper teeth
  B(0.62, 0.24, 1.0, Hp, 0.66, -0.5, 0, h);                             // the lower jaw
  B(0.54, 0.02, 0.88, Pi, 0.66, -0.27, 0, h);                           // pink tongue side
  B(0.3, 0.05, 0.4, 0xe08a9a, 0.62, -0.26, 0, h);                       // tongue
  pairZ(0.4, z => B(0.08, 0.24, 0.08, W, 0.88, -0.27, z, h));           // tusks
  pairZ(0.24, z => { B(0.16, 0.14, 0.16, Hp, 0.18, 0.12, z, h); B(0.03, 0.06, 0.06, EYE, 0.26, 0.16, z, h); B(0.03, 0.025, 0.025, W, 0.27, 0.2, z, h); }); // eye bumps
  pairZ(0.34, z => B(0.08, 0.1, 0.1, Hd, 0.02, 0.12, z, h));            // little ears
  return { g, head: h, legs, tail, legH: LH, s };
}

/** A kiwi: a shaggy brown pear of a bird, streaked, no wings to see, stout legs with big feet, a long thin pale beak. */
function kiwi(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x8a6a44, Bd = 0x5e4430, Bl = 0xa8875c, Lg = 0xc8b48c, Bk = 0xe8d6b8;
  const legs = [0.07, -0.07].map(z => {
    const l = limb(g, 0.02, z, 0.06, 0.14, Lg);
    B(0.14, 0.025, 0.1, Lg, 0.04, -0.14, 0, l);                         // big feet
    return l;
  });
  B(0.44, 0.3, 0.36, Br, -0.03, 0.12, 0, g);                            // pear body: y 0.12..0.42
  B(0.34, 0.08, 0.28, Br, -0.06, 0.42, 0, g);                           // rounded back
  B(0.06, 0.22, 0.28, Br, -0.27, 0.16, 0, g);                           // rounded rump
  B(0.32, 0.03, 0.26, Bl, 0, 0.11, 0, g);                               // paler belly
  // streaks of hair-like feathers over the back and sides
  [[-0.12, 0.5, 0.06, 1], [0.04, 0.5, -0.07, 1], [-0.2, 0.44, -0.1, 1], [0.08, 0.3, 0.18, 0], [-0.12, 0.24, 0.18, 0], [-0.04, 0.34, -0.18, 0], [-0.2, 0.2, -0.18, 0]]
    .forEach(([x, y, z, top]) => B(0.12, top ? 0.02 : 0.05, top ? 0.04 : 0.02, Bd, x, y, z + (top ? 0 : Math.sign(z) * P1 / 2), g));
  const h = grp(0.18, 0.36, 0, 0, 1, g);
  B(0.16, 0.14, 0.16, Br, 0.02, -0.02, 0, h);                           // small head
  const bill = grp(0.1, 0.04, 0, 0, 1, h);
  bill.rotation.z = -0.35;                                              // the beak curving down
  B(0.22, 0.035, 0.035, Bk, 0.11, -0.017, 0, bill);
  B(0.16, 0.028, 0.028, Bk, 0.27, -0.03, 0, bill).rotation.z = -0.15;
  sideEyes(h, 0.06, 0.05, 0.081, 0.025);
  return { g, head: h, legs, legH: 0.14, s };
}

/** A firefly: an orange shield with a black spot, dark wing cases edged in yellow, pale wings, a glowing tail. */
function firefly(s) {
  const g = grp(0, 0, 0, 0, s, null), K = 0x2b2620, Or = 0xe8743a, Wc = 0x4a3a2c, Ye = 0xe8c84a, Wg = 0xd8e0e4;
  const light = vertexColorMat().clone();                                // the glowing tail: its own material (it pulses)
  light.emissive.setHex(0xd9f26a); light.emissiveIntensity = 0;
  B(0.16, 0.05, 0.06, K, 0.0, 0, 0, g);                                 // thorax
  B(0.06, 0.03, 0.08, Or, 0.06, 0.04, 0, g);                            // orange shield over the head
  B(0.03, 0.012, 0.03, K, 0.06, 0.07, 0, g);                            // its black spot
  const tl = grp(-0.1, -0.01, 0, 0, 1, g);
  B(0.1, 0.07, 0.07, 0xd9f26a, 0, 0, 0, tl);                            // the lamp
  B(0.06, 0.06, 0.06, 0xf2ff9a, -0.05, 0.005, 0, tl);
  const m = mergeParts(tl, 'v4|firefly|lamp'); if (m) m.material = light;
  const h = grp(0.1, 0.02, 0, 0, 1, g);
  B(0.045, 0.04, 0.05, K, 0, -0.02, 0, h);
  pairZ(0.02, z => { const a = B(0.1, 0.008, 0.008, K, 0.05, 0.02, z, h); a.rotation.y = -Math.sign(z) * 0.5; a.rotation.z = 0.4; }); // antennae
  pairZ(0.026, z => B(0.015, 0.015, 0.01, W, 0.015, 0.0, z, h));        // eyes
  const wings = wingPair(g, 0.02, 0.05, 0.015, (w, sd) => {
    B(0.16, 0.015, 0.045, Wc, -0.06, 0, sd * 0.022, w);                 // wing case
    B(0.16, 0.016, 0.008, Ye, -0.06, 0, sd * 0.045, w);                 // its yellow edge
    B(0.12, 0.006, 0.07, Wg, -0.04, -0.01, sd * 0.07, w);               // pale flying wing beneath
  });
  return { g, head: h, legs: [], wings, legH: 0, s, light, wingLift: 0.3 };
}

/* ── batch 4 ── */

/** A silverback gorilla: black, a silver saddle, a tall crested head with a dark face and heavy brow, knuckle-walking arms. */
function gorilla(s) {
  // from the duel's high camera: broad shoulders, the arms hung out wide to big knuckles, a silver saddle, a grey face roaring
  const g = grp(0, 0, 0, 0, s, null), K = 0x34323a, Kc = 0x4e4b55, F = 0x5e5a64, Sv = 0xa8a5ae, M = 0x8a2a2a, LH = 0.3;
  const hind = [0.22, -0.22].map(z => {
    const l = limb(g, -0.26, z, 0.22, LH, K);
    B(0.28, 0.06, 0.22, F, 0.04, -LH, 0, l);                            // feet
    return l;
  });
  // the front legs are the arms: long, from the shoulders to the knuckles, hung out from the body; `arms` (chest beating) hang in them
  const fronts = [0.5, -0.5].map(z => { const f = grp(0.14, 1.0, z, 0, 1, g); f.rotation.x = -Math.sign(z) * 0.3; return f; });
  const arms = fronts.map(f => {
    const a = grp(0, 0, 0, 0, 1, f);
    B(0.26, 0.5, 0.26, K, 0, -0.52, 0, a);                              // upper arm, shaggy
    B(0.24, 0.4, 0.24, K, 0.03, -0.92, 0, a);                           // forearm
    B(0.28, 0.12, 0.28, F, 0.05, -1.0, 0, a);                           // big knuckles
    return a;
  });
  B(0.66, 0.6, 0.8, K, -0.04, 0.38, 0, g);                              // torso: y 0.38..0.98
  B(0.5, 0.26, 1.0, K, 0.08, 0.9, 0, g);                                // massive shoulders: y 0.9..1.16
  B(0.44, 0.03, 0.56, Sv, -0.14, 1.16, 0, g);                           // silver saddle on the back
  pairZ(0.4 + P1 / 2, z => B(0.4, 0.26, 0.02, Sv, -0.2, 0.64, z, g));   // and down its flanks
  B(0.04, 0.46, 0.6, Kc, 0.31 + P1 / 2, 0.5, 0, g);                     // grey chest
  pairZ(0.15, z => B(0.04, 0.14, 0.24, F, 0.33 + P1, 0.8, z, g));       // pecs
  const h = grp(0.28, 1.16, 0, 0, 1, g);
  B(0.44, 0.42, 0.5, K, 0.04, -0.08, 0, h);                             // head
  B(0.28, 0.16, 0.26, K, -0.02, 0.3, 0, h);                             // the tall crest
  B(0.14, 0.34, 0.4, F, 0.23, -0.14, 0, h);                             // grey face
  B(0.07, 0.07, 0.46, K, 0.3, 0.1, 0, h);                              // heavy brow
  B(0.06, 0.08, 0.18, 0x1d1d1d, 0.32, 0.0, 0, h);                       // broad nose
  B(0.05, 0.14, 0.24, M, 0.31, -0.18, 0, h);                             // roaring mouth
  pairZ(0.09, z => B(0.04, 0.05, 0.04, W, 0.325, -0.08, z, h));         // fangs
  pairZ(0.09, z => { B(0.02, 0.05, 0.06, 0x6b3e1e, 0.3 + P1, 0.04, z, h); B(0.02, 0.02, 0.02, W, 0.3 + P1 * 2, 0.07, z, h); }); // brown eyes
  pairZ(0.25, z => B(0.08, 0.1, 0.05, K, 0.0, 0.08, z, h));             // ears
  return { g, head: h, legs: [...fronts, ...hind], legH: LH, s, arms, duelTurn: 1 };
}

/** A sloth: shaggy tan fur, a pale face mask with dark eye stripes and a smile, long limbs with hooked claws. */
function sloth(s) {
  const g = grp(0, 0, 0, 0, s, null), Fu = 0x9a8660, Fd = 0x7a6a48, Fl = 0xb8a47a, Fa = 0xe2d6b4, Es = 0x4a3a24, Cl = 0xe8dcc0, LH = 0.36;
  const legs = [[0.3, 0.2], [0.3, -0.2], [-0.24, 0.2], [-0.24, -0.2]].map(([x, z]) => {
    const l = limb(g, x, z, 0.12, LH, Fu);
    [-0.04, 0, 0.04].forEach(c => B(0.1, 0.03, 0.025, Cl, 0.08, -LH, c, l)); // three hooked claws
    return l;
  });
  B(0.72, 0.44, 0.5, Fu, 0, 0.3, 0, g);                                 // body: y 0.3..0.74
  B(0.56, 0.06, 0.4, Fd, -0.04, 0.74, 0, g);                            // shaggy darker back
  [[0.16, 0.12], [-0.12, -0.12], [-0.26, 0.1]].forEach(([x, z]) => B(0.14, 0.04, 0.1, Fl, x, 0.79, z, g)); // tufts
  pairZ(0.25 + P1 / 2, z => B(0.5, 0.18, 0.02, Fl, -0.02, 0.34, z, g)); // paler lower fur
  const h = grp(0.4, 0.64, 0, 0, 1, g);
  B(0.34, 0.34, 0.38, Fu, 0.06, -0.12, 0, h);                           // round head
  B(0.04, 0.26, 0.3, Fa, 0.24, -0.1, 0, h);                             // pale face mask
  pairZ(0.09, z => { B(0.03, 0.06, 0.14, Es, 0.25 + P1, -0.01, z, h); B(0.08, 0.05, 0.02, Es, 0.18, 0.0, z * 2.1, h); }); // the dark stripes through the eyes, to the sides
  pairZ(0.07, z => { B(0.02, 0.04, 0.04, EYE, 0.26 + P1, 0.0, z, h); B(0.02, 0.015, 0.015, W, 0.26 + P1 * 2, 0.025, z, h); });
  B(0.03, 0.05, 0.08, 0x3a2a1c, 0.27, -0.06, 0, h);                     // nose
  B(0.02, 0.02, 0.14, 0x6a4a34, 0.26 + P1, -0.12, 0, h);                // the smile
  pairZ(0.06, z => B(0.02, 0.02, 0.03, 0x6a4a34, 0.26 + P1, -0.1, z * 1.4, h));
  return { g, head: h, legs, tail: null, legH: LH, s };
}

/** A great horned owl: brown and mottled, ear tufts, a pale facial disc rimmed dark, big orange eyes, a barred breast. */
function owl(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x8a6a4a, Bd = 0x5e4630, Bl = 0xd9c4a0, Dk = 0x3a2a1c, Ey = 0xf2a024, Y = 0xe8b43a;
  pairZ(0.08, z => B(0.1, 0.05, 0.08, Y, 0.06, 0.0, z, g));             // feet
  B(0.4, 0.54, 0.38, Br, -0.02, 0.05, 0, g);                            // body: y 0.05..0.59
  B(0.04, 0.42, 0.28, Bl, 0.18 + P1, 0.08, 0, g);                       // pale breast
  [0.16, 0.26, 0.36, 0.46].forEach((y, i) => B(0.03, 0.025, 0.2 - i * 0.02, Bd, 0.2 + P1, y, 0, g)); // its dark bars
  B(0.04, 0.08, 0.16, W, 0.19 + P1, 0.5, 0, g);                          // white bib
  B(0.14, 0.12, 0.2, Bd, -0.24, 0.02, 0, g);                            // tail
  const h = grp(0, 0.6, 0, 0, 1, g);
  B(0.42, 0.34, 0.46, Br, 0, 0, 0, h);                                  // head: front x 0.21
  B(0.04, 0.28, 0.4, Dk, 0.21, 0.02, 0, h);                             // the dark rim of the face…
  pairZ(0.1, z => {
    B(0.04, 0.22, 0.17, Bl, 0.215 + P1, 0.05, z, h);                    // …two pale discs
    B(0.03, 0.12, 0.12, Ey, 0.23 + P1, 0.12, z, h);                     // big orange eyes, black pupils, a glint
    B(0.03, 0.06, 0.06, EYE, 0.24 + P1, 0.15, z, h);
    B(0.03, 0.025, 0.025, W, 0.25 + P1, 0.19, z - Math.sign(z) * 0.02, h);
    const t = B(0.08, 0.14, 0.06, Bd, 0.02, 0.32, z * 1.4, h); t.rotation.x = -Math.sign(z) * 0.35; // ear tufts
  });
  B(0.06, 0.08, 0.05, 0x4a4a4e, 0.25, 0.04, 0, h);                      // beak
  [[0.0, 0.34, 0.1], [-0.12, 0.34, -0.12], [0.08, 0.34, -0.06]].forEach(([x, y, z]) => B(0.06, 0.012, 0.06, Bd, x, y, z, h)); // mottles on the crown
  const wings = wingPair(g, 0, 0.56, 0.2, (w, sd) => {
    B(0.36, 0.05, 0.46, Br, -0.04, 0, sd * 0.23, w);                    // the wing (folded down along the side by the pose)
    [[0.04, 0.12], [-0.1, 0.22], [0.02, 0.32], [-0.12, 0.4]].forEach(([x, z]) => B(0.07, 0.055, 0.06, Bl, x, 0, sd * z, w)); // pale spots
    B(0.12, 0.052, 0.46, Bd, -0.18, 0, sd * 0.23, w);                   // dark flight feathers
  });
  return { g, head: h, legs: [], wings, legH: 0, s };
}

/** A sun bear: black, a golden U on the chest, a pale short muzzle, small round ears, long pale claws, a long tongue. */
function sun_bear(s) {
  const g = grp(0, 0, 0, 0, s, null), K = 0x2b2522, Kd = 0x3a332e, Y = 0xf0b443, Mz = 0xd8a468, Cl = 0xe8dcc8, LH = 0.36;
  const legs = [[0.32, 0.2], [0.32, -0.2], [-0.32, 0.2], [-0.32, -0.2]].map(([x, z]) => {
    const l = limb(g, x, z, 0.2, LH, K);
    [-0.06, 0, 0.06].forEach(c => B(0.08, 0.03, 0.03, Cl, 0.12, -LH, c, l)); // long claws
    return l;
  });
  B(1.0, 0.56, 0.6, K, 0, 0.3, 0, g);                                   // body: y 0.3..0.86
  B(0.7, 0.05, 0.5, Kd, -0.06, 0.86, 0, g);                             // rounded back
  B(0.02, 0.08, 0.3, Y, 0.5 + P1, 0.44, 0, g);                          // golden U on the chest…
  pairZ(0.13, z => B(0.02, 0.22, 0.07, Y, 0.5 + P1, 0.44, z, g));       // …its two arms
  const parts = {};
  const h = grp(0.55, 0.88, 0, 0, 1, g);
  B(0.42, 0.4, 0.48, K, 0.08, -0.3, 0, h);                              // head: front x 0.29
  B(0.16, 0.18, 0.26, Mz, 0.36, -0.28, 0, h);                           // pale muzzle
  B(0.05, 0.07, 0.12, 0x1d1d1d, 0.44, -0.16, 0, h);                     // nose
  pairZ(0.13, z => B(0.04, 0.06, 0.08, Mz, 0.29 + P1, -0.06, z, h));    // pale brows
  pairZ(0.21, z => B(0.1, 0.1, 0.1, K, 0.02, 0.1, z, h));               // small round ears
  pairZ(0.11, z => { B(0.02, 0.045, 0.045, EYE, 0.29 + P1, -0.12, z, h); B(0.02, 0.018, 0.018, W, 0.29 + P1 * 2, -0.09, z, h); });
  parts.tongue = B(0.2, 0.03, 0.07, 0xe07a8a, 0.5, -0.27, 0, h);
  parts.tongue.visible = false;
  return { g, head: h, legs, legH: LH, s, tongue: parts.tongue };
}

/** An orangutan: shaggy rust-orange hair hanging from very long arms, a dark face with wide cheek pads and a throat pouch. */
function orangutan(s) {
  // from the duel's high camera: long shaggy arms hung out wide, a broad flanged face (cheek pads) around a grey face, a beard
  const g = grp(0, 0, 0, 0, s, null), O = 0xc0602a, Od = 0x8e3e1c, Ol = 0xd8783a, F = 0x5c4a44, Fp = 0x7a5a48;
  const legs = [[0.2, 0.17], [0.2, -0.17], [-0.2, 0.17], [-0.2, -0.17]].map(([x, z]) => limb(g, x, z, 0.16, 0.24, Od));
  B(0.6, 0.6, 0.62, O, -0.02, 0.3, 0, g);                               // shaggy body: y 0.3..0.9
  pairZ(0.32 + P1 / 2, z => { B(0.42, 0.3, 0.02, Od, -0.06, 0.34, z, g); B(0.2, 0.2, 0.02, Ol, 0.08, 0.6, z, g); }); // hair hanging at the sides
  B(0.5, 0.05, 0.5, Ol, -0.04, 0.9, 0, g);                              // lighter shoulders
  B(0.3, 0.04, 0.2, Od, -0.12, 0.95, 0, g);                             // a darker parting down the back
  const arms = [0.4, -0.4].map(z => {                                   // very long arms hung out wide, the hands near the ground
    const a = grp(0.06, 0.86, z, 0, 1, g);
    a.rotation.x = -Math.sign(z) * 0.45;
    B(0.15, 0.74, 0.15, O, 0, -0.74, 0, a);
    B(0.06, 0.5, 0.2, Od, -0.08, -0.62, 0, a);                          // long hair hanging from the arm
    B(0.2, 0.3, 0.06, Od, 0, -0.5, Math.sign(z) * 0.1, a);              // and out from its side
    B(0.18, 0.1, 0.18, F, 0, -0.82, 0, a);                              // dark hand
    return a;
  });
  const h = grp(0.2, 0.96, 0, 0, 1, g);
  B(0.32, 0.32, 0.34, O, -0.02, -0.06, 0, h);                           // head
  B(0.06, 0.4, 0.76, Fp, 0.16, -0.22, 0, h);                            // wide flat cheek pads
  B(0.07, 0.26, 0.28, F, 0.19, -0.16, 0, h);                            // bare grey face
  B(0.03, 0.05, 0.14, 0x3a2620, 0.23 + P1, -0.22, 0, h);                // mouth
  B(0.16, 0.16, 0.24, Od, 0.16, -0.4, 0, h);                            // beard and throat pouch
  pairZ(0.06, z => { B(0.02, 0.04, 0.05, EYE, 0.23 + P1, -0.06, z, h); B(0.02, 0.016, 0.016, W, 0.23 + P1 * 2, -0.04, z, h); });
  B(0.2, 0.06, 0.24, Ol, -0.02, 0.26, 0, h);                            // a tuft on top
  return { g, head: h, legs, legH: 0.24, s, arms, duelTurn: 1 };
}

export default { jellyfish, chicken, pig, sheep, duck, rabbit, cow, goat, capybara, bat, bear, polar_bear, hippo, kiwi, firefly, gorilla, sloth, owl, sun_bear, orangutan };
