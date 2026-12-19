/**
 * Species — The 22 animals added for the zone map. Plain Registry content, with a few
 * model helpers so each definition only states what makes that animal different.
 *
 * Optional def fields used by the AI: hover(a, t) → height above ground (fliers and swimmers),
 * turn (turn rate; low values give smooth curves). Rare states are simply low-weight
 * behaviors that a def's headPose/pose gives a look.
 * Sleep (state 'sleep', blended by a.sleep 0..1): sleepHover (perch height for fliers, default on
 * the ground), sleepHead (head tilt, default -0.5), sleepPose(a, k, t) for anything else.
 */
import { kit, B, grp, add, G, limb } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { C } from './config.js';
import { damp, pick, rand } from './util.js';
import { quadLegs, pairZ } from './builders.js';
import { playerDistance } from './ai.js';

const EYE = C.EYE;
const eyes = (h, x, y, z, size = 0.08) => pairZ(z, zz => B(0.04, size, size, EYE, x, y, zz, h));

/** A material this animal alone owns, for effects that change color per individual. */
const ownMat = (color, emissive = 0) => {
  const m = kit.mat(color).clone();
  if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 0; }
  return m;
};

/**
 * Four-legged animal. Dimensions are in model units; `build(g, head)` adds what is unique.
 * @param {{coat, body:[l,h,w], legH, legW, headSize:[l,h,w], headAt:[x,y], legs?:[fx,fz], legColor?, tail?}} o
 */
function quadruped(s, o) {
  const g = grp(0, 0, 0, 0, s, null);
  const [bl, bh, bw] = o.body;
  const [fx, fz] = o.legs || [bl * 0.34, bw * 0.34];
  const legs = quadLegs(g, fx, fz, o.legW, o.legH, o.legColor || o.coat);
  B(bl, bh, bw, o.coat, 0, o.legH * 0.8, 0, g);
  const head = grp(o.headAt[0], o.headAt[1], 0, 0, 1, g);
  const [hl, hh, hw] = o.headSize;
  B(hl, hh, hw, o.coat, hl * 0.25, -hh * 0.45, 0, head);
  let tail = null;
  if (o.tail) {
    const [len, thick, color] = o.tail;
    tail = grp(-bl / 2, o.legH * 0.8 + bh * 0.75, 0, 0, 1, g);
    B(len, thick, thick, color || o.coat, -len / 2, -thick / 2, 0, tail).rotation.z = 0.35;
  }
  const parts = { g, head, legs, tail, legH: o.legH, s };
  if (o.build) o.build(g, head, parts);
  return parts;
}

/** Two wings on a group, flapped by flapWings. */
function makeWings(g, x, y, z, len, depth, color, thick = 0.05) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g);
    B(depth, thick, len, color, 0, 0, (i ? -1 : 1) * len / 2, w);
    w.userData.side = i ? -1 : 1;
    return w;
  });
}
function flapWings(a, t, speed, amp, base = 0) {
  a.wings.forEach(w => { w.rotation.x = w.userData.side * (base + Math.sin(t * speed + a.ph) * amp); });
}

/** Swimmer's behavior and hover height. Each individual holds its own depth. */
const swimDepth = (min, max, amp, rate) => (a, t) => {
  if (a.depth === undefined) a.depth = rand(min, max);
  return a.depth + Math.sin(t * rate + a.ph) * amp;
};
const swimTail = (a, moving, t) => {
  if (a.fin) a.fin.rotation.y = Math.sin(t * (moving ? 7 : 3) + a.ph) * 0.45;
};
/** Whales and dolphins beat their flukes up and down (fish sweep side to side): the rear pitches about z. */
const swimFlukes = (a, moving, t) => {
  if (a.fin) a.fin.rotation.z = Math.sin(t * (moving ? 5 : 2.2) + a.ph) * (moving ? 0.38 : 0.2);
};

const editor = (color, tag, scale = 1) => ({ color, tag, scale, size: [1, 1] });

