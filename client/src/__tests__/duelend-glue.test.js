/**
 * @jest-environment jsdom
 */
// The win screen's glue (game/duel/result.js board/settle, prize.js victory, keep-card.js) with the real view (ui/duelend-view.js) and the real dock:
// every callback reaches the match's own handler (✕ and "Về nhà" = the HUD's ✕, main = the HUD's main button, a pick = take(id), the sign-in card),
// the HUD's end buttons are mirrored (text, disabled), and the same data writes nothing.
jest.mock('../game/duel/result.css', () => ({}), { virtual: true });
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'B' + n, formatGain: (n) => '+' + n }));
jest.mock('../ui/asset-url.js', () => ({ assetUrl: (n) => n }));
const mockStore = { duelKeepAsked: false };
jest.mock('../game/settings.js', () => ({ Settings: { get: (k) => mockStore[k], set: (k, v) => { mockStore[k] = v; } } }));
jest.mock('../game/duel/art.js', () => ({ bigArt: () => false }));
jest.mock('../game/duel/sounds.js', () => ({ snd: jest.fn(), call: jest.fn() }));
jest.mock('../game/duel/pics.js', () => ({ nameOf: (id) => 'Name ' + id, pictureOf: (c, cls) => { const i = document.createElement('img'); i.className = cls; return i; } }));
const mockInfo = { openCard: jest.fn(), closeCard: jest.fn() };
jest.mock('../game/duel/parts.js', () => ({ loadInfo: () => Promise.resolve(mockInfo) }));
jest.mock('../game/duel/carry.js', () => ({ signing: jest.fn(() => Promise.resolve()) }));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { duel: {} } }));
jest.mock('@shared/duel/cards', () => ({ beastCard: (g, id) => ({ id, kind: 'beast', eggs: 1 }) }));
const mockStars = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 3 };
jest.mock('@shared/duel/homes', () => ({ starProgress: (d, n) => ({ stars: mockStars[Math.min(n, 5)], max: n >= 5, goal: 4 }) }));
const mockAuth = { user: { device: true }, loginGoogle: jest.fn() };
jest.mock('../auth.js', () => ({ Auth: { getUser: () => mockAuth.user, loginGoogle: () => mockAuth.loginGoogle(), canPortalLogin: () => false, portalLogin: jest.fn() } }));
jest.mock('../portal/index.js', () => ({ Portal: { externalLogin: () => true } }));

const { snd, call } = require('../game/duel/sounds.js');
const { signing } = require('../game/duel/carry.js');
let R, P, K;
beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.matchMedia = global.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  R = require('../game/duel/result.js');
  P = require('../game/duel/prize.js');
  K = require('../game/duel/keep-card.js');
});

const flush = () => new Promise((r) => setTimeout(r, 0));
const canvas = () => { const c = document.createElement('canvas'); return c; };
function makeShow() {
  const root = document.createElement('section'); root.className = 'duel';
  document.body.append(root);
  const first = document.createElement('button'), last = document.createElement('button');
  const again = jest.fn(), close = jest.fn();
  first.addEventListener('click', again); first.textContent = 'again';
  const shut = document.createElement('button'); shut.addEventListener('click', close);
  const over = document.createElement('div'); over.hidden = true; over.append(first, last);
  root.append(over);
  const hud = {
    root, over, shut, vs: [], plates: [{ face: canvas(), name: { textContent: 'Nana' } }, { face: canvas(), name: { textContent: 'Gau' } }],
    paintFace() {}, hideBars: jest.fn(),
    end(a = 'duel.again') { first.textContent = a; first.hidden = !a; last.textContent = 'duel.home'; over.hidden = false; },
  };
  const show = { hud, hands: jest.fn(), layHands: jest.fn(), handShow: 1, stage: { hold: false }, clock: { wait: () => Promise.resolve() }, endRoom: 0, result: null };
  return { show, root, hud, again, close };
}
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const cells = () => [...document.querySelectorAll('[data-ui="duelend-beast"]')];
let env;
beforeEach(() => { document.body.replaceChildren(); mockStore.duelKeepAsked = false; mockAuth.user = { device: true }; mockAuth.loginGoogle.mockClear(); snd.mockClear(); call.mockClear(); signing.mockClear(); env = makeShow(); });

