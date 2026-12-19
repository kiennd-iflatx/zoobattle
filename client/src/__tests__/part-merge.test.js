/**
 * Folding an animal's plain boxes into one mesh per rigid part (game/part-merge.js): the same faces in the same places and
 * colours, what the game hands out stays its own, the geometry is made once per species, the far level still reads the
 * small parts, and the rigid skin of the folded model has far fewer bones. (scripts/qa/merge-equal.mjs: every species, posed.)
 */
import * as THREE from 'three';
import { B, grp, kit } from '../engine/kit.js';
import { mergeAnimalParts, splitParts, foldGeometry } from '../game/part-merge.js';
import { rigidSkin } from '../game/rigid-skin.js';
import { farPlan } from '../game/far-lod.js';

/** A small beast: body boxes, a static group (a horn nobody turns), a head with parts, two legs of two boxes, a tail, an eye in an own material. */
function beast() {
  const g = grp(0, 0, 0, 0, 1, null);
  B(1, 0.6, 0.6, 0xc08040, 0, 0.5, 0, g);
  B(0.8, 0.05, 0.5, 0xa06030, 0, 1.1, 0, g);
  const horn = grp(0.3, 1.1, 0, 0.4, 1, g);              // static: nobody holds it
  B(0.1, 0.3, 0.1, 0xeeeeee, 0, 0, 0, horn);
  B(0.06, 0.2, 0.06, 0xdddddd, 0, 0.3, 0, horn).rotation.z = 0.3;
  const head = grp(0.6, 1, 0, 0, 1, g);
  B(0.4, 0.4, 0.4, 0xc08040, 0, 0, 0, head);
  B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.1, 0.1, head);
  B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.1, -0.1, head);
  const tongue = B(0.1, 0.02, 0.1, 0xff6677, 0.25, 0, 0, head); // handed out: stays
  const legs = [0.3, -0.3].map(z => { const l = grp(0, 0.5, z, 0, 1, g); B(0.15, 0.5, 0.15, 0x553311, 0, -0.5, 0, l); B(0.17, 0.05, 0.17, 0x222222, 0, -0.5, 0, l); return l; });
  const tail = B(0.05, 0.4, 0.05, 0xc08040, -0.6, 0.6, 0, g); // a lone mesh as a handle
  const own = B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.1, 0.3, head);
  own.material = kit.mat(0x202020).clone(); // an own material: never folded
  const named = B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.3, 0.3, head); named.name = 'blink';
  return { g, head, legs, tail, tongue, own, named };
}
const meshes = g => { const l = []; g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) l.push(o); }); return l; };
const tris = g => meshes(g).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);

