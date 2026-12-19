/**
 * @jest-environment jsdom
 */
// The Invite glue (game/home-friends/invite-screen.js) with the real view (ui/invitefriend-view.js): the data comes from the server's
// referral info, every callback does what the old screen did (copy, share, redeem with the same checks and messages), same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n, dataText: (p) => 'name:' + p }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    referral: { steps: [{ id: 'a' }, { id: 'b' }], codeLength: 6, alphabet: 'ABCDEFGHJKMNOPQRSTUVWXYZ23456789', keepCodeDays: 7 },
    rewards: { referral: { steps: { a: { inviter: { coins: 5 } }, b: { inviter: { coins: 7 } } }, welcome: { coins: 2 } } },
  },
}));
const mockNet = { handlers: {}, send: jest.fn() };
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockNet.send(...a), on: (n, fn) => { mockNet.handlers[n] = fn; } } }));
const mockPortal = { on: false };
jest.mock('../portal/index.js', () => ({ Portal: { active: () => mockPortal.on, inviteLink: ({ home }) => 'https://portal/?h=' + home } }));
jest.mock('../auth.js', () => ({ Auth: { getUser: () => ({ id: 5 }) } }));
const mockCopy = { ok: true, last: null };
jest.mock('../ui/share-invite.js', () => ({ copyText: (text) => { mockCopy.last = text; return Promise.resolve(mockCopy.ok); } }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'K' + n }));
jest.mock('../game/home-friends/qr.js', () => ({ qrCanvas: (link) => { const c = document.createElement('canvas'); c.dataset.link = link; return c; } }));

const { MSG } = require('@shared/protocol');
let createInvitePage, F;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ F } = require('../game/home-friends/state.js'));
  ({ createInvitePage } = require('../game/home-friends/invite-screen.js'));
});

const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const tick = () => new Promise(r => setTimeout(r, 20));
const info = (more) => mockNet.handlers.onReferralInfo({ code: 'HUOU7K', minLevel: 3, friends: [1, 2, 3], ...more });

