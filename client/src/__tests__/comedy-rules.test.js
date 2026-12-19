import {
  timeline, crossed, rng, spinAngle, slapKindOf, slapBeats, normalize, startOffset, lengthOf, budget, coinCount,
  pulse, ease, wobble, arc, TAU, PUNISH_TYPES, GAG_TYPES, GAG_SEC, PUNISH_LOOP,
} from '../game/comedy/comedy-rules.js';

describe('comedy timeline', () => {
  const tl = timeline([{ id: 'a', sec: 1 }, { id: 'b', sec: 0.5 }, { id: 'zero', sec: 0 }, { id: 'c', sec: 2 }]);
  test('total and beat starts', () => {
    expect(tl.total).toBe(3.5);
    expect(tl.start('b')).toBe(1);
    expect(tl.start('c')).toBe(1.5);
    expect(tl.start('zero')).toBe(-1); // empty beats are dropped
  });
  test('beat at a moment', () => {
    expect(tl.at(0.5)).toMatchObject({ id: 'a', k: 0.5, done: false });
    expect(tl.at(1.25)).toMatchObject({ id: 'b', k: 0.5 });
    expect(tl.at(-1)).toMatchObject({ id: 'a', k: 0 });
  });
  test('one-shot ends on the last beat, a loop wraps', () => {
    expect(tl.at(9)).toMatchObject({ id: 'c', k: 1, done: true });
    const l = tl.at(3.5 * 2 + 1.25, true);
    expect(l).toMatchObject({ id: 'b', cycle: 2, done: false });
    expect(l.k).toBeCloseTo(0.5);
  });
  test('slap beats keep anticipation before the hit and get shorter when calm', () => {
    const s = slapBeats(), c = slapBeats(true);
    expect(s.start('wind')).toBeLessThan(s.start('strike'));
    expect(s.start('strike')).toBeLessThan(s.start('stop'));
    expect(c.total).toBeLessThan(s.total);
    expect(s.beats.find(b => b.id === 'strike').sec).toBeLessThan(0.1); // the slap itself is fast
  });
});

describe('crossed', () => {
  test('one-shot mark', () => {
    expect(crossed(1, 0.9, 1.1)).toBe(true);
    expect(crossed(1, 1.1, 1.3)).toBe(false);
    expect(crossed(1, 1, 1)).toBe(false);
  });
  test('looping mark fires once per period', () => {
    let n = 0;
    for (let t = 0; t < 9; t += 0.1) if (crossed(0.5, t, t + 0.1, 3)) n++;
    expect(n).toBe(3);
  });
});

describe('helpers', () => {
  test('seeded rng repeats and stays in 0..1', () => {
    const a = rng(42), b = rng(42);
    const xs = Array.from({ length: 50 }, a), ys = Array.from({ length: 50 }, b);
    expect(xs).toEqual(ys);
    expect(xs.every(v => v >= 0 && v < 1)).toBe(true);
    expect(rng(43)()).not.toBe(xs[0]);
  });
  test('spin decelerates and ends on whole turns', () => {
    expect(spinAngle(0)).toBe(0);
    expect(spinAngle(1, 3)).toBeCloseTo(3 * TAU);
    const first = spinAngle(0.1) - spinAngle(0), last = spinAngle(1) - spinAngle(0.9);
    expect(first).toBeGreaterThan(last * 5);
  });
  test('pulse, ease, arc, wobble', () => {
    expect(pulse(0)).toBe(0);
    expect(pulse(0.2)).toBeCloseTo(1);
    expect(pulse(1)).toBe(0);
    expect(ease.back(1)).toBeCloseTo(1);
    expect(ease.elastic(1)).toBe(1);
    expect(arc(0.5, 2)).toBeCloseTo(2);
    const w = wobble(1.3, 0.2);
    expect(Math.abs(w.roll)).toBeLessThanOrEqual(0.2);
  });
});

describe('slap kinds', () => {
  test('pick what the body has', () => {
    expect(slapKindOf({ trunk: {}, legs: 4 })).toBe('trunk');
    expect(slapKindOf({ flippers: [1, 2], legs: [] })).toBe('flipper');
    expect(slapKindOf({ wings: [1, 2], legs: [1, 2] })).toBe('flipper');
    expect(slapKindOf({ legs: [] })).toBe('tail');
    expect(slapKindOf({ legs: 4, tail: {}, type: 'crocodile' })).toBe('tail');
    expect(slapKindOf({ legs: 4, tail: {}, type: 'tiger' })).toBe('paw');
    expect(slapKindOf({ legs: 2, type: 'ostrich' })).toBe('head');
    expect(slapKindOf({ person: true })).toBe('hand');
  });
});

describe('descriptor', () => {
  test('keeps the format, drops the rest', () => {
    const d = normalize({ kind: 'punish', type: 'cage', victim: 's7', x: 3, z: -2, h: 1, at: 1000, seed: -5.5, sec: 9999, evil: 'x', to: { x: 1, z: NaN } });
    expect(d).toEqual({ v: 1, kind: 'punish', type: 'cage', victim: 's7', x: 3, z: -2, h: 1, at: 1000, seed: 5, sec: 600 });
  });
  test('refuses unknown kinds and types', () => {
    expect(normalize({ kind: 'punish', type: 'jail', victim: 1 })).toBeNull();
    expect(normalize({ kind: 'gag', type: 'cage', victim: 1 })).toBeNull();
    expect(normalize({ kind: 'boom', victim: 1 })).toBeNull();
    expect(normalize({ kind: 'slap' })).toBeNull();
    expect(normalize(null)).toBeNull();
  });
  test('slap keeps coins, capped', () => {
    expect(normalize({ kind: 'slap', victim: 1, by: 'a3', species: 'elephant', coins: 5000 })).toMatchObject({ coins: 999, species: 'elephant', by: 'a3' });
    expect(normalize({ kind: 'slap', victim: 1, species: 'Bad Name' }).species).toBeUndefined();
  });
  test('every type has a length', () => {
    for (const t of GAG_TYPES) expect(GAG_SEC[t]).toBeGreaterThan(1);
    for (const t of PUNISH_TYPES) expect(PUNISH_LOOP[t]).toBeGreaterThan(1);
    expect(lengthOf({ kind: 'punish', type: 'cage' })).toBe(Infinity);
    expect(lengthOf({ kind: 'slap' })).toBeCloseTo(slapBeats().total);
  });
  test('late joiners skip in, finished one-shots are skipped', () => {
    expect(startOffset({ kind: 'gag', type: 'fan', at: 1000 }, 2000)).toEqual({ t: 1, skip: false });
    expect(startOffset({ kind: 'gag', type: 'fan', at: 1000 }, 60000).skip).toBe(true);
    expect(startOffset({ kind: 'punish', type: 'dance', at: 0 }, 60000).skip).toBe(false);
    expect(startOffset({ kind: 'slap' }, 5)).toEqual({ t: 0, skip: false });
  });
});

describe('budget', () => {
  test('fewer particles on weak devices and with reduce motion', () => {
    const hi = budget('high'), lo = budget('low'), calm = budget('high', true);
    expect(lo.leaves).toBeLessThan(hi.leaves);
    expect(calm.leaves).toBeLessThan(lo.leaves);
    expect(calm.calm).toBe(true);
  });
  test('coins shown grow with the amount, capped', () => {
    expect(coinCount(0)).toBe(0);
    expect(coinCount(1)).toBeGreaterThanOrEqual(3);
    expect(coinCount(500)).toBeGreaterThan(coinCount(5));
    expect(coinCount(1e9, 10)).toBe(10);
  });
});
