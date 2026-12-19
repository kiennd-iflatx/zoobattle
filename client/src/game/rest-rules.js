import * as THREE from 'three';

/**
 * How far an animal's body drops when it lies down or crouches (ai.js pose), pure.
 * A four-legged one folds its legs and settles its belly ON the ground: the drop is the belly's own clearance
 * (`belly`, the lowest point of its trunk standing, m at scale 1), never more: the hip height (`legH`) is
 * higher than the belly on a lion or a horse, so dropping by the hip sank them. A two-legged one cannot lie
 * down: it crouches 30% of a leg, its legs shortened by the same so the feet stay on the ground.
 * @param {{legCount:number, legH:number, belly:number, lie:number}} o  lie: 0 standing .. 1 down
 * @returns {{drop:number, legScale:number}}  drop in metres at scale 1; legScale: y scale of a two-legged one's legs (1 = full)
 */
export function restDrop({ legCount, legH, belly, lie }) {
  const clear = Math.max(0, Number.isFinite(belly) ? belly : legH);
  if (legCount === 4) return { drop: lie * Math.min(0.9 * legH, clear), legScale: 1 };
  const drop = lie * Math.min(0.3 * legH, clear);
  return { drop, legScale: legH > 0.01 ? Math.max(0.1, 1 - drop / legH) : 1 };
}

/** The lowest point of an animal's trunk standing (m at scale 1): its meshes but legs, tail, wings, head and auras. */
export function bellyOf(a) {
  const skip = new Set([...(a.legs || []), ...(a.wings || []), ...(a.swings || []), a.tail, a.head].filter(Boolean));
  a.g.updateWorldMatrix(true, true);
  const inv = a.g.matrixWorld.clone().invert(), box = new THREE.Box3(), m = new THREE.Matrix4();
  let low = Infinity;
  a.g.traverse(o => {
    if (!o.isMesh || !o.geometry || o.name === 'spirit-aura') return;
    for (let p = o; p && p !== a.g; p = p.parent) if (skip.has(p) || p.name === 'spirit-aura') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    if (box.min.y < low) low = box.min.y;
  });
  return Number.isFinite(low) ? Math.max(0, low) : undefined;
}
