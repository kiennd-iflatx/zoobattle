/** toyGeo (game/flair/look-kit.js) never hands back null: a build mergeParts refuses still gives a geometry. */
let mockNull = false;
jest.mock('three/addons/utils/BufferGeometryUtils.js', () => ({
  mergeGeometries: list => (mockNull ? null : new (require('three').BoxGeometry)(1, 1, 1)),
  mergeVertices: g => g,
}));
jest.mock('../game/mounts.js', () => ({ mountFootprint: () => null }));
jest.mock('../game/ground-under.js', () => ({ groundUnder: () => 0 }));
jest.mock('../game/state.js', () => ({ getWorld: () => null, getEngine: () => null }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => false } }));
import { B } from '../engine/kit.js';
import { toyGeo } from '../game/flair/look-kit.js';

test('a build of one part still gives a geometry with colours', () => {
  const g = toyGeo('test-one', t => { B(0.2, 0.2, 0.2, 0xff0000, 0, 0, 0, t); });
  expect(g).toBeTruthy();
  expect(g.attributes.position.count).toBeGreaterThan(0);
});

test('a build whose merge fails (see-through shared material) is folded by hand', () => {
  const issues = [];
  global.window = { __zooReportIssue: undefined }; window.__zooReportIssue = (k, m) => issues.push([k, m]);
  mockNull = true;
  const g = toyGeo('test-fail', t => { B(0.2, 0.2, 0.2, 0x00ff00, 0, 0, 0, t); B(0.2, 0.2, 0.2, 0x0000ff, 1, 0, 0, t); });
  mockNull = false;
  expect(g).toBeTruthy();
  expect(issues.some(i => i[0] === 'toyGeo')).toBe(true);
  delete global.window;
});

test('an empty build gives a tiny box, never null', () => {
  expect(toyGeo('test-empty', () => {})).toBeTruthy();
});

import { isNoise } from '../report-issue.js';
test('error reporter ignores cross-origin "Script error." and extension frames', () => {
  expect(isNoise('Script error.', ':0:0')).toBe(true);
  expect(isNoise('Script error.', '')).toBe(true);
  expect(isNoise('x is null', 'at f (chrome-extension://abc/200.js:1:2)')).toBe(true);
  expect(isNoise('x', 'moz-extension://a/b.js:1:1')).toBe(true);
  expect(isNoise('x', 'safari-extension://a/b.js:1:1')).toBe(true);
  expect(isNoise('Cannot read properties of null', 'at enterGame (main.js:1:1)')).toBe(false);
  expect(isNoise('Script error.', 'https://zoo/main.js:10:5')).toBe(false);
});
