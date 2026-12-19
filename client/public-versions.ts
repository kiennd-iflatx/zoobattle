/**
 * Fixed-name files of client/public that the page names in a <script src> or <link href> (load-bar.js, manifest, favicon,
 * icons) get `?v=<content hash>` at build time. The host's CDN / browser cache may keep a fixed name for hours (measured:
 * max-age=14400 on zoosaga.online), so after a deploy a normal tab would run the OLD script under the NEW page. /duel and /sfx
 * are versioned by `assetVersions` (vite.config.ts) and left alone here. Used as a Vite html step (client/vite.config.ts).
 */
const TAG = /(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"]+)(")/g;

/** Split a page address into path, query (without `?`) and `#...` parts. */
function split(url: string): { file: string; query: string; hash: string } {
  const h = url.indexOf('#');
  const hash = h < 0 ? '' : url.slice(h);
  const rest = h < 0 ? url : url.slice(0, h);
  const q = rest.indexOf('?');
  return { file: q < 0 ? rest : rest.slice(0, q), query: q < 0 ? '' : rest.slice(q + 1), hash };
}

/** The address with `v=<hash>`: other query parts kept in order, an earlier hand-written `v=` replaced (never two). */
export function withVersion(url: string, hash: string): string {
  const { file, query, hash: frag } = split(url);
  const parts = query ? query.split('&').filter(p => p && !/^v=/.test(p)) : [];
  parts.push('v=' + hash);
  return `${file}?${parts.join('&')}${frag}`;
}

/**
 * `hashOf(path)` gives the content hash of the public file at that path (no leading slash, no query), or undefined when it is
 * not one. `skip(path)` names the local addresses that are not public files by design (sources, the server's); any other
 * local address without a hash goes to `onUnknown` and stays as written.
 */
export function versionPublicRefs(
  html: string,
  hashOf: (rel: string) => string | undefined,
  opts: { skip?: (rel: string) => boolean; onUnknown?: (rel: string) => void } = {},
): string {
  return html.replace(TAG, (all, a: string, url: string, z: string) => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) return all; // another site, or no file
    const rel = split(url).file.replace(/^\.?\//, '');
    if (!rel || opts.skip?.(rel)) return all;
    const hash = hashOf(rel);
    if (!hash) { opts.onUnknown?.(rel); return all; }
    return a + withVersion(url, hash) + z;
  });
}
