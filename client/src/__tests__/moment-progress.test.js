import { newState, apply, inside, shown } from '../game/moment/progress.js';

test('progress shows only while the server keeps saying so, and never after joining', () => {
  const s = newState();
  apply(s, { op: 'start', kind: 'penguin' }, 0);
  expect(shown(s, 0)).toBeNull();
  apply(s, { op: 'prog', kind: 'penguin', t: 2.4, need: 6 }, 1);
  expect(shown(s, 1.2)).toEqual({ n: 2, need: 6 });
  expect(inside(s, 2)).toBe(false);          // the server stopped: out of the zone
  apply(s, { op: 'prog', kind: 'elephant', t: 1, need: 2 }, 2);
  expect(s.t).toBe(2.4);                      // another kind's message is ignored
  apply(s, { op: 'joined', kind: 'penguin', gain: 15000, full: true }, 3);
  expect(s.joined && s.full).toBe(true);
  apply(s, { op: 'prog', kind: 'penguin', t: 6, need: 6 }, 3.1);
  expect(shown(s, 3.1)).toBeNull();
  apply(s, { op: 'start', kind: 'banana' }, 4);
  expect(s.joined).toBe(false);
});
