/**
 * @jest-environment jsdom
 */
/** A trick card whose picture is missing never prints the word "null" (append(null) writes it): the question mark stands in. */
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../ui2/ref.js', () => ({ panelRef: () => null, uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui2/live.js', () => { const real = jest.requireActual('../ui2/live.js'); return { ...real, setClassName: (el, v) => { if (el.className !== v) el.className = v; } }; });
import { createMyBeastsView } from '../ui/mybeasts-view.js';

const noop = () => {};
test('a trick with no picture of its own: no "null" text anywhere, the fallback picture is drawn', () => {
  const asked = [];
  const icon = (n) => { asked.push(n); if (n === 'item:gone') return null; const s = document.createElement('i'); s.dataset.pix = n; return s; };
  const view = createMyBeastsView({ t: (k) => k, tn: (k) => k, icon, picture: () => null, comboIcon: () => null, close: noop, showTab: noop, selectDeck: noop, autoDeck: noop, tapPlace: noop, tapOwn: noop, longPress: noop, cancelPick: noop, setSort: noop, setFilter: noop, openCombo: noop, dexFilter: noop });
  document.body.append(view.el);
  const trick = { id: 'gone', kind: 'trick', name: 'Gone', trick: 'trap', icon: 'item:gone', eggs: 1 };
  view.update({ tab: 'deck', at: 0, set: [true, true, true], decks: [{ beasts: [], tricks: ['gone'] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }], own: [], tricks: [trick], filter: 'tricks', pick: null });
  expect(document.body.textContent).not.toContain('null');
  expect(document.querySelector('[data-act="place"][data-id="9"] i[data-pix="question"]')).not.toBeNull();
  view.destroy();
});
