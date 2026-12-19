/** The animal card must close when the PLAYER walks away, never because the animal wandered off. */
jest.mock('../game/player.js', () => ({ app: { player: { g: { position: { x: 0, z: 0 } } } } }));
import { tie } from '../game/leash.js';
import { app } from '../game/player.js';

describe('leash', () => {
  beforeEach(() => { jest.useFakeTimers(); app.player.g.position.x = 0; });
  afterEach(() => jest.useRealTimers());

  test('a live anchor that wanders away closes the popup (the old animal-card bug)', () => {
    const an = { x: 2, z: 0 }; const away = jest.fn();
    tie('t1', () => an, { radius: 10, onAway: away });
    an.x = 30; jest.advanceTimersByTime(300);
    expect(away).toHaveBeenCalled();
  });

  test('a fixed anchor stays while the player stands still, closes when they walk off', () => {
    const an = { x: 2, z: 0 }; const away = jest.fn();
    tie('t2', () => an, { radius: 10, onAway: away, fixed: true });
    an.x = 30; jest.advanceTimersByTime(300);
    expect(away).not.toHaveBeenCalled();
    app.player.g.position.x = 40; jest.advanceTimersByTime(300);
    expect(away).toHaveBeenCalled();
  });
});
