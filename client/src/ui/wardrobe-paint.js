/** The wardrobe's tile-picture scheduling and the panel dimming: plain functions (ui/wardrobe-stage.js uses them). */

const DIM = 0.62, EDGE_HEX = 0x4a3320; // the dimming round the panel: tokens.css --edge at this share, painted opaque by wardrobe.css from --wd-dim

/** How many pictures may start on this frame: none while the grid scrolls, one on a weak device (graphics level below High), else every free plate. */
export function paintsNow(now, quiet, isWeak, free) { return now < quiet ? 0 : Math.min(free, isWeak ? 1 : free); }
/** The dimming colour for a canvas colour, mixed in sRGB as CSS does (the edge brown at DIM over it). */
export function dimColour(hex) {
  const m = (a, b) => Math.round(a * (1 - DIM) + b * DIM);
  return '#' + [16, 8, 0].map(sh => m((hex >> sh) & 255, (EDGE_HEX >> sh) & 255).toString(16).padStart(2, '0')).join('');
}
/** The plate's one readback buffer (made once, the classic renderer fills it; WebGPU makes its own). */
export function readBuffer(plate) { return plate.buf || (plate.buf = new Uint8Array(plate.size * plate.size * 4)); }
/** Free what a picture holds. */
export function dropPicture(p) { if (p.url) URL.revokeObjectURL(p.url); p.url = null; p.img = null; }
/** Turn a painted canvas into a plain image (same pixels) and put it in the canvas' place in its tile; kept as `p.img` for the next time the tile is made (a canvas in a scrolling list is a compositing layer each on iOS Safari). */
export function settle(p, current) {
  p.canvas.toBlob(blob => {
    if (!blob || !current()) return;
    const img = new Image(), url = URL.createObjectURL(blob);
    img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.onload = () => {
      if (!current()) { URL.revokeObjectURL(url); return; }
      if (p.url) URL.revokeObjectURL(p.url);
      p.url = url; p.img = img;
      if (p.canvas.isConnected) p.canvas.replaceWith(img);
    };
    img.onerror = () => URL.revokeObjectURL(url); // the canvas stays
    img.src = url;
  }, 'image/png');
}
