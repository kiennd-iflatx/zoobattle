/** world-chunks.js: which parts of a home's build items are merged, which stay their own, and when an area is merged again. */
jest.mock('../engine/shadow-cache.js', () => ({ staticShadowCaster: jest.fn((m) => m) }));
import * as THREE from 'three';
import { B, grp, kit, mergeParts } from '../engine/kit.js';
import { staticShadowCaster } from '../engine/shadow-cache.js';
import { createWorldChunks, markMoving } from '../game/world-chunks.js';

const RED = 0xd8483c, SUN = 0xffd23f;
const scene = () => { const s = new THREE.Scene(); const root = new THREE.Group(); s.add(root); return { s, root }; };
/** A stamp group holding what a prop's build() made. */
function stamp(root, id, build) {
  const g = new THREE.Group();
  g.userData.stampId = id;
  build(g);
  root.add(g);
  return g;
}
const verts = (chunks, root) => { let n = 0; root.getObjectByName('worldChunks').traverse((o) => { if (o.isMesh && !o.userData.shadowOnly) n += o.geometry.attributes.position.count; }); return n; };
const drawn = (g) => { const out = []; g.traverseVisible((o) => { if (o.isMesh) out.push(o); }); return out; };

/** A floor tile as decoProp builds it: boxes folded by mergeParts into one vertex-colour mesh. */
const tile = (g) => { const t = grp(0, 0, 0, 0, 1, g); B(1.2, 0.05, 1.2, RED, 0, 0, 0, t); B(0.1, 0.04, 0.1, SUN, 0.2, 0.05, 0, t); mergeParts(t, 'test-tile'); };
/** A toy: a still base and a turning top with its own boxes and a bobbing horse (a rig like the carousel's). */
function toy(g) {
  const base = grp(0, 0, 0, 0, 1, g);
  B(2, 0.2, 2, RED, 0, 0, 0, base); B(0.2, 0.2, 0.2, SUN, 1, 0.2, 0, base);
  const turn = grp(0, 0.2, 0, 0, 1, base);
  B(1.8, 0.1, 1.8, SUN, 0, 0, 0, turn); B(0.3, 2, 0.3, RED, 0, 0, 0, turn);
  const horse = grp(1, 0.5, 0, 0, 1, turn);
  B(0.6, 0.3, 0.2, SUN, 0, 0, 0, horse); B(0.2, 0.2, 0.2, RED, 0.3, 0.2, 0, horse);
  return { kind: 'spin', root: g, world: {}, turn, horses: [horse], seats: [{ x: 0, z: 0, occ: null }] };
}

