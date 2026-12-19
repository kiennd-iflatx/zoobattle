/**
 * Comic words over a plain spot (`{ g: { position } }`, no scene object) stay
 * their whole life; a word over a model taken off the scene goes with it. The spot's missing
 * `parent` once read as "left the scene", so "XỊT!" / "TRÁO!" over the tiles vanished the next frame.
 */
const made = [];
function fakeEl() {
  const el = { className: '', textContent: '', style: { setProperty() {} }, removed: false, append() {}, remove() { el.removed = true; } };
  made.push(el);
  return el;
}

describe('sfxText', () => {
  let sfx, THREE;
  beforeAll(() => {
    global.document = { createElement: fakeEl, body: { append() {} } };
    global.window = { innerWidth: 800, innerHeight: 600, addEventListener() {} };
    THREE = require('three');
    sfx = require('../ui/sfx-text.js');
  });
  afterAll(() => { delete global.document; delete global.window; });
  afterEach(() => { sfx.clearSfxText(); made.length = 0; });

  it('keeps a word over a plain spot until it is over', () => {
    sfx.sfxText({ g: { position: new THREE.Vector3(1, 0, 2) } }, 'XỊT!', 'water', 2.2);
    const word = made.find(e => e.textContent === 'XỊT!');
    sfx.updateSfxText();
    expect(word.removed).toBe(false);
  });

  it('drops the word of a model taken off the scene', () => {
    const scene = new THREE.Group(), g = new THREE.Group();
    scene.add(g);
    sfx.sfxText({ g }, 'BZZZT!');
    const word = made.find(e => e.textContent === 'BZZZT!');
    sfx.updateSfxText();
    expect(word.removed).toBe(false);
    scene.remove(g);
    sfx.updateSfxText();
    expect(word.removed).toBe(true);
  });
});
