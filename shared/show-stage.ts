/**
 * Sân Khấu Bất Ổn — the shape of the stage (map object `show_stage`), the same numbers on the
 * server (the arena's ring, leash, keep-out) and the client (the model, its blockers, the heights
 * people stand at). Everything is a square with its corners cut off (an uneven octagon: four long
 * sides facing north/east/south/west, four short diagonal ones), round the middle of the object's
 * footprint; a size is the distance from the middle to the long sides (octNorm), in metres, and
 * `corner` is how much of each corner is cut (0 = square, 0.586 = regular octagon):
 *   ring (dirt, where mounts fight) ≤ ringA: a low stone slab in the middle, rocks against the fence
 *   (`rocks`: [x, z, r] from the middle, they block); a grey fence round it at fenceA with a gate
 *   in the middle of every side listed in `lanes` (|along| < laneHalf)
 *   a grass walkway, then the stands standIn..standOut: `tiers` wooden steps, each tierH higher going
 *   out, a bench along the back of each, a hand rail along the front; at every gate a ground-level
 *   lane cuts through the stand from the walkway to the outside
 *   aisles (`aisles`: [side, along] on the long sides) climb from the walkway through the stands in
 *   half steps; outside stairs on the cut corners listed in `stairs` climb from the ground to the
 *   top tier (sides 0..7: 0 south, 2 west, 4 north, 6 east, odd = the cut corners)
 * People walk in by the lane, the aisles and the stairs and stand or sit on the tiers (stageGroundAt);
 * the fences, rails, rocks and lane walls are client-side blockers. The one source: show-stage.js only re-exports it for require.
 */
import { GRID } from './config.ts';

export interface StageShape {
  ringA: number; slabHalfX: number; slabHalfZ: number; slabH: number;
  fenceA: number; laneHalf: number; lanes: number[];
  standIn: number; standOut: number; tiers: number; tierH: number;
  stairs: number[]; stairHalf: number; stairRun: number; stairRise: number;
  aisles: [number, number][]; aisleHalf: number;
  rocks: [number, number, number][];
  corner: number;
}
export interface Stage extends StageShape { cx: number; cz: number }
interface GridLike { ORIGIN_X: number; ORIGIN_Z: number; CELL: number }
interface MapObj { tool: string; gx: number; gz: number; w?: number; h?: number }

export const STAGE: Readonly<StageShape> = Object.freeze<StageShape>({
  ringA: 12.35, slabHalfX: 2.0, slabHalfZ: 1.4, slabH: 0.25,
  fenceA: 12.5, laneHalf: 1.2, lanes: [0, 2, 4, 6],
  standIn: 14.25, standOut: 17.75, tiers: 3, tierH: 0.5,
  stairs: [1, 7], stairHalf: 0.8, stairRun: 0.4, stairRise: 0.25,
  // Two aisles on every long side, one each way from its lane: every stand block between two lanes
  // (walled by the lane walls, the front rail and the outer rail) has two ways down to the walkway
  aisles: [[0, -5], [0, 5], [2, -5], [2, 5], [4, -5], [4, 5], [6, -5], [6, 5]], aisleHalf: 0.8,
  rocks: [[-5.4, -11.25, 0.9], [-3.4, -11.6, 0.65], [-2.5, -11.05, 0.32], [11.45, 4.4, 0.6]],
  corner: 0.3,
});
/** The diagonal sides lie on |x| + |z| = Q · size. */
const Q = 2 - STAGE.corner;

/** Size of the cut-corner square through an offset (its distance to the long sides). */
export function octNorm(dx: number, dz: number): number {
  const ax = Math.abs(dx), az = Math.abs(dz);
  return Math.max(ax, az, (ax + az) / Q);
}

/**
 * Which side (0..7) an offset is nearest to and where: side k's outward normal points at angle k·45°
 * from +z towards -x (0 south, 2 west, 4 north, 6 east, odd = the cut corners); out = distance
 * along that normal, along = across the side.
 */
