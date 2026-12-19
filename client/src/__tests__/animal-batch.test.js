import {
  ANIMAL_INST, FAR_PX, FAR_PX_HYST, focalPx, projectedPx, lodWanted, castWanted, poseStride, cameraFocal, slowPoseOk, poseTurn, othersBeastOff, SHADOW_PX, SHADOW_PX_HYST, POSE_PX, POSE_PX_3, POSE_PX_LOW, POSE_PX_3_LOW, SCHUNK, SLOTS_ROW, SLOT_TEXELS, TEX_W, texRows, slotTexel, slotFloat, instAnimalsMode, batchable, batchableMat,
  slotsFor, pickCopies, nextState, ChunkPool, chunksFor, poolIndex, VCHUNK, ICHUNK,
} from '../game/animal-batch-rules.js';

describe('animal batch: layout and pools', () => {
  it('a slot is 3 texels of one texture row; its floats are where its texels are', () => {
    expect(TEX_W).toBe(SLOT_TEXELS * SLOTS_ROW);
    expect(slotTexel(0)).toEqual([0, 0]);
    expect(slotTexel(1)).toEqual([3, 0]);
    expect(slotTexel(SLOTS_ROW - 1)).toEqual([TEX_W - 3, 0]);
    expect(slotTexel(SLOTS_ROW)).toEqual([0, 1]);
    for (const s of [0, 1, 7, SLOTS_ROW - 1, SLOTS_ROW, SLOTS_ROW * 3 + 5]) {
      const [x, y] = slotTexel(s);
      expect(slotFloat(s)).toBe((y * TEX_W + x) * 4);
    }
    expect(texRows(1)).toBe(1); expect(texRows(SLOTS_ROW)).toBe(1); expect(texRows(SLOTS_ROW + 1)).toBe(2);
  });
  it('an animal takes its header and a slot a part, in whole chunks anywhere; vertices in their chunks in order', () => {
    expect(slotsFor(7)).toBe(8);
    const p = new ChunkPool(10);
    const a = p.alloc(chunksFor(slotsFor(7), SCHUNK)), b = p.alloc(chunksFor(slotsFor(57), SCHUNK));
    expect(a).toEqual([0]); expect(b).toHaveLength(8);
    p.free(a);
    const c = p.alloc(chunksFor(slotsFor(12), SCHUNK));
    expect(c).toEqual([0, 9]);                       // the hole first, then past
    expect(poolIndex(c, 0, SCHUNK)).toBe(0);           // the header
    expect(poolIndex(c, SCHUNK, SCHUNK)).toBe(9 * SCHUNK);
  });
  it('pixel rule: far only at or under FAR_PX px high, back near over FAR_PX + margin (no flicker at the line)', () => {
    expect(lodWanted(false, FAR_PX)).toBe(true);
    expect(lodWanted(false, FAR_PX + 0.1)).toBe(false);
    expect(lodWanted(true, FAR_PX + FAR_PX_HYST)).toBe(true);   // inside the margin it stays far
    expect(lodWanted(true, FAR_PX + FAR_PX_HYST + 0.1)).toBe(false);
    expect(lodWanted(false, 300)).toBe(false);
  });
  it('projected height follows the camera: fov, distance from the camera, screen height', () => {
    const f = focalPx(800, 40);
    expect(f).toBeCloseTo(800 / (2 * Math.tan(Math.PI / 9)), 5);
    expect(projectedPx(2, 20, f)).toBeCloseTo(2 * f / 20, 5);
    expect(projectedPx(2, 40, f)).toBeCloseTo(projectedPx(2, 20, f) / 2, 5);       // twice as far, half as tall
    expect(projectedPx(2, 20, focalPx(1600, 40))).toBeCloseTo(2 * projectedPx(2, 20, f), 5); // a taller screen (resize, rotation)
    expect(projectedPx(2, 0, f)).toBe(Infinity);
    // a 1.6 m beast from ~60 m on a 390x844 phone (fov 40) is still a clear shape, not a dot
    expect(projectedPx(1.6, 60, focalPx(844, 40))).toBeGreaterThan(FAR_PX);
  });
  it('small beasts: no shadow under SHADOW_PX (with a margin back), posed every 2nd / 3rd frame under POSE_PX / POSE_PX_3', () => {
    expect(castWanted(true, SHADOW_PX + 1)).toBe(true);
    expect(castWanted(true, SHADOW_PX - 1)).toBe(false);
    expect(castWanted(false, SHADOW_PX + SHADOW_PX_HYST - 1)).toBe(false); // no pop at the line
    expect(castWanted(false, SHADOW_PX + SHADOW_PX_HYST + 1)).toBe(true);
    expect(poseStride(POSE_PX)).toBe(1);
    expect(poseStride(POSE_PX - 1)).toBe(2);
    expect(poseStride(POSE_PX_3 - 1)).toBe(3);
    expect(poseStride(500)).toBe(1);
    expect(poseStride(POSE_PX_LOW - 1, 'low')).toBe(2);  // low (a weak device) goes slower for bigger beasts
    expect(poseStride(POSE_PX_LOW - 1, 'medium')).toBe(1);
    expect(poseStride(POSE_PX_3_LOW - 1, 'low')).toBe(3);
  });
  it('posed every stride-th frame, each animal on its own turn: a crowd is spread, stride 1 is every frame', () => {
    for (let n = 0; n < 6; n++) expect(poseTurn(1, n, 7)).toBe(true);
    for (const stride of [2, 3]) {
      for (let key = 0; key < 6; key++) { let posed = 0; for (let n = 0; n < 6; n++) if (poseTurn(stride, n, key)) posed++; expect(posed).toBe(6 / stride); }
      const per = [0, 0, 0, 0, 0, 0]; for (let key = 0; key < 12; key++) for (let n = 0; n < 6; n++) if (poseTurn(stride, n, key)) per[n]++;
      expect(Math.max(...per) - Math.min(...per)).toBe(0); // the same number of animals posed on every frame
    }
  });
  it('the hide-beasts switch: on hides exactly the Linh Thú following others (never mine, a Thú Hoang\'s, a pen\'s); off hides none; no stride or level changes that', () => {
    const me = { isRemotePlayer: false }, other = { isRemotePlayer: true };
    const theirs = { isPet: true, owner: other }, mine = { isPet: true, owner: me }, wild = { isPet: true, owner: other, _wild: true }, pen = { isSpirit: true };
    expect(othersBeastOff(theirs, me, true)).toBe(true);
    expect(othersBeastOff(mine, me, true)).toBe(false);
    expect(othersBeastOff(wild, me, true)).toBe(false);
    expect(othersBeastOff(pen, me, true)).toBe(false);
    expect(othersBeastOff(theirs, me, false)).toBe(false);           // off: drawn again (detailed: the batch copies it back)
    theirs._poseStride = 3; theirs.far = true;                       // whatever the batch gave it
    expect(othersBeastOff(theirs, me, true)).toBe(true);
    expect(othersBeastOff(theirs, me, false)).toBe(false);
  });
  it('camera focal counts camera.zoom, both kinds: a perspective camera at zoom 1.85 sees a beast 1.85x taller', () => {
    const per = { ortho: false, fov: 40, zoom: 1 };
    expect(cameraFocal({ ...per, zoom: 1.85 }, 800)).toBeCloseTo(1.85 * cameraFocal(per, 800), 6);
    expect(cameraFocal({ ...per, zoom: undefined }, 800)).toBeCloseTo(focalPx(800, 40), 6);
    const ort = { ortho: true, top: 10, bottom: -10, zoom: 1 };
    expect(cameraFocal(ort, 800)).toBeCloseTo(40, 6);                                   // 800 px over 20 m
    expect(cameraFocal({ ...ort, zoom: 2 }, 800)).toBeCloseTo(80, 6);
    // the chase view: a 1.6 m beast 40 m away is ~15 px at zoom 1 but clearly over FAR_PX at the game's zoom 1.85
    const f1 = cameraFocal(per, 844), f185 = cameraFocal({ ...per, zoom: 1.85 }, 844);
    expect(projectedPx(1.6, 90, f185)).toBeCloseTo(1.85 * projectedPx(1.6, 90, f1), 6);
    expect(projectedPx(2 * 1.0 * 1.5, 40, f185)).toBeGreaterThan(projectedPx(2 * 1.0, 40, f185)); // the model's scale (rarity size) counts
  });
  it('slow pose never for a mount, a held or event animal, or a fast one; a mount is not batched', () => {
    expect(slowPoseOk({})).toBe(true);
    expect(slowPoseOk({ gaitAmp: 0.5 })).toBe(false);
    expect(slowPoseOk({ held: true })).toBe(false);
    expect(slowPoseOk({ _chaosEntity: true })).toBe(false);
    expect(slowPoseOk({ vel: 6 })).toBe(false);
    expect(batchable({ g: {}, gaitAmp: 0.5 }, null)).toBe(false);
  });
  it('the pools hold their animals at about the sizes measured, and grow with the quality', () => {
    for (const k of ['low', 'medium', 'high']) {
      const c = ANIMAL_INST[k];
      expect(c.verts / c.max).toBeGreaterThanOrEqual(250); // ~800 vertices near, ~200 far; most of a crowd is far
      expect(c.idx / c.verts).toBeGreaterThanOrEqual(1.5);
      expect(c.slots / c.max).toBeGreaterThanOrEqual(12); // far: ~6 parts + the header = one chunk of 8; near ~12-16 slots
      expect(c.slots).toBeLessThan(65536);                // aAnim is u16
      expect(chunksFor(c.verts, VCHUNK) * VCHUNK).toBeLessThan(2 ** 32);
      expect(texRows(c.slots)).toBeLessThanOrEqual(64);
    }
    expect(ANIMAL_INST.low.max).toBeLessThan(ANIMAL_INST.medium.max);
    expect(ANIMAL_INST.medium.max).toBeLessThan(ANIMAL_INST.high.max);
    expect(ICHUNK % 3).toBe(0);
  });
});

