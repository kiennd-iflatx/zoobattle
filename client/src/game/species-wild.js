/**
 * Wild rare species — real endangered animals that live in no pen of the game (game-data
 * `wildlife`): met only in the chaos event Săn Ảnh Thú Hiếm (game/wild-photo.js), photographed for
 * the Sổ Thú Hiếm. Same archetypes and kit as species.js; each def only states what makes the
 * animal itself (2–4 signature features).
 *
 * Every one has a state 'moment': its own real behaviour (the gibbon sings, the crane dances, the
 * sifaka hops sideways…), which the event view switches on when the server says so; a photo then is
 * worth three stars. Night species carry `shine`: two eye glints the view lights up in the dark.
 */
import * as THREE from 'three';
import { B, grp, limb } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { C } from './config.js';
import { damp } from './util.js';
import { quadLegs, pairZ } from './builders.js';
import { quadruped, editor, eyes } from './species.js';
import { paintWild } from './voxel/v5-land.js';

const EYE = C.EYE;
const moment = a => a.state === 'moment';

// Eye glints for the night species: unlit, so they read as shining in the dark (no lights)
const SHINE_MAT = new THREE.MeshBasicMaterial({ color: 0xf2e27a });
const SHINE_GEO = new THREE.BoxGeometry(1, 1, 1); // shared, never disposed
function shine(parent, x, y, z, size = 0.04) {
  const g = grp(0, 0, 0, 0, 1, parent);
  pairZ(z, zz => { const m = new THREE.Mesh(SHINE_GEO, SHINE_MAT); m.scale.set(0.02, size, size); m.position.set(x, y, zz); g.add(m); });
  g.visible = false;
  return g;
}

/* ── Rừng châu Á (forest) ──────────────────────────────────── */
Registry.defineAnimal({
  id: 'cheo_cheo', speed: 0.9, r: 0.28, reach: 0.5, editor: editor('#9a5a34', null),
  behavior: () => [['wander', 2], ['idle', 3], ['graze', 3]],
  // Its moment: it freezes and stares straight into the lens, head up and ears pricked
  headPose: (a, m, t) => [0.6, moment(a) ? 0.35 : a.state === 'graze' ? -1.1 + Math.sin(t * 4 + a.ph) * 0.06 : m ? -0.1 : 0],
  pose(a, moving, t, dt = 0.016) {
    const k = moment(a) ? 1 : 0;
    a.ears.forEach((e, i) => { e.rotation.x = damp(e.rotation.x, (i ? -1 : 1) * (0.5 - 0.5 * k), 8, dt); });
    if (k) a.g.position.y += 0.02 * a.s;
  },
  model: s => quadruped(s, {
    coat: 0x9a5a34, legColor: 0x6b3f22, body: [0.5, 0.24, 0.2], legH: 0.24, legW: 0.05, headSize: [0.2, 0.15, 0.13], headAt: [0.25, 0.44],
    build(g, h, parts) {
      const S = 0xb4b2aa, W = 0xf0ebe0;
      B(0.24, 0.2, 0.21, S, -0.14, 0.24, 0, g);                                  // the silvery-grey back half
      B(0.06, 0.07, 0.21, 0x8c8a84, -0.27, 0.27, 0, g);                          // round rump
      pairZ(0.04, z => B(0.18, 0.03, 0.04, W, 0.08, 0.2, z, g));                 // pale throat stripes
      B(0.08, 0.06, 0.08, 0x2b2522, 0.12, -0.09, 0, h);                           // dark little nose
      pairZ(0.025, z => B(0.02, 0.045, 0.015, W, 0.1, -0.13, z, h));              // the male's tiny fangs
      parts.ears = [0.05, -0.05].map(z => { const e = grp(-0.02, 0.0, z, 0, 1, h); B(0.05, 0.08, 0.03, 0x7a4a2a, 0, 0.02, 0, e); return e; });
      eyes(h, 0.08, 0.0, 0.065, 0.045);                                           // big eyes, a night-time look
    }
  })
});

