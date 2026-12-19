/**
 * Aquarium — Glass tanks with tinted water and rising bubbles, the walk-through tunnel and the
 * touch pool. Plain props in the Registry, built from stamps the server places.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { B, grp, add, G, kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { refractGlass } from '../engine/glass-fx.js';
import { hash01, toWorld } from './util.js';
import { getWorld, getEngine } from './state.js';
import { Settings } from './settings.js';
import { onFrame } from './frame-hooks.js';
import { clearWaterMat, waterSheetGeo } from './water.js';

import { t as tt } from '../i18n.js';
const TANK_HEIGHT = 3.2;
const WALL_THICK = 0.12;
const TUNNEL_START_GX = 96; // the hall is open up to here; the glass corridor starts after it
const STEEL = 0x6d8597, STEEL_LIGHT = 0x93aabb;
const PLINTH_HEIGHT = 0.55;
/** Cell bounds [x1, z1, x2, z2] of the aquarium: tank walls on this line form its outer glass ring. */
const RING = (() => {
  const rects = gameData.zones.find(z => z.id === 'aquarium').rects;
  return [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])),
    Math.max(...rects.map(r => r[0] + r[2])), Math.max(...rects.map(r => r[1] + r[3]))];
})();
const lowPower = () => Settings.get('quality') === 'low';
const BUBBLES_PER_TANK = () => Settings.qualityProfile().bubbles;

const shared = {
  bubbles: new WeakMap(), // world → { seeds, mesh }
};

/** Clear glass: real transmission on capable screens, plain transparency on low-end ones. */
const glassMat = () => kit.customMat('aq_glass', () => {
  const props = { color: 0xbfe8f4, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false };
  const m = lowPower()
    ? new THREE.MeshStandardMaterial({ ...props, opacity: 0.22 })
    : refractGlass(new THREE.MeshPhysicalMaterial({ ...props, opacity: 0.32, transmission: 0.9 })); // engine/glass-fx.js: a copy of the frame, not the scene drawn again
  m.userData.noShadow = true;
  return m;
});

