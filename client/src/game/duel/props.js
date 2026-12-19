/** The duel's few props, boxes merged into one mesh each: peel, bee, bell, carrot, spyglass, drum, rock, bucket; the earned tricks': slipper, teddy, thief, rice cooker, mirror, top hat. */
import * as THREE from 'three';
import { B, G, add, grp, mergeParts } from '../../engine/kit.js';

/** A box by its middle (B's stands on its y). */
const M = (w, h, d, c, x, y, z, g) => B(w, h, d, c, x, y - h / 2, z, g);
const MAKE = {
  banana(g) { B(0.16, 0.12, 0.16, 0xf2c62e, 0, 0.12, 0, g); B(0.07, 0.08, 0.07, 0x7a5a1c, 0, 0.24, 0, g); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { B(x ? 0.26 : 0.12, 0.05, z ? 0.26 : 0.12, 0xf7d84a, x * 0.17, 0.1, z * 0.17, g); B(x ? 0.12 : 0.12, 0.05, 0.12, 0xfdf0b0, x * 0.31, 0.02, z * 0.31, g); } },
  bee(g) { B(0.16, 0.12, 0.12, 0xf7c62a, 0, 0, 0, g); B(0.05, 0.125, 0.125, 0x2a2018, 0.02, 0, 0, g); B(0.05, 0.125, 0.125, 0x2a2018, -0.07, 0, 0, g); B(0.06, 0.02, 0.2, 0xdfeef7, 0.01, 0.12, 0, g); B(0.05, 0.03, 0.03, 0x2a2018, -0.12, 0.04, 0, g); },
  bell(g) { B(0.2, 0.1, 0.2, 0xb8860b, 0, 0.56, 0, g); B(0.36, 0.16, 0.36, 0xf2b92e, 0, 0.42, 0, g); B(0.48, 0.2, 0.48, 0xffcf45, 0, 0.22, 0, g); B(0.64, 0.1, 0.64, 0xd9a021, 0, 0.12, 0, g); B(0.16, 0.14, 0.16, 0x6b3f22, 0, 0, 0, g); },
  carrot(g) { for (let i = 0; i < 5; i++) B(0.14, 0.34 - i * 0.055, 0.34 - i * 0.055, 0xf0822a, -0.2 + i * 0.14, 0.03 * i, 0, g); for (const z of [-0.08, 0.02, 0.1]) B(0.26, 0.08, 0.08, 0x5fa836, -0.38, 0.12, z, g); },
  spyglass(g) { for (const [r, w, c, x] of [[0.15, 0.42, 0x8a5530, 0.2], [0.12, 0.34, 0xd9a85a, -0.16], [0.095, 0.26, 0x8a5530, -0.44], [0.18, 0.07, 0xffcf45, 0.42], [0.14, 0.06, 0xffcf45, -0.01], [0.115, 0.06, 0xffcf45, -0.3], [0.14, 0.02, 0xbfe6f6, 0.47]]) add(G.cyl(r, r, w, 10), c, x, 0, 0, g).rotation.z = Math.PI / 2; },
  drum(g) { add(G.cyl(0.36, 0.36, 0.4, 10), 0xc8322f, 0, 0.22, 0, g); add(G.cyl(0.4, 0.4, 0.07, 10), 0x6b3f22, 0, 0.04, 0, g); add(G.cyl(0.4, 0.4, 0.07, 10), 0x6b3f22, 0, 0.42, 0, g); add(G.cyl(0.35, 0.35, 0.04, 10), 0xf7e6c0, 0, 0.46, 0, g); },
  egg(g) { B(0.2, 0.1, 0.2, 0xfff6dd, 0, 0.04, 0, g); B(0.26, 0.16, 0.26, 0xfffaf0, 0, 0.15, 0, g); B(0.18, 0.1, 0.18, 0xfffdf6, 0, 0.27, 0, g); },
  rock(g) { add(G.dodeca(0.55), 0x938c7c, 0, 0.5, 0, g); add(G.dodeca(0.3), 0x817a6b, 0.35, 0.35, 0.2, g); B(0.3, 0.06, 0.3, 0x5fa836, 0, 1.0, 0, g); },
  bucket(g) { B(0.6, 0.5, 0.6, 0x8a5530, 0, 0, 0, g); B(0.66, 0.08, 0.66, 0x6b3f22, 0, 0.1, 0, g); B(0.66, 0.08, 0.66, 0x6b3f22, 0, 0.36, 0, g); B(0.5, 0.04, 0.5, 0x4fa9df, 0, 0.49, 0, g); },
  slipper(g) { for (const [w, y, c] of [[1, 0.03, 0x1f5fae], [1.04, 0.085, 0x3f8fe0]]) { M(0.26 * w, 0.06, 0.4, c, 0, y, 0.06, g); M(0.22 * w, 0.06, 0.2, c, 0, y, -0.2, g); M(0.2 * w, 0.06, 0.1, c, 0, y, 0.3, g); } for (const x of [-1, 1]) { const b = M(0.05, 0.05, 0.3, 0x1f4f96, x * 0.07, 0.17, 0.06, g); b.rotation.y = x * 0.5; } M(0.05, 0.1, 0.05, 0x1f4f96, 0, 0.14, 0.2, g); },
  plush(g) { const F = 0xc79a62, L = 0xe8c998, D = 0x3a2a1a; M(0.44, 0.4, 0.34, F, 0, 0.24, 0, g); M(0.28, 0.26, 0.04, L, 0, 0.24, 0.17, g); M(0.42, 0.36, 0.36, F, 0, 0.62, 0.02, g); M(0.2, 0.14, 0.06, L, 0, 0.56, 0.21, g); M(0.08, 0.06, 0.04, D, 0, 0.6, 0.25, g); for (const x of [-1, 1]) { M(0.15, 0.15, 0.1, F, x * 0.2, 0.84, 0, g); M(0.08, 0.08, 0.04, D, x * 0.11, 0.68, 0.21, g); M(0.18, 0.14, 0.3, F, x * 0.2, 0.08, 0.2, g); M(0.22, 0.14, 0.14, F, x * 0.32, 0.36, 0.06, g); } M(0.02, 0.3, 0.02, D, 0, 0.24, 0.195, g); for (const y of [0.16, 0.24, 0.32]) M(0.1, 0.02, 0.02, D, 0, y, 0.2, g); },
  thief(g) { const O = 0xe07a2a, N = 0x26304a; M(0.44, 0.3, 0.28, N, 0, 0.3, 0, g); for (const [x, z] of [[-0.14, 0.09], [0.14, -0.09]]) M(0.1, 0.2, 0.1, N, x, 0.1, z, g); M(0.34, 0.3, 0.32, N, 0.2, 0.58, 0, g); M(0.05, 0.1, 0.28, O, 0.375, 0.6, 0, g); for (const z of [-0.08, 0.08]) { M(0.02, 0.06, 0.05, 0xfff6dd, 0.41, 0.61, z, g); M(0.14, 0.16, 0.08, O, 0.16, 0.8, z * 1.3, g); } M(0.14, 0.05, 0.05, 0xc8322f, -0.02, 0.62, 0.12, g); const tail = M(0.34, 0.14, 0.14, O, -0.36, 0.42, 0, g); tail.rotation.z = -0.5; M(0.12, 0.12, 0.12, 0xfff6dd, -0.54, 0.53, 0, g); M(0.24, 0.14, 0.26, 0x9a6b34, 0.4, 0.28, 0, g); for (const z of [-0.07, 0.07]) M(0.1, 0.12, 0.09, 0xfffaf0, 0.4, 0.4, z, g); },
  ricecooker(g) { add(G.cyl(0.36, 0.33, 0.4, 12), 0xf4efe4, 0, 0.22, 0, g); add(G.cyl(0.39, 0.39, 0.06, 12), 0x9aa0a6, 0, 0.43, 0, g); add(G.cyl(0.22, 0.37, 0.12, 12), 0xd7dbe0, 0, 0.51, 0, g); M(0.14, 0.07, 0.14, 0x3a3f46, 0, 0.6, 0, g); M(0.18, 0.2, 0.06, 0x3a3f46, 0, 0.18, 0.34, g); M(0.1, 0.06, 0.03, 0xe8402c, 0, 0.14, 0.38, g); for (const x of [-1, 1]) M(0.12, 0.08, 0.14, 0x3a3f46, x * 0.4, 0.34, 0, g); },
  mirror(g) { const O = 0xf2b92e, K = 0xb8860b; M(0.5, 0.1, 0.3, K, 0, 0.05, 0, g); M(0.14, 0.2, 0.12, O, 0, 0.16, 0, g); M(0.86, 1.1, 0.1, O, 0, 0.82, 0, g); M(0.66, 1.24, 0.08, O, 0, 0.82, 0, g); M(0.68, 0.94, 0.04, 0xbfe6f6, 0, 0.82, 0.05, g); for (const [x, y] of [[-0.14, 0.98], [0.02, 0.82], [0.16, 0.68]]) { const b = M(0.06, 0.34, 0.02, 0xf2fbff, x, y, 0.075, g); b.rotation.z = -0.7; } M(0.2, 0.16, 0.12, K, 0, 1.48, 0, g); M(0.1, 0.1, 0.14, 0xe8402c, 0, 1.48, 0, g); },
  tophat(g) { add(G.cyl(0.62, 0.62, 0.06, 14), 0x23202b, 0, 0.03, 0, g); add(G.cyl(0.44, 0.38, 0.66, 14), 0x2c2836, 0, 0.36, 0, g); add(G.cyl(0.4, 0.4, 0.14, 14), 0x7a3fb0, 0, 0.13, 0, g); add(G.cyl(0.445, 0.445, 0.03, 14), 0x3a3546, 0, 0.69, 0, g); },
};

