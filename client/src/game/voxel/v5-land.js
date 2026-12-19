/**
 * v5 redraws of land mammals after the in-game audit (scripts/qa/creature-ingame.mjs): seen from the sides and the
 * back of the yard's camera several of them read as one or two colours. Listed after v4-redo in species-voxel.js.
 *
 * `panda` and `capybara` are drawn again; the rest keep the model they had (v1..v4, wire or species.js, found by
 * `prior`) and get painted patches on top: muzzle, flank, saddle, stripes, spots, hooves, tusks, horns. Patches are
 * thin plain-colour boxes (kit.mat colours: the rigid skin folds them in; no new material), placed from the measured
 * boxes of the old model, so the handles (head, legs, tail, ears, trunk…) and the pose code are untouched.
 */
import * as THREE from 'three';
import { B, grp, limb } from '../../engine/kit.js';
import { Registry } from '../../engine/registry.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';
import v1Big from './v1-big.js';
import v1Small from './v1-small.js';
import v2Small from './v2-small.js';
import wire from './wire.js';
import v3Big from './v3-big.js';
import v4Redo from './v4-redo.js';

const P = 0.012;            // patches stand this far off the face they sit on
const EYE = C.EYE;
const LOWER = { ...v1Big, ...v1Small, ...v2Small, ...wire, ...v3Big, ...v4Redo };
const base = new Map();
// the species.js model, taken NOW (this module is evaluated before species-voxel.js swaps the models in)
const prior = id => LOWER[id] || base.get(id);
const keep = ids => ids.forEach(id => { const d = Registry.animals.get(id); if (d && !base.has(id)) base.set(id, d.model); });

/* ── Measuring the old model (units of the model, before the scale `s`) ── */
const _b = new THREE.Box3();
function boxOf(obj, s, origin) {
  _b.setFromObject(obj);
  if (_b.isEmpty()) return null;
  return { x0: _b.min.x / s - origin.x, x1: _b.max.x / s - origin.x, y0: _b.min.y / s - origin.y, y1: _b.max.y / s - origin.y, z0: _b.min.z / s - origin.z, z1: _b.max.z / s - origin.z };
}
/** The box of everything under `frame` in frame's own units (its scale and turn undone: a patch added to it lands there),
 *  leaving out the parts that move away from it (`skip`: a tongue flicked out, a trunk, ears) */
function localBox(frame, skip) {
  const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert(), m4 = new THREE.Matrix4(), one = new THREE.Box3(), all = new THREE.Box3();
  const under = o => { for (let p = o; p && p !== frame; p = p.parent) if (skip.has(p)) return true; return false; };
  frame.traverse(o => {
    if (!o.isMesh || !o.geometry || under(o)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    all.union(one.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)));
  });
  if (all.isEmpty()) return null;
  const out = { x0: all.min.x, x1: all.max.x, y0: all.min.y, y1: all.max.y, z0: all.min.z, z1: all.max.z };
  // the face: the corners in the front slice of the head (a head group can hold the neck too: a muzzle goes on the face, not on the neck)
  const cut = out.x1 - Math.max(0.06, (out.x1 - out.x0) * 0.15), face = new THREE.Box3(), v = new THREE.Vector3();
  frame.traverse(o => {
    const pos = o.isMesh && o.geometry && !under(o) && o.geometry.attributes.position;
    if (!pos) return;
    m4.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m4); if (v.x >= cut) face.expandByPoint(v); }
  });
  out.face = face.isEmpty() ? out : { y0: face.min.y, y1: face.max.y, z0: face.min.z, z1: face.max.z };
  return out;
}
/** { head: box in the head's own frame, body: box in the model's frame of its own plain meshes } */
function measure(m, s) {
  m.g.updateMatrixWorld(true);
  const head = m.head ? localBox(m.head, new Set([m.tongue, m.trunk, m.jaw, ...(m.ears || [])].filter(Boolean))) : null;
  // the body is the biggest plain mesh straight under the model (necks, tails and legs are smaller or are groups)
  let best = null, bv = 0;
  for (const c of m.g.children) {
    if (!c.isMesh) continue;
    const bx = new THREE.Box3().setFromObject(c), sz = bx.getSize(new THREE.Vector3()), v = sz.x * sz.y * sz.z;
    if (v > bv) { bv = v; best = bx; }
  }
  const bb = best ? { x0: best.min.x / s, x1: best.max.x / s, y0: best.min.y / s, y1: best.max.y / s, z0: best.min.z / s, z1: best.max.z / s } : boxOf(m.g, s, new THREE.Vector3());
  return { head, body: bb };
}

