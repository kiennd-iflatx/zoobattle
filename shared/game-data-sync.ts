/**
 * Game data from the server. The client bundle carries a copy of game-data (the fallback); at boot the page asks the
 * server (`GET /api/game-data`) for the live one and lays it over the bundled object IN PLACE (same object, so every
 * module that imported it sees the server's numbers). A balance change is therefore a server deploy only: the portal
 * builds (a zip re-upload) never show a stale price. Pure logic with injected fetch / storage / clock (tests, and the
 * client's `i18n-load.js`, which owns the page-side wiring). Any failure or timeout leaves the bundled data untouched.
 */
import { mergeOverlay } from './i18n-core.ts';
import { patchInPlace } from './merge-patch.ts';
import { useWarn } from './arena-card.ts';
import type { WarnTable } from './arena-card.ts';

/** `packs` = the text packs of the language and of the source: { vi: { area: { key: text } }, <lang>: {...} } (absent in an old stored copy). */
export interface GameDataBody { data: Record<string, unknown>; overlays: unknown[]; packs?: Record<string, Record<string, Record<string, string>>> }
/** What changed since the bundle's version (merge-patch of a GameDataBody: `data`, `overlays` whole when changed, `packs`). */
export type GameDataPatch = Partial<GameDataBody> & Record<string, unknown>;
export type SyncKind = 'bundled' | 'server' | 'cache' | 'patch' | 'failed';
/** `body` = the whole live data; `patch` = only what changed since the bundle (laid over the bundled data); neither = the bundle is current. */
/** `profile` = the schedule profile the server runs (scheduleProfiles key): the data is served WITHOUT it, the client lays it over its own copy. */
export interface SyncResult { kind: SyncKind; hash: string; body: GameDataBody | null; patch?: GameDataPatch | null; profile?: string }