export function faceOf(dx: number, dz: number): { k: number; out: number; along: number } {
  const ax = Math.abs(dx), az = Math.abs(dz);
  let k;
  if ((ax + az) / Q > Math.max(ax, az)) k = dz > 0 ? (dx < 0 ? 1 : 7) : (dx < 0 ? 3 : 5);
  else if (az >= ax) k = dz > 0 ? 0 : 4;
  else k = dx < 0 ? 2 : 6;
  const phi = k * Math.PI / 4, nx = -Math.sin(phi), nz = Math.cos(phi);
  return { k, out: dx * nx + dz * nz, along: dx * nz - dz * nx };
}

/**
 * Side k of the cut-corner square of a given size, in its own frame (outward normal = local +z):
 * its distance from the middle and half its length.
 */
export function faceAt(k: number, size: number): { dist: number; half: number } {
  return k % 2 ? { dist: Q * size / Math.SQRT2, half: (2 - Q) * size / Math.SQRT2 } : { dist: size, half: (Q - 1) * size };
}

/** The stage of one map object: its middle in metres plus the shape. */
export function stageOf(obj: MapObj | null | undefined, grid: GridLike = GRID): Stage | null {
  if (!obj) return null;
  const cx = grid.ORIGIN_X + (obj.gx + (obj.w || 1) / 2) * grid.CELL;
  const cz = grid.ORIGIN_Z + (obj.gz + (obj.h || 1) / 2) * grid.CELL;
  return { ...STAGE, cx, cz };
}

/** The first stage of a map, or null (a map without one: the arena opens a match room instead). */
export function venueOf(mapJSON: { objects?: MapObj[] } | null | undefined, grid: GridLike = GRID): Stage | null {
  const o = ((mapJSON && mapJSON.objects) || []).find(x => x && x.tool === 'show_stage');
  return o ? stageOf(o, grid) : null;
}

/** Inside the fighting ring (shrunk to `scale` of it, 0..1)? */
export function inRing(stage: Stage | null | undefined, x: number, z: number, scale = 1): boolean {
  return !!stage && octNorm(x - stage.cx, z - stage.cz) <= stage.ringA * scale;
}

/** Height of the ground at (x, z): the slab, the tiers, the stairs; 0 elsewhere. */
export function stageGroundAt(stage: Stage | null | undefined, x: number, z: number): number {
  if (!stage) return 0;
  const dx = x - stage.cx, dz = z - stage.cz, d = octNorm(dx, dz);
  if (Math.abs(dx) <= stage.slabHalfX && Math.abs(dz) <= stage.slabHalfZ) return stage.slabH;
  const top = stage.tiers * stage.tierH, depth = (stage.standOut - stage.standIn) / stage.tiers;
  if (d >= stage.standIn - depth / 2 && d <= stage.standOut) {
    const f = faceOf(dx, dz);
    if (f.k % 2 === 0 && stage.aisles.some(([k, a]) => k === f.k && Math.abs(f.along - a) < stage.aisleHalf)) {
      return Math.min(top, (Math.floor((d - stage.standIn + depth / 2) / (depth / 2)) + 1) * stage.tierH / 2);
    }
  }
  if (d >= stage.standIn && d <= stage.standOut) {
    const f = faceOf(dx, dz);
    if (stage.lanes.includes(f.k) && Math.abs(f.along) < stage.laneHalf) return 0; // the lane to a gate
    return (Math.min(stage.tiers - 1, Math.floor((d - stage.standIn) / depth)) + 1) * stage.tierH;
  }
  if (d > stage.standOut) {
    const f = faceOf(dx, dz);
    if (stage.stairs.includes(f.k) && Math.abs(f.along) < stage.stairHalf) {
      const steps = Math.ceil((f.out - faceAt(f.k, stage.standOut).dist) / stage.stairRun);
      return Math.max(0, top - steps * stage.stairRise);
    }
  }
  return 0;
}
