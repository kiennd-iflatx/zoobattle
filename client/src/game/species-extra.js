/**
 * World-only species — animals sold only at the village animal market (game-data
 * playerZoo.animalMarket), never placed in the public zoo's exhibits. Several are Vietnamese
 * (sao la, voọc chà vá chân nâu, gấu chó, tê tê, cá cóc Tam Đảo, gà lôi lam mào trắng), the rest
 * are world favourites the zoo did not have. Same archetypes and kit as species.js; each def only
 * states what makes the animal itself (2–4 signature features).
 */
import { kit, B, grp, add, G, limb } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { C } from './config.js';
import { damp } from './util.js';
import { quadLegs, pairZ } from './builders.js';
import { quadruped, fishBody, swimDepth, swimTail, swimFlukes, editor, eyes } from './species.js';

const EYE = C.EYE;

/* ── Rừng (forest) ─────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'saola', speed: 1.0, r: 0.55, reach: 0.9, editor: editor('#6b4426', null),
  behavior: (a, w) => [['wander', 2.5], ['graze', 4], ['idle', 3], ['run', 0.5], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.4 + Math.sin(t * 3 + a.ph) * 0.06 : m ? -0.12 : 0],
  model: s => quadruped(s, {
    coat: 0x6b4426, legColor: 0x4a2e1a, body: [1.05, 0.48, 0.4], legH: 0.6, legW: 0.12, headSize: [0.4, 0.3, 0.26], headAt: [0.54, 1.16], tail: [0.22, 0.1, 0x2a1d14],
    build(g, h) {
      const W = 0xf4efe6, K = 0x2a1d14;
      B(0.86, 0.03, 0.1, K, -0.04, 0.96, 0, g);                                   // dark line along the back
      // Two long, straight horns swept back along the line of the face (both sexes)
      pairZ(0.055, z => { B(0.035, 0.56, 0.035, K, -0.19, 0.01, z, h).rotation.z = 1.05; });
      B(0.03, 0.05, 0.22, W, 0.3, 0.03, 0, h);                                     // white band between the eyes
      pairZ(0.1, z => B(0.12, 0.06, 0.04, W, 0.22, -0.07, z, h));                  // white cheek marks
      B(0.1, 0.13, 0.18, 0x3a2414, 0.32, -0.12, 0, h);                             // dark muzzle
      B(0.08, 0.035, 0.14, W, 0.3, -0.135, 0, h);                                  // white chin
      pairZ(0.15, z => B(0.05, 0.1, 0.14, 0x6b4426, -0.04, 0.04, z, h));          // ears out to the side
      eyes(h, 0.29, 0.02, 0.09, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'sun_bear', speed: 0.8, r: 0.6, reach: 0.95, editor: editor('#2b2522', null),
  behavior: () => [['wander', 3], ['idle', 2.5], ['graze', 2], ['rest', 1.5], ['lick', 0.7]],
  headPose: (a, m) => [0.6, a.state === 'lick' ? 0.3 : a.state === 'graze' ? -0.8 : m ? -0.1 : 0],
  pose(a, moving, t) {
    if (!a.tongue) return;
    const on = a.state === 'lick';
    a.tongue.visible = !!on;
    if (on) a.tongue.scale.x = 0.7 + Math.abs(Math.sin(t * 6 + a.ph)) * 0.6;   // the long tongue flicks in and out
  },
  model: s => quadruped(s, {
    coat: 0x2b2522, body: [1.0, 0.6, 0.6], legH: 0.36, legW: 0.2, headSize: [0.46, 0.42, 0.5], headAt: [0.55, 0.88],
    build(g, h, parts) {
      const Y = 0xf0b443;
      B(0.04, 0.08, 0.28, Y, 0.5, 0.42, 0, g);                                    // golden U on the chest…
      pairZ(0.13, z => B(0.04, 0.2, 0.07, Y, 0.5, 0.42, z, g));                   // …its two arms
      B(0.16, 0.18, 0.26, 0xd8a468, 0.36, -0.18, 0, h);                            // pale muzzle
      B(0.05, 0.07, 0.12, 0x1d1d1d, 0.44, -0.08, 0, h);                            // nose
      pairZ(0.2, z => B(0.1, 0.1, 0.1, 0x2b2522, 0.0, 0.2, z, h));                // small round ears
      eyes(h, 0.34, 0.04, 0.12, 0.045);
      parts.tongue = B(0.2, 0.03, 0.07, 0xe07a8a, 0.5, -0.17, 0, h);
      parts.tongue.visible = false;
    }
  })
});
Registry.defineAnimal({
  id: 'pheasant', speed: 0.8, r: 0.35, reach: 0.6, editor: editor('#2c3d6e', null),
  behavior: () => [['wander', 3], ['graze', 3.5], ['idle', 2], ['run', 0.5]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' ? -1.0 + Math.sin(t * 7 + a.ph) * 0.1 : Math.sin(t * 1.2 + a.ph) * 0.08],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Bl = 0x2c3d6e, Bd = 0x1f2c52, R = 0xd23c2a, W = 0xf4f2ea;
    const legs = [0.07, -0.07].map(z => limb(g, 0, z, 0.045, 0.3, 0xc0503c));
    B(0.5, 0.3, 0.3, Bl, 0, 0.28, 0, g);
    pairZ(0.152, z => B(0.34, 0.16, 0.02, 0x3a5290, -0.02, 0.36, z, g));        // glossy blue folded wings
    const tail = grp(-0.22, 0.48, 0, 0, 1, g);                                    // tall arched tail, like a hen's
    B(0.3, 0.12, 0.1, Bd, -0.12, -0.02, 0, tail).rotation.z = -0.7;
    B(0.16, 0.08, 0.09, Bd, -0.3, 0.12, 0, tail).rotation.z = -0.15;
    const h = grp(0.22, 0.56, 0, 0, 1, g);
    B(0.1, 0.16, 0.1, Bl, 0.02, -0.04, 0, h);                                     // neck
    B(0.17, 0.13, 0.13, Bl, 0.05, 0.1, 0, h);
    pairZ(0.066, z => B(0.1, 0.1, 0.015, R, 0.07, 0.1, z, h));                    // red bare face skin
    B(0.07, 0.04, 0.05, 0xe8dcc0, 0.16, 0.14, 0, h);                              // beak
    B(0.14, 0.1, 0.05, W, -0.02, 0.22, 0, h).rotation.z = 0.35;                   // white crest, swept back
    pairZ(0.078, z => B(0.03, 0.03, 0.012, EYE, 0.09, 0.15, z, h));
    return { g, head: h, legs, tail, legH: 0.3, s };
  }
});

/* ── Nhiệt đới (tropical) ──────────────────────────────────── */
Registry.defineAnimal({
  id: 'douc', speed: 1.1, r: 0.45, reach: 0.7, editor: editor('#9a3a26', null),
  behavior: () => [['wander', 3], ['idle', 3], ['graze', 2], ['rest', 1.5], ['swing', 0.5]],
  pose(a, moving, t) { a.g.position.y += a.state === 'swing' ? Math.abs(Math.sin(t * 3 + a.ph)) * 0.7 * a.s : 0; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Gy = 0x8c8a84, K = 0x2b2a2e, M = 0x9a3a26, W = 0xf2efe6;
    const legs = quadLegs(g, 0.18, 0.13, 0.11, 0.34, K);
    // White forearms in front, maroon-red "stockings" behind; black hands, feet and thighs
    legs.forEach((l, i) => B(0.115, 0.2, 0.115, i < 2 ? W : M, 0, -0.3, 0, l));
    B(0.56, 0.38, 0.34, Gy, 0, 0.27, 0, g);
    const tail = grp(-0.28, 0.5, 0, 0, 1, g), hang = grp(0, 0, 0, 0, 1, tail);  // long white tail hanging down
    hang.rotation.z = 0.7;
    B(0.7, 0.07, 0.07, W, -0.35, -0.035, 0, hang);
    const h = grp(0.3, 0.72, 0, 0, 1, g);
    B(0.3, 0.3, 0.32, Gy, 0.02, -0.08, 0, h);
    B(0.11, 0.07, 0.33, K, 0.12, 0.16, 0, h);                                    // dark brow band
    B(0.05, 0.2, 0.22, 0xe8a24a, 0.18, -0.06, 0, h);                             // golden-orange face
    pairZ(0.13, z => B(0.1, 0.18, 0.07, W, 0.14, -0.12, z, h));                  // white whiskers framing it
    B(0.06, 0.07, 0.2, W, 0.19, -0.13, 0, h);                                    // white chin
    pairZ(0.055, z => B(0.03, 0.035, 0.06, K, 0.21, 0.06, z, h));                // slanted eyes
    B(0.03, 0.03, 0.05, 0xb0703a, 0.215, 0.0, 0, h);
    return { g, head: h, legs, tail, legH: 0.34, s };
  }
});
Registry.defineAnimal({
  id: 'capybara', speed: 0.6, r: 0.55, reach: 0.9, editor: editor('#9a6a42', null),
  behavior: (a, w) => [['idle', 3.5], ['graze', 3], ['rest', 2.5], ['wander', 1.5], ['goDrink', 1.5 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -0.9 + Math.sin(t * 3 + a.ph) * 0.05 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0x9a6a42, legColor: 0x7a5232, body: [1.0, 0.52, 0.54], legH: 0.26, legW: 0.15, headSize: [0.46, 0.34, 0.32], headAt: [0.5, 0.68],
    build(g, h) {
      B(0.05, 0.1, 0.22, 0x3a2a1c, 0.35, -0.04, 0, h);                            // blunt dark nose on the boxy head
      pairZ(0.12, z => B(0.06, 0.07, 0.08, 0x6b4a2e, -0.06, 0.18, z, h));         // tiny ears
      eyes(h, 0.14, 0.1, 0.165, 0.045);                                          // eyes high up, to see while swimming
      // A little bird resting on its back: everyone likes to sit on a capybara
      const Y = 0xf2c335;
      B(0.14, 0.09, 0.1, Y, -0.12, 0.728, 0, g);
      B(0.08, 0.08, 0.08, Y, -0.04, 0.79, 0, g);
      B(0.04, 0.025, 0.03, 0xe8893c, 0.015, 0.82, 0, g);
      B(0.1, 0.03, 0.06, 0xd9a826, -0.2, 0.79, 0, g);
      pairZ(0.041, z => B(0.02, 0.02, 0.005, EYE, -0.03, 0.835, z, g));
    }
  })
});
Registry.defineAnimal({
  id: 'lemur', speed: 1.1, r: 0.35, reach: 0.6, editor: editor('#9a958d', null),
  behavior: () => [['wander', 3], ['idle', 2], ['hop', 1.5], ['sunbathe', 1.2], ['graze', 1.5]],
  pose(a, moving, t) {
    // Sunbathing: sits up, arms spread to the sun
    const sun = a.state === 'sunbathe';
    a.g.rotation.z = damp(a.g.rotation.z, sun ? 0.75 : 0, 4, 0.05);
    a.legs[0].rotation.x = damp(a.legs[0].rotation.x, sun ? -1.1 : 0, 5, 0.05);
    a.legs[1].rotation.x = damp(a.legs[1].rotation.x, sun ? 1.1 : 0, 5, 0.05);
    if (a.state === 'hop' || moving) a.g.position.y += Math.abs(Math.sin(t * 6 + a.ph)) * 0.12 * a.s;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Gy = 0x9a958d, W = 0xeeeae2, K = 0x2b2a2e;
    const legs = quadLegs(g, 0.15, 0.1, 0.08, 0.28, Gy);
    B(0.46, 0.26, 0.26, Gy, 0, 0.22, 0, g);
    B(0.36, 0.06, 0.27, W, 0.02, 0.21, 0, g);                                   // pale belly
    // The black-and-white ringed tail, held up in a tall curve (tip black)
    const tail = grp(-0.22, 0.42, 0, 0, 1, g);
    const ring = [[-0.04, 0], [-0.08, 0.09], [-0.11, 0.18], [-0.13, 0.27], [-0.14, 0.36], [-0.13, 0.45], [-0.1, 0.54], [-0.05, 0.62], [0.01, 0.68], [0.08, 0.7]];
    ring.forEach(([x, y], i) => B(0.1, 0.1, 0.1, (ring.length - 1 - i) % 2 ? W : K, x, y, 0, tail));
    const h = grp(0.22, 0.5, 0, 0, 1, g);
    B(0.22, 0.2, 0.22, Gy, 0, -0.04, 0, h);
    B(0.03, 0.16, 0.2, W, 0.1, -0.03, 0, h);                                     // white face
    B(0.14, 0.09, 0.12, W, 0.14, -0.04, 0, h);                                   // fox-like snout
    B(0.04, 0.04, 0.06, K, 0.21, 0.0, 0, h);                                     // black nose
    pairZ(0.06, z => B(0.03, 0.08, 0.07, K, 0.11, 0.05, z, h));                  // black eye patches
    pairZ(0.06, z => B(0.02, 0.04, 0.04, 0xe8a33d, 0.125, 0.07, z, h));          // amber eyes
    pairZ(0.06, z => B(0.015, 0.02, 0.02, EYE, 0.137, 0.08, z, h));
    pairZ(0.1, z => B(0.05, 0.09, 0.06, Gy, -0.06, 0.14, z, h));                 // ears
    return { g, head: h, legs, tail, legH: 0.28, s };
  }
});

