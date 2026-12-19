/**
 * Pixel films baked off the main thread (pixel-fx.js warmPixelFxSoon): the vendored pixelfx library draws every frame
 * of an effect at full size, hundreds of ms for a blast (seconds on a slow phone), which held the game up when done
 * between frames. Same rules as the page (pixel-fx-rules.js bakeFilm), so the film is the same, block for block.
 * In: { key, id, opts }  Out: { key, film } (its frames' buffers transferred) or { key, error }.
 */
import { bakeFilm, hasPixelFx, registerPixelFx, libIdOf } from './pixel-fx-rules.js';
import { CATALOG } from '../vendor/pixelfx/catalog.js';

self.onmessage = async (e) => {
  const { key, id, opts } = e.data || {};
  try {
    if (!hasPixelFx(id)) {
      const load = CATALOG[libIdOf(id)];
      if (!load) throw new Error(`pixel fx ${id}`);
      registerPixelFx(id, await load());
    }
    const film = bakeFilm(id, opts);
    self.postMessage({ key, film }, film.frames.map(f => f.buffer));
  } catch (err) {
    self.postMessage({ key, error: String((err && err.message) || err) });
  }
};
