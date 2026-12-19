/**
 * Shared Map Model — ZooMap class.
 * No DOM or Three.js dependency. Used by both server (generation) and client (editor).
 */

import { GRID, PATH_KINDS, LEGACY_PATH_KINDS, MAP_FORMAT, MAP_VERSION, } from './config.ts';

export interface Stamp {
  fence?: string;
  floor?: string;
  /** A stretch of one side left without a wall: [side 'n'|'s'|'w'|'e', from cell, to cell] */
  open?: [string, number, number];
  /** The second arm of an L-shaped tank, on its main arm: [gx, gz, w, h] */
  wing?: number[];
  id: number;
  tool: string;
  gx: number;
  gz: number;
  yaw: number;
  w: number;
  h: number;
  label?: string;
}

interface HistoryEntry {
  paths: (string | null)[][];
  stamps: Stamp[];
  activeW: number;
  activeH: number;
  fence: string;
}

const emptyGrid = (): (string | null)[][] => Array.from({ length: GRID.H }, () => Array(GRID.W).fill(null));

export class ZooMap {
  history: HistoryEntry[] = [];
  yaw = 0;
  signIdx = 0;
  fence: string;
  paths: (string | null)[][] = emptyGrid();
  stamps: Stamp[] = [];
  nextId = 1;
  activeW = GRID.W;
  activeH = GRID.H;

  constructor(defaultFence = 'wood') {
    this.fence = defaultFence;
    this.reset();
  }

  reset(activeW = GRID.W, activeH = GRID.H): void {
    this.paths = emptyGrid();
    this.stamps = [];
    this.nextId = 1;
    this.activeW = activeW;
    this.activeH = activeH;
  }

  inBounds(gx: number, gz: number): boolean {
    return gx >= 0 && gx < GRID.W && gz >= 0 && gz < GRID.H;
  }

  extent(): { w: number; h: number } {
    let w: number = this.activeW, h: number = this.activeH;
    for (let z = 0; z < GRID.H; z++)
      for (let x = 0; x < GRID.W; x++)
        if (this.paths[z][x]) { w = Math.max(w, x + 1); h = Math.max(h, z + 1); }
    for (const s of this.stamps) { w = Math.max(w, s.gx + s.w); h = Math.max(h, s.gz + s.h); }
    return { w, h };
  }

  undo(): boolean {
    const h = this.history.pop();
    if (!h) return false;
    Object.assign(this, {
      paths: h.paths, stamps: h.stamps,
      activeW: h.activeW, activeH: h.activeH,
      fence: h.fence || 'wood'
    });
    return true;
  }

  setCell(gx: number, gz: number, kind: string | null): void {
    if (this.inBounds(gx, gz)) this.paths[gz][gx] = kind;
  }

  paintRect(x1: number, z1: number, x2: number, z2: number, kind: string | null = 'stone'): void {
    for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++)
      for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++)
        this.setCell(x, z, kind);
  }

  addStamp(tool: string, gx: number, gz: number, w = 1, h = 1, yaw = 0, label?: string): Stamp {
    const s: Stamp = { id: this.nextId++, tool, gx, gz, yaw, w, h };
    if (label) s.label = label;
    this.stamps.push(s);
    return s;
  }

  removeStamp(id: number): void { this.stamps = this.stamps.filter(s => s.id !== id); }

  toJSON(): Record<string, unknown> {
    return {
      format: MAP_FORMAT, version: MAP_VERSION, name: 'MadZoo: Spirit Beast Duel',
      grid: { width: GRID.W, height: GRID.H, cellSize: GRID.CELL },
      paths: this.paths.map(r => r.slice()),
      objects: this.stamps.map(s => {
        const o: Record<string, unknown> = { id: s.id, tool: s.tool, gx: s.gx, gz: s.gz, yaw: s.yaw || 0, w: s.w, h: s.h };
        if (s.label) o.label = s.label;
        if (s.fence) o.fence = s.fence;
        if (s.floor) o.floor = s.floor;
        if (s.open) o.open = s.open;
        if (s.wing) o.wing = s.wing;
        return o;
      }),
      fence: this.fence,
      mapYaw: this.yaw,
      exportedAt: new Date().toISOString()
    };
  }

  /**
   * Load from JSON data. validTools is a Set of known tool IDs.
   * fenceIds is a Set of known fence type IDs.
   */
  load(data: Record<string, unknown>, validTools?: Set<string>, fenceIds?: Set<string>): void {
    const fail = (msg: string): never => { throw new Error(msg); };
    if (!data || data.format !== MAP_FORMAT || data.version !== MAP_VERSION)
      fail('Not a map file of this game, or a version that is not supported');
    const grid = data.grid as Record<string, number> | undefined;
    if (!grid || grid.width !== GRID.W || grid.height !== GRID.H)
      fail('The grid size in the file does not fit');
    const rawPaths = data.paths as unknown[][];
    if (!Array.isArray(rawPaths) || rawPaths.length !== GRID.H ||
        rawPaths.some(r => !Array.isArray(r) || r.length !== GRID.W))
      fail('Invalid path data');

    const paths = rawPaths.map(r => r.map(v => {
      if (v === null || (typeof v === 'string' && PATH_KINDS[v])) return v as string | null;
      if (typeof v === 'string' && v in LEGACY_PATH_KINDS) return LEGACY_PATH_KINDS[v as keyof typeof LEGACY_PATH_KINDS];
      return fail('Invalid path type in the JSON file');
    }));

    const rawObjects = data.objects as Record<string, unknown>[];
    if (!Array.isArray(rawObjects)) fail('The JSON file has no object list');
    const fin = Number.isFinite;
    const stamps: Stamp[] = rawObjects.map((s, i) => {
      const toolOk = validTools ? validTools.has(s.tool as string) : true;
      const ok = s && toolOk && [s.gx, s.gz, s.w, s.h, (s.yaw as number) || 0].every(v => fin(v as number)) &&
        (s.w as number) >= 1 && (s.h as number) >= 1 && (s.gx as number) >= 0 && (s.gz as number) >= 0 &&
        (s.gx as number) + (s.w as number) <= GRID.W && (s.gz as number) + (s.h as number) <= GRID.H;
      if (!ok) fail('Object ' + (i + 1) + ' is invalid');
      const o: Stamp = { id: fin(s.id as number) ? s.id as number : i + 1, tool: s.tool as string, gx: s.gx as number, gz: s.gz as number, yaw: (s.yaw as number) || 0, w: s.w as number, h: s.h as number };
      if (typeof s.label === 'string') o.label = s.label;
      return o;
    });

    if (data.fence !== undefined && fenceIds && !fenceIds.has(data.fence as string))
      fail('Fence style "' + data.fence + '" does not exist');
    const legacy = rawObjects.find(o => o && typeof o.fence === 'string' && fenceIds && fenceIds.has(o.fence));
    const fence = (data.fence as string) || (legacy && legacy.fence as string) || 'wood';

    Object.assign(this, {
      paths, stamps, fence,
      nextId: Math.max(0, ...stamps.map(s => s.id)) + 1,
      yaw: fin(data.mapYaw as number) ? data.mapYaw as number : 0,
      activeW: GRID.W, activeH: GRID.H, history: []
    });
  }
}

export { emptyGrid, };
