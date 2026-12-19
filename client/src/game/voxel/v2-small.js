/**
 * Voxel look (sample/animals.png) for the small and medium mammals and the farm animals, round 2:
 * sharp boxes plus a few tapered blocks (T: snouts, pointed ears, horns, tails), legs flush with the
 * body corners, patterns painted on as thin proud patches (P1). Heads sit where the sheet puts them:
 * set INTO the front face (pig, sheep, hedgehog, cow), level with the back (leopard), or raised on a
 * ruff / neck (wolf, fox, goat).
 * Each entry returns the same handles as the original model (head, legs, tail, plus upper for the
 * meerkat and spikes for the hedgehog), so the defs' pose code keeps working.
 */
import { B, grp, limb } from '../../engine/kit.js';
import { quadLegs, pairZ } from '../builders.js';
import { C } from '../config.js';
import { T } from './vkit.js';

const P1 = 0.01;           // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE;
const WHITE = 0xf4f3ef, BLACK = 0x26272b;

/** Eyes on a face plane at x (the plane of the head's front face), optional white glint. */
function eyes(h, x, y, z, size = 0.05, shine = true) {
  pairZ(z, zz => {
    B(0.02, size, size, EYE, x + P1, y, zz, h);
    if (shine) B(0.02, size * 0.4, size * 0.4, 0xffffff, x + P1 * 2, y + size * 0.55, zz + (zz > 0 ? -1 : 1) * size * 0.25, h);
  });
}
/** Socks / hooves round the foot of every leg. */
const socks = (legs, LW, LH, h, c) => legs.forEach(l => B(LW + P1, h, LW + P1, c, 0, -LH, 0, l));
/** Body spots: [x, y] on both sides (side plane at z = ±D/2), [x, z] on the top (y = top). */
function sideSpots(g, list, D, c) {
  list.forEach(([x, y, w = 0.07, hh = w]) => pairZ(D / 2 + P1, z => B(w, hh, 0.02, c, x + (z > 0 ? 0 : 0.03), y + (z > 0 ? 0 : -0.04), z, g)));
}
function topSpots(g, list, top, c) {
  list.forEach(([x, z, w = 0.07, d = w]) => B(w, 0.02, d, c, x, top - P1, z, g));
}
/** Tail: a pivot at the body's back (the bone the AI wags) with an inner group held at an angle (rz < 0 = up). */
function tailGroup(g, x, y, rz) {
  const tail = grp(x, y, 0, 0, 1, g), tg = grp(0, 0, 0, 0, 1, tail);
  tg.rotation.z = rz;
  return { tail, tg };
}
/**
 * A pointed ear standing on y: flat front and back, narrowing in z to a point (reads as a triangle
 * from the front and from the sheet's angle). Optional coloured tip and inner patch on the front face.
 */
function pointEar(h, x, y, z, w, ht, d, c, { tip, tipH = 0.35, inner, taper = 0.25 } = {}) {
  if (tip) {
    const hb = ht * (1 - tipH), mid = 1 - (1 - taper) * (1 - tipH);
    T(w, hb, d, c, x, y, z, h, { ax: 'y', tw: 1, td: mid });
    T(w, ht - hb, d * mid, tip, x, y + hb, z, h, { ax: 'y', tw: 1, td: taper / mid });
  } else T(w, ht, d, c, x, y, z, h, { ax: 'y', tw: 1, td: taper });
  if (inner) T(0.02, ht * 0.72, d * 0.56, inner, x + w / 2 + P1 * 0.5, y + 0.005, z, h, { ax: 'y', tw: 1, td: taper * 0.9 });
}


