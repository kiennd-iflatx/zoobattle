/**
 * @jest-environment jsdom
 */
// The notice lines (UI.toast → ui/toasts.js → ui/notices-view.js, the real view): the lines under the quest line, at most 2 on every screen class,
// a leading emoji becomes the icon box, repeats count, a key rewrites in place, toastOff takes a line off, the queue waits for a fade, the view
// takes no tap, and the same state writes nothing.
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../ui/icons.js', () => {
  const ALIAS = { '🪙': 'coin', '🏁': 'race', '🚩': 'flag' };
  const pixelIcon = (name) => { const key = ALIAS[name] || name; if (!key) return null; const s = document.createElement('i'); s.className = 'pix'; s.dataset.pix = key; return s; };
  return {
    hasIcon: (k) => !!ALIAS[k],
    pixelIcon,
    iconText: (text) => {
      const out = []; let last = 0;
      for (const m of String(text).matchAll(/🪙|🏁|🚩/gu)) {
        if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
        out.push(pixelIcon(m[0])); last = m.index + m[0].length;
      }
      if (last < text.length) out.push(document.createTextNode(text.slice(last)));
      return out;
    },
  };
});

const { createNoticesView } = require('../ui/notices-view.js');
const { createToasts } = require('../ui/toasts.js');
const { toastLimits } = require('../ui/notice-rules.js');
const { pixelIcon } = require('../ui/icons.js');

let view, toasts, small;
beforeEach(() => {
  jest.useFakeTimers();
  document.body.replaceChildren();
  small = false;
  view = createNoticesView({ t: (k) => k, tn: (k) => k, icon: pixelIcon });
  document.body.append(view.el);
  toasts = createToasts({ view, limits: () => toastLimits({ small }) });
});
afterEach(() => { jest.useRealTimers(); });

const pills = () => [...view.el.querySelectorAll('.ui-notice')];
const words = (n) => n.querySelector('.ui-notice-text').textContent;

test('empty: the stack has no children and takes no tap', () => {
  expect(pills()).toHaveLength(0);
  expect(view.el.getAttribute('aria-live')).toBe('polite');
  expect(view.el.querySelector('button,a,[data-act]')).toBeNull();
});

test('a leading emoji with a pixel icon goes to the icon box, the rest is the words', () => {
  toasts.toast('🪙 +150');
  expect(pills()).toHaveLength(1);
  expect(words(pills()[0])).toBe('+150');
  expect(pills()[0].querySelector('.ui-notice-icon [data-pix="coin"]')).not.toBeNull();
});

test('no leading icon: no icon box; an emoji in the middle stays inline; raw follows the words', () => {
  toasts.toast('Bi vừa tặng 🪙', 2400, ' hello');
  const n = pills()[0];
  expect(n.querySelector('.ui-notice-icon')).toBeNull();
  expect(n.querySelector('.ui-notice-text [data-pix="coin"]')).not.toBeNull();
  expect(words(n)).toContain('hello');
});

test('the same message again: one line with ×2 / ×3, its timer restarts', () => {
  toasts.toast('Thiếu xu');
  jest.advanceTimersByTime(2000);
  toasts.toast('Thiếu xu');
  expect(pills()).toHaveLength(1);
  expect(pills()[0].querySelector('.ui-notice-count').textContent).toBe('×2');
  jest.advanceTimersByTime(2000); // (2 s after the second: still up)
  expect(pills()).toHaveLength(1);
  toasts.toast('Thiếu xu');
  expect(pills()[0].querySelector('.ui-notice-count').textContent).toBe('×3');
});

test('a key rewrites the line in place (same node), toastOff takes it off and the fade ends it', () => {
  toasts.toast('+20 🪙', 2400, '', { key: 'sum' });
  const first = pills()[0];
  toasts.toast('+40 🪙', 2400, '', { key: 'sum' });
  expect(pills()).toHaveLength(1);
  expect(pills()[0]).toBe(first);
  expect(words(first)).toContain('+40');
  toasts.toastOff('sum');
  expect(first.classList.contains('is-leaving')).toBe(true);
  jest.advanceTimersByTime(300);
  expect(pills()).toHaveLength(0);
});

test('two lines at most on a desktop AND on a phone; the third waits, the oldest hurries, the queue moves after the fade', () => {
  for (const isSmall of [false, true]) {
    small = isSmall;
    view.destroy();
    document.body.replaceChildren();
    view = createNoticesView({ t: (k) => k, tn: (k) => k, icon: pixelIcon });
    document.body.append(view.el);
    toasts = createToasts({ view, limits: () => toastLimits({ small }) });
    toasts.toast('A'); toasts.toast('B'); toasts.toast('C');
    expect(pills().map(words)).toEqual(['A', 'B']);
    jest.advanceTimersByTime(1100); // (A hurried)
    expect(pills()[0].classList.contains('is-leaving')).toBe(true);
    jest.advanceTimersByTime(300);
    expect(pills().map(words)).toEqual(['B', 'C']);
    jest.advanceTimersByTime(5000);
    expect(pills()).toHaveLength(0);
  }
});

test('a phone line lives at most the phone time (2200 ms), a desktop line the time asked', () => {
  small = true;
  toasts.toast('Lobby', 5000);
  jest.advanceTimersByTime(2200 + 300);
  expect(pills()).toHaveLength(0);
  small = false;
  toasts.toast('Lobby2', 5000);
  jest.advanceTimersByTime(4000);
  expect(pills()).toHaveLength(1);
  jest.advanceTimersByTime(1300);
  expect(pills()).toHaveLength(0);
});

test('a surviving line keeps its node when the top one leaves (no replay of the entrance)', () => {
  toasts.toast('A', 1000); toasts.toast('B', 3000);
  const b = pills()[1];
  jest.advanceTimersByTime(1000);
  jest.advanceTimersByTime(300);
  expect(pills()).toHaveLength(1);
  expect(pills()[0]).toBe(b);
});

test('same state writes nothing', () => {
  let last = null;
  const spy = { update: (d) => { last = d; view.update(d); } };
  toasts = createToasts({ view: spy, limits: () => toastLimits({ small }) });
  toasts.toast('🏁 Sảnh đua', 5000); toasts.toast('B', 5000);
  const seen = new MutationObserver(() => {});
  seen.observe(view.el, { subtree: true, childList: true, attributes: true, characterData: true });
  view.update({ ...last, lines: last.lines.map(l => ({ ...l })) });
  view.update(last);
  expect(seen.takeRecords()).toHaveLength(0);
  seen.disconnect();
});