describe('invite glue', () => {
  const back = jest.fn(), close = jest.fn();
  let page;
  beforeAll(() => { page = createInvitePage({ back, close }); document.body.append(page.el); });
  beforeEach(() => { mockNet.send.mockClear(); });

  it('shows "…" and asks the server for the info once when the page comes on screen', () => {
    page.show();
    expect(mockNet.send).toHaveBeenCalledWith(MSG.REFERRAL_INFO, {});
    expect(ui('invite').textContent).toContain('…');
    expect(ui('invite-link')).toBeNull();
  });

  it('the info arrives: gift line (sum of steps), count, link, code, QR, enter box', async () => {
    info();
    await tick();
    const txt = ui('invite').textContent;
    expect(txt).toContain('invite.gift{"coins":"K12","friend":"K2"}');
    expect(txt).toContain('invite.countOf{"n":3,');
    expect(txt).toContain('name:referral.steps.0.name');
    expect(txt).toContain('K7');
    expect(ui('invite-link').value).toBe(location.origin + '/?r=HUOU7K');
    expect(txt).toContain('HUO-U7K');
    expect(ui('invite').querySelector('canvas').dataset.link).toBe(location.origin + '/?r=HUOU7K');
    expect(ui('invite-code-field')).not.toBeNull();
    expect(ui('invite-share')).toBeNull(); // no share sheet in this browser
  });

  it('the same data writes nothing', () => {
    const mo = new MutationObserver(() => {});
    mo.observe(page.el, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    page.update();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('Copy link and Copy code copy the link and the raw code; a refused clipboard says so', async () => {
    ui('invite-copy-link').click();
    await tick();
    expect(mockCopy.last).toBe(location.origin + '/?r=HUOU7K');
    expect(ui('invite-copy-link').textContent).toContain('invite.copied');
    ui('invite-copy-code').click();
    await tick();
    expect(mockCopy.last).toBe('HUOU7K');
    mockCopy.ok = false;
    ui('invite-copy-code').click();
    await tick();
    expect(ui('invite-copy-code').textContent).toContain('invite.copyFail');
    mockCopy.ok = true;
  });

  it('Share opens the native share sheet with the link and the code text; a cancel is silent', async () => {
    navigator.share = jest.fn(() => Promise.reject(new Error('cancel')));
    page.update();
    ui('invite-share').click();
    await tick();
    expect(navigator.share).toHaveBeenCalledWith({ title: 'game.full', text: 'game.inviteShare{"code":"HUO-U7K"}', url: location.origin + '/?r=HUOU7K' });
    delete navigator.share;
    page.update();
  });

  it('typing cleans the code (upper case, letters and digits, 12 at most); a bad code is answered with no server call', () => {
    const f = ui('invite-code-field');
    f.value = 'ab-c1 2';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    expect(f.value).toBe('ABC12');
    ui('invite-redeem').click();
    expect(ui('invite').textContent).toContain('invite.enterBad');
    expect(mockNet.send).not.toHaveBeenCalled();
  });

  it('a good code goes to the server once, the button waits, the answer shows and unlocks; a double tap sends nothing more', () => {
    const f = ui('invite-code-field');
    f.value = 'HUOU7K';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    ui('invite-redeem').click();
    expect(mockNet.send).toHaveBeenCalledWith(MSG.REFERRAL_CLAIM, { code: 'HUOU7K' });
    expect(typeof F.entering).toBe('function');
    expect(ui('invite-redeem').disabled).toBe(true);
    ui('invite-redeem').click();
    expect(mockNet.send.mock.calls.filter(c => c[0] === MSG.REFERRAL_CLAIM).length).toBe(1);
    F.entering({ ok: true, inviter: { name: 'Mit' } });
    expect(F.entering).toBeNull();
    expect(ui('invite').textContent).toContain('invite.entered{"name":"Mit","coins":"K2"}');
    expect(ui('invite-redeem').disabled).toBe(false);
  });

  it('"not a newcomer any more" sends a plain friend request and shows it as ok', () => {
    const f = ui('invite-code-field');
    f.value = 'HUOU7K';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    ui('invite-redeem').click();
    F.entering({ ok: false, code: 'server-player.refWindow' });
    expect(mockNet.send).toHaveBeenCalledWith(MSG.HOME_FRIENDS, { op: 'ask', code: 'HUOU7K' });
    expect(ui('invite').textContent).toContain('invite.askSent');
  });

  it('a refusal shows the server\'s reason; Enter in the field redeems too', () => {
    const f = ui('invite-code-field');
    f.value = 'HUOU7K';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(mockNet.send).toHaveBeenCalledWith(MSG.REFERRAL_CLAIM, { code: 'HUOU7K' });
    F.entering({ ok: false, code: 'x', reason: 'Own code' });
    expect(ui('invite').textContent).toContain('Own code');
  });

  it('leaving (‹) forgets the answer and a pending redeem; coming back shows the page without it', () => {
    page.leave();
    page.show();
    expect(ui('invite').textContent).not.toContain('Own code');
    expect(F.entering).toBeNull();
  });

  it('‹ and ✕ reach the panel', () => {
    document.querySelector('[data-ui="invite"] .ui-back').click();
    expect(back).toHaveBeenCalledTimes(1);
    ui('invite-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('level too low: the need-level line instead of link, code and QR; the enter box stays', () => {
    info({ code: null, friends: null });
    expect(ui('invite').textContent).toContain('invite.needLevel{"level":3}');
    expect(ui('invite-link')).toBeNull();
    expect(ui('invite-copy-code')).toBeNull();
    expect(ui('invite').textContent).not.toContain('invite.count');
    expect(ui('invite-code-field')).not.toBeNull();
  });

  it('on a portal: the portal\'s own link, no code section, no enter box', async () => {
    mockPortal.on = true;
    info({ code: null });
    await tick();
    expect(ui('invite-link').value).toBe('https://portal/?h=5');
    expect(ui('invite-copy-code')).toBeNull();
    expect(ui('invite-code-field')).toBeNull();
    mockPortal.on = false;
  });
});
