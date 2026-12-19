import { walkingNow, walkAfter } from '../game/linh-pen/walk-rules.js';

describe('walk rules', () => {
  const auto = { walk: [], walkNow: ['a', 'b', 'c'], walkAuto: true, walkMax: 3 };
  test('the walking set is the effective one, the default included', () => {
    expect(walkingNow(auto)).toEqual(['a', 'b', 'c']);
    expect(walkingNow({ walk: ['x'], walkMax: 3 })).toEqual(['x']);
  });
  test('tapping an ON beast on the default removes only it; the others keep walking', () => {
    expect(walkAfter(auto, 'b')).toEqual(['a', 'c']);
  });
  test('an OFF beast is added with room, refused (null) when full', () => {
    expect(walkAfter({ ...auto, walkNow: ['a'] }, 'z')).toEqual(['a', 'z']);
    expect(walkAfter(auto, 'z')).toBeNull();
  });
});
