/**
 * keep-builds.ts — which hashed files of older builds stay in dist/. The page of a build still open in a tab asks for
 * its lazy chunks by name, so the last few builds' assets stay next to the new one (a manifest, not file times).
 * Pure: vite.config.ts reads and writes the manifest file and deletes the files returned here.
 */
export interface BuildEntry { id: string; files: string[] }
export interface BuildManifest { builds: BuildEntry[] }

/** The manifest after adding `entry` (newest last, at most `keep` builds) and the files to delete (only in dropped builds). */
export function keepBuilds(old: BuildManifest | null | undefined, entry: BuildEntry, keep = 3): { manifest: BuildManifest; remove: string[] } {
  const prev = (old && Array.isArray(old.builds) ? old.builds : []).filter(b => b && b.id !== entry.id && Array.isArray(b.files));
  const all = [...prev, entry];
  const kept = all.slice(-Math.max(1, keep));
  const dropped = all.slice(0, all.length - kept.length);
  const live = new Set(kept.flatMap(b => b.files));
  const remove = [...new Set(dropped.flatMap(b => b.files))].filter(f => !live.has(f));
  return { manifest: { builds: kept }, remove };
}
