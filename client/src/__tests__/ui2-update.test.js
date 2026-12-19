/**
 * @jest-environment jsdom
 */
jest.mock('../ui2/ref.js', () => ({
  panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'),
  uiRef: () => null,
  uiRefAll: () => [],
  REF: {},
}));

const { button } = require('../ui2/button.js');
const { listen } = require('../ui2/live.js');
const { tabs, chip } = require('../ui2/tabs.js');
const { anchor } = require('../ui2/anchor.js');
const { label } = require('../ui2/label.js');
const { switchCtl, seg, slider, info } = require('../ui2/controls.js');
const { bar, timebar, count, dot, avatar, section, row, price, iconbtn, roundbtn, notice, noticeStack } = require('../ui2/widgets.js');
const { panel, dock } = require('../ui2/panel.js');
const { card } = require('../ui2/card.js');
const { list } = require('../ui2/list.js');
const { liveLine, progress, days, rankRow, rankBoard, facePin, btnGroup, bigCode, qrSlot, bubble, chipRow } = require('../ui2/parts.js');
const { tile, tileGrid } = require('../ui2/tiles.js');

beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});

function writes(handle, data) {
  const mo = new MutationObserver(() => {});
  mo.observe(handle.el, { attributes: true, childList: true, subtree: true, characterData: true });
  mo.takeRecords();
  handle.update(data);
  return mo.takeRecords();
}

const body = () => {
  const n = document.createElement('span');
  n.textContent = 'x';
  return n;
};
const block = body();

const cases = [
  ['button', { label: 'Go', kind: 'primary' }, button],
  ['tabs', { items: [{ id: 'a', label: 'One', selected: true }, { id: 'b', label: 'Two' }] }, tabs],
  ['chip', { label: 'Chip', pressed: true }, chip],
  ['anchor', { zone: 'tr', children: [] }, anchor],
  ['label', { text: 'Beast', x: 4, y: 8 }, label],
  ['switch', { checked: true, label: 'On' }, switchCtl],
  ['seg', { label: 'Quality', value: 'low', options: [['low', 'Low'], ['high', 'High']] }, seg],
  ['slider', { label: 'Master', value: 40, min: 0, max: 100, step: 5 }, slider],
  ['info', { text: 'Help text', label: 'Info', open: false }, info],
  ['bar', { value: 3, max: 10, label: 'XP' }, bar],
  ['timebar', { value: 0.5, label: 'Time' }, timebar],
  ['count', { text: 'x3' }, count],
  ['dot', { label: 'New' }, dot],
  ['avatar', { label: 'Nana', text: 'N' }, avatar],
  ['section', { title: 'Audio', body: [block] }, section],
  ['row', { id: 'r', title: 'Friend', sub: 'Online' }, row],
  ['price', { amount: '1500', have: 100, cost: 1500, short: 'Short' }, price],
  ['iconbtn', { label: 'Bag', src: 'bag.webp' }, iconbtn],
  ['roundbtn', { label: 'Hunt', src: 'hunt.webp', size: 'lg' }, roundbtn],
  ['notice', { icon: '!', text: 'Hello' }, notice],
  ['noticeStack', { items: [{ id: 'n', icon: '!', text: 'Hello' }] }, noticeStack],
  ['panel', { kind: 'full', title: 'Settings', ui: 'settings', body: 'Body' }, panel],
  ['card', { title: 'Card', body: 'Line' }, card],
  ['list', { rows: [{ id: 'a', title: 'A' }], emptyText: 'Empty' }, list],
  ['tile', { id: 't', name: 'Fox', swatch: 2, price: 1500 }, tile],
  ['liveLine', { text: 'Hi', tone: 'ok' }, liveLine],
  ['progress', { title: 'Do it', value: 1, max: 3, text: '1/3', state: 'ready' }, progress],
  ['days', { items: [{ id: 1, label: 'D1', text: '100', state: 'done' }] }, days],
  ['rankRow', { id: 'a', rank: '1', name: 'Nana', score: '9', me: true }, rankRow],
  ['rankBoard', { rows: [{ id: 'a', rank: '1', name: 'Nana', score: '9' }], emptyText: 'None' }, rankBoard],
  ['facePin', { text: 'N', online: true }, facePin],
  ['btnGroup', { items: [] }, btnGroup],
  ['bigCode', { label: 'Code', text: 'ABC' }, bigCode],
  ['qrSlot', { empty: 'Wait' }, qrSlot],
  ['bubble', { name: 'Nana', text: 'Hi', tail: true }, bubble],
  ['chipRow', { items: [], scroll: true }, chipRow],
  ['tileGrid', { items: [{ id: 't', name: 'Fox', swatch: 1 }] }, tileGrid],
];

