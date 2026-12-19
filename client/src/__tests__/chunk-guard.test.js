import { buildChanged } from '../chunk-guard.ts';

const page = (entry) => `<html><head><script type="module" crossorigin src="/assets/${entry}"></script></head></html>`;

describe('chunk-guard: only a changed build counts', () => {
  test('same entry script: not a new build (a chunk failed for another reason)', () => {
    expect(buildChanged(page('index-AAA.js'), '/assets/index-AAA.js')).toBe('');
  });
  test('another entry script: the new build id is returned', () => {
    expect(buildChanged(page('index-BBB.js'), '/assets/index-AAA.js')).toBe('/assets/index-BBB.js');
  });
  test('a page without an entry (an error page, offline shell) or an unknown running build: never a reload', () => {
    expect(buildChanged('<html>502</html>', '/assets/index-AAA.js')).toBe('');
    expect(buildChanged(page('index-BBB.js'), '')).toBe('');
  });
});
