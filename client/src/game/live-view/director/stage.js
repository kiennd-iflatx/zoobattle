/**
 * The director's hands on the page (no rules here: ./core.js decides): the game's own perspective camera placed on a
 * shot's pose, the dark curtain of a fade or a new day, and the scene's sight test (the back camera's solid grid).
 * Shared by the live view (./live.js) and the lab page (client/src/director-lab.js).
 */
const NEAR = 0.15; // the close shots stand ~1 m from her hands: the usual 1 m near plane would cut her

/**
 * Take the engine's camera for the director: the perspective one, no orbit controls. Returns the function that gives
 * it back as it was (camera kind, controls, near plane).
 */
export function takeCamera(engine) {
  const was = { kind: engine.cameraKind, enabled: engine.controls.enabled, near: engine.camera.near };
  if (engine.cameraKind !== 'perspective') engine.setCameraType('perspective');
  engine.controls.enabled = false;
  return () => {
    const cam = engine.camera;
    cam.near = was.near; cam.zoom = 1; cam.updateProjectionMatrix();
    engine.controls.enabled = was.enabled;
    if (engine.cameraKind !== was.kind) engine.setCameraType(was.kind);
    else engine.resetOrbit();
  };
}

/** Put the camera on `pose` ({ pos, target, fov }) for this frame: a straight cut is just a new pose. */
export function applyPose(engine, pose) {
  if (engine.cameraKind !== 'perspective') engine.setCameraType('perspective'); // (a room change gives the player's kind back)
  const cam = engine.camera;
  if (cam.zoom !== 1 || cam.fov !== pose.fov || cam.near !== NEAR) { cam.zoom = 1; cam.fov = pose.fov; cam.near = NEAR; cam.updateProjectionMatrix(); }
  cam.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
  engine.controls.target.set(pose.target.x, pose.target.y, pose.target.z); // (the haze, the shadow box and the far levels measure from it)
  cam.lookAt(pose.target.x, pose.target.y, pose.target.z);
  cam.updateMatrixWorld();
}

/** A black sheet over the picture (`set(0..1)`), written only when it changes. */
export function makeCurtain(parent) {
  const el = document.createElement('div');
  el.className = 'dir-curtain';
  Object.assign(el.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', zIndex: '3' });
  el.hidden = true;
  if (parent) parent.append(el);
  let shown = 0;
  return {
    el,
    set(v) {
      const k = Math.round(Math.max(0, Math.min(1, v || 0)) * 100) / 100;
      if (k === shown) return;
      shown = k;
      el.hidden = k <= 0;
      el.style.opacity = String(k);
    },
    remove() { el.remove(); },
  };
}

/*
 * The scene's sight test. The chase camera's solid grid (game/chase-solids.js) keeps ONE height band per 0.75 m cell,
 * so under the porch roof (deck at the bottom, roof at the top) everything reads solid and Nana sitting on the porch is
 * "hidden" from every side. The director folds the same drawn still meshes (world.staticRoot, layer 0, visible) into
 * a finer grid of its own: 0.5 m cells, and per cell a 32-bit mask of 0.25 m height slices from -1 m to 7 m, so a
 * roof over her head and the deck under her feet leave the air between them clear. Folded a little each frame
 * (never a hitch), folded again on the side when the scene changes (the cabin's roof hidden as she steps in, and once
 * more when its near walls have sunk), the old grid serving meanwhile. Moving things (people,
 * animals) are never in it: the director tests people itself (frame.js peopleBlock).
 */
const CELL = 0.5, SLICE = 0.25, Y0 = -1, SLICES = 32;
const MAX_CELLS = 48 * 48;   // a triangle wider than this is no blocker (a sky dome, a big ground plane)
const SLICE_TRIS = 2000;     // triangles between two clock checks
const STEP = 0.2;            // metres between the samples of a line
const SKIP = 0.35;           // her own cell: the first samples next to her body are not tested
const gkey = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);
const sliceOf = y => Math.floor((y - Y0) / SLICE);

