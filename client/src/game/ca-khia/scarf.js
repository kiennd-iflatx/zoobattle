/**
 * The side marks of the beasts in a Cà khịa fight: a scarf round the neck in the side's colour (a band behind the head and a tail
 * swaying at its side), a flat ring on the ground under the feet in the same colour, and a small "+" over a helper's head. Only
 * the beasts the show hands over wear them, and only while they are in the fight (nothing is ever added to a beast's model).
 * Three InstancedMesh for all of them (the pieces: unit boxes with the side's colour each; the rings and their dark outline), matrices written each frame from the
 * beast's own position, rotation and scale, so the scarf follows every blow, hop and tumble. A beast's head is measured once
 * (./bandage.js measure: its body at rest).
 *   createMarks(root) → { update(list, time), clear(), dispose(), count }   list = [{ a, color, helper }]
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { LOOK } from '../brawl-fx/look.js';
import { measure } from './bandage.js';

const MAX = 64, PER = 5;
const RING_LIFT = 0.12, RING_IN = LOOK.ring.in, OUT_LIFT = 0.1;
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _d = new THREE.Color(), _o = new THREE.Color(LOOK.ring.outline), _w = new THREE.Color(0xffffff);

export function createMarks(root) {
  const pieces = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kit.toonMat({ color: 0xffffff }), MAX * PER);
  const ringGeo = new THREE.RingGeometry(RING_IN, 1, 16); ringGeo.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), MAX);
  const outGeo = new THREE.RingGeometry(1, 1 + LOOK.ring.out, 16); outGeo.rotateX(-Math.PI / 2);
  const outline = new THREE.InstancedMesh(outGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: LOOK.ring.outlineOpacity, depthWrite: false, side: THREE.DoubleSide }), MAX);
  outline.renderOrder = -1; // (under the fill)
  for (const m of [pieces, rings, outline]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); }
  pieces.setColorAt(0, _c.set(0xffffff)); rings.setColorAt(0, _c.set(0xffffff)); outline.setColorAt(0, _c.set(0xffffff)); // (the colour buffers exist from the start)
  const known = new WeakMap();

  function update(list, time) {
    let n = 0, b = 0;
    for (const { a, color, helper } of list) {
      if (n >= MAX || !a || !a.g || !a.g.parent || !a.g.visible) continue;
      let k = known.get(a);
      if (!k) { k = measure(a); k.y0 = a.g.position.y; known.set(a, k); }
      const g = a.g, hs = k.size, hc = k.head;
      _q.setFromEuler(g.rotation);
      _m.compose(g.position, _q, g.scale);
      _c.set(color); _d.copy(_c).multiplyScalar(0.8);
      // the scarf: a band round the neck (the back of the head, low) and a tail hanging at its side, swaying
      const bx = hc.x - hs.x * 0.28, by = hc.y - hs.y * 0.28, bh = Math.max(0.14, hs.y * 0.5), bw = Math.max(0.16, hs.z * 1.35);
      _l.compose(_p.set(bx, by, hc.z), _qe.identity(), _s.set(Math.max(0.14, hs.x * 0.5), bh, bw));
      pieces.setMatrixAt(b, _l.premultiply(_m)); pieces.setColorAt(b++, _c);
      const th = Math.max(0.24, hs.y * 1.1), tw = Math.max(0.1, hs.x * 0.2), ang = -(0.3 + Math.sin(time * 6 + k.ph) * 0.22);
      _l.compose(_p.set(bx + Math.sin(ang) * th * 0.5 - tw * 0.2, by + bh * 0.2 - Math.cos(ang) * th * 0.5, hc.z + bw * 0.5 + tw * 0.2), _qe.setFromEuler(_e.set(0, 0, ang)), _s.set(tw, th, tw * 0.8));
      pieces.setMatrixAt(b, _l.premultiply(_m)); pieces.setColorAt(b++, _d);
      // a helper: a small "+" bobbing over the head (three bars, so it reads from every side)
      if (helper) {
        const arm = Math.max(0.2, hs.y * 0.55), th2 = arm * 0.3, py = hc.y + hs.y * 0.5 + arm * 0.9 + Math.sin(time * 4 + k.ph) * arm * 0.12;
        _c.set(LOOK.team.plus);
        for (let j = 0; j < 3; j++) {
          _l.compose(_p.set(hc.x, py, hc.z), _qe.identity(), _s.set(j === 0 ? arm : th2, j === 1 ? arm : th2, j === 2 ? arm : th2));
          pieces.setMatrixAt(b, _l.premultiply(_m)); pieces.setColorAt(b++, _c);
        }
      }
      // the ring on the ground under it: round the body's length, following only where it stands
      const len = (k.front - k.back) * g.scale.x, wid = k.half * 2 * g.scale.z, r = Math.max(0.5, Math.hypot(len, wid) * 0.5 * 1.1);
      _l.compose(_p.set(g.position.x, Math.min(g.position.y, k.y0) + RING_LIFT, g.position.z), _qe.identity(), _s.set(r, 1, r));
      outline.setMatrixAt(n, _l.setPosition(g.position.x, Math.min(g.position.y, k.y0) + OUT_LIFT, g.position.z)); outline.setColorAt(n, _o);
      _l.setPosition(g.position.x, Math.min(g.position.y, k.y0) + RING_LIFT, g.position.z);
      rings.setMatrixAt(n, _l);
      // the fill: the side's colour lightened; my side's pulses slowly
      _c.set(color).lerp(_w, LOOK.ring.lighten);
      if (color === LOOK.team.mine) _c.multiplyScalar(LOOK.ring.pulseLow + (1 - LOOK.ring.pulseLow) * (0.5 + 0.5 * Math.sin(time * Math.PI * 2 / LOOK.ring.pulseSec)));
      rings.setColorAt(n++, _c);
    }
    pieces.count = b; rings.count = n; outline.count = n;
    pieces.instanceMatrix.needsUpdate = true; rings.instanceMatrix.needsUpdate = true; outline.instanceMatrix.needsUpdate = true;
    if (outline.instanceColor) outline.instanceColor.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }
  function clear() { pieces.count = 0; rings.count = 0; outline.count = 0; }
  function dispose() {
    for (const m of [pieces, rings, outline]) { m.removeFromParent(); m.dispose(); }
    pieces.geometry.dispose(); ringGeo.dispose(); rings.material.dispose(); outGeo.dispose(); outline.material.dispose(); pieces.material.dispose();
  }
  return { update, clear, dispose, get count() { return rings.count; } };
}
