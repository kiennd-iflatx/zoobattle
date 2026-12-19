import { GRID, EDITOR_GRID, PATH_KINDS, LEGACY_PATH_KINDS, MAP_FORMAT, MAP_VERSION, } from './config.js';
import { Registry, isPaintTool } from '../engine/registry.js';
import { DEFAULT_FENCE } from './builders.js';

const emptyGrid = () => Array.from({ length: GRID.H }, () => Array(GRID.W).fill(null));

class ZooMap {
  constructor() { this.history = []; this.yaw = 0; this.signIdx = 0; this.fence = DEFAULT_FENCE; this.reset(); }
  reset(activeW = EDITOR_GRID.W, activeH = EDITOR_GRID.H) { this.paths = emptyGrid(); this.stamps = []; this.nextId = 1; this.activeW = activeW; this.activeH = activeH; }
  inBounds(gx, gz) { return gx >= 0 && gx < GRID.W && gz >= 0 && gz < GRID.H; }
  extent() {
    let w = this.activeW, h = this.activeH;
    for (let z = 0; z < GRID.H; z++) for (let x = 0; x < GRID.W; x++) if (this.paths[z][x]) { w = Math.max(w, x + 1); h = Math.max(h, z + 1); }
    for (const s of this.stamps) { w = Math.max(w, s.gx + s.w); h = Math.max(h, s.gz + s.h); }
    return { w, h };
  }
  undo() {
    const h = this.history.pop();
    if (!h) return false;
    Object.assign(this, { paths: h.paths, stamps: h.stamps, activeW: h.activeW, activeH: h.activeH, fence: h.fence || DEFAULT_FENCE });
    return true;
  }
  setCell(gx, gz, kind) { if (this.inBounds(gx, gz)) this.paths[gz][gx] = kind; }
  paintRect(x1, z1, x2, z2, kind = 'stone') {
    for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) this.setCell(x, z, kind);
  }
  addStamp(tool, gx, gz, w = 1, h = 1, yaw = 0, label) {
    const s = { id: this.nextId++, tool, gx, gz, yaw, w, h };
    if (label) s.label = label;
    this.stamps.push(s);
    return s;
  }
  removeStamp(id) { this.stamps = this.stamps.filter(s => s.id !== id); }
  toJSON() {
    return {
      format: MAP_FORMAT, version: MAP_VERSION, name: 'MadZoo: Spirit Beast Duel',
      grid: { width: GRID.W, height: GRID.H, cellSize: GRID.CELL },
      paths: this.paths.map(r => r.slice()),
      objects: this.stamps.map(s => {
        const o = { id: s.id, tool: s.tool, gx: s.gx, gz: s.gz, yaw: s.yaw || 0, w: s.w, h: s.h };
        if (s.label) o.label = s.label;
        if (s.fence) o.fence = s.fence;
        if (s.floor) o.floor = s.floor;
        if (s.open) o.open = s.open;
        if (s.wing) o.wing = s.wing;
        return o;
      }),
      fence: this.fence, // kiểu rào của cả map
      mapYaw: this.yaw, exportedAt: new Date().toISOString()
    };
  }
  /**
   * @param {Object} data map JSON. Maps smaller than the grid (older exports) are padded.
   * @param {{ skipUnknown?: boolean }} [opts] skipUnknown: drop stamps whose tool this
   *   client does not know instead of rejecting the map (maps sent by the server).
   */
  load(data, opts = {}) {
    const fail = msg => { throw new Error(msg); };
    if (!data || data.format !== MAP_FORMAT || data.version !== MAP_VERSION) fail('Not a map file of this game, or a version that is not supported');
    const gw = data.grid && data.grid.width, gh = data.grid && data.grid.height;
    if (!(gw >= 1 && gw <= GRID.W && gh >= 1 && gh <= GRID.H)) fail('The grid size in the file does not fit');
    if (!Array.isArray(data.paths) || data.paths.length !== gh || data.paths.some(r => !Array.isArray(r) || r.length !== gw)) fail('Invalid path data');
    const paths = emptyGrid();
    data.paths.forEach((r, z) => r.forEach((v, x) => {
      if (v === null || PATH_KINDS[v]) paths[z][x] = v;
      else if (v in LEGACY_PATH_KINDS) paths[z][x] = LEGACY_PATH_KINDS[v]; // vd. đường cỏ cũ → nền cỏ
      else fail('Invalid path type in the JSON file');
    }));
    if (!Array.isArray(data.objects)) fail('The JSON file has no object list');
    const fin = Number.isFinite;
    const objects = opts.skipUnknown ? data.objects.filter(s => s && Registry.tool(s.tool)) : data.objects;
    const stamps = objects.map((s, i) => {
      const ok = s && Registry.tool(s.tool) && !isPaintTool(s.tool) && [s.gx, s.gz, s.w, s.h, s.yaw || 0].every(fin) &&
        s.w >= 1 && s.h >= 1 && s.gx >= 0 && s.gz >= 0 && s.gx + s.w <= GRID.W && s.gz + s.h <= GRID.H;
      if (!ok) fail('Object ' + (i + 1) + ' is invalid');
      const o = { id: fin(s.id) ? s.id : i + 1, tool: s.tool, gx: s.gx, gz: s.gz, yaw: s.yaw || 0, w: s.w, h: s.h };
      if (typeof s.label === 'string') o.label = s.label;
      if (typeof s.fence === 'string' && Registry.fences.has(s.fence)) o.fence = s.fence;
      if (typeof s.floor === 'string') o.floor = s.floor;
      if (Array.isArray(s.open) && 'nswe'.includes(s.open[0]) && fin(s.open[1]) && fin(s.open[2])) o.open = s.open.slice(0, 3);
      if (Array.isArray(s.wing) && s.wing.length === 4 && s.wing.every(fin)) o.wing = s.wing.slice();
      return o;
    });
    // kiểu rào của map; file bản cũ lưu rào theo từng chuồng → lấy của chuồng đầu tiên; không có → gỗ
    if (data.fence !== undefined && !Registry.fences.has(data.fence)) fail('Fence style "' + data.fence + '" does not exist');
    const legacy = data.objects.find(o => o && o.fence && Registry.fences.has(o.fence));
    const fence = data.fence || (legacy && legacy.fence) || DEFAULT_FENCE;
    Object.assign(this, { paths, stamps, fence, nextId: Math.max(0, ...stamps.map(s => s.id)) + 1, yaw: fin(data.mapYaw) ? data.mapYaw : 0, activeW: gw, activeH: gh, history: [] });
  }
}

const zooMap = new ZooMap();
export { zooMap, ZooMap };
