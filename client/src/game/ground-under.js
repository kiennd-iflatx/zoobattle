/**
 * The ground under a walker (pure): not its own height, which bobs with every stride, hops, sits and
 * rides. The local player keeps `groundY`, other people and animals their space's `sp.y`; the
 * world's lifts (the stage's floor and stairs) come on top. Anything drawn flat on the ground round
 * a person (lamp pools, the night lamp's disc, the "Dưới chân" looks) stands on this.
 */
export const PAVING_TOP = 0.16; // the tops of the zoo's paving stones over that ground (builders.js PATH_TILES; Làng floor tiles 0.059)

/** @param {{ lifts: Function[], liftAt(x: number, z: number): number }} world @param {{ g: { position: { x: number, y: number, z: number } }, groundY?: number, sp?: { y: number } }} a */
export function groundUnder(world, a) {
  const p = a.g.position;
  const y = a.groundY !== undefined ? a.groundY : a.sp ? a.sp.y : p.y;
  return y + (world && world.lifts.length ? world.liftAt(p.x, p.z) : 0);
}
