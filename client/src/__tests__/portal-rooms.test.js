/**
 * Portal multiplayer (CrazyGames): the driver's SDK calls (guarded, throwing getters before init) and the room logic of
 * game/portal-rooms.js (report the room, follow an invite, instant multiplayer).
 */
const mockSend = jest.fn();
let mockPlaying = false;
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockSend(...a) } }));
jest.mock('../game/games.js', () => ({ Games: { playing: () => mockPlaying, activeId: () => (mockPlaying ? 'race' : null) } }));

import { Portal } from '../portal/index.js';
import { createCrazyGames } from '../portal/crazygames.js';
import * as PR from '../game/portal-rooms.js';

const winWith = (sdk) => ({ CrazyGames: { SDK: sdk }, document: { documentElement: { classList: { add() {}, toggle() {} } } } });
function mkSdk(game = {}) {
  const calls = [];
  let joinFn = null;
  const sdk = {
    environment: 'crazygames', init: async () => {},
    user: { systemInfo: { locale: 'en-US' } },
    game: {
      settings: { muteAudio: false, disableChat: false },
      addSettingsChangeListener() {},
      isInstantMultiplayer: false, inviteParams: null,
      inviteLink: (p) => 'https://cg/g?' + new URLSearchParams(p).toString(),
      updateRoom: (r) => calls.push(['update', r]),
      leftRoom: () => calls.push(['left']),
      addJoinRoomListener: (fn) => { joinFn = fn; },
      ...game,
    },
  };
  return { sdk, calls, join: (p) => joinFn(p) };
}

afterEach(() => { PR._reset(); Portal.install(null); mockSend.mockClear(); mockPlaying = false; });

test('driver: before init every multiplayer getter answers a safe default and nothing throws', () => {
  const boom = new Proxy({}, { get() { throw new Error('before init'); } });
  Portal.install(createCrazyGames(winWith({ environment: 'crazygames', init: async () => {}, game: boom })));
  expect(Portal.multiplayer()).toBe(false);
  expect(Portal.instantMultiplayer()).toBe(false);
  expect(Portal.inviteParams()).toBe(null);
  expect(Portal.inviteLink({ room: 'a' })).toBe('');
  expect(() => { Portal.updateRoom({ roomId: 'a' }); Portal.leftRoom(); Portal.onJoinRoom(() => {}); }).not.toThrow();
});

test('driver: disabled environment uses nothing; no driver = plain game', async () => {
  const { sdk, calls } = mkSdk();
  sdk.environment = 'disabled';
  Portal.install(createCrazyGames(winWith(sdk)));
  expect(await Portal.ready(500)).toBe(false);
  Portal.updateRoom({ roomId: 'a' });
  expect(calls).toEqual([]);
  Portal.install(null);
  expect(Portal.multiplayer()).toBe(false);
  expect(Portal.inviteLink({})).toBe('');
});

test('driver: params, link, room data, and a join listener asked before the SDK was ready', async () => {
  const m = mkSdk({ inviteParams: { room: 'r1' }, isInstantMultiplayer: true });
  Portal.install(createCrazyGames(winWith(m.sdk)));
  const got = [];
  Portal.onJoinRoom((p) => got.push(p)); // before ready
  await Portal.ready(500);
  expect(Portal.multiplayer()).toBe(true);
  expect(Portal.instantMultiplayer()).toBe(true);
  expect(Portal.inviteParams()).toEqual({ room: 'r1' });
  expect(Portal.inviteLink({ home: '7' })).toBe('https://cg/g?home=7');
  Portal.updateRoom({ roomId: 'x', isJoinable: true });
  Portal.leftRoom();
  expect(m.calls).toEqual([['update', { roomId: 'x', isJoinable: true }], ['left']]);
  m.join({ home: '9' });
  expect(got).toEqual([{ home: '9' }]);
});

