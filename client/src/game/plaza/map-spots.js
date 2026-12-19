/**
 * The places of the Sở Thú map (pure: the room's map in, a list out; the panel is ./map-panel.js). Every spot is read from
 * the layout the server sent (objects, exhibits, stall), never listed by hand, so a moved stall or booth moves on the map:
 *   { id, icon (a pixel icon key), x, z (where it is, metres), to: { x, z } (where a tap walks: in front, on open ground),
 *     tos (to first, then other places to try when there is no way to it: a pen's other sides),
 *     key | text (the label: a text key, or a zone's own name), zone? }
 * A tap = `go(spot, walk, close)`: the walk of the game (AutoWalk, game/homequest/go.js) and the panel closes.
 */
import { GRID } from '@shared/config';
import { toWorld } from '@shared/util';
import { venueOf } from '@shared/show-stage';

const PEN_ZONES = ['temperate', 'arctic', 'nocturnal', 'savanna', 'tropical', 'wetland', 'forest'];
const OUT = 1.3; // m: a pen's spot stands this far outside its railing

const centre = o => ({ x: GRID.ORIGIN_X + (o.gx + (o.w || 1) / 2) * GRID.CELL, z: GRID.ORIGIN_Z + (o.gz + (o.h || 1) / 2) * GRID.CELL });
const rectOf = e => e.rect || (e.rects && e.rects[0]) || null;
const mid = r => ({ x: (r[0] + r[2]) / 2, z: (r[1] + r[3]) / 2 });
const mean = pts => ({ x: pts.reduce((n, p) => n + p.x, 0) / pts.length, z: pts.reduce((n, p) => n + p.z, 0) / pts.length });
const near = (list, p, at = q => q) => list.slice().sort((a, b) => Math.hypot(at(a).x - p.x, at(a).z - p.z) - Math.hypot(at(b).x - p.x, at(b).z - p.z))[0];

/** Where to stand to look into pen `r` (best first): points just outside its railing, on the sides and at the places along them nearest to `toward`, never inside another pen's. */
function outside(r, toward, others = [], out = OUT) {
  const [x1, z1, x2, z2] = r, pts = [];
  for (const f of [0.2, 0.5, 0.8]) {
    const x = x1 + (x2 - x1) * f, z = z1 + (z2 - z1) * f;
    pts.push({ x, z: z1 - out }, { x, z: z2 + out }, { x: x1 - out, z }, { x: x2 + out, z });
  }
  const clear = p => !others.some(o => o !== r && p.x > o[0] - 0.9 && p.x < o[2] + 0.9 && p.z > o[1] - 0.9 && p.z < o[3] + 0.9);
  const ok = pts.filter(clear).sort((a, b) => Math.hypot(a.x - toward.x, a.z - toward.z) - Math.hypot(b.x - toward.x, b.z - toward.z));
  return ok.length ? ok : pts;
}

/**
 * @param {{ objects: object[], meta: object }} map  the room's map objects and meta (stall, exhibits)
 * @param {{ id: string, name: string, mapIcon?: string }[]} zones  game-data zones
 */