function stillMeshes(root) {
  const list = [];
  root.traverse(o => { if (o.isMesh && o.visible && (o.layers.mask & 1) && o.geometry && o.geometry.attributes.position) list.push(o); });
  return list;
}
/** What the grid was folded from: the meshes and their sizes (a roof hidden or shown, a build item added). */
const signatureOf = list => list.length * 1000003 + (list.length ? list[list.length - 1].id : 0) + list.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
function* fold(list, map) {
  const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let n = 0;
  for (const mesh of list) {
    mesh.updateWorldMatrix(true, false);
    const e = mesh.matrixWorld.elements, pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = idx ? idx.getX(t + k) : t + k, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const s0 = Math.max(0, sliceOf(Math.min(v[1], v[4], v[7]))), s1 = Math.min(SLICES - 1, sliceOf(Math.max(v[1], v[4], v[7])));
      if (s1 >= s0) {
        const ix0 = Math.floor(Math.min(v[0], v[3], v[6]) / CELL), ix1 = Math.floor(Math.max(v[0], v[3], v[6]) / CELL);
        const iz0 = Math.floor(Math.min(v[2], v[5], v[8]) / CELL), iz1 = Math.floor(Math.max(v[2], v[5], v[8]) / CELL);
        if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) <= MAX_CELLS) {
          const bits = (s1 >= 31 ? 0xFFFFFFFF : ((1 << (s1 + 1)) - 1)) & ~((1 << s0) - 1);
          for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) { const k = gkey(ix, iz); map.set(k, (map.get(k) | 0) | bits); }
        }
      }
      if (++n % SLICE_TRIS === 0) yield;
    }
  }
}

/**
 * `blocked(from, to)` samples the line from her (`to`) to the camera (`from`) in the grid; `step(ms)` keeps the grid
 * fresh within that much of this frame. Until the first grid is folded nothing counts as hidden.
 */
export function sceneSight(world) {
  let grid = null, next = null, checkAt = 0, againAt = 0, folds = 0;
  const solid = (x, y, z) => {
    const s = sliceOf(y);
    if (s < 0 || s >= SLICES) return false;
    return ((grid.get(gkey(Math.floor(x / CELL), Math.floor(z / CELL))) | 0) & (1 << s)) !== 0;
  };
  return {
    step(budgetMs = 1.5) {
      if (!world || !world.staticRoot) return false;
      const now = performance.now();
      if (now > checkAt) {
        checkAt = now + 1500;
        const list = stillMeshes(world.staticRoot), sig = signatureOf(list);
        // a change (the cabin's roof hidden as she steps in) moves things for a while yet (its near walls sink over
        // 0.9 s): the grid is folded once more when they have settled
        const changed = (next ? next.sig : grid ? grid.sig : null) !== sig, settle = againAt && now > againAt;
        if (changed || settle) { const map = new Map(); next = { map, sig, gen: fold(list, map) }; againAt = changed && grid ? now + 2500 : 0; folds++; }
      }
      if (next) {
        const until = performance.now() + budgetMs;
        do { if (next.gen.next().done) { grid = next.map; grid.sig = next.sig; next = null; break; } } while (performance.now() < until);
      }
      return !!grid;
    },
    get ready() { return !!grid; },
    /** How many times the grid was folded (a debugging aid: it should only grow when the scene changes). */
    get folds() { return folds; },
    /** The height slices taken in the cell at (x, z) (a debugging aid): a 32-bit mask, slice i = y from -1 + i/4 m. */
    maskAt(x, z) { return grid ? (grid.get(gkey(Math.floor(x / CELL), Math.floor(z / CELL))) | 0) >>> 0 : 0; },
    blocked(from, to) {
      if (!grid) return false;
      const dx = from.x - to.x, dy = from.y - to.y, dz = from.z - to.z, len = Math.hypot(dx, dy, dz);
      for (let t = SKIP; t < len - 0.2; t += STEP) {
        const k = t / len;
        if (solid(to.x + dx * k, to.y + dy * k, to.z + dz * k)) return true;
      }
      return false;
    },
  };
}