Registry.defineAnimal({
  id: 'cao_vit_gibbon', speed: 1.0, r: 0.4, reach: 0.65, editor: editor('#d8b87a', null),
  behavior: () => [['wander', 2.5], ['idle', 3], ['graze', 1.5]],
  // Walks upright with its long arms up for balance; its moment: the morning song, arms up, head back
  headPose: (a, m, t) => [0.8, moment(a) ? 0.55 + Math.sin(t * 7 + a.ph) * 0.12 : a.state === 'graze' ? -0.5 : 0],
  pose(a, moving, t, dt = 0.016) {
    const sing = moment(a);
    a.arms.forEach((arm, i) => {
      const up = sing ? 2.6 + Math.sin(t * 5 + i * Math.PI) * 0.35 : moving ? 2.2 + Math.sin(t * 8 + i) * 0.2 : 0.3;
      arm.rotation.z = damp(arm.rotation.z, up, 6, dt);
    });
    a.mouth.visible = !!sing;
    if (sing) a.mouth.scale.y = 0.6 + Math.abs(Math.sin(t * 9 + a.ph)) * 0.8;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Y = 0xd8b87a, Yd = 0xb8965a, K = 0x2b2522;
    const legs = [0.09, -0.09].map(z => limb(g, 0, z, 0.1, 0.3, Yd));
    B(0.3, 0.42, 0.3, Y, 0, 0.3, 0, g);                                           // upright body (a buff female)
    const arms = [0.19, -0.19].map(z => {
      const arm = grp(0.0, 0.66, z, 0, 1, g);
      B(0.08, 0.6, 0.08, Yd, 0, -0.6, 0, arm);                                    // very long arms…
      B(0.1, 0.08, 0.1, K, 0, -0.64, 0, arm);                                     // …with dark hands
      return arm;
    });
    const h = grp(0.04, 0.74, 0, 0, 1, g);
    B(0.24, 0.24, 0.24, Y, 0, 0, 0, h);
    B(0.2, 0.06, 0.2, K, -0.02, 0.2, 0, h);                                       // black crown cap
    B(0.04, 0.16, 0.16, 0x3a302a, 0.12, 0.02, 0, h);                              // dark face, pale ring around it
    pairZ(0.05, z => B(0.02, 0.035, 0.035, 0xf0e6c8, 0.135, 0.07, z, h));
    pairZ(0.05, z => B(0.015, 0.022, 0.022, EYE, 0.142, 0.07, z, h));
    const mouth = B(0.02, 0.05, 0.06, 0x7a2a2a, 0.14, -0.04, 0, h);              // open when it sings
    mouth.visible = false;
    return { g, head: h, legs, arms, mouth, legH: 0.3, s };
  }
});

Registry.defineAnimal({
  id: 'snub_nosed_monkey', speed: 1.1, r: 0.42, reach: 0.65, editor: editor('#2b2a2e', null),
  behavior: () => [['wander', 2.5], ['idle', 2.5], ['graze', 2], ['rest', 1]],
  // Its moment: sits up and munches young leaves, one hand to its mouth
  headPose: (a, m, t) => [0.6, moment(a) ? 0.1 + Math.sin(t * 10 + a.ph) * 0.06 : a.state === 'graze' ? -0.8 : 0],
  pose(a, moving, t, dt = 0.016) {
    const eat = moment(a);
    a.g.rotation.z = damp(a.g.rotation.z, eat ? 0.7 : 0, 4, dt);
    a.legs[0].rotation.z = damp(a.legs[0].rotation.z, eat ? 2.2 + Math.sin(t * 10 + a.ph) * 0.15 : a.legs[0].rotation.z, 6, dt);
    a.leaf.visible = !!eat;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x2b2a2e, W = 0xece6d8, Bl = 0x9ab4cc, P = 0xe88a9a;
    const legs = quadLegs(g, 0.17, 0.12, 0.1, 0.32, K);
    legs.forEach(l => B(0.105, 0.14, 0.105, W, 0, -0.2, 0, l));                  // pale inner limbs
    B(0.54, 0.36, 0.32, K, 0, 0.26, 0, g);                                       // black back…
    B(0.4, 0.08, 0.33, W, 0.02, 0.24, 0, g);                                     // …creamy belly
    const tail = grp(-0.27, 0.48, 0, 0, 1, g), hang = grp(0, 0, 0, 0, 1, tail);  // long dark tail hanging down
    hang.rotation.z = 0.8;
    B(0.66, 0.07, 0.07, K, -0.33, -0.035, 0, hang);
    const h = grp(0.28, 0.7, 0, 0, 1, g);
    B(0.28, 0.28, 0.3, K, 0.0, -0.06, 0, h);
    B(0.05, 0.18, 0.2, Bl, 0.15, -0.06, 0, h);                                   // pale blue face
    pairZ(0.12, z => B(0.08, 0.14, 0.06, W, 0.12, -0.12, z, h));                 // white cheeks
    B(0.04, 0.05, 0.06, 0x7a8ea4, 0.19, 0.0, 0, h).rotation.z = 0.7;             // the snub nose, turned up
    B(0.02, 0.03, 0.09, P, 0.18, -0.09, 0, h);                                   // pink lips
    pairZ(0.05, z => B(0.02, 0.03, 0.04, EYE, 0.18, 0.04, z, h));
    const leaf = B(0.12, 0.02, 0.08, 0x6fae3a, 0.22, -0.12, 0.06, h);            // a young leaf at its mouth
    leaf.visible = false;
    return { g, head: h, legs, tail, leaf, legH: 0.32, s };
  }
});

