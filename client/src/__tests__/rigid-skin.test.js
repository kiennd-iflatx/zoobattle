/**
 * Rigid skinning (game/rigid-skin.js): the merged geometry (bone = part index, colours folded, mirrored parts turned
 * back), and a model drawn as one skinned mesh whose bones are its own meshes: the originals stay in place (raycasts,
 * boxes), a hidden part is drawn at zero size, a part recoloured by an effect brings the originals back.
 */
import * as THREE from 'three';
import { B, grp, kit } from '../engine/kit.js';
import { rigidGeometry, rigidSkin, unRigid } from '../game/rigid-skin.js';

const box = () => new THREE.BoxGeometry(1, 1, 1); // indexed: 24 vertices, 36 indices

describe('rigidGeometry', () => {
  test('parts side by side, each vertex on its own part, colours folded', () => {
    const a = box(), b = box().toNonIndexed();
    const g = rigidGeometry([{ geometry: a, color: new THREE.Color(1, 0, 0) }, { geometry: b, color: new THREE.Color(0, 0, 1) }]);
    const n = a.attributes.position.count + b.attributes.position.count;
    expect(g.attributes.position.count).toBe(n);
    expect(g.index.count).toBe(36 + 36);
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, col = g.attributes.color;
    expect(si.getX(0)).toBe(0);
    expect(si.getX(n - 1)).toBe(1);
    expect([sw.getX(5), sw.getY(5), sw.getZ(5), sw.getW(5)]).toEqual([1, 0, 0, 0]);
    expect([col.getX(0), col.getZ(0)]).toEqual([1, 0]);
    expect([col.getX(n - 1), col.getZ(n - 1)]).toEqual([0, 1]);
    // the second part's indices point at its own vertices
    expect(g.index.getX(36)).toBe(24);
    expect(Math.max(...g.index.array)).toBe(n - 1);
    // positions are the part's own (its bone places it)
    expect(g.attributes.position.getX(24)).toBe(b.attributes.position.getX(0));
  });

  test('a mirrored part has its triangles turned back; uv kept on request; colour from the part when not folded', () => {
    const a = box();
    a.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 3).fill(0.5), 3));
    const g = rigidGeometry([{ geometry: a, flip: true }], { withUv: true });
    const src = a.index.array, out = g.index.array;
    expect([out[0], out[1], out[2]]).toEqual([src[0], src[2], src[1]]);
    expect(g.attributes.uv.count).toBe(24);
    expect(g.attributes.color.getY(3)).toBe(0.5);
  });

  test('big merges get 32-bit indices', () => {
    const big = new THREE.BufferGeometry();
    big.setAttribute('position', new THREE.BufferAttribute(new Float32Array(70000 * 3), 3));
    big.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(70000 * 3), 3));
    const g = rigidGeometry([{ geometry: big }]);
    expect(g.index.array).toBeInstanceOf(Uint32Array);
  });
});

/** A small animal: body + head group (2 boxes) + 2 legs, all in shared colour materials; one eye in its own material. */
function animal() {
  const g = grp(0, 0, 0, 0, 1, null);
  B(1, 0.6, 0.6, 0xc08040, 0, 0.5, 0, g);
  const head = grp(0.6, 1, 0, 0, 1, g);
  B(0.4, 0.4, 0.4, 0xc08040, 0, 0, 0, head);
  B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.1, 0.1, head);
  const own = B(0.1, 0.1, 0.1, 0x202020, 0.2, 0.1, -0.1, head);
  own.material = kit.mat(0x202020).clone(); // a part recoloured on its own: never folded
  const legs = [0.3, -0.3].map(z => { const l = grp(0, 0.5, z, 0, 1, g); B(0.15, 0.5, 0.15, 0x553311, 0, -0.5, 0, l); return l; });
  return { g, head, legs, own };
}

