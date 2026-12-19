/**
 * Every accessory keeps its parts on the person (client/src/game/outfits.js PIECES, game/flair/*): no part floats away from the
 * body, no stick (a box squeezed to a sliver, the red-carpet stick of 2026-12-13), no NaN, nothing in the scene outside the wearer's
 * own groups, and a "Dưới chân" trail dies soon after the wearer stops. The same numbers `npm run qa:looks` checks in the browser.
 */
jest.mock('three/addons/utils/BufferGeometryUtils.js', () => ({ mergeGeometries: () => new (require('three').BoxGeometry)(1, 0.03, 1), mergeVertices: g => g }));
jest.mock('../game/mounts.js', () => ({ mountFootprint: () => null }));
jest.mock('../game/ground-under.js', () => ({ groundUnder: () => 0 }));
jest.mock('../game/state.js', () => ({ getWorld: () => null, getEngine: () => null }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => false } }));
jest.mock('../game/world.js', () => ({ reskinPerson: jest.fn(), rigidPerson: jest.fn(), lookKey: jest.fn() }));
jest.mock('../game/wear.js', () => ({ dressLook: jest.fn() }));
jest.mock('../engine/registry.js', () => ({ Registry: {} }));
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { CharacterFlair, Flair } from '../game/flair/flair.js';
import { Stage } from '../game/flair/flair-kit.js';
import '../game/flair/flair-effects.js';
import '../game/flair/back-looks.js';
import '../game/flair/feet-looks.js';
import '../game/flair/head-looks.js';
import '../game/flair/more-head.js';
import '../game/flair/more-back.js';
import '../game/flair/more-aura.js';
import '../game/flair/more-feet.js';
import '../game/flair/aura-looks.js';
import '../game/flair/invite-looks.js';
import '../game/flair/luxe-looks.js';
import { PIECES } from '../game/outfits.js';
import { CARPET_SIZE } from '../game/flair/luxe-looks.js';
import { isStick, isBar, detachedParts } from '../game/flair/parts-check.js';

const BODY = new THREE.Box3(new THREE.Vector3(-0.42, -0.05, -0.55), new THREE.Vector3(0.42, 1.95, 0.55));
const finite = a => Array.from(a).every(Number.isFinite);
// three.js draws a mesh unless `visible === false` (the renderer, traverseVisible, flair-batch): 0 or undefined are DRAWN, so this is the same test.
// (the red-carpet rod of 2026-12-14: `roll.visible = want && …` was 0, not false, and the stale roll stood on the ground for two days)
const visible = o => { for (let q = o; q; q = q.parent) if (q.visible !== false) continue; else return false; return true; };
const worldBox = o => { o.updateWorldMatrix(true, false); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); };

describe('outfit pieces (PIECES)', () => {
  const ids = Object.keys(PIECES);
  it('has pieces for the clothes', () => { expect(ids.length).toBeGreaterThan(20); });
  it.each(ids)('%s: every box is finite, no stick, and touches the body', id => {
    const g = new THREE.Group();
    PIECES[id](g);
    const slot = gameData.items[id] && gameData.items[id].slot;
    const boxes = [];
    g.traverse(o => { if (o.isMesh) boxes.push(worldBox(o)); });
    expect(boxes.length).toBeGreaterThan(0);
    for (const b of boxes) { expect(finite([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z])).toBe(true); expect(isStick(b)).toBe(false); }
    // a part not joined to the body through touching parts floats (a detached piece)
    expect(detachedParts(boxes, BODY.clone().expandByScalar(slot === 'back' ? 0.3 : 0.1))).toEqual([]);
  });
});

