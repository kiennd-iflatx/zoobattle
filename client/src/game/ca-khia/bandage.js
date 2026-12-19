/**
 * The bandage look of a beaten squad (luat §4), third try: no wrap on the head (boxes read as a grey block close up). Over each
 * bandaged beast's head a looping pixel status (game/pixel-fx.js pixelFxOn, the film vendor/pixelfx status/bandaged: a white bandage
 * pad with a red cross bobbing, two stars and a bird circling it; pixel films light themselves and read at any distance), one small
 * pink plaster (two crossed thin strips and a pad) on the beast's side, a limp while it walks; a "poof" when it comes off.
 * ONE InstancedMesh for every plaster on screen (unit boxes with a colour each), its matrices written each frame from the beast's own
 * position, heading and scale (nothing is added to a beast's model). Each beast is measured once (its body at rest: the box of
 * `a.head`, else the front top of the body; ./scarf.js measures the same way).
 *   createBandages(root) → { update(list, dt, time), poof(a), clear(), dispose() }   list = the bandaged beasts (models) now
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { fxPuffs } from '../fx.js';
import { pixelFxOn, loadPixelFx } from '../pixel-fx.js';

const MAX = 64, PER = 3;
const FILM = 'status/bandaged', FX_SEC = 1.2, FX_EVERY_MS = 400; // (the status is asked again this often and lapses FX_SEC after the last ask)
const PLASTER = 0xf4b3ae, PLASTER_D = 0xe58f8a;
const LIMP = { k: 0.09, rate: 9 };
/** The head's share of the body it may take (a head part bigger than this, or none: the front top of the body is the head). */
const HEAD_MAX = { h: 0.62, len: 0.55 }, HEAD_FALLBACK = { h: 0.36, len: 0.3, front: 0.35 }; // (front: the share of the length the head is looked for in)

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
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

/** The highest point of the front part of `o` (its vertices within `share` of the length behind the front) and their middle
 *  across, in world space: the top of the head even when a crest or a tail stands higher further back. Null when nothing is there. */
function frontTop(o, front, len, share) {
  let y = -Infinity, zs = 0, n = 0;
  o.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || (m.userData && m.userData.fx) || !m.geometry) return;
    const pos = m.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 4000)); // (a big voxel body: a sample is enough, once per beast)
    for (let i = 0; i < pos.count; i += step) {
      _hz.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (_hz.x < front - len * share) continue;
      if (_hz.y > y) y = _hz.y;
      zs += _hz.z; n++;
    }
  });
  return n ? { y, z: zs / n } : null;
}

/** The beast at rest (no position, heading or scale): its body's and head's boxes, in its own unscaled frame. A Linh Thú's
 *  body is its voxel body (its aura is left out: it once made the head as big as the whole beast). */
export function measure(a) {
  const g = a.g, pos = g.position.clone(), rot = g.rotation.clone(), sc = g.scale.clone();
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.set(1, 1, 1); g.updateMatrixWorld(true); // (its own frame: the parts' world matrices from the model at rest)
  const src = (a.spirit && a.spirit.body) || g, body = bodyBox(src, new THREE.Box3()).clone();
  let head = a.head ? bodyBox(a.head, new THREE.Box3()).clone() : null;
  body.getSize(_sz);
  const top = body.isEmpty() ? null : frontTop(src, body.max.x, _sz.x, HEAD_FALLBACK.front);
  g.position.copy(pos); g.rotation.copy(rot); g.scale.copy(sc); g.updateMatrixWorld(true);
  if (body.isEmpty()) body.set(new THREE.Vector3(-0.5, 0, -0.4), new THREE.Vector3(0.5, 0.9, 0.4));
  body.getSize(_sz);
  if (head && !head.isEmpty()) { head.getSize(_hz); if (_hz.y > _sz.y * HEAD_MAX.h || _hz.x > _sz.x * HEAD_MAX.len) head = null; } else head = null;
  if (!head) { // (no head part, or one as big as the body: the top of the body's front, under any crest or tail standing higher behind)
    const hs = Math.max(0.12, Math.min(_sz.y * HEAD_FALLBACK.h, _sz.x * HEAD_FALLBACK.len, _sz.z)), ty = top ? top.y : body.max.y, tz = top ? top.z : 0;
    head = new THREE.Box3(new THREE.Vector3(body.max.x - hs, ty - hs, tz - hs / 2), new THREE.Vector3(body.max.x, ty, tz + hs / 2));
  }
  const hc = head.getCenter(new THREE.Vector3()), hz = head.getSize(new THREE.Vector3());
  const m = Math.max(hz.x, hz.y, hz.z) * 0.6; // (a long snout or a flat head: never a sliver)
  hz.set(Math.max(m, hz.x), Math.max(m, hz.y), Math.max(m, hz.z));
  return { head: hc, size: hz, h: _sz.y, half: Math.max(0.1, _sz.z / 2), front: body.max.x, back: body.min.x, ph: Math.random() * 6 };
}