Registry.defineAnimal({
  id: 'owston_civet', speed: 0.9, r: 0.38, reach: 0.6, editor: editor('#d8c49a', null),
  behavior: () => [['wander', 3], ['idle', 2], ['graze', 3]],
  // Its moment: nose down to the earth, sniffing fast for worms
  headPose: (a, m, t) => [0.5, moment(a) ? -1.0 + Math.sin(t * 18 + a.ph) * 0.08 : a.state === 'graze' ? -0.8 : m ? -0.15 : 0],
  pose(a) { a.shine.visible = !!a._shine; },
  model: s => quadruped(s, {
    coat: 0xd8c49a, legColor: 0x3a302a, body: [0.78, 0.24, 0.24], legH: 0.2, legW: 0.07, headSize: [0.26, 0.14, 0.14], headAt: [0.4, 0.4],
    build(g, h, parts) {
      const K = 0x2b2522;
      for (let i = 0; i < 4; i++) B(0.08, 0.03, 0.25, K, 0.24 - i * 0.18, 0.4, 0, g); // broad black bands over the back
      pairZ(0.121, z => { for (let i = 0; i < 4; i++) B(0.08, 0.12, 0.01, K, 0.24 - i * 0.18, 0.28, z, g); });
      const tail = grp(-0.39, 0.32, 0, 0, 1, g);                                    // long tail: two dark rings, black tip half
      B(0.24, 0.07, 0.07, 0xd8c49a, -0.12, -0.03, 0, tail);
      for (const x of [-0.06, -0.17]) B(0.05, 0.075, 0.075, K, x, -0.035, 0, tail);
      B(0.26, 0.07, 0.07, K, -0.37, -0.035, 0, tail);
      tail.rotation.z = -0.25;
      parts.tail = tail;
      B(0.16, 0.08, 0.08, 0xd8c49a, 0.22, -0.1, 0, h);                              // long pointed snout
      B(0.04, 0.04, 0.05, K, 0.31, -0.08, 0, h);
      B(0.26, 0.02, 0.03, K, 0.08, 0.035, 0, h);                                    // black stripe down the face
      pairZ(0.045, z => B(0.18, 0.02, 0.02, K, 0.1, -0.02, z, h));
      pairZ(0.06, z => B(0.04, 0.06, 0.05, 0xc8b48a, -0.03, 0.05, z, h));           // small round ears
      eyes(h, 0.1, -0.01, 0.06, 0.035);
      parts.shine = shine(h, 0.125, -0.01, 0.06);
    }
  })
});

