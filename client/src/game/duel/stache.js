/**
 * The moustache prank on the duel's flat pictures (cards on the table, lists, the map): a beast of mine that a friend gave a
 * moustache at home (home-friends/teases.js wears it on the 3D beast) wears one here too, for as long as the prank lasts.
 * home-friends answers the hook `prank.stache(id)`; without that plug-in nobody does and nothing is drawn. A Cà khịa bandage of
 * mine goes the same way (hook `khia.mine(id)`, game/ca-khia).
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

/** My beast `id` wears a Cà khịa bandage now (hook `khia.mine`, answered by game/ca-khia; nobody answers without it). */
export const bandaged = id => !!id && Hooks.call('khia.mine', false, id);

/** A bandage on a painting: a white wrap across the brow, a crossed plaster on one cheek, one swollen eye ((x, y) the nose, w the face's width). */
export function drawBandage(g, x, y, w) {
  g.save();
  g.translate(x, y - w * 0.55); g.rotate(-0.12);
  g.fillStyle = '#b9ad98'; g.fillRect(-w * 0.62, -w * 0.1, w * 1.24, w * 0.24);
  g.fillStyle = '#fbf7ee'; g.fillRect(-w * 0.62, -w * 0.12, w * 1.24, w * 0.2);
  g.fillStyle = '#e4dccb'; for (let i = -2; i <= 2; i++) g.fillRect(i * w * 0.24 - w * 0.01, -w * 0.12, w * 0.03, w * 0.2);
  g.restore();
  g.save(); // the swollen eye
  g.fillStyle = '#9a6bd6'; g.beginPath(); g.arc(x + w * 0.24, y - w * 0.24, w * 0.12, 0, 7); g.fill();
  g.fillStyle = '#c4a6f0'; g.beginPath(); g.arc(x + w * 0.21, y - w * 0.27, w * 0.05, 0, 7); g.fill();
  g.restore();
  g.save(); // the crossed plaster
  g.translate(x - w * 0.3, y - w * 0.12);
  for (const a of [0.7, -0.7]) { g.save(); g.rotate(a); g.fillStyle = '#e8b07a'; g.fillRect(-w * 0.16, -w * 0.045, w * 0.32, w * 0.09); g.fillStyle = '#c98a52'; g.fillRect(-w * 0.03, -w * 0.045, w * 0.06, w * 0.09); g.restore(); }
  g.restore();
}

/** An <img> of the beast `id`: once it has loaded, the moustache (and a Cà khịa bandage) is drawn into it (a copy; the file stays as it is). */
export function stacheImage(img, id) {
  const st = stached(id), band = bandaged(id);
  if (!st && !band) return;
  img.addEventListener('load', () => {
    if (img.dataset.stache || !img.naturalWidth) return;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      if (st) drawStache(g, c.width / 2, c.height * 0.64, c.width * 0.3);
      if (band) drawBandage(g, c.width / 2, c.height * 0.64, c.width * 0.3);
      img.dataset.stache = '1';
      img.src = c.toDataURL('image/webp');
    } catch (e) { /* a picture that cannot be read back stays as it was */ }
  });
}
