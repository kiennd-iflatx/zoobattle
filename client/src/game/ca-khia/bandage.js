/**
 * The bandage look of a beaten squad (luat §4): a white wrap round the head with its knot, a crossed plaster on one cheek, one
 * swollen eye, a crutch at its side, little stars circling over its head, a limp while it walks; a "poof" when it comes off.
 * Two InstancedMesh for every bandaged beast on screen together (the head pieces: one merged geometry in vertex colours; the crutch
 * and the stars: unit boxes with a colour each), their matrices written each frame from the beast's own position, heading and
 * scale (nothing is added to a beast's model, nothing per beast is drawn alone). Each beast's head is measured once (its body at
 * rest: the box of `a.head`, else the front top of the body).
 *   createBandages(root) → { update(list, dt, time), poof(a), clear(), dispose() }   list = the bandaged beasts (models) now
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, vertexColorMat } from '../../engine/kit.js';
import { fxPuffs } from '../fx.js';

const MAX = 64, STARS = 3, PER = 3 + STARS;
const BAND = 0xfbf7ee, KNOT = 0xe4dccb, PLASTER = 0xe8b07a, PLASTER_D = 0xc98a52, BRUISE = 0x9a6bd6, WOOD = 0x8a5a2b, PAD = 0xe4dccb, STAR = 0xffe14a;
const LIMP = { k: 0.09, rate: 9 };
/** The head's share of the body it may take (a head part bigger than this, or none: the front top of the body is the head). */
const HEAD_MAX = { h: 0.62, len: 0.55 }, HEAD_FALLBACK = { h: 0.36, len: 0.3 };

/** The head pieces in a unit head (a 1 m cube round the origin, the beast facing +x): one geometry, colours in its vertices.
 *  Thin: a narrow wrap round the brow (the head shows above and below it), one strip over the crown, a small knot behind,
 *  a crossed plaster on one cheek, a bruise by the other eye. */
function headGeometry() {
  const parts = [];
  const part = (c, w, h, d, x, y, z, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const R = 0.52, T = 0.06, H = 0.17, Y = 0.2; // the wrap: half width, thickness, height, its height on the head
  part(BAND, T, H, 2 * R + T, R, Y, 0); part(BAND, T, H, 2 * R + T, -R, Y, 0);
  part(BAND, 2 * R + T, H, T, 0, Y, R); part(BAND, 2 * R + T, H, T, 0, Y, -R);
  part(BAND, 0.16, 0.05, 2 * R, 0.05, 0.52, 0); // over the crown
  part(KNOT, 0.1, 0.12, 0.1, -R - 0.06, Y + 0.04, 0.22); part(KNOT, 0.06, 0.18, 0.05, -R - 0.08, Y - 0.1, 0.27); // the knot and its loose end
  part(PLASTER, 0.05, 0.3, 0.04, 0.2, -0.14, R + 0.02, 0.75); part(PLASTER, 0.05, 0.3, 0.04, 0.2, -0.14, R + 0.02, -0.75); // the crossed plaster
  part(PLASTER_D, 0.06, 0.06, 0.05, 0.2, -0.14, R + 0.03);
  part(BRUISE, 0.18, 0.14, 0.05, 0.36, 0.0, -R - 0.02); // the swollen eye
  return BufferGeometryUtils.mergeGeometries(parts);
}

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _box = new THREE.Box3(), _one = new THREE.Box3(), _sz = new THREE.Vector3(), _hz = new THREE.Vector3();

/** The box of what is drawn of `o` (its meshes only: no aura, no effect hung on it, no skin), in world space. */
function bodyBox(o, out) {
  out.makeEmpty();
  o.traverse(n => {
    if (!n.isMesh || n.isSkinnedMesh || n.isInstancedMesh || (n.userData && n.userData.fx) || !n.geometry) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    _one.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld);
    out.union(_one);
  });
  return out;
}

/** The beast at rest (no position, heading or scale): its body's and head's boxes, in its own unscaled frame. A Linh Thú's
 *  body is its voxel body (its aura is left out: it once made the head as big as the whole beast). */
function measure(a) {
  const g = a.g, pos = g.position.clone(), rot = g.rotation.clone(), sc = g.scale.clone();
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1); g.updateMatrixWorld(true); // (its own frame: the parts' world matrices from the model at rest)
  const body = bodyBox((a.spirit && a.spirit.body) || g, new THREE.Box3()).clone();
  let head = a.head ? bodyBox(a.head, new THREE.Box3()).clone() : null;
  g.position.copy(pos); g.rotation.copy(rot); g.scale.copy(sc); g.updateMatrixWorld(true);
  if (body.isEmpty()) body.set(new THREE.Vector3(-0.5, 0, -0.4), new THREE.Vector3(0.5, 0.9, 0.4));
  body.getSize(_sz);
  if (head && !head.isEmpty()) { head.getSize(_hz); if (_hz.y > _sz.y * HEAD_MAX.h || _hz.x > _sz.x * HEAD_MAX.len) head = null; } else head = null;
  if (!head) { // (no head part, or one as big as the body: the front top of the body)
    const hs = Math.max(0.12, Math.min(_sz.y * HEAD_FALLBACK.h, _sz.x * HEAD_FALLBACK.len, _sz.z));
    head = new THREE.Box3(new THREE.Vector3(body.max.x - hs, body.max.y - hs, -hs / 2), new THREE.Vector3(body.max.x, body.max.y, hs / 2));
  }
  const hc = head.getCenter(new THREE.Vector3()), hz = head.getSize(new THREE.Vector3());
  const m = Math.max(hz.x, hz.y, hz.z) * 0.6; // (a long snout or a flat head: never a sliver)
  hz.set(Math.max(m, hz.x), Math.max(m, hz.y), Math.max(m, hz.z));
  return { head: hc, size: hz, h: _sz.y, half: Math.max(0.1, _sz.z / 2), front: body.max.x, back: body.min.x, ph: Math.random() * 6 };
}

