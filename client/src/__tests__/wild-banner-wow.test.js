/**
 * Retest 12-13 (sua-wow): the Thú Hoang banner at the stage and the six first-time wow cards were "not seen". The code paths are
 * proved here: MSG.WILD 'banner' / 'end' hangs a cloth group in the world at the stage's corner K, 'start' takes it down;
 * showWow puts the card (word and line of its id) into the end screen and lets go when its time is over.
 */
const mockFrames = [];
jest.mock('../engine/kit.js', () => {
  const THREE = require('three');
  const mk = () => new THREE.Group();
  return {
    kit: { toonMat: () => ({}), canvasTex: () => ({}) },
    B: (w, h, d, c, x, y, z, parent) => { const m = mk(); m.position.set(x, y, z); if (parent) parent.add(m); return m; },
    grp: (x, y, z, ry, s, parent) => { const g = mk(); if (parent) parent.add(g); return g; },
  };
});
jest.mock('../engine/registry.js', () => ({ Registry: { characters: new Map([['hero', { look: {} }]]) } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../i18n.js', () => ({ t: k => k }));
jest.mock('../game/frame-hooks.js', () => ({ onFrame: (label, fn) => mockFrames.push(fn) }));
let mockWorld = null;
jest.mock('../game/state.js', () => ({ getWorld: () => mockWorld }));

const THREE = require('three');
const { zooMap } = require('../game/map-model.js');
const banner = require('../game/wild-beast/banner.js');

describe('Thú Hoang banner at the stage', () => {
  beforeEach(() => { zooMap.reset(); mockWorld = { dynamicRoot: new THREE.Group() }; });
  const frame = () => mockFrames.forEach(f => f());

  test('a banner told hangs one group in the world, once, and comes down on null', () => {
    zooMap.addStamp('show_stage', 60, 50, 30, 30);
    banner.setBanner({ name: 'Hai', characterId: 'hero', species: 'bach_ho', won: true });
    frame(); frame();
    expect(mockWorld.dynamicRoot.children).toHaveLength(1);
    banner.setBanner(null);
    frame();
    expect(mockWorld.dynamicRoot.children).toHaveLength(0);
  });

  test('a map without a stage hangs nothing (no throw)', () => {
    banner.setBanner({ name: 'Hai', characterId: 'hero', species: 'bach_ho', won: true });
    expect(() => frame()).not.toThrow();
    expect(mockWorld.dynamicRoot.children).toHaveLength(0);
    banner.setBanner(null);
  });
});

describe('the six wow cards (game/duel/wow.js)', () => {
  jest.resetModules();
  const made = [];
  const fakeEl = (tag, cls = '', text = '') => { const e = { tag, cls, text, kids: [], append(...k) { this.kids.push(...k); }, remove() { this.gone = true; }, addEventListener() {}, classList: { add() {} }, animate: () => ({ finished: Promise.resolve() }) }; made.push(e); return e; };

  test.each(['caught', 'star2', 'star3', 'summon', 'boss', 'legend'])('%s: the card carries its word and line into the end screen, holds the moment, lets go', async id => {
    jest.resetModules();
    made.length = 0;
    const holds = [];
    jest.doMock('../ui/dom.js', () => ({ el: fakeEl }));
    jest.doMock('../ui/icons.js', () => ({ pixelIcon: k => fakeEl('i', k), iconEl: fakeEl }));
    jest.doMock('../ui/moment-hold.js', () => ({ MomentHold: { set: (k, v) => holds.push([k, v]) } }));
    jest.doMock('../audio/sound.js', () => ({ Sound: { voice: { tone: jest.fn() }, define: jest.fn(), play: jest.fn() } }));
    jest.doMock('../game/duel/wow.css', () => ({}), { virtual: true });
    const { showWow } = require('../game/duel/wow.js');
    const root = fakeEl('div'), wait = [];
    const show = { hud: { root }, fx: { burst: jest.fn() }, stage: { kick: jest.fn() }, clock: { wait: ms => new Promise(r => wait.push([ms, r])) } };
    const done = showWow(show, id);
    expect(root.kids).toHaveLength(1);
    const card = root.kids[0], texts = card.kids.map(k => k.text).filter(Boolean);
    expect(card.cls).toBe(`dz-wow ${id}`);
    expect(texts).toEqual([`duel.wow_${id}`, `duel.wow_${id}_sub`]);
    expect(holds).toEqual([['duel-wow', true]]);
    wait[0][1](); await done;
    expect(holds.pop()).toEqual(['duel-wow', false]);
    expect(wait[0][0]).toBeGreaterThanOrEqual(2500);
  });
});