/* ── Đồng cỏ (savanna) ─────────────────────────────────────── */
Registry.defineAnimal({
  id: 'alpaca', speed: 0.9, r: 0.6, reach: 0.95, editor: editor('#eadfc8', null),
  behavior: (a, w) => [['graze', 4], ['wander', 2.5], ['idle', 2], ['hum', 0.6], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.7 + Math.sin(t * 3 + a.ph) * 0.05
    : a.state === 'hum' ? 0.12 + Math.sin(t * 4 + a.ph) * 0.1 : m ? -0.05 : 0],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Co = 0xeadfc8, Fl = 0xf6efdf;
    const legs = quadLegs(g, 0.3, 0.15, 0.13, 0.5, Co);
    legs.forEach(l => B(0.17, 0.2, 0.17, Fl, 0, -0.22, 0, l));                  // woolly leg tops
    B(0.9, 0.48, 0.5, Co, 0, 0.42, 0, g);
    B(0.84, 0.1, 0.52, Fl, -0.02, 0.86, 0, g);                                   // fluffy fleece on top
    const tail = grp(-0.45, 0.82, 0, 0, 1, g);
    B(0.14, 0.14, 0.14, Fl, -0.06, -0.08, 0, tail);
    // Long neck from the chest; the head group pivots at its base so grazing swings it down
    const h = grp(0.36, 0.62, 0, 0, 1, g);
    B(0.22, 0.7, 0.22, Co, 0.02, 0, 0, h);
    B(0.28, 0.24, 0.26, Co, 0.1, 0.62, 0, h);
    B(0.26, 0.1, 0.3, Fl, 0.04, 0.84, 0, h);                                     // pom-pom hairdo
    pairZ(0.08, z => { B(0.05, 0.16, 0.05, Co, -0.02, 0.9, z, h).rotation.x = z > 0 ? 0.2 : -0.2; }); // banana ears
    B(0.06, 0.1, 0.14, 0xd8c8a8, 0.25, 0.64, 0, h);                              // muzzle
    B(0.03, 0.03, 0.07, 0x4a3628, 0.28, 0.71, 0, h);                             // nose
    pairZ(0.13, z => B(0.05, 0.065, 0.03, EYE, 0.17, 0.74, z, h));               // big dark eyes
    return { g, head: h, legs, tail, legH: 0.5, s };
  }
});