/* ── Patches ── */
const cx = b => (b.x0 + b.x1) / 2, cz = b => (b.z0 + b.z1) / 2;
const hz = b => (b.z1 - b.z0) / 2;
/** A side patch's thickness and the z its centre sits at: thin on a small body (a 0.03 slab stands out of a 0.2 wide loris), just off the face */
const sideT = b => Math.min(0.03, (b.z1 - b.z0) * 0.08), sideZ = b => hz(b) + sideT(b) / 2 + 0.002;
const NEEDS_HEAD = new Set(['muzzle', 'tusks', 'horns', 'cheeks', 'mask']);
const RECIPES = {
  /** lighter muzzle on the front of the head, with a dark nose */
  muzzle(m, me, [col, nose]) {
    const h = me.head, f = h.face, w = f.z1 - f.z0, ht = f.y1 - f.y0;
    B(0.04, ht * 0.38, w * 0.62, col, h.x1 + P - 0.02, f.y0 + ht * 0.08, cz(f), m.head);
    if (nose) B(0.04, ht * 0.16, w * 0.3, nose, h.x1 + P * 2 - 0.02, f.y0 + ht * 0.3, cz(f), m.head);
  },
  /** a light patch low on both sides of the body (belly colour) */
  flank(m, me, [col, from = 0.08, to = 0.1]) {
    const b = me.body, len = b.x1 - b.x0, ht = b.y1 - b.y0;
    pairZ(sideZ(b), z => B(len * 0.62, ht * 0.38, sideT(b), col, cx(b) - len * 0.02, b.y0 + ht * from, z + cz(b), m.g));
  },
  /** a patch over the back */
  saddle(m, me, [col, a = 0.1, bLen = 0.5, w = 0.5]) {
    const b = me.body, len = b.x1 - b.x0;
    B(len * bLen, 0.03, (b.z1 - b.z0) * w, col, b.x0 + len * (a + bLen / 2), b.y1 - 0.012, cz(b), m.g);
  },
  /** bands across the body, over the back and down both sides */
  stripes(m, me, [col, n = 4, thick = 0.07]) {
    const b = me.body, len = b.x1 - b.x0, ht = b.y1 - b.y0, wz = b.z1 - b.z0;
    for (let i = 0; i < n; i++) {
      const x = b.x0 + len * (0.2 + 0.6 * (n === 1 ? 0.5 : i / (n - 1)));
      pairZ(sideZ(b), z => B(thick, ht * 0.45, sideT(b), col, x, b.y0 + ht * 0.25, z + cz(b), m.g));
    }
  },
  /** round spots on the back and the sides */
  spots(m, me, [col, n = 6, size = 0.1]) {
    const b = me.body, len = b.x1 - b.x0, ht = b.y1 - b.y0, wz = b.z1 - b.z0;
    for (let i = 0; i < n; i++) {
      const x = b.x0 + len * (0.18 + 0.64 * ((i * 0.618) % 1)), y = b.y0 + ht * (0.25 + 0.5 * (((i * 0.37) + 0.2) % 1));
      pairZ(sideZ(b), z => B(size, size, sideT(b), col, x, y, z + cz(b), m.g));
      B(size, 0.03, size, col, x + 0.04, b.y1 - 0.012, cz(b) + (i % 2 ? 1 : -1) * wz * 0.2, m.g);
    }
  },
  /** a patch on the chest (front of the body) */
  chest(m, me, [col, w = 0.6, h = 0.55]) {
    const b = me.body, ht = b.y1 - b.y0, wz = b.z1 - b.z0;
    B(0.03, ht * h, wz * w, col, b.x1 + P - 0.015, b.y0 + ht * 0.22, cz(b), m.g);
  },
  /** a cap at the foot of every leg */
  hooves(m, me, [col, h = 0.08]) {
    const lh = m.legH || 0.3;
    for (const l of m.legs || []) {
      const bb = new THREE.Box3().setFromObject(l);
      B((bb.max.x - bb.min.x) / m.s + 0.02, h, (bb.max.z - bb.min.z) / m.s + 0.02, col, 0, -lh, 0, l);
    }
  },
  /** two tusks beside the muzzle */
  tusks(m, me, [col, len = 0.16]) {
    const h = me.head, f = h.face;
    pairZ((f.z1 - f.z0) * 0.34, z => { B(len, 0.05, 0.05, col, h.x1 - len * 0.4, f.y0 + (f.y1 - f.y0) * 0.06, z + cz(f), m.head).rotation.z = 0.25; });
  },
  /** two horns on top of the head, leaning out */
  horns(m, me, [col, len = 0.22]) {
    const h = me.head;
    pairZ((h.z1 - h.z0) * 0.3, z => { B(0.06, len, 0.06, col, h.x0 + (h.x1 - h.x0) * 0.3, h.y1 - 0.02, z, m.head).rotation.x = Math.sign(z) * -0.35; });
  },
  /** a colour on the end of the tail */
  tailtip(m, me, [col]) {
    if (m.tail) B(0.1, 0.1, 0.1, col, -0.18, -0.06, 0, m.tail);
  },
  /** cheek pads / face colour on both sides of the head */
  cheeks(m, me, [col, size = 0.5]) {
    const h = me.head, ht = h.y1 - h.y0;
    pairZ(hz(h) + P, z => B((h.x1 - h.x0) * size, ht * 0.5, 0.03, col, cx(h) - (h.x1 - h.x0) * 0.1, h.y0 + ht * 0.1, z, m.head));
  },
  /** a band over the eyes (mask) */
  mask(m, me, [col]) {
    const h = me.head, ht = h.y1 - h.y0, w = h.z1 - h.z0;
    B((h.x1 - h.x0) * 0.35, ht * 0.28, w + P * 2, col, h.x1 - (h.x1 - h.x0) * 0.45, h.y0 + ht * 0.45, cz(h), m.head);
  },
};