/* ── Đầm lầy (wetland) ─────────────────────────────────────── */
Registry.defineAnimal({
  id: 'swinhoe_turtle', speed: 0.3, r: 0.8, reach: 1.2, turn: 0.8, editor: editor('#6b6a52', null),
  behavior: () => [['idle', 4], ['wander', 1.5], ['rest', 2]],
  // Its moment: the long neck stretches up for a breath
  headPose: (a, m, t) => [0.4, moment(a) ? 0.5 + Math.sin(t * 2 + a.ph) * 0.05 : -0.05],
  pose(a, moving, t, dt = 0.016) {
    a.neck.scale.x = damp(a.neck.scale.x, moment(a) ? 1.9 : 1, 4, dt);
    a.head.position.x = a.neckBase + (a.neck.scale.x - 1) * 0.22;
    a.head.position.y = a.headY + (a.neck.scale.x - 1) * 0.12;
    a.legs.forEach((l, i) => { l.rotation.z = moving ? Math.sin(t * 4 + i * Math.PI / 2 + a.ph) * 0.4 : 0; });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), O = 0x6b6a52, Od = 0x58573f, Sk = 0x8a8a6a, P = 0xd8d0a8;
    const legs = quadLegs(g, 0.4, 0.42, 0.16, 0.12, Sk);
    B(1.3, 0.16, 1.0, O, 0, 0.1, 0, g);                                           // broad flat leathery shell
    B(0.9, 0.08, 0.7, Od, -0.02, 0.26, 0, g);
    for (const [x, z] of [[0.25, 0.2], [-0.2, -0.25], [-0.35, 0.18], [0.1, -0.1]]) B(0.1, 0.02, 0.1, P, x, 0.34, z, g); // pale spots
    B(1.24, 0.04, 0.94, 0xd8d0b0, 0, 0.08, 0, g);                                 // pale rim underneath
    const neckBase = 0.6, headY = 0.16;
    const neck = grp(neckBase, 0.16, 0, 0.0, 1, g);
    B(0.22, 0.12, 0.14, Sk, 0.11, -0.06, 0, neck);
    const h = grp(neckBase, headY, 0, 0, 1, g);
    B(0.26, 0.14, 0.18, Sk, 0.18, -0.07, 0, h);
    B(0.1, 0.05, 0.05, Od, 0.34, -0.05, 0, h);                                    // the soft snorkel nose
    pairZ(0.07, z => B(0.03, 0.04, 0.04, EYE, 0.26, -0.01, z, h));
    return { g, head: h, neck, legs, legH: 0.12, s, neckBase, headY };
  }
});

Registry.defineAnimal({
  id: 'sarus_crane', speed: 0.8, r: 0.45, reach: 0.8, editor: editor('#a8acb0', null),
  behavior: (a, w) => [['wander', 2.5], ['idle', 2], ['graze', 2.5], ['goDrink', 1 * w]],
  headPose: (a, m, t) => [0.4, moment(a) ? 0.4 + Math.sin(t * 6 + a.ph) * 0.2 : a.state === 'graze' || a.state === 'drinking' ? -1.3 : Math.sin(t * 0.8 + a.ph) * 0.06],
  // Its moment: the dance — wings spread wide, bowing and hopping
  pose(a, moving, t, dt = 0.016) {
    const dance = moment(a);
    a.wings.forEach(w => { w.rotation.x = damp(w.rotation.x, w.userData.side * (dance ? 1.0 + Math.sin(t * 7 + a.ph) * 0.35 : 0), 8, dt); });
    if (dance) a.g.position.y += Math.abs(Math.sin(t * 3.5 + a.ph)) * 0.25 * a.s;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Gy = 0xa8acb0, Gd = 0x8a8e94, R = 0xd2402e;
    const legs = [0.08, -0.08].map(z => limb(g, 0, z, 0.05, 1.0, 0xc8848a));
    B(0.66, 0.34, 0.34, Gy, 0, 0.98, 0, g);
    B(0.3, 0.26, 0.3, Gd, -0.36, 1.02, 0, g);                                    // drooping grey tail feathers
    const wings = [0.17, -0.17].map((z, i) => {
      const w = grp(0.02, 1.28, z, 0, 1, g);
      B(0.56, 0.04, 0.5, Gd, -0.06, 0, (i ? -1 : 1) * 0.25, w);
      B(0.2, 0.04, 0.5, 0x6a6e74, -0.3, 0.01, (i ? -1 : 1) * 0.25, w);           // darker flight feathers
      w.userData.side = i ? -1 : 1;
      return w;
    });
    const h = grp(0.28, 1.26, 0, 0, 1, g);
    B(0.09, 0.66, 0.09, Gy, 0.02, 0, 0, h);                                      // long neck
    B(0.2, 0.15, 0.14, R, 0.08, 0.64, 0, h);                                     // bare red head
    B(0.1, 0.05, 0.1, 0xd8dcd0, 0.06, 0.73, 0, h);                               // pale grey crown
    B(0.2, 0.05, 0.05, 0x5a5a52, 0.26, 0.64, 0, h);                              // long pointed bill
    pairZ(0.07, z => B(0.035, 0.035, 0.035, 0xe8a83a, 0.13, 0.68, z, h));
    return { g, head: h, legs, wings, legH: 1.0, s };
  }
});

