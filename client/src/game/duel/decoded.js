/**
 * The big paintings of the match (the table, the shape sheet) decoded off the main thread, before the match: a texture made from
 * an <img> is decoded again on the main thread at its first draw (0.7 s each on a weak device, the match's first hitches); an
 * ImageBitmap is already pixels, so the upload is a copy. Made already flipped (and premultiplied when asked) because a browser
 * ignores a texture's flipY / premultiply for a bitmap. Where the browser does not do that (an old Safari), `bitmapOf` gives
 * null and the plain image path stays as it was.
 */
const made = new Map();
let can = null;

/** Whether this browser honours `imageOrientation: 'flipY'` and `premultiplyAlpha` (one 1 x 2 picture drawn back, once). */
function supported() {
  if (can) return can;
  return can = (async () => {
    try {
      if (typeof createImageBitmap !== 'function') return false;
      const c = document.createElement('canvas'); c.width = 1; c.height = 2;
      const g = c.getContext('2d');
      g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(0, 1, 1, 1);
      const blob = await new Promise(done => c.toBlob(done, 'image/png'));
      const b = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' });
      g.clearRect(0, 0, 1, 2); g.drawImage(b, 0, 0); b.close();
      return g.getImageData(0, 0, 1, 1).data[2] > 200; // the blue half is on top: flipped
    } catch (_) { return false; }
  })();
}

/** @param {boolean} [low] fetched at low priority (the warm-up)
 * @returns {Promise<ImageBitmap | null>} the picture at `url`, flipped and premultiplied; null where that cannot be had (cached) */
export function bitmapOf(url, low = false) {
  let p = made.get(url);
  if (!p) {
    p = supported().then(async ok => {
      if (!ok) return null;
      const res = await fetch(url, low ? { priority: 'low' } : undefined); // (warm.js asks politely)
      if (!res.ok) return null;
      return createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' });
    }).catch(() => null);
    made.set(url, p);
  }
  return p;
}
