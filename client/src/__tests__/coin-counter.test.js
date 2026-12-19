/** ui/coin-counter.js: whatever order set / claim / land / done come in, the chip ends at the server's number (L2-4). */
const mkEl = () => ({ isConnected: true, offsetParent: {}, hidden: false, style: { setProperty() {} }, classList: { add() {}, remove() {} }, append() {}, remove() {}, getClientRects: () => [1], getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10, right: 10, bottom: 10 }), querySelector: () => null, offsetWidth: 10, offsetHeight: 10, offsetTop: 0 });
jest.mock('../ui/dom.js', () => ({ el: () => mkEl() }));
jest.mock('../ui/icons.js', () => ({ setIcon: (e, _i, text) => { e.text = text; } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play() {} } }));
jest.mock('../game/profile-state.js', () => ({ Profile: { on() {}, state: null } }));
global.document = { body: { append() {} }, getElementById: () => null };
global.window = { addEventListener() {}, innerWidth: 800, innerHeight: 600 };

const { runFrameHooks } = require('../game/frame-hooks.js');
const { CoinCounter } = require('../ui/coin-counter.js');

let clock = 1000;
const nowSpy = jest.spyOn(performance, 'now').mockImplementation(() => clock);
/** Run frames for `ms` of fake time. */
const advance = ms => { for (let t = 0; t < ms; t += 16) { clock += 16; runFrameHooks(clock); } };
const bound = mkEl();
CoinCounter.bind(bound);
afterAll(() => nowSpy.mockRestore());
beforeEach(() => { CoinCounter.reset(); advance(8000); });

test('a rise with no burst rolls to the new number', () => {
  CoinCounter.set(1350000); advance(1000);
  CoinCounter.set(1450000); advance(1000);
  expect(CoinCounter.shown()).toBe(1450000);
});

test('the suspect: a burst claim pending that never lands holds the rise back only until it lets go', () => {
  CoinCounter.set(1350000); advance(500);
  const h = CoinCounter.claim(100000);
  CoinCounter.set(1450000); advance(600);
  expect(CoinCounter.shown()).toBe(1350000);     // held back while the burst is on its way (by design)
  advance(4000);                                  // nobody calls land() or done()
  expect(CoinCounter.shown()).toBe(1450000);     // the claim expired: the chip is at the server's number
  h.done();
});

test('the server number arrives after the claim was landed and finished', () => {
  CoinCounter.set(1350000); advance(500);
  const h = CoinCounter.claim(100000); h.land(100000, 0); h.done(); advance(1000);
  expect(CoinCounter.shown()).toBe(1350000);
  CoinCounter.set(1450000); advance(1500);
  expect(CoinCounter.shown()).toBe(1450000);
});

test('a claim bigger than the real rise never leaves the chip below the server number', () => {
  CoinCounter.set(1350000); advance(500);
  const h = CoinCounter.claim(300000);
  CoinCounter.set(1450000); advance(200); h.land(300000, 0); h.done(); advance(1500);
  expect(CoinCounter.shown()).toBe(1450000);
});

test('random order of set / claim / land / done: after the claims let go the chip shows the last number', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let run = 0; run < 300; run++) {
    CoinCounter.reset(); advance(4000);
    let actual = 1000000 + Math.floor(rnd() * 1000) * 1000;
    CoinCounter.set(actual); advance(300);
    const handles = [];
    for (let step = 0; step < 6; step++) {
      const r = rnd();
      if (r < 0.35) { actual += Math.floor(rnd() * 200) * 1000 + 1000; CoinCounter.set(actual); }
      else if (r < 0.6) handles.push(CoinCounter.claim(Math.floor(rnd() * 200) * 1000 + 1000));
      else if (r < 0.8 && handles.length) handles[Math.floor(rnd() * handles.length)].land(Math.floor(rnd() * 90) * 1000);
      else if (handles.length) handles[Math.floor(rnd() * handles.length)].done();
      else if (rnd() < 0.3) { actual = Math.max(0, actual - 5000); CoinCounter.set(actual); } // a small spend
      advance(Math.floor(rnd() * 900));
    }
    advance(6000);
    expect({ run, shown: CoinCounter.shown() }).toEqual({ run, shown: actual });
  }
});