export function createBandages(root) {
  const heads = new THREE.InstancedMesh(headGeometry(), vertexColorMat(), MAX);
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kit.toonMat({ color: 0xffffff }), MAX * PER);
  for (const m of [heads, bits]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); }
  bits.setColorAt(0, _c.set(0xffffff)); // (the colour buffer exists from the start)
  const known = new WeakMap(), limping = new Set();

  /** This frame's pieces for `list` (bandaged beasts drawn now); `time` s. */
  function update(list, dt, time) {
    let n = 0, b = 0;
    const now = new Set();
    for (const a of list) {
      if (n >= MAX || !a || !a.g || !a.g.parent || !a.g.visible) continue;
      let k = known.get(a);
      if (!k) { k = measure(a); known.set(a, k); }
      const g = a.g, moving = (a.vel || 0) > 0.3;
      // the limp (a beast in a fight is brawl-fx's: never bandaged then)
      if (moving) { g.rotation.z = Math.sin(time * LIMP.rate + k.ph) * LIMP.k; limping.add(a); now.add(a); } else if (limping.has(a)) { g.rotation.z = 0; limping.delete(a); }
      _q.setFromEuler(_e.set(0, g.rotation.y, g.rotation.z));
      _m.compose(g.position, _q, g.scale);
      // the head pieces
      _l.compose(k.head, _q.identity(), k.size);
      heads.setMatrixAt(n++, _l.premultiply(_m));
      // a little crutch at its side (a stick, the pad under the arm, a grip), leaning out a little
      const ch = k.h * 0.78, w = Math.max(0.03, k.h * 0.055), cx = k.front * 0.2, cz = k.half + w * 2;
      _q.setFromEuler(_e.set(-0.14, 0, 0));
      _l.compose(_p.set(cx, ch / 2, cz), _q, _s.set(w, ch, w));
      bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(WOOD));
      _l.compose(_p.set(cx, ch, cz - Math.sin(0.14) * ch / 2), _q, _s.set(k.h * 0.3, w * 1.4, w * 2.2));
      bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(PAD));
      _l.compose(_p.set(cx, ch * 0.55, cz - Math.sin(0.14) * ch * 0.05), _q, _s.set(k.h * 0.14, w, w * 1.6));
      bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(WOOD));
      // the stars round the head
      _m.compose(g.position, _q.setFromEuler(_e.set(0, g.rotation.y, 0)), g.scale);
      const r = Math.max(k.size.x, k.size.z) * 0.7;
      for (let j = 0; j < STARS; j++) {
        const ang = time * 3 + k.ph + j * ((Math.PI * 2) / STARS);
        _l.compose(_p.set(k.head.x + Math.cos(ang) * r, k.head.y + k.size.y * 0.7 + Math.sin(time * 5 + j) * 0.03 * k.h, k.head.z + Math.sin(ang) * r), _q.setFromEuler(_e.set(time * 4, time * 3 + j, 0)), _s.setScalar(Math.max(0.05, k.size.y * 0.16)));
        bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(STAR));
      }
    }
    for (const a of limping) if (!now.has(a) && !list.includes(a)) { if (a.g) a.g.rotation.z = 0; limping.delete(a); }
    heads.count = n; bits.count = b;
    heads.instanceMatrix.needsUpdate = true; bits.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  }

  /** The bandage comes off this beast: a small poof at its head. */
  function poof(a) {
    if (!a || !a.g || !a.g.parent) return;
    const k = known.get(a), p = a.g.position, y = k ? (k.head.y + k.size.y) * a.g.scale.y : 1;
    fxPuffs(p.x, p.z, { count: 7, base: p.y + y * 0.6, y: 0.2, spread: 0.6, color: 0xffffff, dur: 0.6 });
    if (limping.has(a)) { a.g.rotation.z = 0; limping.delete(a); }
  }

  function clear() { for (const a of limping) if (a.g) a.g.rotation.z = 0; limping.clear(); heads.count = 0; bits.count = 0; }
  function dispose() {
    clear();
    for (const m of [heads, bits]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
    bits.material.dispose();
  }
  return { update, poof, clear, dispose, get drawn() { return heads.count; } };
}
