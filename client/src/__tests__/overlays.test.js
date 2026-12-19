/**
 * Overlay coordinator (client/src/ui/overlays.js): one main layer at a time.
 */
let O;
beforeAll(() => {
  global.window = { addEventListener() {} };
  O = require('../ui/overlays.js');
});
afterAll(() => { delete global.window; });

describe('overlays: main layers', () => {
  test('anyOpen counts only overlays that registered isOpen, and follows them', () => {
    let a = false, b = false;
    O.registerCloser(() => { a = false; }, () => a);
    O.registerCloser(() => { b = false; }); // a dock popover: not a main layer
    expect(O.anyOpen()).toBe(false);
    b = true;
    expect(O.anyOpen()).toBe(false);
    a = true;
    expect(O.anyOpen()).toBe(true);
    O.closeAllOverlays();
    expect(O.anyOpen()).toBe(false);
  });
  test('opening a main layer closes the rest and tells onLayerOpen (the chat folds); a popover does not', () => {
    let x = true, y = false, told = 0;
    const cx = O.registerCloser(() => { x = false; }, () => x);
    const pop = O.registerCloser(() => {});
    const cy = O.registerCloser(() => { y = false; }, () => y);
    O.onLayerOpen(() => { told++; });
    O.closeOthers(pop);
    expect(told).toBe(0);
    expect(x).toBe(false);
    x = true;
    O.closeOthers(cy); y = true;
    expect(told).toBe(1);
    expect(x).toBe(false);
    expect(O.anyOpen()).toBe(true);
    O.closeOthers(cx);
    expect(y).toBe(false);
  });
  test('a throwing isOpen counts as closed', () => {
    O.closeAllOverlays();
    O.registerCloser(() => {}, () => { throw new Error('half built'); });
    expect(O.anyOpen()).toBe(false);
  });
});