function wolf(s) {
  // sheet: long grey body on long thin legs, a big head held just over the back on a thick ruff, a long tapered
  // snout with a black nose, tall pointed ears, a bushy tail held out and up. Race mount: back 1.05, legs 0.55.
  const g = grp(0, 0, 0, 0, s, null), Gy = 0x72777c, Gd = 0x555a60, Gl = 0xa9adb0, K = BLACK;
  const L = 1.2, H = 0.5, D = 0.44, LH = 0.55, LW = 0.15, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Gy);
  socks(legs, LW, LH, 0.06, Gl);
  B(L, H, D, Gy, 0, LH, 0, g);
  B(0.66, 0.08, D + P1 * 2, Gd, -0.16, top - 0.08 + P1, 0, g);      // darker saddle over the back
  B(0.84, 0.08, D + P1 * 2, Gl, 0.08, LH - P1, 0, g);               // pale belly
  B(0.16, 0.42, D - 0.04, Gy, L / 2 + 0.06, LH + 0.02, 0, g);       // ruff: the chest juts under the head
  B(0.02, 0.26, 0.24, Gl, L / 2 + 0.14 + P1, LH + 0.06, 0, g);      // pale throat
  const h = grp(0.5, 0.92, 0, 0, 1, g);
  B(0.46, 0.44, 0.48, Gy, 0.17, -0.17, 0, h);                       // big head: x 0.4 front, top 1.19 (back 1.05)
  T(0.3, 0.23, 0.28, Gy, 0.55, -0.17, 0, h, { th: 0.6, td: 0.6, top: true }); // long tapered snout, straight top
  B(0.2, 0.04, 0.2, Gl, 0.5, -0.17 - P1, 0, h);                     // pale under the jaw
  B(0.05, 0.08, 0.11, K, 0.695, -0.02, 0, h);                       // nose at the tip
  pairZ(0.24 + P1, z => B(0.2, 0.13, 0.02, Gl, 0.2, -0.15, z, h));  // pale cheeks
  eyes(h, 0.4, 0.1, 0.13, 0.055);
  pairZ(0.13, z => B(0.02, 0.03, 0.09, Gl, 0.4 + P1, 0.18, z, h));  // pale brows
  pairZ(0.16, z => pointEar(h, 0.1, 0.27, z, 0.12, 0.24, 0.16, Gy, { inner: Gd }));
  const { tail, tg } = tailGroup(g, -L / 2, top - 0.08, -0.45);     // bushy tail, held out and up
  B(0.34, 0.18, 0.18, Gy, -0.17, -0.09, 0, tg);
  T(0.3, 0.18, 0.18, Gd, -0.49, -0.09, 0, tg, { ax: '-x', th: 0.45, td: 0.5 }); // thinning to a dark tip
  return { g, head: h, legs, tail, legH: LH, s };
}

function fox(s) {
  // sheet: bright orange, the head raised over the back with a tapered snout (white below), a white bib,
  // tall dark-tipped ears, dark stockings, a huge brush held up at 45 degrees that widens to a white tip
  const g = grp(0, 0, 0, 0, s, null), O = 0xe06a26, W = 0xf6efe2, Db = 0x4a2614, K = 0x1d1d1d;
  const L = 0.8, H = 0.34, D = 0.32, LH = 0.3, LW = 0.1, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, O);
  socks(legs, LW, LH, 0.15, Db);                                    // dark stockings
  B(L, H, D, O, 0, LH, 0, g);
  B(0.4, 0.04, D + P1 * 2, W, 0.18, LH - P1, 0, g);                 // white under the chest
  B(0.1, 0.18, 0.26, W, L / 2 + 0.03, LH + 0.08, 0, g);             // white bib under the chin
  const h = grp(0.34, 0.6, 0, 0, 1, g);
  B(0.32, 0.3, 0.34, O, 0.1, -0.07, 0, h);                          // head: x 0.26 front, top 0.83 (back 0.64)
  B(0.32 + P1 * 2, 0.08, 0.34 + P1 * 2, W, 0.1, -0.07 - P1, 0, h);  // white cheeks round the jaw
  T(0.2, 0.08, 0.18, W, 0.36, -0.07, 0, h, { th: 0.6, td: 0.6, top: true });  // snout: white lower jaw...
  T(0.2, 0.08, 0.18, O, 0.36, 0.01, 0, h, { th: 0.45, td: 0.55, bot: true }); // ...orange top sloping to the nose
  B(0.035, 0.045, 0.06, K, 0.46, 0.005, 0, h);                      // nose
  eyes(h, 0.26, 0.1, 0.085, 0.045);
  pairZ(0.11, z => pointEar(h, 0.03, 0.23, z, 0.09, 0.19, 0.12, O, { tip: Db, tipH: 0.4, inner: Db }));
  const { tail, tg } = tailGroup(g, -L / 2 + 0.02, top - 0.06, -0.8); // big brush held up, widening outward
  T(0.46, 0.2, 0.2, O, -0.23, -0.1, 0, tg, { th: 0.5, td: 0.55 });
  B(0.14, 0.2, 0.2, W, -0.53, -0.1, 0, tg);                         // white tip
  return { g, head: h, legs, tail, legH: LH, s };
}