/* ── Băng giá (arctic) ─────────────────────────────────────── */
Registry.defineAnimal({
  id: 'snow_leopard', speed: 1.25, r: 0.8, reach: 1.15, editor: editor('#d8d4ca', null),
  behavior: a => [['wander', 3], ['idle', 2.5], ['rest', a.state === 'rest' ? 0.5 : 2.5], ['run', 0.6]],
  model: s => quadruped(s, {
    coat: kit.patternMat('snow_leopard', 32, 32, (c, w, h) => {
      c.fillStyle = '#d8d4ca'; c.fillRect(0, 0, w, h); c.fillStyle = '#5c5852';
      for (let i = 0; i < 14; i++) {                                              // hollow rosettes
        const x = (i * 13) % w, y = (i * 9 + (i % 3) * 5) % h;
        c.fillRect(x, y, 4, 1); c.fillRect(x, y + 3, 4, 1); c.fillRect(x, y + 1, 1, 2); c.fillRect(x + 3, y + 1, 1, 2);
      }
    }),
    body: [1.35, 0.55, 0.56], legH: 0.42, legW: 0.2, headSize: [0.46, 0.42, 0.5], headAt: [0.74, 0.98], tail: [1.05, 0.2, 0xd0ccc2],
    build(g, h, parts) {
      parts.legs.forEach(l => B(0.27, 0.09, 0.27, 0xe6e2da, 0.02, -0.42, 0, l)); // big furry snowshoe paws
      B(0.2, 0.22, 0.22, 0x55514b, -0.98, -0.28, 0, parts.tail);                // dark tip of the long, thick tail
      B(1.1, 0.08, 0.57, 0xf0ede6, 0, 0.336, 0, g);                              // pale belly
      B(0.16, 0.18, 0.32, 0xf0ede6, 0.34, -0.3, 0, h);                           // muzzle
      B(0.05, 0.06, 0.1, 0xc48a86, 0.42, -0.2, 0, h);                            // pink nose
      pairZ(0.2, z => B(0.08, 0.1, 0.12, 0xd8d4ca, -0.02, 0.21, z, h));          // small round ears
      pairZ(0.18, z => B(0.04, 0.04, 0.04, 0x5c5852, 0.2, 0.12, z, h));          // spots on the head
      pairZ(0.15, z => B(0.04, 0.07, 0.07, 0xb8c9a8, 0.345, -0.02, z, h));       // pale grey-green eyes
      eyes(h, 0.36, -0.005, 0.15, 0.04);
    }
  })
});
Registry.defineAnimal({
  id: 'reindeer', speed: 1.0, r: 0.65, reach: 1.0, editor: editor('#8a7560', null),
  behavior: (a, w) => [['wander', 3], ['graze', 4], ['idle', 2], ['run', 0.6], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.4 + Math.sin(t * 3 + a.ph) * 0.06 : m ? -0.12 : 0],
  model: s => quadruped(s, {
    coat: 0x8a7560, legColor: 0x5a4a3a, body: [1.2, 0.56, 0.5], legH: 0.6, legW: 0.14, headSize: [0.42, 0.32, 0.3], headAt: [0.62, 1.2], tail: [0.12, 0.14, 0xf4efe6],
    build(g, h, parts) {
      const Pale = 0xeee6d4, A = 0xd8c49a;
      B(0.34, 0.34, 0.52, Pale, 0.46, 0.62, 0, g);                               // shaggy pale throat and chest
      B(0.06, 0.32, 0.4, Pale, -0.6, 0.62, 0, g);                                 // white rump
      parts.legs.forEach(l => B(0.17, 0.06, 0.17, 0x3a2e24, 0, -0.6, 0, l));      // broad hooves for snow
      // Big branching antlers (on females too), each with a brow tine over the face
      pairZ(0.09, z => {
        const an = grp(-0.04, 0.15, z, 0, 1, h);
        an.rotation.x = z > 0 ? 0.35 : -0.35;
        B(0.05, 0.46, 0.05, A, -0.06, 0, 0, an).rotation.z = 0.3;
        B(0.14, 0.04, 0.04, A, 0.01, 0.2, 0, an);
        B(0.12, 0.04, 0.04, A, -0.16, 0.3, 0, an);
        B(0.04, 0.14, 0.04, A, -0.16, 0.42, 0, an);
        B(0.12, 0.07, 0.025, A, 0.08, 0.02, 0, an);
      });
      B(0.14, 0.14, 0.22, 0x6b5a48, 0.3, -0.22, 0, h);                           // muzzle
      B(0.04, 0.06, 0.12, 0x2b2420, 0.37, -0.14, 0, h);                          // nose
      pairZ(0.15, z => B(0.06, 0.08, 0.12, 0x8a7560, -0.02, 0.06, z, h));        // ears
      eyes(h, 0.29, 0.0, 0.1, 0.05);
    }
  })
});

