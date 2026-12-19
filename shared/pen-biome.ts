/**
 * What a walled pen may be (game-data playerZoo.buildItems.<wall>.biome): a wall piece that names biomes
 * ("biome": ["arctic"]) makes the pen it closes that kind; a piece without one (a plain wood fence) fits any.
 * The most common specific material round the pen decides; with none, every biome is allowed.
 * Pure; the server decides (zoo-manager _penArea), the client only shows the answer.
 */

/**
 * @param {string[]} tools tool ids of the wall stamps touching the pen (one entry per stamp)
 * @param {Object<string, {biome?: string[]}>} items buildItems
 * @returns {string[]|null} the allowed biome ids, or null = any
 */
export function allowedBiomes(tools: string[], items: Record<string, { biome?: string[] }>): string[] | null {
  const count = new Map<string, number>();
  for (const t of tools) {
    const b = items && items[t] && items[t].biome;
    if (Array.isArray(b) && b.length) count.set(t, (count.get(t) || 0) + 1);
  }
  let best: string | null = null, n = 0;
  for (const [t, c] of [...count].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (c > n) { best = t; n = c; }
  return best ? (items[best].biome as string[]).slice() : null;
}

/** The biome a pen keeps: the saved one if the walls still allow it, the only allowed one, else none yet. */
export function settleBiome(saved: string | null | undefined, allowed: string[] | null): string | null {
  if (!allowed) return saved || null;
  if (saved && allowed.includes(saved)) return saved;
  return allowed.length === 1 ? allowed[0] : null;
}
