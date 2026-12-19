/**
 * The comedy library's props (art style §1): blocky toon models from kit.js only, built when a gag
 * starts and taken away when it ends (shared kit geometry and colour materials are cached, so taking a
 * prop away is only removing it; the few own materials are marked userData.own and freed by dropProp).
 * Props face +x like every model; a person's parts go on the person in its own frame (body-shapes anchors).
 */
import 'three';
import { kit, B, grp, add, G } from '../../engine/kit.js';
import { C } from '../config.js';

export const COL = {
  WOOD: C.WOOD, WOOD_D: C.WOOD_D, METAL: C.METAL, SUN: 0xffd23f, SUN_D: 0xc7950f, ROOF: C.ROOF, RED: 0xd8483c,
  LEAF: C.LEAF, LEAF2: C.LEAF2, CREAM: 0xf6f1e4, INK: 0x33261a, ROPE: 0xd9b77a, ROPE_D: 0xb08a4f,
  TOMATO: 0xd8483c, TOMATO_D: 0xa8302a, BANANA: 0xffd23f, BANANA_D: 0xe39a1c, PINK: 0xe86e8f, BLUE: 0x6f8fd8, ORANGE: 0xff8a3d,
};

/** Remove a prop (or a list of them) and free its own materials. */
export function dropProp(p) {
  if (!p) return;
  if (Array.isArray(p)) { p.forEach(dropProp); return; }
  if (p.parent) p.parent.remove(p);
  p.traverse(o => { if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); });
}

/** A ring of `n` boxes (a polygon hoop) of radius r at height y: cages, nets, trampolines, fan guards. */
export function hoop(parent, r, y, n, thick, color, h = thick) {
  const g = grp(0, y, 0, 0, 1, parent);
  const len = 2 * r * Math.tan(Math.PI / n) + thick * 0.5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const m = B(thick, h, len, color, Math.cos(a) * r, -h / 2, -Math.sin(a) * r, g);
    m.rotation.y = a;
  }
  return g;
}

/* ── Lồng Phạt: a giant bird cage ─────────────────────────────── */
export function cage(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  add(G.cyl(1.12, 1.18, 0.16, 12), COL.WOOD_D, 0, 0.08, 0, g);           // base
  add(G.cyl(1.0, 1.06, 0.06, 12), COL.WOOD, 0, 0.19, 0, g);
  const n = 14, r = 0.98;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0) continue;          // the door's gap (front, +x)
    B(0.05, 2.15, 0.05, COL.SUN_D, Math.cos(a) * r, 0.2, -Math.sin(a) * r, g);
  }
  hoop(g, r, 1.15, 14, 0.06, COL.SUN_D);
  hoop(g, r, 2.38, 14, 0.09, COL.SUN_D);
  // an open dome of bent bars (so the high game camera still sees in), a little roof cap and a knob
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, arm = grp(Math.cos(a) * r * 0.98, 2.38, -Math.sin(a) * r * 0.98, a, 1, g);
    const piv = grp(0, 0, 0, 0, 1, arm); piv.rotation.z = 0.98;       // bent in towards the top
    B(0.05, 1.05, 0.05, COL.SUN_D, 0, 0, 0, piv);
  }
  add(G.cyl(0.24, 0.3, 0.12, 8), COL.ROOF, 0, 2.98, 0, g);
  add(G.ico(0.11), COL.SUN_D, 0, 3.12, 0, g);
  hoop(grp(0, 3.3, 0, 0, 1, g), 0.13, 0, 8, 0.04, COL.METAL).rotation.x = Math.PI / 2; // hook ring
  // the door, swung open a little (a pivot on its left side)
  const door = grp(r * Math.cos(0.2), 0.2, -r * Math.sin(0.2), 0, 1, g);
  for (let i = 0; i < 3; i++) B(0.04, 2.1, 0.04, COL.SUN_D, 0.0, 0, 0.12 + i * 0.13, door);
  B(0.05, 0.05, 0.42, COL.SUN_D, 0, 1.0, 0.25, door); B(0.05, 0.05, 0.42, COL.SUN_D, 0, 2.08, 0.25, door);
  B(0.08, 0.16, 0.14, COL.METAL, 0.04, 0.95, 0.42, door);                   // padlock
  door.rotation.y = 0;
  return { g, door, roofY: 3.04 };
}

/** A wooden sign with words (TRỘM GÀ), its face towards +x. */
export function sign(parent, text, { w = 1.3, h = 0.5, post = 0, fg = '#a8302a' } = {}) {
  const g = grp(0, 0, 0, 0, 1, parent);
  if (post) B(0.1, post, 0.1, COL.WOOD_D, -0.04, 0, 0, g);
  const board = B(w, h, 0.07, kit.signMats(text, { w: 256, h: Math.round(256 * h / w), size: 60, fg }), 0, post, 0, g);
  board.rotation.y = Math.PI / 2;                                           // signMats writes on +z; turn to +x
  return g;
}