/* ── Nhà thú đêm (nocturnal) ───────────────────────────────── */
Registry.defineAnimal({
  id: 'pangolin', speed: 0.4, r: 0.35, reach: 0.6, editor: editor('#9a7448', null),
  behavior: () => [['wander', 3], ['graze', 3], ['idle', 2], ['curl', 0.8]],
  headPose: (a, m, t) => [0.6, a.state === 'graze' ? -0.6 + Math.sin(t * 8 + a.ph) * 0.06 : 0],
  // Curled up it is a scaly ball: the walking body hides and the ball shows
  pose(a) { const c = a.state === 'curl'; a.body.visible = !c; a.ball.visible = !!c; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Sc = 0x8a6a44, Sd = 0x5e4430;
    const body = grp(0, 0, 0, 0, 1, g);
    const legs = quadLegs(body, 0.18, 0.12, 0.08, 0.14, Sd);
    B(0.56, 0.26, 0.34, Sc, 0, 0.12, 0, body);
    for (let i = 0; i < 4; i++) B(0.14, 0.07, 0.38 - i * 0.02, Sd, 0.2 - i * 0.14, 0.33, 0, body).rotation.z = -0.35; // overlapping scales
    const tail = grp(-0.28, 0.26, 0, 0, 1, body);
    B(0.24, 0.18, 0.24, Sc, -0.12, -0.12, 0, tail);
    B(0.22, 0.13, 0.17, Sc, -0.32, -0.15, 0, tail);
    B(0.18, 0.09, 0.1, Sc, -0.5, -0.18, 0, tail);
    [[-0.1, 0.04, 0.26], [-0.3, -0.03, 0.19], [-0.48, -0.1, 0.12]].forEach(([x, y, w]) => B(0.08, 0.04, w, Sd, x, y, 0, tail));
    const h = grp(0.28, 0.26, 0, 0, 1, body);
    B(0.18, 0.15, 0.18, Sc, 0.04, -0.08, 0, h);
    B(0.16, 0.08, 0.1, 0xb89a80, 0.18, -0.09, 0, h);                             // pointed pale snout
    B(0.03, 0.03, 0.05, 0x3a2a20, 0.265, -0.06, 0, h);
    pairZ(0.07, z => B(0.03, 0.035, 0.035, EYE, 0.12, -0.02, z, h));
    const ball = grp(0, 0, 0, 0, 1, g);
    ball.visible = false;
    add(G.dodeca(0.3), Sc, 0, 0.28, 0, ball);
    for (let k = 0; k < 4; k++) { const band = grp(0, 0.28, 0, 0, 1, ball); band.rotation.z = k * 0.8 - 1.2; B(0.08, 0.05, 0.5, Sd, 0, 0.27, 0, band); }
    return { g, head: h, legs, tail, legH: 0.14, s, body, ball };
  }
});
Registry.defineAnimal({
  id: 'kiwi', speed: 0.8, r: 0.3, reach: 0.5, editor: editor('#7a5a3a', null),
  behavior: () => [['wander', 3], ['graze', 3.5], ['idle', 2]],
  headPose: (a, m, t) => [0.6, a.state === 'graze' ? -0.9 + Math.sin(t * 6 + a.ph) * 0.08 : Math.sin(t * 1.1 + a.ph) * 0.06],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Br = 0x7a5a3a, Bd = 0x5e4430;
    const legs = [0.07, -0.07].map(z => limb(g, 0.02, z, 0.06, 0.14, 0xd0c09a));
    B(0.42, 0.34, 0.36, Br, -0.02, 0.12, 0, g);                                  // round, wingless body
    B(0.3, 0.08, 0.3, Br, -0.06, 0.44, 0, g);                                    // rounded back
    [[-0.2, 0.36, 0.08], [-0.2, 0.22, -0.1], [-0.14, 0.46, -0.06]].forEach(([x, y, z]) => B(0.1, 0.05, 0.06, Bd, x, y, z, g)); // shaggy, hair-like feathers
    const h = grp(0.18, 0.38, 0, 0, 1, g);
    B(0.16, 0.14, 0.16, Br, 0.02, 0, 0, h);
    B(0.34, 0.035, 0.035, 0xe0d2b0, 0.24, 0.02, 0, h).rotation.z = -0.3;         // long, down-curved beak
    B(0.02, 0.02, 0.04, 0x5a4a3a, 0.4, -0.03, 0, h);                             // nostrils at the very tip
    pairZ(0.075, z => B(0.025, 0.025, 0.02, EYE, 0.07, 0.08, z, h));
    return { g, head: h, legs, legH: 0.14, s };
  }
});

