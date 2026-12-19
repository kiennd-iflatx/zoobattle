/**
 * @jest-environment jsdom
 */
jest.mock('../ui2/ref.js', () => ({
  panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'),
  uiRef: () => null,
  uiRefAll: () => [],
  REF: {},
}));

const fs = require('fs');
const path = require('path');
const { button } = require('../ui2/button.js');
const { tabs } = require('../ui2/tabs.js');
const { anchor } = require('../ui2/anchor.js');
const { switchCtl, seg, slider } = require('../ui2/controls.js');
const { bar, count, avatar, row, price, iconbtn } = require('../ui2/widgets.js');
const { panel, dock } = require('../ui2/panel.js');
const { card } = require('../ui2/card.js');
const { list } = require('../ui2/list.js');
const { tile } = require('../ui2/tiles.js');
const { createSession } = require('../ui-packs/session.js');

beforeAll(() => {
  window.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});

function clickable(label) {
  let n = 0;
  let last = null;
  const b = button({ label, act: 'go', onClick: () => { n += 1; last = 'old'; } });
  return {
    b,
    get n() { return n; },
    set(fn) { b.update({ label, act: 'go', onClick: fn }); },
    fire() { b.el.click(); },
  };
}

describe('review: clicks, callbacks, data-ui, cue, seg, slider, destroy', () => {
  test('1. a button works in a panel, a card, a dock and an anchor', () => {
    const inPanel = clickable('Go');
    const frame = panel({ kind: 'side', title: 'Side', closeLabel: 'Close', body: [inPanel.b] });
    inPanel.fire();
    expect(inPanel.n).toBe(1);

    const inCard = clickable('Go');
    const held = card({ title: 'Card', action: inCard.b });
    inCard.fire();
    expect(inCard.n).toBe(1);
    expect(held.el.contains(inCard.b.el)).toBe(true);

    const inDock = clickable('Go');
    dock(inDock.b);
    inDock.fire();
    expect(inDock.n).toBe(1);

    const inAnchor = clickable('Go');
    anchor({ zone: 'tr', children: [inAnchor.b] });
    inAnchor.fire();
    expect(inAnchor.n).toBe(1);

    frame.el.querySelector('[data-act="go"]').click();
    expect(inPanel.n).toBe(2);
  });

  test('2. a callback-only update fires the new function and writes nothing', () => {
    let which = '';
    const b = button({ label: 'Go', onClick: () => { which = 'old'; } });
    const frame = panel({ kind: 'full', title: 'Box', closeLabel: 'Close', body: [b] });
    const mo = new MutationObserver(() => {});
    mo.observe(b.el, { attributes: true, childList: true, subtree: true, characterData: true });
    b.update({ label: 'Go', onClick: () => { which = 'new'; } });
    expect(mo.takeRecords()).toEqual([]);
    b.el.click();
    expect(which).toBe('new');

    let bought = '';
    const cost = price({ amount: '10', have: 20, cost: 10, onBuy: () => { bought = 'old'; } });
    card({ title: 'Shop', action: cost });
    cost.update({ amount: '10', have: 20, cost: 10, onBuy: () => { bought = 'new'; } });
    cost.el.click();
    expect(bought).toBe('new');

    let picked = '';
    const choices = seg({ label: 'Quality', value: 'a', options: [['a', 'A'], ['b', 'B']], onChange: () => { picked = 'old'; } });
    panel({ title: 'Seg', closeLabel: 'Close', body: [choices] });
    choices.update({ label: 'Quality', value: 'a', options: [['a', 'A'], ['b', 'B']], onChange: (v) => { picked = v; } });
    choices.el.querySelectorAll('button')[1].click();
    expect(picked).toBe('b');

    let tab = '';
    const pages = tabs({ items: [{ id: 'a', label: 'One', selected: true }, { id: 'b', label: 'Two' }], onPick: () => { tab = 'old'; } });
    panel({ title: 'Tabs', closeLabel: 'Close', body: [pages] });
    pages.update({ items: [{ id: 'a', label: 'One', selected: true }, { id: 'b', label: 'Two' }], onPick: (id) => { tab = id; } });
    pages.el.querySelectorAll('button')[1].click();
    expect(tab).toBe('b');
    expect(frame.el.contains(b.el)).toBe(true);
  });

  test('2b. a slider keeps its rail while dragging (fill share is a number with no min/max given)', () => {
    const s = slider({ label: 'Vol', value: 10 });
    const input = s.el.querySelector('input');
    input.value = '66';
    input.dispatchEvent(new Event('input'));
    expect(input.style.getPropertyValue('--ui-val')).toBe('66%');
  });

  test('3. data-ui is set and cleared on every builder', () => {
    const samples = [
      [switchCtl({ label: 'On', ui: 'sw' }), (h) => h.el],
      [slider({ label: 'Master', value: 1, ui: 'sl' }), (h) => h.el],
      [seg({ label: 'Q', value: 'a', options: [['a', 'A']], ui: 'sg' }), (h) => h.el],
      [tabs({ items: [{ id: 'a', label: 'One', ui: 'tab-a' }], ui: 'tabs' }), (h) => h.el],
      [row({ title: 'Friend', ui: 'row-1' }), (h) => h.el],
      [tile({ id: 't', name: 'Fox', ui: 'tile-1' }), (h) => h.el],
      [bar({ value: 1, max: 2, label: 'XP', ui: 'bar-1' }), (h) => h.el],
      [card({ title: 'Card', ui: 'card-1' }), (h) => h.el],
      [list({ rows: [], emptyText: 'None', ui: 'list-1' }), (h) => h.el],
      [count({ text: 'x1', ui: 'count-1' }), (h) => h.el],
      [avatar({ label: 'N', text: 'N', ui: 'av' }), (h) => h.el],
      [iconbtn({ label: 'Bag', ui: 'bag-btn' }), (h) => h.el],
    ];
    for (const [handle, root] of samples) {
      const el = root(handle);
      expect(el.getAttribute('data-ui')).toBeTruthy();
    }
    const btn = iconbtn({ label: 'Bag', ui: 'bag-btn' });
    expect(btn.el.getAttribute('data-ui')).toBe('bag-btn');
    btn.update({ label: 'Bag' });
    expect(btn.el.hasAttribute('data-ui')).toBe(false);
    const again = switchCtl({ label: 'On', ui: 'sw' });
    again.update({ label: 'On' });
    expect(again.el.hasAttribute('data-ui')).toBe(false);
  });

  test('4. the scroll cue stays on the body and survives a new body', () => {
    const p = panel({ kind: 'full', title: 'Full', closeLabel: 'Close', body: [document.createElement('p')] });
    const cue = p.el.querySelector('.ui-scrollcue');
    expect(cue.parentElement).toBe(p.bodyEl);
    const next = document.createElement('p');
    p.update({ kind: 'full', title: 'Full', closeLabel: 'Close', body: [next] });
    expect(p.el.querySelector('.ui-scrollcue')).toBe(cue);
    expect(p.bodyEl.contains(next)).toBe(true);

    const split = panel({
      kind: 'full', title: 'Split', closeLabel: 'Close', even: true,
      main: [document.createElement('p')], side: [document.createElement('p')],
    });
    expect(split.el.querySelectorAll('.ui-main .ui-scrollcue').length).toBe(0);
    expect(split.el.querySelectorAll('.ui-side .ui-scrollcue').length).toBe(0);
    expect(split.bodyEl.querySelector(':scope > .ui-scrollcue')).toBeTruthy();
  });

  test('5. a feature css loads from the glob, and a failure can be retried', async () => {
    const seen = [];
    let fail = true;
    const session = createSession({
      registry: () => ({ v1: { id: 'v1', files: ['tokens.css', 'look.css'] } }),
      loadTokens: () => async () => { seen.push('tokens'); },
      loadLook: () => async () => { seen.push('look'); },
      loadFeature: (_id, screen) => async () => {
        if (fail) { fail = false; throw new Error('css'); }
        seen.push(screen);
      },
      icon: () => '',
    });
    await session.loadPack({ ui: { pack: 'v1' } });
    await expect(session.loadFeature('settings')).rejects.toThrow('css');
    await session.loadFeature('settings');
    expect(seen).toEqual(['tokens', 'look', 'settings']);
    await session.loadFeature('settings');
    expect(seen).toEqual(['tokens', 'look', 'settings']);
    const loader = fs.readFileSync(path.join(__dirname, '../ui-packs/loader.js'), 'utf8');
    expect(loader).toMatch(/featureLoaders\[`\.\/\$\{id\}\/features\/\$\{screen\}\.css`\]/);
    expect(loader).not.toMatch(/files\.includes\(rel\)/);
  });

  test('8. seg rebuilds option values when the count stays the same', () => {
    let value = '';
    const s = seg({ label: 'Quality', value: 'low', options: [['low', 'Low'], ['high', 'High']], onChange: (v) => { value = v; } });
    panel({ title: 'Seg', closeLabel: 'Close', body: [s] });
    s.update({ label: 'Quality', value: 'low', options: [['quiet', 'Low'], ['loud', 'High']], onChange: (v) => { value = v; } });
    const buttons = s.el.querySelectorAll('button');
    expect(buttons[0].getAttribute('data-id')).toBe('quiet');
    buttons[0].click();
    expect(value).toBe('quiet');
    expect(buttons[0].getAttribute('aria-checked')).toBe('true');
  });

  test('9. a rejected slider value reverts after a drag', () => {
    const s = slider({ label: 'Master', value: 10, min: 0, max: 100 });
    const input = s.el.querySelector('input');
    input.value = '80';
    input.dispatchEvent(new Event('input'));
    expect(input.value).toBe('80');
    s.update({ label: 'Master', value: 10, min: 0, max: 100 });
    expect(input.value).toBe('10');
    expect(s.el.querySelector('output').textContent).toBe('10');
  });

  test('14. destroy releases the cue observers and the dock listener', () => {
    let dead = 0;
    const PrevMO = global.MutationObserver;
    const PrevRO = global.ResizeObserver;
    global.MutationObserver = class { observe() {} disconnect() { dead += 1; } takeRecords() { return []; } };
    global.ResizeObserver = class { observe() {} disconnect() { dead += 1; } unobserve() {} };
    const p = panel({ title: 'T', closeLabel: 'Close', body: 'x' });
    expect(dead).toBe(0);
    p.destroy();
    expect(dead).toBeGreaterThanOrEqual(2);
    p.destroy();
    expect(dead).toBeGreaterThanOrEqual(2);
    global.MutationObserver = PrevMO;
    global.ResizeObserver = PrevRO;

    let n = 0;
    const b = button({ label: 'Go', onClick: () => { n += 1; } });
    const d = dock(b);
    b.el.click();
    expect(n).toBe(1);
    d.destroy();
    b.el.click();
    expect(n).toBe(1);

    const settings = fs.readFileSync(path.join(__dirname, '../ui/settings-panel.js'), 'utf8');
    expect(settings).toMatch(/offs\.push\(Settings\.on/);
    expect(settings).toMatch(/view\.destroy\(\)/);
    expect(settings).toMatch(/host\.release/);
  });

  test('12. one pack id for the session, and a failure falls back to v1', async () => {
    const seen = [];
    const warns = [];
    const session = createSession({
      registry: () => ({
        v1: { id: 'v1', files: ['tokens.css'] },
        v2: { id: 'v2', files: ['tokens.css'] },
      }),
      loadTokens: (id) => async () => {
        seen.push(id);
        if (id === 'v2') throw new Error('missing');
      },
      loadLook: () => null,
      loadFeature: () => null,
      icon: (id, name) => (id === 'v1' && name === 'bag' ? 'v1/bag' : ''),
      warn: (...args) => { warns.push(args[0]); },
    });
    await session.loadPack({ ui: { pack: 'v2' } });
    expect(seen).toEqual(['v2', 'v1']);
    expect(session.packId()).toBe('v1');
    expect(warns[0]).toBe('[ui] pack failed to load');
    await session.loadPack({ ui: { pack: 'v2' } });
    expect(seen).toEqual(['v2', 'v1']);
    expect(session.iconUrl('bag')).toBe('v1/bag');
  });
});