Registry.defineAnimal({
  id: 'shoebill', speed: 0.6, r: 0.5, reach: 0.85, editor: editor('#8a98a8', null),
  behavior: (a, w) => [['idle', 5], ['wander', 1.5], ['graze', 1.5], ['goDrink', 1 * w]],
  // Its moment: the bill clatter — the head nods fast, the big jaw snapping
  headPose: (a, m, t) => [0.3, moment(a) ? Math.sin(t * 16 + a.ph) * 0.12 - 0.15 : a.state === 'graze' ? -1.0 : -0.1],
  pose(a, moving, t) { a.jaw.rotation.z = moment(a) ? -Math.abs(Math.sin(t * 22 + a.ph)) * 0.35 : 0; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Bg = 0x8a98a8, Bd = 0x6e7c8c, Y = 0xd8c890;
    const legs = [0.1, -0.1].map(z => limb(g, 0, z, 0.06, 0.78, 0x3a3a3a));
    B(0.56, 0.5, 0.44, Bg, 0, 0.76, 0, g);
    pairZ(0.225, z => B(0.46, 0.34, 0.02, Bd, -0.06, 0.86, z, g));             // folded wings
    B(0.2, 0.2, 0.3, Bd, -0.34, 0.86, 0, g);
    const h = grp(0.22, 1.24, 0, 0, 1, g);
    B(0.14, 0.24, 0.16, Bg, 0.0, -0.16, 0, h);                                    // short thick neck
    B(0.3, 0.28, 0.3, Bg, 0.06, 0.02, 0, h);                                      // big head
    B(0.06, 0.08, 0.04, Bd, -0.1, 0.24, 0, h);                                    // little tuft at the back
    B(0.34, 0.12, 0.22, Y, 0.34, 0.02, 0, h);                                     // the huge shoe-shaped bill…
    B(0.06, 0.1, 0.06, 0x8a7a4a, 0.5, -0.02, 0, h);                               // …hooked at the tip
    const jaw = grp(0.2, -0.04, 0, 0, 1, h);
    B(0.32, 0.08, 0.2, 0xc8b880, 0.14, -0.04, 0, jaw);
    pairZ(0.15, z => B(0.04, 0.05, 0.05, 0xe8e0a0, 0.14, 0.08, z, h));            // pale staring eyes
    pairZ(0.152, z => B(0.02, 0.025, 0.025, EYE, 0.15, 0.08, z, h));
    return { g, head: h, jaw, legs, legH: 0.78, s };
  }
});

/* ── Khu nhiệt đới (tropical) ──────────────────────────────── */
Registry.defineAnimal({
  id: 'malayan_tapir', speed: 0.9, r: 0.6, reach: 0.95, editor: editor('#2a2628', null),
  behavior: (a, w) => [['wander', 2.5], ['graze', 3], ['idle', 2], ['goDrink', 1.5 * w]],
  // Its moment: head up, the short trunk curled up to sniff the wind
  headPose: (a, m, t) => [0.5, moment(a) ? 0.3 : a.state === 'graze' || a.state === 'drinking' ? -0.8 : m ? -0.1 : 0],
  pose(a, moving, t, dt = 0.016) {
    a.trunk.rotation.z = damp(a.trunk.rotation.z, moment(a) ? 0.9 + Math.sin(t * 6 + a.ph) * 0.25 : a.state === 'graze' ? -0.6 : -0.3, 6, dt);
  },
  model: s => quadruped(s, {
    coat: 0x2a2628, body: [0.92, 0.46, 0.42], legH: 0.36, legW: 0.13, headSize: [0.36, 0.26, 0.24], headAt: [0.5, 0.66], tail: [0.08, 0.05],
    build(g, h, parts) {
      const K = 0x2a2628, W = 0xe8e2d4;
      B(0.5, 0.47, 0.43, W, -0.21, 0.283, 0, g);                                   // the white saddle, middle to rump
      const trunk = grp(0.27, -0.03, 0, 0, 1, h);                                  // short trunk: nose and upper lip
      B(0.12, 0.08, 0.1, K, 0.06, -0.04, 0, trunk);
      B(0.04, 0.05, 0.07, 0x3a3436, 0.13, -0.05, 0, trunk);
      parts.trunk = trunk;
      pairZ(0.09, z => { B(0.05, 0.08, 0.06, K, -0.06, 0.13, z, h); B(0.055, 0.025, 0.065, W, -0.06, 0.2, z, h); }); // round ears, white rims
      eyes(h, 0.18, 0.05, 0.11, 0.035);                                            // small eyes
    }
  })
});