/** Paint `recipe` ([['muzzle', col, nose], ['flank', col]…]) on the model `id` had before. */
const paint = (old, recipe) => s => {
    const m = old(s), me = measure(m, s);
    for (const [name, ...args] of recipe) if (RECIPES[name] && (me.head || !NEEDS_HEAD.has(name))) RECIPES[name](m, me, args);
    return m;
};
const painted = (id, recipe) => s => paint(prior(id), recipe)(s);

/* ── Drawn again ── */

/** A panda: a round white body, black legs and shoulder band; a big round head, black ears and eye patches, a pink-grey muzzle. */
function panda(s) {
  const g = grp(0, 0, 0, 0, s, null), W = 0xf4f2ec, K = 0x26272b, Pk = 0xd9a0a0, G = 0xc4c6c8, LH = 0.42;
  const legs = [[0.42, 0.3], [0.42, -0.3], [-0.42, 0.3], [-0.42, -0.3]].map(([x, z]) => limb(g, x, z, 0.34, LH, K));
  B(1.3, 0.92, 0.98, W, 0, LH * 0.8, 0, g);                               // round white body
  B(0.4, 0.96, 1.02, K, 0.3, LH * 0.8 - 0.02, 0, g);                       // black band over the shoulders
  pairZ(0.502, z => B(0.7, 0.3, 0.02, 0xe6e3da, -0.35, LH * 0.8 + 0.08, z, g));  // soft grey flank so the white body reads beside the legs
  const tail = grp(-0.66, LH * 0.8 + 0.6, 0, 0, 1, g);
  B(0.2, 0.2, 0.2, W, -0.08, -0.1, 0, tail);
  const h = grp(0.7, 1.1, 0, 0, 1, g);
  B(0.8, 0.74, 0.84, W, 0.18, -0.4, 0, h);                                 // big round head: front x 0.58, top y 0.34
  pairZ(0.36, z => B(0.24, 0.24, 0.2, K, 0.02, 0.28, z, h));               // round black ears
  pairZ(0.22, z => { B(0.04, 0.3, 0.2, K, 0.585, -0.22, z, h).rotation.x = z > 0 ? -0.3 : 0.3; }); // slanted eye patches
  pairZ(0.2, z => { B(0.04, 0.1, 0.1, 0xffffff, 0.605, -0.16, z, h); B(0.04, 0.06, 0.06, K, 0.62, -0.155, z, h); });
  B(0.16, 0.26, 0.38, Pk, 0.62, -0.52, 0, h);                              // pink-grey muzzle
  B(0.05, 0.1, 0.16, K, 0.7, -0.4, 0, h);                                  // nose
  pairZ(0.42 + P, z => B(0.4, 0.34, 0.02, G, 0.12, -0.5, z, h));           // grey cheeks seen from the side
  return { g, head: h, legs, tail, legH: LH, s };
}

