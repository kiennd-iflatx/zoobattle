/**
 * Pixel skin (person-skin.js, person-designs.js, face-styles.js): every picture is a clean rectangle of known
 * letters, every design names pictures that exist, the faces keep the shipped ids and the eyes where glasses
 * and Phong cách expect them.
 */
jest.mock('../engine/kit.js', () => ({ B: jest.fn(), kit: { toonMat: jest.fn() } }));

const gameData = require('../../../shared/game-data');
const { DESIGNS, _grids } = require('../game/person-designs.js');
const { FACE_STYLES, faceRows, EYE_COLOURS } = require('../game/face-styles.js');

const CLOTH = /^[.spacxwkynrugomSPACXWKYNRUGOM]+$/;
const rect = (name, rows) => {
  expect(rows.length).toBeGreaterThan(0);
  rows.forEach((r, i) => {
    expect(`${name}[${i}] ${r.length}`).toBe(`${name}[${i}] ${rows[0].length}`);
    expect({ name, i, ok: CLOTH.test(r) }).toEqual({ name, i, ok: true });
  });
};

describe('clothes pictures', () => {
  it('base torso, outer layers, arms, legs, boots and shoes are rectangles of known letters', () => {
    for (const [id, d] of Object.entries(DESIGNS)) {
      const t = _grids.baseTorso(d);
      rect(`${id} front`, t.front); rect(`${id} back`, t.back); rect(`${id} side`, t.side);
      expect([t.front.length, t.front[0].length, t.side[0].length]).toEqual([16, 14, 8]);
      if (d.shell) {
        const s = _grids.SHELLS[d.shell];
        expect(s).toBeDefined();
        rect(`${d.shell} front`, s.front); rect(`${d.shell} back`, s.back); rect(`${d.shell} side`, s.side);
        expect([s.front.length, s.front[0].length, s.back[0].length, s.side[0].length]).toEqual([16, 14, 14, 8]);
      }
      if (d.armShell) rect(`${d.armShell} arm`, _grids.ARM_SHELLS[d.armShell]);
      rect(`${id} arm`, _grids.armRows(d));
      rect(`${id} leg`, _grids.legRows(d.legs));
      if (d.girlLegs) rect(`${id} girl leg`, _grids.legRows(d.girlLegs));
      if (d.boots) rect(`${id} boot`, _grids.BOOT(d.boots));
      expect(_grids.SHOES[d.shoe[0]]).toBeDefined();
      rect(`${id} shoe`, _grids.SHOES[d.shoe[0]](d.shoe[1]));
      expect(d.acc).toHaveLength(2);
    }
  });
});

describe('faces', () => {
  it('keep the shipped ids (owners keep what they bought) and paint 16×16', () => {
    expect(Object.keys(FACE_STYLES).sort()).toEqual(Object.keys(gameData.hair.faces).sort());
    for (const id of Object.keys(FACE_STYLES)) for (const girl of [false, true]) {
      const rows = faceRows(id, girl);
      expect(rows).toHaveLength(16);
      rows.forEach(r => { expect(r).toHaveLength(16); expect(r).toMatch(/^[.kwiIbpPmtfgHcCdyYrK]+$/); });
    }
  });

  it('the wacky faces: fifteen more, each its own picture, every one with something in both eye areas', () => {
    const WACKY = ['cross', 'dizzy', 'oddeyes', 'bulgy', 'crying', 'drool', 'derp', 'unibrow', 'bigmoustache', 'gaptooth', 'panic', 'stars', 'cat', 'shades', 'clown'];
    expect(Object.keys(FACE_STYLES)).toEqual(expect.arrayContaining(WACKY));
    expect(Object.keys(FACE_STYLES)).toHaveLength(29); // + the two moods angry and love (NANA-ASSETS §2)
    const pics = new Set(Object.keys(FACE_STYLES).map(id => faceRows(id, false).join('/')));
    expect(pics.size).toBe(29); // no two faces the same
    for (const id of WACKY) {
      const rows = faceRows(id, false);
      const area = (x0, x1) => rows.slice(4, 11).some(r => r.slice(x0, x1).replace(/\./g, ''));
      expect(`${id}:${area(2, 7)}:${area(9, 14)}`).toBe(`${id}:true:true`);
    }
    // about half of the new ones are free
    const free = WACKY.filter(id => gameData.hair.faces[id].price === 0).length;
    expect(free).toBeGreaterThanOrEqual(6); expect(free).toBeLessThanOrEqual(9);
  });

  it('the eyes stay where the old box eyes were (rows 6-9, columns 3-5 and 10-12)', () => {
    const rows = faceRows('plain', false);
    for (const x of [3, 4, 5, 10, 11, 12]) expect('kwiI').toContain(rows[7][x]);
    expect(rows[7].slice(6, 10)).toBe('....');
    expect(Object.keys(EYE_COLOURS).length).toBeGreaterThanOrEqual(5);
  });

  it('girls get lashes and a blush, boys a broader brow', () => {
    const g = faceRows('plain', true), b = faceRows('plain', false);
    expect(g[6][2]).toBe('k'); expect(b[6][2]).toBe('.');
    expect(g[10]).toContain('p'); expect(b[10]).not.toContain('p');
    expect(b[4].split('b').length).toBeGreaterThan(g[4].split('b').length);
  });
});