Registry.defineAnimal({
  id: 'sifaka', speed: 1.0, r: 0.35, reach: 0.6, editor: editor('#f0ece4', null),
  behavior: () => [['wander', 2.5], ['idle', 3], ['graze', 1.5]],
  // Upright on its long legs; its moment: the sideways dance — hops on both feet, arms out wide
  headPose: (a, m, t) => [0.7, moment(a) ? 0.1 : a.state === 'graze' ? -0.5 : 0],
  pose(a, moving, t, dt = 0.016) {
    const dance = moment(a);
    a.arms.forEach(arm => { arm.rotation.x = damp(arm.rotation.x, arm.userData.side * (dance ? 1.5 : moving ? 0.5 : 0.15), 8, dt); });
    if (dance) {
      a.g.position.y += Math.abs(Math.sin(t * 7 + a.ph)) * 0.22 * a.s;
      a.legs.forEach(l => { l.rotation.z = 0.25; });                                // feet together, knees bent
    }
    a.g.rotation.x = damp(a.g.rotation.x, dance ? Math.sin(t * 3.5 + a.ph) * 0.15 : 0, 6, dt);
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), W = 0xf0ece4, R = 0x9a4a2a, K = 0x2b2522;
    const legs = [0.08, -0.08].map(z => limb(g, 0, z, 0.1, 0.34, W));
    legs.forEach(l => B(0.11, 0.14, 0.11, R, 0, -0.14, 0, l));                     // chestnut thighs
    B(0.26, 0.4, 0.26, W, 0, 0.3, 0, g);                                           // upright white body…
    B(0.03, 0.22, 0.18, R, 0.13, 0.42, 0, g);                                      // …chestnut chest
    const arms = [0.15, -0.15].map((z, i) => {
      const arm = grp(0.02, 0.66, z, 0, 1, g);
      B(0.07, 0.26, 0.07, R, 0, -0.26, 0, arm);                                    // short chestnut arms
      arm.userData.side = i ? -1 : 1;
      return arm;
    });
    const tail = grp(-0.13, 0.36, 0, 0, 1, g);
    B(0.06, 0.34, 0.06, W, -0.03, -0.34, 0, tail).rotation.z = -0.15;              // long tail down to the ground
    const h = grp(0.04, 0.72, 0, 0, 1, g);
    B(0.2, 0.18, 0.2, W, 0, -0.02, 0, h);
    B(0.04, 0.12, 0.12, K, 0.1, -0.03, 0, h);                                      // black bare face
    B(0.05, 0.05, 0.07, K, 0.13, -0.06, 0, h);                                     // small snout
    pairZ(0.035, z => B(0.02, 0.03, 0.03, 0xe8b83a, 0.12, 0.02, z, h));            // golden eyes
    pairZ(0.035, z => B(0.015, 0.018, 0.018, EYE, 0.128, 0.02, z, h));
    return { g, head: h, legs, arms, tail, legH: 0.34, s };
  }
});