describe('Phong cách looks', () => {
  const ids = Object.entries(gameData.flair.items).filter(([, it]) => it.slot !== 'plate').map(([id]) => id);
  it('every look of game-data has an effect class', () => { for (const id of ids) expect(Flair.has(id)).toBe(true); });

  function wearer(id, slot) {
    const parent = new THREE.Group(), model = { g: new THREE.Group(), heading: 0, look: {} };
    parent.add(model.g);
    const stage = new Stage(parent, 1.35), cf = new CharacterFlair(model, parent, { scale: 1.35, stage });
    cf.wear({ [slot]: id });
    return { parent, model, stage, cf, cam: new THREE.PerspectiveCamera() };
  }
  const live = w => { let n = 0; for (const p of w.stage.pools.values()) n += p.live.length; return n; };
  const step = (w, n, t0, move) => { for (let i = 0; i < n; i++) { if (move) w.model.g.position.x += move / 60; w.cf.update(1 / 60, t0 + i / 60, w.cam, true); w.stage.update(1 / 60, w.cam); } };
  /** Every mesh the look owns is inside the wearer's groups; none is a stick, none holds a NaN. */
  function check(w, what) {
    const owned = new Set([w.model.g, w.cf.root, w.cf.feetRoot, ...[...w.stage.pools.values()].map(p => p.mesh)]);
    w.parent.updateMatrixWorld(true);
    w.parent.traverse(o => {
      if (!(o.isMesh || o.isPoints)) return;
      for (let q = o; q && q !== w.parent; q = q.parent) if (typeof q.visible !== 'boolean') throw new Error(`${what}: visible is ${JSON.stringify(q.visible)}, not a boolean (${q.name || q.type}): three.js draws it`);
      let ok = false; for (let q = o; q; q = q.parent) if (owned.has(q)) { ok = true; break; }
      if (!ok) throw new Error(`${what}: a part outside the wearer (${o.name || o.type})`);
      if (o.geometry && o.geometry.attributes.position && !finite(o.geometry.attributes.position.array)) throw new Error(`${what}: NaN in a geometry`);
      if (!finite(o.matrixWorld.elements)) throw new Error(`${what}: NaN in a matrix`);
      if (!o.isInstancedMesh && o.geometry && visible(o)) { if (isStick(worldBox(o))) throw new Error(`${what}: a visible stick (${o.name || o.type})`); }
    });
  }
  it('luxeCarpet: no bar (rod, squeezed cloth) in any frame of stop, go, stop, a turn and a slow walk', () => {
    const w = wearer('luxeCarpet', 'feet'), bad = [];
    const run = (n, t0, vx, vz, head) => {
      for (let i = 0; i < n; i++) {
        w.model.heading = head; w.model.g.position.x += vx / 60; w.model.g.position.z += vz / 60;
        w.cf.update(1 / 60, t0 + i / 60, w.cam, true); w.stage.update(1 / 60, w.cam); w.parent.updateMatrixWorld(true);
        // the geometry here is a stand-in (merge mocked): the true size of each part is its full size times the scale the effect gives it
        const fx = w.cf.worn.get('feet').fx, t = (o, x, y, z) => new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(x * o.scale.x, y * o.scale.y, z * o.scale.z));
        const parts = [['cloth', fx.lay, t(fx.lay, CARPET_SIZE.length, 0.03, CARPET_SIZE.width)]];
        if (visible(fx.roll) && !visible(fx.lay)) bad.push(`${(t0 + i / 60).toFixed(2)} roll without its cloth`); // (the roll runs at the cloth's end, never alone)
        for (const [n, o, b] of parts) if (visible(o) && isBar(b)) bad.push(`${(t0 + i / 60).toFixed(2)} ${n} ${[b.max.x, b.max.y, b.max.z].map(x => x.toFixed(2))}`);
      }
    };
    run(120, 0, 0, 0, 0); run(60, 2, 3, 0, 0); run(50, 3, 0, 0, 1.5); run(60, 4, 0, 3, 1.5); run(30, 5, 0.3, 0, 0); run(60, 6, 0, 3, 3); run(40, 7, 0, 0, 3);
    expect(bad).toEqual([]);
  });
  it.each(ids)('%s: no stray part, stick or NaN standing, walking and stopped', id => {
    const slot = gameData.flair.items[id].slot, w = wearer(id, slot);
    step(w, 60, 0, 0); check(w, `${id} standing`);
    step(w, 90, 1, 3); check(w, `${id} walking`);
    step(w, 90, 2.5, 0); check(w, `${id} stopped`);
    step(w, 240, 4, 0);
    if (slot === 'feet') expect(live(w)).toBeLessThanOrEqual(6); // a trail ends soon after the steps do
    w.cf.wear({}); step(w, 40, 9, 0); check(w, `${id} taken off`);
    w.cf.dispose();
  });
});