export function spotsOf(map, zones = []) {
  const objects = map.objects || [], meta = map.meta || {}, exhibits = (meta.exhibits || []).filter(e => rectOf(e));
  const out = [], rects = exhibits.map(rectOf);
  const bench = objects.find(o => o.tool === 'bench_round'), hub = bench ? centre(bench) : (meta.spawn || { x: 0, z: 0 });
  const booth = objects.find(o => o.tool === 'game_booth');
  if (booth) { const c = centre(booth); out.push({ id: 'booth', icon: 'game', key: 'plaza.map.booth', ...c, to: toWorld(c.x, c.z, booth.yaw || 0, 0, 2.6) }); }
  const st = meta.stall;
  if (st) out.push({ id: 'stall', icon: 'hotdog', key: 'plaza.map.stall', x: st.x, z: st.z, to: { x: st.x, z: st.z + (st.front || 1) * 2.4 } });
  const stage = venueOf({ objects });
  if (stage) out.push({ id: 'stage', icon: 'arena', key: 'plaza.map.stage', x: stage.cx, z: stage.cz, to: { x: stage.cx, z: stage.cz + stage.standOut + 1.2 } }); // (the south lane's mouth: the way in to the ring and the stands)
  // the water: a lake-like patch of river (≥ 20 cells) or a pond, the nearest to the square; a pond inside a pen is looked at from outside it
  const waters = objects.filter(o => (o.tool === 'river' && o.w * o.h >= 20) || o.tool === 'pond');
  const wet = waters.length && near(waters, hub, centre);
  if (wet) {
    const c = centre(wet), pen = exhibits.find(e => { const r = rectOf(e); return c.x > r[0] && c.x < r[2] && c.z > r[1] && c.z < r[3]; });
    const half = { x: (wet.w * GRID.CELL) / 2, z: (wet.h * GRID.CELL) / 2 };
    out.push({ id: 'pond', icon: 'pond', key: 'plaza.map.pond', ...c, tos: (pen ? outside(rectOf(pen), hub, rects) : outside([c.x - half.x, c.z - half.z, c.x + half.x, c.z + half.z], hub, [], 1.6)).slice(0, 4) });
  }
  // the Thủy Cung: the middle of its tanks, a tap goes to the door nearest to it
  const aq = exhibits.filter(e => e.zone === 'aquarium');
  if (aq.length) {
    const c = mean(aq.map(e => mid(rectOf(e)))), doors = objects.filter(o => o.tool === 'aq_door');
    const d = doors.length ? near(doors, c, centre) : null, at = d ? centre(d) : c;
    out.push({ id: 'aquarium', icon: 'aq_big', key: 'plaza.map.aquarium', ...c, tos: d ? [toWorld(at.x, at.z, d.yaw || 0, 0, 2.2), ...doors.filter(o => o !== d).map(o => toWorld(centre(o).x, centre(o).z, o.yaw || 0, 0, 2.2))] : outside(rectOf(aq[0]), hub, rects).slice(0, 4) });
  }
  for (const zid of PEN_ZONES) {
    const list = exhibits.filter(e => e.zone === zid);
    if (!list.length) continue;
    const c = mean(list.map(e => mid(rectOf(e)))), z = zones.find(q => q.id === zid) || {};
    // the pens of the zone nearest to the square first: the way there is the shortest
    const tos = list.slice().sort((a, b) => Math.hypot(mid(rectOf(a)).x - hub.x, mid(rectOf(a)).z - hub.z) - Math.hypot(mid(rectOf(b)).x - hub.x, mid(rectOf(b)).z - hub.z)).slice(0, 3).flatMap(e => outside(rectOf(e), hub, rects).slice(0, 3));
    out.push({ id: `zone_${zid}`, icon: z.mapIcon || 'paw', text: z.name || zid, zone: zid, ...c, tos });
  }
  for (const o of out) { if (!o.tos) o.tos = [o.to]; o.to = o.tos[0]; }
  return out;
}

/**
 * A tap on a spot: `walk(x, z)` (the walk of the game; returns an error text, or nothing when it set off) tried at each place of
 * the spot's `tos` until one has a way; then the panel closes. With no way anywhere `fail(error)` tells and the panel stays.
 */
export function go(spot, walk, close, fail = () => {}) {
  const tos = spot && (spot.tos || (spot.to ? [spot.to] : null));
  if (!tos || !tos.length) return false;
  let err = null;
  for (const p of tos) { err = walk(p.x, p.z); if (!err) { close(); return true; } }
  fail(err);
  return false;
}

/** Metres to the map's percentages: left / top in % of the walled piece (game-data plaza.cut = [gx, gz, w, h] cells). */
export function percentOf(cut, x, z) {
  const [gx, gz, w, h] = cut, x0 = GRID.ORIGIN_X + gx * GRID.CELL, z0 = GRID.ORIGIN_Z + gz * GRID.CELL;
  return { left: ((x - x0) / (w * GRID.CELL)) * 100, top: ((z - z0) / (h * GRID.CELL)) * 100 };
}

/** The Thú Hoang's word at the stage from the timetable (slot = shared/wild-beast nextSlot: { at, endAt }): on now, or the time to the next (minutes under an hour, from 60 minutes hours and minutes). */
export function wildWord(slot, now) {
  if (!slot) return null;
  if (now >= slot.at && now < slot.endAt) return { key: 'plaza.map.wildOn' };
  const n = Math.max(1, Math.ceil((slot.at - now) / 60000));
  if (n < 60) return { key: 'plaza.map.wildSoon', n };
  const h = Math.floor(n / 60), m = n % 60;
  return m ? { key: 'plaza.map.wildSoonHm', h, m } : { key: 'plaza.map.wildSoonH', h };
}