/* ── Forest ───────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'panda', speed: 0.5, r: 0.85, reach: 1.2, editor: editor('#f2f2ee', null),
  behavior: () => [['idle', 3], ['wander', 1.5], ['graze', 4], ['rest', 2], ['roll', 0.4]],
  pose(a, moving, t) { if (a.state === 'roll') a.g.rotation.z = Math.sin(t * 2 + a.ph) * 0.8; else a.g.rotation.z = damp(a.g.rotation.z, 0, 4, 0.05); },
  model: s => quadruped(s, {
    coat: 0xf2f2ee, legColor: 0x24262b, body: [1.35, 0.9, 0.95], legH: 0.45, legW: 0.3, headSize: [0.72, 0.68, 0.76], headAt: [0.7, 1.1],
    build(g, h) {
      B(0.42, 0.93, 0.99, 0x24262b, 0.26, 0.35, 0, g);                               // black band over the shoulders
      // The head box reaches x = 0.54 in front and y = 0.37 on top: the face sits on those faces
      const K = 0x24262b;
      pairZ(0.3, z => B(0.2, 0.2, 0.22, K, 0.06, 0.3, z, h));                        // round ears
      pairZ(0.2, z => B(0.04, 0.26, 0.2, K, 0.55, -0.06, z, h).rotation.x = z > 0 ? -0.3 : 0.3); // drooping eye patches
      pairZ(0.19, z => { B(0.04, 0.09, 0.09, 0xffffff, 0.575, 0.04, z, h); B(0.04, 0.05, 0.05, K, 0.59, 0.055, z, h); });
      B(0.12, 0.2, 0.32, 0xfbfbf8, 0.58, -0.3, 0, h);                                // muzzle
      B(0.05, 0.08, 0.14, K, 0.65, -0.17, 0, h);                                     // nose
      B(0.04, 0.03, 0.2, K, 0.645, -0.25, 0, h);                                     // mouth
      B(0.04, 0.07, 0.04, K, 0.645, -0.22, 0, h);
    }
  })
});
Registry.defineAnimal({
  id: 'red_panda', speed: 0.8, r: 0.5, reach: 0.8, editor: editor('#c0562a', null),
  behavior: () => [['wander', 3], ['idle', 3], ['graze', 2], ['rest', 2]],
  model: s => quadruped(s, {
    coat: 0xc0562a, legColor: 0x2b1d18, body: [0.85, 0.42, 0.42], legH: 0.26, legW: 0.15, headSize: [0.42, 0.36, 0.44], headAt: [0.42, 0.72], tail: [0.75, 0.2, 0xa0441f],
    build(g, h, parts) {
      [-0.25, -0.5].forEach(x => B(0.1, 0.22, 0.22, 0xf0d8b0, x, -0.21, 0, parts.tail));
      B(0.08, 0.14, 0.26, 0xf4efe6, 0.3, -0.16, 0, h);
      B(0.04, 0.05, 0.08, 0x2b1d18, 0.345, -0.08, 0, h);
      pairZ(0.16, z => B(0.1, 0.14, 0.14, 0x2b1d18, 0.02, 0.14, z, h));
      eyes(h, 0.325, 0.02, 0.1, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'wolf', speed: 1.15, r: 0.7, reach: 1.0, editor: editor('#7f868c', null),
  behavior: () => [['wander', 4], ['idle', 2], ['run', 0.8], ['rest', 1.5], ['howl', 0.3]],
  headPose: (a, m) => [0.5, a.state === 'howl' ? 1.0 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0x7f868c, body: [1.2, 0.55, 0.45], legH: 0.55, legW: 0.15, headSize: [0.46, 0.36, 0.38], headAt: [0.6, 1.05], tail: [0.7, 0.16, 0x5f656b],
    build(g, h) {
      B(0.34, 0.16, 0.2, 0xc9ced2, 0.38, -0.32, 0, h);
      B(0.05, 0.07, 0.1, 0x111111, 0.55, -0.22, 0, h);
      pairZ(0.13, z => B(0.08, 0.2, 0.1, 0x5f656b, 0.02, 0.0, z, h));
      eyes(h, 0.355, 0.0, 0.1, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'koala', speed: 0.3, r: 0.5, reach: 0.8, editor: editor('#9aa0a6', null),
  behavior: () => [['rest', 6], ['idle', 3], ['wander', 0.6], ['graze', 2]],
  model: s => quadruped(s, {
    coat: 0x9aa0a6, body: [0.7, 0.62, 0.55], legH: 0.22, legW: 0.17, headSize: [0.5, 0.48, 0.56], headAt: [0.34, 0.86],
    build(g, h) {
      pairZ(0.34, z => B(0.14, 0.3, 0.24, 0xc4c8cc, -0.02, -0.02, z, h));
      B(0.1, 0.2, 0.14, 0x2b2b33, 0.36, -0.2, 0, h);
      eyes(h, 0.385, 0.04, 0.15, 0.05);
    }
  })
});

/* ── Added with the fixed zoo layout: tiger, antelope, toucan, peacock ── */
Registry.defineAnimal({
  id: 'tiger', speed: 1.2, r: 0.9, reach: 1.3, editor: editor('#e8892b', null),
  behavior: a => [['wander', 3], ['idle', 3], ['rest', a.state === 'rest' ? 0.5 : 3]],
  model: s => quadruped(s, {
    coat: kit.patternMat('tiger', 32, 32, (c, w, h) => {
      c.fillStyle = '#e8892b'; c.fillRect(0, 0, w, h); c.fillStyle = '#23201c';
      for (let x = 2; x < w; x += 7) c.fillRect(x, 0, 2, h);
    }),
    body: [1.6, 0.72, 0.78], legH: 0.55, legW: 0.26, headSize: [0.6, 0.6, 0.7], headAt: [0.85, 1.25], tail: [0.8, 0.12, 0x23201c],
    build(g, h) {
      B(0.22, 0.26, 0.44, 0xf4efe6, 0.42, -0.42, 0, h);
      B(0.05, 0.08, 0.14, 0x2b1d18, 0.54, -0.3, 0, h);
      pairZ(0.26, z => B(0.12, 0.16, 0.16, 0xe8892b, 0.02, 0.26, z, h));
      eyes(h, 0.46, 0.0, 0.18, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'antelope', speed: 1.3, r: 0.6, reach: 0.9, editor: editor('#c98a4a', null),
  behavior: (a, w) => [['wander', 3], ['graze', 4], ['idle', 1.5], ['run', 1], ['goDrink', 1.2 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.5 + Math.sin(t * 3 + a.ph) * 0.06 : m ? -0.15 : 0],
  model: s => quadruped(s, {
    coat: 0xc98a4a, body: [1.15, 0.5, 0.42], legH: 0.72, legW: 0.12, headSize: [0.4, 0.32, 0.28], headAt: [0.58, 1.42], tail: [0.28, 0.1, 0x3a2a1c],
    build(g, h) {
      B(1.0, 0.14, 0.44, 0xf4efe6, 0, 0.56, 0, g);
      B(0.14, 0.14, 0.2, 0x3a2a1c, 0.3, -0.3, 0, h);
      pairZ(0.09, z => B(0.06, 0.5, 0.06, 0x3a2a1c, -0.02, 0.02, z, h));
      eyes(h, 0.31, 0.02, 0.08, 0.05);
    }
  })
});

/* ── Batch 1 roster growth: extra savanna/forest mammals (quadruped archetype) ── */
Registry.defineAnimal({
  id: 'deer', speed: 1.1, r: 0.55, reach: 0.9, editor: editor('#b07a43', null),
  behavior: (a, w) => [['wander', 3], ['graze', 4], ['idle', 2], ['run', 0.8], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.4 + Math.sin(t * 3 + a.ph) * 0.06 : m ? -0.12 : 0],
  model: s => quadruped(s, {
    coat: 0xb07a43, body: [1.05, 0.46, 0.4], legH: 0.62, legW: 0.1, headSize: [0.36, 0.3, 0.26], headAt: [0.52, 1.2], tail: [0.18, 0.1, 0xf4efe6],
    build(g, h) {
      B(0.9, 0.12, 0.42, 0xf4efe6, 0, 0.46, 0, g);               // white belly stripe
      pairZ(0.12, z => B(0.04, 0.3, 0.04, 0x6b4a28, 0.0, 0.26, z, h).rotation.z = z > 0 ? -0.25 : 0.25); // little antlers
      pairZ(0.13, z => B(0.06, 0.14, 0.1, 0xb07a43, 0.0, 0.12, z, h)); // ears
      B(0.12, 0.12, 0.18, 0x3a2a1c, 0.28, -0.24, 0, h);          // muzzle
      eyes(h, 0.3, 0.0, 0.08, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'fox', speed: 1.2, r: 0.5, reach: 0.8, editor: editor('#d9772f', null),
  behavior: () => [['wander', 4], ['idle', 2], ['run', 1], ['rest', 1.5]],
  model: s => quadruped(s, {
    coat: 0xd9772f, legColor: 0x3a2318, body: [0.85, 0.38, 0.34], legH: 0.3, legW: 0.1, headSize: [0.4, 0.32, 0.34], headAt: [0.44, 0.72], tail: [0.6, 0.2, 0xd9772f],
    build(g, h, parts) {
      B(0.14, 0.2, 0.2, 0xf4efe6, -0.52, -0.0, 0, parts.tail);  // white tail tip
      B(0.16, 0.2, 0.26, 0xf4efe6, 0.28, -0.12, 0, h);          // white snout + cheeks
      B(0.06, 0.06, 0.09, 0x1d1d1d, 0.38, -0.04, 0, h);         // nose
      pairZ(0.13, z => B(0.06, 0.2, 0.1, 0xd9772f, 0.0, 0.2, z, h).rotation.z = z > 0 ? 0.12 : -0.12); // pointy ears
      eyes(h, 0.33, 0.04, 0.1, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'rhino', speed: 0.6, r: 0.95, reach: 1.3, editor: editor('#9a9b96', null),
  behavior: () => [['idle', 3], ['wander', 2], ['graze', 4], ['rest', 2]],
  model: s => quadruped(s, {
    coat: 0x9a9b96, body: [1.6, 0.82, 0.86], legH: 0.42, legW: 0.28, headSize: [0.66, 0.5, 0.56], headAt: [0.82, 0.95],
    build(g, h) {
      B(0.18, 0.34, 0.14, 0xe8e2d2, 0.72, 0.12, 0, h).rotation.z = -0.2; // big horn
      B(0.1, 0.18, 0.12, 0xcfc9ba, 0.6, 0.32, 0, h).rotation.z = -0.1;   // small horn
      pairZ(0.26, z => B(0.1, 0.14, 0.1, 0x7f807b, -0.1, 0.26, z, h));   // ears
      B(0.16, 0.2, 0.32, 0x82837e, 0.58, -0.26, 0, h);                   // muzzle
      eyes(h, 0.5, -0.05, 0.24, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'camel', speed: 0.8, r: 0.7, reach: 1.1, editor: editor('#c9a26a', null),
  behavior: () => [['wander', 3], ['idle', 3], ['graze', 3], ['rest', 2]],
  model: s => quadruped(s, {
    coat: 0xc9a26a, body: [1.2, 0.56, 0.5], legH: 0.62, legW: 0.14, headSize: [0.4, 0.34, 0.32], headAt: [0.62, 1.35], tail: [0.4, 0.08, 0x8a6a3a],
    build(g, h) {
      add(G.dodeca(0.34), 0xb98f54, 0.12, 1.08, 0, g);          // fatty hump
      B(0.16, 0.14, 0.22, 0x8a6a3a, 0.32, -0.2, 0, h);          // muzzle
      pairZ(0.12, z => B(0.08, 0.1, 0.1, 0xb98f54, 0.0, 0.16, z, h)); // small ears
      eyes(h, 0.34, 0.04, 0.1, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'toucan', speed: 1.0, r: 0.3, reach: 0.5, turn: 3, editor: editor('#f29a2e', null),
  behavior: () => [['wander', 4], ['idle', 3]],
  hover: (a, t) => (a.vel > 0.05 ? 2.2 : 1.4) + Math.sin(t * 2 + a.ph) * 0.15,
  pose(a, moving, t) { flapWings(a, t, moving ? 15 : 3, moving ? 0.7 : 0.06, moving ? 0 : 0.2); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x1d1d1d;
    B(0.44, 0.3, 0.24, K, 0, 0, 0, g);
    B(0.1, 0.22, 0.2, 0xf4efe6, 0.2, 0.02, 0, g);
    B(0.36, 0.06, 0.1, K, -0.36, 0.08, 0, g);
    const h = grp(0.2, 0.26, 0, 0, 1, g);
    B(0.22, 0.2, 0.2, K, 0.02, 0, 0, h);
    B(0.34, 0.12, 0.1, 0xf29a2e, 0.28, 0, 0, h);
    B(0.08, 0.12, 0.1, 0xd8483c, 0.47, 0, 0, h);
    pairZ(0.1, z => B(0.04, 0.05, 0.05, 0x4fb0e6, 0.08, 0.12, z, h));
    const wings = makeWings(g, 0, 0.26, 0.12, 0.38, 0.28, K);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'peacock', speed: 0.6, r: 0.4, reach: 0.7, editor: editor('#1f6fb5', null),
  behavior: () => [['wander', 3], ['idle', 3], ['graze', 2]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' ? -1.1 : Math.sin(t * 0.9 + a.ph) * 0.06],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Bl = 0x1f6fb5, Gr = 0x2f9a55;
    const legs = [0.08, -0.08].map(z => limb(g, 0, z, 0.05, 0.4, 0x8a7a5a));
    B(0.55, 0.34, 0.32, Bl, 0, 0.4, 0, g);
    // Tail fan, standing behind the body, with eye spots
    B(0.06, 0.95, 1.3, Gr, -0.32, 0.42, 0, g);
    [[-0.45, 1.1], [0, 1.2], [0.45, 1.1], [-0.25, 0.75], [0.25, 0.75]].forEach(([z, y]) => B(0.03, 0.14, 0.14, 0xf2c335, -0.28, y, z, g));
    const h = grp(0.24, 0.72, 0, 0, 1, g);
    B(0.1, 0.5, 0.1, Bl, 0.02, 0, 0, h);
    B(0.2, 0.16, 0.16, Bl, 0.06, 0.48, 0, h);
    B(0.1, 0.05, 0.06, 0xe9cf98, 0.2, 0.5, 0, h);
    B(0.04, 0.14, 0.04, Gr, 0.04, 0.64, 0, h);
    pairZ(0.09, z => B(0.04, 0.04, 0.04, EYE, 0.12, 0.56, z, h));
    return { g, head: h, legs, legH: 0.4, s };
  }
});

/* ── Arctic ───────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'polar_bear', speed: 0.85, r: 1.0, reach: 1.35, editor: editor('#eef2f4', null),
  behavior: (a, w) => [['wander', 3], ['idle', 2.5], ['rest', 2], ['goDrink', 1 * w]],
  model: s => quadruped(s, {
    coat: 0xeef2f4, body: [1.8, 1.0, 1.0], legH: 0.6, legW: 0.34, headSize: [0.72, 0.56, 0.6], headAt: [0.95, 1.2],
    build(g, h) {
      B(0.26, 0.24, 0.34, 0xdfe5e8, 0.46, -0.42, 0, h);
      B(0.05, 0.1, 0.14, 0x1d1d1d, 0.6, -0.28, 0, h);
      pairZ(0.24, z => B(0.14, 0.14, 0.14, 0xeef2f4, 0.0, 0.24, z, h));
      eyes(h, 0.55, 0.0, 0.16, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'arctic_fox', speed: 1.3, r: 0.45, reach: 0.7, editor: editor('#f4f6f8', null),
  behavior: () => [['wander', 4], ['run', 1.2], ['idle', 2], ['rest', 1.5]],
  model: s => quadruped(s, {
    coat: 0xf4f6f8, body: [0.72, 0.34, 0.3], legH: 0.26, legW: 0.1, headSize: [0.34, 0.26, 0.28], headAt: [0.36, 0.62], tail: [0.55, 0.22],
    build(g, h) {
      B(0.18, 0.1, 0.12, 0xe4e8ec, 0.28, -0.22, 0, h);
      B(0.04, 0.05, 0.07, 0x1d1d1d, 0.38, -0.17, 0, h);
      pairZ(0.09, z => B(0.06, 0.16, 0.08, 0xf4f6f8, 0.02, 0.02, z, h));
      eyes(h, 0.265, -0.02, 0.07, 0.04);
    }
  })
});

/* ── Tropical ─────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'flamingo', speed: 0.6, r: 0.5, reach: 0.9, editor: editor('#f28dae', null),
  behavior: (a, w) => [['wander', 2], ['idle', 2], ['graze', 2.5], ['one_leg', 2], ['goDrink', 1.5 * w]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' || a.state === 'drinking' ? -1.3 : Math.sin(t * 0.8 + a.ph) * 0.06],
  pose(a) { a.legs[1].rotation.x = a.state === 'one_leg' ? 1.1 : 0; },
  // Sleeps standing on one leg, head tucked deep
  sleepPose(a, k) { a.legs[1].rotation.x = Math.max(a.legs[1].rotation.x, 1.1 * k); },
  sleepHead: -0.95,
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), P = 0xf28dae;
    const legs = [0.09, -0.09].map(z => limb(g, 0, z, 0.05, 0.95, 0xd4688d));
    B(0.62, 0.34, 0.32, P, 0, 0.92, 0, g);
    B(0.22, 0.2, 0.2, 0xe0719a, -0.34, 1.0, 0, g);
    const h = grp(0.26, 1.2, 0, 0, 1, g);
    B(0.09, 0.62, 0.09, P, 0.02, 0, 0, h);
    B(0.22, 0.16, 0.16, P, 0.08, 0.6, 0, h);
    B(0.16, 0.06, 0.08, 0xf4efe6, 0.26, 0.62, 0, h);
    B(0.06, 0.08, 0.08, 0x1d1d1d, 0.34, 0.57, 0, h);
    pairZ(0.09, z => B(0.04, 0.04, 0.04, EYE, 0.14, 0.7, z, h));
    return { g, head: h, legs, legH: 0.95, s };
  }
});
Registry.defineAnimal({
  id: 'parrot', speed: 1.1, r: 0.3, reach: 0.5, turn: 3, editor: editor('#d8483c', null),
  behavior: () => [['wander', 4], ['idle', 2.5], ['dance', 0.5]],
  hover: (a, t) => (a.vel > 0.05 ? 2.3 : 1.5) + Math.sin(t * 2 + a.ph) * 0.15,
  headPose: (a, m, t) => [1, a.state === 'dance' ? Math.sin(t * 8 + a.ph) * 0.5 : 0],
  pose(a, moving, t) { flapWings(a, t, moving ? 16 : 3, moving ? 0.7 : 0.06, moving ? 0 : 0.2); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null);
    B(0.42, 0.3, 0.24, 0xd8483c, 0, 0, 0, g);
    B(0.42, 0.06, 0.1, 0x2f7dd8, -0.38, 0.08, 0, g);
    const h = grp(0.2, 0.26, 0, 0, 1, g);
    B(0.22, 0.2, 0.2, 0xd8483c, 0.02, 0, 0, h);
    B(0.1, 0.1, 0.08, 0xf2c335, 0.15, 0.03, 0, h);
    pairZ(0.1, z => B(0.04, 0.05, 0.05, EYE, 0.08, 0.12, z, h));
    const wings = makeWings(g, 0, 0.26, 0.12, 0.38, 0.28, 0x2f7dd8);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'monkey', speed: 1.3, r: 0.45, reach: 0.7, editor: editor('#8a5a34', null),
  behavior: () => [['wander', 4], ['run', 2], ['idle', 2], ['swing', 0.6]],
  pose(a, moving, t) { a.g.position.y += a.state === 'swing' ? Math.abs(Math.sin(t * 3 + a.ph)) * 0.8 * a.s : 0; },
  model: s => quadruped(s, {
    coat: 0x8a5a34, body: [0.56, 0.5, 0.36], legH: 0.34, legW: 0.11, headSize: [0.36, 0.34, 0.36], headAt: [0.26, 0.92], tail: [0.75, 0.07],
    build(g, h) {
      B(0.06, 0.22, 0.26, 0xe0b78a, 0.25, -0.26, 0, h);
      pairZ(0.22, z => B(0.06, 0.14, 0.12, 0xe0b78a, 0.06, -0.14, z, h));
      eyes(h, 0.28, -0.11, 0.08, 0.05);
    }
  })
});
const CHAMELEON_COLORS = [0x58b05a, 0xf2c335, 0x2fa3a6, 0xd8483c, 0x8e6bd1];
Registry.defineAnimal({
  id: 'chameleon', speed: 0.25, r: 0.3, reach: 0.5, editor: editor('#58b05a', null),
  behavior: () => [['idle', 4], ['wander', 1.5], ['color_change', 2.5]],
  pose(a, moving, t, dt) {
    if (a.state === 'color_change' && a.lastState !== 'color_change') a.colorGoal = pick(CHAMELEON_COLORS);
    a.lastState = a.state;
    if (a.colorGoal) a.skin.color.lerp(a.colorTmp.setHex(a.colorGoal), Math.min(1, dt * 1.5));
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0x58b05a);
    const legs = quadLegs(g, 0.17, 0.12, 0.05, 0.14, skin);
    B(0.5, 0.2, 0.16, skin, 0, 0.12, 0, g);
    B(0.3, 0.05, 0.05, skin, 0, 0.31, 0, g);
    const h = grp(0.26, 0.2, 0, 0, 1, g);
    B(0.2, 0.15, 0.15, skin, 0.05, -0.06, 0, h);
    pairZ(0.09, z => B(0.07, 0.07, 0.05, 0xf2c335, 0.05, 0.02, z, h));
    const tail = grp(-0.25, 0.2, 0, 0, 1, g);
    B(0.3, 0.05, 0.05, skin, -0.15, 0, 0, tail);
    return { g, head: h, legs, tail, legH: 0.14, s, skin, colorTmp: skin.color.clone() };
  }
});
const BUTTERFLY_COLORS = [0xff8a3d, 0x4fa9df, 0xf2c335, 0xc66bd1, 0xe86e8f];
Registry.defineAnimal({
  id: 'butterfly', speed: 0.7, r: 0.15, reach: 0.3, turn: 4, editor: editor('#ff8a3d', null),
  behavior: () => [['wander', 6], ['idle', 1.5]],
  hover: (a, t) => 1.0 + Math.sin(t * 1.3 + a.ph) * 0.45,
  pose(a, moving, t) { flapWings(a, t, moving ? 12 : 5, moving ? 0.45 : 0.26, -0.35); }, // wings in a shallow V (~20°), beating about it
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), c = pick(BUTTERFLY_COLORS);
    B(0.2, 0.05, 0.05, 0x24262b, 0, 0, 0, g);
    const h = grp(0.1, 0.03, 0, 0, 1, g);
    B(0.05, 0.05, 0.05, 0x24262b, 0.02, -0.02, 0, h);
    const wings = makeWings(g, 0, 0.04, 0.02, 0.24, 0.26, c, 0.015);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});

/* ── Nocturnal ────────────────────────────────────────────── */
Registry.defineAnimal({
  id: 'owl', speed: 0.9, r: 0.35, reach: 0.6, turn: 2.5, editor: editor('#8a6a4a', null),
  behavior: () => [['idle', 5], ['wander', 1.5], ['spin_head', 0.8]],
  hover: (a, t) => (a.vel > 0.05 ? 2.2 : 0.02) + (a.vel > 0.05 ? Math.sin(t * 1.5 + a.ph) * 0.1 : 0),
  headPose: () => [1, 0],
  pose(a, moving, t) {
    flapWings(a, t, moving ? 10 : 0, moving ? 0.7 : 0, moving ? 0 : 1.35);
    if (a.state === 'spin_head') a.head.rotation.y = Math.sin(t * 2.5 + a.ph) * 2.3;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Co = 0x8a6a4a;
    B(0.42, 0.56, 0.42, Co, 0, 0.05, 0, g);
    B(0.05, 0.36, 0.26, 0xd9c4a0, 0.21, 0.12, 0, g);
    const h = grp(0, 0.62, 0, 0, 1, g);
    B(0.42, 0.34, 0.46, Co, 0, 0, 0, h);
    pairZ(0.12, z => {
      B(0.04, 0.17, 0.17, 0xf2c335, 0.21, 0.09, z, h);
      B(0.03, 0.08, 0.08, EYE, 0.23, 0.13, z, h);
      B(0.09, 0.12, 0.06, Co, 0, 0.34, z, h);
    });
    B(0.08, 0.08, 0.06, 0x3a2412, 0.23, 0.03, 0, h);
    const wings = makeWings(g, 0, 0.56, 0.22, 0.46, 0.34, 0x6e5238);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'bat', speed: 1.5, r: 0.3, reach: 0.5, turn: 4, editor: editor('#3a3345', null),
  behavior: () => [['wander', 7], ['idle', 0.6]],
  hover: (a, t) => 2.0 + Math.sin(t * 2.2 + a.ph) * 0.5,
  pose(a, moving, t) { flapWings(a, t, 12, 0.5, -0.1); a.g.rotation.x = 0; }, // (wings mostly spread: read from above)
  // Sleeps by day hanging upside down, wings wrapped round its body
  sleepHover: 2.2,
  sleepPose(a, k) {
    a.g.rotation.x = Math.PI * k;
    a.wings.forEach(w => { w.rotation.x = w.userData.side * 1.3 * k; });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x3a3345;
    B(0.34, 0.16, 0.16, K, 0, 0, 0, g);
    const h = grp(0.16, 0.06, 0, 0, 1, g);
    B(0.16, 0.14, 0.14, K, 0.04, -0.03, 0, h);
    pairZ(0.05, z => B(0.04, 0.12, 0.05, K, 0.02, 0.1, z, h));
    pairZ(0.05, z => B(0.02, 0.03, 0.03, 0xff5a4a, 0.12, 0.03, z, h));
    const wings = makeWings(g, 0, 0.1, 0.08, 0.55, 0.3, 0x2b2533, 0.02);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'firefly', speed: 0.5, r: 0.1, reach: 0.25, turn: 5, editor: editor('#d9f26a', null),
  behavior: () => [['wander', 6], ['idle', 2]],
  hover: (a, t) => 1.1 + Math.sin(t * 1.1 + a.ph) * 0.6,
  pose(a, moving, t) {
    flapWings(a, t, 20, 0.45, -0.15); // (wing cases held up a little: no slab standing up from above)
    a.light.emissiveIntensity = Math.max(0, Math.sin(t * 2.4 + a.ph)) * 2.4;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), light = ownMat(0xd9f26a, 0xd9f26a);
    B(0.16, 0.05, 0.05, 0x2b2b33, 0.04, 0, 0, g);
    B(0.1, 0.08, 0.08, light, -0.08, -0.015, 0, g);
    const h = grp(0.12, 0.02, 0, 0, 1, g);
    B(0.04, 0.04, 0.04, 0x2b2b33, 0, -0.02, 0, h);
    const wings = makeWings(g, 0.02, 0.05, 0.02, 0.1, 0.1, 0xcfd8d8, 0.01);
    return { g, head: h, legs: [], wings, legH: 0, s, light };
  }
});

/* ── Aquarium ─────────────────────────────────────────────── */
/** Streamlined body shared by the larger swimmers. */
function fishBody(s, o) {
  const g = grp(0, 0, 0, 0, s, null);
  const [l, h, w] = o.body;
  B(l, h, w, o.color, 0, -h / 2, 0, g);
  if (o.belly) B(l * 0.82, h * 0.34, w * 0.92, o.belly, 0.04, -h / 2 - 0.02, 0, g);
  const head = grp(l / 2, 0, 0, 0, 1, g);
  B(o.snout[0], o.snout[1], o.snout[2], o.color, o.snout[0] / 2, -o.snout[1] / 2, 0, head);
  pairZ(w * 0.42, z => B(0.04, 0.06, 0.06, EYE, 0.02, h * 0.08, z, head));
  const fin = grp(-l / 2, 0, 0, 0, 1, g);
  if (o.flukes) {                                    // whale: a round tail stock and flat flukes lying level, swept back
    B(o.tailLen, h * 0.3, w * 0.35, o.color, -o.tailLen / 2, -h * 0.17, 0, fin);
    pairZ(w * 0.38, z => {
      B(0.2, 0.05, w * 0.8, o.tailColor || o.color, -o.tailLen - 0.04, -h * 0.17, z, fin).rotation.y = -Math.sign(z) * 0.35;
    });
  } else {
    B(o.tailLen, h * 0.35, 0.05, o.color, -o.tailLen / 2, -h * 0.17, 0, fin);
    B(0.12, h * 0.95, 0.05, o.tailColor || o.color, -o.tailLen, -h * 0.47, 0, fin);
  }
  const parts = { g, head, legs: [], fin, legH: 0, s };
  if (o.build) o.build(g, head, parts);
  return parts;
}

Registry.defineAnimal({
  id: 'dolphin', speed: 1.5, r: 0.7, reach: 1.2, turn: 1.1, aquatic: true, editor: editor('#7f9bb3', null),
  behavior: () => [['swim', 8], ['surface', 0.8]],
  hover(a, t) {
    const base = swimDepth(1.0, 2.2, 0.15, 1.2)(a, t);
    if (a.state !== 'surface') return base;
    return base + Math.sin(Math.min(1, 1 - a.timer / a.jumpTime) * Math.PI) * 1.5;
  },
  pose: swimFlukes,
  model: s => fishBody(s, {
    color: 0x7f9bb3, belly: 0xdfe8ee, body: [1.5, 0.52, 0.46], snout: [0.3, 0.14, 0.16], tailLen: 0.5, flukes: true,
    build(g) { B(0.3, 0.26, 0.05, 0x6a8499, 0, 0, 0, g).rotation.z = -0.3; pairZ(0.28, z => B(0.32, 0.05, 0.24, 0x6a8499, 0.25, -0.4, z, g)); }
  })
});
Registry.defineAnimal({
  id: 'shark', speed: 1.3, r: 0.9, reach: 1.4, turn: 0.9, aquatic: true, editor: editor('#6d7c8a', null),
  behavior: () => [['swim', 1]],
  hover: swimDepth(1.1, 2.2, 0.1, 0.7),
  pose: swimTail,
  model: s => fishBody(s, {
    color: 0x6d7c8a, belly: 0xd5dce1, body: [2.0, 0.6, 0.55], snout: [0.5, 0.26, 0.32], tailLen: 0.6,
    build(g, h) {
      B(0.42, 0.5, 0.06, 0x5a6874, 0, 0, 0, g).rotation.z = -0.35;
      pairZ(0.34, z => B(0.46, 0.05, 0.4, 0x5a6874, 0.3, -0.5, z, g));
      B(0.22, 0.04, 0.2, 0xf4f4f0, 0.32, -0.2, 0, h);
    }
  })
});
Registry.defineAnimal({
  id: 'beluga', speed: 0.9, r: 0.9, reach: 1.4, turn: 0.9, aquatic: true, editor: editor('#eef2f4', null),
  behavior: () => [['swim', 8], ['sing', 0.5]],
  hover: swimDepth(1.0, 2.1, 0.12, 0.8),
  headPose: (a, m, t) => [0.5, a.state === 'sing' ? Math.sin(t * 3 + a.ph) * 0.3 : 0],
  pose: swimFlukes,
  model: s => fishBody(s, {
    color: 0xeef2f4, body: [1.9, 0.75, 0.7], snout: [0.42, 0.42, 0.52], tailLen: 0.5, flukes: true,
    build(g) { pairZ(0.42, z => B(0.34, 0.05, 0.28, 0xdfe5e8, 0.35, -0.6, z, g)); }
  })
});
Registry.defineAnimal({
  id: 'sea_turtle', speed: 0.45, r: 0.6, reach: 1.0, turn: 0.8, aquatic: true, editor: editor('#4f8a5a', null),
  behavior: () => [['swim', 1]],
  hover: swimDepth(0.9, 2.3, 0.2, 0.5),
  pose(a, moving, t) { a.flippers.forEach((f, i) => { f.rotation.x = (i ? -1 : 1) * (Math.sin(t * 2 + a.ph) * 0.5); }); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null);
    B(0.95, 0.3, 0.8, 0x4f8a5a, 0, -0.1, 0, g);
    B(0.6, 0.12, 0.5, 0x3f7048, 0, 0.2, 0, g);
    B(0.85, 0.08, 0.72, 0xd9c98a, 0, -0.17, 0, g);
    const h = grp(0.47, 0, 0, 0, 1, g);
    B(0.3, 0.2, 0.24, 0x6ea878, 0.14, -0.1, 0, h);
    pairZ(0.13, z => B(0.04, 0.05, 0.05, EYE, 0.2, 0, z, h));
    const flippers = makeWings(g, 0.2, -0.02, 0.38, 0.5, 0.26, 0x6ea878, 0.05);
    pairZ(0.3, z => B(0.22, 0.04, 0.2, 0x6ea878, -0.46, -0.05, z, g));
    return { g, head: h, legs: [], legH: 0, s, flippers };
  }
});
Registry.defineAnimal({
  id: 'jellyfish', speed: 0.15, r: 0.35, reach: 0.6, turn: 0.6, aquatic: true, editor: editor('#d68ae0', null),
  behavior: () => [['swim', 2], ['glow', 3]],
  hover: swimDepth(0.9, 2.5, 0.3, 0.9),
  pose(a, moving, t) {
    const p = (Math.sin(t * 1.8 + a.ph) + 1) / 2;
    a.bell.scale.set(1 + p * 0.14, 1 - p * 0.14, 1 + p * 0.14);
    a.skin.emissiveIntensity = damp(a.skin.emissiveIntensity, a.state === 'glow' ? 0.5 + p * 1.1 : 0.2, 3, 0.05);
    a.tentacles.forEach((tn, i) => { tn.rotation.z = Math.sin(t * 2 + a.ph + i) * 0.22; });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xd68ae0, 0xe0a0f0);
    Object.assign(skin, { transparent: true, opacity: 0.78 });
    const bell = grp(0, 0, 0, 0, 1, g);
    add(G.cone(0.34, 0.34, 7), skin, 0, 0.18, 0, bell);
    const head = grp(0, 0, 0, 0, 1, g);
    const tentacles = [[0.14, 0.14], [-0.14, 0.14], [0.14, -0.14], [-0.14, -0.14], [0, 0]].map(([x, z]) => {
      const tn = grp(x, 0, z, 0, 1, g);
      B(0.03, 0.55, 0.03, skin, 0, -0.55, 0, tn);
      return tn;
    });
    return { g, head, legs: [], legH: 0, s, skin, bell, tentacles };
  }
});
Registry.defineAnimal({
  id: 'manta_ray', speed: 0.8, r: 1.0, reach: 1.4, turn: 0.7, aquatic: true, editor: editor('#3f4a5a', null),
  behavior: () => [['swim', 1]],
  hover: swimDepth(1.4, 2.5, 0.2, 0.6),
  pose(a, moving, t) { flapWings(a, t, 2.6, 0.45); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null);
    B(0.9, 0.14, 0.62, 0x3f4a5a, 0, 0, 0, g);
    B(0.8, 0.03, 0.58, 0xe6ebef, 0, -0.03, 0, g);
    const head = grp(0.45, 0.05, 0, 0, 1, g);
    pairZ(0.22, z => B(0.26, 0.05, 0.08, 0x2f3845, 0.12, 0, z, head));
    pairZ(0.24, z => B(0.04, 0.05, 0.05, EYE, 0.02, 0.05, z, head));
    const wings = makeWings(g, 0, 0.07, 0.3, 1.0, 0.72, 0x3f4a5a, 0.05);
    B(0.8, 0.03, 0.03, 0x2f3845, -0.8, 0.05, 0, g);
    return { g, head, legs: [], wings, legH: 0, s };
  }
});
const OCTOPUS_COLORS = [0xc8493c, 0xe8a33d, 0x8e6bd1, 0x2fa3a6, 0xd8d0c0];
Registry.defineAnimal({
  id: 'octopus', speed: 0.35, r: 0.5, reach: 0.8, turn: 1.2, aquatic: true, editor: editor('#c8493c', null),
  behavior: () => [['swim', 2], ['color_change', 2], ['idle', 1.5]],
  hover: (a, t) => 0.45 + Math.sin(t * 0.7 + a.ph) * 0.1,
  pose(a, moving, t, dt) {
    if (a.state === 'color_change' && a.lastState !== 'color_change') a.colorGoal = pick(OCTOPUS_COLORS);
    a.lastState = a.state;
    if (a.colorGoal) a.skin.color.lerp(a.colorTmp.setHex(a.colorGoal), Math.min(1, dt * 2));
    a.arms.forEach((arm, i) => { arm.rotation.z = 0.5 + Math.sin(t * (moving ? 5 : 2) + i + a.ph) * 0.35; });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xc8493c);
    B(0.46, 0.48, 0.46, skin, 0, 0.14, 0, g);
    const head = grp(0.23, 0.3, 0, 0, 1, g);
    pairZ(0.13, z => { B(0.04, 0.1, 0.1, 0xf4efe6, 0, 0, z, head); B(0.03, 0.05, 0.05, EYE, 0.03, 0.02, z, head); });
    const arms = [];
    for (let i = 0; i < 8; i++) {
      const pivot = grp(0, 0.14, 0, i / 8 * Math.PI * 2, 1, g);
      const arm = grp(0.2, 0, 0, 0, 1, pivot);
      B(0.5, 0.06, 0.07, skin, 0.25, -0.03, 0, arm);
      arms.push(arm);
    }
    return { g, head, legs: [], legH: 0, s, skin, arms, colorTmp: skin.color.clone() };
  }
});
const HIDE_REVEAL_RANGE = 9;
Registry.defineAnimal({
  id: 'clownfish', speed: 0.8, r: 0.15, reach: 0.3, turn: 3, aquatic: true, editor: editor('#f08a2e', null),
  behavior: () => [['swim', 3], ['hide', 2]],
  hover: swimDepth(0.5, 1.8, 0.12, 2.2),
  pose(a, moving, t) {
    swimTail(a, moving, t);
    a.g.visible = a.state !== 'hide' || playerDistance(a) < HIDE_REVEAL_RANGE;
  },
  model: s => fishBody(s, {
    color: 0xf08a2e, body: [0.34, 0.2, 0.1], snout: [0.06, 0.1, 0.08], tailLen: 0.1, tailColor: 0x2b2b33,
    build(g) { [-0.06, 0.07].forEach(x => B(0.04, 0.21, 0.11, 0xf4f4f0, x, -0.205, 0, g)); }
  })
});

/* ════════════════════════════════════════════════════════════════════════════
 * Batch 2 — roster growth toward ~100 loài. Wave A: 6 cạn / 3 nước / 3 trời.
 * Reuses the archetypes above; each def only states what makes the animal itself.
 * ══════════════════════════════════════════════════════════════════════════ */

/* ── Cạn (land mammals) ── */
Registry.defineAnimal({
  id: 'leopard', speed: 1.3, r: 0.85, reach: 1.2, editor: editor('#e7b64d', null),
  behavior: a => [['wander', 3], ['idle', 2.5], ['run', 1], ['rest', a.state === 'rest' ? 0.5 : 2]],
  model: s => quadruped(s, {
    coat: kit.patternMat('leopard', 32, 32, (c, w, h) => {
      c.fillStyle = '#e7b64d'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2a1c';
      for (let i = 0; i < 26; i++) { const x = (i * 11) % w, y = (i * 7 + (i % 3) * 4) % h; c.fillRect(x, y, 3, 3); c.fillRect((x + 2) % w, (y + 2) % h, 1, 1); }
    }),
    body: [1.45, 0.6, 0.6], legH: 0.5, legW: 0.2, headSize: [0.5, 0.48, 0.56], headAt: [0.78, 1.12], tail: [0.95, 0.1, 0xd9a63d],
    build(g, h) {
      B(0.18, 0.2, 0.36, 0xf4efe6, 0.36, -0.36, 0, h);                  // pale muzzle
      B(0.05, 0.07, 0.12, 0x2b1d18, 0.46, -0.26, 0, h);                 // nose
      pairZ(0.22, z => B(0.1, 0.14, 0.14, 0xe7b64d, 0.0, 0.24, z, h));  // ears
      eyes(h, 0.4, 0.0, 0.16, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'gorilla', speed: 0.6, r: 0.8, reach: 1.2, editor: editor('#2f2d33', null),
  behavior: () => [['idle', 4], ['wander', 1.5], ['graze', 2], ['rest', 2], ['beat_chest', 0.5]],
  pose(a, moving, t) {
    a.arms.forEach((arm, i) => {
      arm.rotation.x = a.state === 'beat_chest' ? Math.sin(t * 9 + a.ph + i * 1.6) * 0.7 : damp(arm.rotation.x, 0, 5, 0.05);
    });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x2f2d33, F = 0x4a4752;
    const legs = quadLegs(g, 0.26, 0.2, 0.2, 0.3, K);
    B(0.8, 0.72, 0.72, K, 0, 0.5, 0, g);                                // broad torso
    B(0.46, 0.44, 0.5, 0x3a3842, 0.08, 0.52, 0, g);                     // lighter chest
    const arms = [0.36, -0.36].map(z => { const a = grp(0.02, 0.86, z, 0, 1, g); B(0.18, 0.5, 0.18, K, 0, -0.32, 0, a); B(0.2, 0.14, 0.2, F, 0, -0.56, 0, a); return a; });
    const h = grp(0.12, 0.94, 0, 0, 1, g);
    B(0.44, 0.4, 0.46, K, 0.04, 0, 0, h);
    B(0.22, 0.24, 0.32, F, 0.24, -0.08, 0, h);                          // face
    B(0.06, 0.06, 0.1, 0x1d1d1d, 0.38, -0.12, 0, h);                    // nose
    pairZ(0.24, z => B(0.08, 0.1, 0.06, K, -0.02, 0.16, z, h));         // ears
    eyes(h, 0.3, 0.04, 0.1, 0.05);
    return { g, head: h, legs, legH: 0.3, s, arms };
  }
});
Registry.defineAnimal({
  id: 'kangaroo', speed: 1.1, r: 0.6, reach: 1.0, editor: editor('#b5774a', null),
  behavior: () => [['idle', 3], ['hop', 3], ['graze', 2], ['rest', 1.5]],
  pose(a, moving, t) {
    const hop = (a.state === 'hop' || moving) ? Math.abs(Math.sin(t * 6 + a.ph)) * 0.5 : 0;
    a.g.position.y += hop * a.s;
    a.g.rotation.z = -hop * 0.3;
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xb5774a, C2 = 0xe0b78a;
    const tail = grp(-0.3, 0.3, 0, 0, 1, g); B(0.7, 0.14, 0.14, C1, -0.35, -0.05, 0, tail).rotation.z = 0.25;
    pairZ(0.14, z => { const f = grp(0.0, 0.0, z, 0, 1, g); B(0.18, 0.5, 0.16, C1, 0, 0.25, 0, f); B(0.3, 0.1, 0.14, C1, 0.08, 0.0, 0, f); }); // big hind legs + feet
    B(0.4, 0.7, 0.4, C1, 0.0, 0.58, 0, g);                              // upright torso
    B(0.26, 0.42, 0.26, C2, 0.07, 0.56, 0, g);                          // pale belly / pouch
    const arms = [0.16, -0.16].map(z => { const a2 = grp(0.06, 0.86, z, 0, 1, g); B(0.1, 0.3, 0.1, C1, 0, -0.15, 0, a2); return a2; }); // small arms
    const h = grp(0.1, 1.0, 0, 0, 1, g);
    B(0.28, 0.3, 0.3, C1, 0.08, 0, 0, h);
    B(0.14, 0.12, 0.16, C2, 0.28, -0.06, 0, h);                         // muzzle
    pairZ(0.1, z => B(0.06, 0.24, 0.08, C1, 0.0, 0.2, z, h));           // tall ears
    eyes(h, 0.28, 0.04, 0.1, 0.045);
    return { g, head: h, legs: [], legH: 0, s, tail, arms };
  }
});
Registry.defineAnimal({
  id: 'sloth', speed: 0.18, r: 0.45, reach: 0.8, editor: editor('#8a7a55', null),
  behavior: () => [['rest', 6], ['idle', 4], ['wander', 0.4], ['graze', 1.5]],
  model: s => quadruped(s, {
    coat: 0x8a7a55, legColor: 0x6b5e40, body: [0.72, 0.5, 0.46], legH: 0.3, legW: 0.12, headSize: [0.42, 0.4, 0.44], headAt: [0.34, 0.74],
    build(g, h) {
      B(0.2, 0.3, 0.32, 0xcbbd93, 0.26, -0.08, 0, h);                  // pale round face
      pairZ(0.14, z => B(0.07, 0.14, 0.09, 0x5a4b30, 0.2, 0.0, z, h));  // dark eye stripes
      B(0.06, 0.06, 0.09, 0x3a2a1c, 0.38, -0.1, 0, h);                  // nose
      eyes(h, 0.3, -0.02, 0.1, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'raccoon', speed: 1.0, r: 0.45, reach: 0.8, editor: editor('#8d929a', null),
  behavior: () => [['wander', 3], ['idle', 2.5], ['graze', 2], ['rest', 1.5]],
  model: s => quadruped(s, {
    coat: 0x8d929a, legColor: 0x4a4e55, body: [0.72, 0.4, 0.36], legH: 0.26, legW: 0.11, headSize: [0.38, 0.34, 0.4], headAt: [0.38, 0.66], tail: [0.5, 0.18, 0x5a5e66],
    build(g, h, parts) {
      [-0.12, -0.3].forEach(x => B(0.1, 0.2, 0.2, 0x2b2d31, x, -0.02, 0, parts.tail)); // ringed tail
      B(0.1, 0.16, 0.26, 0xe8e4da, 0.28, -0.1, 0, h);                  // white muzzle
      pairZ(0.11, z => B(0.1, 0.12, 0.1, 0x24262b, 0.2, 0.04, z, h));  // black mask
      B(0.05, 0.06, 0.08, 0x1d1d1d, 0.37, -0.05, 0, h);                // nose
      pairZ(0.13, z => B(0.08, 0.12, 0.08, 0x8d929a, 0.0, 0.2, z, h)); // ears
      eyes(h, 0.3, 0.05, 0.09, 0.04);
    }
  })
});
Registry.defineAnimal({
  id: 'rabbit', speed: 1.0, r: 0.3, reach: 0.5, editor: editor('#d7cdbd', null),
  behavior: () => [['idle', 3], ['wander', 2], ['hop', 2], ['graze', 3]],
  pose(a, moving, t) { a.g.position.y += (a.state === 'hop' || moving) ? Math.abs(Math.sin(t * 7 + a.ph)) * 0.25 * a.s : 0; },
  model: s => quadruped(s, {
    coat: 0xd7cdbd, body: [0.4, 0.3, 0.28], legH: 0.18, legW: 0.1, headSize: [0.28, 0.26, 0.26], headAt: [0.22, 0.5], tail: [0.1, 0.12, 0xffffff],
    build(g, h) {
      pairZ(0.07, z => B(0.06, 0.34, 0.08, 0xd7cdbd, 0.0, 0.22, z, h).rotation.z = z > 0 ? -0.12 : 0.12); // long ears
      B(0.08, 0.1, 0.12, 0xf0ece3, 0.2, -0.08, 0, h);                  // muzzle
      B(0.04, 0.04, 0.06, 0xe08a9a, 0.26, -0.05, 0, h);                // pink nose
      eyes(h, 0.2, 0.03, 0.09, 0.045);
    }
  })
});

/* ── Nước (water) ── */
Registry.defineAnimal({
  id: 'seal', speed: 0.5, r: 0.55, reach: 0.9, editor: editor('#8a93a0', null),
  behavior: () => [['rest', 4], ['idle', 3], ['wander', 1.5], ['clap', 0.5]],
  pose(a, moving, t) { if (a.flippers) a.flippers.forEach((f, i) => { f.rotation.z = a.state === 'clap' ? Math.sin(t * 10 + a.ph) * 0.5 * (i ? -1 : 1) : 0.2 * (i ? -1 : 1); }); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x8a93a0, C2 = 0xb7bec8;
    B(1.0, 0.44, 0.44, C1, 0, 0.26, 0, g);                             // body
    B(0.5, 0.3, 0.3, C1, -0.52, 0.2, 0, g);                            // rear taper
    pairZ(0.1, z => B(0.26, 0.06, 0.16, C1, -0.82, 0.12, z, g));       // tail flippers
    const flippers = [0.22, -0.22].map(z => { const f = grp(0.1, 0.18, z, 0, 1, g); B(0.1, 0.05, 0.22, C2, 0, 0, (z > 0 ? 1 : -1) * 0.1, f); return f; });
    const h = grp(0.5, 0.36, 0, 0, 1, g);
    B(0.34, 0.3, 0.32, C1, 0.12, 0, 0, h);
    B(0.12, 0.12, 0.18, C2, 0.32, -0.06, 0, h);                        // muzzle
    B(0.05, 0.06, 0.08, 0x1d1d1d, 0.42, -0.04, 0, h);                  // nose
    pairZ(0.08, z => B(0.1, 0.02, 0.02, 0xe8e4da, 0.34, -0.08, z, h)); // whiskers
    eyes(h, 0.26, 0.06, 0.12, 0.055);
    return { g, head: h, legs: [], legH: 0, s, flippers };
  }
});
Registry.defineAnimal({
  id: 'otter', speed: 1.0, r: 0.4, reach: 0.8, turn: 1.4, aquatic: true, editor: editor('#7a5a3c', null),
  behavior: () => [['swim', 6], ['idle', 1.5], ['float', 2]],
  hover: swimDepth(0.4, 1.4, 0.15, 1.6),
  pose: swimTail,
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x7a5a3c, C2 = 0xc9a876;
    B(0.9, 0.32, 0.3, C1, 0, -0.16, 0, g);
    B(0.4, 0.22, 0.24, C2, 0.2, -0.14, 0, g);                          // lighter chest
    const head = grp(0.45, -0.08, 0, 0, 1, g);
    B(0.26, 0.24, 0.26, C1, 0.1, 0, 0, head);
    B(0.1, 0.12, 0.16, C2, 0.28, -0.04, 0, head);                      // muzzle
    B(0.05, 0.05, 0.08, 0x1d1d1d, 0.36, -0.02, 0, head);               // nose
    pairZ(0.1, z => B(0.06, 0.08, 0.06, C1, 0.04, 0.12, z, head));     // ears
    pairZ(0.12, z => B(0.04, 0.05, 0.05, EYE, 0.22, 0.04, z, head));
    const fin = grp(-0.45, -0.16, 0, 0, 1, g);
    B(0.4, 0.1, 0.2, C1, -0.2, 0, 0, fin);                             // flat tail
    return { g, head, legs: [], fin, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'crab', speed: 0.4, r: 0.35, reach: 0.6, turn: 2, aquatic: true, editor: editor('#d8503c', null),
  behavior: () => [['wander', 4], ['idle', 2], ['claw', 1]],
  hover: (a, t) => 0.25 + Math.sin(t * 0.8 + a.ph) * 0.05,
  pose(a, moving, t) {
    if (a.claws) a.claws.forEach((cl, i) => { cl.rotation.y = a.state === 'claw' ? Math.sin(t * 8 + a.ph) * 0.4 * (i ? -1 : 1) : 0; });
    if (a.legsL) a.legsL.forEach((lg, i) => { lg.rotation.z = Math.sin(t * (moving ? 8 : 0) + i) * 0.2; });
  },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xd8503c, C2 = 0xb33b2c;
    B(0.5, 0.26, 0.4, C1, 0, 0.14, 0, g);                              // shell
    add(G.box(0.46, 0.1, 0.36), C2, 0, 0.3, 0, g);                     // shell top
    const head = grp(0.26, 0.2, 0, 0, 1, g);
    pairZ(0.1, z => { B(0.04, 0.14, 0.04, C1, 0.0, 0.1, z, head); B(0.05, 0.05, 0.05, EYE, 0.0, 0.2, z, head); }); // eye stalks
    const claws = [0.26, -0.26].map(z => { const cl = grp(0.2, 0.14, z, 0, 1, g); B(0.2, 0.08, 0.1, C1, 0.1, 0, 0, cl); B(0.14, 0.16, 0.12, C2, 0.22, 0, 0, cl); return cl; });
    const legsL = [];
    [0.22, -0.22].forEach(zs => { for (let i = 0; i < 3; i++) { const lg = grp(-0.1 + i * 0.12, 0.08, zs, 0, 1, g); B(0.06, 0.04, 0.2, C2, 0, 0, (zs > 0 ? 1 : -1) * 0.1, lg); legsL.push(lg); } });
    return { g, head, legs: [], legH: 0, s, claws, legsL };
  }
});

/* ── Trời (sky) ── */
Registry.defineAnimal({
  id: 'eagle', speed: 1.2, r: 0.4, reach: 0.7, turn: 2.2, editor: editor('#5a4432', null),
  behavior: () => [['wander', 4], ['idle', 2], ['soar', 2]],
  hover: (a, t) => (a.vel > 0.05 ? 2.6 : 1.6) + Math.sin(t * 1.5 + a.ph) * 0.2,
  pose(a, moving, t) { flapWings(a, t, a.state === 'soar' ? 1.2 : (moving ? 8 : 3), a.state === 'soar' ? 0.12 : (moving ? 0.6 : 0.08), a.state === 'soar' ? 0.2 : 0); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Bo = 0x5a4432, Wh = 0xf2efe6;
    B(0.5, 0.3, 0.26, Bo, 0, 0, 0, g);
    B(0.28, 0.08, 0.1, Bo, -0.4, 0.04, 0, g);                          // tail
    const h = grp(0.26, 0.2, 0, 0, 1, g);
    B(0.22, 0.2, 0.2, Wh, 0.02, 0, 0, h);                              // white head
    B(0.12, 0.08, 0.08, 0xf2c335, 0.18, -0.03, 0, h).rotation.z = -0.3; // hooked beak
    pairZ(0.1, z => B(0.04, 0.05, 0.05, EYE, 0.08, 0.06, z, h));
    const wings = makeWings(g, 0, 0.1, 0.12, 0.55, 0.3, Bo);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'swan', speed: 0.5, r: 0.5, reach: 0.9, editor: editor('#f4f4f0', null),
  behavior: (a, w) => [['wander', 2], ['idle', 3], ['graze', 2], ['goDrink', 1.2 * w]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' || a.state === 'drinking' ? -1.0 : Math.sin(t * 0.7 + a.ph) * 0.05],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), W = 0xf4f4f0;
    const legs = [0.08, -0.08].map(z => limb(g, -0.05, z, 0.05, 0.4, 0x2a2a2f));
    B(0.7, 0.4, 0.4, W, 0, 0.5, 0, g);
    add(G.box(0.3, 0.26, 0.36), W, 0.26, 0.58, 0, g);                  // raised wing hump
    const h = grp(0.3, 0.7, 0, 0, 1, g);
    B(0.08, 0.6, 0.1, W, 0.02, 0, 0, h).rotation.z = -0.25;            // curved neck
    B(0.2, 0.14, 0.14, W, 0.12, 0.56, 0, h);                           // head
    B(0.14, 0.08, 0.08, 0xe8893c, 0.26, 0.56, 0, h);                   // orange bill
    B(0.06, 0.06, 0.1, 0x1d1d1d, 0.2, 0.62, 0, h);                     // black face patch
    pairZ(0.07, z => B(0.04, 0.04, 0.04, EYE, 0.16, 0.63, z, h));
    return { g, head: h, legs, legH: 0.4, s };
  }
});
Registry.defineAnimal({
  id: 'bee', speed: 0.8, r: 0.12, reach: 0.25, turn: 5, editor: editor('#f2c335', null),
  behavior: () => [['wander', 6], ['idle', 1]],
  hover: (a, t) => 0.9 + Math.sin(t * 1.5 + a.ph) * 0.4,
  pose(a, moving, t) { flapWings(a, t, 24, 0.5, 0.3); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Y = 0xf2c335, K = 0x2b2620;
    B(0.22, 0.14, 0.14, Y, 0, 0, 0, g);
    [-0.04, 0.04].forEach(x => B(0.04, 0.15, 0.15, K, x, 0, 0, g));    // stripes
    const h = grp(0.12, 0, 0, 0, 1, g);
    B(0.1, 0.1, 0.1, K, 0.02, 0, 0, h);
    pairZ(0.04, z => B(0.02, 0.06, 0.02, K, 0.04, 0.08, z, h));        // antennae
    const wings = makeWings(g, -0.02, 0.08, 0.04, 0.14, 0.12, 0xe8f0f4, 0.012);
    return { g, head: h, legs: [], wings, legH: 0, s };
  }
});

/* ════════════════════════════════════════════════════════════════════════════
 * Batch 2 — Wave B: more cạn / nước, filling the roomier pens toward ~60 basic.
 * ══════════════════════════════════════════════════════════════════════════ */

/* ── Cạn ── */
Registry.defineAnimal({
  id: 'bison', speed: 0.7, r: 0.85, reach: 1.2, editor: editor('#6e4a30', null),
  behavior: (a, w) => [['graze', 4], ['idle', 2.5], ['wander', 2], ['rest', 1.5], ['goDrink', 0.9 * w]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' || a.state === 'drinking' ? -1.1 + Math.sin(t * 3 + a.ph) * 0.05 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0x6e4a30, legColor: 0x3a2a1c, body: [1.5, 0.78, 0.7], legH: 0.46, legW: 0.2, headSize: [0.56, 0.5, 0.5], headAt: [0.78, 0.92], tail: [0.4, 0.08, 0x3a2a1c],
    build(g, h) {
      add(G.box(0.7, 0.4, 0.66), 0x5a3c26, 0.2, 0.95, 0, g);            // shoulder hump + mane
      B(0.3, 0.46, 0.56, 0x4a3320, 0.05, -0.06, 0, h);                  // shaggy head mane
      pairZ(0.26, z => B(0.1, 0.1, 0.22, 0x1d1d1d, 0.34, 0.1, z, h).rotation.z = 0.4); // curved horns
      B(0.14, 0.16, 0.26, 0x2b2420, 0.46, -0.24, 0, h);                 // muzzle
      eyes(h, 0.4, 0.0, 0.2, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'warthog', speed: 0.9, r: 0.55, reach: 0.9, editor: editor('#8a7560', null),
  behavior: () => [['graze', 4], ['wander', 2.5], ['idle', 2], ['run', 0.8]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' ? -1.2 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0x8a7560, legColor: 0x4a3f33, body: [1.0, 0.46, 0.44], legH: 0.34, legW: 0.13, headSize: [0.5, 0.36, 0.38], headAt: [0.56, 0.74], tail: [0.4, 0.05, 0x4a3f33],
    build(g, h) {
      for (let i = 0; i < 4; i++) B(0.06, 0.16 - i * 0.02, 0.26, 0x5a4a3a, -0.1 + i * 0.12, 0.3, 0, g); // bristly mane
      B(0.16, 0.14, 0.22, 0x6b5a48, 0.44, -0.16, 0, h);                 // snout
      pairZ(0.09, z => B(0.04, 0.04, 0.04, 0x3a2f26, 0.52, -0.14, z, h)); // nostrils
      pairZ(0.13, z => B(0.05, 0.14, 0.03, 0xe8e0d0, 0.42, -0.2, z, h).rotation.z = 0.5); // tusks
      pairZ(0.14, z => B(0.06, 0.12, 0.06, 0x8a7560, 0.0, 0.18, z, h)); // ears
      eyes(h, 0.3, 0.02, 0.12, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'cheetah', speed: 1.6, r: 0.6, reach: 1.0, editor: editor('#e5c070', null),
  behavior: () => [['wander', 3], ['idle', 2], ['run', 1.6], ['rest', 1.5]],
  model: s => quadruped(s, {
    coat: kit.patternMat('cheetah', 32, 32, (c, w, h) => {
      c.fillStyle = '#e5c070'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b2018';
      for (let i = 0; i < 40; i++) c.fillRect((i * 7) % w, (i * 5 + (i % 4) * 2) % h, 2, 2);
    }),
    body: [1.35, 0.46, 0.44], legH: 0.56, legW: 0.13, headSize: [0.42, 0.38, 0.44], headAt: [0.72, 1.0], tail: [0.85, 0.09, 0xd9ad55],
    build(g, h) {
      B(0.14, 0.14, 0.28, 0xf4efe6, 0.3, -0.26, 0, h);                  // muzzle
      B(0.04, 0.06, 0.1, 0x1d1d1d, 0.4, -0.18, 0, h);                   // nose
      pairZ(0.09, z => B(0.04, 0.18, 0.04, 0x2b2018, 0.26, -0.1, z, h)); // tear stripes
      pairZ(0.17, z => B(0.08, 0.1, 0.1, 0xe5c070, 0.0, 0.2, z, h));    // ears
      eyes(h, 0.34, 0.02, 0.12, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'meerkat', speed: 0.9, r: 0.3, reach: 0.6, editor: editor('#c0a070', null),
  behavior: () => [['idle', 3], ['wander', 2], ['stand', 3], ['graze', 2]],
  pose(a, moving, t) { if (a.upper) a.upper.rotation.z = a.state === 'stand' ? damp(a.upper.rotation.z, -0.9, 5, 0.05) : damp(a.upper.rotation.z, 0, 5, 0.05); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xc0a070, C2 = 0xe0cba0;
    const legs = quadLegs(g, 0.1, 0.09, 0.07, 0.2, C1);
    B(0.4, 0.26, 0.24, C1, 0, 0.16, 0, g);
    const tail = grp(-0.2, 0.2, 0, 0, 1, g); B(0.4, 0.06, 0.06, C1, -0.2, 0, 0, tail).rotation.z = 0.5;
    const upper = grp(0.12, 0.26, 0, 0, 1, g);                          // torso that rears up
    B(0.16, 0.34, 0.22, C1, 0, 0.14, 0, upper);
    B(0.1, 0.2, 0.16, C2, 0.03, 0.14, 0, upper);                        // pale belly
    const h = grp(0.02, 0.34, 0, 0, 1, upper);
    B(0.2, 0.2, 0.2, C1, 0.06, 0, 0, h);
    B(0.1, 0.1, 0.12, C2, 0.16, -0.04, 0, h);                           // muzzle
    B(0.05, 0.05, 0.06, 0x1d1d1d, 0.24, -0.02, 0, h);                   // nose
    pairZ(0.08, z => B(0.06, 0.1, 0.06, 0x2b2018, 0.14, 0.05, z, h));   // dark eye patches
    pairZ(0.1, z => B(0.05, 0.08, 0.05, C1, -0.02, 0.14, z, h));        // ears
    pairZ(0.07, z => B(0.04, 0.04, 0.04, EYE, 0.14, 0.04, z, h));
    return { g, head: h, legs, tail, legH: 0.2, s, upper };
  }
});
Registry.defineAnimal({
  id: 'crocodile', speed: 0.5, r: 0.8, reach: 1.3, editor: editor('#5a6e40', null),
  behavior: (a, w) => [['rest', 4], ['idle', 3], ['wander', 1.5], ['goDrink', 1.2 * w]],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x5a6e40, C2 = 0x45552f;
    const legs = quadLegs(g, 0.6, 0.3, 0.12, 0.2, C1);
    B(1.5, 0.3, 0.46, C1, 0, 0.2, 0, g);                                // low body
    for (let i = 0; i < 6; i++) B(0.1, 0.12, 0.1, C2, -0.5 + i * 0.22, 0.4, 0, g); // back ridges
    const tail = grp(-0.75, 0.2, 0, 0, 1, g); B(0.7, 0.2, 0.28, C1, -0.35, 0, 0, tail); B(0.4, 0.12, 0.14, C1, -0.9, 0, 0, tail);
    const h = grp(0.75, 0.16, 0, 0, 1, g);
    B(0.7, 0.18, 0.4, C1, 0.3, 0, 0, h);                                // long snout
    B(0.66, 0.05, 0.38, 0xd8d0b8, 0.3, -0.09, 0, h);                    // pale jaw line (teeth)
    pairZ(0.13, z => { B(0.1, 0.12, 0.1, C1, 0.04, 0.1, z, h); B(0.05, 0.05, 0.05, 0xe8c23a, 0.06, 0.16, z, h); }); // raised eyes
    return { g, head: h, legs, tail, legH: 0.2, s };
  }
});
Registry.defineAnimal({
  id: 'squirrel', speed: 1.1, r: 0.28, reach: 0.5, editor: editor('#a9622f', null),
  behavior: () => [['wander', 3], ['idle', 2], ['hop', 2], ['graze', 2.5]],
  pose(a, moving, t) { if (a.tail) a.tail.rotation.z = 0.6 + Math.sin(t * (moving ? 10 : 3) + a.ph) * 0.2; a.g.position.y += moving ? Math.abs(Math.sin(t * 8 + a.ph)) * 0.15 * a.s : 0; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xa9622f, C2 = 0xe8d8bf;
    const legs = quadLegs(g, 0.1, 0.08, 0.06, 0.14, C1);
    B(0.34, 0.24, 0.22, C1, 0, 0.14, 0, g);
    const tail = grp(-0.16, 0.2, 0, 0, 1, g); B(0.16, 0.5, 0.2, C1, -0.1, 0.18, 0, tail); // big bushy tail
    const h = grp(0.18, 0.28, 0, 0, 1, g);
    B(0.2, 0.2, 0.2, C1, 0.04, 0, 0, h);
    B(0.09, 0.09, 0.1, C2, 0.16, -0.04, 0, h);                          // cheeks/muzzle
    pairZ(0.08, z => B(0.06, 0.1, 0.04, C1, -0.02, 0.14, z, h));        // tufted ears
    pairZ(0.07, z => B(0.04, 0.04, 0.04, EYE, 0.14, 0.03, z, h));
    return { g, head: h, legs, tail, legH: 0.14, s };
  }
});
Registry.defineAnimal({
  id: 'hedgehog', speed: 0.6, r: 0.3, reach: 0.5, editor: editor('#6b5a44', null),
  behavior: () => [['wander', 2.5], ['idle', 3], ['graze', 2], ['curl', 0.6]],
  pose(a, moving, t) { if (a.spikes) a.spikes.scale.setScalar(a.state === 'curl' ? damp(a.spikes.scale.x, 1.3, 5, 0.05) : damp(a.spikes.scale.x, 1, 5, 0.05)); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xc8b48c, Sp = 0x6b5a44;
    const legs = quadLegs(g, 0.1, 0.09, 0.05, 0.1, 0x4a3f33);
    const spikes = grp(0, 0.1, 0, 0, 1, g);
    add(G.ico(0.3, 0), Sp, -0.04, 0.14, 0, spikes);                     // spiky dome
    for (let i = 0; i < 10; i++) { const a2 = (i / 10) * Math.PI * 2; B(0.05, 0.14, 0.05, Sp, -0.04 + Math.cos(a2) * 0.18, 0.18, Math.sin(a2) * 0.18, spikes).rotation.set(0.4 * Math.sin(a2), 0, -0.4 * Math.cos(a2)); }
    const h = grp(0.22, 0.12, 0, 0, 1, g);
    B(0.18, 0.16, 0.18, C1, 0.04, 0, 0, h);
    B(0.08, 0.08, 0.1, C1, 0.16, -0.03, 0, h);                          // snout
    B(0.04, 0.04, 0.05, 0x1d1d1d, 0.22, -0.01, 0, h);                   // nose
    pairZ(0.07, z => B(0.05, 0.06, 0.03, C1, 0.0, 0.1, z, h));          // ears
    pairZ(0.06, z => B(0.03, 0.04, 0.04, EYE, 0.12, 0.03, z, h));
    return { g, head: h, legs, legH: 0.1, s, spikes };
  }
});
Registry.defineAnimal({
  id: 'walrus', speed: 0.4, r: 0.8, reach: 1.2, editor: editor('#9a7a68', null),
  behavior: () => [['rest', 5], ['idle', 3], ['wander', 1]],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0x9a7a68, C2 = 0xb8998a;
    B(1.3, 0.6, 0.6, C1, 0, 0.36, 0, g);                               // bulky body
    B(0.5, 0.36, 0.4, C1, -0.74, 0.26, 0, g);                          // rear taper
    pairZ(0.14, z => B(0.3, 0.08, 0.2, C1, -1.0, 0.14, z, g));         // tail flippers
    pairZ(0.28, z => B(0.14, 0.06, 0.3, C2, 0.2, 0.08, z, g));         // front flippers
    const h = grp(0.6, 0.5, 0, 0, 1, g);
    B(0.44, 0.4, 0.46, C1, 0.14, 0, 0, h);
    B(0.3, 0.26, 0.4, C2, 0.34, -0.12, 0, h);                          // whiskery muzzle
    pairZ(0.12, z => B(0.06, 0.4, 0.06, 0xe8e0d0, 0.42, -0.34, z, h)); // long tusks
    pairZ(0.1, z => B(0.1, 0.02, 0.02, 0xe8e0d0, 0.34, -0.1, z, h));   // whiskers
    eyes(h, 0.36, 0.06, 0.16, 0.05);
    return { g, head: h, legs: [], legH: 0, s };
  }
});

/* ── Nước ── */
Registry.defineAnimal({
  id: 'seahorse', speed: 0.3, r: 0.2, reach: 0.4, turn: 2, aquatic: true, editor: editor('#e8a33d', null),
  behavior: () => [['swim', 4], ['idle', 2]],
  hover: swimDepth(0.6, 2.0, 0.25, 1.4),
  pose(a, moving, t) { a.g.rotation.z = Math.sin(t * 2 + a.ph) * 0.1; },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xe8a33d;
    B(0.14, 0.4, 0.14, C1, 0, 0.0, 0, g);                              // upright body
    for (let i = 0; i < 4; i++) B(0.12 - i * 0.02, 0.1, 0.12, C1, 0, -0.1 - i * 0.12, 0, g); // curled tail
    const head = grp(0.02, 0.26, 0, 0, 1, g);
    B(0.16, 0.14, 0.14, C1, 0.04, 0.02, 0, head);
    B(0.16, 0.06, 0.06, C1, 0.14, -0.04, 0, head);                     // snout
    pairZ(0.07, z => B(0.04, 0.04, 0.04, EYE, 0.06, 0.06, z, head));
    add(G.cone(0.08, 0.14, 5), C1, -0.02, 0.4, 0, head);               // crown
    return { g, head, legs: [], legH: 0, s };
  }
});
Registry.defineAnimal({
  id: 'pufferfish', speed: 0.5, r: 0.35, reach: 0.6, turn: 1.6, aquatic: true, editor: editor('#e8d26a', null),
  behavior: () => [['swim', 3], ['puff', 1.5], ['idle', 1.5]],
  hover: swimDepth(0.7, 1.9, 0.14, 1.2),
  pose(a, moving, t) { if (a.body) a.body.scale.setScalar(a.state === 'puff' ? damp(a.body.scale.x, 1.4, 4, 0.05) : damp(a.body.scale.x, 1, 4, 0.05)); swimTail(a, moving, t); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xe8d26a, C2 = 0xf4ecc8;
    const body = grp(0, 0, 0, 0, 1, g);
    add(G.ico(0.34, 0), C1, 0, 0, 0, body);                            // round body
    for (let i = 0; i < 12; i++) { const a2 = (i / 12) * Math.PI * 2; B(0.05, 0.05, 0.14, C2, Math.cos(a2) * 0.3, Math.sin(a2) * 0.2, 0, body).rotation.z = a2; } // spikes
    const head = grp(0.26, 0.04, 0, 0, 1, g);
    pairZ(0.12, z => { B(0.06, 0.08, 0.08, C2, 0.0, 0.04, z, head); B(0.04, 0.05, 0.05, EYE, 0.04, 0.05, z, head); });
    const fin = grp(-0.3, 0, 0, 0, 1, g); B(0.16, 0.2, 0.04, C1, -0.08, 0, 0, fin);
    return { g, head, legs: [], fin, legH: 0, s, body };
  }
});
Registry.defineAnimal({
  id: 'starfish', speed: 0.2, r: 0.3, reach: 0.5, turn: 1, aquatic: true, editor: editor('#e8743c', null),
  behavior: () => [['wander', 3], ['idle', 4]],
  hover: (a, t) => 0.22 + Math.sin(t * 0.6 + a.ph) * 0.04,
  pose(a, moving, t) { if (a.arms) a.arms.forEach((arm, i) => { arm.rotation.z = 0.1 + Math.sin(t * 1.5 + a.ph + i) * 0.08; }); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), C1 = 0xe8743c, C2 = 0xf0a060;
    add(G.box(0.2, 0.1, 0.2), C1, 0, 0.05, 0, g);                      // center
    const arms = [];
    for (let i = 0; i < 5; i++) {
      const pivot = grp(0, 0.05, 0, (i / 5) * Math.PI * 2, 1, g);
      const arm = grp(0.1, 0, 0, 0, 1, pivot);
      B(0.32, 0.08, 0.14, C1, 0.14, -0.02, 0, arm);
      B(0.18, 0.04, 0.06, C2, 0.22, 0.02, 0, arm);                     // pale tip
      arms.push(arm);
    }
    return { g, head: grp(0.1, 0.05, 0, 0, 1, g), legs: [], legH: 0, s, arms };
  }
});
Registry.defineAnimal({
  id: 'ostrich', speed: 1.3, r: 0.5, reach: 0.9, editor: editor('#3a332b', null),
  behavior: (a, w) => [['wander', 3], ['graze', 3], ['idle', 2], ['run', 1], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.4, a.state === 'graze' || a.state === 'drinking' ? -1.6 : Math.sin(t * 0.8 + a.ph) * 0.06],
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x3a332b, Sk = 0xe0b78a;
    const legs = [0.1, -0.1].map(z => limb(g, 0, z, 0.06, 0.9, Sk));
    B(0.6, 0.5, 0.5, K, 0, 0.95, 0, g);                                // fluffy body
    add(G.box(0.4, 0.3, 0.44), 0x2b261f, -0.1, 1.1, 0, g);             // tail plume
    const h = grp(0.24, 1.3, 0, 0, 1, g);
    B(0.1, 0.7, 0.1, Sk, 0.02, -0.1, 0, h);                            // long neck
    B(0.2, 0.18, 0.16, Sk, 0.1, 0.56, 0, h);                           // small head
    B(0.14, 0.09, 0.08, 0xd8a85a, 0.24, 0.54, 0, h);                   // beak
    pairZ(0.08, z => B(0.05, 0.05, 0.05, EYE, 0.14, 0.62, z, h));
    return { g, head: h, legs, legH: 0.9, s };
  }
});

// The archetypes, for the world-only species in species-extra.js
export { quadruped, fishBody, swimDepth, swimTail, swimFlukes, editor, eyes };
/* ════════════════════════════════════════════════════════════════════════════
 * Nông trại — farm animals.
 * ══════════════════════════════════════════════════════════════════════════ */

Registry.defineAnimal({
  id: 'cow', speed: 0.65, r: 0.75, reach: 1.1, editor: editor('#f4f0e6', null),
  behavior: (a, w) => [['graze', 4.5], ['idle', 3], ['wander', 2], ['rest', 2], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' || a.state === 'drinking' ? -1.1 + Math.sin(t * 3 + a.ph) * 0.05 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0xf4f0e6, legColor: 0xe8e2d4, body: [1.3, 0.66, 0.62], legH: 0.5, legW: 0.17, headSize: [0.46, 0.4, 0.38], headAt: [0.7, 1.06], tail: [0.5, 0.06, 0xd8d0c0],
    build(g, h, parts) {
      const K = 0x33291f;
      B(0.42, 0.5, 0.64, K, -0.36, 0.58, 0, g);                        // saddle patch
      B(0.28, 0.34, 0.2, K, 0.28, 0.74, 0.22, g);                      // shoulder patch
      B(0.22, 0.24, 0.18, K, 0.1, 0.52, -0.23, g);
      B(0.3, 0.16, 0.3, 0xe9a9a4, -0.22, 0.32, 0, g);                  // udder
      B(0.12, 0.14, 0.12, K, -0.52, -0.1, 0, parts.tail);              // tail tuft
      B(0.18, 0.24, 0.4, 0xe9b3a8, 0.3, -0.22, 0, h);                  // pink muzzle
      pairZ(0.09, z => B(0.04, 0.05, 0.05, 0x8a5a52, 0.38, -0.1, z, h));
      pairZ(0.15, z => B(0.2, 0.3, 0.1, K, 0.1, -0.08, z, h));         // dark sides of the face
      pairZ(0.26, z => B(0.1, 0.08, 0.2, K, -0.02, 0.06, z, h));       // ears
      pairZ(0.14, z => B(0.07, 0.16, 0.07, 0xe6dcc0, -0.02, 0.2, z, h)); // short horns
      eyes(h, 0.22, 0.04, 0.17, 0.06);
    }
  })
});
Registry.defineAnimal({
  id: 'pig', speed: 0.75, r: 0.5, reach: 0.8, editor: editor('#eda9a0', null),
  behavior: () => [['graze', 4], ['wander', 2.5], ['idle', 2], ['rest', 2]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' ? -0.9 + Math.sin(t * 5 + a.ph) * 0.08 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0xeda9a0, legColor: 0xdc918a, body: [0.92, 0.52, 0.52], legH: 0.28, legW: 0.15, headSize: [0.42, 0.4, 0.4], headAt: [0.5, 0.66],
    build(g, h) {
      B(0.14, 0.2, 0.24, 0xd98a86, 0.34, -0.14, 0, h);                 // snout
      pairZ(0.06, z => B(0.03, 0.07, 0.05, 0x8a4c4a, 0.41, -0.07, z, h)); // nostrils
      pairZ(0.13, z => B(0.12, 0.16, 0.12, 0xd98a86, 0.12, 0.18, z, h).rotation.z = -0.5); // flopped ears
      B(0.1, 0.06, 0.06, 0xd98a86, -0.5, 0.58, 0, g);                  // curly tail
      B(0.06, 0.12, 0.06, 0xd98a86, -0.56, 0.58, 0.03, g);
      eyes(h, 0.3, 0.06, 0.13, 0.055);
    }
  })
});
Registry.defineAnimal({
  id: 'sheep', speed: 0.75, r: 0.5, reach: 0.8, editor: editor('#f6f1e4', null),
  behavior: (a, w) => [['graze', 4.5], ['idle', 2.5], ['wander', 2], ['rest', 1.5], ['goDrink', 0.8 * w]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' || a.state === 'drinking' ? -1.2 + Math.sin(t * 3 + a.ph) * 0.05 : m ? -0.1 : 0],
  model: s => quadruped(s, {
    coat: 0xf6f1e4, legColor: 0x4a4038, body: [0.86, 0.52, 0.56], legH: 0.34, legW: 0.12, headSize: [0.32, 0.3, 0.28], headAt: [0.5, 0.8],
    build(g, h) {
      // Woolly lumps over the body
      [[0.26, 0.82, 0.12, 0.26], [-0.04, 0.88, -0.08, 0.3], [-0.32, 0.8, 0.1, 0.27], [0.22, 0.62, -0.24, 0.24], [-0.22, 0.6, 0.26, 0.25], [-0.42, 0.62, -0.12, 0.22]]
        .forEach(([x, y, z, r]) => add(G.dodeca(r), 0xfdf9ee, x, y, z, g));
      B(0.3, 0.26, 0.24, 0x4a4038, 0.16, -0.16, 0, h);                 // dark face
      B(0.24, 0.14, 0.3, 0xfdf9ee, -0.02, 0.1, 0, h);                  // woolly cap
      pairZ(0.2, z => B(0.1, 0.08, 0.18, 0x4a4038, 0.0, 0.0, z, h));   // ears
      pairZ(0.13, z => B(0.04, 0.07, 0.04, 0xf6f1e4, 0.24, -0.01, z, h)); // eye whites
      eyes(h, 0.26, 0.0, 0.12, 0.045);
    }
  })
});
Registry.defineAnimal({
  id: 'goat', speed: 1.0, r: 0.45, reach: 0.8, editor: editor('#cfb48c', null),
  behavior: (a, w) => [['graze', 3], ['wander', 3], ['idle', 2], ['hop', 1], ['goDrink', 0.8 * w]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' || a.state === 'drinking' ? -1.1 + Math.sin(t * 3.4 + a.ph) * 0.06 : m ? 0 : 0.1],
  pose(a, moving, t) { if (a.state === 'hop') a.g.position.y += Math.abs(Math.sin(t * 7 + a.ph)) * 0.2 * a.s; },
  model: s => quadruped(s, {
    coat: 0xcfb48c, legColor: 0x8a6a44, body: [0.8, 0.42, 0.38], legH: 0.42, legW: 0.11, headSize: [0.34, 0.3, 0.28], headAt: [0.46, 0.94], tail: [0.16, 0.08, 0x8a6a44],
    build(g, h) {
      B(0.82, 0.08, 0.12, 0x8a6a44, 0, 0.74, 0, g);                    // dark stripe along the back
      B(0.24, 0.34, 0.24, 0xcfb48c, 0.34, 0.62, 0, g);                 // neck
      B(0.16, 0.16, 0.2, 0xeadcc0, 0.24, -0.16, 0, h);                 // muzzle
      B(0.06, 0.18, 0.08, 0xeadcc0, 0.2, -0.32, 0, h);                 // beard
      pairZ(0.08, z => { const k = B(0.08, 0.28, 0.07, 0x6b5a48, -0.06, 0.14, z, h); k.rotation.z = 0.5; }); // horns swept back
      pairZ(0.2, z => B(0.1, 0.07, 0.18, 0x8a6a44, 0.0, 0.02, z, h));  // ears
      eyes(h, 0.24, 0.03, 0.13, 0.05);
    }
  })
});
Registry.defineAnimal({
  id: 'chicken', speed: 0.9, r: 0.24, reach: 0.45, editor: editor('#d98a4a', null),
  behavior: () => [['graze', 5], ['wander', 3], ['idle', 2], ['run', 0.5]],
  headPose: (a, m, t) => [0.15, a.state === 'graze' ? -0.9 + Math.sin(t * 9 + a.ph) * 0.35 : m ? Math.sin(t * 9 + a.ph) * 0.15 : 0],
  pose(a, moving, t) { flapWings(a, t, moving ? 14 : 2, moving ? 0.18 : 0.03, 0.1); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), F = 0xd98a4a, D = 0xa85f2c;
    const legs = [0.07, -0.07].map(z => limb(g, 0, z, 0.05, 0.18, 0xf2b13c));
    B(0.4, 0.3, 0.3, F, 0, 0.16, 0, g);                                // plump body
    B(0.14, 0.26, 0.2, D, -0.22, 0.32, 0, g).rotation.z = 0.5;         // raised tail
    B(0.1, 0.2, 0.12, 0x7a3f1c, -0.28, 0.4, 0, g).rotation.z = 0.5;
    const h = grp(0.16, 0.42, 0, 0, 1, g);
    B(0.16, 0.26, 0.18, F, 0.02, -0.06, 0, h);                         // neck and head
    B(0.1, 0.06, 0.07, 0xf2b13c, 0.14, 0.06, 0, h);                    // beak
    B(0.14, 0.09, 0.05, C.ROOF, 0.02, 0.2, 0, h);                      // comb
    B(0.05, 0.1, 0.06, C.ROOF, 0.12, -0.04, 0, h);                     // wattle
    eyes(h, 0.08, 0.1, 0.08, 0.035);
    const wings = makeWings(g, -0.02, 0.3, 0.15, 0.05, 0.28, D, 0.16);
    return { g, head: h, legs, wings, legH: 0.18, s };
  }
});
Registry.defineAnimal({
  id: 'duck', speed: 0.7, r: 0.26, reach: 0.5, editor: editor('#fbf7ea', null),
  behavior: (a, w) => [['wander', 3], ['graze', 3], ['idle', 2.5], ['goDrink', 1.6 * w]],
  headPose: (a, m, t) => [0.3, a.state === 'graze' || a.state === 'drinking' ? -0.8 + Math.sin(t * 5 + a.ph) * 0.15 : Math.sin(t * 0.9 + a.ph) * 0.06],
  pose(a, moving, t) { a.g.rotation.x = moving ? Math.sin(t * 9 + a.ph) * 0.08 : 0; }, // waddle
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), W = 0xfbf7ea, O = 0xf09a32;
    const legs = [0.08, -0.08].map(z => limb(g, -0.02, z, 0.07, 0.14, O));
    B(0.5, 0.26, 0.32, W, 0, 0.12, 0, g);                              // body
    B(0.16, 0.14, 0.2, 0xece5d2, -0.26, 0.28, 0, g).rotation.z = 0.5;  // tail
    pairZ(0.16, z => B(0.32, 0.18, 0.05, 0xece5d2, -0.04, 0.18, z, g)); // folded wings
    const h = grp(0.2, 0.36, 0, 0, 1, g);
    B(0.12, 0.24, 0.13, W, 0, -0.04, 0, h);                            // neck
    B(0.22, 0.2, 0.2, W, 0.03, 0.14, 0, h);                            // round head
    B(0.16, 0.06, 0.14, O, 0.2, 0.16, 0, h);                           // flat bill
    eyes(h, 0.1, 0.24, 0.1, 0.04);
    return { g, head: h, legs, legH: 0.14, s };
  }
});
Registry.defineAnimal({
  id: 'horse', speed: 1.45, r: 0.7, reach: 1.1, editor: editor('#9a5f34', null),
  behavior: (a, w) => [['graze', 3.5], ['wander', 2.5], ['idle', 2], ['run', 1.4], ['goDrink', 1.0 * w]],
  headPose: (a, m, t) => [0.55, a.state === 'graze' || a.state === 'drinking' ? -1.5 + Math.sin(t * 2.6 + a.ph) * 0.05 : m ? -0.15 : Math.sin(t * 0.8 + a.ph) * 0.05],
  model: s => quadruped(s, {
    coat: 0x9a5f34, legColor: 0x7c4a28, body: [1.2, 0.54, 0.48], legH: 0.7, legW: 0.15, headSize: [0.5, 0.28, 0.26], headAt: [0.74, 1.5], tail: [0.56, 0.14, 0x3a2416],
    build(g, h) {
      const M = 0x3a2416;
      const n = B(0.34, 0.72, 0.3, 0x9a5f34, 0.56, 0.88, 0, g); n.rotation.z = -0.42;  // neck
      const mane = B(0.12, 0.72, 0.12, M, 0.4, 0.96, 0, g); mane.rotation.z = -0.42;   // mane
      [0.34, -0.34].forEach(x => pairZ(0.16, z => B(0.19, 0.12, 0.19, 0xf0e8da, x * 1.2, 0, z, g))); // white socks
      B(0.3, 0.22, 0.22, 0x9a5f34, 0.32, -0.16, 0, h);                 // long face
      B(0.12, 0.2, 0.24, 0x6b3f22, 0.46, -0.15, 0, h);                 // muzzle
      B(0.3, 0.05, 0.08, 0xf0e8da, 0.26, 0.14, 0, h);                  // blaze
      B(0.14, 0.16, 0.12, M, -0.02, 0.12, 0, h);                       // forelock
      pairZ(0.09, z => B(0.07, 0.16, 0.07, 0x9a5f34, -0.06, 0.16, z, h)); // ears
      eyes(h, 0.16, 0.04, 0.125, 0.06);
    }
  })
});


/* ── Farm newcomers for the homestead (NANA-ASSETS item 3): chick, rooster, dog, cat, piglet, duckling.
 * Drawn like the farm animals the game shows (the voxel set, species-voxel.js): plain shared-colour boxes, patches
 * standing a hair off the face they sit on, eyes with a white glint, feet and paws in their own colour. Sized against
 * those adults: a chick is about 40% of the hen, a piglet about half a pig, the rooster a head taller than the hen.
 * Babies keep near an adult of their kind (`follows`). */
const FP = 0.006, GLINT = 0xf4f3ef;
/** Eyes on the head's front face (x = its front): a dark square and a glint above it, towards the middle. */
const frontEyes = (h, x, y, gap, w, hh) => pairZ(gap, z => {
  B(0.012, hh, w, EYE, x + FP, y, z, h);
  B(0.012, hh * 0.4, w * 0.4, GLINT, x + FP * 2, y + hh * 0.5, z - Math.sign(z) * w * 0.2, h);
});
/** Eyes on the head's side faces (|z| = half), a glint towards the front. */
const sideEyes = (h, x, y, half, size) => pairZ(half, z => {
  B(size, size, 0.012, EYE, x, y, z, h);
  B(size * 0.4, size * 0.4, 0.012, GLINT, x + size * 0.18, y + size * 0.45, z + Math.sign(z) * FP, h);
});
/** Two folded wings as flapWings wants them: groups at the body sides, `draw(w, side)` adds the boxes. */
const wingPair = (g, x, y, z, draw) => [z, -z].map((zz, i) => {
  const w = grp(x, y, zz, 0, 1, g), side = i ? -1 : 1;
  w.userData.side = side;
  draw(w, side);
  return w;
});

Registry.defineAnimal({
  id: 'chick', speed: 0.8, r: 0.12, reach: 0.25, follows: 'chicken', editor: editor('#f4c542', null),
  behavior: () => [['wander', 4], ['graze', 4], ['idle', 2], ['run', 0.6]],
  headPose: (a, m, t) => [0.2, a.state === 'graze' ? -0.8 + Math.sin(t * 11 + a.ph) * 0.3 : m ? Math.sin(t * 11 + a.ph) * 0.12 : 0],
  pose(a, moving, t) { flapWings(a, t, moving ? 16 : 2, moving ? 0.25 : 0.04, 0.1); },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Y = 0xf4c542, Yl = 0xf9de86, Yd = 0xe2ac2c, O = 0xe8893c, LH = 0.06;
    const legs = [0.035, -0.035].map(z => {
      const l = limb(g, 0, z, 0.022, LH, O);
      B(0.05, 0.012, 0.035, O, 0.012, -LH, 0, l);                      // toes
      return l;
    });
    B(0.17, 0.12, 0.15, Y, 0, LH, 0, g);                               // fluffy body: y 0.06..0.18
    B(0.13, 0.025, 0.12, Y, -0.01, 0.18, 0, g);                        // rounded back
    B(0.012, 0.08, 0.11, Yl, 0.085 + FP, 0.07, 0, g);                  // pale breast
    B(0.04, 0.04, 0.06, Yd, -0.095, 0.15, 0, g).rotation.z = 0.6;      // tail tuft
    const h = grp(0.06, 0.17, 0, 0, 1, g);
    B(0.13, 0.12, 0.13, Y, 0.005, 0, 0, h);                            // big head: a baby (y 0.17..0.29)
    B(0.03, 0.03, 0.03, Y, 0.0, 0.12, 0.012, h);                       // fluff on top
    B(0.025, 0.04, 0.025, Y, -0.025, 0.12, -0.01, h);
    B(0.04, 0.025, 0.05, O, 0.085, 0.05, 0, h);                        // beak
    B(0.03, 0.015, 0.04, 0xd8762c, 0.08, 0.035, 0, h);
    sideEyes(h, 0.035, 0.065, 0.065 + FP, 0.03);
    const wings = wingPair(g, -0.005, 0.165, 0.075, (w, sd) => B(0.1, 0.07, 0.02, Yd, -0.005, -0.08, sd * 0.008, w));
    return { g, head: h, legs, wings, legH: LH, s };
  }
});
Registry.defineAnimal({
  id: 'rooster', speed: 0.95, r: 0.28, reach: 0.5, editor: editor('#c0582c', null),
  // 'sing' is his crow: head thrown back, wings beating
  behavior: () => [['graze', 4], ['wander', 3], ['idle', 2.5], ['run', 0.4], ['sing', 0.5]],
  headPose: (a, m, t) => [0.15, a.state === 'sing' ? 0.65 : a.state === 'graze' ? -0.85 + Math.sin(t * 8 + a.ph) * 0.3 : m ? Math.sin(t * 8 + a.ph) * 0.15 : 0],
  pose(a, moving, t) { const crow = a.state === 'sing'; flapWings(a, t, crow ? 18 : moving ? 13 : 2, crow ? 0.4 : moving ? 0.16 : 0.03, crow ? 0.3 : 0.1); },
  model(s) {
    // taller than the hen: a cream bib over a dark green breast and thighs, orange wings, a red face and a tall comb,
    // and long teal sickle feathers arching over the tail
    const g = grp(0, 0, 0, 0, s, null), Rb = 0xc0582c, Gd = 0xe8a23e, Gn = 0x2f5442, Tq = 0x2f6a5e, Wg = 0xd27a34, Cr = 0xf2e6cc;
    const R = 0xd8342c, Y = 0xf2b13c, LH = 0.22;
    const legs = [0.08, -0.08].map(z => {
      const l = limb(g, 0, z, 0.05, LH, Y);
      B(0.13, 0.025, 0.07, Y, 0.035, -LH, 0, l);                       // toes
      return l;
    });
    pairZ(0.1, z => B(0.14, 0.1, 0.1, Gn, -0.01, 0.17, z, g));         // feathered thighs
    B(0.42, 0.3, 0.32, Rb, 0, 0.2, 0, g);                              // body: y 0.2..0.5
    B(0.32, 0.06, 0.3, Gn, -0.02, 0.18, 0, g);                         // dark belly
    B(0.08, 0.1, 0.26, Gn, 0.18, 0.2, 0, g);                           // dark lower breast
    B(0.08, 0.14, 0.24, Cr, 0.18, 0.3, 0, g);                          // cream bib
    B(0.26, 0.035, 0.26, Gd, -0.05, 0.5, 0, g);                        // golden saddle
    B(0.12, 0.1, 0.24, Gd, -0.17, 0.44, 0, g);
    const tail = grp(-0.19, 0.46, 0, 0, 1, g);                         // sickle tail rising from the rump
    tail.rotation.z = 0.35;
    B(0.1, 0.22, 0.2, Gn, -0.02, 0, 0, tail);
    B(0.07, 0.42, 0.05, Tq, -0.06, 0.06, 0, tail);
    pairZ(0.06, z => B(0.06, 0.34, 0.05, Gn, -0.05, 0.04, z, tail));
    B(0.16, 0.06, 0.05, Tq, -0.13, 0.44, 0, tail);                     // the arching tip
    const h = grp(0.18, 0.48, 0, 0, 1, g);
    B(0.2, 0.2, 0.22, Gd, 0, -0.08, 0, h);                             // golden neck hackles
    B(0.17, 0.16, 0.17, 0xc8402e, 0.035, 0.1, 0, h);                   // red head: y 0.58..0.74 world
    B(0.08, 0.04, 0.07, Y, 0.15, 0.16, 0, h);                          // beak
    B(0.16, 0.03, 0.045, R, 0.03, 0.26, 0, h);                         // comb: a base and three tall points
    [[0.08, 0.08], [0.03, 0.11], [-0.025, 0.08]].forEach(([x, hh]) => B(0.045, hh, 0.045, R, x, 0.28, 0, h));
    B(0.045, 0.1, 0.05, R, 0.12, 0.03, 0, h);                          // wattle
    sideEyes(h, 0.07, 0.17, 0.085 + FP, 0.035);
    const wings = wingPair(g, -0.01, 0.46, 0.165, (w, sd) => {
      B(0.3, 0.16, 0.04, Wg, 0, -0.17, sd * 0.02, w);                  // folded orange wing
      B(0.12, 0.07, 0.045, Tq, -0.1, -0.17, sd * 0.02, w);             // dark flight feathers
    });
    return { g, head: h, legs, wings, legH: LH, s };
  }
});
Registry.defineAnimal({
  id: 'dog', speed: 1.1, r: 0.4, reach: 0.7, editor: editor('#d98a44', null),
  behavior: (a, w) => [['wander', 3], ['idle', 2.5], ['run', 0.9], ['rest', 2], ['hop', 0.7], ['goDrink', 0.6 * w]],
  headPose: (a, m, t) => [0.6, a.state === 'drinking' ? -0.9 : a.state === 'hop' ? 0.2 : m ? -0.05 : Math.sin(t * 1.3 + a.ph) * 0.06],
  pose(a, moving, t) { if (a.state === 'hop') a.g.position.y += Math.abs(Math.sin(t * 8 + a.ph)) * 0.16 * a.s; },
  model(s) {
    // a shiba: fox-red, the pale cheeks, chest, belly and socks, pricked ears, the tail curled up over the back
    const g = grp(0, 0, 0, 0, s, null), Or = 0xd98a44, Od = 0xc0702e, Cr = 0xf3e2c4, In = 0xf3d0a8, Nk = 0x3a2a20, LH = 0.28;
    const legs = [[0.22, 0.1], [0.22, -0.1], [-0.22, 0.1], [-0.22, -0.1]].map(([x, z]) => {
      const l = limb(g, x, z, 0.09, LH, Or);
      B(0.095, 0.07, 0.095, Cr, 0, -LH, 0, l);                         // cream sock
      return l;
    });
    B(0.6, 0.26, 0.28, Or, 0, 0.24, 0, g);                             // body: y 0.24..0.5
    B(0.46, 0.03, 0.24, Od, -0.03, 0.5, 0, g);                         // darker back
    B(0.44, 0.03, 0.24, Cr, 0, 0.225, 0, g);                           // pale belly
    B(0.05, 0.22, 0.22, Cr, 0.3, 0.25, 0, g);                          // pale chest
    B(0.16, 0.2, 0.22, Or, 0.24, 0.42, 0, g);                          // neck
    const tail = grp(-0.3, 0.46, 0, 0, 1, g);                          // tail curled over the back
    B(0.08, 0.14, 0.1, Or, -0.02, 0, 0, tail);
    B(0.14, 0.08, 0.1, Or, 0.03, 0.13, 0, tail);
    B(0.06, 0.05, 0.1, Cr, 0.08, 0.09, 0, tail);
    const h = grp(0.34, 0.64, 0, 0, 1, g);
    B(0.26, 0.22, 0.26, Or, 0, -0.08, 0, h);                           // head: y 0.56..0.78 world, front x 0.13
    B(0.1, 0.1, 0.27, Cr, 0.085, -0.085, 0, h);                        // the pale cheeks
    B(0.12, 0.1, 0.15, Cr, 0.18, -0.08, 0, h);                         // muzzle
    B(0.1, 0.03, 0.12, Or, 0.17, 0.015, 0, h);                         // its red bridge
    B(0.04, 0.04, 0.07, Nk, 0.235, -0.005, 0, h);                      // nose
    frontEyes(h, 0.13, 0.01, 0.065, 0.035, 0.04);
    pairZ(0.065, z => B(0.012, 0.02, 0.035, Cr, 0.13 + FP, 0.07, z, h)); // pale eyebrow dots
    pairZ(0.08, z => {                                                 // pricked ears, narrowing to a point
      const e = grp(-0.02, 0.14, z, 0, 1, h);
      e.rotation.x = Math.sign(z) * 0.15;
      B(0.09, 0.1, 0.06, Or, 0, 0, 0, e);
      B(0.05, 0.05, 0.04, Or, -0.01, 0.1, 0, e);
      B(0.012, 0.07, 0.035, In, 0.045 + FP, 0.015, 0, e);
    });
    return { g, head: h, legs, tail, legH: LH, s };
  }
});
Registry.defineAnimal({
  id: 'cat', speed: 0.9, r: 0.3, reach: 0.5, editor: editor('#e39a52', null),
  // 'hop' is a playful pounce; a cat rests a lot
  behavior: (a, w) => [['rest', 4], ['idle', 3], ['wander', 2], ['hop', 0.5], ['goDrink', 0.5 * w]],
  headPose: (a, m, t) => [0.7, a.state === 'drinking' ? -0.8 : m ? 0 : Math.sin(t * 0.9 + a.ph) * 0.08],
  pose(a, moving, t) { if (a.state === 'hop') a.g.position.y += Math.max(0, Math.sin(t * 5 + a.ph)) * 0.14 * a.s; },
  model(s) {
    // an orange tabby: darker bands over the back, a pale chest, belly and paws, the "M" on the brow, the tail held up
    const g = grp(0, 0, 0, 0, s, null), T = 0xe39a52, Td = 0xb8662e, Cr = 0xf6e6cc, Pk = 0xe8808f, In = 0xf4b0b4, LH = 0.18;
    const legs = [[0.15, 0.07], [0.15, -0.07], [-0.15, 0.07], [-0.15, -0.07]].map(([x, z]) => {
      const l = limb(g, x, z, 0.07, LH, T);
      B(0.075, 0.04, 0.075, Cr, 0, -LH, 0, l);                         // pale paw
      return l;
    });
    B(0.42, 0.18, 0.2, T, 0, 0.17, 0, g);                              // body: y 0.17..0.35
    [-0.02, -0.1, -0.18].forEach(x => B(0.045, 0.12, 0.206, Td, x, 0.236, 0, g)); // tabby bands
    B(0.32, 0.025, 0.18, Cr, 0.01, 0.16, 0, g);                        // pale belly
    B(0.04, 0.14, 0.16, Cr, 0.2, 0.18, 0, g);                          // pale chest
    const tail = grp(-0.2, 0.32, 0, 0, 1, g);                          // tail held up, its tip bent forward
    B(0.05, 0.18, 0.05, T, -0.03, 0, 0, tail).rotation.z = 0.35;
    B(0.05, 0.14, 0.05, T, -0.07, 0.15, 0, tail);
    B(0.055, 0.05, 0.055, Td, -0.07, 0.27, 0, tail);
    const h = grp(0.24, 0.44, 0, 0, 1, g);
    B(0.2, 0.17, 0.22, T, 0, -0.07, 0, h);                             // head: y 0.37..0.54 world, front x 0.1
    B(0.012, 0.05, 0.02, Td, 0.1 + FP, 0.04, 0, h);                    // the "M" on the brow
    pairZ(0.05, z => B(0.012, 0.04, 0.015, Td, 0.1 + FP, 0.045, z, h));
    B(0.04, 0.06, 0.11, Cr, 0.11, -0.065, 0, h);                       // muzzle
    B(0.012, 0.02, 0.03, Pk, 0.13 + FP, -0.015, 0, h);                 // pink nose
    frontEyes(h, 0.1, -0.005, 0.055, 0.03, 0.04);
    pairZ(0.065, z => {                                                // pointed ears
      const e = grp(-0.01, 0.1, z, 0, 1, h);
      e.rotation.x = Math.sign(z) * 0.2;
      B(0.07, 0.07, 0.05, T, 0, 0, 0, e);
      B(0.035, 0.04, 0.035, T, -0.005, 0.07, 0, e);
      B(0.012, 0.05, 0.03, In, 0.035 + FP, 0.005, 0, e);
    });
    return { g, head: h, legs, tail, legH: LH, s };
  }
});
Registry.defineAnimal({
  id: 'piglet', speed: 0.85, r: 0.3, reach: 0.5, follows: 'pig', editor: editor('#f6b8b2', null),
  behavior: () => [['wander', 3], ['graze', 2.5], ['idle', 2], ['rest', 2], ['run', 0.6]],
  headPose: (a, m, t) => [0.5, a.state === 'graze' ? -0.9 + Math.sin(t * 6 + a.ph) * 0.1 : m ? -0.1 : 0],
  model(s) {
    // the pig, little: rounder, a bigger head for its body, clean pink trotters
    const g = grp(0, 0, 0, 0, s, null), P = 0xf6b8b2, Pl = 0xfad0ca, P2 = 0xe49c98, Sn = 0xec909a, Sr = 0xd67a82, N = 0x7a3a3e, Hf = 0xb07a72, LH = 0.12;
    const legs = [[0.15, 0.08], [0.15, -0.08], [-0.15, 0.08], [-0.15, -0.08]].map(([x, z]) => {
      const l = limb(g, x, z, 0.08, LH, P2);
      B(0.085, 0.03, 0.085, Hf, 0, -LH, 0, l);                         // trotter
      return l;
    });
    B(0.44, 0.2, 0.28, P, -0.01, 0.12, 0, g);                          // body: y 0.12..0.32
    B(0.36, 0.04, 0.22, P, -0.01, 0.32, 0, g);                         // rounded back
    B(0.24, 0.015, 0.1, Pl, -0.02, 0.36, 0, g);                        // the light along the spine
    B(0.38, 0.03, 0.25, P2, -0.01, 0.11, 0, g);                        // darker belly
    B(0.03, 0.15, 0.22, P, -0.245, 0.14, 0, g);                        // rounded rump
    B(0.03, 0.15, 0.22, P, 0.225, 0.14, 0, g);                         // rounded chest
    [[-0.27, 0.26, 0], [-0.29, 0.29, 0], [-0.28, 0.32, 0.02], [-0.26, 0.31, 0.03]].forEach(([x, y, z]) => B(0.03, 0.03, 0.03, Sr, x, y, z, g)); // curly tail
    const h = grp(0.2, 0.42, 0, 0, 1, g);
    B(0.22, 0.22, 0.27, P, 0.03, -0.2, 0, h);                          // head: y 0.22..0.44 world, front x 0.14
    B(0.05, 0.11, 0.15, Sn, 0.16, -0.17, 0, h);                        // the snout disc
    B(0.02, 0.12, 0.16, Sr, 0.14, -0.175, 0, h);                       // its darker rim
    pairZ(0.035, z => B(0.012, 0.04, 0.03, N, 0.185 + FP, -0.135, z, h)); // nostrils
    pairZ(0.09, z => {                                                 // ears flopping forward
      const e = grp(0.02, 0.0, z, 0, 1, h);
      e.rotation.z = -0.8; e.rotation.x = -Math.sign(z) * 0.25;
      B(0.04, 0.08, 0.1, P, 0, 0, 0, e);
      B(0.035, 0.08, 0.09, P2, 0.004, 0.07, 0, e);
    });
    frontEyes(h, 0.14, -0.09, 0.065, 0.03, 0.04);
    pairZ(0.1, z => B(0.012, 0.03, 0.04, Pl, 0.14 + FP, -0.15, z, h));  // cheeks
    return { g, head: h, legs, legH: LH, s };
  }
});
Registry.defineAnimal({
  id: 'duckling', speed: 0.7, r: 0.13, reach: 0.25, follows: 'duck', editor: editor('#f6d866', null),
  behavior: (a, w) => [['wander', 4], ['graze', 3], ['idle', 2], ['goDrink', 1.2 * w]],
  headPose: (a, m, t) => [0.3, a.state === 'graze' || a.state === 'drinking' ? -0.7 + Math.sin(t * 6 + a.ph) * 0.15 : Math.sin(t * 1.1 + a.ph) * 0.08],
  pose(a, moving, t) { a.g.rotation.x = moving ? Math.sin(t * 11 + a.ph) * 0.1 : 0; }, // waddle
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), D = 0xf6d866, Dl = 0xfbe8a0, Dd = 0xe6be44, O = 0xf09a32, LH = 0.06;
    const legs = [0.04, -0.04].map(z => {
      const l = limb(g, -0.01, z, 0.03, LH, O);
      B(0.06, 0.012, 0.05, O, 0.015, -LH, 0, l);                       // webbed foot
      return l;
    });
    B(0.22, 0.11, 0.16, D, 0, LH, 0, g);                               // body: y 0.06..0.17
    B(0.16, 0.025, 0.13, D, -0.01, 0.17, 0, g);                        // rounded back
    B(0.012, 0.08, 0.12, Dl, 0.11 + FP, 0.07, 0, g);                   // pale breast
    B(0.05, 0.05, 0.09, Dd, -0.115, 0.13, 0, g).rotation.z = 0.6;      // tail
    pairZ(0.08 + FP, z => B(0.12, 0.06, 0.012, Dd, -0.03, 0.1, z, g)); // little wings
    const h = grp(0.08, 0.16, 0, 0, 1, g);
    B(0.13, 0.12, 0.12, D, 0.005, 0, 0, h);                            // round head: y 0.16..0.28
    B(0.03, 0.035, 0.03, D, -0.01, 0.12, 0, h);                        // fluff on top
    B(0.075, 0.025, 0.08, O, 0.1, 0.035, 0, h);                        // flat bill
    B(0.06, 0.015, 0.07, 0xd8822a, 0.095, 0.02, 0, h);
    sideEyes(h, 0.04, 0.075, 0.06 + FP, 0.028);
    return { g, head: h, legs, legH: LH, s };
  }
});