describe('duel end WIN glue: no beast to keep', () => {
  it('shows the word and the pay; the buttons come only when hud.end() shows its own; main and home reach the HUD handlers', async () => {
    const done = R.settle(env.show, { won: true, coins: 5000, xp: 30, parts: { end: 3000, match: 2000, hl: [] }, why: 'duel.nocatch_fun' }, 'duel.goOn');
    await flush(); await done;
    expect(ui('duelend').textContent).toContain('duel.win');
    expect(ui('duelend').textContent).toContain('+5000');
    expect(ui('duelend').textContent).toContain('+30 XP');
    expect(ui('duelend').textContent).toContain('duel.partWin{"n":"B3000"} · duel.partJar{"n":"B2000"}');
    expect(ui('duelend').textContent).toContain('duel.nocatch_fun');
    expect(cells()).toHaveLength(0);
    await flush();
    expect(ui('duelend-main').textContent).toContain('duel.goOn');
    expect(ui('duelend-main').closest('[hidden]')).toBeNull();
    ui('duelend-main').click(); ui('duelend-main').click();
    expect(env.again).toHaveBeenCalledTimes(1); // (a double tap reaches the game once)
    ui('duelend-home').click(); ui('duelend-close').click();
    expect(env.close).toHaveBeenCalledTimes(1); // (✕ and Về nhà: fired once)
  });
  it('before hud.end the buttons are hidden; a rematch wait (disabled main) is mirrored and a new text re-arms it', async () => {
    R.board(env.show, { won: true, coins: 0, xp: 0 });
    await flush();
    expect(ui('duelend-main').closest('[hidden]')).not.toBeNull();
    env.hud.end('duel.revenge');
    await flush();
    expect(ui('duelend-main').closest('[hidden]')).toBeNull();
    expect(ui('duelend-main').disabled).toBe(false);
    env.hud.over.firstChild.disabled = true; env.hud.over.firstChild.textContent = 'duel.revengeWait';
    await flush();
    expect(ui('duelend-main').disabled).toBe(true);
    expect(ui('duelend-main').textContent).toContain('duel.revengeWait');
    env.hud.over.firstChild.disabled = false; env.hud.over.firstChild.textContent = 'duel.goOn';
    await flush();
    expect(ui('duelend-main').disabled).toBe(false);
    ui('duelend-main').click();
    expect(env.again).toHaveBeenCalledTimes(1);
  });
  it('a watched match: the word names the winner; a lesson (no main text) leaves home alone', async () => {
    R.board(env.show, { won: false, watch: true, coins: 0, xp: 0 });
    expect(ui('duelend').textContent).toContain('duel.watchWins{"name":"Gau"}');
    env.hud.end('');
    await flush();
    expect(ui('duelend-main').hidden).toBe(true);
    expect(ui('duelend-home').closest('[hidden]')).toBeNull();
  });
  it('same data writes nothing; free() takes the screen away and gives the table back', async () => {
    const res = R.board(env.show, { won: true, coins: 5000, xp: 0 });
    await flush();
    const seen = [];
    const mo = new MutationObserver((l) => seen.push(...l));
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    res.set({}); res.set({ coins: 5000 });
    await flush();
    mo.disconnect();
    expect(seen).toHaveLength(0);
    expect(env.root.classList.contains('rs-on')).toBe(true);
    expect(env.show.stage.hold).toBe(false); // (the hands go first)
    await new Promise((r) => setTimeout(r, 330));
    expect(env.show.stage.hold).toBe(true);
    res.free();
    expect(ui('duelend')).toBeNull();
    expect(env.root.classList.contains('rs-on')).toBe(false);
    expect(env.show.stage.hold).toBe(false);
    expect(env.show.result).toBeNull();
  });
});

