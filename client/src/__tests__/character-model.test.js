/**
 * Characters built from data (game/characters): the loader makes the joints every people animation turns, keeps
 * the big head clear of a raised arm, shares geometry between models of one look, and a new character is only a
 * data file (the checks run over every entry of CHARACTERS).
 */
import * as THREE from 'three';
import { CHARACTERS, characterModel, anchorsOf } from '../game/characters/character-model.js';
import { shapeAnchors } from '../game/body-shapes.js';

const lookOf = def => ({ character: def.id, ...def.look, skin: def.skin });
const worldVerts = (root, out = []) => {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const p = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) out.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  return out;
};

describe.each(Object.keys(CHARACTERS))('character %s', id => {
  const def = CHARACTERS[id];
  const make = () => characterModel(lookOf(def));

  test('has the joints of a person of the game', () => {
    const m = make();
    expect(m.legs).toHaveLength(2); expect(m.arms).toHaveLength(2);
    expect(m.headG).toBeTruthy(); expect(m.body).toBeTruthy(); expect(m.hand.parent).toBe(m.arms[0]);
    expect(m.anchors.hipY).toBeGreaterThan(0.4);
    expect(m.legs[0].position.z).toBeGreaterThan(0); expect(m.legs[1].position.z).toBeLessThan(0); // the game's first leg is on +z
  });

  test('stands on y = 0, faces +x, is about as tall as a person', () => {
    const m = make(), v = worldVerts(m.g);
    const box = new THREE.Box3().setFromPoints(v);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(1.5); expect(box.max.y).toBeLessThan(2.1);
    // the toes point to +x (a hat pushed back may reach behind more than the toes reach ahead)
    const legs = new THREE.Box3().setFromPoints(worldVerts(m.legs[0]));
    expect(legs.max.x).toBeGreaterThan(-legs.min.x);
  });

  const shown = m => Object.values(m.cx.faces).filter(f => f.visible).map(f => f.name);

  test('neutral blinks, and lying down keeps the eyes shut', () => {
    const m = make(), seen = new Set();
    for (let i = 0; i < 60 * 12; i++) { m.rig(m, 1 / 60, 0); seen.add(shown(m)[0]); }
    expect(seen).toEqual(new Set(['face-neutral', 'face-blink']));
    expect(Object.keys(m.cx.faces).sort()).toEqual(['blink', 'neutral']); // feelings are stickers, not faces
    m.posture = 'lie';
    m.rig(m, 1 / 60, 0);
    expect(shown(m)).toEqual(['face-blink']);
  });

  test('a full-size gesture reaches further than a hanging arm', () => {
    const m = make();
    m.arms[0].rotation.z = 1.6; m.rig(m, 1 / 60, 0);
    expect(m.arms[0].scale.y).toBeGreaterThan(1.2);
    m.arms[0].rotation.z = 0; m.rig(m, 1 / 60, 0);
    expect(m.arms[0].scale.y).toBe(1);
  });

  test('faces that can never be seen are not built (a crowd pays for every vertex)', () => {
    const nb = l => l.reduce((n, e) => n + (Array.isArray(e) ? 1 : nb(e.boxes)), 0);
    const boxes = nb(def.body.boxes) + nb(def.head.boxes) + nb(def.head.hat.boxes) + 2 * (nb(def.arm.boxes) + nb(def.arm.upright) + nb(def.leg.boxes)) + nb(def.faces.neutral) + nb(def.faces.blink);
    const m = make();
    let v = 0;
    m.g.traverse(o => { if (o.isMesh) v += o.geometry.attributes.position.count; });
    expect(v).toBeLessThan(boxes * 24 * 0.6);
  });

  test('geometry is shared between models of one look', () => {
    const a = make(), b = make();
    expect(a.body.geometry).toBe(b.body.geometry);
    expect(a.arms[0].children[0].geometry).toBe(b.arms[0].children[0].geometry);
  });

  test('a raised arm stays out of the head (the head is big: the model leans the arm outward)', () => {
    const m = make(), s = def.scale;
    const head = new THREE.Box3(
      new THREE.Vector3(-0.62 * s, m.headG.position.y, -0.62 * s), new THREE.Vector3(0.62 * s, m.headG.position.y + 1.24 * s, 0.62 * s));
    head.expandByScalar(-0.01);
    for (let i = 0; i < 2; i++) for (let r = 0; r <= 3.1; r += 0.1) {
      const mm = make();
      mm.arms[i].rotation.z = r;
      mm.rig(mm, 1 / 60, 0);
      const bad = worldVerts(mm.arms[i]).filter(p => head.containsPoint(p));
      expect({ arm: i, r: +r.toFixed(1), inside: bad.length }).toEqual({ arm: i, r: +r.toFixed(1), inside: 0 });
    }
  });

  test('anchors keep the fields the riding and sitting code reads', () => {
    const A = anchorsOf(def), N = shapeAnchors('normal');
    for (const k of Object.keys(N)) expect(A[k]).not.toBeUndefined();
  });
});
