/**
 * @jest-environment jsdom
 */
// The loss / draw screen's glue (game/duel/result.js board/settle) with the real view (ui/duellose-view.js) and the real dock:
// every callback reaches the match's own handler (✕ and "Về nhà" = the HUD's ✕, main = the HUD's main button),
// the HUD's end buttons are mirrored (text, disabled), and the same data writes nothing.
jest.mock('../game/duel/result.css', () => ({}), { virtual: true });
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'B' + n, formatGain: (n) => '+' + n }));
jest.mock('../ui/asset-url.js', () => ({ assetUrl: (n) => n }));
const mockQ = { quality: 'high' };
jest.mock('../game/settings.js', () => ({ Settings: { get: (k) => mockQ[k], set() {} } }));
jest.mock('../game/duel/art.js', () => ({ bigArt: () => false }));
jest.mock('../game/duel/sounds.js', () => ({ snd: jest.fn(), call: jest.fn() }));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { duel: {} } }));

const { snd } = require('../game/duel/sounds.js');
let R;
beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.matchMedia = global.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  R = require('../game/duel/result.js');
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
let env;
beforeEach(() => { document.body.replaceChildren(); snd.mockClear(); env = makeShow(); });

describe('duel end LOSE / DRAW glue', () => {
  it('a loss: the word, the pay chips, the parts line, the cheer and the reason; buttons come with hud.end; main, home and ✕ reach the HUD handlers once', async () => {
    const done = R.settle(env.show, { won: false, coins: 12000, xp: 8, parts: { end: 3000, match: 9000, hl: [] }, sub: 'duel.loseSub', why: 'duel.why_clock' }, 'duel.goOn');
    await flush(); await done;
    const text = ui('duellose').textContent;
    expect(text).toContain('duel.lose');
    expect(text).toContain('+12000');
    expect(text).toContain('+8 XP');
    expect(text).toContain('duel.partLose{"n":"B3000"} · duel.partJar{"n":"B9000"}');
    expect(text).toContain('duel.loseSub');
    expect(text).toContain('duel.why_clock');
    expect(snd).toHaveBeenCalledWith('lose_funny');
    await flush();
    expect(ui('duellose-main').textContent).toContain('duel.goOn');
    ui('duellose-main').click(); ui('duellose-main').click();
    expect(env.again).toHaveBeenCalledTimes(1);
    ui('duellose-home').click(); ui('duellose-close').click();
    expect(env.close).toHaveBeenCalledTimes(1);
  });
  it('before hud.end there are no buttons; a loss that paid nothing shows no pay line (never zeros)', async () => {
    R.board(env.show, { won: false, coins: 0, xp: 0, sub: 'duel.loseSub' });
    await flush();
    expect(ui('duellose-main').closest('[hidden]')).not.toBeNull();
    expect(ui('duellose').textContent).not.toMatch(/\+0/);
    expect(ui('duellose').querySelector('.dl-pay').hidden).toBe(true);
  });
  it('a draw: its own word and cheer, the draw sound; the rematch wait is mirrored and a refused rematch re-arms the button', async () => {
    R.board(env.show, { won: false, draw: true, coins: 500, xp: 0, sub: 'duel.drawSub' });
    expect(ui('duellose').textContent).toContain('duel.drawWord');
    expect(ui('duellose').textContent).toContain('duel.drawSub');
    expect(snd).toHaveBeenCalledWith('duel_tie');
    env.hud.end('duel.revenge');
    await flush();
    ui('duellose-main').click();
    expect(env.again).toHaveBeenCalledTimes(1);
    env.hud.over.firstChild.disabled = true; env.hud.over.firstChild.textContent = 'duel.revengeWait';
    await flush();
    expect(ui('duellose-main').disabled).toBe(true);
    env.hud.over.firstChild.disabled = false; env.hud.over.firstChild.textContent = 'duel.goOn';
    await flush();
    expect(ui('duellose-main').disabled).toBe(false);
    ui('duellose-main').click();
    expect(env.again).toHaveBeenCalledTimes(2);
  });
  it('the lesson / newcomer (no main text): home alone; a friend card over the foot passes its room to the view', async () => {
    env.show.endRoom = 100;
    R.board(env.show, { won: false, coins: 0, xp: 0, sub: 'duel.loseSub' });
    env.hud.end('');
    await flush();
    expect(ui('duellose-main').hidden).toBe(true);
    expect(ui('duellose-home').closest('[hidden]')).toBeNull();
    expect(document.querySelector('.rs-host').style.getPropertyValue('--rs-room')).toBe('112px');
  });
  it('same data writes nothing; free() takes the screen away and gives the table back; low quality = still', async () => {
    const res = R.board(env.show, { won: false, coins: 5000, xp: 0, sub: 'duel.loseSub' });
    await flush();
    const seen = [];
    const mo = new MutationObserver((l) => seen.push(...l));
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    res.set({}); res.set({ coins: 5000 });
    await flush();
    mo.disconnect();
    expect(seen).toHaveLength(0);
    res.free();
    expect(ui('duellose')).toBeNull();
    expect(env.root.classList.contains('rs-on')).toBe(false);
    expect(env.show.stage.hold).toBe(false);
    mockQ.quality = 'low';
    R.board(env.show, { won: false, coins: 0, xp: 0 });
    expect(ui('duellose').querySelector('.dl').classList.contains('dl-still')).toBe(true);
    mockQ.quality = 'high';
  });
});