describe('duel end WIN glue: the chooser (prize.js victory)', () => {
  const won = (have) => ({ ids: ['bear', 'fox', 'owl'], coins: 5000, xp: 10, have: () => have.v, onHave: (f) => { have.hook = f; } });
  it('draws one cell per beast, the chip comes when the server has told what is owned, one pick calls take once', async () => {
    const have = { v: null };
    const take = jest.fn(() => Promise.resolve({ stars: 2, fresh: false, starUp: true, copies: 2 }));
    const run = P.victory(env.show, won(have), take);
    await flush();
    expect(cells().map((c) => c.dataset.id)).toEqual(['bear', 'fox', 'owl']);
    expect(ui('duelend').textContent).toContain('duel.choose');
    expect(ui('duelend').querySelectorAll('.dz-one')).toHaveLength(3); // (the newcomer's guide finds the cards)
    expect(cells()[0].querySelector('img.dw-img')).not.toBeNull(); // (the beast's picture inside the kit card)
    have.v = { bear: 0, fox: 2, owl: 5 }; have.hook();
    await flush();
    const text = cells().map((c) => c.textContent);
    expect(text[0]).toContain('duel.pickNewInline');
    expect(text[1]).toContain('duel.pickCopy{"have":3,"goal":4}');
    expect(text[2]).toContain('duel.pickSpare');
    cells()[1].click(); cells()[0].click(); cells()[1].click();
    const id = await run;
    expect(id).toBe('fox');
    expect(take).toHaveBeenCalledTimes(1);
    expect(take).toHaveBeenCalledWith('fox');
    expect(call).toHaveBeenCalledWith('fox');
    expect(signing).toHaveBeenCalledWith(env.show, { coins: 5000 });
    expect(ui('duelend').querySelector('.dz-one')).toBeNull(); // (nothing is left to choose)
    // the buttons are not there while choosing; they come with hud.end after the choice
    expect(ui('duelend-home').closest('[hidden]')).not.toBeNull();
    env.hud.end('duel.goOn');
    await flush();
    expect(ui('duelend-home').closest('[hidden]')).toBeNull();
  });
  it('after the pick: the chosen card is centred in the tray and opens its detail card on a tap (the pick stays locked); the map stars live inside the panel; an empty word block takes no room', async () => {
    mockInfo.openCard.mockClear(); mockInfo.closeCard.mockClear();
    env.show.mapStars = { head: 'duelmap.starsGot{"n":2} \u00b7 place', rows: [{ text: 'Win', why: 'new', on: true, fresh: true }, { text: 'By turn 8', why: 'not yet', on: false, fresh: false }] };
    const run = P.victory(env.show, won({ v: null }), () => Promise.resolve({ stars: 1, fresh: true }));
    await flush();
    expect(ui('duelend').querySelector('.dw-got').hidden).toBe(false); // (the map stars are the block's content)
    cells()[1].click();
    expect(await run).toBe('fox');
    await flush();
    const chosen = cells().find((c) => c.dataset.id === 'fox');
    expect(chosen.dataset.state).toBe('selected');
    chosen.click();
    await flush();
    expect(mockInfo.openCard).toHaveBeenCalledTimes(1);
    expect(mockInfo.openCard.mock.calls[0][1].id).toBe('fox');
    cells().find((c) => c.dataset.id === 'bear').click();
    expect(mockInfo.openCard).toHaveBeenCalledTimes(1); // (the others stay locked)
    const got = ui('duelend').querySelector('.dw-got');
    expect(got.querySelectorAll('.dw-msrow')).toHaveLength(2);
    expect(got.querySelector('.dw-msrow.on.fresh')).not.toBeNull();
    expect(got.querySelector('.dw-msrow.off')).not.toBeNull();
    expect(document.querySelector('.dmr')).toBeNull(); // (no card floats over the panel any more)
    expect(env.root.querySelector(':scope > .dmr')).toBeNull();
    env.show.result.set({ mapStars: null });
    expect(ui('duelend').querySelector('.dw-got').hidden).toBe(true); // (nothing to say: no block)
    env.show.result.free();
    expect(mockInfo.closeCard).toHaveBeenCalled();
  });
  it('both hands leave the table under the panel: a hand shown is put away, one left peeking at the bottom edge (handShow 0, peek set) is laid away too', async () => {
    env.show.hands.mockClear(); env.show.layHands.mockClear();
    R.board(env.show, { won: true, coins: 1, xp: 1 });
    expect(env.show.hands).toHaveBeenCalledWith(false, null, 240);
    env.show.result.free();
    env.show.handShow = 0; env.show.peek = 'fight';
    R.board(env.show, { won: true, coins: 1, xp: 1 });
    expect(env.show.peek).toBeNull();
    expect(env.show.layHands).toHaveBeenCalledWith(240);
  });
  it('the content stays hidden until the screen\'s pack rules are loaded (unstyled pictures filled the panel for a moment before it opened)', async () => {
    P.victory(env.show, { ids: ['bear', 'fox', 'owl'], coins: 1, xp: 1 }, () => new Promise(() => {}));
    expect(document.querySelector('.dw').style.visibility).toBe('hidden');
    await flush();
    expect(document.querySelector('.dw').style.visibility).toBe('');
  });
  it('no answer from the server (take gives null): the screen still goes on', async () => {
    const run = P.victory(env.show, won({ v: null }), () => Promise.resolve(null));
    await flush();
    cells()[0].click();
    expect(await run).toBe('bear');
  });
  it('✕ before choosing is the HUD ✕ (the game takes the first beast there)', async () => {
    P.victory(env.show, won({ v: null }), () => new Promise(() => {}));
    await flush();
    ui('duelend-close').click();
    expect(env.close).toHaveBeenCalledTimes(1);
  });
  it('the sign-in card: only for a guest, once, never over the choice; Để sau closes it, Đăng nhập signs in', async () => {
    const run = P.victory(env.show, won({ v: null }), () => Promise.resolve(null));
    await flush();
    cells()[0].click();
    await run;
    expect(K.keepCard(env.root)).toEqual(expect.any(Function));
    await flush();
    expect(ui('duelend-signin').closest('[hidden]')).toBeNull();
    expect(mockStore.duelKeepAsked).toBe(true);
    expect(K.keepCard(env.root)).toBeNull(); // (once a browser)
    ui('duelend-later').click();
    await flush();
    expect(ui('duelend-signin').closest('[hidden]')).not.toBeNull();
    mockStore.duelKeepAsked = false;
    K.keepCard(env.root);
    await flush();
    ui('duelend-signin').click();
    expect(mockAuth.loginGoogle).toHaveBeenCalledTimes(1);
    expect(ui('duelend-signin').closest('[hidden]')).not.toBeNull();
  });
  it('a signed-in player gets no sign-in card', async () => {
    mockAuth.user = { device: false };
    R.board(env.show, { won: true, coins: 0, xp: 0 });
    expect(K.keepCard(env.root)).toBeNull();
  });
});
