/**
 * @jest-environment jsdom
 */
/** pixelIcon: one <img> from a cached bitmap; the text-colour icons stay SVG; no canvas falls back to SVG. */
import { pixelIcon, hasIcon, setPixArt, ALIASES } from '../ui/icons.js';
import pixMap from '../ui-packs/v1/icons/sheets/pix-map.json';

function fakeCanvas() {
  const ctx = { fillRect: jest.fn(), set fillStyle(v) {} };
  const orig = document.createElement.bind(document);
  const spy = jest.spyOn(document, 'createElement').mockImplementation((tag) => {
    const el = orig(tag);
    if (tag === 'canvas') { el.getContext = () => ctx; el.toDataURL = () => 'data:image/png;base64,AAAA'; spy.made = (spy.made || 0) + 1; }
    return el;
  });
  return { ctx, spy };
}

afterEach(() => jest.restoreAllMocks());

test('no canvas: inline SVG as before', () => {
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const n = pixelIcon('star');
  expect(n.tagName.toLowerCase()).toBe('svg');
  expect(n.getAttribute('class')).toBe('pix');
});

test('with a canvas: one span per icon, ONE sheet painted for all of them', () => {
  window.devicePixelRatio = 3; // another scale than the no-canvas test, so its (failed) sheet is not reused
  const { spy } = fakeCanvas();
  URL.createObjectURL = jest.fn(() => 'blob:sheet');
  const names = [...new Set(Object.values(ALIASES))];
  const made = names.map(n => pixelIcon(n)).filter(Boolean);
  const spans = made.filter(n => n.tagName === 'SPAN');
  expect(spans.length).toBeGreaterThan(100);
  expect(spans[0].className).toBe('pix');
  expect(spans[0].children.length).toBe(0);
  expect(spy.made).toBe(1);
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  const svgs = made.length - spans.length;
  console.log('colour icons on the sheet:', spans.length, 'text-colour icons kept as SVG:', svgs);
});

test('unknown name: null', () => {
  expect(pixelIcon('no-such-icon')).toBeNull();
});

describe('redrawn art (setPixArt)', () => {
  afterEach(() => setPixArt(null));
  test('a key the art draws: the same span.pix (the sheet as its background); the others keep the grid', () => {
    const seen = [];
    setPixArt((name) => { seen.push(name); return name === 'star' ? { url: 'sheet.webp', size: '100% 100%', pos: '0% 0%' } : null; });
    const star = pixelIcon('star');
    expect(star.tagName).toBe('SPAN');
    expect(star.className).toBe('pix');
    pixelIcon('heart'); // asked too, answered null: the old grid
    expect(seen).toEqual(expect.arrayContaining(['star', 'heart']));
  });
  test('an emoji alias asks for its icon name; text-colour icons never ask', () => {
    const seen = [];
    setPixArt((name) => { seen.push(name); return { url: 'u.webp', size: '1% 1%', pos: '0% 0%' }; });
    pixelIcon(Object.keys(ALIASES).find((e) => ALIASES[e] === 'star'));
    expect(seen).toEqual(['star']);
    const k = Object.values(ALIASES).find((n) => { const n2 = pixelIcon(n); return n2 && n2.tagName.toLowerCase() === 'svg'; });
    seen.length = 0;
    if (k) { expect(pixelIcon(k).tagName.toLowerCase()).toBe('svg'); expect(seen).toEqual([]); }
  });
  test('every key on the pix sheets is a real icon (item-x = item:x)', () => {
    const keys = Object.keys(pixMap['96'].items).map((k) => k.replace(/^item-/, 'item:'));
    expect(keys.length).toBeGreaterThan(80);
    expect(keys.filter((k) => !hasIcon(k))).toEqual([]);
    for (const px of ['32', '48', '64']) expect(Object.keys(pixMap[px].items)).toEqual(Object.keys(pixMap['96'].items));
  });
});