/* ── Thủy cung (aquarium, glass tanks) ─────────────────────── */
Registry.defineAnimal({
  id: 'narwhal', speed: 1.0, r: 0.9, reach: 1.4, turn: 0.9, aquatic: true, editor: editor('#8a949c', null),
  behavior: () => [['swim', 8], ['idle', 0.8]],
  hover: swimDepth(1.0, 2.0, 0.12, 0.7),
  pose: swimFlukes,
  model: s => fishBody(s, {
    color: 0x8a949c, belly: 0xe4e8ea, body: [1.5, 0.56, 0.52], snout: [0.3, 0.38, 0.44], tailLen: 0.42, tailColor: 0x7a848c, flukes: true,
    build(g, head) {
      [[0.4, 0.12], [0.1, -0.14], [-0.2, 0.1], [-0.45, -0.08], [0.25, -0.02], [-0.6, 0.12]]
        .forEach(([x, z]) => B(0.12, 0.02, 0.1, 0x5a646c, x, 0.28, z, g));         // mottled back, no dorsal fin
      pairZ(0.3, z => B(0.28, 0.04, 0.22, 0x7a848c, 0.4, -0.22, z, g));           // flippers
      // The tusk: one long spiral tooth growing out through the lip, a little to the left
      const tusk = grp(0.3, -0.04, 0.06, 0, 1, head);
      tusk.rotation.z = 0.06;
      B(1.05, 0.05, 0.05, 0xefe6cf, 0.525, -0.025, 0, tusk);
      for (let i = 0; i < 5; i++) B(0.03, 0.065, 0.065, 0xd6c9a8, 0.12 + i * 0.2, -0.0325, 0, tusk);
    }
  })
});
Registry.defineAnimal({
  id: 'axolotl', speed: 0.35, r: 0.25, reach: 0.45, turn: 1.4, aquatic: true, editor: editor('#f2a6b4', null),
  behavior: () => [['swim', 2.5], ['idle', 3.5]],
  hover: swimDepth(0.3, 1.2, 0.08, 0.8),
  pose(a, moving, t) {
    swimTail(a, moving, t);
    a.gills.forEach((gr, i) => { gr.rotation.z = 0.5 + Math.sin(t * 2 + i + a.ph) * 0.15; }); // feathery gills wave
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), P = 0xf2a6b4, Pl = 0xf8c4cc, Gl = 0xd8506e;
    B(0.4, 0.14, 0.18, P, 0, -0.07, 0, g);
    B(0.36, 0.035, 0.03, Pl, -0.04, 0.07, 0, g);                                 // fin ridge along the back
    pairZ(0.1, z => { B(0.05, 0.03, 0.08, P, 0.12, -0.09, z, g); B(0.05, 0.03, 0.08, P, -0.12, -0.09, z, g); }); // stubby legs
    const head = grp(0.2, 0, 0, 0, 1, g);
    B(0.18, 0.13, 0.26, P, 0.06, -0.075, 0, head);                               // wide, flat head
    // Three feathery gills on each side, like a crown
    const gills = [];
    pairZ(0.12, z => {
      const side = z > 0 ? 1 : -1;
      [0.5, 1.2, 1.9].forEach(fan => {
        const gr = grp(0, 0, z, 0, 1, head);
        gr.rotation.x = side * fan;
        B(0.03, 0.16, 0.03, Gl, 0, 0, 0, gr);
        B(0.06, 0.025, 0.02, Gl, -0.02, 0.06, 0, gr);
        B(0.06, 0.025, 0.02, Gl, -0.02, 0.12, 0, gr);
        gills.push(gr);
      });
    });
    pairZ(0.1, z => B(0.03, 0.03, 0.03, 0x2b1d16, 0.12, 0.03, z, head));
    B(0.02, 0.015, 0.14, 0xb85a6e, 0.15, -0.04, 0, head);                        // little smile
    const fin = grp(-0.2, 0, 0, 0, 1, g);
    B(0.26, 0.17, 0.015, Pl, -0.15, -0.085, 0, fin);
    B(0.3, 0.12, 0.025, 0xe58a9c, -0.15, -0.06, 0, fin);
    return { g, head, legs: [], fin, legH: 0, s, gills };
  }
});
Registry.defineAnimal({
  id: 'platypus', speed: 0.8, r: 0.35, reach: 0.6, turn: 1.8, aquatic: true, editor: editor('#6e4a30', null),
  behavior: () => [['swim', 5], ['idle', 1.5]],
  hover: swimDepth(0.4, 1.4, 0.12, 1.1),
  pose: swimTail,
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Br = 0x6e4a30, Bill = 0x3e3e44;
    B(0.5, 0.18, 0.28, Br, 0, -0.09, 0, g);
    B(0.44, 0.04, 0.29, 0xc8a07a, 0.02, -0.1, 0, g);                             // pale belly
    pairZ(0.17, z => { B(0.1, 0.025, 0.1, Bill, 0.16, -0.1, z, g); B(0.1, 0.025, 0.1, Bill, -0.14, -0.1, z, g); }); // webbed feet
    const head = grp(0.25, 0, 0, 0, 1, g);
    B(0.14, 0.14, 0.2, Br, 0.04, -0.07, 0, head);
    B(0.22, 0.045, 0.2, Bill, 0.2, -0.05, 0, head);                              // flat duck bill
    pairZ(0.03, z => B(0.02, 0.01, 0.02, 0x1d1d1d, 0.26, -0.005, z, head));
    pairZ(0.07, z => B(0.03, 0.03, 0.03, EYE, 0.09, 0.02, z, head));
    const fin = grp(-0.25, -0.02, 0, 0, 1, g);
    B(0.24, 0.05, 0.22, 0x5a3a24, -0.12, -0.04, 0, fin);                         // flat beaver-like tail
    return { g, head, legs: [], fin, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'tam_dao_newt', speed: 0.3, r: 0.2, reach: 0.4, turn: 1.6, aquatic: true, editor: editor('#3a2c24', null),
  behavior: () => [['swim', 3], ['idle', 3]],
  hover: swimDepth(0.35, 1.3, 0.1, 0.9),
  pose: swimTail,
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x3a2c24, Kd = 0x241a14, O = 0xe0602a;
    B(0.44, 0.1, 0.16, K, 0, -0.05, 0, g);
    B(0.4, 0.05, 0.18, O, 0, -0.08, 0, g);                                       // orange-red belly, showing on the flanks
    pairZ(0.091, z => [-0.12, 0.04, 0.12].forEach(x => B(0.04, 0.03, 0.01, Kd, x, -0.075, z, g))); // black spots on it
    for (const x of [-0.14, -0.04, 0.06, 0.14]) pairZ(0.04, z => B(0.035, 0.025, 0.035, Kd, x, 0.05, z, g)); // warty back
    pairZ(0.1, z => { B(0.05, 0.03, 0.07, K, 0.12, -0.07, z, g); B(0.05, 0.03, 0.07, K, -0.12, -0.07, z, g); });
    const head = grp(0.22, 0, 0, 0, 1, g);
    B(0.14, 0.08, 0.15, K, 0.05, -0.05, 0, head);
    B(0.12, 0.03, 0.14, O, 0.05, -0.07, 0, head);
    pairZ(0.07, z => B(0.04, 0.04, 0.03, EYE, 0.07, 0.0, z, head));
    const fin = grp(-0.22, 0, 0, 0, 1, g);                                        // flat paddle tail
    B(0.32, 0.1, 0.035, K, -0.16, -0.05, 0, fin);
    B(0.28, 0.03, 0.04, O, -0.15, -0.08, 0, fin);
    return { g, head, legs: [], fin, legH: 0, s };
  }
});
