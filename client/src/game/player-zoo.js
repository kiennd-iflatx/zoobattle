/**
 * A home world (client): the lawn, the yard (game/homestead) and the one placed item left, the free Rương Bạn Bè
 * (key chest; drawn by world-chest.js, opened with Space → MSG.ZOO_USE). Only active while meta.isVillage.
 */
import { attachHomesteadSteps, detachHomestead } from './homestead/index.js';
import { drain } from '../engine/build-queue.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { GRID } from './config.js';
import { Network } from '../network.js';
import { MSG } from '@shared/protocol';
import { kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { headingTo } from './util.js';
import { startWorldLife, updateWorldLife, stopWorldLife } from './world-life.js';
import { playChestLid, advanceChest } from './world-chest.js';
import { t as tt } from '../i18n.js';

const ZOO = gameData.playerZoo;
const { CELL, ORIGIN_X, ORIGIN_Z } = GRID;

const wx = (gx) => ORIGIN_X + gx * GRID.CELL;
const wz = (gz) => ORIGIN_Z + gz * GRID.CELL;

/** The grid footprint of a w×h item after a yaw rotation: a 90°/270° turn swaps the two axes. */
function effDims(w, h, yaw) {
  const q = ((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2;
  return q ? [h, w] : [w, h];
}

let _world = null, _meta = null, _root = null;
let _app = null, _UI = null;
const _stampGroups = new Map();    // stamp id -> THREE.Group
const _interact = new Map();       // stamp id -> { point } for its use counter

// Use the chest with Space: the point sits just in front of it; the prompt shows its label (with "N lượt"); Space sends
// ZOO_USE and the server does the rest. A once-a-day item (the server answers `usedStamp`) is greyed for the UTC day.
const _usedUp = new Map();
const utcDay = () => new Date().toISOString().slice(0, 10);
export function noteUsedUp(stampId) { if (Number.isInteger(stampId)) _usedUp.set(stampId, utcDay()); }
const isUsedUp = q => _usedUp.get(q.stampId) === utcDay();
function useState(q) {
  if (isUsedUp(q)) return { label: tt('play2.homNayDungRoi'), off: true };
  return { label: (q.count && q.uses) ? tt('play2.luot', { useLabel: q.useLabel, uses: q.uses }) : q.useLabel, off: false };
}
Registry.defineInteraction({
  id: 'zoo_use', player: true, npc: false, mounted: true, range: 3, duration: 0.15,
  label: q => useState(q).label,
  off: q => useState(q).off,
  canUse: () => true,
  onStart: (a, q) => { if (a === (_app && _app.player) && q.stampId != null && !useState(q).off) Network.send(MSG.ZOO_USE, { stampId: q.stampId }); },
});

/**
 * A home's lawn is one flat plane at y 0.04 and the floors on it sit 0-2 cm above it: with a coarse depth buffer
 * (phones) and the ortho camera's long depth range the two fought pixel by pixel. The lawn is pushed back in depth,
 * so whatever lies on it always wins. Own copy: kit.mat hands out shared materials.
 */
const lawn = c => Object.assign(kit.mat(c).clone(), { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 });
const WORLD_GROUND = lawn(0x6a9a3e); // warm, soft lawn of a whole-world canvas

/** The parcel shows only its ground patch, pulled in from the edge so the map's own paved rim + fence ring show round it. */
function renderParcel(p) {
  const g = new THREE.Group();
  g.name = `parcel_${p.id}`;
  const inset = 4 * CELL;
  const x1 = wx(p.gx) + inset, z1 = wz(p.gz) + inset, x2 = wx(p.gx + p.w) - inset, z2 = wz(p.gz + p.h) - inset;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), WORLD_GROUND);
  ground.rotation.x = -Math.PI / 2; ground.position.set((x1 + x2) / 2, 0.04, (z1 + z2) / 2);
  ground.receiveShadow = true;
  g.add(ground);
  _root.add(g);
  for (const s of (p.stamps || [])) renderStamp(s);
}

function renderStamp(s) {
  if (!_world || s.id == null || _stampGroups.has(s.id)) return;
  const tool = Registry.tool(s.tool);
  if (!tool || !tool.prop) return;
  const g = new THREE.Group();
  g.name = `stamp_${s.id}`;
  const [ew, eh] = effDims(s.w, s.h, s.yaw);
  const cx = wx(s.gx + ew / 2), cz = wz(s.gz + eh / 2); // centre of the (possibly rotated) footprint
  const ctx = { world: _world, y: 0, cell: CELL, fence: 'wood', decorative: true, block: (...obs) => { if (Array.isArray(_world.playerObst)) _world.playerObst.push(...obs); }, penAt: () => null, addWater: () => {} };
  const prev = kit.getRoot();
  kit.setRoot(g);
  try { tool.prop.build(ctx, cx, cz, s.yaw || 0, s); } catch (_) { /* unknown prop: skip */ }
  kit.setRoot(prev);
  (_world.dynamicRoot || _world.staticRoot).add(g);
  _stampGroups.set(s.id, g);
  const it = (ZOO.buildItems[s.tool] || {}).interact;
  if (it) {
    const yaw = s.yaw || 0, fx = cx + Math.sin(yaw) * 1.4, fz = cz + Math.cos(yaw) * 1.4;
    const point = _world.addPoint('zoo_use', { x: fx, z: fz, face: headingTo(cx - fx, cz - fz), stampId: s.id, tool: s.tool, useLabel: it.label || tt('play2.dung'), count: !!it.count, uses: s.uses || 0 });
    _interact.set(s.id, { point });
  }
}

/** Per-frame: the chest lid and the world's small life. */
export function updateVillage() {
  advanceChest();
  updateWorldLife(); // tourists, birds, butterflies, fireflies (world-life.js)
}

/** Server says someone used an item: bump its Space-prompt counter and open the lid for everyone. */
export function onStampUsed(d) {
  if (!d) return;
  const e = _interact.get(d.stampId);
  if (e && e.point && d.uses != null) e.point.uses = d.uses; // "N lượt" on the Space prompt
  if (d.anim === 'lid') playChestLid(d.stampId, d.animSec);
}

/** The result of my own use: the fortune or a short note. */
export function onUseResult(d) {
  if (!d || !_UI) return;
  if (d.fortune) _UI.toast(d.fortune, 4600);
  else if (d.keys && d.keys.line) _UI.toast(d.keys.line, 3600);
  else _UI.toast(tt('play2.doneBang'), 1600);
}

export function initVillage(world, meta, ctx) { drain(initVillageSteps(world, meta, ctx)); }

/** initVillage as a generator (engine/build-queue.js): the yard is built over several slices. */
export function* initVillageSteps(world, meta, ctx) {
  _world = world; _meta = meta;
  _app = ctx.app; _UI = ctx.UI;
  _stampGroups.clear(); _interact.clear();
  _root = new THREE.Group(); _root.name = 'villageParcels';
  (world.dynamicRoot || world.staticRoot).add(_root);
  for (const p of (meta.parcels || [])) renderParcel(p); // the owner's whole-map lawn and the chest
  yield;
  startWorldLife(world, meta, ctx); // a world comes alive: tourists + small wildlife
  yield;
  if (meta.isWorld && meta.spawn) yield* attachHomesteadSteps(world, meta, ctx); // the ready-made yard (game/homestead)
}

/** For measuring (scripts/qa, ?stats): how many placed items are drawn. */
export function homeStats() {
  return { drawn: _stampGroups.size };
}

export function leaveVillage() {
  detachHomestead();
  stopWorldLife();
  _interact.clear(); _stampGroups.clear();
  _world = _meta = _root = null;
}