/* ── Big cats ───────────────────────────────────────────── */
function leopard(s) {
  // sheet: a long yellow block with dark spots everywhere, legs a little shorter than the body is tall, the head
  // set low at the front with its top level with the back, a cream muzzle, a long tail ending in a dark tip
  const g = grp(0, 0, 0, 0, s, null), Y = 0xd48c1e, Cr = 0xf0dab4, Sp = 0x4a2a14, K = BLACK;
  const L = 1.45, H = 0.56, D = 0.6, LH = 0.5, LW = 0.22, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Y);
  socks(legs, LW, LH, 0.08, Cr);
  // one spot on the outer face of each leg (legs 0, 2 at +z; 1, 3 at -z)
  legs.forEach((l, i) => B(0.06, 0.06, 0.02, Sp, i < 2 ? 0.03 : -0.03, -0.24, (i % 2 ? -1 : 1) * (LW / 2 + P1), l));
  B(L, H, D, Y, 0, LH, 0, g);
  B(1.15, 0.1, D + P1 * 2, Cr, 0.06, LH - P1, 0, g);                // cream belly
  sideSpots(g, [[0.5, 0.88], [0.28, 0.76], [0.06, 0.9], [-0.16, 0.72], [-0.38, 0.88], [-0.58, 0.74],
    [0.4, 0.62, 0.05], [-0.06, 0.6, 0.06]], D, Sp);
  topSpots(g, [[0.5, 0.12], [0.32, -0.16], [0.12, 0.1], [-0.08, -0.18], [-0.26, 0.14], [-0.46, -0.06], [-0.6, 0.18]], top, Sp);
  const h = grp(0.62, 0.94, 0, 0, 1, g);
  B(0.5, 0.48, 0.56, Y, 0.18, -0.36, 0, h);                         // head: x 0.43 front, top 1.06 = the back line
  T(0.14, 0.2, 0.38, Cr, 0.5, -0.36, 0, h, { th: 0.85, td: 0.75, top: true }); // cream muzzle on the lower face
  B(0.04, 0.06, 0.15, K, 0.575, -0.22, 0, h);                       // nose
  B(0.02, 0.02, 0.12, K, 0.58, -0.31, 0, h);                        // mouth
  eyes(h, 0.43, -0.07, 0.15, 0.065);
  [[0.05, 0.04], [-0.14, 0.24], [-0.14, -0.23]].forEach(([y, z]) => B(0.02, 0.05, 0.05, Sp, 0.43 + P1, y, z, h));
  topSpots(h, [[0.26, 0.12, 0.06], [0.08, -0.06, 0.06], [0.32, -0.15, 0.05], [0.0, 0.19, 0.05]], 0.12, Sp);
  pairZ(0.21, z => {
    B(0.1, 0.11, 0.13, Y, 0.06, 0.12, z, h);                        // small round ears
    B(0.02, 0.06, 0.07, Sp, 0.11 + P1, 0.14, z, h);
  });
  const { tail, tg } = tailGroup(g, -L / 2, top - 0.12, 0.15);      // long tail out behind, the tip turned up
  B(0.7, 0.12, 0.12, Y, -0.35, -0.06, 0, tg);
  const tip = grp(-0.68, 0, 0, 0, 1, tg); tip.rotation.z = -0.7;
  B(0.26, 0.12, 0.12, Y, -0.11, -0.06, 0, tip);
  B(0.1, 0.12 + P1 * 2, 0.12 + P1 * 2, Sp, -0.2, -0.06 - P1, 0, tip); // dark tip
  [-0.2, -0.44].forEach(x => B(0.06, 0.12 + P1 * 2, 0.12 + P1 * 2, Sp, x, -0.06 - P1, 0, tg));
  return { g, head: h, legs, tail, legH: LH, s };
}

