/** decoded.js: the match's big paintings as bitmaps; where the browser cannot flip / premultiply them the answer is null (the plain image path). */
import { bitmapOf } from '../game/duel/decoded.js';

describe('decoded bitmaps', () => {
  afterEach(() => { delete global.createImageBitmap; });

  test('no createImageBitmap: null, nothing fetched', async () => {
    global.fetch = jest.fn();
    expect(await bitmapOf('/duel/ui/a.webp')).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('the answer is kept per address', async () => {
    const a = bitmapOf('/duel/ui/b.webp'), b = bitmapOf('/duel/ui/b.webp');
    expect(a).toBe(b);
  });
});
