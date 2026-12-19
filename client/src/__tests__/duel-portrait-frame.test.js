/** The portrait's frame keeps the whole head (the hair too) and the shoulders: the HUD plate and the VS screen showed the person cropped at the forehead. */
import { FRAME, HEAD } from '../game/duel/portrait-frame.js';

test.each([[1.8, 1], [1.8, 1.3], [2.1, 0.9]])('head fits (eyes %s, scale %s)', (face, k) => {
  for (const wide of [false, true]) {
    const f = FRAME(face, k, wide), top = f.y + f.span / 2, bottom = f.y - f.span / 2;
    expect(top).toBeGreaterThanOrEqual((face + HEAD) * k);       // the hair is in
    expect(top - (face + HEAD) * k).toBeLessThan(0.2 * k);        // not a tiny head in a big frame
    expect(bottom).toBeLessThan(face * k - 0.25 * k);             // down to the shoulders
  }
});
