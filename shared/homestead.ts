/**
 * The homestead — the one ready-made yard every home starts with (game-data `homestead`). It is fixed and
 * identical for every player; this module is what the server (move-guard) and the client (walking, building
 * keep-out, the cabin's inside) both read, so they agree on what is solid. Coordinates in the data are metres
 * from the spawn point; callers pass the spawn (`meta.spawn`) as the origin.
 *
 * A solid is `{ id, rect: [x1, z1, x2, z2] }` or `{ id, x, z, r }`, tagged `water: true` for the stream (the
 * same shapes the zoo's obstacles have), or `seat: true` for what one sits on (the server does not check those: the one
 * who sits is inside it). Only axis-aligned rects are used for walls, fences and furniture.
 */
import gameData from './game-data.ts';

export interface Point { x: number; z: number }
export type Solid = { id: string; rect: [number, number, number, number]; water?: boolean; seat?: boolean } | { id: string; x: number; z: number; r: number };

type Piece = Record<string, any>;
type Building = Record<string, any>;

const FENCE_HALF = 0.16;

export const homestead = (): Record<string, any> => (gameData as any).homestead;

/** The building's outer box in local metres. */
export function buildingBox(b: Building): [number, number, number, number] {
  return [b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2];
}
/** The floor of the room: the box inside the walls. */
export function buildingInner(b: Building): [number, number, number, number] {
  const [x1, z1, x2, z2] = buildingBox(b);
  return [x1 + b.wall, z1 + b.wall, x2 - b.wall, z2 - b.wall];
}
/** The door gap: its two ends along the wall (z for a +x door). */
export function doorSpan(b: Building): [number, number] {
  return [b.door.at - b.door.w / 2, b.door.at + b.door.w / 2];
}

const rectOf = (x: number, z: number, w: number, d: number, rot = 0): [number, number, number, number] => {
  const q = Math.round(rot / 90) % 2 !== 0;
  const hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
  return [x - hw, z - hd, x + hw, z + hd];
};

/** The solid shapes of one building: four walls (the one with the door has a gap) and its furniture. */
function buildingSolids(id: string, b: Building): Array<Omit<Solid, 'id'> & { id?: string }> {
  const [x1, z1, x2, z2] = buildingBox(b), t = b.wall, [d1, d2] = doorSpan(b);
  const out: any[] = [
    { rect: [x1, z1, x1 + t, z2] },
    { rect: [x1, z1, x2, z1 + t] },
    { rect: [x1, z2 - t, x2, z2] },
    { rect: [x2 - t, z1, x2, d1] },
    { rect: [x2 - t, d2, x2, z2] },
  ];
  for (const f of b.furniture || []) {
    if (f.solid === 'round') out.push({ x: f.x, z: f.z, r: f.r });
    else out.push({ rect: rectOf(f.x, f.z, f.w, f.d, f.rot), ...(f.seat ? { seat: true } : {}) }); // (`seat`: a bed, a stool: whoever lies or sits on it is inside it, the server does not check it)
  }
  return out.map((o, i) => ({ ...o, id: `${id}#${i}` }));
}

/** Cut the z-intervals `gaps` out of a rect (a bridge or a ford across the stream). */
function cutZ(rect: [number, number, number, number], gaps: number[][]): Array<[number, number, number, number]> {
  let parts: Array<[number, number, number, number]> = [rect];
  for (const [g1, g2] of gaps) {
    const next: Array<[number, number, number, number]> = [];
    for (const [x1, z1, x2, z2] of parts) {
      if (g2 <= z1 || g1 >= z2) { next.push([x1, z1, x2, z2]); continue; }
      if (g1 > z1) next.push([x1, z1, x2, g1]);
      if (g2 < z2) next.push([x1, g2, x2, z2]);
    }
    parts = next;
  }
  return parts;
}

/** Cut whole rects out of a rect (a jetty over the pond: still water to look at, walkable to stand on). */
function cutRects(rect: [number, number, number, number], cuts: number[][]): Array<[number, number, number, number]> {
  let parts: Array<[number, number, number, number]> = [rect];
  for (const [c1, c2, c3, c4] of cuts) {
    const next: Array<[number, number, number, number]> = [];
    for (const [x1, z1, x2, z2] of parts) {
      if (c3 <= x1 || c1 >= x2 || c4 <= z1 || c2 >= z2) { next.push([x1, z1, x2, z2]); continue; }
      if (c2 > z1) next.push([x1, z1, x2, c2]);
      if (c4 < z2) next.push([x1, c4, x2, z2]);
      const a = Math.max(z1, c2), b = Math.min(z2, c4);
      if (c1 > x1) next.push([x1, a, c1, b]);
      if (c3 < x2) next.push([c3, a, x2, b]);
    }
    parts = next;
  }
  return parts;
}

