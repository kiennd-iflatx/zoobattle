/**
 * Where an ordinary animal that lives in a home's yard (a won beast of a zoo species) may stand: game-data `duel.back.water`
 * (`shore` swims and walks, `sea` needs the open sea and does not come to the yard, any other `species.<id>.aquatic` is a
 * water animal) and the yard's water as the homestead's own data lays it (`pieces` of kind `water`, never a coordinate here).
 * Pure; the client (game/duel/home.js) and the server (yard feeding) read it, `checkYard` is the startup check.
 */
import type { GameData } from './cards.ts';

export type Habitat = 'land' | 'shore' | 'water' | 'sea';
export type Rect = [number, number, number, number];

type YardWater = { margin: number; minSide: number; hover: number; shore: string[]; sea: string[] };
type SpeciesRow = { aquatic?: boolean; favorite?: string[] };
type Pieces = { kind: string; rects?: Rect[] }[];

const waterOf = (data: GameData): YardWater => ((data as unknown as { duel: { back: { water: YardWater } } }).duel.back.water);
const speciesOf = (data: GameData): Record<string, SpeciesRow> => (data as unknown as { species: Record<string, SpeciesRow> }).species;

/** An ordinary (zoo) species: the yard beasts that can be petted and fed like the home's own animals. */
export const isOrdinary = (data: GameData, id: string): boolean => !!speciesOf(data)[id];

export function habitatOf(data: GameData, id: string): Habitat {
  const W = waterOf(data), row = speciesOf(data)[id];
  if (!row) return 'land';
  if (W.sea.includes(id)) return 'sea';
  if (W.shore.includes(id)) return 'shore';
  return row.aquatic ? 'water' : 'land';
}

/** The yard's water to live in: the biggest `water` rect of the pieces, shrunk by `margin`; null when none is wide enough. */
export function waterRectOf(data: GameData, pieces: Pieces): Rect | null {
  const W = waterOf(data);
  let best: Rect | null = null, area = 0;
  for (const p of pieces) {
    if (p.kind !== 'water') continue;
    for (const [x1, z1, x2, z2] of p.rects || []) {
      const r: Rect = [x1 + W.margin, z1 + W.margin, x2 - W.margin, z2 - W.margin];
      if (r[2] - r[0] < W.minSide || r[3] - r[1] < W.minSide) continue;
      const a = (r[2] - r[0]) * (r[3] - r[1]);
      if (a > area) { area = a; best = r; }
    }
  }
  return best;
}

/** Does this species live in this yard? Land: always; shore and water: only with water to live in; sea: never. */
export function yardSuits(habitat: Habitat, water: Rect | null): boolean {
  if (habitat === 'land') return true;
  if (habitat === 'sea') return false;
  return !!water;
}

/** Where the n-th beast of a yard starts inside the rect (a spread of spots well in from its edges). */
export const yardSpawn = (r: Rect, n: number): [number, number] => [r[0] + (r[2] - r[0]) * (0.2 + (n * 0.37) % 0.65), r[1] + (r[3] - r[1]) * (0.2 + (n * 0.61) % 0.65)];

/** `duel.back.roam`: how the land beasts of the yard spread over the land. */
export type Roam = { nearChance: number; nearMax: number; seconds: [number, number]; nightAt: number };
export const roamOf = (data: GameData): Roam => ((data as unknown as { duel: { back: { roam: Roam } } }).duel.back.roam);

/** The yard's land as the homestead's own data lays it, in the homestead's local metres: `parts` = the raised ground (its rects; the land edge is theirs), `box` = their bounds, `obst` = what no land beast may stand in (every water rect, every building's whole box: the house and its floor). The pieces (fences, trees, beds...) are the solids the client already knows. */
export function landOf(data: GameData): { parts: Rect[]; box: Rect; obst: Rect[] } {
  const H = (data as unknown as { homestead: { slab: { rects: Rect[] }; pieces: Pieces; buildings: Record<string, { x: number; z: number; w: number; d: number }> } }).homestead;
  const parts = H.slab.rects.map(r => [r[0], r[1], r[2], r[3]] as Rect);
  const box: Rect = [Math.min(...parts.map(r => r[0])), Math.min(...parts.map(r => r[1])), Math.max(...parts.map(r => r[2])), Math.max(...parts.map(r => r[3]))];
  const obst: Rect[] = [];
  for (const p of H.pieces) if (p.kind === 'water') for (const r of p.rects || []) obst.push([r[0], r[1], r[2], r[3]]);
  for (const b of Object.values(H.buildings)) obst.push([b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2]); // (homestead.ts buildingBox)
  return { parts, box, obst };
}

/** Where one land beast turns for its next stretch: by night back near the house, by day now and then near the player (`near`: the player is within reach), else the whole land. `roll`: 0..1. */
export function roamPlan(roam: Roam, night: number, roll: number, near: boolean): 'house' | 'player' | 'roam' {
  if (night >= roam.nightAt) return 'house';
  return near && roll < roam.nearChance ? 'player' : 'roam';
}

/** Startup check of `duel.back.water`. */
export function checkYard(data: GameData): string[] {
  const bad: string[] = [], B = (data as unknown as { duel: { back: { water?: YardWater } } }).duel.back, W = B.water, S = speciesOf(data);
  if (!W || !(W.margin >= 0 && W.margin <= 3) || !(W.minSide > 0 && W.minSide <= 10) || !(W.hover >= -1 && W.hover <= 1) || !Array.isArray(W.shore) || !Array.isArray(W.sea)) return ['duel.back.water: { margin 0..3, minSide 1..10, hover -1..1, shore: [id], sea: [id] }'];
  for (const id of [...W.shore, ...W.sea]) if (!S[id]) bad.push(`duel.back.water: ${id} is not a species`);
  for (const id of W.shore) if (W.sea.includes(id)) bad.push(`duel.back.water: ${id} in shore and sea`);
  const R = (B as unknown as { roam?: Roam }).roam;
  if (!R || !(R.nearChance >= 0 && R.nearChance <= 1) || !(R.nearMax > 0 && R.nearMax <= 100) || !Array.isArray(R.seconds) || !(R.seconds[0] > 0 && R.seconds[1] >= R.seconds[0] && R.seconds[1] <= 120) || !(R.nightAt > 0 && R.nightAt <= 1)) bad.push('duel.back.roam: { nearChance 0..1, nearMax 1..100, seconds [min, max] 0..120, nightAt 0..1 }');
  return bad;
}