/** Tinted glass of the entrance tubes: seen from both sides, and strong enough to read as a vault. */
const tubeGlassMat = () => kit.customMat('aq_tube', () => {
  const m = new THREE.MeshStandardMaterial({ color: 0x8fd0ea, roughness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  m.userData.noShadow = true;
  return m;
});

const waterVolumeMat = () => kit.customMat('aq_volume', () => {
  const m = new THREE.MeshBasicMaterial({ color: 0x4fbbe8, transparent: true, opacity: 0.3, depthWrite: false });
  m.userData.noShadow = true;
  return m;
});
/** Only the tank's surface carries the caustic water texture, see-through; the sides keep the plain tint. */
const TANK_TOP_OPACITY = 0.35;

/** Bubble streams per tank: a few fixed vents (rock, coral, air stone) each feeding a column. */
/** The metres from the camera's target past which a tank's bubbles are not worked out (the picture shows about 25 m each way). */
const SEEN_M = 45;
const BUBBLE_VENTS = 3, BUBBLE_RISE = TANK_HEIGHT - 0.35;

function addBubbles(world, x1, z1, x2, z2, y, ownerId = null) {
  let set = shared.bubbles.get(world);
  if (!set) shared.bubbles.set(world, set = { seeds: [], mesh: null });
  const count = BUBBLES_PER_TANK();
  const vents = [];
  for (let v = 0; v < BUBBLE_VENTS; v++) vents.push([x1 + Math.random() * (x2 - x1), z1 + Math.random() * (z2 - z1)]);
  for (let i = 0; i < count; i++) {
    const [vx, vz] = vents[i % BUBBLE_VENTS];
    set.seeds.push({
      x: vx + (Math.random() - 0.5) * 0.25, z: vz + (Math.random() - 0.5) * 0.25, y,
      speed: 0.35 + Math.random() * 0.35, phase: Math.random() * BUBBLE_RISE,
      size: 0.6 + Math.random() * 0.6, wobble: Math.random() * Math.PI * 2, ownerId,
    });
  }
  if (set.mesh && world.dynamicRoot) { world.dynamicRoot.remove(set.mesh); set.mesh = null; } // rebuild to fit the new count
}

/** All tanks of a world share one InstancedMesh of low-poly white bubbles: a single draw call. */
function bubbleMesh(world, set) {
  if (set.mesh) world.dynamicRoot.remove(set.mesh);
  const geo = shared.bubbleGeo || (shared.bubbleGeo = new THREE.IcosahedronGeometry(0.06, 0));
  const mat = kit.customMat('aq_bubble', () => {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9fdcf5, emissiveIntensity: 0.45 });
    m.userData.noShadow = true;
    return m;
  });
  const mesh = new THREE.InstancedMesh(geo, mat, set.seeds.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.frustumCulled = false; // instances span every tank; the geometry's own bounds would cull them wrongly
  world.dynamicRoot.add(mesh);
  return mesh;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

/** Per-frame: water animation and bubbles rising in the current world. */
function updateAquarium(time) {
  const world = getWorld();
  const set = world && shared.bubbles.get(world);
  if (!set || !set.seeds.length) return;
  if (!set.mesh || set.mesh.count !== set.seeds.length) set.mesh = bubbleMesh(world, set);
  // far from every tank (the camera's target more than SEEN_M from the seeds' box): nothing of it is on screen, so the matrices rest
  const eng = getEngine(), at = eng && eng.controls && eng.controls.target;
  if (at) {
    if (set.box === undefined || set.boxN !== set.seeds.length) {
      set.boxN = set.seeds.length; set.box = { x1: Infinity, z1: Infinity, x2: -Infinity, z2: -Infinity };
      for (const s of set.seeds) { set.box.x1 = Math.min(set.box.x1, s.x); set.box.x2 = Math.max(set.box.x2, s.x); set.box.z1 = Math.min(set.box.z1, s.z); set.box.z2 = Math.max(set.box.z2, s.z); }
    }
    const b = set.box;
    if (Math.max(b.x1 - at.x, at.x - b.x2, b.z1 - at.z, at.z - b.z2) > SEEN_M) return;
  }
  set.seeds.forEach((s, i) => {
    const t = ((s.phase + time * s.speed) % BUBBLE_RISE) / BUBBLE_RISE; // 0 at the vent, 1 at the surface
    const sway = Math.sin(time * 2.2 + s.wobble) * 0.05 * (0.3 + t);
    _p.set(s.x + sway, s.y + t * BUBBLE_RISE, s.z + Math.cos(time * 1.7 + s.wobble) * 0.03 * t);
    _q.setFromEuler(_e.set(time * 0.8 + s.wobble, time * 0.6 + s.wobble, 0));
    // Grows as it rises, and pops out quickly right under the surface
    const k = s.size * (0.55 + t * 0.75) * (t > 0.94 ? (1 - t) / 0.06 : 1);
    _s.set(k, k, k);
    set.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
  });
  set.mesh.instanceMatrix.needsUpdate = true;
}

/** Rocks and coral on a tank floor; fixed per position so a map always looks the same. */
function tankDecor(root, w, d, r, parent) {
  const CORALS = [0xe86e8f, 0xf2a03d, 0xc66bd1, 0xd8483c, 0x5fe0c8];
  const count = Math.round(w * d / 8);
  for (let i = 0; i < count; i++) {
    const x = (r(i * 3) - 0.5) * (w - 1), z = (r(i * 3 + 1) - 0.5) * (d - 1), kind = r(i * 3 + 2);
    if (kind < 0.4) {
      add(G.dodeca(0.5), 0x7a8a90, x, 0.3, z, parent).scale.set(1.1, 0.7, 1);
    } else {
      const c = CORALS[i % CORALS.length];
      B(0.14, 0.7, 0.14, c, x, 0.06, z, parent);
      B(0.1, 0.42, 0.1, c, x + 0.15, 0.06, z + 0.08, parent).rotation.z = -0.5;
      B(0.1, 0.42, 0.1, c, x - 0.14, 0.06, z - 0.07, parent).rotation.z = 0.5;
    }
  }
}

Registry.defineProp({
  id: 'aq_tank', cat: 'prop', size: [14, 9], color: '#2f7fb8', buildFirst: true,
  build(ctx, x, z, yaw, s) {
    const w = s.w * ctx.cell, d = s.h * ctx.cell, hw = w / 2, hd = d / 2;
    const root = grp(x, ctx.y, z, 0, 1);
    const r = k => hash01(s.gx, s.gz, k);

    B(w, 0.06, d, 0xb9d7e3, 0, 0, 0, root);
    tankDecor(root, w, d, r, root);

    // Glass walls with a pale frame. `s.open` leaves a stretch of one side without a wall,
    // where another tank joins this one into an L.
    const glass = glassMat();
    // A wall on the aquarium's outer line stands on a steel plinth between steel posts
    const wall = (ww, dd, px, pz, outer) => {
      B(ww, TANK_HEIGHT, dd, glass, px, 0, pz, root);
      B(ww + 0.06, 0.14, dd + 0.06, outer ? STEEL_LIGHT : 0xd5e8f2, px, TANK_HEIGHT, pz, root);
      if (!outer) { B(ww + 0.06, 0.2, dd + 0.06, 0xd5e8f2, px, 0, pz, root); return; }
      B(ww + 0.3, PLINTH_HEIGHT, dd + 0.3, STEEL, px, 0, pz, root);
      B(ww + 0.36, 0.08, dd + 0.36, STEEL_LIGHT, px, PLINTH_HEIGHT, pz, root);
      const alongX = ww > dd, half = (alongX ? ww : dd) / 2;
      [-half, half].forEach(o => B(0.24, TANK_HEIGHT + 0.14, 0.24, STEEL, px + (alongX ? o : 0), 0, pz + (alongX ? 0 : o), root));
    };
    const onRing = { n: s.gz === RING[1], s: s.gz + s.h === RING[3], w: s.gx === RING[0], e: s.gx + s.w === RING[2] };
    const [openSide, openFrom, openTo] = s.open || [];
    const water = waterVolumeMat(), WATER_DEPTH = TANK_HEIGHT - 0.2;
    [['n', w, 0, -hd, 1], ['s', w, 0, hd, 1], ['w', d, -hw, 0, 0], ['e', d, hw, 0, 0]].forEach(([side, len, px, pz, alongX]) => {
      // Stretches of this side that keep their wall, measured from its west or north end
      const runs = side === openSide
        ? [[0, openFrom * ctx.cell], [openTo * ctx.cell, len]].filter(([a, b]) => b - a > 0.01)
        : [[0, len]];
      for (const [a, b] of runs) {
        const mid = (a + b) / 2 - len / 2;
        if (alongX) wall(b - a, WALL_THICK, mid, pz, onRing[side]); else wall(WALL_THICK, b - a, px, mid, onRing[side]);
        // The tinted water has a side only where there is a wall, so two joined arms read as one body
        const face = kit.mesh(new THREE.PlaneGeometry(b - a, WATER_DEPTH), water, alongX ? mid : px, 0.06 + WATER_DEPTH / 2, alongX ? pz : mid, root);
        face.rotation.y = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }[side];
        face.receiveShadow = false;
      }
    });
    const top = kit.mesh(waterSheetGeo(w, d), clearWaterMat(TANK_TOP_OPACITY), 0, 0.06 + WATER_DEPTH, 0, root);
    top.rotation.x = -Math.PI / 2;
    top.receiveShadow = false;
    addBubbles(ctx.world, x - hw + 0.4, z - hd + 0.4, x + hw - 0.4, z + hd - 0.4, ctx.y + 0.1);

    // One swimming space per tank. An L-shaped tank is two stamps: the main arm carries `wing`
    // and owns a space over both arms; the wing (it only has `open`) adds none.
    const inset = 0.5, own = [x - hw + inset, z - hd + inset, x + hw - inset, z + hd - inset];
    if (s.wing) {
      const [wgx, wgz, ww, wh] = s.wing;
      const wx1 = x - hw + (wgx - s.gx) * ctx.cell, wz1 = z - hd + (wgz - s.gz) * ctx.cell;
      // The wing's part runs on through the main arm, so the two overlap and fish cross freely
      const wing = [wx1 + inset, Math.min(wz1, z - hd) + inset, wx1 + ww * ctx.cell - inset, Math.max(wz1 + wh * ctx.cell, z + hd) - inset];
      ctx.world.addSpace(Math.min(own[0], wing[0]), Math.min(own[1], wing[1]), Math.max(own[2], wing[2]), Math.max(own[3], wing[3]), ctx.y, [], [own, wing]);
    } else if (!s.open) {
      ctx.world.addSpace(...own, ctx.y, []);
    }
    ctx.block({ rect: [x - hw, z - hd, x + hw, z + hd] });
  }
});

const TUBE_WALL_HEIGHT = 1.0; // straight glass below the vault

Registry.defineProp({
  id: 'aq_door', cat: 'prop', size: [3, 2], color: '#6d8597', buildFirst: true,
  build(ctx, x, z, yaw, s) {
    // The passage runs north-south, or east-west when the stamp is turned a quarter
    const alongX = Math.abs(Math.sin(yaw)) > 0.5;
    const len = (alongX ? s.w : s.h) * ctx.cell, width = (alongX ? s.h : s.w) * ctx.cell, r = width / 2;
    const g = grp(x, ctx.y, z, alongX ? Math.PI / 2 : 0, 1);
    const glass = tubeGlassMat();
    [-r, r].forEach(px => {
      B(0.34, PLINTH_HEIGHT, len, STEEL, px, 0, 0, g);
      B(WALL_THICK, TUBE_WALL_HEIGHT, len, glass, px, 0, 0, g);
      B(0.18, 0.14, len, STEEL, px, TUBE_WALL_HEIGHT, 0, g);
    });
    B(0.18, 0.14, len, STEEL, 0, TUBE_WALL_HEIGHT + r - 0.06, 0, g); // ridge
    // Vault: half a glass cylinder lying along the passage
    const vault = kit.mesh(new THREE.CylinderGeometry(r, r, len, 14, 1, true, Math.PI / 2, Math.PI), glass, 0, TUBE_WALL_HEIGHT, 0, g);
    vault.rotation.x = Math.PI / 2;
    // A steel hoop at each end
    [-len / 2, len / 2].forEach(pz => {
      [-r, r].forEach(px => B(0.24, TUBE_WALL_HEIGHT, 0.24, STEEL, px, 0, pz, g));
      kit.mesh(new THREE.TorusGeometry(r, 0.12, 5, 14, Math.PI), kit.mat(STEEL), 0, TUBE_WALL_HEIGHT, pz, g);
    });
    const side = o => alongX
      ? { rect: [x - len / 2, z + o - 0.17, x + len / 2, z + o + 0.17] }
      : { rect: [x + o - 0.17, z - len / 2, x + o + 0.17, z + len / 2] };
    ctx.block(side(-r), side(r));
  }
});

Registry.defineProp({
  id: 'aq_tunnel', cat: 'prop', size: [39, 4], color: '#7fd0ec', buildFirst: true,
  build(ctx, x, z, yaw, s) {
    const startX = x - s.w * ctx.cell / 2 + (TUNNEL_START_GX - s.gx) * ctx.cell;
    const endX = x + s.w * ctx.cell / 2;
    const midX = (startX + endX) / 2, len = endX - startX;
    const hd = s.h * ctx.cell / 2;
    const glass = glassMat();
    const root = grp(0, ctx.y, 0, 0, 1);

    B(s.w * ctx.cell, 0.03, s.h * ctx.cell, 0x24506e, x, 0, z, root);
    [z - hd, z + hd].forEach(pz => {
      B(len, 2.6, WALL_THICK, glass, midX, 0, pz, root);
      B(len, 0.14, WALL_THICK + 0.06, 0x2b3a48, midX, 0, pz, root);
      B(len, 0.1, WALL_THICK + 0.06, 0x2b3a48, midX, 2.6, pz, root);
    });
    B(WALL_THICK, 2.6, s.h * ctx.cell, 0x2b3a48, endX, 0, z, root);
    // Faint roof: the camera looks down through it at the player
    const roof = kit.customMat('aq_roof', () => {
      const m = new THREE.MeshStandardMaterial({ color: 0xbfe8f4, transparent: true, opacity: 0.07, roughness: 0.05, depthWrite: false });
      m.userData.noShadow = true;
      return m;
    });
    B(len, 0.06, s.h * ctx.cell, roof, midX, 2.6, z, root);
    for (let px = startX; px <= endX; px += 3.6) {
      [z - hd, z + hd].forEach(pz => B(0.14, 2.7, 0.14, 0x2b3a48, px, 0, pz, root));
      B(0.12, 0.1, s.h * ctx.cell, 0x2b3a48, px, 2.6, z, root);
    }
    // Soft light strips along the floor, so the corridor reads even at low ambient light
    const strip = kit.customMat('aq_strip', () => {
      const m = kit.mat(0x7fe0ff).clone();
      m.emissive.setHex(0x7fe0ff);
      m.emissiveIntensity = 0.9;
      return m;
    });
    [z - hd + 0.25, z + hd - 0.25].forEach(pz => B(len, 0.03, 0.08, strip, midX, 0.03, pz, root));

    ctx.block(
      { rect: [startX, z - hd - WALL_THICK / 2, endX, z - hd + WALL_THICK / 2] },
      { rect: [startX, z + hd - WALL_THICK / 2, endX, z + hd + WALL_THICK / 2] },
      { rect: [endX - WALL_THICK / 2, z - hd, endX + WALL_THICK / 2, z + hd] },
    );
  }
});

const TOUCH_FACTS = [
  tt('play2.saoBienKhongCo'),
  tt('play2.saoBienCoThe'),
  tt('play2.cuaDiNgangVi'),
  tt('play2.cuaThayVoNhieu'),
];

Registry.defineProp({
  id: 'aq_touch_pool', cat: 'prop', size: [6, 6], color: '#4fb0e6',
  build(ctx, x, z, yaw, s) {
    const w = s.w * ctx.cell, d = s.h * ctx.cell, r = k => hash01(s.gx, s.gz, k);
    const root = grp(x, ctx.y, z, 0, 1);
    B(w, 0.5, d, 0x8a9aa4, 0, 0, 0, root);
    B(w - 0.4, 0.04, d - 0.4, 0x4fb0e6, 0, 0.48, 0, root);
    for (let i = 0; i < 6; i++) {
      const px = (r(i) - 0.5) * (w - 1.2), pz = (r(i + 9) - 0.5) * (d - 1.2);
      if (i % 2) {
        const c = 0xe8743c;
        B(0.42, 0.04, 0.1, c, px, 0.52, pz, root);
        B(0.1, 0.04, 0.42, c, px, 0.52, pz, root);
        B(0.3, 0.04, 0.1, c, px, 0.52, pz, root).rotation.y = Math.PI / 4;
      } else {
        B(0.3, 0.1, 0.24, 0xc8493c, px, 0.52, pz, root);
        [-0.17, 0.17].forEach(o => B(0.1, 0.05, 0.08, 0xc8493c, px, 0.54, pz + o * 1.3, root));
      }
    }
    // The touch spot turns with the stamp (a world stamp turned with R); yaw 0 = the north side as before
    const spot = toWorld(x, z, yaw || 0, 0, -d / 2 - 1.0);
    ctx.world.addPoint('touch_pool', { x: spot.x, z: spot.z, face: Math.PI / 2 + (yaw || 0) });
    ctx.block({ rect: [x - w / 2, z - d / 2, x + w / 2, z + d / 2] });
  }
});

Registry.defineInteraction({
  id: 'touch_pool', label: tt('play2.chamSaoBien'), act: 'point', range: 3.5, duration: 1.4, npc: false,
  canUse: () => true,
  onDone: a => { if (a.controlled) Registry.emit('tip', 'found', 'touch_pool'); },
  doneToast: () => '🌟 ' + TOUCH_FACTS[Math.floor(Math.random() * TOUCH_FACTS.length)],
});

// Sở Thú only (the tanks are props of its map): plaza/zoo.js imports this file, so the home never loads it; bubbles rise once per drawn frame
onFrame('aquarium', (dt, now) => updateAquarium(now / 1000));