describe('mergeAnimalParts', () => {
  test('boxes of one part become one mesh; handles, own materials and named meshes stay; a static group is folded away', () => {
    const a = beast();
    const before = meshes(a.g).length, t0 = tris(a.g);
    a.g.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(a.g);
    expect(mergeAnimalParts(a)).toBeGreaterThan(0);
    a.g.updateMatrixWorld(true);
    expect(meshes(a.g).length).toBeLessThanOrEqual(8);
    expect(tris(a.g)).toBe(t0);
    expect(new THREE.Box3().setFromObject(a.g).min.distanceTo(box0.min)).toBeLessThan(1e-5);
    expect(new THREE.Box3().setFromObject(a.g).max.distanceTo(box0.max)).toBeLessThan(1e-5);
    // the handles are still in the model, the legs hold one mesh each, the head's own mesh and the horn group are gone into the body
    for (const o of [a.head, ...a.legs, a.tail, a.tongue, a.own, a.named]) { let up = o; while (up && up !== a.g) up = up.parent; expect(up).toBe(a.g); }
    for (const l of a.legs) expect(l.children.filter(c => c.isMesh).length).toBe(1);
    expect(a.g.children.some(c => c.type === 'Group' && c !== a.head && !a.legs.includes(c))).toBe(false);
    expect(a.tongue.material).toBe(kit.mat(0xff6677)); // (untouched)
    expect(a.own.material).not.toBe(kit.mat(0x202020));
    // nothing left that could be folded twice
    expect(mergeAnimalParts(a)).toBe(0);
  });

  test('the folded faces are where the boxes were, in their colours (mirrored parts keep facing out)', () => {
    const a = beast();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), kit.mat(0x336699)); m.scale.set(-1, 1, 1); m.position.set(0.1, 0.9, 0.2); a.g.add(m);
    const c = new THREE.Vector3();
    const soup = () => { const out = []; a.g.updateMatrixWorld(true); for (const o of meshes(a.g)) { const P = o.geometry.attributes.position, I = o.geometry.index, flip = o.matrixWorld.determinant() < 0; const col = o.geometry.attributes.color ? null : o.material.color; for (let i = 0; i < I.count; i += 3) { const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(o.matrixWorld)); if (flip) v.push(v.splice(1, 1)[0]); const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize(); const cc = o.geometry.attributes.color ? new THREE.Color().fromBufferAttribute(o.geometry.attributes.color, I.getX(i)) : col; out.push([c.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3).toArray().map(x => Math.round(x * 100)).join(), n.toArray().map(x => Math.round(x)).join(), cc.getHexString()].join('|')); } } return out.sort(); };
    const before = soup();
    mergeAnimalParts(a);
    expect(soup()).toEqual(before);
  });

  test('a species is folded once: a second model of it shares the geometry', () => {
    const a = beast(), b = beast();
    mergeAnimalParts(a); mergeAnimalParts(b);
    const ga = meshes(a.g).filter(o => o.geometry.userData.parts).map(o => o.geometry), gb = meshes(b.g).filter(o => o.geometry.userData.parts).map(o => o.geometry);
    expect(ga.length).toBeGreaterThan(0);
    expect(gb).toEqual(ga);
  });

  test('splitParts gives back the small parts (the far level judges them as before the fold)', () => {
    const a = beast();
    const unfolded = meshes(a.g).filter(o => o !== a.own && !o.name && o !== a.tongue).length;
    mergeAnimalParts(a);
    const g = meshes(a.g).find(o => o.geometry.userData.parts && o.parent === a.g).geometry;
    const subs = splitParts(g);
    expect(subs.length).toBe(g.userData.parts.length);
    expect(subs.reduce((n, s) => n + s.index.count, 0)).toBe(g.index.count);
    expect(splitParts(g)).toBe(subs); // cached
    expect(splitParts(new THREE.BoxGeometry(1, 1, 1))).toBe(null);
    expect(unfolded).toBeGreaterThan(subs.length - 1);
  });

  test('the far plan of a folded skin is the plan of its boxes, on fewer bones', () => {
    const a = beast(), b = beast();
    mergeAnimalParts(b);
    const plan = x => farPlan(meshes(x.g).map(o => ({ geometry: o.geometry, fold: o.material.color ? undefined : null })), 0.5);
    const pa = plan(a), pb = plan(b);
    const tri = p => p.list.reduce((n, l) => n + (l.geometry.index ? l.geometry.index.count : l.geometry.attributes.position.count) / 3, 0);
    expect(tri(pb)).toBe(tri(pa));
    expect(pb.keep.length).toBeLessThan(pa.keep.length);
    for (const l of pb.list) expect(l.bone).toBeLessThan(pb.keep.length);
  });

  test('the rigid skin of a folded model has one bone a part, and its bones follow their parts', () => {
    const a = beast();
    mergeAnimalParts(a);
    expect(rigidSkin(a)).toBe(1);
    const sm = a.g.children.find(o => o.isSkinnedMesh);
    expect(sm.skeleton.bones.length).toBeLessThanOrEqual(7);
    a.legs[0].rotation.z = 0.6;
    a.g.updateMatrixWorld(true);
    const leg = a.legs[0].children.find(o => o.isMesh);
    expect(sm.skeleton.bones.includes(leg)).toBe(true);
    expect(leg.matrixWorld.equals(a.legs[0].matrixWorld)).toBe(true); // (an identity inside its part: its world matrix is the part's)
  });

  test('foldGeometry keeps colours per part and turns a mirrored one back', () => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const o = new THREE.Mesh(box), o2 = new THREE.Mesh(box);
    const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4().makeScale(-1, 1, 1);
    const g = foldGeometry([{ o, m: m1, col: new THREE.Color(1, 0, 0) }, { o: o2, m: m2, col: new THREE.Color(0, 0, 1) }]);
    expect(g.index.count).toBe(72);
    expect(g.attributes.color.getX(0)).toBe(1);
    expect(g.attributes.color.getZ(24)).toBe(1);
    const src = box.index.array;
    expect([g.index.array[36], g.index.array[37], g.index.array[38]]).toEqual([24 + src[0], 24 + src[2], 24 + src[1]]);
    expect(g.userData.parts).toEqual([{ v: 0, nv: 24, i: 0, ni: 36 }, { v: 24, nv: 24, i: 36, ni: 36 }]);
  });
});
