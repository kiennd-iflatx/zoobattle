/* Gallery proof of the redrawn game icons: every key that has new art, old 12x12 grid | new art, at 24 px and 48 px, on a light and a dark ground.
   Alone at /ui-gallery.html?screen=pixart (&part=N: the N-th set of 75 keys, 1-based, for one shot per page). Not in the game bundle. */
import { registerScreens } from './mount.js';
import { setPixArt, pixelIcon } from '../../ui/icons.js';
import { pixSprite } from '../../ui-packs/loader.js';
import sheetMap from '../../ui-packs/v1/icons/sheets/pix-map.json';

const PER_PART = 75;

/** One icon node with the old grid (art off) or the new art, sized `px`. */
function node(key, px, art) {
  setPixArt(art ? pixSprite : null);
  const n = pixelIcon(key);
  setPixArt(pixSprite);
  if (n) { n.style.width = px + 'px'; n.style.height = px + 'px'; n.style.display = 'inline-block'; }
  return n;
}

function pixartDemo() {
  let keys = Object.keys(sheetMap['96'].items).map((k) => k.replace(/^item-/, 'item:'));
  const part = Number(new URLSearchParams(location.search).get('part')) || 0;
  if (part) keys = keys.slice((part - 1) * PER_PART, part * PER_PART);
  const root = document.createElement('div');
  root.style.cssText = 'overflow:auto;background:#f6efdd;padding:8px;font:12px/1.2 sans-serif;color:#333;max-height:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 10px;';
  for (const key of keys) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const label = document.createElement('span');
    label.textContent = key;
    label.style.cssText = 'width:66px;overflow:hidden;text-overflow:ellipsis;';
    row.append(label);
    for (const px of [24, 48]) for (const art of [false, true]) {
      const n = node(key, px, art);
      if (n) row.append(n);
    }
    const dark = document.createElement('span');
    dark.style.cssText = 'background:#2c3140;padding:2px;display:inline-flex;';
    const d = node(key, 24, true);
    if (d) dark.append(d);
    row.append(dark);
    root.append(row);
  }
  return root;
}

registerScreens({ pixart: pixartDemo }, 'edge');
