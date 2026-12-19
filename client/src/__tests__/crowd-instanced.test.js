import { INST, rowsFor, VCHUNK, ICHUNK, TEXELS, PARTS, ChunkPool, Rows, chunksFor, poolIndex, packPart, quatTexel, pivotTexel, PRESS } from '../game/crowd-instanced-rules.js';

describe('crowd batch pools', () => {
  it('a person takes any free chunks, lowest first; the used range ends at the highest one in use', () => {
    const p = new ChunkPool(10);
    const a = p.alloc(3), b = p.alloc(2);
    expect(a).toEqual([0, 1, 2]); expect(b).toEqual([3, 4]); expect(p.top).toBe(5);
    p.free(a);
    expect(p.top).toBe(5); expect(p.freeCount).toBe(8);
    expect(p.alloc(4)).toEqual([0, 1, 2, 5]);             // the holes first, then past them
    p.free(b);
    expect(p.top).toBe(6);
    expect(p.alloc(20)).toBeNull();                        // more than is free: nothing taken
    expect(p.freeCount).toBe(6);
    p.free([0, 1, 2, 5]);
    expect(p.top).toBe(0); expect(p.freeCount).toBe(10);
  });
  it('freeing twice does not count twice', () => {
    const p = new ChunkPool(4), a = p.alloc(2);
    p.free(a); p.free(a);
    expect(p.freeCount).toBe(4);
  });
  it('items land in their chunks in order', () => {
    expect(chunksFor(1, VCHUNK)).toBe(1); expect(chunksFor(VCHUNK, VCHUNK)).toBe(1); expect(chunksFor(VCHUNK + 1, VCHUNK)).toBe(2);
    const ch = [7, 2];
    expect(poolIndex(ch, 0, VCHUNK)).toBe(7 * VCHUNK);
    expect(poolIndex(ch, VCHUNK - 1, VCHUNK)).toBe(8 * VCHUNK - 1);
    expect(poolIndex(ch, VCHUNK, VCHUNK)).toBe(2 * VCHUNK);
  });
  it('rows come back and are handed out lowest first', () => {
    const r = new Rows(3);
    expect([r.take(), r.take(), r.take(), r.take()]).toEqual([0, 1, 2, -1]);
    r.give(2); r.give(0);
    expect(r.take()).toBe(0);
  });
});

describe('crowd batch layout and budgets', () => {
  it('every part has its quaternion and pivot texels inside the row, after the matrix and the fade', () => {
    const used = new Set([0, 1, 2, 3]);
    for (let p = 1; p < PARTS; p++) { used.add(quatTexel(p)); used.add(pivotTexel(p)); }
    expect(used.size).toBe(4 + 2 * (PARTS - 1));
    expect(Math.max(...used)).toBeLessThan(TEXELS);
  });
  it('a vertex keeps its part and the skin press apart', () => {
    for (let p = 0; p < PARTS; p++) {
      expect(packPart(p, false) % PRESS).toBe(p);
      expect(packPart(p, true)).toBeGreaterThanOrEqual(PRESS);
      expect(packPart(p, true) % PRESS).toBe(p);
    }
    expect(PARTS).toBeLessThanOrEqual(PRESS);
  });
  it('pools hold the batch of each quality, rows the fading ones too', () => {
    for (const q of Object.values(INST)) {
      expect(q.verts / q.max).toBeGreaterThanOrEqual(1300);
      expect(q.idx / q.verts).toBeGreaterThanOrEqual(1.5);
      expect(rowsFor(q)).toBeGreaterThan(q.max);
      expect(rowsFor(q)).toBeLessThan(65536); // the row number is a 16-bit attribute
    }
    expect(INST.low.max).toBeLessThan(INST.medium.max); expect(INST.medium.max).toBeLessThan(INST.high.max);
    expect(ICHUNK % 3).toBe(0); // whole triangles per index chunk
  });
});

describe('crowd batch shader hooks find their anchors (three upgrade guard)', () => {
  const THREE = require('three');
  require('../engine/kit.js'); // the toon shader with TAME
  const { crowdVertexHook, crowdFadeHook, crowdPressHook } = require('../game/crowd-instanced-shader.js');
  const { lanternHook } = require('../game/player-light.js');
  const shader = lib => ({ uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader });
  const U = { uCrowd: { value: null } };
  it('the toon material: placed, turned, faded, pressed and lit by its own lantern', () => {
    const sh = shader('toon');
    crowdVertexHook(sh, U); crowdFadeHook(sh); crowdPressHook(sh, 'diffuseColor.rgb *= 0.9;'); lanternHook(sh, 'crowdAt');
    expect(sh.uniforms.uCrowd).toBe(U.uCrowd);
    expect(sh.vertexShader).toContain('transformed = crowdPlace( transformed );');
    expect(sh.vertexShader).toContain('objectNormal = crowdTurn( objectNormal );');
    expect(sh.vertexShader).toMatch(/crowdLoad\(\);[\s\S]*#include <begin_vertex>[\s\S]*playerLamps\[i\]\.xyz - crowdAt[\s\S]*crowdPlace/);
    expect(sh.vertexShader.indexOf('void crowdLoad()')).toBeLessThan(sh.vertexShader.indexOf('void main() {'));
    expect(sh.fragmentShader).toContain('if ( vCrowdPress > 0.5 ) { diffuseColor.rgb *= 0.9; }');
    expect(sh.fragmentShader).toMatch(/alphatest_fragment>\s*if \( vCrowdFade/);
    expect(sh.fragmentShader).toContain('lampOwn');
  });
  it('the shadow pass: the same placing and fade', () => {
    const sh = shader('depth');
    crowdVertexHook(sh, U); crowdFadeHook(sh);
    expect(sh.vertexShader).toContain('transformed = crowdPlace( transformed );');
    expect(sh.fragmentShader).toContain('vCrowdFade');
  });
});
