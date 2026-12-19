import { pickReaction, wordOf, hopAt, REACTIONS } from '../game/feed-react-rules.js';

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

describe('feed reactions', () => {
  it('nothing without chance or when the roll misses', () => {
    expect(pickReaction(seq(0.1), 0, true)).toBeNull();
    expect(pickReaction(seq(0.5), 0.25, true)).toBeNull();
  });
  it('alone it can only leap', () => {
    expect(pickReaction(seq(0.1, 0.9), 0.25, false)).toBe('leap');
  });
  it('with a neighbour every kind can come', () => {
    const got = new Set([0.0, 0.4, 0.9].map(r => pickReaction(seq(0.1, r), 0.25, true)));
    expect([...got].sort()).toEqual([...REACTIONS].sort());
  });
  it('about one feed in four over many rolls', () => {
    let n = 0, k = 0;
    const rand = () => { k = (k * 16807 + 11) % 2147483647; return k / 2147483647; };
    for (let i = 0; i < 4000; i++) if (pickReaction(rand, 0.25, i % 2 === 0)) n++;
    expect(n / 4000).toBeGreaterThan(0.2); expect(n / 4000).toBeLessThan(0.3);
  });
  it('words and hops', () => {
    expect(wordOf('bonk', 7)).toBeTruthy();
    expect(hopAt(0)).toBe(0); expect(hopAt(1)).toBe(0); expect(hopAt(0.5)).toBeGreaterThan(0.5);
  });
});