describe('rigidSkin', () => {
  test('one skinned mesh draws the shared-colour parts; the originals stay for rays and boxes', () => {
    const a = animal();
    a.g.updateMatrixWorld(true);
    const boxBefore = new THREE.Box3().setFromObject(a.g);
    expect(rigidSkin(a)).toBe(1);
    const sm = a.g.children.find(o => o.isSkinnedMesh);
    expect(sm.skeleton.bones.length).toBe(5); // body, head, eye, two legs (the own-material eye stays)
    expect(sm.skeleton.bones.includes(a.own)).toBe(false);
    expect(a.own.boundingSphere).toBeUndefined();
    for (const b of sm.skeleton.bones) expect(b.boundingSphere.center.y).toBeLessThan(-1e8);
    // boxes and rays as before
    a.g.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(a.g).equals(boxBefore)).toBe(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(a.g, true)[0];
    expect(hit.object.isSkinnedMesh).toBeFalsy();
    expect(hit.object.parent).toBe(a.g);
    // the frame: each bone at its part's world matrix; a hidden leg at zero
    a.legs[1].visible = false;
    a.legs[0].rotation.z = 0.7;
    a.g.updateMatrixWorld(true);
    sm.skeleton.update();
    const i0 = sm.skeleton.bones.indexOf(a.legs[0].children[0]), i1 = sm.skeleton.bones.indexOf(a.legs[1].children[0]);
    expect(Array.from(sm.skeleton.boneMatrices.slice(i0 * 16, i0 * 16 + 16))).toEqual(a.legs[0].children[0].matrixWorld.elements.map(Math.fround));
    expect(Array.from(sm.skeleton.boneMatrices.slice(i1 * 16, i1 * 16 + 16)).every(v => v === 0)).toBe(true);
  });

  test('a part recoloured by an effect brings the originals back', async () => {
    const a = animal();
    rigidSkin(a);
    const sm = a.g.children.find(o => o.isSkinnedMesh);
    const body = sm.skeleton.bones[0];
    body.material = body.material.clone();
    a.g.updateMatrixWorld(true);
    expect(sm.visible).toBe(false);
    expect(body.boundingSphere).toBeUndefined();
    await Promise.resolve();
    expect(sm.parent).toBe(null);
    expect(a.g._rigidSkins).toBeFalsy();
  });

  test('unRigid puts the model back as built; building again is the same', () => {
    const a = animal();
    rigidSkin(a);
    const first = a.g.children.find(o => o.isSkinnedMesh);
    rigidSkin(a);
    const again = a.g.children.filter(o => o.isSkinnedMesh);
    expect(again.length).toBe(1);
    expect(again[0].geometry).toBe(first.geometry); // shared geometry for the same parts
    unRigid(a);
    expect(a.g.children.some(o => o.isSkinnedMesh)).toBe(false);
    a.g.traverse(o => { if (o.isMesh) expect(o.boundingSphere).toBeUndefined(); });
  });
});

describe('sendBones keeps three\'s pixel-store cache true (cards drawn upside down after the first turn)', () => {
  test('a bone upload and then a flipped canvas texture upload leave FLIP_Y on in the real GL state', () => {
    const { sendBones, useSkinRenderer } = require('../game/rigid-skin.js');
    const FLIP = 37440, PRE = 37441; // gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL
    const real = { [FLIP]: false, [PRE]: false };      // what the GPU really has
    const cache = { [FLIP]: true, [PRE]: false };      // what three believes (an earlier flipped upload set it)
    const gl = { UNPACK_FLIP_Y_WEBGL: FLIP, UNPACK_PREMULTIPLY_ALPHA_WEBGL: PRE, TEXTURE_2D: 3553, RGBA: 6408, FLOAT: 5126, pixelStorei: (k, v) => { real[k] = v; }, texSubImage2D: () => {} };
    const state = { bindTexture: () => {}, pixelStorei: (k, v) => { if (cache[k] !== v) { gl.pixelStorei(k, v); cache[k] = v; } } }; // (three's WebGLState.pixelStorei)
    const tex = { version: 1, image: { width: 2, height: 2, data: new Float32Array(16) } };
    useSkinRenderer({ isWebGLRenderer: true, state, getContext: () => gl, properties: { get: () => ({ __webglTexture: {}, __version: 1 }) } });
    sendBones(tex, new Float32Array(16));
    // three now uploads a CanvasTexture (flipY true): it sets the store only if its cache says it differs
    state.pixelStorei(FLIP, true);
    expect(real[FLIP]).toBe(true);
    useSkinRenderer(null);
  });
});
