/**
 * Where a rider sits on a Linh Thú, measured on the creature's own mesh (mounts.js rideSize / seatRider / placeRider):
 *
 *   - measureSeat: the top of the body right under the seat (rays straight down over the spine, never the highest
 *     bump of a stretch: a mane, a crest or a dragon's back spikes put riders half a metre in the air), the seat slid
 *     a little to the lowest point near its spot (between two spikes, into the dip of a back), the mesh under it (so
 *     the seat follows that part when the body bobs, rolls or waves) and the body's cross-section there (how wide it
 *     is at each height down its flank: the rider's legs hang round that);
 *   - legSplay (pure, tested): how far the legs spread from straight down so their inner side just rests on the flank;
 *   - seatShift: how far the part under the seat has moved up this frame from where it was measured.
 */
import * as THREE from 'three';

const SLIDE = 0.25;   // the seat may slide this far fore or aft to the lowest point of the back (m)
const STEP = 0.025;   // ...looked at every STEP (m)
const DIP = 0.03;     // ...when it is at least this much lower there (m)
const FOOT = [-0.1, -0.05, 0, 0.05, 0.1]; // the seat's length: rays along it (m)
const KNEES = 0.5, RISE = 0.15; // nothing RISE over the seat closer than KNEES in front of it (m)
const SPINE = 0.08;   // the spine: rays this far either side of the middle line (m)
const ROW = 0.03;     // the cross-section: one row every ROW down the flank (m)
const FAR = 20;
const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3();

function hit(meshes, from, dir) {
  ray.set(from, dir);
  ray.far = FAR * 2;
  const h = ray.intersectObjects(meshes, false);
  return h.length ? h[0] : null;
}
/** The highest point of the body over (x, z), or null. */
const topAt = (meshes, x, z) => hit(meshes, _v.set(x, FAR, z), DOWN);

/**
 * The seat on a creature built at rest (matrices updated, at the origin, facing +x): `meshes` = the body it may sit
 * on, `x` = the spot it was meant for, `flank` = what the legs hang round (with its tail and fins).
 * → { x, y, path, local, restY, rows: [[y, half width], …] from the seat down } or null.
 */
export function measureSeat(g, meshes, x, flank = meshes) {
  // the top of the back under the seat's length every STEP round the spot: the middle one of five rays along the seat
  // (each the highest over the spine), so the seat rests on ridges as a flat seat would, never on one thin spike
  const spine = sx => {
    let top = -Infinity, at = null;
    for (const z of [-SPINE, 0, SPINE]) {
      const h = topAt(meshes, sx, z);
      if (h && h.point.y > top) { top = h.point.y; at = h; }
    }
    return at ? { y: top, at } : null;
  };
  const line = [];
  for (let sx = x - SLIDE; sx <= x + SLIDE + 1e-6; sx += STEP) {
    const foot = FOOT.map(d => spine(sx + d)).filter(Boolean).sort((p, q) => p.y - q.y);
    const mid = spine(sx);
    line.push(foot.length >= 3 && mid ? { x: sx, y: foot[foot.length >> 1].y, at: mid.at } : null);
  }
  const mid = Math.round(SLIDE / STEP);
  let best = line[mid] || line.find(Boolean) || null;
  // ...slid into a dip near it (between two spikes, the hollow of a back) when the back rises at least DIP on both
  // sides of it, never down a slope (the thin end of a body)
  const rise = (i, dir) => { let h = -Infinity; for (let j = i + dir; j >= 0 && j < line.length; j += dir) if (line[j]) h = Math.max(h, line[j].y); return h; };
  for (const p of line) {
    if (!p || !best || p.y >= best.y - DIP) continue;
    const i = line.indexOf(p);
    if (rise(i, -1) >= p.y + DIP && rise(i, 1) >= p.y + DIP && Math.abs(p.x - x) <= SLIDE) best = p;
  }
  if (!best) return null;
  // ...and back from a mane, a crest, a neck or a head rising just in front (the rider's knees and feet go there):
  // the first point ahead standing RISE over the seat must be KNEES away
  for (let d = STEP; d < KNEES; d += STEP) {
    const p = spine(best.x + d);
    if (!p || p.y < best.y + RISE) continue;
    const bx = best.x - (KNEES - d), foot = FOOT.map(e => spine(bx + e)).filter(Boolean).sort((u, v) => u.y - v.y), q = spine(bx);
    if (foot.length >= 3 && q) best = { x: bx, y: foot[foot.length >> 1].y, at: q.at };
    break;
  }
  // the part under the seat, as a path of child indices from g, and the seat in its own frame
  const o = best.at.object, path = [];
  for (let p = o; p && p !== g; p = p.parent) path.unshift(p.parent.children.indexOf(p));
  const local = o.worldToLocal(new THREE.Vector3(best.x, best.y, 0));
  // the cross-section round the seat (and a little ahead, where the legs swing to): half widths down to the ground
  const rows = [];
  for (let y = best.y; y > 0; y -= ROW) {
    let hw = 0;
    for (const ax of [best.x, best.x + 0.15, best.x + 0.3]) {
      for (const side of [1, -1]) {
        const h = hit(flank, _v.set(ax, y, side * FAR), new THREE.Vector3(0, 0, -side));
        if (h) hw = Math.max(hw, Math.abs(h.point.z));
      }
    }
    rows.push([y, hw]);
  }
  return { x: best.x, y: best.y, path, local, restY: g.worldToLocal(new THREE.Vector3(best.x, best.y, 0)).y, rows };
}

