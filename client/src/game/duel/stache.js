/**
 * The moustache prank on the duel's flat pictures (cards on the table, lists, the map): a beast of mine that a friend gave a
 * moustache at home (home-friends/teases.js wears it on the 3D beast) wears one here too, for as long as the prank lasts.
 * home-friends answers the hook `prank.stache(id)`; without that plug-in nobody does and nothing is drawn.
 */
import * as Hooks from '../feature-hooks.js';

/** The beast `id` wears a prank moustache now. */
export const stached = id => !!id && Hooks.call('prank.stache', false, id);

/** Two dark blocks, a little tilted, under the beast's nose: (x, y) the middle, w the width of the pair (a painting: pass the picture's size). */
export function drawStache(g, x, y, w) {
  const h = w * 0.2;
  g.save();
  for (const s of [-1, 1]) {
    g.save();
    g.translate(x + s * w * 0.25, y); g.rotate(s * -0.25);
    g.fillStyle = '#2b1a10'; g.fillRect(-w * 0.26, -h / 2, w * 0.52, h);
    g.fillStyle = '#4a2f1c'; g.fillRect(-w * 0.26, -h / 2, w * 0.52, h * 0.3);
    g.restore();
  }
  g.restore();
}

/** An <img> of the beast `id`: once it has loaded, the moustache is drawn into it (a copy; the file stays as it is). */
export function stacheImage(img, id) {
  if (!stached(id)) return;
  img.addEventListener('load', () => {
    if (img.dataset.stache || !img.naturalWidth) return;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      drawStache(g, c.width / 2, c.height * 0.64, c.width * 0.3);
      img.dataset.stache = '1';
      img.src = c.toDataURL('image/webp');
    } catch (e) { /* a picture that cannot be read back stays as it was */ }
  });
}
