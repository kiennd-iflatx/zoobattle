/** Pack chain. Base first. An unknown id is v1. A file in a child loads after the same file of the base. */

export function chainOf(packs, id) {
  const start = packs && packs[id] ? id : 'v1';
  const seen = new Set();
  const out = [];
  function walk(cur) {
    if (!cur || seen.has(cur)) return;
    const pack = packs && packs[cur];
    if (!pack) return;
    seen.add(cur);
    if (pack.extends) walk(pack.extends);
    out.push(cur);
  }
  walk(start);
  return out;
}

/** Custom properties declared in a tokens sheet (`--name:`). */
export function tokenNames(css) {
  const names = new Set();
  if (!css) return names;
  for (const m of css.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)) names.add(m[1]);
  return names;
}

/** Union of token names along a chain (base first, child overrides still count as present). */
export function mergedTokenNames(chain, cssById) {
  const names = new Set();
  for (const id of chain) for (const n of tokenNames(cssById[id] || '')) names.add(n);
  return names;
}

export function missingTokens(need, have) {
  const out = [];
  for (const n of need) if (!have.has(n)) out.push(n);
  return out;
}