/** Every solid of the homestead, in world metres (`origin` = the spawn). */
export function homesteadSolids(origin: Point): Solid[] {
  const data = homestead();
  const out: Solid[] = [];
  const at = (s: any, id: string): Solid => {
    if (s.rect) {
      const [a, b, c, d] = s.rect;
      return { id, rect: [a + origin.x, b + origin.z, c + origin.x, d + origin.z], ...(s.water ? { water: true } : {}), ...(s.seat ? { seat: true } : {}) };
    }
    return { id, x: s.x + origin.x, z: s.z + origin.z, r: s.r };
  };
  for (const p of data.pieces as Piece[]) {
    const id = p.id;
    if (p.kind === 'cabin') { for (const s of buildingSolids(id, data.buildings[p.building])) out.push(at(s, s.id as string)); continue; }
    if (p.kind === 'fence' || p.kind === 'cliff') {
      (p.segs as number[][]).forEach(([x1, z1, x2, z2], i) => out.push(at({ rect: [Math.min(x1, x2) - FENCE_HALF, Math.min(z1, z2) - FENCE_HALF, Math.max(x1, x2) + FENCE_HALF, Math.max(z1, z2) + FENCE_HALF] }, `${id}#${i}`)));
      continue;
    }
    if (p.kind === 'water') {
      let n = 0;
      for (const r of p.rects as number[][]) for (const c0 of cutZ(r as any, p.gaps || [])) for (const c of cutRects(c0, p.cuts || [])) out.push(at({ rect: c, water: true }, `${id}#${n++}`));
      continue;
    }
    if (p.solid === 'round') out.push(at({ x: p.x, z: p.z, r: p.r }, id));
    else if (p.solid === 'rect' || p.kind === 'block') out.push(at({ rect: rectOf(p.x, p.z, p.w, p.d, p.rot), seat: p.kind === 'bench' || p.kind === 'rocker' || p.kind === 'seesaw' }, id));
  }
  return out;
}

/** The room the player stands in (a building's floor), or null: `x`, `z` in world metres. */
export function buildingAt(origin: Point, x: number, z: number, margin = 0): string | null {
  const data = homestead();
  for (const [id, b] of Object.entries(data.buildings as Record<string, Building>)) {
    const [x1, z1, x2, z2] = buildingInner(b);
    if (x > x1 + origin.x - margin && x < x2 + origin.x + margin && z > z1 + origin.z - margin && z < z2 + origin.z + margin) return id;
  }
  return null;
}

/** The homestead's keep-out box in world metres: nothing is built over it, no ground scatter in it. */
export function homesteadArea(origin: Point): [number, number, number, number] {
  const [x1, z1, x2, z2] = homestead().area as number[];
  return [x1 + origin.x, z1 + origin.z, x2 + origin.x, z2 + origin.z];
}
/** True when a world-metre rect touches the homestead's keep-out box. */
export function overlapsHomestead(origin: Point, x1: number, z1: number, x2: number, z2: number): boolean {
  const [a, b, c, d] = homesteadArea(origin);
  return x1 < c && x2 > a && z1 < d && z2 > b;
}
/** Every food the homestead grows (the crops' items) or makes (what the windmill turns a food into): what Nana may hold and throw. */
export function homeFoods(): string[] {
  const c = homestead().crops, out = new Set<string>();
  for (const k of Object.values(c) as any[]) if (k && typeof k === 'object' && k.items) for (const item of Object.values(k.items)) out.add(item as string);
  for (const item of Object.values(c.mill)) out.add(item as string);
  return [...out];
}
/** What the food stall of Sở Thú sells (game-data plaza.stall.items): zoo foods the garden does not grow yet. */
export function stallFoods(): string[] {
  const st = (gameData as any).plaza && (gameData as any).plaza.stall;
  return st && Array.isArray(st.items) ? st.items : [];
}
/** The snacks of the food stall made for Linh Thú (game-data plaza.stall.linhItems): fed to a Linh Thú, never thrown at a zoo animal. */
export function stallLinhFoods(): string[] {
  const st = (gameData as any).plaza && (gameData as any).plaza.stall;
  return st && Array.isArray(st.linhItems) ? st.linhItems : [];
}
/** Every food Nana may hold and throw: the garden's and the stall's (a food the garden grows later keeps its id). */
export function heldFoods(): string[] {
  return [...new Set([...homeFoods(), ...stallFoods()])];
}
/** The crop plot of a piece (a bed, a field or a fruit tree): the food it gives and the area that counts as at it (local metres, grown by its reach), or null. */
export function cropPlot(id: string): { item: string; rect: [number, number, number, number] } | null {
  const c = homestead().crops, p = (homestead().pieces as Piece[]).find(q => q.id === id), k = p && c[p.kind];
  const item = k && k.items && k.items[p![k.key]];
  if (!item) return null;
  const r: [number, number, number, number] = p!.kind === 'tree' ? [p!.x - k.halfM, p!.z - k.halfM, p!.x + k.halfM, p!.z + k.halfM]
    : p!.rect ? p!.rect : [p!.x - p!.w / 2, p!.z - p!.d / 2, p!.x + p!.w / 2, p!.z + p!.d / 2];
  return { item, rect: [r[0] - k.reachM, r[1] - k.reachM, r[2] + k.reachM, r[3] + k.reachM] };
}
/** A named spot in world metres. */
export function spotAt(origin: Point, name: string): Point | null {
  const s = homestead().spots[name];
  return s ? { x: s.x + origin.x, z: s.z + origin.z } : null;
}

/** The homestead's origin (where its local metres start) from a world's spawn point: the spawn sits at the `spawn` spot. */
export function homesteadOrigin(spawn: Point): Point {
  const s = homestead().spots.spawn;
  return { x: spawn.x - s.x, z: spawn.z - s.z };
}
