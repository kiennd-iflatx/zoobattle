/**
 * @jest-environment jsdom
 */
// The Chuồng Linh Thú glue (game/linh-pen/pen-panel.js) with the real view (ui/pen-view.js) and the real dock host:
// every callback of the view reaches the same network message / handler the old panel used, same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    linhPen: { upgrades: [{ form: 'straw' }, { form: 'straw' }, { form: 'straw' }, { form: 'bamboo' }], speed: { perHour: 20000, freeMinutes: 5 }, straw: { cut: 0.08, perEgg: 3 } },
    spirits: { rarities: { rare: { egg: '#aaa' }, epic: { egg: '#bbb' }, legendary: { egg: '#ccc' } } },
  },
}));
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: jest.fn() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
const mockMap = { openMap: jest.fn() };
jest.mock('../game/duel/parts.js', () => ({ loadMap: () => Promise.resolve(mockMap) }));
const mockProfile = { state: { coins: 100000, finds: {} } };
jest.mock('../game/profile-state.js', () => ({ Profile: { get state() { return mockProfile.state; }, on() {} } }));
const mockFinds = { n: 4 };
jest.mock('../game/bag-rules.js', () => ({ findTotal: () => mockFinds.n }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => String(n) }));
jest.mock('../ui/star-pips.js', () => ({ progressOf: (c) => (c >= 9 ? { pips: 0, filled: 0, max: true, stars: 5, copies: c, goal: 0, next: 5 } : { pips: 4, filled: 2, max: false, stars: 2, copies: c, goal: 4, next: 3 }) }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../game/duel/pics.js', () => ({
  nameOf: (id) => id.toUpperCase(),
  picture: () => document.createElement('img'),
  eggIcon: () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.append(document.createElementNS('http://www.w3.org/2000/svg', 'path')); return s; },
}));
const mockGom = { busy: false, begin: jest.fn(), onChange: null };
jest.mock('../game/linh-pen/gom-xu.js', () => ({
  GomXu: { begin: (...a) => mockGom.begin(...a), busy: () => mockGom.busy, jarShown: () => null, set onChange(f) { mockGom.onChange = f; } },
}));
const mockFeed = { food: true, menu: jest.fn() };
jest.mock('../game/linh-pen/linh-feed.js', () => ({ hasFood: () => mockFeed.food, feedMenu: (...a) => mockFeed.menu(...a) }));