describe('world chunks (home batching)', () => {
  beforeEach(() => staticShadowCaster.mockClear());

  test('a mergeParts model (floor tile) joins the merge with its vertex colours; ?homebatch=0 leaves it alone', () => {
    for (const batch of [true, false]) {
      const { s, root } = scene();
      const ch = createWorldChunks(root, { batch });
      const g = stamp(root, 1, tile);
      ch.add(1, g, '0,0', { floor: true });
      ch.update();
      s.updateMatrixWorld(true);
      if (batch) {
        expect(drawn(g)).toHaveLength(0);
        const merged = root.getObjectByName('worldChunks').children.find((m) => m.geometry.attributes.color);
        expect(merged).toBeTruthy();
        const col = merged.geometry.attributes.color.array;
        expect(new Set(Array.from(col).map((v) => v.toFixed(3))).size).toBeGreaterThan(2); // both colours kept
        expect(root.getObjectByName('worldChunks').children.some((m) => m.userData.shadowOnly)).toBe(false); // floors cast none
      } else {
        expect(drawn(g)).toHaveLength(1);
      }
    }
  });

  test('a toy merges all but its moving parts; each moving group folds its own boxes', () => {
    const { s, root } = scene();
    const ch = createWorldChunks(root, { batch: true });
    let rig;
    const g = stamp(root, 7, (x) => { rig = toy(x); });
    expect(markMoving(rig, null)).toBe(2);
    expect(rig.turn.userData.live && rig.horses[0].userData.live).toBe(true);
    ch.add(7, g, '0,0');
    ch.update();
    s.updateMatrixWorld(true);
    const left = drawn(g);
    expect(left).toHaveLength(2); // the turning top in one mesh, the horse in one mesh
    expect(left.every((m) => m.parent === rig.turn || m.parent === rig.horses[0])).toBe(true);
    expect(g.parent.name).not.toBe('worldChunksParked'); // something of its own is drawn: stays in the drawn tree
    // the moving parts still move: their matrices are not fixed
    rig.turn.rotation.y = 1;
    const before = left[1].matrixWorld.elements.slice();
    s.updateMatrixWorld();
    expect(left[1].matrixWorld.elements).not.toEqual(before);
  });

  test('a seat carrying a moving part (a swing arm) keeps that part out', () => {
    const g = new THREE.Group();
    const arm = grp(0, 1, 0, 0, 1, g);
    B(0.05, 1, 0.05, RED, 0, -1, 0, arm); B(0.7, 0.1, 0.3, SUN, 0, -1, 0, arm);
    expect(markMoving(null, { pathSeats: [{ x: 0, z: 0, arm, occ: null }] })).toBe(1);
    expect(arm.userData.live).toBe(true);
    expect(arm.children.filter((o) => o.isMesh)).toHaveLength(1);
  });

  test('a fully merged item is parked out of the drawn tree; a see-through part keeps it drawn and casts as a still caster', () => {
    const { s, root } = scene();
    const ch = createWorldChunks(root, { batch: true });
    const a = stamp(root, 1, (g) => { B(1, 1, 1, RED, 0, 0, 0, g); });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), kit.toonMat({ color: 0xffffff, transparent: true, opacity: 0.4 }));
    glass.castShadow = true;
    const b = stamp(root, 2, (g) => { B(1, 1, 1, RED, 3, 0, 0, g); g.add(glass); });
    ch.add(1, a, '0,0'); ch.add(2, b, '0,0');
    ch.update();
    s.updateMatrixWorld(true);
    expect(a.parent.name).toBe('worldChunksParked');
    expect(a.parent.visible).toBe(false);
    expect(b.parent).toBe(root);
    expect(drawn(b)).toEqual([glass]);
    expect(staticShadowCaster).toHaveBeenCalledWith(glass, true);
  });

  test('edits merge the area again before the next render: remove, hide (build mode), show, a raid gap', () => {
    const { s, root } = scene();
    const ch = createWorldChunks(root, { batch: true });
    const a = stamp(root, 1, (g) => { B(1, 1, 1, RED, 0, 0, 0, g); });
    const b = stamp(root, 2, (g) => { B(1, 1, 1, RED, 2, 0, 0, g); });
    ch.add(1, a, '0,0'); ch.add(2, b, '0,0');
    ch.update();
    const both = verts(ch, root);
    expect(both).toBeGreaterThan(0);
    // hidden while moved in build mode: out of the merge at once
    a.visible = false; ch.shown(1); ch.update(false);
    expect(verts(ch, root)).toBe(both / 2);
    a.visible = true; ch.shown(1); ch.update(false);
    expect(verts(ch, root)).toBe(both);
    // a raid gap sinks a piece: the merged copy follows (fixed matrices made again)
    const top = () => { const m = root.getObjectByName('worldChunks').children.find((x) => !x.userData.shadowOnly); m.geometry.computeBoundingBox(); return m.geometry.boundingBox.max.y; };
    const h0 = top();
    b.scale.y = 0.3; ch.shown(2); ch.update(false);
    expect(top()).toBeLessThan(h0 + 1e-6);
    a.scale.y = 0.3; ch.shown(1); ch.update(false);
    expect(top()).toBeCloseTo(h0 * 0.3, 5);
    // removed: gone from the merge
    ch.remove(2); b.parent.remove(b); ch.update(false);
    expect(verts(ch, root)).toBe(both / 2);
    expect(ch.stats()).toMatchObject({ items: 1, dirty: 0 });
  });

  test('?homebatch=0 keeps the old rule: an item with moving parts is never merged', () => {
    const { s, root } = scene();
    const ch = createWorldChunks(root, { batch: false });
    const g = stamp(root, 7, (x) => { toy(x); });
    ch.add(7, g, '0,0', { still: false });
    ch.update();
    s.updateMatrixWorld(true);
    expect(drawn(g)).toHaveLength(6);
    expect(root.getObjectByName('worldChunksParked')).toBeUndefined();
  });
});