function cheetah(s) {
  // after the leopard of the sheet but built to run: slim body on long legs, a small round head held just over
  // the back, black tear lines, solid small spots, a long tail with dark rings and a white tip
  const g = grp(0, 0, 0, 0, s, null), Y = 0xcc9038, Cr = 0xf2e4c6, Sp = 0x2b2018;
  const L = 1.3, H = 0.42, D = 0.42, LH = 0.58, LW = 0.13, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Y);
  legs.forEach((l, i) => { const z = (i % 2 ? -1 : 1) * (LW / 2 + P1); B(0.05, 0.05, 0.02, Sp, 0.02, -0.2, z, l); B(0.05, 0.05, 0.02, Sp, -0.03, -0.36, z, l); });
  B(L, H, D, Y, 0, LH, 0, g);
  B(0.04, 0.1, D + P1 * 2, Cr, 0.0, LH - P1, 0, g);
  B(0.9, 0.12, D + P1 * 2, Cr, 0.12, LH - P1, 0, g);                // pale belly, deep at the chest
  sideSpots(g, [[0.52, 0.86, 0.05], [0.38, 0.74, 0.05], [0.24, 0.9, 0.05], [0.1, 0.78, 0.05], [-0.04, 0.92, 0.05], [-0.18, 0.76, 0.05],
    [-0.32, 0.9, 0.05], [-0.46, 0.78, 0.05]], D, Sp);
  topSpots(g, [[0.5, 0.1, 0.05], [0.34, -0.12, 0.05], [0.18, 0.08, 0.05], [0.02, -0.1, 0.05], [-0.14, 0.12, 0.05], [-0.3, -0.06, 0.05], [-0.46, 0.1, 0.05], [-0.56, -0.12, 0.05]], top, Sp);
  const h = grp(0.58, 0.96, 0, 0, 1, g);
  B(0.34, 0.32, 0.38, Y, 0.14, -0.18, 0, h);                        // small head: x 0.31 front, top 1.1 (back 1.0)
  T(0.1, 0.15, 0.24, Cr, 0.36, -0.18, 0, h, { th: 0.8, td: 0.75, top: true }); // pale muzzle
  B(0.035, 0.05, 0.1, Sp, 0.41, -0.08, 0, h);                       // nose
  pairZ(0.08, z => B(0.02, 0.18, 0.035, Sp, 0.31 + P1, -0.15, z, h)); // black tear lines from the eyes
  eyes(h, 0.31, 0.03, 0.09, 0.05);
  pairZ(0.15, z => {
    B(0.07, 0.07, 0.1, Y, 0.06, 0.14, z, h);                        // small round ears
    B(0.07 + P1, 0.03, 0.1 + P1, Sp, 0.06, 0.18, z, h);
  });
  const { tail, tg } = tailGroup(g, -L / 2, top - 0.1, 0.5);        // long tail, hanging low
  B(0.8, 0.09, 0.09, Y, -0.4, -0.045, 0, tg);
  [-0.4, -0.52, -0.64].forEach(x => B(0.05, 0.09 + P1 * 2, 0.09 + P1 * 2, Sp, x, -0.045 - P1, 0, tg));
  B(0.1, 0.09 + P1 * 2, 0.09 + P1 * 2, WHITE, -0.76, -0.045 - P1, 0, tg); // white tip
  return { g, head: h, legs, tail, legH: LH, s };
}


function raccoon(s) {
  // not on the sheet (drawn like its rat and cat): grey body, a head over the front with a pointed tapered
  // snout, a black mask across the eyes, white brows and cheeks, white-tipped ears, a bushy ringed tail
  const g = grp(0, 0, 0, 0, s, null), Gy = 0x8d929a, Gd = 0x4a4e55, K = BLACK, W = 0xf0eee8;
  const L = 0.72, H = 0.38, D = 0.38, LH = 0.26, LW = 0.12, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Gd);
  B(L, H, D, Gy, 0, LH, 0, g);
  B(0.5, 0.06, D + P1 * 2, Gd, -0.08, top - 0.06 + P1, 0, g);       // darker back
  B(0.6, 0.08, D + P1 * 2, 0xb8bcc2, 0.04, LH - P1, 0, g);          // pale belly
  const h = grp(0.32, 0.58, 0, 0, 1, g);
  B(0.32, 0.3, 0.4, Gy, 0.12, -0.1, 0, h);                          // head: x 0.28 front, top 0.78 (back 0.64)
  T(0.16, 0.14, 0.2, W, 0.36, -0.1, 0, h, { th: 0.5, td: 0.5, top: true }); // pointed white snout
  B(0.035, 0.045, 0.06, K, 0.455, -0.005, 0, h);                    // nose
  B(0.02, 0.09, 0.36, K, 0.28 + P1, 0.0, 0, h);                     // black mask across the front…
  pairZ(0.2 + P1, z => B(0.16, 0.09, 0.02, K, 0.2, 0.0, z, h));     // …and round the sides
  pairZ(0.09, z => {
    B(0.02, 0.035, 0.035, 0x3a3a40, 0.28 + P1 * 2, 0.03, z, h);     // eyes inside the mask
    B(0.02, 0.018, 0.018, 0xffffff, 0.28 + P1 * 3, 0.05, z + (z > 0 ? -0.01 : 0.01), h);
  });
  B(0.02, 0.03, 0.28, W, 0.28 + P1, 0.11, 0, h);                    // white brow line
  pairZ(0.15, z => B(0.02, 0.07, 0.08, W, 0.28 + P1, -0.07, z, h)); // white cheeks
  pairZ(0.14, z => pointEar(h, 0.04, 0.2, z, 0.07, 0.11, 0.1, Gy, { tip: W, tipH: 0.35, taper: 0.45 }));
  const { tail, tg } = tailGroup(g, -L / 2, top - 0.12, 0.2);       // bushy ringed tail
  B(0.42, 0.18, 0.18, Gy, -0.21, -0.09, 0, tg);
  T(0.12, 0.18, 0.18, K, -0.48, -0.09, 0, tg, { ax: '-x', th: 0.7, td: 0.7 }); // dark tip
  [-0.1, -0.28].forEach(x => B(0.07, 0.18 + P1 * 2, 0.18 + P1 * 2, K, x, -0.09 - P1, 0, tg));
  return { g, head: h, legs, tail, legH: LH, s };
}