const { Network } = require('../network.js');
const { Sound } = require('../audio/sound.js');
const { UI } = require('../ui/hud.js');
const { MSG } = require('@shared/protocol');
let PenPanel, closeAllOverlays;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  jest.spyOn(performance, 'now').mockReturnValue(1000);
  ({ PenPanel } = require('../game/linh-pen/pen-panel.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});
beforeEach(() => {
  Network.send.mockClear(); Sound.play.mockClear(); UI.toast.mockClear(); mockMap.openMap.mockClear(); mockGom.begin.mockClear(); mockFeed.menu.mockClear();
  mockGom.busy = false; mockFeed.food = true; mockFinds.n = 4; mockProfile.state = { coins: 100000, finds: {} };
});

const card = (id, rarity, stars, copies, rate) => ({ id, rarity, stars, copies, rate });
const NOW = 1000000;
const view = (o = {}) => ({
  now: NOW, home: true, level: 1, next: { lv: 2, price: 3000, slots: 6, jarHours: 12, dailyCap: 5000, hatch: 0.9 },
  jar: 500, jarCap: 1000, rate: 0, jarHours: 10, paid: 0, dailyCap: 2000,
  slots: 3, beasts: [card('fox', 'rare', 2, 3, 100)], others: [card('owl', 'epic', 1, 1, 200)],
  eggs: [
    { id: 1, rarity: 'rare', at: NOW - 3600000, hatchAt: NOW + 7200000, straw: 0 },
    { id: 2, rarity: 'epic', at: NOW - 9999999, hatchAt: NOW - 1000, straw: 1 },
  ],
  nestMax: 4, perks: { coins: 1, hatch: 1, nest: 0, dup: 0, star: 0 }, straw: { cut: 0.08, perEgg: 3 }, fed: { fox: { m: 1 } }, feed: { mealCap: 3, bondMax: 5 },
  walkMax: 2, walkNow: ['fox'], walkAuto: false, shop: { left: 2, perDay: 3, price: { rare: 300, epic: 600, legendary: 1400 } },
  ...o,
});
const root = () => document.querySelector('[data-ui="pen"]');
const dockEl = () => root().closest('.ui-dock');
const isOpen = () => dockEl().style.display !== 'none';
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const egg = (id) => root().querySelector(`.pn-egg[data-id="${id}"]`);
const beast = (id) => root().querySelector(`.pn-beast[data-id="${id}"]`);
const lit = (id) => !!beast(id) && beast(id).classList.contains('pn-hl');
const rowMain = (id) => beast(id).querySelector('[data-ui="pen-row-main"]');
const sent = (op) => Network.send.mock.calls.filter(([m, p]) => m === MSG.HOME_PEN && p.op === op).map(([, p]) => p);

const goTab = (i) => root().querySelectorAll('.ui-tabs-folder .ui-tab')[i].click(); // (0 Thú, 1 Trứng, 2 Chợ)
function open(v = view(), opts) {
  PenPanel.open(opts);
  PenPanel.heard(v);
  goTab(0);
}
afterEach(() => { PenPanel.close(); mockFeed.food = true; });

describe('pen glue: opening and closing', () => {
  it('starts closed (F5 opens nothing by itself); opening asks the server and shows the opening line until the view comes', () => {
    expect(isOpen()).toBe(false);
    PenPanel.open();
    expect(isOpen()).toBe(true);
    expect(sent('open')).toHaveLength(1);
    expect(root().querySelector('.pn-opening')).not.toBeNull();
    PenPanel.heard(view());
    expect(root().querySelector('.pn-opening')).toBeNull();
    expect(ui('pen-collect')).not.toBeNull();
  });
  it('the ✕, Esc/another panel (closeOthers) and PenPanel.close() all close it', () => {
    open();
    ui('pen-close').click();
    expect(isOpen()).toBe(false);
    open();
    closeAllOverlays();
    expect(isOpen()).toBe(false);
    open();
    PenPanel.close();
    expect(PenPanel.isOpen).toBe(false);
  });
});

describe('pen glue: every callback reaches the same message as the old panel', () => {
  it('collect: plays the coin show once (squash first), sends collect; no second press while the show runs', () => {
    open();
    ui('pen-collect').click();
    expect(mockGom.begin).toHaveBeenCalledTimes(1);
    expect(sent('collect')).toHaveLength(1);
    mockGom.busy = true;
    PenPanel.heard(view());
    expect(ui('pen-collect').disabled).toBe(true); // (grey while the coins fly)
    ui('pen-collect').click();
    expect(sent('collect')).toHaveLength(1);
  });
  it('collect is grey when the day is done or the chest is empty', () => {
    open(view({ paid: 2000 }));
    expect(ui('pen-collect').disabled).toBe(true);
    PenPanel.heard(view({ jar: 0 }));
    expect(ui('pen-collect').disabled).toBe(true);
  });
  it('upgrade: the first tap asks "sure?" (no message), the second within 3 s buys; after 3 s it is back to the price', () => {
    jest.useFakeTimers();
    try {
      open();
      const btn = () => ui('pen-upgrade');
      const label = btn().textContent;
      btn().click();
      expect(sent('upgrade')).toHaveLength(0);
      expect(btn().textContent).toContain('pen.levelSure');
      jest.advanceTimersByTime(3100);
      expect(btn().textContent).toBe(label);
      btn().click(); btn().click();
      expect(sent('upgrade')).toHaveLength(1);
    } finally { jest.useRealTimers(); }
  });
  it('upgrade short of coins: dimmed, a tap sends nothing and no "sure?" step', () => {
    mockProfile.state = { coins: 10, finds: {} };
    open();
    expect(ui('pen-upgrade').textContent).not.toContain('spend.missing'); // no standing red line
    ui('pen-upgrade').click();
    expect(ui('pen-upgrade').textContent).toContain('spend.missing'); // a tap flashes "short n" in the button
    expect(sent('upgrade')).toHaveLength(0);
  });
  it('upgrade into a new look family closes the panel (the pen rises in the world)', () => {
    open(view({ level: 3, next: { lv: 4, price: 3000, slots: 6, jarHours: 12, dailyCap: 5000, hatch: 0.9 } }));
    ui('pen-upgrade').click(); ui('pen-upgrade').click();
    expect(sent('upgrade')).toHaveLength(1);
    expect(isOpen()).toBe(false);
  });
  it('a visitor (not at home): upgrade, speed, straw and market are disabled, nothing is sent', () => {
    open(view({ home: false }));
    goTab(1);
    const e = egg(1).querySelectorAll('button');
    goTab(2);
    for (const b of [ui('pen-upgrade'), ...e.length ? [] : [], ...root().querySelectorAll('.pn-ware button')]) { expect(b.disabled).toBe(true); b.click(); }
    goTab(1);
    for (const b of egg(1).querySelectorAll('button')) { expect(b.disabled).toBe(true); b.click(); }
    expect(Network.send).toHaveBeenCalledTimes(1); // (only the 'open')
  });
  it('hatch: only a ready egg has Ấp nở; it sends hatch {egg}', () => {
    open();
    goTab(1);
    expect(egg(2).querySelector('.pn-hatch')).not.toBeNull();
    expect(egg(1).querySelector('.pn-hatch')).toBeNull();
    egg(2).querySelector('.pn-hatch').click();
    expect(sent('hatch')).toEqual([{ op: 'hatch', egg: 2 }]);
  });
  it('speed: pays the live price (sends speed {egg}); short of coins sends nothing', () => {
    open();
    goTab(1);
    const speed = () => egg(1).querySelectorAll('button')[0];
    expect(speed().textContent).toContain('pen.speed'); // (2 h left: not free)
    speed().click();
    expect(sent('speed')).toEqual([{ op: 'speed', egg: 1 }]);
    Network.send.mockClear();
    mockProfile.state = { coins: 5, finds: {} };
    PenPanel.heard(view());
    expect(speed().textContent).not.toContain('spend.missing');
    speed().click();
    expect(speed().textContent).toContain('spend.missing');
    expect(sent('speed')).toHaveLength(0);
  });
  it('straw: spends a find (sends straw {egg}); no finds or all linings used sends nothing', () => {
    open();
    goTab(1);
    const straw = () => egg(1).querySelectorAll('button')[1];
    straw().click();
    expect(sent('straw')).toEqual([{ op: 'straw', egg: 1 }]);
    Network.send.mockClear();
    mockFinds.n = 0;
    PenPanel.heard(view());
    expect(straw().disabled).toBe(true);
    straw().click();
    expect(sent('straw')).toHaveLength(0);
    mockFinds.n = 4;
    PenPanel.heard(view({ eggs: [{ id: 1, rarity: 'rare', at: 0, hatchAt: NOW + 7200000, straw: 3 }] }));
    expect(straw().disabled).toBe(true);
  });
  it('market: each price button sends buyEgg {rarity}; short of coins sends nothing; sold out shows only the head', () => {
    open();
    goTab(2);
    const wares = () => [...root().querySelectorAll('.pn-ware button')];
    expect(wares()).toHaveLength(3);
    wares().forEach((b) => b.click());
    expect(sent('buyEgg').map((p) => p.rarity)).toEqual(['rare', 'epic', 'legendary']);
    Network.send.mockClear();
    mockProfile.state = { coins: 100, finds: {} };
    PenPanel.heard(view());
    wares().forEach((b) => b.click());
    expect(sent('buyEgg').map((p) => p.rarity)).toEqual([]);
    PenPanel.heard(view({ shop: { left: 0, perDay: 3, price: { rare: 300, epic: 600, legendary: 1400 } } }));
    expect(root().querySelector('.pn-shop')).toBeNull();
  });
});

describe('pen glue: the beast rows, feed and walk', () => {
  it('there is no beast card: a row is complete (state button, feed, walk, stars with their meaning)', () => {
    open();
    expect(ui('pen-sheet')).toBeNull();
    expect(root().querySelector('.pn-sh-grid')).toBeNull();
    const r = beast('owl');
    expect(rowMain('owl')).not.toBeNull();
    expect(r.querySelector('.pn-feed')).not.toBeNull();
    expect(r.querySelector('.pn-walkbtn')).not.toBeNull();
    expect(r.querySelector('.pn-starrow').getAttribute('title')).toContain('pen.mergeTip');
  });
  it('the row state button is a small icon button (no word): it puts a roaming beast in (put {id}); for one in the pen it lets it out (take {id})', () => {
    open();
    expect(rowMain('owl').textContent).toBe('');
    expect(rowMain('owl').getAttribute('aria-label')).toContain('pen.put');
    expect(rowMain('owl').querySelector('[data-pix="cage_shut"]')).not.toBeNull();
    rowMain('owl').click();
    expect(sent('put')).toEqual([{ op: 'put', id: 'owl' }]);
    expect(rowMain('fox').getAttribute('aria-label')).toContain('pen.take');
    expect(rowMain('fox').querySelector('[data-pix="cage_open"]')).not.toBeNull();
    rowMain('fox').click();
    expect(sent('take')).toEqual([{ op: 'take', id: 'fox' }]);
  });
  it('a full pen: the put button is grey with its reason in the title; a tap says it (toast) and sends nothing', () => {
    open(view({ slots: 1 }));
    expect(rowMain('owl').classList.contains('is-dim')).toBe(true);
    expect(rowMain('owl').getAttribute('title')).toContain('pen.fullHint');
    rowMain('owl').click();
    expect(sent('put')).toHaveLength(0);
    expect(UI.toast).toHaveBeenCalledWith('pen.fullHint');
  });
  it('a lit beast that is gone closes itself (a fresh view without it): nothing stays lit', () => {
    open();
    PenPanel.openSheet('owl');
    expect(lit('owl')).toBe(true);
    PenPanel.heard(view({ others: [] }));
    expect(beast('owl')).toBeNull();
    PenPanel.heard(view());
    expect(lit('owl')).toBe(false);
  });
  it('PenPanel.open({ beast }) opens the panel on tab Thú with that beast lit', () => {
    PenPanel.open({ beast: 'fox' });
    PenPanel.heard(view());
    expect(isOpen()).toBe(true);
    expect(lit('fox')).toBe(true);
  });
  it('feed with food: the bag\'s feed menu is asked; the panel stays', () => {
    open();
    beast('fox').querySelector('.pn-feed').click();
    expect(mockFeed.menu).toHaveBeenCalledWith({ isSpirit: true, type: 'fox' });
    expect(isOpen()).toBe(true);
  });
  it('feed with no food in the bag: the panel gets out of the way (then the menu says where food comes from)', () => {
    mockFeed.food = false;
    open();
    beast('fox').querySelector('.pn-feed').click();
    expect(mockFeed.menu).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });
  it('a beast that holds all its meals cannot be fed', () => {
    open(view({ fed: { fox: { m: 3, full: 1 } } }));
    expect(beast('fox').querySelector('.pn-feed').disabled).toBe(true);
  });
  it('walk: the paw adds this beast to the walking ones (walk {ids}) or removes it; ON is a pressed paw', () => {
    open();
    expect(beast('fox').querySelector('.pn-walkbtn').getAttribute('aria-pressed')).toBe('true');
    expect(beast('owl').querySelector('.pn-walkbtn').getAttribute('aria-pressed')).toBe('false');
    beast('owl').querySelector('.pn-walkbtn').click();
    expect(sent('walk')).toEqual([{ op: 'walk', ids: ['fox', 'owl'] }]);
    Network.send.mockClear();
    beast('fox').querySelector('.pn-walkbtn').click();
    expect(sent('walk')).toEqual([{ op: 'walk', ids: [] }]);
  });
  it('walk, squad full: the other paws are grey WITH the reason in their title; a tap on one shows that toast and sends nothing', () => {
    open(view({ walkNow: ['fox', 'owl'], walkMax: 2, others: [card('owl', 'epic', 1, 1, 200), card('cat', 'rare', 1, 1, 10)] }));
    const paw = beast('cat').querySelector('.pn-walkbtn');
    expect(paw.classList.contains('is-dim')).toBe(true);
    expect(paw.getAttribute('title')).toContain('pen.walkFull');
    expect(paw.disabled).toBe(false);
    paw.click();
    expect(sent('walk')).toHaveLength(0);
    expect(UI.toast).toHaveBeenCalledWith('pen.walkFull{"max":2}');
    expect(beast('owl').querySelector('.pn-walkbtn').classList.contains('is-dim')).toBe(false); // (a walking one is never grey)
  });
  it('toggling the paw never moves a row: the same rows in the same order, and the one hint line above them keeps its text length', () => {
    const rows = () => [...root().querySelectorAll('.pn-beast')].map((r) => r.dataset.id);
    const hintLen = () => root().querySelector('.pn-beast').closest('.ui-section').querySelector('.ui-hint-text').textContent.length;
    open(view({ walkNow: [], walkAuto: true, walkMax: 2 }));
    const before = rows(), len = hintLen();
    for (const now of [['fox'], ['fox', 'owl'], ['owl'], []]) {
      PenPanel.heard(view({ walkNow: now, walkAuto: now.length === 0, walkMax: 2 }));
      expect(rows()).toEqual(before);
      expect(Math.abs(hintLen() - len)).toBeLessThanOrEqual(2); // ("(1/2)" vs "(0/2)": the digits only)
    }
  });
  it('the star level is ONE row of lit stars only; the merge progress is a "have/goal" counter, never star pips; the last star has none', () => {
    open(view({ others: [card('owl', 'epic', 3, 3, 200), card('cat', 'rare', 5, 9, 10)] }));
    const r = beast('owl').querySelector('.pn-starrow');
    expect(r.querySelectorAll('.ui-stars')).toHaveLength(1);
    expect(r.querySelectorAll('.ui-star')).toHaveLength(3); // (star 3: three lit, no empty ones)
    expect(r.querySelectorAll('.ui-star.is-on')).toHaveLength(3);
    expect(r.querySelector('.pn-merge').textContent).toContain('pen.mergeCount{"have":3,"goal":4}');
    expect(r.getAttribute('title')).toContain('pen.mergeTip{"have":3,"goal":4,"star":3}');
    const top = beast('cat').querySelector('.pn-starrow');
    expect(top.querySelector('.pn-merge')).toBeNull();
    expect(top.getAttribute('title')).toContain('pen.starsMax');
  });
  it('the top strip: the chest is the bar row (bar, Gom xu) then ONE small rate line under it, with no coin picture of its own', () => {
    open();
    const chest = root().querySelector('.pn-chest');
    expect([...chest.children].map((c) => c.className.split(' ').find((x) => /^(pn-bar|pn-sub|pn-collect)$/.test(x)))).toEqual(['pn-bar', 'pn-sub', 'pn-collect']);
    expect(chest.querySelector('.pn-sub .ui-hint-ico')).toBeNull();
    expect(root().querySelector('.pn-chest .ui-stars')).toBeNull(); // (no merge pips leak into the header)
  });
});

describe('pen glue: a tap on a beast in the yard (the panel opens on tab Thú, the row is lit) and the unhappy paths', () => {
  it('a tap on a beast in the world opens the panel on tab Thú with that row lit; its state button works and the panel stays', () => {
    PenPanel.openSheet('owl');
    expect(isOpen()).toBe(true);
    expect(sent('open')).toHaveLength(1);
    PenPanel.heard(view());
    expect(lit('owl')).toBe(true);
    expect(ui('pen').contains(beast('owl'))).toBe(true);
    rowMain('owl').click();
    expect(sent('put')).toEqual([{ op: 'put', id: 'owl' }]);
    expect(lit('owl')).toBe(false);
    expect(isOpen()).toBe(true);
  });
  it('the row shows on tab Thú even when another tab was chosen; a tap while open uses the same panel', () => {
    open(view());
    ui('pen').querySelectorAll('.ui-tabs-folder .ui-tab')[1].click();
    expect(ui('pen').querySelector('.pn-egg') || ui('pen').querySelector('.ui-section')).not.toBeNull();
    PenPanel.openSheet('fox');
    expect(lit('fox')).toBe(true);
    expect(isOpen()).toBe(true);
  });
  it('an egg given while open shows at once (addEgg), the view that follows brings the rest', () => {
    open(view({ eggs: [] }));
    goTab(1);
    expect(root().querySelectorAll('.pn-egg')).toHaveLength(0);
    PenPanel.addEgg({ id: 9, rarity: 'rare', at: 0, hatchAt: NOW + 5000000, straw: 0 });
    expect(root().querySelectorAll('.pn-egg')).toHaveLength(1);
  });
  it('the same view fed again writes nothing to the DOM', () => {
    const v = view();
    open(v);
    beast('owl').click();
    const mo = new MutationObserver(() => {});
    mo.observe(root(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    PenPanel.heard(v);
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
  });
});

describe('pen glue: the egg nest', () => {
  it('no egg: ONE friendly block (picture, the line, a button to the hunting map) and no empty slots, no "+"', () => {
    open(view({ eggs: [] }));
    goTab(1);
    expect(root().querySelector('.pn-nestblock')).not.toBeNull();
    expect(root().querySelector('.pn-nestblock').textContent).toContain('pen.eggsNone');
    expect(root().querySelectorAll('.pn-hole')).toHaveLength(0);
    expect(root().querySelector('.ui-tile-plus')).toBeNull();
    expect(root().textContent).not.toContain('+');
  });
  it('the map button closes the panel and opens the hunting map', async () => {
    open(view({ eggs: [] }));
    goTab(1);
    ui('pen-egg-map').click();
    expect(isOpen()).toBe(false);
    await new Promise((r) => setTimeout(r, 0));
    expect(mockMap.openMap).toHaveBeenCalledWith(false);
  });
  it('some eggs: the eggs and the free slots as dashed outlines (a count of free ones, nothing to tap)', () => {
    open(view({ nestMax: 4 })); // (two eggs in the view)
    goTab(1);
    expect(root().querySelector('.pn-nestblock')).toBeNull();
    expect(root().querySelectorAll('.pn-egg')).toHaveLength(2);
    expect(root().querySelectorAll('.pn-hole')).toHaveLength(2);
    expect(root().querySelector('.ui-tile-plus')).toBeNull();
    PenPanel.heard(view({ nestMax: 6 }));
    expect(root().querySelectorAll('.pn-hole')).toHaveLength(4);
  });
});

describe('the merge show words sit under the panels (CSS stacking: the stray "10/16 → ★5" pill over the open pen)', () => {
  const fs = require('fs');
  const path = require('path');
  const css = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf8');
  const tokens = {}; for (const m of css('../ui-packs/v1/tokens.css').matchAll(/--ui-z-([a-z0-9-]+):\s*(-?\d+);/g)) tokens[m[1]] = Number(m[2]);
  it('.mg is below the panel layer', () => {
    const mg = /\.mg\s*\{[^}]*z-index:\s*var\(--ui-z-([a-z0-9-]+)\)/.exec(css('../game/spirit-fx/merge.css'));
    expect(mg).not.toBeNull();
    expect(tokens[mg[1]]).toBeLessThan(tokens.panel);
  });
});

describe('pen texts (kept from the old phone test)', () => {
  const vi = require('../../../shared/i18n/vi/pen.json');
  const en = require('../../../shared/i18n/en/pen.json');
  it('keeps its explanations short in both languages and has no egg paragraph left', () => {
    for (const pack of [vi, en]) {
      expect(pack.eggsNote).toBeUndefined();
      for (const k of ['shopLeft', 'perksNone', 'levelNext']) expect(pack[k].length).toBeLessThanOrEqual(80);
    }
  });
});
