// separate() on a crowd uses a spatial grid: it must push exactly the pairs the all-pairs loop pushes.
import { separate } from '../game/nav.js';

const agent = (x, z, r) => ({ g: { position: { x, z } }, r, state: 'walk' });

describe('separate on a crowd (spatial grid)', () => {
  it('pushes the same overlapping pairs as the all-pairs loop, and leaves the rest alone', () => {
    // 300 agents: lone ones spread out, plus overlapping pairs far from everything else
    const mk = () => {
      const L = [];
      for (let i = 0; i < 200; i++) L.push(agent((i % 20) * 7 - 70, Math.floor(i / 20) * 7 - 35, 0.4));
      for (let k = 0; k < 50; k++) { const x = 200 + k * 9, z = (k % 5) * 9; L.push(agent(x, z, 0.5)); L.push(agent(x + 0.6, z + 0.2, 0.8)); }
      return L;
    };
    const A = mk(), B = mk();
    separate({ agents: A });
    // the reference: every pair in order (the small-space path, < 48 agents, run pair by pair)
    for (let k = 0; k < 50; k++) separate({ agents: [B[200 + k * 2], B[201 + k * 2]] });
    for (let i = 0; i < A.length; i++) {
      expect(A[i].g.position.x).toBeCloseTo(B[i].g.position.x, 9);
      expect(A[i].g.position.z).toBeCloseTo(B[i].g.position.z, 9);
    }
    // and the pairs really were pushed apart
    const a = A[200].g.position, b = A[201].g.position;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1.3, 6);
  });
  it('a pair across a cell border is still found', () => {
    const L = [];
    for (let i = 0; i < 60; i++) L.push(agent(i * 10, 500, 0.3));
    const p = agent(1.59, 0, 0.8), q = agent(1.61, 0.5, 0.8); // cell 1.6 wide: on both sides of x = 1.6
    L.push(p, q);
    separate({ agents: L });
    expect(Math.hypot(p.g.position.x - q.g.position.x, p.g.position.z - q.g.position.z)).toBeCloseTo(1.6, 6);
  });
});

describe('separate leaves out what a crowd does not draw', () => {
  it('a follower left out or a far player is neither pushed nor pushes; the drawn ones still are', () => {
    const L = [];
    for (let i = 0; i < 60; i++) L.push(agent(i * 10, 0, 0.4)); // a crowd (grid), lone agents
    const hidden = agent(500, 500, 0.5); hidden._crowdOff = true;
    const drawn = agent(500.3, 500, 0.5);
    const far = agent(700, 700, 0.5); far._crowdFar = true;
    const drawn2 = agent(700.3, 700, 0.5);
    const a = agent(900, 900, 0.5), b = agent(900.3, 900, 0.5);
    L.push(hidden, drawn, far, drawn2, a, b);
    separate({ agents: L });
    expect(hidden.g.position).toEqual({ x: 500, z: 500 });
    expect(drawn.g.position).toEqual({ x: 500.3, z: 500 });
    expect(far.g.position).toEqual({ x: 700, z: 700 });
    expect(drawn2.g.position).toEqual({ x: 700.3, z: 700 });
    expect(b.g.position.x - a.g.position.x).toBeCloseTo(1, 6); // two drawn ones: pushed apart as before
  });
});

describe('separate leaves out what is off camera', () => {
  it('an agent off camera (g.visible false) is neither pushed nor pushes; my own player always is', () => {
    const L = [];
    for (let i = 0; i < 60; i++) L.push(agent(i * 10, 0, 0.4));
    const off = agent(500, 500, 0.5); off.g.visible = false;
    const on = agent(500.3, 500, 0.5);
    const me = agent(700, 700, 0.5); me.g.visible = false; me.controlled = true;
    const near = agent(700.3, 700, 0.5);
    L.push(off, on, me, near);
    separate({ agents: L });
    expect(off.g.position).toEqual({ x: 500, z: 500 });
    expect(on.g.position).toEqual({ x: 500.3, z: 500 });
    expect(near.g.position.x - me.g.position.x).toBeCloseTo(1, 6);
  });
});