/**
 * Meerkat. `upper` (the def's pose turns upper.rotation.z towards -0.9 while it stands) is a
 * hip joint carrying the front half: chest, front legs and head. It is turned half round (ry = π)
 * and the front half sits in an inner group turned back, so in the animal's own frame a z turn of
 * -0.9 REARS the chest up about the hips instead of tipping it forward.
 * Sheet: plain tan, a pale belly, a head with a tapered snout, dark eye patches, small dark ears at the sides,
 * a long tapered tail with a dark tip lying on the ground.
 */
function meerkat(s) {
  const g = grp(0, 0, 0, 0, s, null), Tn = 0xa87a46, Cr = 0xd8b886, Dk = 0x3e2a1c;
  const LH = 0.2, LW = 0.07, D = 0.2, hipX = -0.1, hipY = LH + 0.1;
  const hind = [0.065, -0.065].map(z => limb(g, -0.185, z, LW, LH, Tn));
  B(0.2, 0.22, D, Tn, -0.12, LH, 0, g);                             // hind quarters
  pairZ(D / 2 + 0.02, z => B(0.14, 0.12, 0.04, Tn, -0.15, LH - 0.04, z, g)); // thighs
  const upper = grp(hipX, hipY, 0, Math.PI, 1, g);
  const fr = grp(0, 0, 0, Math.PI, 1, upper);                       // front half, in the animal's own frame
  const base = grp(0, -hipY, 0, 0, 1, fr);                          // ground level under the chest
  const front = [0.065, -0.065].map(z => limb(base, 0.255, z, LW, LH, Tn));
  [...front, ...hind].forEach(l => B(LW + P1, 0.04, LW + P1, Dk, 0, -LH, 0, l)); // dark paws
  B(0.3, 0.2, D - 0.02, Tn, 0.14, -0.1, 0, fr);                     // chest: x -0.01..0.29 from the hips
  B(0.24, 0.02, 0.12, Cr, 0.15, -0.1 - P1, 0, fr);                  // pale belly (faces forward when it stands)
  B(0.02, 0.16, 0.12, Cr, 0.29 + P1, -0.1, 0, fr);                  // pale throat
  const neck = grp(0.26, 0.08, 0, 0, 1, fr);
  neck.rotation.z = -0.3;                                           // nose a little down on all fours, so it looks out (not straight up) when it stands
  const h = grp(0, 0, 0, 0, 1, neck);
  B(0.17, 0.17, 0.18, Tn, 0.04, -0.04, 0, h);                       // head: front face x 0.125
  T(0.1, 0.1, 0.12, Cr, 0.175, -0.045, 0, h, { th: 0.55, td: 0.55, top: true }); // tapered pale snout
  B(0.03, 0.035, 0.05, Dk, 0.225, 0.01, 0, h);                      // nose
  pairZ(0.05, z => {
    B(0.02, 0.055, 0.05, Dk, 0.125 + P1, 0.04, z, h);               // dark eye patches
    B(0.02, 0.02, 0.02, 0xffffff, 0.125 + P1 * 2, 0.065, z, h);     // glint
  });
  pairZ(0.1 + P1, z => B(0.05, 0.05, 0.02, Dk, 0.02, 0.05, z, h));  // small dark ears at the sides
  const { tail, tg } = tailGroup(g, -0.22, LH + 0.14, 0.7);         // long tail sloping down behind to the ground
  T(0.36, 0.06, 0.06, Tn, -0.18, -0.03, 0, tg, { ax: '-x', th: 0.65, td: 0.65 });
  B(0.06, 0.045, 0.045, Dk, -0.38, -0.0225, 0, tg);                 // dark tip
  return { g, head: h, legs: [front[0], front[1], hind[0], hind[1]], tail, legH: LH, s, upper };
}


