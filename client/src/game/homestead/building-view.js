/**
 * The dollhouse view of an enclosed space — generic: a building is declared in game-data `homestead.buildings.<id>`
 * (its floor, the door, `hide` = which parts open up, `view` = how the camera frames it). While the local player
 * stands on its floor the hidden parts (`roof` lifts away, `nearWalls` sink to a low sill) glide out of the way
 * and the camera (app.viewFocus: look at the room, fit it, a little closer) glides in; walking out reverses it.
 * Other players inside are not drawn while I am outside (they would show through the roof) and drawn again when I
 * step in. Nothing here names the cabin: a second building is a data entry plus the two part groups.
 */
import * as THREE from 'three';
import { onFrame } from '../frame-hooks.js';
import { buildingAt, buildingInner } from '@shared/homestead';

let lightTex = null;
/** A soft round light: white in the middle, fading smoothly to nothing at the rim (shared by every light). */
function lightTexture() {
  if (lightTex) return lightTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.6)'); r.addColorStop(0.7, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  lightTex = new THREE.CanvasTexture(c);
  return lightTex;
}

const ease = k => k * k * (3 - 2 * k);
const OPEN_SEC = 0.9;       // how long the parts take to get out of the way
const ROOF_LIFT = 9;        // m the roof rises before it is hidden
const SILL = 0.1;           // the near walls' height left (of 1)

/**
 * @param {object} o
 * @param {{x: number, z: number}} o.origin  spawn the data is measured from
 * @param {object} o.world
 * @param {object} o.app
 * @param {object} o.buildings  game-data homestead.buildings
 * @param {Record<string, {roof?: object, nearWalls?: object}>} o.parts the part groups by building id
 * @param {number} o.y height of the floor in the world
 */
export function startBuildingViews({ origin, world, app, buildings, parts, y }) {
  const st = {};
  for (const [id, b] of Object.entries(buildings)) {
    const [x1, z1, x2, z2] = buildingInner(b);
    st[id] = { id, b, room: [origin.x + x1, origin.z + z1, origin.x + x2, origin.z + z2], open: 0, target: 0, centre: { x: origin.x + (x1 + x2) / 2, y, z: origin.z + (z1 + z2) / 2 }, focus: null, hidden: new Set() };
  }
  // warm lamp light on the floor while I am inside: soft additive discs whose alpha fades to nothing (a radial
  // gradient texture, so no edge shows); plain basic material, no shader hook
  const discs = [];
  const glowRoot = new THREE.Group(); world.staticRoot.add(glowRoot);
  for (const s of Object.values(st)) for (const l of s.b.lights || []) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l.r * 2, l.r * 2), new THREE.MeshBasicMaterial({ map: lightTexture(), color: 0xffb86a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(origin.x + l.x, y + 0.14 + 0.004 * discs.length, origin.z + l.z);
    m.userData = { id: s.id, a: l.strength || 0.5 }; m.renderOrder = 5; m.frustumCulled = false; m.visible = false;
    glowRoot.add(m); discs.push(m);
  }
  const stop = onFrame('buildingView', (dt) => {
    const me = app.player;
    for (const s of Object.values(st)) {
      const P = parts[s.id] || {};
      if (me && me.g && app.screen === 'game') {
        const p = me.g.position, here = buildingAt(origin, p.x, p.z, s.target ? 0.45 : 0) === s.id;
        s.target = here ? 1 : 0;
        if (here) app.inRoom = s.room; else if (app.inRoom === s.room) app.inRoom = null; // the chase camera stays inside the room (game/chase-cam.js)
      } else { s.target = 0; if (app.inRoom === s.room) app.inRoom = null; }
      const k = Math.min(1, dt / OPEN_SEC);
      s.open += Math.sign(s.target - s.open) * Math.min(Math.abs(s.target - s.open), k);
      const e = ease(s.open);
      if (P.roof) { P.roof.visible = e < 0.995; P.roof.position.y = e * ROOF_LIFT; }
      if (P.nearWalls) P.nearWalls.scale.y = 1 - (1 - SILL) * e;
      // the camera: ask for the room's framing while I am (almost) in it; give it back once I am out and it settled
      if (s.target && (!app.viewFocus || app.viewFocus === s.focus)) {
        const v = s.b.view || {};
        s.focus = s.focus || { x: s.centre.x, y: s.centre.y + (v.lookY || 0), z: s.centre.z, fit: { r: v.fit || 6, below: 0, above: v.above || 3 }, closer: v.closer || 2.4, tilt: v.tilt || 0, yaw: Math.PI / 4 }; // (seen from +x +z: the near walls are the ones that sink)
        app.viewFocus = s.focus;
      } else if (!s.target && s.focus && app.viewFocus === s.focus) app.viewFocus = null;
    }
    for (const m of discs) { const e = ease(st[m.userData.id].open); m.visible = e > 0.01; m.material.opacity = e * m.userData.a; }
    // other people inside a closed building are not drawn while I am outside
    const inside = Object.values(st).filter(s => s.target).map(s => s.id);
    for (const a of world.people || []) {
      if (!a.g || a === me) continue;
      const q = a.g.position, id = buildingAt(origin, q.x, q.z, 0.2);
      // (crowd-lod.js also decides `g.visible`, and keeps this flag in its rule: neither undoes the other)
      if (id && !inside.includes(id)) { if (!a._homeHidden) { a._homeHidden = true; a.g.visible = false; } }
      else if (a._homeHidden) { a._homeHidden = false; a.g.visible = !a._crowdFar && !a._crowdInst && !a.concealed; }
    }
  }, { order: 5 });
  return {
    states: st,
    /** True while I stand in the building (the camera is on it). */
    inside: id => !!(st[id] && st[id].target),
    stop() {
      stop(); world.staticRoot.remove(glowRoot);
      for (const m of discs) { m.geometry.dispose(); m.material.dispose(); }
      for (const a of world.people || []) if (a._homeHidden) { a._homeHidden = false; if (a.g) a.g.visible = true; }
      for (const s of Object.values(st)) { if (s.focus && app.viewFocus === s.focus) app.viewFocus = null; if (app.inRoom === s.room) app.inRoom = null; }
    },
  };
}