export const KINDS = Object.keys(MAKE).filter(k => k !== 'bee' && k !== 'egg');
export const isProp = kind => !!MAKE[kind];
const shelf = new Map(); // kind → [prop] put by for the next time (building one takes a moment an old tablet shows)
const made = new Set();

/** A prop's group (one mesh in it); `free()` it when done. */
export function prop(kind, scene) {
  const by = shelf.get(kind) || [];
  shelf.set(kind, by);
  let g = by.pop();
  if (!g) {
    g = grp(0, 0, 0, 0, 1, null);
    MAKE[kind](g);
    const merged = g.mesh = mergeParts(g, null);
    g.free = () => { if (!g.parent) return; g.parent.remove(g); by.push(g); };
    g.drop = () => { if (merged) merged.geometry.dispose(); };
    made.add(g);
  }
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1);
  scene.add(g);
  return g;
}
/** Everything out goes back to the shelf (a match cut short). */
export function putAway() { for (const x of made) x.free(); }
/** Everything on the shelf goes (the screen is closed). */
export function freeProps() { for (const x of made) x.drop(); made.clear(); shelf.clear(); }

/** Bees: one instanced swarm. */
export function swarm(n, scene) {
  const by = shelf.get('swarm') || [];
  shelf.set('swarm', by);
  const s = by.pop() || makeSwarm(n, by);
  scene.add(s.mesh);
  return s;
}
function makeSwarm(n, by) {
  const one = new THREE.Group();
  MAKE.bee(one);
  const m = mergeParts(one, null), im = new THREE.InstancedMesh(m.geometry, m.material, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  im.frustumCulled = false;
  const me = {
    mesh: im,
    /** Round (x, y, z), `spread` m wide, at time t. */
    place(x, y, z, spread, t, size = 1) {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + t * (5 + i % 3), r = spread * (0.5 + 0.5 * Math.sin(i * 1.7 + t * 3));
        p.set(x + Math.cos(a) * r, y + Math.sin(t * 7 + i) * 0.18 + (i % 3) * 0.12, z + Math.sin(a) * r);
        M.compose(p, q.setFromAxisAngle(up, -a - Math.PI / 2), s.setScalar(size));
        im.setMatrixAt(i, M);
      }
      im.instanceMatrix.needsUpdate = true;
    },
    free() { if (!im.parent) return; im.parent.remove(im); by.push(me); },
    drop() { im.dispose(); m.geometry.dispose(); },
  };
  made.add(me);
  return me;
}
