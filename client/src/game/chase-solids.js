/**
 * What stands between the chase camera and the player, from the drawn scene itself (world.playerObst has no heights:
 * a roof or a stall it does not list hid the player). The still meshes the world draws (merged chunks: world.staticRoot) are
 * folded ONCE into a coarse height band grid: per CELL m square the lowest and highest point of every triangle
 * above the ground (`GROUND_Y`). A point of the camera line is inside something when its height lies within the band.
 * Built a few ms per frame (never a hitch), dropped when the chase view ends. Moving things (people, beasts) are
 * never in it: the player's own Linh Thú and other players are not hidden or faded by this.
 */
const CELL = 0.75;
const GROUND_Y = 0.5;          // triangles lower than this (ground, paths, water, floors) are no blockers
const MAX_SPAN = 24;           // a triangle covering more cells than this is skipped (a sky dome, a big plane)
const SLICE_TRIS = 2500;       // triangles between two clock checks
const key = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);

let grid = null; // the serving one: { lo: Map, hi: Map, world, sig }
let next = null; // the one being folded (+ gen)
let checkAt = 0;

const meshesOf = root => {
  const list = [];
  root.traverse(o => { if (o.isMesh && o.visible && (o.layers.mask & 1) && o.geometry && o.geometry.attributes.position) list.push(o); });
  return list;
};
const signature = list => list.length * 1000003 + (list.length ? list[list.length - 1].id : 0) + list.reduce((n, m) => n + m.geometry.attributes.position.count, 0);

function* fold(list, g) {
  const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let n = 0;
  for (const mesh of list) {
    mesh.updateWorldMatrix(true, false);
    const e = mesh.matrixWorld.elements, pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
    const count = idx ? idx.count : pos.count;
    const at = i => (idx ? idx.getX(i) : i);
    for (let t = 0; t + 2 < count; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = at(t + k), x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const y0 = Math.min(v[1], v[4], v[7]), y1 = Math.max(v[1], v[4], v[7]);
      if (y1 >= GROUND_Y) {
        const ix0 = Math.floor(Math.min(v[0], v[3], v[6]) / CELL), ix1 = Math.floor(Math.max(v[0], v[3], v[6]) / CELL);
        const iz0 = Math.floor(Math.min(v[2], v[5], v[8]) / CELL), iz1 = Math.floor(Math.max(v[2], v[5], v[8]) / CELL);
        if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) <= MAX_SPAN * MAX_SPAN) {
          for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
            const k = key(ix, iz), lo = g.lo.get(k);
            if (lo === undefined) { g.lo.set(k, y0); g.hi.set(k, y1); } else { if (y0 < lo) g.lo.set(k, y0); if (y1 > g.hi.get(k)) g.hi.set(k, y1); }
          }
        }
      }
      if (++n % SLICE_TRIS === 0) yield;
    }
  }
}

/**
 * Keep the grid of `world` fresh, within `budgetMs` of this frame. A changed scene (the cabin's roof lifting, a build
 * item) is folded into a NEW grid on the side while the old one keeps serving, so the camera never jumps. True when one serves.
 */
export function stepSolids(world, budgetMs = 2) {
  if (!world || !world.staticRoot) return false;
  if (grid && grid.world !== world) { grid = null; next = null; }
  const now = performance.now();
  if (now > checkAt) {
    checkAt = now + 1500;
    const list = meshesOf(world.staticRoot), sig = signature(list), cur = next || grid;
    if (!cur || cur.sig !== sig) {
      next = { lo: new Map(), hi: new Map(), world, sig, gen: null };
      next.gen = fold(list, next);
    }
  }
  if (next) {
    const until = performance.now() + budgetMs;
    do { if (next.gen.next().done) { next.gen = null; grid = next; next = null; break; } } while (performance.now() < until);
  }
  return !!grid;
}
export function dropSolids() { grid = null; next = null; checkAt = 0; }

/** Is the point (x, y, z) inside what the scene draws (needs a ready grid)? */
export function solidAt(x, y, z) {
  const k = key(Math.floor(x / CELL), Math.floor(z / CELL)), hi = grid.hi.get(k);
  return hi !== undefined && y < hi - 0.1 && y > grid.lo.get(k) - 0.1;
}

/**
 * Same, but only for something with some width: a post, a trunk or a lamp is ONE solid cell with no solid cell touching it
 * (side or corner) in the same band. Any neighbour at all (a counter two cells long, the end cell of a thin wall, a
 * stair-step diagonal fence) makes it a real blocker. For the camera's own ring only: a thin thing passed at the edge of
 * the ring made it pump in and out. Never use it for the line player→camera: that one must see every real blocker.
 */
export function solidWideAt(x, y, z) {
  if (!solidAt(x, y, z)) return false;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if ((dx || dz) && solidAt(x + dx * CELL, y, z + dz * CELL)) return true;
  }
  return false;
}