describe('portal-rooms', () => {
  let m;
  const deps = { me: () => 5, travelRoom: jest.fn(), openInvite: jest.fn() };
  async function boot(game) {
    m = mkSdk(game);
    Portal.install(createCrazyGames(winWith(m.sdk)));
    await Portal.ready(500);
    deps.travelRoom.mockClear(); deps.openInvite.mockClear();
  }
  const zoo = { roomId: 'world-1', meta: {} };
  const home = (owner) => ({ roomId: 'w-' + owner, meta: { worldOwnerId: owner } });

  test('targetOf / placeOf / paramsOf', () => {
    expect(PR.targetOf({ home: '12' })).toEqual({ home: 12 });
    expect(PR.targetOf({ room: 'abc' })).toEqual({ room: 'abc' });
    expect(PR.targetOf({ home: 'x' })).toBe(null);
    expect(PR.targetOf(null)).toBe(null);
    expect(PR.paramsOf(PR.placeOf(home(7)))).toEqual({ home: '7' });
    expect(PR.paramsOf(PR.placeOf(zoo))).toEqual({ room: 'world-1' });
  });

  test('arriving reports the room with its invite params; a booth round makes it not joinable; leaving says so', async () => {
    await boot();
    PR.PortalRooms.init(deps);
    PR.arrived(zoo);
    expect(m.calls[0]).toEqual(['update', { roomId: 'world-1', isJoinable: true, inviteParams: { room: 'world-1' } }]);
    expect(PR.currentInviteLink()).toBe('https://cg/g?room=world-1');
    PR.arrived(home(3));
    expect(m.calls[1][1]).toEqual({ roomId: 'home-3', isJoinable: true, inviteParams: { home: '3' } });
    mockPlaying = true;
    PR.arrived(home(3));
    expect(m.calls[2][1].isJoinable).toBe(false);
    PR.left();
    expect(m.calls[3]).toEqual(['left']);
    expect(PR.currentInviteLink()).toBe('');
  });

  test('an invite for a home at start walks there after the first arrival, then reports the home', async () => {
    await boot({ inviteParams: { home: '8' } });
    PR.PortalRooms.init(deps);
    PR.plan();
    expect(PR.takeStartRoom()).toBeUndefined();
    PR.arrived(zoo);
    expect(mockSend).toHaveBeenCalledWith(expect.any(String), { ownerId: 8 });
    expect(m.calls.filter(c => c[0] === 'update')).toEqual([]); // reported after the move
    PR.arrived(home(8));
    expect(m.calls.at(-1)[1].roomId).toBe('home-8');
  });

  test('an invite for a zoo room is the first join; one accepted while playing travels there', async () => {
    await boot({ inviteParams: { room: 'r-9' } });
    PR.PortalRooms.init(deps);
    PR.plan();
    expect(PR.takeStartRoom()).toBe('r-9');
    expect(PR.takeStartRoom()).toBeUndefined();
    PR.arrived({ roomId: 'r-2', meta: {} }); // full room: the server gave another; no second hop
    expect(deps.travelRoom).not.toHaveBeenCalled();
    m.join({ room: 'r-5' });
    expect(deps.travelRoom).toHaveBeenCalledWith('r-5');
    m.join({ home: '4' });
    expect(mockSend).toHaveBeenCalledWith(expect.any(String), { ownerId: 4 });
  });
});

test('game context: where the player is and what they play goes with portal feedback; cleared when they leave', async () => {
  const ctx = [];
  const m = mkSdk({ setGameContext: (c) => ctx.push(c), clearGameContext: () => ctx.push(null) });
  Portal.install(createCrazyGames(winWith(m.sdk)));
  await Portal.ready(500);
  PR.init({ me: () => 5, travelRoom: () => {}, openInvite: () => {} });
  PR.arrived({ roomId: 'world-1' });
  expect(ctx.at(-1)).toMatchObject({ place: 'room', room: 'world-1', game: 'none' });
  PR.arrived({ roomId: 'world-1' }); // same: not sent again
  expect(ctx.length).toBe(1);
  PR.left();
  expect(ctx.at(-1)).toBe(null);
});