/** A capybara: a round brown barrel, a big head with a blush, a dark nose and small round ears, short legs, a bird on its back. */
function capybara(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0xa8794a, Bd = 0x7d5530, Bl = 0xc99a68, Y = 0xf2c335, Pk = 0xe08e86, LH = 0.2;
  const legs = [[0.3, 0.2], [0.3, -0.2], [-0.3, 0.2], [-0.3, -0.2]].map(([x, z]) => limb(g, x, z, 0.17, LH, Bd));
  B(0.98, 0.52, 0.6, Br, 0, 0.17, 0, g);                                  // round barrel
  B(0.82, 0.07, 0.5, Br, -0.02, 0.69, 0, g);                              // rounded back
  B(0.06, 0.4, 0.5, Br, -0.5, 0.23, 0, g);                                // rump
  B(0.05, 0.4, 0.5, Br, 0.5, 0.23, 0, g);                                 // chest
  B(0.74, 0.03, 0.46, Bl, 0, 0.15, 0, g);                                 // paler belly
  pairZ(0.3 + P, z => { B(0.56, 0.2, 0.02, Bd, -0.06, 0.48, z, g); B(0.5, 0.1, 0.02, Bl, -0.04, 0.2, z, g); }); // shaggy flanks, pale belly seen from the side
  B(0.4, 0.025, 0.2, Bd, -0.06, 0.755, 0, g);                             // dark stripe along the back
  const h = grp(0.5, 0.64, 0, 0, 1, g);
  B(0.5, 0.42, 0.44, Br, 0.14, -0.3, 0, h);                               // big head: front x 0.39, top y 0.12
  B(0.14, 0.26, 0.4, Bl, 0.36, -0.34, 0, h);                              // wide muzzle
  B(0.04, 0.12, 0.26, 0x3a2a1c, 0.43, -0.2, 0, h);                        // dark nose
  pairZ(0.2, z => B(0.1, 0.12, 0.1, Bd, -0.02, 0.1, z, h));               // small round ears
  pairZ(0.22 + P, z => { B(0.07, 0.08, 0.02, EYE, 0.2, -0.12, z, h); B(0.1, 0.07, 0.02, Pk, 0.28, -0.24, z, h); }); // eyes high, blush under
  pairZ(0.222 + P, z => B(0.02, 0.025, 0.012, 0xffffff, 0.225, -0.095, z, h));
  // a little bird resting on its back: everyone likes to sit on a capybara
  B(0.14, 0.09, 0.1, Y, -0.12, 0.78, 0, g);
  B(0.08, 0.08, 0.08, Y, -0.04, 0.84, 0, g);
  B(0.04, 0.025, 0.03, 0xe8893c, 0.015, 0.87, 0, g);
  B(0.1, 0.03, 0.06, 0xd9a826, -0.2, 0.84, 0, g);
  pairZ(0.041, z => B(0.02, 0.02, 0.005, EYE, -0.03, 0.88, z, g));
  return { g, head: h, legs, legH: LH, s };
}

keep(['gorilla', 'sun_bear', 'bison', 'warthog', 'squirrel', 'hedgehog', 'cow', 'pig', 'saola', 'komodo', 'gharial', 'okapi', 'elephant', 'camel', 'leopard', 'pygmy_hippo', 'orangutan', 'pangolin', 'tasmanian_devil']);