/** Hedgehog. The def's pose scales `spikes` (1 → 1.3) while curled: the spiny block grows from its base. */
function hedgehog(s) {
  // sheet: a big brown spiny block with darker raised ridges, overhanging a tan head set into its lower
  // front; the head's tapered snout points forward and down to a black nose
  const g = grp(0, 0, 0, 0, s, null), Br = 0x56331d, Rd = 0x361e10, Bl = 0x6e4628, Tn = 0xb08250, K = BLACK;
  const LH = 0.08, LW = 0.07;
  const legs = quadLegs(g, 0.14, 0.12, LW, LH, Tn);
  B(0.36, 0.06, 0.3, Tn, 0.02, LH - 0.02, 0, g);                    // pale belly under the spines
  const spikes = grp(0, LH, 0, 0, 1, g);
  B(0.5, 0.34, 0.46, Br, -0.04, 0, 0, spikes);                      // spiny block
  B(0.4, 0.06, 0.36, Br, -0.06, 0.34, 0, spikes);                   // stepped top
  [[0.08, 0.1], [-0.08, -0.1], [-0.2, 0.12], [0.06, -0.08], [-0.04, 0.04], [-0.18, -0.04]].forEach(([x, z], i) =>
    B(0.1, 0.03, 0.04, i % 3 ? Rd : Bl, x, 0.4, z, spikes).rotation.y = i % 2 ? 0.4 : -0.3); // raised ridges on top
  [[0.12, 0.22], [-0.04, 0.12], [-0.2, 0.24], [0.06, 0.06], [-0.14, 0.04]].forEach(([x, y], i) =>
    pairZ(0.23 + P1, z => B(0.07, 0.035, 0.02, i % 2 ? Bl : Rd, x + (z > 0 ? 0 : -0.04), y, z, spikes))); // flecks on the sides
  B(0.02, 0.05, 0.08, Rd, -0.29 - P1, 0.2, 0.08, spikes);
  B(0.02, 0.05, 0.08, Rd, -0.29 - P1, 0.1, -0.06, spikes);
  const h = grp(0.14, 0.1, 0, 0, 1, g);
  B(0.24, 0.24, 0.32, Tn, 0.06, -0.02, 0, h);                       // head: x 0.32 front, top 0.32 (block top 0.48)
  T(0.11, 0.13, 0.15, Tn, 0.235, -0.02, 0, h, { th: 0.55, td: 0.55, bot: true }); // snout sloping down to the nose
  B(0.035, 0.05, 0.065, K, 0.29, -0.02, 0, h);                      // nose
  eyes(h, 0.18, 0.1, 0.085, 0.04);
  pairZ(0.17, z => B(0.05, 0.06, 0.04, Tn, 0.0, 0.17, z, h));       // little ears at the top corners
  return { g, head: h, legs, legH: LH, s, spikes };
}

/* ── Farm ───────────────────────────────────────────────── */
function pig(s) {
  // sheet: a pink block on short legs, the big head set into the front (nearly body height, its top a little
  // under the back, jutting only a little), a flat snout plate on the lower face, small ears pricked up on its top corners
  const g = grp(0, 0, 0, 0, s, null), Pk = 0xd87a86, Pd = 0xc4646e, Dk = 0x7a3a40;
  const L = 0.92, H = 0.5, D = 0.56, LH = 0.25, LW = 0.16, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Pk);
  socks(legs, LW, LH, 0.04, Pd);                                    // little hooves
  B(L, H, D, Pk, 0, LH, 0, g);
  const h = grp(0.36, 0.5, 0, 0, 1, g);
  B(0.32, 0.46, 0.52, Pk, 0.1, -0.25, 0, h);                         // head: x 0.62 front (body 0.46), top 0.71 (back 0.75)
  B(0.06, 0.18, 0.26, Pd, 0.29, -0.22, 0, h);                       // flat snout plate
  pairZ(0.06, z => B(0.02, 0.06, 0.045, Dk, 0.32 + P1, -0.16, z, h)); // nostrils
  eyes(h, 0.26, 0.02, 0.14, 0.05);
  pairZ(0.18, z => T(0.09, 0.11, 0.1, Pk, 0.18, 0.21, z, h, { ax: 'y', tw: 0.55, td: 0.7, dx: 0.025 })); // pricked ears
  const tail = grp(-L / 2, top - 0.14, 0, 0, 1, g);                 // curly tail
  B(0.06, 0.06, 0.06, Pd, -0.03, -0.03, 0, tail);
  B(0.05, 0.1, 0.05, Pd, -0.07, -0.01, 0, tail);
  B(0.05, 0.05, 0.05, Pd, -0.04, 0.07, 0, tail);
  return { g, head: h, legs, tail, legH: LH, s };
}

