/**
 * The one address of a file in client/public/duel or client/public/sfx: `<base><path>?v=<content hash>` (the hash comes from
 * the build, client/vite.config.ts assetVersions). A changed picture has a new address, so no cache holds the old one, and
 * the server may keep these files for a year. Without a hash (the dev server, a file added after the build) the plain address.
 * Stylesheets get the same `?v=` from the build itself.
 */
import hashes from 'virtual:asset-versions';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';

/** `rel` is the path under client/public, e.g. 'duel/ui/card-back.webp'. */
export const assetUrl = rel => {
  const v = hashes[rel];
  return BASE + rel + (v ? `?v=${v}` : '');
};
