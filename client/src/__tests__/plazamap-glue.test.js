/**
 * @jest-environment jsdom
 */
// The Sở Thú map glue (game/plaza/map-panel.js) with the real view (ui/plazamap-view.js): the places come from the room's layout, a tap on a spot /
// friend / moment walks there (AutoWalk) and closes the map, a refused walk toasts and keeps it open, the 🗺 button / ✕ / Esc / a tap outside /
// another overlay close it, friends and the race marks follow, the Thú Hoang word sits under the stage, and the same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    plaza: { cut: [10, 10, 129, 97] },
    zones: [{ id: 'savanna', name: 'Savanna', mapIcon: 'lion', ground: 0x112233, rects: [[12, 12, 5, 5]] }],
    wildBeast: { open: true },
  },
}));
const mockSlot = { value: null };
jest.mock('@shared/wild-beast', () => ({ nextSlot: () => mockSlot.value }));
const mockStamps = [];
jest.mock('../game/map-model.js', () => ({ zooMap: { get stamps() { return mockStamps; }, paths: [[0, 1]] } }));
const mockMe = { g: { position: { x: 0, z: 0 } }, busy: null, state: 'stand' };
jest.mock('../game/player.js', () => ({ app: { player: mockMe }, Player: { endBusyOf: jest.fn() } }));
const mockWalk = { pick: jest.fn(() => null), go: jest.fn(), pending: {} };
jest.mock('../game/auto-walk.js', () => ({ AutoWalk: mockWalk }));
jest.mock('../game/social.js', () => ({ Social: { isFriendName: (n) => n === 'Ngoc' || n === 'BotFriend' } }));
const mockSent = [];
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockSent.push(a) } }));
const mockAgents = new Map();
jest.mock('../multiplayer.js', () => ({ Multiplayer: { remoteAgents: mockAgents } }));
const mockHook = { moment: null, race: null, signals: [] };
jest.mock('../game/feature-hooks.js', () => ({
  call: (name) => (name === 'moment.now' ? mockHook.moment : name === 'race.map' ? mockHook.race : null),
  on: (name, fn) => { mockHook.signals.push([name, fn]); },
}));
const mockToast = jest.fn();
jest.mock('../ui/hud.js', () => ({ UI: { toast: (...a) => mockToast(...a) } }));
const mockBtn = document.createElement('button');
jest.mock('../ui/hud-registry.js', () => ({ HudBar: { get: () => ({ el: mockBtn }) } }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { if (!name || name === 'nothing') return null; const s = document.createElement('i'); s.dataset.pix = name; return s; } }));

const { GRID } = require('@shared/config');
const { MSG } = require('@shared/protocol');
let map, closeAllOverlays;
const world = (gx, gz) => ({ x: GRID.ORIGIN_X + gx * GRID.CELL, z: GRID.ORIGIN_Z + gz * GRID.CELL });
const META = { stall: { x: world(60, 50).x, z: world(60, 50).z, front: 1 } };

beforeAll(() => {
  jest.useFakeTimers();
  window.requestAnimationFrame = (fn) => setTimeout(fn, 16);
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  mockStamps.push({ tool: 'game_booth', gx: 40, gz: 40, w: 2, h: 2, yaw: 0 }, { tool: 'show_stage', gx: 80, gz: 50, w: 10, h: 10, yaw: 0 });
  META.exhibits = [{ zone: 'savanna', rect: [world(20, 20).x, world(20, 20).z, world(25, 25).x, world(25, 25).z] }];
  map = require('../game/plaza/map-panel.js');
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});
beforeEach(() => {
  mockWalk.pick.mockClear(); mockWalk.go.mockClear(); mockToast.mockClear(); mockSent.length = 0;
  mockWalk.pick.mockImplementation(() => null);
  mockHook.moment = null; mockHook.race = null; mockSlot.value = null; mockAgents.clear();
});

