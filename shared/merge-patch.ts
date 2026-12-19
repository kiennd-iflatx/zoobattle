/**
 * JSON merge-patch (RFC 7386) over plain data: the server answers a client that holds an older game-data
 * version with only what changed (`diffOf(old, new)`), the client lays it over its own copy in place (`patchInPlace`).
 * Objects are merged key by key, a key set to null is removed, arrays and values are replaced whole. The data
 * never holds a null (a null leaf would read as "remove it"): `diffOf` returns undefined then, and the server sends the full body.
 */
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  const ka = Object.keys(a as object), kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every(k => k in (b as object) && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** The patch that turns `a` into `b` ({} = nothing changed), or undefined when it cannot be written (a property that becomes null would read as "remove it"). */
export function diffOf(a: unknown, b: unknown): Record<string, unknown> | undefined {
  if (!isObj(a) || !isObj(b)) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(a)) if (!(k in b)) out[k] = null;
  for (const [k, v] of Object.entries(b)) {
    const cur = a[k];
    if (same(cur, v)) continue;
    if (v === null) return undefined;
    if (isObj(cur) && isObj(v)) { const d = diffOf(cur, v); if (!d) return undefined; if (Object.keys(d).length) out[k] = d; }
    else out[k] = v;
  }
  return out;
}

/** Lay `patch` over `target` in place (object identity kept, so modules holding a piece of it see the change). */
export function patchInPlace(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete target[k];
    else if (isObj(v) && isObj(target[k])) patchInPlace(target[k] as Record<string, unknown>, v);
    else target[k] = v;
  }
}