describe('animal batch: which animals', () => {
  const me = { g: {} }, other = { g: {} };
  it('zoo animals, others\' companions and Linh Thú go in; events, mine, disguises and held props do not', () => {
    expect(batchable({ g: {} }, me)).toBe(true);
    expect(batchable({ g: {}, isPet: true, owner: other }, me)).toBe(true);
    expect(batchable({ g: {}, isPet: true, isSpirit: true, owner: other }, me)).toBe(true);
    expect(batchable({ g: {}, isPet: true, owner: me }, me)).toBe(false);
    expect(batchable({ g: {}, isPet: true, isSpirit: true, owner: me }, me)).toBe(false);
    expect(batchable({ g: {}, _chaosEntity: true }, me)).toBe(false);
    expect(batchable({ g: {}, disguise: { kind: 'rock' } }, me)).toBe(false);
    expect(batchable({ g: {}, _noBatch: true }, me)).toBe(false);
    expect(batchable({}, me)).toBe(false);
  });
  const ramp = {}, baseHook = () => {};
  const vc = (o = {}) => ({ isMeshToonMaterial: true, vertexColors: true, side: 0, alphaTest: 0, emissive: { r: 0, g: 0, b: 0 }, onBeforeCompile: baseHook, gradientMap: ramp, ...o });
  it('only skins in the plain vertex-colour toon material', () => {
    const ctx = { baseHook, ramp };
    expect(batchableMat(vc(), ctx)).toBe(true);
    expect(batchableMat(vc({ vertexColors: false }), ctx)).toBe(false);
    expect(batchableMat(vc({ map: {} }), ctx)).toBe(false);
    expect(batchableMat(vc({ transparent: true }), ctx)).toBe(false);
    expect(batchableMat(vc({ side: 2 }), ctx)).toBe(false);
    expect(batchableMat(vc({ alphaTest: 0.5 }), ctx)).toBe(false);
    expect(batchableMat(vc({ emissive: { r: 0.2, g: 0, b: 0 } }), ctx)).toBe(false);
    expect(batchableMat(vc({ onBeforeCompile: () => {} }), ctx)).toBe(false); // a shader hook of its own (luxe, pixel skin)
    expect(batchableMat(vc({ gradientMap: {} }), ctx)).toBe(false);
    expect(batchableMat(vc({ isMeshToonMaterial: false }), ctx)).toBe(false);
    expect(batchableMat(null, ctx)).toBe(false);
  });
  it('nearest copied first, at most n', () => {
    const c = [{ d: 9 }, { d: 1 }, { d: 4 }];
    expect(pickCopies(c, 2).map(e => e.d)).toEqual([1, 4]);
    expect(pickCopies(c, 0)).toEqual([]);
    expect(c.map(e => e.d)).toEqual([9, 1, 4]); // not sorted in place
  });
  it('a copy waits one frame with its skin before the batch draws it', () => {
    expect(nextState('wait', false)).toBe('wait');
    expect(nextState('wait', true)).toBe('on');
    expect(nextState('on', true)).toBe('on');
  });
  it('?instAnimals: off, tint, on', () => {
    expect(instAnimalsMode('')).toBe('on');
    expect(instAnimalsMode('?instAnimals=0')).toBe('off');
    expect(instAnimalsMode('?a=1&instAnimals=tint')).toBe('tint');
    expect(instAnimalsMode('?instAnimals=1')).toBe('on');
    expect(instAnimalsMode('?inst=0')).toBe('on'); // the people batch's switch is its own
  });
});

