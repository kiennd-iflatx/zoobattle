/**
 * How high Nana stands at a point of the homestead, in metres over the lawn: one pure function that mirrors what is
 * DRAWN, surface by surface (the island's slab, the terraces, each stair tread, the bridge's planks, the jetty, the cabin
 * floor, its porch and steps). Surfaces never add up: the highest one under the point wins, so a stair that lies on a
 * terrace cannot lift her twice. `scripts` check it against the drawn meshes (error < 3 cm).
 */
import { buildingBox, buildingInner } from '@shared/homestead';

const STEPS = 6; // treads per stair (areas.js stairs)

export function makeHeightFn(data) {
  const SLAB = data.slab.height, slab = data.slab.rects, P = data.pieces;
  const terraces = P.filter(p => p.kind === 'terrace'), stairs = P.filter(p => p.kind === 'stairs'), decks = P.filter(p => p.deck);
  const bridge = P.find(p => p.kind === 'bridge'), jetty = P.find(p => p.kind === 'jetty');
  const buildings = Object.values(data.buildings).map(b => ({ inner: buildingInner(b), box: buildingBox(b), b }));
  const inR = (x, z, [x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2;
  return function heightAt(lx, lz) {
    if (!slab.some(r => inR(lx, lz, r))) return 0;
    let y = 0; // relative to the slab's top
    for (const t of terraces) if (inR(lx, lz, t.rect)) y = Math.max(y, t.h);
    for (const t of decks) if (inR(lx, lz, t.deck)) y = Math.max(y, t.y + t.h);
    for (const s of stairs) {
      const [x1, z1, x2, z2] = s.rect;
      if (!inR(lx, lz, s.rect)) continue;
      const u = s.dir < 0 ? (z2 - lz) / (z2 - z1) : (lz - z1) / (z2 - z1), i = Math.min(STEPS - 1, Math.floor(u * STEPS));
      y = Math.max(y, s.h0 + (s.h1 - s.h0) * (i + 1) / STEPS);
    }
    if (bridge && Math.abs(lz - bridge.z) < bridge.w / 2 && Math.abs(lx - bridge.x) < bridge.len / 2) {
      const n = Math.round(bridge.len / 0.45), seg = bridge.len / n, i = Math.min(n - 1, Math.floor((lx - (bridge.x - bridge.len / 2)) / seg));
      const xc = -bridge.len / 2 + (i + 0.5) * seg;
      y = Math.max(y, 0.55 * (1 - (xc / (bridge.len / 2)) ** 2) + 0.10);
    }
    if (jetty && Math.abs(lz - jetty.z) < jetty.w / 2 && Math.abs(lx - jetty.x) < jetty.len / 2) y = -0.02;
    for (const { inner, box, b } of buildings) {
      if (inR(lx, lz, inner)) y = Math.max(y, 0.07);
      const px1 = box[2], px2 = px1 + 2.2, sz = b.door.at;
      if (lx > px1 && lx < px2 && lz > box[1] && lz < box[1] + 0 + (b.z + 2.3 - box[1])) y = Math.max(y, 0.15);
      if (lx > px2 + 0.225 && lx < px2 + 0.775 && Math.abs(lz - sz) < 0.8) y = Math.max(y, 0.09);
      else if (lx > px2 + 0.75 && lx < px2 + 1.25 && Math.abs(lz - sz) < 0.8) y = Math.max(y, 0.05);
      if (lx > box[2] - 0.45 && lx < box[2] + 0.05 && Math.abs(lz - sz) < (b.door.w + 0.3) / 2) y = Math.max(y, 0.1);
    }
    return SLAB + y;
  };
}
