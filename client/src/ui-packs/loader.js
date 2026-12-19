/**
 * Loads the look pack named by the boot game-data (`ui.pack`). Unknown id → v1.
 * tokens.css and look.css (and each `extends` base, base first) load before the first panel.
 * features/<screen>.css is discovered from the pack folders (not from pack.json) the first time
 * that screen opens. Icons are content-hashed. One pack id for the session; a failed pack
 * logs and falls back to v1.
 */
import gameData from '@shared/game-data';
import { createSession } from './session.js';
import { setPixArt } from '../ui/icons.js';
import { pickVariant, cssSizeOf, sheetPx, spriteStyle } from './icon-size.js';

/** Class that declares the JS-owned variables. JS writes them; this sheet only names them. */
const CONTRACT_CLASS = 'ui-js-contract';

const packMods = import.meta.glob('./*/pack.json', { eager: true, import: 'default' });
const tokenLoaders = import.meta.glob('./*/tokens.css');
const lookLoaders = import.meta.glob('./*/look.css');
const featureLoaders = import.meta.glob('./*/features/*.css');
const iconUrls = import.meta.glob('./*/icons/*.webp', { eager: true, query: '?no-inline', import: 'default' });
const variantUrls = import.meta.glob('./*/icons/*/*.webp', { eager: true, query: '?no-inline', import: 'default' });
const sheetMaps = import.meta.glob('./*/icons/sheets/map.json', { eager: true, import: 'default' });
const pixMaps = import.meta.glob('./*/icons/sheets/pix-map.json', { eager: true, import: 'default' });
const sheetUrls = import.meta.glob('./*/icons/sheets/*.webp', { eager: true, query: '?no-inline', import: 'default' });
/** Masters of the Space ring art are ~250 px, the rest 96 px. */
const masterPx = (name) => (/^space-/.test(name) ? 256 : 96);

function registry() {
  const out = {};
  for (const [file, pack] of Object.entries(packMods)) {
    const id = (pack && pack.id) || file.split('/')[1];
    out[id] = pack || { id };
  }
  if (!out.v1) out.v1 = { id: 'v1', files: ['tokens.css', 'look.css'] };
  return out;
}

function listed(id, name) {
  const pack = registry()[id];
  const files = (pack && pack.files) || [];
  return files.includes(name);
}

const session = createSession({
  registry,
  loadTokens: (id) => (listed(id, 'tokens.css') && tokenLoaders[`./${id}/tokens.css`]) || null,
  loadLook: (id) => (listed(id, 'look.css') && lookLoaders[`./${id}/look.css`]) || null,
  loadFeature: (id, screen) => featureLoaders[`./${id}/features/${screen}.css`] || null,
  icon: (id, name, px) => {
    const v = pickVariant(masterPx(name), px || cssSizeOf(name), typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    return (v && variantUrls[`./${id}/icons/${v}/${name}.webp`]) || iconUrls[`./${id}/icons/${name}.webp`] || '';
  },
  sprite: (id, name, px, dpr) => {
    if (!iconUrls[`./${id}/icons/${name}.webp`]) return undefined; // this pack does not draw it
    const cell = sheetPx(px || cssSizeOf(name), dpr);
    const sheet = sheetMaps[`./${id}/icons/sheets/map.json`];
    const url = sheetUrls[`./${id}/icons/sheets/${cell}.webp`];
    const css = url && sheet && sheet[cell] && spriteStyle(sheet[cell], cell, name);
    return css ? { url, size: css.size, pos: css.pos } : null;
  },
  warn: (...args) => console.warn(...args),
});

/**
 * A redrawn game icon (the old 12x12 pixel icons, drawn again in the pack's style) as a sprite cell: { url, size, pos },
 * or null when this key keeps its old pixel art. `name` is the icon key ('item:apple' as 'item-apple'); `cssPx` the size
 * it is drawn at. Sheets: icons/sheets/pix-<px>.webp + pix-map.json (scripts/icons-variants.py).
 */
export function pixSprite(name, cssPx, pack = 'v1') {
  const map = pixMaps[`./${pack}/icons/sheets/pix-map.json`];
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const cell = sheetPx(cssPx || 32, dpr);
  const sheet = map && map[cell];
  const css = sheet && spriteStyle(sheet, cell, name.replace(':', '-'));
  const url = css && sheetUrls[`./${pack}/icons/sheets/pix-${cell}.webp`];
  return url ? { url, size: css.size, pos: css.pos } : null;
}

export function loadPack(data) {
  return session.loadPack(data || gameData);
}

/** Lazy look for one screen. A child file loads after the base file of the same path. */
export function loadFeature(screen) {
  return session.loadFeature(screen);
}

/**
 * Hashed icon url, sized for this device (see icon-size.js); `cssPx` is the size it is drawn at, when the caller knows.
 * A name without variants gets the master. A child pack's file of the same name wins.
 */
export function iconUrl(name, cssPx) {
  return session.iconUrl(name, cssPx);
}

/**
 * A small icon as a sprite cell: { url, size, pos } to set as `background` (image, size, position), sized for this
 * device. Null for names that are not on a sheet (act-*, space-*, unknown): use iconUrl(name) for those.
 */
export function iconSprite(name, cssPx) {
  return session.iconSprite(name, cssPx, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
}

void CONTRACT_CLASS;
setPixArt(pixSprite);
