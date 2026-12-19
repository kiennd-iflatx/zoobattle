/**
 * @jest-environment jsdom
 */
// Cà khịa's always-there plug-in (game/ca-khia/plugin.js) with the real play-together glue: its section at the end of the Tương
// tác card (asks `look`, the button acts at once, grey with the server's reason), the fights' life from the room's messages
// (start / join / lock / end, a reload's `fights`), the hook khia.fights, a visitor told of the home owner's bandage, a refusal shown,
// a room change; no bandage hook for the duel's cards (the bandage is only in the world); my Danh hiệu and
// Lịch sử as two tabs of the Xã hội panel (hook friends.tabs: the badge grid, wear, the auto switch, rows, the empty line, "Xem lịch sử").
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
    fail('no history link left in the card', sec.querySelector('.kh-more'), null);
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

describe('the bandage in homes, never on the duel\'s cards', () => {
  it('no khia.mine hook (the duel\'s cards draw no bandage)', () => {
    fail('khia.mine', Hooks.get('khia.mine'), null);
  });
  it('a visitor in someone\'s home hears the owner\'s bandage (op home) and the world part is loaded for it; another room forgets it', () => {
    const world = require('../game/ca-khia/world.js');
    world.reset.mockClear(); world.heard.mockClear();
    emit('onJoined', { meta: { isWorld: true, worldOwnerId: 9 } }); // (Auth user 5: a visit)
    fail('where', S.where, 'visit');
    expect(world.reset).toHaveBeenCalledWith('visit'); // (the world part, loaded in Sở Thú before, now draws this home)
    khia({ op: 'home', owner: 9, band: mockNow + 60000 });
    expect(S.home).toEqual({ owner: 9, band: mockNow + 60000 });
    return new Promise(r => setTimeout(r, 0)).then(() => {
      expect(world.heard).toHaveBeenCalledWith('marks', undefined);
      emit('onJoined', { meta: { isWorld: true, worldOwnerId: 5 } }); // (back in my own home)
      fail('where at home', S.where, 'home');
      fail('owner\'s bandage forgotten', S.home, null);
      khia({ op: 'home', owner: 9, band: mockNow + 60000 }); // (late: not a visit any more)
      fail('ignored at home', S.home, null);
    });
  });
});