Registry.defineAnimal({
  id: 'pygmy_loris', speed: 0.4, r: 0.25, reach: 0.45, editor: editor('#c0783e', null),
  behavior: () => [['wander', 2], ['idle', 3.5], ['graze', 2]],
  // Slow and quiet; its moment: it rears up and lifts both hands over its head (the elbow glands)
  headPose: (a, m, t) => [0.4, moment(a) ? -0.35 : a.state === 'graze' ? -0.6 : 0],
  pose(a, moving, t, dt = 0.016) {
    const guard = moment(a);
    a.g.rotation.z = damp(a.g.rotation.z, guard ? 0.9 : 0, 5, dt);
    if (guard) [0, 1].forEach(i => { a.legs[i].rotation.z = 2.7 + Math.sin(t * 4 + a.ph + i) * 0.1; });
    a.shine.visible = !!a._shine;
  },
  model: s => quadruped(s, {
    coat: 0xc0783e, legColor: 0xa8642e, body: [0.36, 0.2, 0.2], legH: 0.14, legW: 0.06, headSize: [0.18, 0.16, 0.18], headAt: [0.2, 0.36],
    build(g, h, parts) {
      const Rd = 0x6a3a1a;
      B(0.34, 0.02, 0.05, Rd, 0, 0.312, 0, g);                                     // dark stripe down the back
      B(0.05, 0.06, 0.08, 0xe8d0a8, 0.13, -0.04, 0, h);                            // pale muzzle
      pairZ(0.045, z => B(0.03, 0.07, 0.07, 0x4a2a14, 0.12, 0.0, z, h));           // dark rings round…
      pairZ(0.045, z => B(0.02, 0.045, 0.045, 0xe8a83a, 0.132, 0.01, z, h));       // …huge amber eyes
      pairZ(0.045, z => B(0.01, 0.025, 0.025, EYE, 0.142, 0.01, z, h));
      B(0.02, 0.08, 0.025, 0xf0e6c8, 0.135, 0.02, 0, h);                           // white stripe between the eyes
      pairZ(0.07, z => B(0.03, 0.04, 0.04, 0xa8642e, -0.02, 0.09, z, h));          // tiny ears in the fur
      parts.shine = shine(h, 0.15, 0.01, 0.045, 0.045);
    }
  })
});

/* ── Đồng cỏ Savanna ───────────────────────────────────────── */
Registry.defineAnimal({
  id: 'hirola', speed: 1.3, r: 0.5, reach: 0.85, editor: editor('#b88a5a', null),
  behavior: (a, w) => [['wander', 2.5], ['graze', 3], ['idle', 2], ['goDrink', 1 * w]],
  // Its moment: head down to a grass stem, rubbing the dark gland under its eye on it
  headPose: (a, m, t) => [0.5, moment(a) ? -0.75 : a.state === 'graze' || a.state === 'drinking' ? -1.1 : m ? -0.05 : 0.05],
  pose(a, moving, t, dt = 0.016) {
    const rub = moment(a);
    a.head.rotation.x = damp(a.head.rotation.x, rub ? Math.sin(t * 8 + a.ph) * 0.3 : 0, 8, dt);
    a.grass.visible = !!rub;
  },
  model: s => quadruped(s, {
    coat: 0xb88a5a, legColor: 0xa87a4a, body: [0.8, 0.36, 0.3], legH: 0.56, legW: 0.07, headSize: [0.32, 0.2, 0.18], headAt: [0.46, 1.05], tail: [0.26, 0.05, 0xe8e2d4],
    build(g, h, parts) {
      const coat = 0xb88a5a, Wh = 0xf2ece0, K = 0x2a2018, Hn = 0x4a3a2a;
      B(0.14, 0.3, 0.14, coat, 0.38, 0.72, 0, g);                                  // neck
      B(0.6, 0.04, 0.29, 0xe8dcc4, 0, 0.445, 0, g);                                // pale belly
      B(0.1, 0.1, 0.12, 0xa87a4a, 0.25, -0.06, 0, h);                              // muzzle
      B(0.03, 0.04, 0.08, 0x3a2a1a, 0.3, -0.03, 0, h);                             // nose
      pairZ(0.092, z => B(0.09, 0.06, 0.012, Wh, 0.08, 0.02, z, h));               // white "spectacles" round the eyes
      eyes(h, 0.08, 0.025, 0.098, 0.035);
      pairZ(0.093, z => B(0.04, 0.04, 0.014, K, 0.16, -0.02, z, h));               // the dark glands: "four eyes"
      pairZ(0.09, z => B(0.04, 0.1, 0.06, coat, -0.05, 0.1, z, h));                // ears
      pairZ(0.045, z => {                                                          // lyre-shaped, ringed horns
        const hg = grp(0.0, 0.1, z, 0, 1, h);
        hg.rotation.z = 0.35;
        B(0.035, 0.24, 0.035, Hn, 0, 0, 0, hg);
        for (const y of [0.05, 0.1, 0.15]) B(0.042, 0.015, 0.042, 0x3a2e22, 0, y, 0, hg);
        B(0.03, 0.08, 0.03, Hn, 0.04, 0.22, 0, hg).rotation.z = -0.6;              // tips turn forward
      });
      parts.grass = grp(0.56, 0, 0.13, 0, 1, g);                                   // the tall stem it marks, by its cheek
      B(0.03, 0.86, 0.03, 0x7aa83a, 0, 0, 0, parts.grass);
      B(0.06, 0.08, 0.04, 0xc8b46a, 0, 0.84, 0, parts.grass);                       // seed head
      B(0.025, 0.5, 0.025, 0x6a9a32, 0.04, 0, 0.03, parts.grass);
      parts.grass.visible = false;
    }
  })
});

