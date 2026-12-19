/**
 * @jest-environment jsdom
 */
// The play-together glue with the real view (ui/playtogether-view.js): the action card over a head (ui/player-icons.js),
// the invitation cards and the link bar (ui/interact-popup.js). Every callback of the view reaches the same network message /
// handler the old DOM called; the card is dimmed and explained the old way; same data again writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n }));
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: jest.fn() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
const mockGames = { focus: () => false, joined: () => false, ownsPointer: () => false, footprint: () => null };
jest.mock('../game/games.js', () => ({ Games: mockGames }));
const mockBusy = { v: null };
jest.mock('../game/duo.js', () => ({ localBusy: () => mockBusy.v }));
const mockApp = { player: { g: { position: { x: 0, y: 0, z: 0 } } }, screen: 'game', paused: false, link: null, ctxAction: null };
jest.mock('../game/player.js', () => ({ app: mockApp }));
jest.mock('../game/profile-state.js', () => ({ Profile: { online: true } }));
const mockFriends = new Set();
jest.mock('../game/social.js', () => ({ Social: { isFriendName: (n) => mockFriends.has(n) } }));
jest.mock('../ui/animal-icons.js', () => ({ closeAnimalMenu: jest.fn(), animalKeyTarget: () => null, RING_LIFT: 0.05 }));
jest.mock('../engine/registry.js', () => ({ Registry: { defineAction: jest.fn() } }));
let mockCamera, mockWorld;
jest.mock('../game/state.js', () => ({ getWorld: () => mockWorld, getEngine: () => ({ camera: mockCamera, renderer: { domElement: document.createElement('canvas') } }), worldSerial: () => 1 }));

const { Network } = require('../network.js');
const { UI } = require('../ui/hud.js');
const { Sound } = require('../audio/sound.js');
const { MSG } = require('@shared/protocol');
const THREE = require('three');
let pi, pop, closeAllOverlays;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  mockCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  mockCamera.position.set(0, 3, 8); mockCamera.lookAt(0, 1, 0); mockCamera.zoom = 1.6; mockCamera.updateMatrixWorld(true); mockCamera.updateProjectionMatrix();
  pi = require('../ui/player-icons.js');
  pop = require('../ui/interact-popup.js');
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});
const other = (x = 1) => ({ isRemotePlayer: true, isBot: false, name: 'Nana', remoteId: 42, g: { position: new THREE.Vector3(x, 0, 0), scale: { x: 1 }, visible: true } });
let pl;
function openCard(p = other()) {
  pl = p;
  mockWorld = { people: [pl], dynamicRoot: new THREE.Group() };
  pi.updatePlayerIcons(1);
  expect(pi.openPlayerIconMenu(pl)).toBe(true);
  pi.updatePlayerIcons(1.1);
}
beforeEach(() => {
  jest.useFakeTimers();
  Network.send.mockClear(); UI.toast.mockClear(); Sound.play.mockClear();
  mockBusy.v = null; mockApp.link = null; mockFriends.clear();
});
afterEach(() => {
  pi.closePlayerIconMenu(); pop.clearInvites(); pop.showLink(null);
  jest.useRealTimers();
});
const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const all = (n) => [...document.querySelectorAll(`[data-ui="${n}"]`)];
const vis = (n) => { const e = ui(n); return !!e && !e.hidden; };
const kind = (k) => all('play-kind').find(b => b.dataset.id === k);
const sent = (m) => Network.send.mock.calls.filter(([x]) => x === m).map(([, p]) => p);

