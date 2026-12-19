/**
 * Which size of a pack icon to load. The masters stay the source; scripts/icons-variants.py writes the smaller files
 * (icons/<px>/<name>.webp). The pick is the smallest file that still covers the icon's CSS size x the device pixel ratio,
 * so a phone at DPR 3 gets the master and a desktop at DPR 1 a 48 px file. Pure: no DOM, no cache.
 */

/** Variant long sides (px) the script writes; the master is the one above them. Keep in step with the script. */
export const SMALL_VARIANTS = [32, 48, 64];
export const BIG_VARIANTS = [128, 192];

/** Typical CSS size of an icon when the caller gives none: tile and HUD icons, and the bigger act-* pictures. */
const DEFAULT_CSS_PX = 40;
const ACT_CSS_PX = 64;
/** The Space ring art is drawn about this tall (token --ui-act-h, 90 to 130 px). */
const RING_CSS_PX = 112;

/** Variant px for an icon of `cssPx` at `dpr`; 0 means the master. `masterPx` is the master's long side. */
export function pickVariant(masterPx, cssPx, dpr) {
  const need = Math.ceil((cssPx || DEFAULT_CSS_PX) * Math.max(1, Number(dpr) || 1));
  const list = masterPx <= 96 ? SMALL_VARIANTS : BIG_VARIANTS;
  for (const px of list) if (px >= need && px < masterPx) return px;
  return 0;
}

/** Default CSS size by icon name. */
export function cssSizeOf(name) {
  if (/^space-/.test(name)) return RING_CSS_PX;
  return /^act-/.test(name) ? ACT_CSS_PX : DEFAULT_CSS_PX;
}

/** Sheet cell size (px) for an icon of `cssPx` at `dpr`: a variant size, or 96 (the master size). */
export function sheetPx(cssPx, dpr) {
  return pickVariant(96, cssPx, dpr) || 96;
}

/**
 * CSS for one cell of a sprite sheet shown in a box of any size. `sheet` is one entry of sheets/map.json
 * ({ w, h, items: { name: [x, y] } }), `cell` its cell size. Percentages, so the cell fills the box whatever the box
 * measures: background-size = sheet / cell, position = x / (sheet - cell) (the gutters stay outside the box).
 */
export function spriteStyle(sheet, cell, name) {
  const at = sheet && sheet.items && sheet.items[name];
  if (!at) return null;
  const pct = (n) => Math.round(n * 1e4) / 1e4 + '%';
  return {
    size: pct((sheet.w / cell) * 100) + ' ' + pct((sheet.h / cell) * 100),
    pos: pct((at[0] / (sheet.w - cell)) * 100) + ' ' + pct((at[1] / (sheet.h - cell)) * 100),
  };
}