describe('animal batch shader hooks find their anchors (three upgrade guard)', () => {
  const THREE = require('three');
  require('../engine/kit.js'); // the toon shader with TAME
  const { animVertexHook, animEmissiveHook, animRecvHook, animTintHook, ANIM_ANCHORS } = require('../game/animal-batch-shader.js');
  const shader = lib => ({ uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader });
  const U = { uAnim: { value: null } };
  it('the toon material: placed through its bone, normals turned, self-lit at night, tinted', () => {
    const sh = shader('toon');
    for (const a of ANIM_ANCHORS.vertex) expect(sh.vertexShader).toContain(a);
    for (const a of ANIM_ANCHORS.fragment) expect(sh.fragmentShader).toContain(a);
    animVertexHook(sh, U); animEmissiveHook(sh); animRecvHook(sh); animTintHook(sh);
    expect(sh.uniforms.uAnim).toBe(U.uAnim);
    expect(sh.vertexShader).toContain('transformed = animPlace( transformed );');
    expect(sh.vertexShader).toContain('objectNormal = animTurn( objectNormal );');
    expect(sh.vertexShader.indexOf('void animLoad()')).toBeLessThan(sh.vertexShader.indexOf('void main() {'));
    expect(sh.vertexShader).toMatch(/void main\(\) \{\s*animLoad\(\);/);
    expect(sh.fragmentShader).toContain('vec3 totalEmissiveRadiance = vAnimEm * vColor.rgb;');
    expect(sh.fragmentShader).toMatch(/color_fragment>\s*if \( vAnimTint > 0\.5 \)/);
    expect(sh.fragmentShader).toContain('tameWhite'); // kit.js TAME still there
    expect(sh.fragmentShader).toMatch(/bool animRecvOn = receiveShadow && vAnimRecv > 0\.5;\s*#define receiveShadow animRecvOn\s*#include <lights_fragment_begin>/);
  });
  it('the shadow pass: the same placing', () => {
    const sh = shader('depth');
    animVertexHook(sh, U);
    expect(sh.vertexShader).toContain('transformed = animPlace( transformed );');
    expect(sh.vertexShader).not.toContain('step( 1.5, h.w )'); // (the colour pass draws them all)
    const d = shader('depth');
    animVertexHook(d, U, true);
    expect(d.vertexShader).toContain('animShown = h.z * step( 1.5, h.w );'); // a non-caster collapses in the shadow pass only
  });
});