describe('play together glue A: the action card over a head', () => {
  it('opens on a nearby player: name, nine kinds in two groups, nothing dimmed, no reason line; the hand label hides', () => {
    openCard();
    expect(vis('play-card')).toBe(true);
    expect(ui('play-card').textContent).toContain('Nana');
    expect(all('play-kind')).toHaveLength(9);
    expect(all('play-kind').filter(b => b.getAttribute('aria-disabled') === 'true')).toHaveLength(0);
    expect(ui('play-card').querySelector('.pt-why').hidden).toBe(true);
    expect(document.body.classList.contains('pi-card-open')).toBe(true);
  });
  it('a friend shows social.piNameFriend', () => {
    mockFriends.add('Nana');
    openCard();
    expect(ui('play-card').textContent).toContain('social.piNameFriend{"name":"Nana"}');
  });
  it('a kind sends MSG.INTERACT_INVITE {to, kind} once and closes the card (a double tap sends once)', () => {
    openCard();
    const b = kind('hug');
    b.click(); b.click();
    expect(sent(MSG.INTERACT_INVITE)).toEqual([{ to: 42, kind: 'hug' }]);
    expect(vis('play-card')).toBe(false);
    expect(document.body.classList.contains('pi-card-open')).toBe(false);
  });
  it('too far: every kind dims, the reason (social.piCloser) is under the name, a tap shows the toast and the card stays', () => {
    openCard(other(5));
    const far = all('play-kind').filter(b => b.getAttribute('aria-disabled') === 'true');
    expect(far).toHaveLength(9);
    expect(ui('play-card').querySelector('.pt-why').textContent).toBe('social.piCloser');
    kind('hug').click();
    expect(UI.toast).toHaveBeenCalledWith('social.piCloser');
    expect(sent(MSG.INTERACT_INVITE)).toHaveLength(0);
    expect(vis('play-card')).toBe(true);
  });
  it('busy: kinds dim with the busy reason; a train LEADER keeps "train" lit', () => {
    mockBusy.v = 'train_lead'; mockApp.link = { kind: 'train', role: 'lead' };
    openCard();
    expect(kind('train').getAttribute('aria-disabled')).not.toBe('true');
    expect(kind('hug').getAttribute('aria-disabled')).toBe('true');
    expect(ui('play-card').querySelector('.pt-why').textContent).toBe('social.piTrainLead');
  });
  it('the ✕, Esc, another panel (closeOthers) and the player going out of range close it', () => {
    openCard();
    ui('play-close').click();
    expect(vis('play-card')).toBe(false);
    openCard();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(vis('play-card')).toBe(false);
    openCard();
    closeAllOverlays();
    expect(vis('play-card')).toBe(false);
    openCard();
    pl.g.position.x = 30;
    pi.updatePlayerIcons(2);
    expect(vis('play-card')).toBe(false);
  });
  it('the view is fed only when the data or the head moved (a still frame writes nothing)', () => {
    openCard();
    const mo = new MutationObserver(() => {});
    mo.observe(ui('play-card'), { subtree: true, childList: true, attributes: true, characterData: true });
    pi.updatePlayerIcons(1.2); pi.updatePlayerIcons(1.3);
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
  });
});

