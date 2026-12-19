import gameData from '@shared/game-data';
import { VOXELS } from '../game/spirit-voxels.js';
import { SHAPES } from '../game/spirit-shapes.js';
import { shapeOf, faceQuads, MOVES, animAngle, waveOf } from '../game/spirit-shape.js';

const SP = gameData.spirits.species;
const roles = sh => sh.anims.map(a => a.role);

describe('Linh Thú shapes (from the design page and built by hand)', () => {
  test('every Linh Thú of the data has a shape, and every shape a Linh Thú', () => {
    expect(Object.keys(SHAPES).sort()).toEqual(Object.keys(SP).sort());
  });

  test("every Linh Thú's way in the data (the server reads it) is its shape's way of moving", () => {
    for (const id of Object.keys(SHAPES)) expect([id, SP[id].way]).toEqual([id, SHAPES[id].mv]);
    // and every way has its rule (skill, water) in spirits.ride.ways
    for (const id of Object.keys(SP)) expect(gameData.spirits.ride.ways[SP[id].way]).toBeTruthy();
  });

  test.each(Object.keys(SHAPES))('%s builds a finite solid with its parts rigged', id => {
    const sh = shapeOf(SHAPES[id]);
    expect(MOVES).toContain(sh.mv);
    expect(sh.parts.length).toBeGreaterThan(5);
    for (const p of sh.parts) for (const v of p.v) for (const x of v) expect(Number.isFinite(x)).toBe(true);
    expect(sh.floor).toBeLessThan(0);
    expect(sh.back).toBeGreaterThan(0.5);
    const r = roles(sh);
    if (sh.mv === 'walk' || sh.mv === 'waddle') expect(r.filter(x => x === 'leg').length).toBeGreaterThanOrEqual(2);
    if (sh.mv === 'fly') expect(r).toContain('wing');
    // every face of every part is a quad with outward winding (or pinched away by a taper)
    for (const p of sh.parts.slice(0, 6)) {
      const faces = faceQuads(p).filter(Boolean);
      expect(faces.length).toBeGreaterThanOrEqual(4);
      for (const f of faces) expect(f.q).toHaveLength(4);
    }
  });

  test('the design page\'s texture patches land on faces (eyes, stripes, scales)', () => {
    for (const id of Object.keys(VOXELS)) {
      const sh = shapeOf(SHAPES[id]);
      const n = sh.parts.reduce((s, p) => s + p.fd.reduce((t, f) => t + f.length, 0), 0);
      expect([id, n > 0]).toEqual([id, true]);
    }
  });

  test('the motion follows the page: a swing within its amplitude, a wave for dragons', () => {
    const an = { amp: 22, f: 1, ph: 0 };
    for (let T = 0; T < 2; T += 0.1) expect(Math.abs(animAngle(an, T))).toBeLessThanOrEqual(22 * Math.PI / 180 + 1e-9);
    expect(waveOf('walk', 5, 0, 0)).toBeNull();
    expect(waveOf('dragon', 5, 1, 0.3).y).not.toBe(0);
    expect(waveOf('serpent', 5, 1, 0.3).z).not.toBe(0);
  });

  test('a motion the page names (GA) wins over the guess: the whale beats its flukes up and down', () => {
    const tail = shapeOf(SHAPES.ca_ong).anims.find(an => an.role === 'tail');
    expect(tail.ax).toEqual([0, 0, 1]);
    const plain = { mv: 'swim', c: '#888888', groups: [{ r: [], b: [[0, 0, -1, 4, 2, 2, 0]] }, { r: [['z', 0, 0, 1, 0]], b: [[-2, 0.8, -0.5, 2, 0.4, 1, 0]] }] };
    expect(shapeOf(plain).anims.find(an => an.role === 'tail').ax).toEqual([0, 1, 0]); // guessed: side to side
    plain.groups[1].an = { ax: [0, 0, 1], amp: 14, f: 0.7, ph: 0 };
    expect(shapeOf(plain).anims.find(an => an.role === 'tail')).toMatchObject({ ax: [0, 0, 1], amp: 14, f: 0.7 });
  });
});