export function createBandages(root) {
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kit.toonMat({ color: 0xffffff }), MAX * PER);
  bits.count = 0; bits.frustumCulled = false; bits.castShadow = false; bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(bits);
  bits.setColorAt(0, _c.set(0xffffff)); // (the colour buffer exists from the start)
  const known = new WeakMap(), limping = new Set(), lit = new Map(); // lit: beast → its pixel status now
  loadPixelFx([FILM]).catch(() => {}); // (the film is fetched now: the first status shows a moment later)

  /** This frame's pieces for `list` (bandaged beasts drawn now); `time` s. */
  function update(list, dt, time) {
    let b = 0;
    const now = new Set(), nowMs = performance.now();
    for (const a of list) {
      if (b + PER > MAX * PER || !a || !a.g || !a.g.parent || !a.g.visible) continue;
      let k = known.get(a);
      if (!k) { k = measure(a); known.set(a, k); }
      const g = a.g, moving = (a.vel || 0) > 0.3;
      now.add(a);
      // the limp (a beast in a fight is brawl-fx's: never bandaged then)
      if (moving) { g.rotation.z = Math.sin(time * LIMP.rate + k.ph) * LIMP.k; limping.add(a); } else if (limping.has(a)) { g.rotation.z = 0; limping.delete(a); }
      // the pixel status over the head, asked again now and then (it lapses by itself soon after the last ask)
      if (!(k.fxAt > nowMs)) {
        k.fxAt = nowMs + FX_EVERY_MS;
        const height = (k.head.y + k.size.y * 0.5) * g.scale.y + 0.05, e = pixelFxOn(a, FILM, FX_SEC, height, { scale: Math.max(0.5, Math.min(1.5, height / 1.9)) });
        if (e) lit.set(a, e);
      }
      // the plaster on its side: two crossed thin strips and a pad
      _q.setFromEuler(_e.set(0, g.rotation.y, g.rotation.z));
      _m.compose(g.position, _q, g.scale);
      const L = Math.max(0.14, Math.min(0.5, k.h * 0.3)), t = L * 0.24, d = Math.max(0.03, L * 0.12);
      const px = (k.front + k.back) / 2 + (k.front - k.back) * 0.12, py = k.h * 0.45, pz = k.half;
      for (const rz of [0.7, -0.7]) {
        _l.compose(_p.set(px, py, pz), _qe.setFromEuler(_e.set(0, 0, rz)), _s.set(L, t, d));
        bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(PLASTER));
      }
      _l.compose(_p.set(px, py, pz), _qe.identity(), _s.set(L * 0.3, L * 0.3, d * 1.4));
      bits.setMatrixAt(b, _l.premultiply(_m)); bits.setColorAt(b++, _c.set(PLASTER_D));
    }
    // out of the list (a fight took it, the bandage came off, it left): its status stops now, its limp ends
    for (const [a, e] of lit) if (!now.has(a)) { e.stop(); lit.delete(a); const k = known.get(a); if (k) k.fxAt = 0; }
    for (const a of limping) if (!now.has(a)) { if (a.g) a.g.rotation.z = 0; limping.delete(a); }
    bits.count = b;
    bits.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  }

  /** The bandage comes off this beast: a small poof at its head. */
  function poof(a) {
    if (!a || !a.g || !a.g.parent) return;
    const k = known.get(a), p = a.g.position, y = k ? (k.head.y + k.size.y) * a.g.scale.y : 1;
    fxPuffs(p.x, p.z, { count: 7, base: p.y + y * 0.6, y: 0.2, spread: 0.6, color: 0xffffff, dur: 0.6 });
    const e = lit.get(a);
    if (e) { e.stop(); lit.delete(a); }
    if (limping.has(a)) { a.g.rotation.z = 0; limping.delete(a); }
  }

  function stopAll() { for (const e of lit.values()) e.stop(); lit.clear(); }
  function clear() { for (const a of limping) if (a.g) a.g.rotation.z = 0; limping.clear(); stopAll(); bits.count = 0; }
  function dispose() {
    clear();
    bits.removeFromParent(); bits.geometry.dispose(); bits.dispose(); bits.material.dispose();
  }
  return { update, poof, clear, dispose, get drawn() { return bits.count / PER; } };
}