/**
 * How far (rad from straight down) a leg spreads to rest on the flank: the least that keeps its inner side out of the
 * body but for `press` (it presses in a little, so it reads as gripping). `rows` [[y, half width]] from the top down,
 * the hip at height `hipY`, `hipZ` out from the middle; the leg `len` long (as seen from the front) and `half` wide.
 */
// legSplay is asked every frame for every rider (a crowd: 12% of the CPU) though its answer barely moves: kept per
// body (`rows`) and the hip / leg numbers rounded to 5 mm (the splay found is the same to the eye)
const splayMemo = new WeakMap();
export function legSplay(rows, hipY, hipZ, len, half, opts = {}) {
  const q = v => Math.round(v * 200);
  const key = `${q(hipY)}|${q(hipZ)}|${q(len)}|${q(half)}|${opts.min || ''}|${opts.max || ''}|${opts.press || ''}`;
  let memo = splayMemo.get(rows);
  if (!memo) { memo = new Map(); splayMemo.set(rows, memo); }
  let t = memo.get(key);
  if (t === undefined) {
    t = legSplayNow(rows, hipY, hipZ, len, half, opts);
    if (memo.size > 400) memo.clear();
    memo.set(key, t);
  }
  return t;
}
function legSplayNow(rows, hipY, hipZ, len, half, { min = 0.12, max = 1.5, press = 0.03 } = {}) {
  const hwAt = y => {
    if (!rows.length || y > rows[0][0]) return 0; // above the back: nothing to rest on
    let r = rows[0];
    for (const q of rows) if (Math.abs(q[0] - y) < Math.abs(r[0] - y)) r = q;
    return r[1];
  };
  for (let t = min; t < max; t += 0.01) {
    const s = Math.sin(t), c = Math.cos(t);
    let pen = -Infinity;
    for (let d = 0; d <= len + 1e-6; d += 0.02) {
      const z = hipZ + d * s - half * c, y = hipY - d * c - half * s;
      pen = Math.max(pen, hwAt(y) - z);
    }
    if (pen <= press) return t;
  }
  return max;
}

/** How far up (world units) the part under the seat stands now from where it was measured. */
export function seatShift(a, seat) {
  let o = a.g;
  for (const i of seat.path) { o = o && o.children[i]; }
  if (!o) return 0;
  const q = _v.copy(seat.local);
  for (let p = o; p && p !== a.g; p = p.parent) { p.updateMatrix(); q.applyMatrix4(p.matrix); }
  return (q.y - seat.restY) * (a.g.scale.y || 1);
}
