/**
 * The language layer, the one core both sides use (the one source: i18n-core.js only re-exports it for require).
 * Vietnamese is the source language, so every other language falls back to it, and a key missing from
 * both shows as the key itself.
 *
 *   packs   one object per language, keys flat: { 'menu.play': 'Chơi ngay' }. The files are
 *           shared/i18n/<lang>/<area>.json; a file's keys are written without the area, flattened here
 *           as `<area>.<key>` (flattenAreas).
 *   t       t(key, { name }) → text with `{name}` filled in
 *   tn      tn(key, n, params) → the plural form `key.one` / `key.other` (the language's own rule,
 *           `{n}` is filled in too)
 *   textOf  a server message { code, params, reason | text | error }: the code's text when this
 *           language has it, else the plain sentence the server also sent
 *   mergeOverlay  puts translated strings over a game-data object, same paths, leaves only
 */

export const SOURCE = 'vi';

/** `{name}` → params.name; a param that is missing stays as written, so the gap is visible. */
export function interpolate(text: string, params?: Record<string, unknown> | null, ambient?: ((name: string) => unknown) | null): string {
  if (!params && !ambient) return text;
  return text.replace(/\{(\w+)\}/g, (m: string, k: string) => {
    let v = params ? params[k] : undefined;
    if ((v === undefined || v === null) && ambient) v = ambient(k); // a number read from game-data when the text is shown (shared/text-numbers)
    return v === undefined || v === null ? m : String(v);
  });
}

/** Which plural form of a language fits n: 'one' | 'other' (| 'zero' | 'two' | 'few' | 'many' when it has them). */
export function pluralOf(lang: string, n: number): string {
  try { return new Intl.PluralRules(lang).select(n); } catch { return n === 1 ? 'one' : 'other'; }
}

/** { ui: { a: 'x' }, menu: { b: 'y' } } → { 'ui.a': 'x', 'menu.b': 'y' }. Areas starting with _ (meta) are skipped. */
export function flattenAreas(areas: Record<string, Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const area of Object.keys(areas || {})) {
    if (area.charAt(0) === '_') continue;
    const file = areas[area] || {};
    for (const k of Object.keys(file)) out[area + '.' + k] = file[k];
  }
  return out;
}

export interface I18nOpts { packs?: Record<string, Record<string, string>>; lang?: string; onMissing?: (key: string, lang: string) => void; ambient?: (name: string) => unknown }
export interface ServerMsg { code?: string; params?: Record<string, unknown>; reason?: string; text?: string; error?: string }

export function createI18n(opts?: I18nOpts) {
  const o: I18nOpts = opts || {};
  const packs = o.packs || {};
  let current = o.lang || SOURCE;
  const warned = new Set<string>();
  function miss(key: string) {
    if (!o.onMissing || warned.has(key)) return;
    warned.add(key);
    o.onMissing(key, current);
  }
  function raw(key: string): string | null {
    const p = packs[current];
    if (p && typeof p[key] === 'string') return p[key];
    const s = packs[SOURCE];
    if (s && typeof s[key] === 'string') return s[key];
    return null;
  }
  function has(key: string) { return raw(key) !== null; }
  function t(key: string, params?: Record<string, unknown>) {
    const r = raw(key);
    if (r === null) { miss(key); return key; }
    return interpolate(r, params, o.ambient);
  }
  function tn(key: string, n: number, params?: Record<string, unknown>) {
    const form = pluralOf(current, n);
    const k = [key + '.' + form, key + '.other', key].find(has);
    if (!k) { miss(key + '.' + form); return key; }
    return interpolate(raw(k) as string, Object.assign({ n: n }, params), o.ambient);
  }
  function textOf(msg?: ServerMsg | null) {
    if (!msg) return '';
    if (msg.code && has(msg.code)) return t(msg.code, msg.params);
    return msg.reason || msg.text || msg.error || '';
  }
  return {
    t: t, tn: tn, has: has, textOf: textOf,
    lang: () => current,
    setLang(l: string) { current = l; },
    setPack(l: string, pack: Record<string, string>) { packs[l] = pack; },
    packs: () => packs,
  };
}

/**
 * Lays translated strings over an object in place: `overlay` has the same paths as `target` and only
 * strings at its leaves. A path the target does not have is skipped and returned, so a typo shows up
 * in a test instead of nowhere.
 * @returns {string[]} the paths that were not in the target
 */
export function mergeOverlay(target: any, overlay: any, prefix?: string): string[] {
  const unknown: string[] = [];
  const base = prefix || '';
  for (const k of Object.keys(overlay || {})) {
    const path = base ? base + '.' + k : k;
    const v = overlay[k];
    if (target === null || typeof target !== 'object' || !(k in target)) { unknown.push(path); continue; }
    if (v !== null && typeof v === 'object') unknown.push(...mergeOverlay(target[k], v, path));
    else target[k] = v;
  }
  return unknown;
}

