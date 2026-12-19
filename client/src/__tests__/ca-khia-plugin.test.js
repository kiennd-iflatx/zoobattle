/**
 * @jest-environment jsdom
 */
// Cà khịa's always-there plug-in (game/ca-khia/plugin.js) with the real play-together glue: its section at the end of the Tương
// tác card (asks `look`, the button acts at once, grey with the server's reason), the fights' life from the room's messages
// (start / join / lock / end, a reload's `fights`), the hooks (khia.mine, khia.fights), a refusal shown, a room change.
jest.mock('../ui/pack-icon.js', () => ({ viewIcon: () => null }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n, localeOf: () => 'vi' }));
const mockOn = {};
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: (ev, fn) => { (mockOn[ev] = mockOn[ev] || []).push(fn); }, whenJoined: fn => fn() } }));
jest.mock('../multiplayer.js', () => ({ Multiplayer: { localAgentId: 7, remoteAgents: new Map() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn(), define: jest.fn(), voice: { tone() {}, noise() {} } } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
jest.mock('../auth.js', () => ({ Auth: { getUser: () => ({ id: 5 }) } }));
let mockNow = 1000;
jest.mock('../game/server-clock.js', () => ({ worldNow: () => mockNow }));
jest.mock('../game/ca-khia/world.js', () => ({ start: jest.fn(), reset: jest.fn(), heard: jest.fn(), revenge: jest.fn() }));

const { Network } = require('../network.js');
const { UI } = require('../ui/hud.js');
const { MSG } = require('@shared/protocol');
const { PlayTogether } = require('../ui/playtogether.js');
const Hooks = require('../game/feature-hooks.js');
require('../game/ca-khia/plugin.js');
const { S } = require('../game/ca-khia/state.js');

const emit = (ev, d) => (mockOn[ev] || []).forEach(fn => fn(d));
const khia = d => emit('onKhia', d);
const sent = () => Network.send.mock.calls.filter(c => c[0] === MSG.KHIA).map(c => c[1]);
const card = who => ({ name: 'Tuấn', who, friend: false, why: null, kinds: [], anchor: { x: 10, y: 10 }, avoid: null });
const fail = (what, saw, exp) => { if (saw !== exp) throw new Error(`FAIL ${what}: saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };

beforeAll(() => { window.requestAnimationFrame = () => 0; global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
beforeEach(() => { Network.send.mockClear(); UI.toast.mockClear(); });

describe('the section of the Tương tác card', () => {
  it('is there only in Sở Thú; asks look once per person; the button starts at once and closes the card', () => {
    const closeCard = jest.fn();
    PlayTogether.on({ closeCard });
    emit('onJoined', { meta: { isWorld: true, worldOwnerId: 5 } }); // (my home)
    PlayTogether.set({ card: card(42) });
    fail('section at home', document.querySelector('.kh-sec'), null);
    emit('onJoined', { meta: { plaza: true } });
    Network.send.mockClear();
    PlayTogether.set({ card: card(42) });
    PlayTogether.set({ card: { ...card(42), anchor: { x: 11, y: 10 } } }); // (the head moved: no second look)
    expect(sent()).toEqual([{ op: 'look', who: 42 }]);
    const sec = document.querySelector('.kh-sec'), go = sec.querySelector('.kh-go');
    expect(sec).not.toBe(null);
    expect(go.disabled).toBe(true); // (asking)
    khia({ op: 'look', who: 42, can: true, left: 4, targetLeft: 6, pay: {}, band: [5, 15] });
    expect(go.disabled).toBe(false);
    expect(sec.querySelector('.kh-line').textContent).toBe('khia.leftToday{"n":4}');
    go.click();
    expect(sent()).toContainEqual({ op: 'start', who: 42 });
    expect(closeCard).toHaveBeenCalled();
  });
  it('greys the button with the server\'s reason (no squad, bandaged, done for today)', () => {
    PlayTogether.set({ card: null });
    PlayTogether.set({ card: card(43) });
    khia({ op: 'look', who: 43, can: false, code: 'server-khia.noSquadMe', reason: 'NO SQUAD', left: 0 });
    const sec = document.querySelector('.kh-sec');
    expect(sec.querySelector('.kh-go').disabled).toBe(true);
    fail('reason line', sec.querySelector('.kh-line').textContent, 'NO SQUAD');
    Network.send.mockClear();
    sec.querySelector('.kh-go').click();
    expect(sent()).toEqual([]);
  });
  it('a look for someone else (an old answer) changes nothing', () => {
    PlayTogether.set({ card: card(44) });
    khia({ op: 'look', who: 43, can: true, left: 2 });
    expect(document.querySelector('.kh-sec .kh-go').disabled).toBe(true);
  });
});

describe('the fights from the room\'s messages', () => {
  const start = { op: 'start', id: 'r:a', at: 1000, lockAt: 10000, endAt: 21000, seed: 3, x: 4, z: 5, sides: [{ a: 7, name: 'Me', squad: [{ id: 'x', s: 1 }] }, { a: 9, name: 'Bot', bot: true, squad: [{ id: 'y', s: 1 }] }], helpers: [[], []], win: null, script: [[600, 0, 0, 0, 0]] };
  it('start → join → lock → end, and the map hook follows', () => {
    emit('onJoined', { meta: { plaza: true } });
    khia(start);
    expect(Hooks.call('khia.fights', [])).toEqual([{ id: 'r:a', x: 4, z: 5 }]);
    khia({ op: 'join', id: 'r:a', side: 1, a: 11, name: 'Helper', squad: [] });
    khia({ op: 'join', id: 'r:a', side: 1, a: 11, name: 'Helper', squad: [] }); // (twice: once)
    expect(S.fights.get('r:a').helpers[1]).toEqual([11]);
    khia({ op: 'lock', id: 'r:a', win: 0, band: { 9: 99999 }, script: [[19000, 0, 0, 0, 2]] });
    expect(S.fights.get('r:a').win).toBe(0);
    expect(S.fights.get('r:a').script.length).toBe(2);
    khia({ op: 'end', id: 'r:a' });
    expect(Hooks.call('khia.fights', [])).toEqual([]);
  });
  it('a reload mid-fight (the room\'s `fights`) rebuilds the script from the seed', () => {
    const { script, op, ...view } = start; void script; void op;
    khia({ op: 'fights', list: [{ ...view, id: 'r:b', win: 1 }] });
    const f = S.fights.get('r:b');
    expect(f.script.length).toBeGreaterThan(0);
    expect(f.script.some(h => h[4] === 2)).toBe(true); // (the loser's knock-out after the lock)
  });
  it('a room change forgets the fights and the marks', () => {
    khia({ op: 'marks', list: [{ a: 9, band: 5000, title: null }] });
    expect(S.marks.size).toBeGreaterThan(0);
    emit('onJoined', { meta: { plaza: true } });
    expect(S.fights.size).toBe(0); expect(S.marks.size).toBe(0);
  });
  it('a refusal is told (the server\'s sentence)', () => {
    khia({ op: 'no', code: 'server-khia.far', reason: 'FAR' });
    expect(UI.toast).toHaveBeenCalledWith('FAR');
  });
});

describe('hooks', () => {
  it('khia.mine: my squad\'s beast while my bandage lasts (the duel\'s VS pictures)', () => {
    emit('onPlaza', { op: 'pets', list: [{ a: 7, id: 'lion', s: 2, sq: [{ id: 'fox', s: 1 }] }] });
    khia({ op: 'me', band: 0, title: null, shown: null, titles: [], counts: {}, left: {}, targetLeft: 6 });
    expect(Hooks.call('khia.mine', false, 'lion')).toBe(false);
    khia({ op: 'me', band: mockNow + 60000, title: null, shown: null, titles: [], counts: {}, left: {}, targetLeft: 6 });
    expect(Hooks.call('khia.mine', false, 'lion')).toBe(true);
    expect(Hooks.call('khia.mine', false, 'fox')).toBe(true);
    expect(Hooks.call('khia.mine', false, 'eagle')).toBe(false); // (not of my squad)
    mockNow += 120000;
    expect(Hooks.call('khia.mine', false, 'lion')).toBe(false);
  });
});
