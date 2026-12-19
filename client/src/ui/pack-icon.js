/**
 * The `icon(name)` callback of the ui2 views (UI v2 glue): a designed pack icon (ui-packs/<pack>/icons) when the pack has
 * that name, else the game's own 12x12 pixel icon (ui/icons.js). A view asks by name and gets a NEW node each call.
 */
import { iconUrl, iconSprite } from '../ui-packs/loader.js';
import { pixelIcon } from './icons.js';

/** Names the pack draws (the interaction kinds and the shared HUD icons); everything else is a pixel icon. */
const PACK = new Set([
  'speaker', 'note', 'wand', 'ambient', 'person',
  'handshake', 'highfive', 'hug', 'dance', 'camera', 'pawprint', 'holdhands', 'piggyback', 'train',
]);

/**
 * A pack icon as ONE node. Small icons are a cell of a per-device sprite sheet (a span, the sheet as its background,
 * one download for all of them); act-* and space-* pictures are their own files (an img, lazy: shown one at a time).
 */
export function packIcon(name) {
  const sp = iconSprite(name);
  if (sp) {
    const el = document.createElement('span');
    el.className = 'pix';
    el.setAttribute('aria-hidden', 'true');
    el.style.background = `url("${sp.url}") ${sp.pos} / ${sp.size} no-repeat`;
    return el;
  }
  const img = document.createElement('img');
  img.className = 'pix';
  img.alt = '';
  /* the masters are 96 px: the attributes keep the box as before whichever size file the device gets */
  img.width = 96;
  img.height = 96;
  img.decoding = 'async';
  if (name.startsWith('act-')) img.loading = 'lazy';
  img.src = iconUrl(name);
  return img;
}

export function viewIcon(name) {
  return PACK.has(name) ? packIcon(name) : pixelIcon(name);
}
