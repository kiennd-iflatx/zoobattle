/**
 * Measures a rider on a Linh Thú (dev only, the spirit-fx lab: __fxlab.rideCheck / `npm run ride-check`): every frame
 * rays go down from the rider's seat onto the creature (gap, sunk) and in from the inner side of both legs (does each
 * leg rest on the flank). Measures only, changes nothing. The seat gap is the median of 5 rays along the seat (one thin
 * back spike poking up between the legs does not count as the whole seat sunk in it).
 *
 *   riderGaps(m) → { gap, legGap, legIn } (m): gap > 0 = in the air under the seat, < 0 = sunk into the body;
 *     legGap = the leg farthest off the body (every leg must touch), legIn = the leg sunk deepest (negative)
 */
import * as THREE from 'three';

const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);

/** The meshes a rider may sit or rest a leg on: the creature's body (not its wings, side fins or aura). */
export function bodyMeshes(a) {
  const skip = new Set([...(a.wings || []), ...(a.sideParts || []), a.aura].filter(Boolean));
  const root = (a.spirit && a.spirit.body) || a.g, out = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    for (let p = o; p && p !== root; p = p.parent) if (skip.has(p)) return;
    out.push(o);
  });
  return out;
}