export default {
  panda, capybara,
  gorilla: painted('gorilla', [['flank', 0x6a6e76, 0.3, 0.3], ['cheeks', 0x6e5a4a, 0.45], ['muzzle', 0x8a6e58, 0x1d1d1d], ['chest', 0x55595f, 0.55, 0.5]]),
  sun_bear: painted('sun_bear', [['flank', 0x6a5646, 0.1, 0.3], ['muzzle', 0xdcb47a, 0x1d1d1d], ['chest', 0xe3b567, 0.5, 0.42], ['hooves', 0xc9a068, 0.1]]),
  bison: painted('bison', [['flank', 0x7a4e2c, 0.15, 0.3], ['horns', 0xe8dcc0, 0.2], ['muzzle', 0x4a3426, 0x1d1d1d], ['hooves', 0x2c2420, 0.09]]),
  warthog: painted('warthog', [['flank', 0x8a6e54, 0.1, 0.3], ['saddle', 0xd2b48a, 0.05, 0.8, 0.22], ['tusks', 0xf2ead2, 0.16], ['muzzle', 0xb89a86, 0x1d1d1d], ['hooves', 0x3a2c24, 0.07]]),
  squirrel: painted('squirrel', [['flank', 0xf2e6cc, 0.06, 0.34], ['muzzle', 0xf2e6cc, 0x1d1d1d], ['tailtip', 0xf4eee0]]),
  hedgehog: painted('hedgehog', [['muzzle', 0xe8d4b0, 0x1d1d1d], ['saddle', 0x8a7a66, 0.05, 0.8, 0.6], ['flank', 0xe8d4b0, 0.02, 0.22]]),
  cow: painted('cow', [['muzzle', 0xf0b0b0, 0x7a4a4a], ['horns', 0xf0e6cc, 0.14], ['hooves', 0x3a2c24, 0.08]]),
  pig: painted('pig', [['muzzle', 0xf0a0a0, 0xb86a6a], ['flank', 0xf8c8c4, 0.04, 0.3], ['hooves', 0x6a4a44, 0.07]]),
  saola: painted('saola', [['muzzle', 0xf2eadc, 0x1d1d1d], ['cheeks', 0xf2eadc, 0.35], ['stripes', 0x3a2a1c, 1, 0.1], ['hooves', 0x2c2420, 0.08]]),
  komodo: painted('komodo', [['stripes', 0x4a4a42, 5, 0.09], ['flank', 0xc9c29a, 0.0, 0.3], ['muzzle', 0xb8b08a]]),
  gharial: painted('gharial', [['stripes', 0x4a5a30, 5, 0.08], ['flank', 0xd8d4a0, 0.0, 0.3], ['muzzle', 0xd8d4a0]]),
  okapi: painted('okapi', [['stripes', 0xf2ede0, 4, 0.06], ['muzzle', 0xe8dcc4, 0x1d1d1d], ['cheeks', 0xe8dcc4, 0.3], ['hooves', 0x2c2420, 0.07]]),
  elephant: s => {   // the old model has tusks only when big (s > 0.7): the small one gets the same pair, on the head's own frame
    const m = painted('elephant', [['hooves', 0xd8c8b8, 0.09], ['flank', 0xa9aab0, 0.0, 0.3]])(s);
    if (s <= 0.7) pairZ(0.34, z => { B(0.6, 0.16, 0.16, 0xf6f0dc, 1.2, -0.5, z, m.head); B(0.16, 0.34, 0.16, 0xf6f0dc, 1.46, -0.34, z, m.head); });
    return m;
  },
  camel: painted('camel', [['muzzle', 0xe8d4a8, 0x1d1d1d], ['hooves', 0x5a3c24, 0.08]]),
  leopard: painted('leopard', [['spots', 0x3a2a1c, 8, 0.1], ['muzzle', 0xf2e6c8, 0x1d1d1d], ['flank', 0xf2e6c8, 0.0, 0.28], ['tailtip', 0x3a2a1c]]),
  pygmy_hippo: painted('pygmy_hippo', [['muzzle', 0x8a8088, 0x1d1d1d], ['flank', 0xb8a0a0, 0.0, 0.3], ['hooves', 0x4a444a, 0.07]]),
  orangutan: painted('orangutan', [['cheeks', 0x3a2a24, 0.4], ['muzzle', 0xb87a50, 0x1d1d1d]]),
  pangolin: painted('pangolin', [['muzzle', 0xe0c8a0, 0x1d1d1d]]),
  tasmanian_devil: painted('tasmanian_devil', [['chest', 0xf4f2ec, 0.5, 0.5], ['muzzle', 0x4a3a34, 0xe0a0a0], ['flank', 0x55504c, 0.2, 0.2]]),
};

/** Species of species-wild.js (loaded on demand, after the swap in species-voxel.js): it calls this once its animals are defined. */
const WILD = {
  snub_nosed_monkey: [['cheeks', 0x6fb0c8, 0.5], ['muzzle', 0x6fb0c8, 0x1d1d1d], ['flank', 0xf2e0b0, 0.0, 0.3]],
  pygmy_loris: [['mask', 0x3a2a1c], ['muzzle', 0xf0e0c0, 0x1d1d1d], ['flank', 0xe8d4a8, 0.0, 0.3]],
  hirola: [['stripes', 0xf6f0e0, 2, 0.06], ['horns', 0x3a2c24, 0.26], ['muzzle', 0xf0e6d0, 0x1d1d1d], ['hooves', 0x2c2420, 0.07]],
  black_footed_ferret: [['mask', 0x2a2420], ['hooves', 0x2a2420, 0.08], ['tailtip', 0x2a2420], ['saddle', 0xd8b878, 0.1, 0.6, 0.5]],
};
export function paintWild() {
  for (const [id, recipe] of Object.entries(WILD)) { const d = Registry.animals.get(id); if (d && !d._v5) { d.model = paint(d.model, recipe); d._v5 = true; } }
}
