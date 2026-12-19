/**
 * The QR picture of an invite link, drawn client-side. Loaded only when the invite screen opens (invite-screen.js).
 * Library: qrcode-generator 2.0.4 (MIT, Kazuhiko Arase), error correction M, a four-module quiet zone.
 */
import qrcode from 'qrcode-generator';

const WIDTH = 520; // canvas pixels (shown smaller by CSS): whole pixels per module, so edges stay sharp

/** A <canvas> with the code of `text`, or null when it does not fit. */
export function qrCanvas(text) {
  let q;
  try { q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make(); } catch { return null; }
  const n = q.getModuleCount(), quiet = 4, cell = Math.max(2, Math.floor(WIDTH / (n + 2 * quiet)));
  const size = (n + 2 * quiet) * cell, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  g.fillStyle = '#2b1d10';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
  return c;
}
