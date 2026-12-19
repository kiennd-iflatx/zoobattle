// pushOut looks only at the obstacles near the agent (a grid): it must land every agent exactly where the
// loop over the whole list did.
import { pushOut, obstNear } from '../game/nav.js';
import { clamp } from '../game/util.js';

// the old pushOut, over every obstacle
function pushOutAll(a) {
  const p = a.g.position, sp = a.sp;
  for (const o of sp.obst) {
    if (o === a.ignore) continue;
    if (o.rect) {
      const cx = clamp(p.x, o.rect[0], o.rect[2]), cz = clamp(p.z, o.rect[1], o.rect[3]);
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d === 0) {
        const [gap, ex, ez] = [[p.x - o.rect[0], -1, 0], [o.rect[2] - p.x, 1, 0], [p.z - o.rect[1], 0, -1], [o.rect[3] - p.z, 0, 1]]
          .sort((u, v) => u[0] - v[0])[0];
        p.x += ex * (gap + a.r); p.z += ez * (gap + a.r);
      } else if (d < a.r) { p.x += dx / d * (a.r - d); p.z += dz / d * (a.r - d); }
    } else {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + a.r;
      if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); }
    }
  }
  const m = a.r * 0.4;
  let best = null;
  for (const [x1, z1, x2, z2] of sp.parts || [[sp.x1, sp.z1, sp.x2, sp.z2]]) {
    const x = clamp(p.x, x1 + m, x2 - m), z = clamp(p.z, z1 + m, z2 - m), d = Math.hypot(x - p.x, z - p.z);
    if (!best || d < best.d) best = { x, z, d };
  }
  p.x = best.x; p.z = best.z;
}

// a seeded random, so a failure repeats
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function zoo() {
  const obst = [];
  for (let i = 0; i < 1200; i++) obst.push({ x: rnd() * 200 - 100, z: rnd() * 200 - 100, r: 0.2 + rnd() * 1.9 });
  for (let i = 0; i < 100; i++) { const x = rnd() * 190 - 95, z = rnd() * 190 - 95; obst.push({ rect: [x, z, x + 2 + rnd() * 14, z + 2 + rnd() * 14] }); }
  return { x1: -100, z1: -100, x2: 100, z2: 100, obst, agents: [] };
}

describe('pushOut with the obstacle grid', () => {
  it('lands 5 000 agents (some inside pens, some on props) exactly where the whole-list loop did', () => {
    const sp = zoo();
    let moved = 0;
    for (let i = 0; i < 5000; i++) {
      const x = rnd() * 200 - 100, z = rnd() * 200 - 100, r = [0.3, 0.6, 1.2, 1.7, 2.5][i % 5];
      const ignore = i % 7 === 0 ? sp.obst[i % sp.obst.length] : undefined;
      const a = { g: { position: { x, z } }, r, sp, ignore }, b = { g: { position: { x, z } }, r, sp, ignore };
      pushOut(a); pushOutAll(b);
      expect(a.g.position.x).toBeCloseTo(b.g.position.x, 9);
      expect(a.g.position.z).toBeCloseTo(b.g.position.z, 9);
      if (b.g.position.x !== x || b.g.position.z !== z) moved++;
    }
    expect(moved).toBeGreaterThan(500); // the test did push agents, not only free ones
  });

  it('follows the list when it changes (an obstacle added or taken away)', () => {
    const sp = zoo();
    const p = { x: 300, z: 300 };
    sp.x2 = sp.z2 = 400;
    expect(obstNear(sp.obst, p, 0.5)).not.toContain(undefined);
    const o = { x: 300.5, z: 300, r: 1 };
    sp.obst.push(o);
    expect(obstNear(sp.obst, p, 0.5)).toContain(o);
    sp.obst.splice(sp.obst.indexOf(o), 1);
    expect(obstNear(sp.obst, p, 0.5)).not.toContain(o);
  });

  it('looks at a small part of a big zoo', () => {
    const sp = zoo();
    expect(obstNear(sp.obst, { x: 0, z: 0 }, 0.4).length).toBeLessThan(sp.obst.length / 8);
  });
});
