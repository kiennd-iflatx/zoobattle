/**
 * The wooden "CHUỒNG LINH THÚ" sign at the pen's gate (homestead piece `zoo_sign`, drawn by homestead/areas.js) carries the pen's one in-world cue,
 * seen by its owner only: a small gold plaque with an up-chevron on its top corner while the next level is within the purse, a small gold star at
 * the top level. While the plaque is up a thin gold frame round the board blinks softly (one material's colour, 1.2 s; steady on Thấp and with reduced motion; nothing moves, so it looks the same from any angle).
 *   penSign(h, y) → { group, set(state: 'up' | 'max' | null), tick(now, blinkOn), dispose() }
 */
import * as THREE from 'three';
import { G, kit } from '../../engine/kit.js';

const BOARD = { w: 1.9, h: 0.75, y: 1.45, front: 0.05 }; // (homestead/areas.js sign: the board's centre height and size, its front face from the piece's z)
const gold = () => kit.customMat('penSignGold', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.4 }));
const GLOW_LO = new THREE.Color(0x8a6414), GLOW_HI = new THREE.Color(0xffd23f);
const dark = () => kit.mat(0x6b3f22);

export function penSign(h, y) {
  const piece = h.data.pieces.find(p => p.id === 'zoo_sign');
  const group = new THREE.Group(); group.name = 'penSign';
  if (!piece) return { group, set() {}, tick() {}, dispose() {} };
  group.position.set(h.origin.x + piece.x, y, h.origin.z + piece.z);
  const mesh = (geo, mat, x, yy, z, p = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); m.castShadow = false; p.add(m); return m; };
  const cx = BOARD.w / 2 - 0.02, cy = BOARD.y + BOARD.h / 2 + 0.02, cz = BOARD.front + 0.04;
  // the chevron plaque: a gold square in a dark frame, a dark up-chevron on it
  const up = new THREE.Group(); up.position.set(cx, cy, cz); group.add(up);
  mesh(G.box(0.42, 0.42, 0.04), dark(), 0, 0, 0, up);
  mesh(G.box(0.34, 0.34, 0.05), gold(), 0, 0, 0.01, up);
  for (const s of [-1, 1]) { const m = mesh(G.box(0.22, 0.06, 0.04), dark(), s * 0.075, 0.015, 0.045, up); m.rotation.z = -s * 0.78; }
  // the star: three gold bars crossing (a six-point star), in the same frame
  const star = new THREE.Group(); star.position.set(cx, cy, cz); group.add(star);
  mesh(G.box(0.4, 0.4, 0.035), dark(), 0, 0, 0, star).rotation.z = Math.PI / 4;
  for (let i = 0; i < 3; i++) { const m = mesh(G.box(0.34, 0.085, 0.05), gold(), 0, 0, 0.012, star); m.rotation.z = i * Math.PI / 3; }
  // the glowing frame: four thin gold bars round the board's front edge, one material; only its colour blinks (nothing moves: the same from any camera angle)
  const frame = new THREE.Group(); group.add(frame);
  const glow = new THREE.MeshBasicMaterial({ color: GLOW_HI.clone() });
  const hw = BOARD.w / 2 + 0.03, hh = BOARD.h / 2 + 0.03, fz = BOARD.front + 0.015;
  for (const [w, hgt, x, yy] of [[hw * 2, 0.05, 0, hh], [hw * 2, 0.05, 0, -hh], [0.05, hh * 2, -hw, 0], [0.05, hh * 2, hw, 0]]) mesh(G.box(w, hgt, 0.03), glow, x, BOARD.y + yy, fz, frame);
  let state = null;
  const apply = () => { up.visible = state === 'up'; star.visible = state === 'max'; frame.visible = state === 'up'; group.visible = !!state; };
  apply();
  return {
    group,
    set(s) { if (s !== state) { state = s; apply(); } },
    /** Every frame: the frame blinks between dim and bright gold on a 1.2 s cycle (only when `blinkOn`, i.e. 'up' on a quality above Thấp, motion allowed; else steady gold). */
    tick(now, blinkOn) {
      if (state !== 'up') return;
      const k = blinkOn ? 0.5 + 0.5 * Math.sin(now / 1200 * Math.PI * 2) : 1;
      glow.color.copy(GLOW_LO).lerp(GLOW_HI, k);
    },
    dispose() { glow.dispose(); group.removeFromParent(); }, // (the kit's shared materials and geometries stay)
  };
}