describe('update(sameData) writes nothing', () => {
  test.each(cases)('%s', (_name, data, make) => {
    const handle = make(data);
    expect(handle.el && handle.el.nodeType).toBe(1);
    expect(writes(handle, data)).toEqual([]);
  });

  test('a real change still writes', () => {
    const data = { label: 'Go', kind: 'secondary' };
    const handle = button(data);
    expect(writes(handle, { label: 'Stop', kind: 'secondary' }).length).toBeGreaterThan(0);
  });

  test('keyed list and tile grid reuse rows', () => {
    const rows = list({ rows: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], emptyText: 'Empty' });
    const first = rows.el.children[0];
    rows.update({ rows: [{ id: 'b', title: 'B' }, { id: 'a', title: 'A' }], emptyText: 'Empty' });
    expect(rows.el.children[1]).toBe(first);
    const grid = tileGrid({ items: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
    const tileA = grid.el.children[0];
    grid.update({ items: [{ id: 'b', name: 'B' }, { id: 'a', name: 'A' }] });
    expect(grid.el.children[1]).toBe(tileA);
  });

  test('one panel listener reads data-act', () => {
    let hits = 0;
    const go = button({ label: 'Go', act: 'go', onClick: () => { hits += 1; } });
    const frame = panel({ kind: 'side', title: 'Side', ui: 'box', body: [go] });
    frame.el.querySelector('[data-act="go"]').click();
    expect(hits).toBe(1);
    const held = dock(frame);
    expect(held.el.classList.contains('ui-dock')).toBe(true);
  });
});

describe('price button short of coins (poor + shortText)', () => {
  let unlisten;
  beforeEach(() => { jest.useFakeTimers(); unlisten = listen(document.body); });
  afterEach(() => { unlisten(); document.body.replaceChildren(); jest.useRealTimers(); });
  const mk = (extra) => {
    const sent = [];
    const b = button({ kind: 'price', label: '1,700', shortText: 'Short 799', poor: true, onClick: () => sent.push(1), ...extra });
    document.body.append(b.el);
    return { b, sent, say: () => b.el.textContent };
  };
  it('stays grey and tappable, says the price, a tap flashes the short words and sends nothing', () => {
    const { b, sent, say } = mk();
    expect(b.el.disabled).toBe(false);
    expect(b.el.classList.contains('is-poor')).toBe(true);
    expect(say()).toBe('1,700');
    b.el.click();
    expect(say()).toBe('Short 799');
    jest.advanceTimersByTime(1000);
    b.el.click(); // a second tap restarts the timer
    jest.advanceTimersByTime(1000);
    expect(say()).toBe('Short 799');
    jest.advanceTimersByTime(700);
    expect(say()).toBe('1,700');
    expect(sent).toEqual([]);
  });
  it('coins arrive while flashing: the price is back at once and a tap works', () => {
    const { b, sent, say } = mk();
    b.el.click();
    b.update({ kind: 'price', label: '1,700', shortText: null, poor: false, onClick: () => sent.push(1) });
    expect(say()).toBe('1,700');
    b.el.click();
    expect(sent).toEqual([1]);
  });
  it('a disabled one does not flash; destroy leaves no timer', () => {
    const d = mk({ disabled: true });
    d.b.el.click();
    expect(d.say()).toBe('1,700');
    const { b } = mk();
    b.el.click();
    b.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });
});