function sheep(s) {
  // sheet: one big white fleece block on short dark legs; the dark grey head is set low into its front (top well
  // under the fleece top) under a white woolly fringe flush with the face, grey ears sticking straight out
  const g = grp(0, 0, 0, 0, s, null), W = 0xf4f1e8, Ws = 0xe2ddd0, Gy = 0x6a6460, Dk = 0x34302d;
  const L = 0.98, H = 0.62, D = 0.76, LH = 0.3, LW = 0.13, top = LH + H;
  const legs = quadLegs(g, L / 2 - 0.15, D / 2 - 0.16, LW, LH, Gy); // thin legs set in under the fleece
  socks(legs, LW, LH, 0.06, Dk);
  B(L, H, D, W, 0, LH, 0, g);                                       // fleece block
  B(L - 0.12, 0.05, D - 0.1, Ws, 0, LH - 0.05, 0, g);               // fleece hangs a little lower
  const h = grp(0.4, 0.6, 0, 0, 1, g);
  B(0.3, 0.34, 0.38, Gy, 0.13, -0.26, 0, h);                        // head: x 0.68 front (fleece 0.49), top 0.68
  B(0.27, 0.28, 0.42, W, 0.125, 0.04, 0, h);                        // woolly fringe over the head: top = fleece top
  B(0.02, 0.05, 0.12, Dk, 0.28 + P1, -0.22, 0, h);                  // dark nose
  eyes(h, 0.28, -0.1, 0.1, 0.05, false);
  pairZ(0.24, z => B(0.08, 0.06, 0.12, Gy, 0.14, -0.06, z, h));     // ears sticking straight out
  const tail = grp(-L / 2, top - 0.1, 0, 0, 1, g);
  B(0.08, 0.14, 0.14, W, -0.04, -0.1, 0, tail);                     // stub of a woolly tail
  return { g, head: h, legs, tail, legH: LH, s };
}

function goat(s) {
  // sheet: light grey on long legs; a thick neck rising forward from the chest, a long tapered wedge head pointing
  // down-forward with a beard, thick tan horns rising and sweeping back, ears out sideways, dark hooves, a tail up
  const g = grp(0, 0, 0, 0, s, null), Co = 0xb4b3b0, Cs = 0x989794, Hn = 0x7e6e58, Pk = 0xe0a0a0, Hf = 0x5e5a56, K = BLACK;
  const L = 0.72, H = 0.4, D = 0.38, LH = 0.44, LW = 0.12, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Co);
  socks(legs, LW, LH, 0.07, Hf);                                    // grey hooves
  B(L, H, D, Co, 0, LH, 0, g);
  B(0.52, 0.06, D + P1 * 2, Cs, 0.02, LH - P1, 0, g);               // shaded belly
  // head group = the neck's foot in the chest (grazing bends neck and head down together)
  const h = grp(0.25, 0.68, 0, 0, 1, g), nk = grp(0, 0, 0, 0, 1, h), hd = grp(0.05, 0.3, 0, 0, 1, nk);
  nk.rotation.z = -0.45; hd.rotation.z = 0.15;
  T(0.32, 0.4, 0.32, Co, 0.02, -0.08, 0, nk, { ax: 'y', tw: 0.82, td: 0.85 }); // thick neck, narrower at the top
  T(0.54, 0.34, 0.36, Co, 0.16, -0.15, 0, hd, { th: 0.6, td: 0.66, dy: -0.04 }); // long wedge head: tip x 0.43
  B(0.03, 0.06, 0.12, K, 0.43, -0.04, 0, hd);                         // nose
  T(0.08, 0.18, 0.09, Cs, 0.28, -0.33, 0, hd, { ax: '-y', tw: 0.6, td: 0.6 }); // beard under the chin
  pairZ(0.167, z => B(0.05, 0.05, 0.02, EYE, 0.04, 0.04, z, hd));  // eyes on the sides
  pairZ(0.24, z => {
    B(0.06, 0.05, 0.14, Co, -0.06, 0.02, z, hd);                    // ears out sideways
    B(0.02, 0.03, 0.1, Pk, -0.03 + P1, 0.03, z + (z > 0 ? 0.01 : -0.01), hd);
  });
  pairZ(0.075, z => {                                               // thick horns rising and sweeping back
    T(0.09, 0.2, 0.08, Hn, -0.03, 0.14, z, hd, { ax: 'y', tw: 0.85, td: 0.85, dx: -0.15 });
    T(0.17, 0.075, 0.07, Hn, -0.25, 0.3, z, hd, { ax: '-x', th: 0.6, td: 0.7, rz: 0.3 }); // tips curving back
  });
  const tail = grp(-L / 2, top - 0.04, 0, 0, 1, g);
  T(0.07, 0.13, 0.08, Co, -0.03, 0.0, 0, tail, { ax: 'y', tw: 0.6, td: 0.7, dx: -0.03 }); // short tail flicked up
  return { g, head: h, legs, tail, legH: LH, s };
}