const dock = () => document.querySelector('[data-ui="plazamap"]').closest('.ui-dock');
const isOpen = () => !!document.querySelector('[data-ui="plazamap"]') && dock().style.display !== 'none';
const chip = (id) => [...document.querySelectorAll('[data-ui="plazamap-spot"]')].find((e) => e.dataset.id === id);
const plate = (id) => [...document.querySelectorAll('.pm-plate:not(.pm-plate-moment)')].find((e) => e.dataset.id === id);
const tick = () => jest.advanceTimersByTime(500);
const agent = (name, x, z, extra = {}) => ({ model: { name, g: { position: { x, z } }, isBot: false, ...extra } });

describe('plaza map glue', () => {
  it('the 🗺 button opens it: the places of the room, the picture, a fresh friend list asked; pressing again closes', () => {
    expect(document.querySelector('[data-ui="plazamap"]')).toBeNull(); // (not built before the first press)
    map.toggle(META);
    expect(isOpen()).toBe(true);
    expect(document.querySelector('.pm-pic canvas')).not.toBeNull();
    const ids = [...document.querySelectorAll('[data-ui="plazamap-spot"]')].map((e) => e.dataset.id);
    expect(ids).toEqual(expect.arrayContaining(['booth', 'stall', 'stage', 'zone_savanna']));
    expect(chip('zone_savanna').closest('.pm-at').querySelector('[data-pix="lion"]')).not.toBeNull(); // (the zone's own icon)
    expect(document.querySelector('.pm-name').textContent.length).toBeGreaterThan(0);
    expect(mockSent.some(([m]) => m === MSG.FRIEND_LIST)).toBe(true);
    map.toggle(META);
    expect(isOpen()).toBe(false);
  });

  it('goSpot: a tap on a chip walks there once and closes; the name plate does the same', () => {
    map.toggle(META);
    chip('booth').click();
    expect(mockWalk.pick).toHaveBeenCalledTimes(1);
    expect(mockWalk.go).toHaveBeenCalledWith({ quiet: true });
    expect(mockWalk.pending.tapped).toBe(true);
    expect(isOpen()).toBe(false);
    jest.advanceTimersByTime(1000);
    map.toggle(META);
    mockWalk.pick.mockClear();
    expect(plate('stall')).toBeTruthy();
    plate('stall').click();
    expect(mockWalk.pick).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it('a refused walk (no route anywhere) toasts the reason and the map STAYS open; a double tap is swallowed by the view', () => {
    jest.advanceTimersByTime(1000);
    map.toggle(META);
    mockWalk.pick.mockImplementation(() => ({ error: 'no route' }));
    chip('stall').click();
    chip('stall').click();
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith('no route');
    expect(mockWalk.go).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it('friends: only my friends in the room (not bots, not strangers) are dots; a tap walks to where the friend stands NOW; one who leaves disappears', () => {
    mockAgents.set(5, agent('Ngoc', world(50, 50).x, world(50, 50).z));
    mockAgents.set(6, agent('Stranger', 1, 1));
    mockAgents.set(7, agent('BotFriend', 2, 2, { isBot: true }));
    tick();
    const dots = () => [...document.querySelectorAll('[data-ui="plazamap-friend"]')];
    expect(dots().map((d) => d.dataset.id)).toEqual(['5']);
    expect(dots()[0].textContent).toBe('Ngoc');
    mockAgents.get(5).model.g.position = { x: 3, z: 4 }; // (walked on; the tap reads the position at the tap)
    mockWalk.pick.mockClear();
    dots()[0].click();
    expect(mockWalk.pick).toHaveBeenCalledWith(3, 4);
    expect(isOpen()).toBe(false);
    map.toggle(META);
    mockAgents.clear();
    tick();
    expect(dots().length).toBe(0);
  });

  it('the moment that is on: a gold chip with its name; a tap walks to its place now; it ends: gone', () => {
    mockHook.moment = { kind: 'penguin', x: 5, z: 6 };
    tick();
    const m = document.querySelector('[data-ui="plazamap-moment"]');
    expect(m).not.toBeNull();
    expect(document.querySelector('.pm-plate-moment').textContent).toBe('moment.name_penguin');
    mockHook.moment = { kind: 'penguin', x: 7, z: 8 };
    jest.advanceTimersByTime(1000);
    document.querySelector('[data-ui="plazamap-moment"]').click();
    expect(mockWalk.pick).toHaveBeenCalledWith(7, 8);
    expect(isOpen()).toBe(false);
    map.toggle(META);
    mockHook.moment = null;
    tick();
    expect(document.querySelector('[data-ui="plazamap-moment"]')).toBeNull();
  });

  it('the Thú Hoang word under the stage: on now / minutes / hours + minutes; hidden when the timetable has no slot', () => {
    const sub = () => plate('stage').querySelector('.pm-sub');
    const now = Date.now();
    mockSlot.value = { at: now - 1000, endAt: now + 60000 };
    tick();
    expect(sub().textContent).toContain('plaza.map.wildOn');
    expect(sub().classList.contains('is-on')).toBe(true);
    mockSlot.value = { at: Date.now() + 5 * 60000, endAt: Date.now() + 9 * 60000 };
    tick();
    expect(sub().textContent).toContain('plaza.map.wildSoon');
    expect(sub().classList.contains('is-on')).toBe(false);
    mockSlot.value = null;
    tick();
    expect(sub().hidden).toBe(true);
  });

  it('the race marks: rings with the next one lit, racers with their rank (me marked); the signal draws them at once; no round: gone', () => {
    mockHook.race = { rings: [{ x: 1, z: 1, finish: false }, { x: 2, z: 2, finish: true }], next: 0, me: 'a', dots: { n: 2, id: ['a', 'b'], x: [1, 2], z: [1, 2], rank: [2, 1] } };
    mockHook.signals.filter(([n]) => n === 'race.map').forEach(([, fn]) => fn());
    expect(document.querySelectorAll('.pm-ring').length).toBe(2);
    expect(document.querySelectorAll('.pm-ring.is-next').length).toBe(1);
    expect([...document.querySelectorAll('.pm-racer')].map((n) => n.textContent)).toEqual(['2', '1']);
    expect(document.querySelectorAll('.pm-racer.is-me').length).toBe(1);
    mockHook.race = null;
    tick();
    expect(document.querySelectorAll('.pm-ring').length).toBe(0);
  });

  it('same data writes nothing (me, friends, the stage word, the moment unchanged across ticks)', () => {
    mockAgents.set(5, agent('Ngoc', world(50, 50).x, world(50, 50).z));
    mockHook.moment = { kind: 'penguin', x: 5, z: 6 };
    tick();
    const mo = new MutationObserver(() => {});
    mo.observe(dock(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    tick(); tick();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('the ✕ closes; Esc / another overlay closes; a tap on the game outside closes WITHOUT reaching the world; a tap inside or on the 🗺 button does not', () => {
    document.querySelector('[data-ui="plazamap-close"]').click();
    expect(isOpen()).toBe(false);
    map.toggle(META);
    closeAllOverlays();
    expect(isOpen()).toBe(false);
    map.toggle(META);
    const down = (target) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const up = (target) => target.dispatchEvent(new Event('pointerup', { bubbles: true }));
    down(document.querySelector('[data-ui="plazamap"]')); up(document.querySelector('[data-ui="plazamap"]'));
    jest.advanceTimersByTime(10);
    expect(isOpen()).toBe(true);
    document.body.append(mockBtn);
    down(mockBtn); up(mockBtn);
    jest.advanceTimersByTime(10);
    expect(isOpen()).toBe(true);
    down(document.body);
    expect(isOpen()).toBe(true); // (still open while the press is down: the world sees the tap end with the map in the way)
    up(document.body);
    jest.advanceTimersByTime(10);
    expect(isOpen()).toBe(false);
  });

  it('leaving Sở Thú (reset) closes it; reopening in another room draws again', () => {
    map.toggle(META);
    map.reset();
    expect(isOpen()).toBe(false);
    map.toggle({ ...META }); // (a new join meta: the picture and the places are made again)
    expect(isOpen()).toBe(true);
  });
});