export interface SyncDeps {
  /** Absolute or same-origin URL of the route, without the query. */
  url: string;
  lang: string;
  /** Hash of the data (and this language's overlays) bundled in this build: '' = unknown (always asks for the body). */
  bundledHash: string;
  fetchFn: (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;
  timeoutMs?: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Make `target` hold what `src` holds: plain objects are merged key by key (keys gone from src are deleted, identity kept), arrays and values are replaced. */
export function replaceInPlace(target: Record<string, unknown>, src: Record<string, unknown>): void {
  for (const k of Object.keys(target)) if (!(k in src)) delete target[k];
  for (const [k, v] of Object.entries(src)) {
    const cur = target[k];
    if (isObj(cur) && isObj(v)) replaceInPlace(cur, v);
    else target[k] = v;
  }
}

/** Lay the server's body over `gameData` (then its overlays, in order); module-level copies derived from game-data are refreshed. */
export function applyGameData(gameData: Record<string, unknown>, body: GameDataBody): void {
  replaceInPlace(gameData, body.data);
  for (const o of body.overlays || []) mergeOverlay(gameData, o);
  const arena = gameData.arena as { warn?: WarnTable } | undefined;
  useWarn(arena && arena.warn);
}

/** The text packs the server sent, handed to `register(lang, areas)` (the client's `registerPack`): a text is corrected by a server deploy. Returns the languages laid. */
export function applyPacks(body: GameDataBody, register: (lang: string, areas: Record<string, Record<string, string>>) => void): string[] {
  const done: string[] = [];
  for (const [lang, areas] of Object.entries(body.packs || {})) if (isObj(areas)) { register(lang, areas); done.push(lang); }
  return done;
}

/** Lay a patch from the bundle's version over the bundled data (in place). Returns true when the patch carries the language's overlays (the bundled overlay files are then not needed). */
export function applyGameDataPatch(gameData: Record<string, unknown>, patch: GameDataPatch): boolean {
  if (isObj(patch.data)) patchInPlace(gameData, patch.data);
  const hasOverlays = Array.isArray(patch.overlays);
  if (hasOverlays) for (const o of patch.overlays as unknown[]) mergeOverlay(gameData, o);
  const arena = gameData.arena as { warn?: WarnTable } | undefined;
  useWarn(arena && arena.warn);
  return hasOverlays;
}

/** The text-pack part of a patch, handed to `register(lang, areas)` like applyPacks. Keys a patch removes stay as the bundle has them (a removed text is rare, and it only shows the older line). */
export function applyPacksPatch(patch: GameDataPatch, register: (lang: string, areas: Record<string, Record<string, string>>) => void): void {
  const packs = patch.packs as Record<string, Record<string, Record<string, unknown> | null>> | undefined;
  if (!isObj(packs)) return;
  for (const [lang, areas] of Object.entries(packs)) {
    if (!isObj(areas)) continue;
    const out: Record<string, Record<string, string>> = {};
    for (const [area, keys] of Object.entries(areas)) {
      if (!isObj(keys)) continue;
      const one: Record<string, string> = {};
      for (const [k, v] of Object.entries(keys)) if (typeof v === 'string') one[k] = v;
      out[area] = one;
    }
    register(lang, out);
  }
}

const keyOf = (lang: string) => `zoo.gd.${lang}`;
const validBody = (b: unknown): b is GameDataBody => isObj(b) && isObj((b as unknown as GameDataBody).data) && Array.isArray((b as unknown as GameDataBody).overlays);

interface Cached { hash: string; body: GameDataBody | null; patch: GameDataPatch | null }
function readCache(deps: SyncDeps): Cached | null {
  try {
    const raw = deps.storage && deps.storage.getItem(keyOf(deps.lang));
    if (!raw) return null;
    const c = JSON.parse(raw);
    // a copy kept next to another build of the client is not trusted: the bundled data may be newer than it
    if (!c || c.bundled !== deps.bundledHash || typeof c.hash !== 'string') return null;
    if (validBody(c.body)) return { hash: c.hash, body: c.body, patch: null };
    if (isObj(c.patch)) return { hash: c.hash, body: null, patch: c.patch };
    return null;
  } catch { return null; }
}
const resultOf = (kind: SyncKind, c: { hash: string; body: GameDataBody | null; patch: GameDataPatch | null }): SyncResult => ({ kind, hash: c.hash, body: c.body, patch: c.patch });

/** Ask the server. Never throws and never waits past the timeout: the worst answer is `failed` (the bundled data) or the stored copy. */
export async function syncGameData(deps: SyncDeps): Promise<SyncResult> {
  const cached = readCache(deps);
  const fallback: SyncResult = cached ? resultOf('cache', cached) : { kind: 'failed', hash: deps.bundledHash, body: null };
  const have = [deps.bundledHash, cached && cached.hash].filter(Boolean).join(',');
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ask = (async () => {
      const res = await deps.fetchFn(`${deps.url}?lang=${encodeURIComponent(deps.lang)}${have ? `&have=${encodeURIComponent(have)}` : ''}${deps.bundledHash ? `&from=${encodeURIComponent(deps.bundledHash)}` : ''}`, ctl ? { signal: ctl.signal } : undefined);
      if (!res.ok) throw new Error('game-data ' + res.status);
      return res.json() as Promise<{ hash?: string; same?: boolean; from?: string; patch?: GameDataPatch; profile?: string } & Partial<GameDataBody>>;
    })();
    const timeout = new Promise<never>((_, rej) => { timer = setTimeout(() => { if (ctl) ctl.abort(); rej(new Error('game-data timeout')); }, deps.timeoutMs ?? 2500); });
    const r = await Promise.race([ask, timeout]);
    const hash = String(r.hash || '');
    const profile = typeof r.profile === 'string' ? r.profile : undefined;
    const withProfile = (x: SyncResult): SyncResult => (profile ? { ...x, profile } : x);
    if (r.same) {
      if (hash === deps.bundledHash) return withProfile({ kind: 'bundled', hash, body: null });
      if (cached && hash === cached.hash) return withProfile(resultOf('cache', cached));
      return fallback;
    }
    if (hash && isObj(r.patch) && r.from && r.from === deps.bundledHash) {
      try { if (deps.storage) deps.storage.setItem(keyOf(deps.lang), JSON.stringify({ bundled: deps.bundledHash, hash, patch: r.patch })); } catch { /* storage full or off */ }
      return withProfile({ kind: 'patch', hash, body: null, patch: r.patch });
    }
    if (!hash || !validBody(r)) return fallback;
    try { if (deps.storage) deps.storage.setItem(keyOf(deps.lang), JSON.stringify({ bundled: deps.bundledHash, hash, body: { data: r.data, overlays: r.overlays, packs: r.packs } })); } catch { /* storage full or off: the next visit asks again */ }
    return withProfile({ kind: 'server', hash, body: { data: r.data, overlays: r.overlays, packs: r.packs } });
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