/* ── Clothes put on a person for a punishment ─────────────────── */
const stripes = () => kit.patternMat('comedy-prison', 16, 16, (c, w, h) => {
  for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#33261a' : '#f6f1e4'; c.fillRect(0, i * 4, w, 4); }
});

/* ── Post, broom, leaves, feather, banana leaf ────────────────── */
export function post(parent, h = 2.3) {
  const g = grp(0, 0, 0, 0, 1, parent);
  add(G.cyl(0.13, 0.15, h, 8), COL.WOOD, 0, h / 2, 0, g);
  add(G.cone(0.16, 0.22, 8), COL.WOOD_D, 0, h + 0.11, 0, g);
  add(G.cyl(0.4, 0.45, 0.1, 8), COL.WOOD_D, 0, 0.05, 0, g);
  return g;
}
/** A broom twice a person's size, held at `grip` (its origin); the bristles point along -y. */
export function broom(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  B(0.08, 3.0, 0.08, COL.WOOD, 0, -2.2, 0, g);                              // handle: 0.8 m above the grip, 2.2 below
  B(0.14, 0.12, 0.6, COL.RED, 0, -2.3, 0, g);                               // band
  const head = grp(0, -2.3, 0, 0, 1, g);
  B(0.34, 0.6, 1.1, COL.SUN_D, 0, -0.6, 0, head);                           // bristles
  B(0.36, 0.12, 1.14, COL.BANANA_D, 0, -0.3, 0, head);
  [-0.4, -0.15, 0.12, 0.38].forEach(z => B(0.08, 0.18, 0.08, 0xb5834f, 0, -0.78, z, head));
  return { g, head };
}
export function feather(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  B(0.8, 0.03, 0.03, COL.CREAM, 0.4, 0, 0, g);
  B(0.62, 0.04, 0.24, COL.PINK, 0.48, 0, 0, g);
  B(0.36, 0.045, 0.16, 0xf2b7c6, 0.66, 0, 0.05, g);
  B(0.14, 0.05, 0.1, COL.SUN, 0.84, 0, -0.02, g);
  return g;
}
export function tomato(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  add(G.ico(0.13), COL.TOMATO, 0, 0, 0, g).scale.y = 0.85;
  B(0.12, 0.03, 0.04, COL.LEAF2, 0, 0.1, 0, g); B(0.04, 0.03, 0.12, COL.LEAF2, 0, 0.1, 0, g);
  return g;
}

/* ── Hats, bananas ────────────────────────────────────────────── */
export function hat(parent, color = 0xd9a85a) {
  const g = grp(0, 0, 0, 0, 1, parent);
  add(G.cyl(0.42, 0.44, 0.05, 10), color, 0, 0.02, 0, g);
  add(G.cyl(0.24, 0.27, 0.24, 10), color, 0, 0.16, 0, g);
  add(G.cyl(0.275, 0.275, 0.07, 10), COL.ROOF, 0, 0.08, 0, g);
  return g;
}
export function banana(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  B(0.07, 0.16, 0.07, COL.BANANA, 0, 0, 0, g).rotation.z = 0.35;
  B(0.07, 0.16, 0.07, COL.BANANA, -0.02, 0.13, 0, g);
  B(0.07, 0.14, 0.07, COL.BANANA, 0.03, 0.26, 0, g).rotation.z = -0.4;
  B(0.04, 0.05, 0.04, COL.INK, 0.07, 0.38, 0, g);
  return g;
}
/** A banana peel thrown (three floppy flaps round a little stem). */
export function peel(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, f = grp(0, 0.05, 0, a, 1, g);
    B(0.2, 0.025, 0.08, COL.BANANA, 0.1, 0, 0, f).rotation.z = -0.5;
  }
  B(0.05, 0.08, 0.05, COL.BANANA_D, 0, 0.04, 0, g);
  return g;
}
export function trampoline(parent) {
  const g = grp(0, 0, 0, 0, 1, parent);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B(0.08, 0.42, 0.08, COL.INK, Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05, g); }
  hoop(g, 1.08, 0.5, 16, 0.12, COL.BLUE);
  hoop(g, 1.1, 0.5, 16, 0.04, COL.SUN, 0.14);
  const mat = grp(0, 0.4, 0, 0, 1, g);
  add(G.cyl(0.9, 0.9, 0.04, 16), COL.INK, 0, 0, 0, mat);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; B(0.2, 0.03, 0.04, COL.METAL, Math.cos(a) * 0.97, 0.02, -Math.sin(a) * 0.97, mat).rotation.y = a; }
  return { g, mat };
}
