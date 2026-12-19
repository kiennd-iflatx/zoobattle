/** The loser's face, for a while: the bandage and the black eye of the duel's ending, on a person of the world. */
import * as THREE from 'three';
import { B } from '../../engine/kit.js';

/** A bandage round the head and a black eye. @returns what was put on */
export function beaten(o) {
  const A = o.m.anchors || {}, top = (A.headFront && A.headFront[1]) || 1.8, fx = (A.headFront && A.headFront[0]) || 0.27, g = new THREE.Group();
  const w = fx * 2 + 0.1, y = top - 0.24;
  B(w, 0.13, w, 0xf4efe2, 0, y, 0, g);
  B(0.06, 0.17, 0.3, 0xfffaf0, fx + 0.04, y - 0.01, 0.1, g); B(0.07, 0.05, 0.14, 0xd8483c, fx + 0.045, y + 0.05, 0.1, g); B(0.07, 0.14, 0.05, 0xd8483c, fx + 0.045, y + 0.005, 0.1, g);
  B(0.04, 0.13, 0.15, 0x5a4470, fx + 0.03, top - 0.49, -0.13, g);
  B(0.05, 0.1, 0.13, 0xf0c27a, fx + 0.035, top - 0.62, 0.16, g);
  o.m.g.add(g);
  return g;
}

let off = null;
/** @param {{ g: import('three').Group }} who @param {number} seconds */
export function bruise(who, seconds) {
  if (off) off();
  const g = beaten({ m: who }), timer = setTimeout(() => off && off(), seconds * 1000);
  off = () => { clearTimeout(timer); if (g.parent) g.parent.remove(g); off = null; };
}