/* ── Rừng ôn đới (temperate) ───────────────────────────────── */
Registry.defineAnimal({
  id: 'black_footed_ferret', speed: 1.1, r: 0.3, reach: 0.5, editor: editor('#d8c49a', null),
  behavior: () => [['wander', 3], ['idle', 2], ['graze', 2]],
  // Its moment: the "war dance" — back arched, hopping and swaying side to side, tail up
  headPose: (a, m, t) => [0.6, moment(a) ? 0.25 : a.state === 'graze' ? -0.7 : 0],
  pose(a, moving, t, dt = 0.016) {
    const dance = moment(a);
    if (dance) a.g.position.y += Math.abs(Math.sin(t * 9 + a.ph)) * 0.14 * a.s;
    a.g.rotation.x = damp(a.g.rotation.x, dance ? Math.sin(t * 4.5 + a.ph) * 0.3 : 0, 8, dt);
    a.g.rotation.z = damp(a.g.rotation.z, dance ? 0.15 : 0, 6, dt);
    a.tail.rotation.z = damp(a.tail.rotation.z, dance ? 0.7 : -0.15, 6, dt);
    a.shine.visible = !!a._shine;
  },
  model: s => quadruped(s, {
    coat: 0xd8c49a, legColor: 0x2b2522, body: [0.6, 0.16, 0.16], legH: 0.1, legW: 0.06, headSize: [0.18, 0.13, 0.14], headAt: [0.34, 0.24],
    build(g, h, parts) {
      const K = 0x2b2522, W = 0xf0ebe0;
      B(0.24, 0.165, 0.165, 0xc8b080, -0.1, 0.078, 0, g);                         // a darker saddle on the back
      const tail = grp(-0.3, 0.2, 0, 0, 1, g);
      B(0.2, 0.06, 0.06, 0xd8c49a, -0.1, -0.03, 0, tail);
      B(0.1, 0.065, 0.065, K, -0.24, -0.032, 0, tail);                             // black tail tip
      tail.rotation.z = -0.15;
      parts.tail = tail;
      B(0.02, 0.04, 0.145, K, 0.13, -0.005, 0, h);                                 // the black bandit mask…
      pairZ(0.071, z => B(0.08, 0.04, 0.01, K, 0.07, -0.005, z, h));               // …round the sides
      B(0.06, 0.05, 0.09, W, 0.14, -0.05, 0, h);                                   // white muzzle
      B(0.02, 0.025, 0.03, K, 0.175, -0.035, 0, h);
      pairZ(0.05, z => B(0.03, 0.05, 0.04, W, -0.02, 0.07, z, h));                 // pale round ears
      pairZ(0.045, z => B(0.01, 0.02, 0.02, 0x4a3a2a, 0.142, 0.005, z, h));        // eyes inside the mask
      parts.shine = shine(h, 0.146, 0.005, 0.045, 0.03);
    }
  })
});

/** The species of this file, for the gallery and tests. */
export const WILD_IDS = ['cheo_cheo', 'cao_vit_gibbon', 'snub_nosed_monkey', 'owston_civet', 'swinhoe_turtle', 'sarus_crane',
  'shoebill', 'malayan_tapir', 'sifaka', 'pygmy_loris', 'hirola', 'black_footed_ferret'];
paintWild(); // v5 colour patches on the few-colour ones (voxel/v5-land.js)
