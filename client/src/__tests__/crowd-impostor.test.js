import { viewIndex, walkFrame, LookCache, cellAt, atlasSize, IMPOSTOR, DIRS, FRAMES } from '../game/crowd-impostor-rules.js';

describe('impostor view: the camera against the heading', () => {
  it('seen from the front, whichever way the person faces', () => {
    expect(viewIndex(0, 1, 0)).toBe(0);                       // faces +x, camera on +x
    expect(viewIndex(Math.PI / 2, 0, -1)).toBe(0);            // faces -z (rotation.y = 90°), camera on -z
    expect(viewIndex(Math.PI, -1, 0)).toBe(0);
  });
  it('from behind and from the sides, 8 views round', () => {
    expect(viewIndex(0, -1, 0)).toBe(4);                      // camera behind
    expect(viewIndex(0, 0, 1)).toBe(2);                       // azimuth +90° in the model frame
    expect(viewIndex(0, 0, -1)).toBe(6);
    expect(viewIndex(0, 1, 1)).toBe(1);
    // turning the person turns the view the other way
    expect(viewIndex(Math.PI / 4, 1, 0)).toBe(viewIndex(0, Math.cos(-Math.PI / 4), -Math.sin(-Math.PI / 4)));
    for (let a = -7; a < 7; a += 0.37) { const v = viewIndex(a, 0.3, -0.8); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(DIRS); }
  });
});

describe('impostor walk frame', () => {
  it('stands when still, steps while the legs are apart', () => {
    expect(walkFrame(Math.PI / 2, 0)).toBe(0);
    expect(walkFrame(Math.PI / 2, 2)).toBe(1);
    expect(walkFrame(0, 2)).toBe(0);
    expect(walkFrame(-Math.PI / 2, 2)).toBe(1);
  });
});

describe('baked looks: least recently used out', () => {
  it('gives free slots, then evicts the oldest not drawn now', () => {
    const c = new LookCache(2);
    const a = c.claim('a'), b = c.claim('b');
    expect(new Set([a, b])).toEqual(new Set([0, 1]));
    c.get('a');                                  // a used again: b is now the oldest
    expect(c.claim('c')).toBe(b);
    expect(c.has('b')).toBe(false);
    expect(c.claim('d', new Set(['a', 'c']))).toBe(-1); // everything drawn now: nothing evicted
    expect(c.claim('d', new Set(['c']))).toBe(a);
    expect(c.count).toBe(2);
  });
  it('claim of a baked key keeps its slot; drop and clear free slots', () => {
    const c = new LookCache(3);
    const s = c.claim('x');
    expect(c.claim('x')).toBe(s);
    c.drop('x'); expect(c.has('x')).toBe(false); expect(c.count).toBe(0);
    c.claim('y'); c.claim('z'); c.clear(); expect(c.count).toBe(0);
    expect([c.claim('p'), c.claim('q'), c.claim('r')].sort()).toEqual([0, 1, 2]);
  });
});

describe('impostor atlas', () => {
  it('every look of every quality fits its atlas, cells do not overlap', () => {
    for (const cfg of Object.values(IMPOSTOR)) {
      const { w, h } = atlasSize(cfg), n = cfg.cols * cfg.rows, seen = new Set();
      expect(w).toBeLessThanOrEqual(4096); expect(h).toBeLessThanOrEqual(4096);
      for (let s = 0; s < n; s++) for (let d = 0; d < DIRS; d++) for (let f = 0; f < FRAMES; f++) {
        const at = cellAt(s, d, f, cfg);
        expect(at.x + cfg.cw).toBeLessThanOrEqual(w); expect(at.y + cfg.ch).toBeLessThanOrEqual(h);
        const k = at.x + ',' + at.y; expect(seen.has(k)).toBe(false); seen.add(k);
      }
      // a look's views sit side by side from its first cell (crowd-impostor.js copies one block)
      expect(cellAt(3, 2, 1, cfg)).toEqual({ x: cellAt(3, 0, 0, cfg).x + 2 * cfg.cw, y: cellAt(3, 0, 0, cfg).y + cfg.ch });
    }
  });
});
