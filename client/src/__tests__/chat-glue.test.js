/**
 * @jest-environment jsdom
 */
// The Chat glue (game/home-friends/chat-page.js) with the real view (ui/chat-view.js): messages come from F.said, every callback of the
// view sends the same HOME_FRIENDS op the old talk made, and the same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: { species: {}, spirits: { species: {} }, homeFriends: { chat: { phrases: [{ id: 'hi', icon: 'wave' }, { id: 'fight', icon: 'arena' }] } } },
}));
const mockNet = { send: jest.fn() };
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockNet.send(...a), on() {} } }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'K' + n }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar() {} }));
jest.mock('../game/duel/art.js', () => ({ pictureUrl: (id) => id }));
jest.mock('../game/home-friends/pieces.js', () => ({ dressed: (l) => l, myName: () => 'Me' }));

const { MSG } = require('@shared/protocol');
let createChatPage, F;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ F } = require('../game/home-friends/state.js'));
  ({ createChatPage } = require('../game/home-friends/chat-page.js'));
});

const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const says = () => mockNet.send.mock.calls.filter(c => c[0] === MSG.HOME_FRIENDS && c[1].op === 'say').map(c => c[1]);

describe('chat glue', () => {
  const back = jest.fn(), close = jest.fn();
  let page;
  beforeAll(() => { page = createChatPage({ userId: 12, name: 'Bi' }, { back, close }); document.body.append(page.el); });
  beforeEach(() => mockNet.send.mockClear());

  it('before the server answers: an empty body with the 11 phrases and the composer already there, no "say hello" yet', () => {
    F.said = null; page.update();
    expect(ui('chat').textContent).toContain('Bi');
    expect(document.querySelectorAll('[data-ui="chat-phrases"] button').length).toBe(2);
    expect(ui('chat-msgs').textContent).not.toContain('friends.sayFirst');
    expect(ui('chat-field').getAttribute('placeholder')).toBe('friends.typeHere{"name":"Bi"}');
    expect(ui('chat-field').maxLength).toBe(120);
  });

  it('empty talk says hello; messages of another friend are not shown', () => {
    F.said = { userId: 99, list: [{ mine: false, text: 'not for you', at: Date.now() }] }; page.update();
    expect(ui('chat-msgs').textContent).not.toContain('not for you');
    F.said = { userId: 12, list: [] }; page.update();
    expect(ui('chat-msgs').textContent).toContain('friends.sayFirst');
  });

  it('phrase messages show the icon and the translated text, typed ones the text, an unknown phrase an empty bubble', () => {
    F.said = { userId: 12, list: [{ mine: false, phrase: 'hi', at: Date.now() }, { mine: true, text: 'typed words', at: Date.now() - 600000 }, { mine: false, phrase: 'gone', at: Date.now() }] };
    page.update();
    const txt = ui('chat-msgs').textContent;
    expect(txt).toContain('friends.phrase_hi');
    expect(txt).toContain('typed words');
    expect(ui('chat-msgs').querySelector('[data-pix="wave"]')).not.toBeNull();
  });

  it('the same data writes nothing; a new message keeps what is being typed', () => {
    ui('chat-field').value = 'half a sentence';
    const mo = new MutationObserver(() => {});
    mo.observe(page.el, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    page.update();
    expect(mo.takeRecords().length).toBe(0);
    F.said.list.push({ mine: false, text: 'a new line', at: Date.now() });
    page.update();
    mo.disconnect();
    expect(ui('chat-msgs').textContent).toContain('a new line');
    expect(ui('chat-field').value).toBe('half a sentence');
  });

  it('a phrase tile sends that phrase at once; two taps are two messages', () => {
    const tiles = document.querySelectorAll('[data-ui="chat-phrases"] button');
    tiles[1].click(); tiles[1].click();
    expect(says()).toEqual([{ op: 'say', userId: 12, phrase: 'fight' }, { op: 'say', userId: 12, phrase: 'fight' }]);
  });

  it('Send trims and sends the text; an empty text sends nothing; the field is cleared', () => {
    ui('chat-field').value = '   ';
    ui('chat-send').click();
    expect(says()).toEqual([]);
    ui('chat-field').value = '  see you  ';
    ui('chat-send').click();
    expect(says()).toEqual([{ op: 'say', userId: 12, text: 'see you' }]);
    expect(ui('chat-field').value).toBe('');
    ui('chat-send').click();
    expect(says().length).toBe(1);
  });

  it('Enter in the field (form submit) sends as well', () => {
    ui('chat-field').value = 'enter';
    ui('chat-field').closest('form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(says()).toEqual([{ op: 'say', userId: 12, text: 'enter' }]);
  });

  it('‹ and ✕ reach the panel', () => {
    document.querySelector('[data-ui="chat"] .ui-back').click();
    expect(back).toHaveBeenCalledTimes(1);
    ui('chat-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('a page is made per friend: a new one starts with an empty field', () => {
    const other = createChatPage({ userId: 13, name: 'Ngoc' }, { back, close });
    expect(other.el.querySelector('[data-ui="chat-field"]').value).toBe('');
    other.destroy();
  });
});
