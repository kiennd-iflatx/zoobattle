import { installZoomGuard } from '../ui/zoom-guard.js';

/** A document / window just big enough for the guard. */
function setup(scale) {
  const on = {}, meta = { content: 'width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover',
    setAttribute(k, v) { this.content = v; }, getAttribute() { return this.content; } };
  const doc = { addEventListener: (t, fn) => { on[t] = fn; }, querySelector: () => meta };
  const win = { setTimeout: (fn) => { fn(); return 1; }, visualViewport: { scale, addEventListener: (t, fn) => { on['vv:' + t] = fn; } } };
  return { g: installZoomGuard(doc, win), on, meta };
}

describe('zoom guard (iOS pinch / stuck zoom)', () => {
  it('cancels Safari pinch gestures', () => {
    const { on } = setup(1);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      let prevented = false;
      on[type]({ cancelable: true, preventDefault: () => { prevented = true; } });
      expect(prevented).toBe(true);
    }
  });
  it('sets the viewport again when the page is zoomed (back to maximum-scale=1)', () => {
    const { g, meta } = setup(1.6);
    expect(g.unzoom()).toBe(true);
    expect(meta.content).toBe('width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover');
  });
  it('a zoom seen on resize or after typing is undone; nothing at scale 1', () => {
    const z = setup(2);
    z.on['vv:resize']();
    expect(z.meta.content).toContain('maximum-scale=1,');
    const flat = setup(1);
    expect(flat.g.unzoom()).toBe(false);
  });
});
