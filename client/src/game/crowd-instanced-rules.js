/**
 * The pure half of crowd-instanced.js (no three, no DOM; unit tested): how many players a quality draws as one
 * batched crowd, the size of the shared vertex / index pools, the layout of the per-player data texture and the
 * chunk allocator of the pools.
 */

/**
 * Per quality: `max` players drawn in the batch at once (crowd-lod.js tier `inst`, nearest first after the `full`
 * ones), `verts` vertices in the pool (a person is ~800–1 300 with hair, face and clothes; past it the next ones are
 * impostors), `idx` indices. Triangles a frame ≈ max × ~550 (× 2 with the shadow pass): a 2015 iPad drew 250
 * instanced people at 44 fps and became triangle-bound near 1.4 M; low has no shadow pass.
 */
export const INST = {
  low:    { max: 80,  verts: 80 * 1400,  idx: 80 * 2100 },
  medium: { max: 120, verts: 120 * 1400, idx: 120 * 2100 },
  high:   { max: 200, verts: 200 * 1400, idx: 200 * 2100 },
};
/** Rows of the data texture: the batch plus players still fading out. */
export const rowsFor = q => Math.ceil(q.max * 1.25) + 8;
/** Vertices / indices per pool chunk (a person takes whole chunks, anywhere in the pool). */
export const VCHUNK = 256, ICHUNK = 384;

/**
 * The data texture: one row per player, TEXELS RGBA float texels:
 *   0–2  the model's matrix, rows (affine: x, y, z, translation);
 *   3    (fade 0..1, 0, 0, 0);
 *   4+2k the quaternion of part k+1 (legs[0], legs[1], arms[0], arms[1], headG), 5+2k its pivot (position in the model).
 * Part 0 is the body (the model's own space). A vertex is (slot, part + 8 · press) in its `aCrowd` attribute; `press`
 * marks the pixel skin's parts (person-skin.js presses its brightest colours a little more than the toon shader).
 */
export const TEXELS = 16;
export const PARTS = 6; // body, 2 legs, 2 arms, head
export const quatTexel = part => 2 + 2 * part;   // part 1..5
export const pivotTexel = part => 3 + 2 * part;
export const PRESS = 8;
export const packPart = (part, press) => part + (press ? PRESS : 0);

/**
 * A pool cut into equal chunks; a person takes any `n` free ones, lowest first (the used range stays short:
 * the draw range ends at the highest chunk in use).
 */
export class ChunkPool {
  constructor(chunks) { this.size = chunks; this.used = new Uint8Array(chunks); this.count = 0; this.top = 0; }
  /** `n` free chunks (lowest first), or null when the pool has fewer free. */
  alloc(n) {
    if (n > this.size - this.count) return null;
    const out = [];
    for (let i = 0; i < this.size && out.length < n; i++) if (!this.used[i]) { this.used[i] = 1; out.push(i); }
    this.count += n;
    if (out.length) this.top = Math.max(this.top, out[out.length - 1] + 1);
    return out;
  }
  free(list) {
    for (const i of list) if (this.used[i]) { this.used[i] = 0; this.count--; }
    while (this.top > 0 && !this.used[this.top - 1]) this.top--;
  }
  get freeCount() { return this.size - this.count; }
}

/** Row numbers of the data texture: a free list, lowest first. */
export class Rows {
  constructor(n) { this.free = []; for (let i = n - 1; i >= 0; i--) this.free.push(i); }
  take() { return this.free.length ? this.free.pop() : -1; }
  give(r) { this.free.push(r); this.free.sort((a, b) => b - a); }
}

/** Chunks needed for `n` items. */
export const chunksFor = (n, size) => Math.ceil(n / size);
/** Where item `i` of a person lands in the pool, given its chunks. */
export const poolIndex = (chunks, i, size) => chunks[Math.floor(i / size)] * size + (i % size);