describe('Danh hiệu and Lịch sử: two tabs of the Xã hội panel (hook friends.tabs)', () => {
  const tick = () => new Promise(r => setTimeout(r, 0));
  const tabs = () => Hooks.get('friends.tabs');
  const meData = (o = {}) => ({ op: 'me', band: 0, title: null, shown: { id: 'king', tier: 1 }, titles: [{ id: 'king', tier: 1, n: 12 }], counts: { startWin: 12, start: 6 }, left: {}, targetLeft: 6, ...o });
  it('lists two tabs; drawing one asks the server and puts its page into the box', async () => {
    fail('tab ids', tabs().list().map(x => x.id).join(), 'khiaTitles,khiaHistory');
    fail('tab labels', tabs().list().map(x => x.label).join(), 'khia.titles,khia.tabHistory');
    const host = document.createElement('div');
    Network.send.mockClear();
    tabs().draw('khiaTitles', host);
    expect(sent()).toEqual([{ op: 'me' }]);
    await tick(); await tick();
    fail('titles page in the box', !!host.querySelector('.kh-titles-page'), true);
  });
  it('the grid: 8 badges, each its own pixel icon, 3 stars, a bar with n/need; earned bright, others dimmed; the worn one marked', async () => {
    const host = document.createElement('div');
    tabs().draw('khiaTitles', host);
    await tick(); await tick();
    khia(meData());
    const tiles = [...host.querySelectorAll('.kh-badges > .ui-tile')];
    fail('badge count', tiles.length, 8);
    fail('icons', tiles.every(x => x.querySelector('.ui-tile-pic svg, .ui-tile-pic .pix')), true);
    fail('stars per badge', tiles[0].querySelectorAll('.ui-star').length, 3);
    const king = host.querySelector('.ui-tile[data-id="king"]'), starter = host.querySelector('.ui-tile[data-id="starter"]');
    fail('king stars on', king.querySelectorAll('.ui-star.is-on').length, 1);
    fail('king progress', king.querySelector('.kh-badge-n').textContent, 'khia.progress{"n":12,"need":50}');
    fail('king worn', king.classList.contains('is-selected'), true);
    fail('king not dimmed', king.classList.contains('kh-not'), false);
    fail('starter dimmed', starter.classList.contains('kh-not'), true);
    fail('starter progress', starter.querySelector('.kh-badge-n').textContent, 'khia.progress{"n":6,"need":20}');
    fail('wearing line', host.querySelector('.kh-wearing').textContent.startsWith('khia.wearing'), true);
    require('../ui2/live.js').listen(host);
    Network.send.mockClear();
    starter.click();
    expect(sent()).toEqual([]); // (not earned: nothing)
  });
  it('a tap on an earned badge wears it; the auto switch goes back to the highest; a new title redraws', async () => {
    const host = document.createElement('div');
    require('../ui2/live.js').listen(host); // (the Xã hội panel's own click listener, as in the game)
    tabs().draw('khiaTitles', host);
    await tick(); await tick();
    khia(meData({ titles: [{ id: 'king', tier: 1, n: 12 }, { id: 'tough', tier: 1, n: 15 }], counts: { startWin: 12, loss: 15 } }));
    Network.send.mockClear();
    host.querySelector('.ui-tile[data-id="tough"]').click();
    expect(sent()).toEqual([{ op: 'title', id: 'tough' }]);
    khia(meData({ title: 'tough', shown: { id: 'tough', tier: 1 }, titles: [{ id: 'king', tier: 1, n: 12 }, { id: 'tough', tier: 1, n: 15 }], counts: { startWin: 12, loss: 15 } }));
    fail('tough worn now', host.querySelector('.ui-tile[data-id="tough"]').classList.contains('is-selected'), true);
    const sw = host.querySelector('.kh-auto input');
    fail('auto off when chosen', sw.checked, false);
    Network.send.mockClear();
    sw.checked = true; sw.dispatchEvent(new Event('change'));
    expect(sent()).toEqual([{ op: 'title', id: null }]);
    khia(meData({ titles: [{ id: 'king', tier: 2, n: 60 }], counts: { startWin: 60 } })); // (earned while open)
    fail('king tier 2 now', host.querySelector('.ui-tile[data-id="king"]').querySelectorAll('.ui-star.is-on').length, 2);
  });
  it('the history: the empty line before any fight, then rows (win / lose icon, the line, date and bandage)', async () => {
    const host = document.createElement('div');
    Network.send.mockClear();
    tabs().draw('khiaHistory', host);
    expect(sent()).toEqual([{ op: 'history' }]);
    await tick(); await tick();
    khia({ op: 'history', list: [] });
    fail('empty line', host.querySelector('.ui-empty-text').textContent, 'khia.historyEmpty');
    khia({ op: 'history', list: [{ at: 5000, k: 'startWin', v: 1, name: 'Bo', min: 0 }, { at: 4000, k: 'targetLoss', v: 2, name: 'Mi', min: 7 }] });
    const rows = host.querySelectorAll('.kh-hrow');
    fail('rows', rows.length, 2);
    fail('row 1 won', !!rows[0].querySelector('.kh-hico.kh-won'), true);
    fail('row 2 lost', !!rows[1].querySelector('.kh-hico.kh-lost'), true);
    fail('row 2 line', rows[1].querySelector('.kh-hline').textContent, 'khia.h_targetLoss_2{"name":"Mi","min":7}');
    fail('row 2 bandage', rows[1].querySelector('.kh-hmeta').textContent.includes('khia.bandMin{"min":7}'), true);
  });
  it('a result: the notice\'s "Xem lịch sử" opens the Xã hội panel on Lịch sử; the seen tabs ask again', async () => {
    const opened = jest.fn(() => true);
    Hooks.define('friends.open', opened);
    Network.send.mockClear();
    khia({ op: 'result', id: 'r:z', role: 'start', won: true, gain: {}, band: 0, line: { k: 'startWin', v: 1, name: 'Bo' } });
    expect(sent()).toEqual(expect.arrayContaining([{ op: 'me' }, { op: 'history' }]));
    await tick(); await tick(); await tick();
    const btn = [...document.querySelectorAll('.kh-note .kh-more')].pop();
    fail('see history label', btn.textContent, 'khia.seeHistory');
    btn.click();
    expect(opened).toHaveBeenCalledWith('khiaHistory');
  });
});
