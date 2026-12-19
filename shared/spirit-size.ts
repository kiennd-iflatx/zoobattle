/**
 * How big a Linh Thú is drawn, one rule for every place (game-data spirits.size: a band of "bulk" per rank per place, the
 * rarer the bigger). Bulk = sqrt(longest side × height) of the model's box, in metres. Pure data: the client turns the
 * target into a scale with the model's own box (client/src/game/species-spirit.js spiritPlaceK).
 */
export type SizePlace = 'ride' | 'pet' | 'pen';
export interface SizeTarget { bulk: number; maxSide: number; floor: number }

/** The band [small, big] of a rank in a place, or null when the game-data has no size rule (old data). */
export function sizeBand(G: any, rarity: string, place: SizePlace): [number, number] | null {
  const S = G && G.spirits && G.spirits.size, P = S && S[place];
  return P && P.band && Array.isArray(P.band[rarity]) ? (P.band[rarity] as [number, number]) : null;
}

/** Where in its band a species stands, 0 (smallest) .. 1: its sizeAt, else its len over spirits.size.lenRange. */
export function sizeAt(G: any, id: string): number {
  const sp = G.spirits.species[id], R = G.spirits.size.lenRange;
  const at = Number.isFinite(sp.sizeAt) ? sp.sizeAt : (sp.len - R[0]) / (R[1] - R[0]);
  return Math.max(0, Math.min(1, at));
}

/** The bulk (m) a Linh Thú is drawn at in a place, and its longest side at most; null without a size rule or species. */
export function sizeTarget(G: any, id: string, place: SizePlace): SizeTarget | null {
  const sp = G && G.spirits && G.spirits.species && G.spirits.species[id];
  const band = sp && sizeBand(G, sp.rarity, place);
  if (!band) return null;
  return { bulk: band[0] + sizeAt(G, id) * (band[1] - band[0]), maxSide: G.spirits.size[place].maxSide[sp.rarity], floor: G.spirits.size[place].floor || 0 };
}

/** The bulk past which a Linh Thú's aura stops growing with its body (spirits.size.auraUpTo), or Infinity without a size rule. */
export const auraUpToOf = (G: any): number => (G && G.spirits && G.spirits.size && G.spirits.size.auraUpTo) || Infinity;
