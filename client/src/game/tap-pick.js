import * as THREE from 'three';

/**
 * Which thing a tap on the 3D view picks, and when it is a walk instead (pure helpers, `__tests__/tap-pick.test.js`).
 * Rule: walking is the default. A tap picks someone only when the finger's ray strikes the body that is DRAWN this frame
 * (a ray ignores `visible`, opacity and the crowd's pictures, so a hidden or far model would otherwise catch taps for nothing).
 * The nearest struck body wins. Others' companion beasts block nothing in a crowded room.
 */
const PAD_PX = 5;          // px: a finger a little off a body still strikes it (rays at these offsets)
export const PET_ROOM_MAX = 15;   // people drawn in the room above which others' companion beasts are not pickable at all
const MIN_ALPHA = 0.35;           // a body fading in or out below this is not there yet

/** True when `o` and all its parents are visible (a model hidden by the crowd, a building, a mount…). */
export function drawn(o) { for (; o; o = o.parent) if (o.visible === false) return false; return true; }

/** A hit on a body that shows: the mesh drawn, its material seen and not (nearly) transparent. */
export function solidHit(h) {
  const o = h && h.object;
  if (!o || !drawn(o)) return false;
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  return ms.some(m => !m || (m.visible !== false && (m.opacity == null || m.opacity >= MIN_ALPHA)));
}

/** Others' companion beasts may be tapped only in a room that is not crowded (`peopleDrawn` = other people drawn). */
export function petsPickable(peopleDrawn) { return peopleDrawn <= PET_ROOM_MAX; }

/** The nearest solid struck body of `root` along the rays in `rays` (each with `.intersectObject(root, true)`) → distance, or null. */
export function bodyDist(rays, root) {
  let best = null;
  for (const ray of rays) {
    for (const h of ray.intersectObject(root, true)) { if (solidHit(h)) { if (best == null || h.distance < best) best = h.distance; break; } }
    if (best != null) return best; // the centre ray first; the offset ones only when it missed
  }
  return best;
}

/** `items`: `[{ id, dist }]` (dist from bodyDist, null = missed) → the id of the nearest struck one, or null (a walk). */
export function nearestStruck(items) {
  let best = null;
  for (const it of items) if (it.dist != null && (!best || it.dist < best.dist)) best = it;
  return best ? best.id : null;
}

/** The tap's rays: the finger's own, then four PAD_PX off (CSS px; W × H the view). */
export function tapRays(camera, px, py, W, H) {
  camera.updateMatrixWorld();
  return [[0, 0], [PAD_PX, 0], [-PAD_PX, 0], [0, PAD_PX], [0, -PAD_PX]].map(([dx, dy]) => {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2((px + dx) / W * 2 - 1, -((py + dy) / H) * 2 + 1), camera);
    return r;
  });
}
