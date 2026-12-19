import * as THREE from 'three';
import { measureSeat, legSplay, seatShift } from '../game/spirit-seat.js';

// a creature at rest: g > body > boxes, facing +x
function beast(parts) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const meshes = parts.map(([w, h, d, x, y, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
    m.position.set(x, y, z);
    body.add(m);
    return m;
  });
  g.updateMatrixWorld(true);
  return { g, body, meshes };
}

describe('measureSeat', () => {
  test('sits on the top of a plain back, with the cross-section down its flank', () => {
    const { g, meshes } = beast([[2, 0.8, 0.6, 0, 0.8, 0]]); // back at 1.2, half width 0.3
    const s = measureSeat(g, meshes, 0);
    expect(s.y).toBeCloseTo(1.2, 3);
    expect(Math.abs(s.x)).toBeLessThan(0.01);
    expect(s.rows[0][0]).toBeCloseTo(1.2, 3);
    const mid = s.rows.find(r => r[0] < 1 && r[0] > 0.5);
    expect(mid[1]).toBeCloseTo(0.3, 3);
  });

  test('never on a thin spike over the seat: the median of the rays along it', () => {
    const { g, meshes } = beast([[2, 0.8, 0.6, 0, 0.8, 0], [0.04, 0.5, 0.04, 0, 1.4, 0]]);
    expect(measureSeat(g, meshes, 0).y).toBeCloseTo(1.2, 3);
  });

  test('moves back from a mane rising just in front (the knees go there)', () => {
    const { g, meshes } = beast([[2, 0.8, 0.6, 0, 0.8, 0], [0.4, 0.6, 0.6, 0.5, 1.4, 0]]); // mane from x 0.3
    const s = measureSeat(g, meshes, 0.1);
    expect(s.x).toBeLessThan(0.1);
    expect(s.y).toBeCloseTo(1.2, 3);
  });

  test('follows the part under it (seatShift)', () => {
    const { g, meshes } = beast([[2, 0.8, 0.6, 0, 0.8, 0]]);
    const s = measureSeat(g, meshes, 0);
    const a = { g };
    expect(seatShift(a, s)).toBeCloseTo(0, 5);
    meshes[0].position.y += 0.1;
    expect(seatShift(a, s)).toBeCloseTo(0.1, 5);
    g.scale.setScalar(2);
    expect(seatShift(a, s)).toBeCloseTo(0.2, 5);
  });
});

describe('legSplay', () => {
  // a round body (a barrel lying along x) of radius R, its back at 1.2: half width at each height
  const barrel = R => {
    const rows = [];
    for (let y = 1.2; y > 0; y -= 0.03) { const dy = y - (1.2 - R); rows.push([y, Math.abs(dy) < R ? Math.sqrt(R * R - dy * dy) : 0]); }
    return rows;
  };
  const hwOf = (rows, y) => { if (y > rows[0][0]) return 0; let r = rows[0]; for (const q of rows) if (Math.abs(q[0] - y) < Math.abs(r[0] - y)) r = q; return r[1]; };
  const fits = (rows, t, hipY, hipZ, len, half, press = 0.03) => {
    for (let d = 0; d <= len + 1e-6; d += 0.02) {
      const z = hipZ + d * Math.sin(t) - half * Math.cos(t), y = hipY - d * Math.cos(t) - half * Math.sin(t);
      if (hwOf(rows, y) - z > press + 1e-6) return false;
    }
    return true;
  };
  test('spreads just enough for the inner side to rest on the flank', () => {
    const rows = barrel(0.3), t = legSplay(rows, 1.25, 0.12, 0.6, 0.06);
    expect(t).toBeGreaterThan(0.12);
    expect(fits(rows, t, 1.25, 0.12, 0.6, 0.06)).toBe(true);
    expect(fits(rows, t - 0.02, 1.25, 0.12, 0.6, 0.06)).toBe(false);
  });
  test('a wider body spreads the legs more', () => {
    expect(legSplay(barrel(0.45), 1.25, 0.12, 0.6, 0.06)).toBeGreaterThan(legSplay(barrel(0.3), 1.25, 0.12, 0.6, 0.06));
  });
  test('a body narrower than the hips: the least spread', () => {
    expect(legSplay(barrel(0.05), 1.25, 0.12, 0.6, 0.06)).toBeCloseTo(0.12, 5);
  });
});