function cow(s) {
  // sheet: a white block with big black patches over the back and sides, the head at the front with its top a
  // little under the back line, a big pink muzzle on the lower face, a black patch round one eye, short cream
  // horns, black ears out the sides, black hooves, a pink udder
  const g = grp(0, 0, 0, 0, s, null), W = 0xf5f3ee, K = 0x2a2a2e, Pk = 0xeaa2a0, Hn = 0xeadfb8;
  const L = 1.3, H = 0.66, D = 0.66, LH = 0.5, LW = 0.2, top = LH + H;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, W);
  socks(legs, LW, LH, 0.08, K);                                     // hooves
  B(L, H, D, W, 0, LH, 0, g);
  B(0.42, 0.4, D + P1 * 2, K, -0.3, top - 0.4 + P1, 0, g);          // patch over the back and down both sides
  B(0.3, 0.3, 0.02, K, 0.26, LH + 0.3, D / 2 + P1, g);              // shoulder patch, near side
  B(0.3, 0.02, 0.24, K, 0.26, top - 0.01 + P1, 0.2, g);             // …carried over the top
  B(0.22, 0.2, 0.02, K, 0.02, LH + 0.1, -D / 2 - P1, g);            // far side patch
  B(0.24, 0.02, 0.26, K, 0.18, top - 0.01 + P1, -0.16, g);          // patch on the back
  B(0.02, 0.22, 0.26, K, -L / 2 - P1, LH + 0.3, 0.12, g);           // patch on the rump
  B(0.12, 0.1, 0.02, K, 0.08, LH + 0.08, D / 2 + P1, g);            // small belly spot
  B(0.26, 0.1, 0.26, Pk, -0.25, LH - 0.1, 0, g);                    // udder
  pairZ(0.06, z => B(0.04, 0.05, 0.04, Pk, -0.25, LH - 0.15, z, g));
  const h = grp(0.56, 0.96, 0, 0, 1, g);
  B(0.4, 0.46, 0.5, W, 0.14, -0.34, 0, h);                          // head: x 0.9 front (body 0.65), top 1.08 (back 1.16)
  B(0.12, 0.22, 0.42, Pk, 0.39, -0.36, 0, h);                       // big pink muzzle
  pairZ(0.1, z => B(0.02, 0.05, 0.05, 0x9a5a55, 0.45 + P1, -0.24, z, h)); // nostrils
  B(0.02, 0.22, 0.2, K, 0.34 + P1, -0.12, -0.13, h);                // black patch round one eye…
  B(0.24, 0.26, 0.02, K, 0.2, -0.16, -0.25 - P1, h);                // …down that side
  eyes(h, 0.35, -0.04, 0.13, 0.055);
  pairZ(0.3, z => B(0.08, 0.07, 0.12, K, 0.08, -0.02, z, h));       // black ears out the sides
  pairZ(0.15, z => B(0.06, 0.1, 0.06, Hn, 0.12, 0.12, z, h));       // short horns
  const tail = grp(-L / 2 - 0.02, top - 0.05, 0, 0, 1, g);
  B(0.05, 0.5, 0.05, W, 0, -0.5, 0, tail);
  B(0.08, 0.12, 0.08, K, 0, -0.6, 0, tail);                         // tuft
  return { g, head: h, legs, tail, legH: LH, s };
}

export default {
  fox,
  cheetah,
  raccoon,
  meerkat,
  hedgehog,
};