describe('play together glue B: invitation cards', () => {
  it('an invitation to me shows kind, name, the answers with key badges (keyboard); only the first shows with "+N"', () => {
    pop.showInvite({ inviteId: 1, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    pop.showInvite({ inviteId: 2, fromName: 'Mi', kind: 'dance', expiresIn: 20 });
    expect(vis('play-invite')).toBe(true);
    expect(ui('play-invite').textContent).toContain('social.icInvitesYou{"name":"Bi"}');
    expect(ui('play-invite').textContent).toContain('social.icMoreIn{"n":1}');
    expect(Sound.play).toHaveBeenCalledWith('pop');
  });
  it('Đồng ý / Từ chối send MSG.INTERACT_RESPOND for the FIRST card, then the next one takes its place', () => {
    pop.showInvite({ inviteId: 1, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    pop.showInvite({ inviteId: 2, fromName: 'Mi', kind: 'dance', expiresIn: 20 });
    ui('play-accept').click();
    expect(sent(MSG.INTERACT_RESPOND)).toEqual([{ inviteId: 1, accept: true }]);
    expect(ui('play-invite').textContent).toContain('"name":"Mi"');
    ui('play-decline').click();
    expect(sent(MSG.INTERACT_RESPOND)[1]).toEqual({ inviteId: 2, accept: false });
    expect(vis('play-invite')).toBe(false);
  });
  it('Y and N on the keyboard answer the first card; typing in a field does not', () => {
    pop.showInvite({ inviteId: 3, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    const input = document.createElement('input'); document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', bubbles: true }));
    expect(sent(MSG.INTERACT_RESPOND)).toHaveLength(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'y' }));
    expect(sent(MSG.INTERACT_RESPOND)).toEqual([{ inviteId: 3, accept: true }]);
    input.remove();
  });
  it('the sender cancelling, or the time running out, takes the card away with no message', () => {
    pop.showInvite({ inviteId: 4, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    pop.showInvite({ cancelled: true, inviteId: 4 });
    expect(vis('play-invite')).toBe(false);
    pop.showInvite({ inviteId: 5, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    jest.advanceTimersByTime(20001);
    expect(vis('play-invite')).toBe(false);
    expect(Network.send).not.toHaveBeenCalled();
  });
  it('my own waiting card: Hủy sends MSG.INTERACT_CANCEL and goes; answered or started elsewhere clears it', () => {
    pop.showPending({ inviteId: 8, to: 42, name: 'Bi', kind: 'handshake', expiresIn: 20 });
    expect(ui('play-invite').textContent).toContain('social.icYouInvite{"name":"Bi"}');
    ui('play-cancel').click();
    expect(sent(MSG.INTERACT_CANCEL)).toEqual([{ inviteId: 8 }]);
    expect(vis('play-invite')).toBe(false);
    pop.showPending({ inviteId: 9, to: 42, name: 'Bi', kind: 'handshake', expiresIn: 20 });
    pop.clearPending(9);
    expect(vis('play-invite')).toBe(false);
    pop.showPending({ inviteId: 10, to: 42, name: 'Bi', kind: 'handshake', expiresIn: 20 });
    pop.clearPendingFor([1, 42]);
    expect(vis('play-invite')).toBe(false);
  });
  it('F5 / room change (clearInvites) empties both lists', () => {
    pop.showInvite({ inviteId: 11, fromName: 'Bi', kind: 'hug', expiresIn: 20 });
    pop.showPending({ inviteId: 12, to: 42, name: 'Bi', kind: 'hug', expiresIn: 20 });
    pop.clearInvites();
    expect(vis('play-invite')).toBe(false);
  });
});

describe('play together glue C: the link bar', () => {
  it('hold hands (follow): sentence, hint, "Buông tay" sends MSG.INTERACT_END; null hides it', () => {
    pop.showLink({ kind: 'hold_hand', role: 'follow', partner: 'Bi' });
    expect(vis('play-link')).toBe(true);
    expect(ui('play-link').textContent).toContain('social.icHeldBy{"who":"Bi"}');
    expect(ui('play-link').textContent).toContain('social.icLetGo');
    ui('play-release').click();
    expect(sent(MSG.INTERACT_END)).toHaveLength(1);
    pop.showLink(null);
    expect(vis('play-link')).toBe(false);
  });
  it('piggyback has a clock that counts down; train lead says "Giải tán"', () => {
    jest.spyOn(performance, 'now').mockReturnValue(1000);
    pop.showLink({ kind: 'piggyback', role: 'lead', partner: '', size: 2, maxSec: 60, startedAt: 1000 });
    expect(ui('play-link').textContent).toContain('social.icCarrying{"who":"social.icYouWord"}');
    expect(ui('play-link').textContent).toContain('1:00');
    performance.now.mockReturnValue(1000 + 20000);
    jest.advanceTimersByTime(600);
    expect(ui('play-link').textContent).toContain('0:40');
    pop.showLink({ kind: 'train', role: 'lead', partner: 'Bi', size: 3 });
    expect(ui('play-link').textContent).toContain('social.icDisband');
    performance.now.mockRestore();
  });
});
