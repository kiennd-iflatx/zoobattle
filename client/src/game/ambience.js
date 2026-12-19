/**
 * Ambience — day/night lighting, weather (rain, seasonal snow), lamps, and how animals behave
 * at each hour. The time and weather come from shared/world-clock, corrected by the server's
 * clock, so every player in every room sees the same sky.
 */
import * as THREE from 'three';
import { timeOfDay, weatherAt, windAt, PHASES } from '@shared/world-clock';
import gameData from '@shared/game-data';
import { kit } from '../engine/kit.js';
import { getEngine, getWorld } from './state.js';
import { Settings } from './settings.js';
import { lanternModel, setOrigin, origin, playerLamps, fallenMounts } from './player-light.js';
import { tickLuxe } from './flair/luxe-metal.js';
import { groundUnder } from './ground-under.js';
import { renderDayClock } from '../ui/day-clock.js';
import { syncServerClock, worldNow } from './server-clock.js';
import { wrapNear } from './precip-wrap.js';
import { updateSky, setSwarmSpots } from './sky-life.js';
import { metresPerPixel } from './sky-life-rules.js';

/** Glowing materials by key; zone-props registers lamps here so night can turn them up. */
export const glowMats = new Map();

/* The clock is game/server-clock.js, re-exported for the modules that read it from here */
export { syncServerClock, worldNow };

/* ── Lighting keyframes over the game day ─────────────────────── */
// Each key sits at a point inside a phase (at: 0..1 through it), so changing the phases' lengths
// in world-clock moves the lighting with them. sky also colours the background and the haze;
// sun is the directional light (the moon at night); night (0..1) drives lamps, sleep and fish.
export const LOOK = {
  dawn:   { sky: 0xf1d3c2, sun: 0xffc896, sunI: 0.62, hemiSky: 0xffe6d2, hemiGround: 0x9a9f8c, hemiI: 0.5, night: 0.35 },
  day:    { sky: 0xe8ecd2, sun: 0xffeed8, sunI: 0.5, hemiSky: 0xf6f6ff, hemiGround: 0xe0e0d0, hemiI: 0.69, night: 0 },
  warm:   { sky: 0xeaeccc, sun: 0xffeacc, sunI: 0.5, hemiSky: 0xf6f6ff, hemiGround: 0xe0e0d0, hemiI: 0.69, night: 0 },
  golden: { sky: 0xf4d8b0, sun: 0xffc890, sunI: 0.66, hemiSky: 0xffe4cc, hemiGround: 0xd8c8a8, hemiI: 0.78, night: 0.1 },
  dusk:   { sky: 0x8d7fae, sun: 0xff9466, sunI: 0.38, hemiSky: 0xb9a8d6, hemiGround: 0x5e6474, hemiI: 0.44, night: 0.6 },
  night:  { sky: 0x2a3658, sun: 0xa9bcff, sunI: 0.24, hemiSky: 0x7a8cc4, hemiGround: 0x343c52, hemiI: 0.36, night: 1 },
};
const phaseAt = (id, at) => { const p = PHASES.find(x => x.id === id); return p.start + (p.end - p.start) * at; };
const KEYS = [
  { t: 0, ...LOOK.dawn },
  { t: phaseAt('morning', 0.25), ...LOOK.day },
  { t: phaseAt('afternoon', 0.75), ...LOOK.warm },
  { t: phaseAt('evening', 0.3), ...LOOK.golden },
  { t: phaseAt('evening', 0.95), ...LOOK.dusk },
  { t: phaseAt('night', 0.15), ...LOOK.night },
  { t: phaseAt('night', 0.85), ...LOOK.night },
  { t: 1, ...LOOK.dawn },
];
const SUNSET_T = phaseAt('evening', 0.95); // the sun's arc runs from t = 0 to here; the moon takes over after
const MENU_T = phaseAt('afternoon', 0.3);   // the menu keeps this fixed daylight
const MENU_SKY = new THREE.Color(0xd4e1ea); // the menu picture's sky (styles/features/menu.css #setup.welcome)

const _a = new THREE.Color(), _b = new THREE.Color();
const RAIN_SKY = new THREE.Color(0x8d97a3), SNOW_SKY = new THREE.Color(0xe4eaf2);

/** Lighting at day time t, before weather. Reuses `out`. */
function lightingAt(t, out) {
  let i = 0;
  while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const u = Math.min(1, Math.max(0, (t - k0.t) / (k1.t - k0.t)));
  const s = u * u * (3 - 2 * u); // smoothstep: no visible kink at keyframes
  const mix = (key, target) => target.copy(_a.setHex(k0[key])).lerp(_b.setHex(k1[key]), s);
  mix('sky', out.sky); mix('sun', out.sun); mix('hemiSky', out.hemiSky); mix('hemiGround', out.hemiGround);
  out.sunI = k0.sunI + (k1.sunI - k0.sunI) * s;
  out.hemiI = k0.hemiI + (k1.hemiI - k0.hemiI) * s;
  out.night = k0.night + (k1.night - k0.night) * s;
  return out;
}
const light = { sky: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunI: 1, hemiI: 1, night: 0 };

/**
 * Where the sun sits relative to the player. The game camera looks from +x +z, so the sun keeps to that side of the
 * world all day: it swings from the +z side in the morning to the +x side at sunset, never behind the scene, so every
 * wall and face turned to the viewer is lit and the shadows fall back and to the side, short at noon and long at the
 * ends. (A sun behind the scene left faces and walls in the dark, as a picture seen against the light.)
 */
function sunOffsetAt(t, out) {
  if (t < SUNSET_T) {
    const u = t / SUNSET_T, elev = Math.sin(Math.PI * u);
    const az = (70 - 60 * u) * Math.PI / 180;            // from the +x axis towards +z: 70° (morning) down to 10° (sunset)
    const h = 34 - 6 * elev, y = 19 + 14 * elev;          // horizontal reach and height: 29° up at the ends, 50° at noon
    return out.set(Math.cos(az) * h, y, Math.sin(az) * h);
  }
  return out.set(-12, 40, 8); // the moon: high, so night shadows stay short; a little behind the scene, so the faces turned to us sit in the dark blue and the tops catch the light
}

/*
 * The sun steps along its arc instead of creeping: a light turning a little every frame rasterises
 * every shadow edge a little differently each frame, so walls, fences and tree crowns shimmer even with
 * the camera still. It holds one direction for a stretch of the day (~100 s real time) and swings to
 * the next in a couple of seconds.
 */
const SUN_STEPS = 10;
function heldSunT(t) {
  if (t >= SUNSET_T) return t; // the moon does not move
  const step = SUNSET_T / SUN_STEPS;
  return (Math.min(SUN_STEPS - 1, Math.floor(t / step)) + 0.5) * step;
}

/* ── Weather particles ────────────────────────────────────────── */
const BOX = { w: 46, h: 22, d: 46 }; // around the camera's target; drops stay put in the world
let precip = null; // { kind, obj, pos, speed, count }
const skyCfg = kind => gameData.sky[kind === 'rain' ? 'rain' : 'snow'];

/* A snowflake is a soft round dot, not the bare square a point draws: phones (3× pixels) showed it plainly */
let flakeMap = null;
function flakeTex() {
  if (flakeMap) return flakeMap;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.95)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  flakeMap = new THREE.CanvasTexture(c);
  return flakeMap;
}
/* the same shower box fills a phone's small screen with far more flakes per inch: fewer and smaller there */
const phoneScreen = () => document.documentElement.classList.contains('scr-phone');

function buildPrecip(kind, count) {
  const geo = new THREE.BufferGeometry();
  const rain = kind === 'rain';
  const pos = new Float32Array(count * (rain ? 6 : 3));
  const speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * BOX.w, y = Math.random() * BOX.h, z = (Math.random() - 0.5) * BOX.d;
    if (rain) { pos.set([x, y, z, x + 0.06, y + 0.7, z + 0.03], i * 6); speed[i] = 15 + Math.random() * 6; }
    else { const f = skyCfg(kind).fall; pos.set([x, y, z], i * 3); speed[i] = f[0] + Math.random() * (f[1] - f[0]); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flakes = () => new THREE.PointsMaterial({ color: new THREE.Color(skyCfg('snow').colour), size: skyCfg('snow').minPx, sizeAttenuation: false,
    map: flakeTex(), transparent: true, opacity: 0, depthWrite: false });
  // WebGPU draws a point one pixel wide whatever its size: the engine gives a flake per instance there (engine.points)
  const eng = getEngine();
  const obj = rain
    ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaebbd0, transparent: true, opacity: 0, depthWrite: false }))
    : eng && eng.points ? eng.points(geo, flakes()) : new THREE.Points(geo, flakes());
  obj.frustumCulled = false;
  obj.renderOrder = 50;
  return { kind, obj, geo, pos, speed, count, phase: 0, active: count };
}

function disposePrecip() {
  if (!precip) return;
  if (precip.obj.parent) precip.obj.parent.remove(precip.obj);
  precip.geo.dispose(); precip.obj.material.dispose();
  precip = null;
}

/* The shower box follows what the camera sees: its footprint on the mid-height plane, in the camera's own
 * (right, forward) frame, never smaller than BOX (so a close view is what it always was). Drops wrap inside it. */
const FOOT_MARGIN = 1.15, FOOT_REACH = 120; // m: a horizon ray stops this far from the target
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3();
const foot = { sa: BOX.w * BOX.d, cu: 0, cv: 0, wu: BOX.w, wv: BOX.d, fx: 0, fz: 1 };
const CORNERS = [-1, -1, 1, -1, 1, 1, -1, 1];
function fitFootprint(engine, centre) {
  const cam = engine.camera;
  let fx = centre.x - cam.position.x, fz = centre.z - cam.position.z;
  const fl = Math.hypot(fx, fz);
  if (fl > 1e-3) { foot.fx = fx / fl; foot.fz = fz / fl; } // straight down: keep the last heading
  const rx = -foot.fz, rz = foot.fx, ym = BOX.h / 2;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let k = 0; k < 8; k += 2) {
    _fa.set(CORNERS[k], CORNERS[k + 1], -1).unproject(cam);
    _fb.set(CORNERS[k], CORNERS[k + 1], 1).unproject(cam);
    const dy = _fb.y - _fa.y;
    let t = dy < -1e-4 ? (ym - _fa.y) / dy : 1; // a ray that never comes down (the sky) goes to its far end
    t = Math.max(0, Math.min(1, t));
    let x = _fa.x + (_fb.x - _fa.x) * t - centre.x, z = _fa.z + (_fb.z - _fa.z) * t - centre.z;
    const h = Math.hypot(x, z);
    if (h > FOOT_REACH) { x *= FOOT_REACH / h; z *= FOOT_REACH / h; }
    const u = x * rx + z * rz, v = x * foot.fx + z * foot.fz;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  const cu = centre.x * rx + centre.z * rz, cv = centre.x * foot.fx + centre.z * foot.fz;
  foot.cu = cu + (u0 + u1) / 2; foot.cv = cv + (v0 + v1) / 2;
  foot.sa = Math.max(1, (u1 - u0) * (v1 - v0)); // the ground the screen really covers
  foot.wu = Math.max(BOX.w, (u1 - u0) * FOOT_MARGIN);
  foot.wv = Math.max(BOX.d, (v1 - v0) * FOOT_MARGIN);
}

/** Fall and drift the drops in world space; a drop that leaves the box round what the camera sees
 *  wraps to the far side, so walking never drags the shower along. A wider box (zoomed out) lights
 *  no more drops than the same screen area held before: the drops on screen stay as dense. */
function updatePrecip(dt, engine, centre, intensity, night, storm) {
  const p = precip, rain = p.kind === 'rain', stride = rain ? 6 : 3, C = skyCfg(p.kind);
  fitFootprint(engine, centre);
  // The drops lit are what ONE screen holds (C.screen, per quality), spread over the ground the screen covers: zooming
  // out widens the box but never adds drops per screen area (a storm adds a half more)
  const perScreen = (C.screen[Settings.get('quality')] || C.screen.medium) * (Settings.get('reduceMotion') ? 0.4 : 1)
    * (!rain && phoneScreen() ? 0.7 : 1) * (1 + (C.stormBoost - 1) * storm);
  const active = Math.max(1, Math.min(p.count, Math.round(perScreen * foot.wu * foot.wv / foot.sa)));
  if (p.active !== active) {
    p.active = active;
    if (p.obj.isSprite) p.obj.count = active; else p.geo.setDrawRange(0, active * (rain ? 2 : 1));
  }
  const rx = -foot.fz, rz = foot.fx, fx = foot.fx, fz = foot.fz;
  p.phase += dt;
  for (let i = 0; i < active; i++) {
    const o = i * stride;
    let x = p.pos[o], y = p.pos[o + 1], z = p.pos[o + 2];
    y -= p.speed[i] * dt;
    if (!rain) { x += Math.sin(p.phase * 0.8 + i) * dt * C.sway; z += Math.cos(p.phase * 0.6 + i * 1.3) * dt * C.sway * 0.7; }
    let u = x * rx + z * rz, v = x * fx + z * fz;
    if (y < 0) { y += BOX.h; u = foot.cu + (Math.random() - 0.5) * foot.wu; v = foot.cv + (Math.random() - 0.5) * foot.wv; }
    u = wrapNear(u, foot.cu, foot.wu);
    v = wrapNear(v, foot.cv, foot.wv);
    x = u * rx + v * fx; z = u * rz + v * fz;
    p.pos[o] = x; p.pos[o + 1] = y; p.pos[o + 2] = z;
    if (rain) { p.pos[o + 3] = x + 0.06; p.pos[o + 4] = y + 0.7; p.pos[o + 5] = z + 0.03; }
  }
  p.geo.attributes.position.needsUpdate = true;
  const m = p.obj.material;
  m.opacity = (C.opacity + (C.nightOpacity - C.opacity) * night) * intensity;
  if (!rain) { // a flake has a size in metres; on screen it shrinks as the view pulls back, held between two pixel sizes
    const dist = engine.camera.position.distanceTo(centre), vh = (engine.renderer && engine.renderer.domElement && engine.renderer.domElement.clientHeight) || 800;
    m.size = Math.min(C.maxPx, Math.max(C.minPx, C.worldSize / metresPerPixel(engine.camera, dist, vh)));
  }
}

/* ── Night light: one real light, the rest faked ──────────────────
 * A real PointLight costs every pixel of every lit material on screen, so night has just one:
 *  - Lantern: a warm PointLight above the player you control, short reach, so whatever stands
 *    around you (ground, benches, animals) is really lit. Added once and never removed: adding
 *    a light later recompiles every material.
 * Everything else is faked:
 *  - Lamp pools: a soft additive disc on the ground under every lamp, one InstancedMesh (one
 *    draw call) for the whole zoo.
 *  - Walker pools: the same disc follows every visitor, member of staff and every
 *    animal loose outside a pen (the plaza animals, chaos animals; not companions, which only
 *    self-light), one more InstancedMesh.
 *  - Self-lit walkers: their materials are swapped once for copies that glow in their own
 *    colour, turned up with the night, so they stay readable in the dark. The copies are cached
 *    per source material, so materials are still shared and no extra shader is compiled.
 *  - Other players: they and the ground round them are lit by the lantern's light worked out once
 *    more in a shader (player-light.js), so they are exactly as bright as the player you control. */
const LAMP_LOOK = {
  street: { pool: 3.6, color: 0xffc070, gain: 0.5 },
  red:    { pool: 1.8, color: 0xff5a44, gain: 0.45 },
  ice:    { pool: 2.6, color: 0x9fd8ff, gain: 0.42 }, // the ice lantern (Đèn băng)
};
// Radius in metres: person, animal = × its r but at least animalMin
const WALKER_POOL = { color: 0xffd49a, gain: 0.4, person: 3, animal: 2.4, animalMin: 1.5 };
const WALKER_CROWD = 0.6;  // how much overlapping pools dim each other: a packed crowd stops at gain / this
const POOL_LIFT = 0.18;    // above the paving stones (their tops reach 0.16), or the pool hides under them
const WALKER_MAX = 96;
const WALKER_RANGE = 34;   // m from the camera target; farther walkers are off screen anyway
const SELF_LIT = 0.38;     // emissive at full night, as a share of the walker's own colour

let poolTex = null;
let lampPools = null;      // { world, mesh }
let walkerPools = null;    // InstancedMesh, reused across worlds
let lantern = null;
const LANTERN = { color: 0xffd9a0, intensity: 0.9, distance: 8, decay: 1.6, height: 3 };

function ensureLantern(scene) {
  if (lantern && lantern.parent === scene) return lantern;
  lantern = new THREE.PointLight(LANTERN.color, 0, LANTERN.distance, LANTERN.decay);
  scene.add(lantern);
  return lantern;
}

export function poolTexture() {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return (poolTex = new THREE.CanvasTexture(c));
}

function poolMesh(count) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: poolTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false; // the instances spread over the map
  mesh.visible = false;
  return mesh;
}

function disposePool(mesh) {
  if (!mesh) return;
  mesh.parent && mesh.parent.remove(mesh);
  mesh.geometry.dispose(); mesh.material.dispose();
  if (mesh.dispose) mesh.dispose();
}

function buildLampPools(scene, world) {
  const lamps = world.lamps || [];
  if (!lamps.length) return { world, mesh: null };
  const mesh = poolMesh(lamps.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  lamps.forEach((lamp, i) => {
    const look = LAMP_LOOK[lamp.kind] || LAMP_LOOK.street;
    m.makeScale(look.pool, 1, look.pool).setPosition(lamp.x, lamp.ground + POOL_LIFT, lamp.z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.setHex(look.color).multiplyScalar(look.gain));
  });
  scene.add(mesh);
  return { world, mesh };
}

/* Self-lit copies of materials, by source material */
const litCopies = new Map();
function litCopy(m0) {
  const src = origin(m0);
  if (!src || !src.isMeshToonMaterial || (src.emissive && src.emissive.getHex() !== 0)) return src; // already glows (eyes, lamps)
  let m = litCopies.get(src);
  if (!m) {
    m = setOrigin(src.clone(), src);
    if (src.map) { m.emissive.setHex(0xffffff); m.emissiveMap = src.map; } else m.emissive.copy(src.color);
    if (src.vertexColors) {
      // Merged models (kit.js mergeParts) keep their colour per vertex: glow in that colour, not white
      const luxe = src.userData.luxeHook; // the Xa Xỉ hair shine on the pixel skin (flair/luxe-metal.js) stays
      m.onBeforeCompile = shader => {
        if (luxe) luxe(shader);
        shader.fragmentShader = shader.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
      };
      m.customProgramCacheKey = () => (luxe ? 'selfLitVertexColor|luxe' : 'selfLitVertexColor');
    }
    m.emissiveIntensity = 0;
    litCopies.set(src, m);
  }
  return m;
}
/**
 * 'self' (glows in its own colour) or 'lamp' (a player, lit as by a lantern of their own). Parts built later
 * (outfit, reskin, splitHead) come in plain materials: those clear a._nightLook to have this redone.
 */
function setNightLook(a, look) {
  if (a._nightLook === look) return;
  a._nightLook = look;
  if (look === 'lamp') { lanternModel(a.g); return; }
  a.g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(litCopy) : litCopy(o.material);
  });
}

/** People, and animals loose outside a pen. */
const isWalkerAnimal = (world, a) => a.isPet || a._chaosEntity || world.plazaAnimals.includes(a);
/** The night animals in their pens (hedgehog, owl…): awake exactly while it is dark, so they glow a little to be seen. */
const NIGHT_PEN_POOL = 16; // m from the camera target: a pool under each awake one this near (the glow itself has no range)
const isNightPenAnimal = a => !a.isPet && !a.isSpirit && !a._chaosEntity && a.state !== 'sleep' && !!a.type
  && !!gameData.species[a.type] && gameData.species[a.type].zone === 'nocturnal';


const _m = new THREE.Matrix4(), _col = new THREE.Color();
const _pools = Array.from({ length: WALKER_MAX }, () => ({ x: 0, y: 0, z: 0, r: 0, crowd: 0 }));

/** Write the first n pools; pools on top of each other add up, so each dims by how much it overlaps the rest. */
function writeWalkerPools(n) {
  for (let i = 0; i < n; i++) _pools[i].crowd = 0;
  for (let i = 0; i < n; i++) {
    const a = _pools[i];
    for (let j = i + 1; j < n; j++) {
      const b = _pools[j], dx = a.x - b.x, dz = a.z - b.z, reach = a.r + b.r, d2 = dx * dx + dz * dz;
      if (d2 >= reach * reach) continue;
      const k = 1 - Math.sqrt(d2) / reach;
      a.crowd += k; b.crowd += k;
    }
  }
  for (let i = 0; i < n; i++) {
    const q = _pools[i];
    walkerPools.setMatrixAt(i, _m.makeScale(q.r, 1, q.r).setPosition(q.x, q.y, q.z));
    walkerPools.setColorAt(i, _col.setHex(WALKER_POOL.color).multiplyScalar(WALKER_POOL.gain / (1 + WALKER_CROWD * q.crowd)));
  }
  walkerPools.count = n;
  walkerPools.instanceMatrix.needsUpdate = true;
  if (n) walkerPools.instanceColor.needsUpdate = true;
}

/** The light on flat ground without any lamp: the sky and the sun or moon (top step of the toon ramp). */
const _flat = new THREE.Color();
const flatLight = () => _flat.copy(light.hemiSky).multiplyScalar(light.hemiI).add(_col.copy(light.sun).multiplyScalar(light.sunI));

function updateNightLight(scene, world, target, glow, me) {
  // The lantern over the player you control (the camera's target when there is none)
  const l = ensureLantern(scene);
  const at = me && world ? me.g.position : target;
  l.intensity = world ? LANTERN.intensity * glow : 0;
  l.position.set(at.x, at.y + LANTERN.height, at.z);

  // Lamp pools: rebuilt when the world changes
  if (!lampPools || lampPools.world !== world) {
    if (lampPools) disposePool(lampPools.mesh);
    lampPools = world ? buildLampPools(scene, world) : null;
    setSwarmSpots('lamps', world ? world.lamps : null); // the night's firefly swarms gather round lamps (sky-life.js)
  }
  if (lampPools && lampPools.mesh) {
    lampPools.mesh.visible = glow > 0.01;
    lampPools.mesh.material.opacity = glow;
  }

  for (const m of litCopies.values()) m.emissiveIntensity = SELF_LIT * glow;

  if (!walkerPools) {
    walkerPools = poolMesh(WALKER_MAX);
    walkerPools.setColorAt(0, _col.setHex(WALKER_POOL.color)); // instance colours exist before the first compile
  }
  if (walkerPools.parent !== scene) scene.add(walkerPools);
  walkerPools.visible = !!world && glow > 0.01;
  for (const a of fallenMounts) if (!a.g.parent) fallenMounts.delete(a);
  playerLamps.begin();
  if (!walkerPools.visible) { playerLamps.end(scene); return; }
  walkerPools.material.opacity = glow;

  let n = 0;
  const put = (a, radius) => {
    setNightLook(a, 'self');
    const p = a.g.position;
    if (n >= WALKER_MAX || !a.g.visible || Math.abs(p.x - target.x) > WALKER_RANGE || Math.abs(p.z - target.z) > WALKER_RANGE) return;
    const q = _pools[n++];
    q.x = p.x; q.y = groundUnder(world, a) + POOL_LIFT; q.z = p.z; q.r = radius;
  };
  for (const a of world.people) {
    if (a === me) continue;
    if (!a.remoteId) { put(a, WALKER_POOL.person * (a.g.scale.x || 1)); continue; }
    // Another player: their own lantern (a hider, not drawn, has none)
    setNightLook(a, 'lamp');
    const p = a.g.position, dx = p.x - target.x, dz = p.z - target.z;
    if ((a.g.visible || (a._crowdInst && !a.concealed)) && Math.abs(dx) < WALKER_RANGE && Math.abs(dz) < WALKER_RANGE) playerLamps.add(p.x, p.y + LANTERN.height + (a.headLift || 0) * a.g.scale.y, p.z, groundUnder(world, a), dx * dx + dz * dz); // headLift: body shape, big hair
  }
  for (const a of world.animals) {
    if (!isWalkerAnimal(world, a)) {
      if (!isNightPenAnimal(a)) continue;
      setNightLook(a, 'self');
      const p = a.g.position;
      if (Math.abs(p.x - target.x) < NIGHT_PEN_POOL && Math.abs(p.z - target.z) < NIGHT_PEN_POOL) put(a, Math.max(WALKER_POOL.animalMin, WALKER_POOL.animal * a.r));
      continue;
    }
    // A companion only glows in its own colour: no pool of light trailing it round
    if (a.isPet) { setNightLook(a, 'self'); continue; }
    put(a, Math.max(WALKER_POOL.animalMin, WALKER_POOL.animal * a.r));
  }
  for (const a of fallenMounts) {
    const p = a.g.position, dx = p.x - target.x, dz = p.z - target.z;
    playerLamps.add(p.x, a.lampY + LANTERN.height, p.z, a.sp.y, dx * dx + dz * dz);
  }
  playerLamps.end(scene, l, flatLight());
  writeWalkerPools(n);
}

/* ── Public state ─────────────────────────────────────────────── */
const listeners = new Set();
export const Ambience = {
  phase: null,            // 'morning' | 'afternoon' | 'evening' | 'night'
  night: 0,               // 0 (day) .. 1 (full night), smooth
  weather: 'clear',       // 'clear' | 'rain' | 'snow'
  storm: false,           // the rain is a storm (thunder clouds, lightning)
  wind: 0,                // 0..1 how hard the wind blows (leaves fly)
  intensity: 0,           // weather strength 0..1
  /** @param {(change: {type: 'phase'|'weather', phase?, weather?, previous}) => void} fn */
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
const emit = (change) => { for (const fn of listeners) fn(change); };

/*
 * A held look: a place of its own (the Đua Mây road in the sky) pins the light to one clear moment of the day,
 * no rain, no dusk, while it lasts; the clock, the phase notices and the day clock keep the real time.
 * holdLook(key) returns its release; the latest hold wins.
 */
const holds = new Map();
export function holdLook(key, t = MENU_T) { holds.delete(key); holds.set(key, t); return () => holds.delete(key); }
const heldT = () => { let t = null; for (const v of holds.values()) t = v; return t; };

/* ── Per frame ────────────────────────────────────────────────── */
const _off = new THREE.Vector3();
let lastPhase = null, lastWeather = null;

/**
 * @param {number} dt seconds
 * @param {boolean} inGame the player is in the game screen (the menu keeps a fixed daylight)
 * @param {object|null} [me] the agent the player controls: it carries the lantern
 * @param {boolean} [live] the menu shows its live scene: follow the clock and the weather like the
 *   game (no notices, no day clock)
 */
export function updateAmbience(dt, inGame, me = null, live = false) {
  const engine = getEngine();
  if (!engine) return;
  const now = worldNow();
  const tod = timeOfDay(now);
  const w = weatherAt(now);
  const wind = windAt(now);

  // Changes: tell listeners (notifications, sound) once per change
  if (inGame) {
    if (lastPhase !== null && tod.phase !== lastPhase) emit({ type: 'phase', phase: tod.phase, previous: lastPhase });
    if (lastWeather !== null && w.kind !== lastWeather) emit({ type: 'weather', weather: w.kind, previous: lastWeather });
    lastPhase = tod.phase; lastWeather = w.kind;
  }
  Ambience.phase = tod.phase;
  Ambience.weather = w.kind;
  Ambience.intensity = w.intensity;
  Ambience.storm = !!w.storm;
  Ambience.wind = wind;

  // The plain menu keeps its fixed look: the game (and the menu's live scene) follow the clock
  const onClock = inGame || live, held = heldT();
  lightingAt(held != null ? held : onClock ? tod.t : MENU_T, light);
  const wi = onClock && held == null ? w.intensity : 0;
  if (wi > 0) {
    light.sky.lerp(w.kind === 'snow' ? SNOW_SKY : RAIN_SKY, 0.55 * wi);
    light.sunI *= 1 - (w.kind === 'snow' ? 0.3 : 0.5) * wi;
    light.hemiI *= 1 - 0.12 * wi;
    if (w.storm) { light.sunI *= 1 - 0.3 * wi; light.hemiI *= 1 - 0.12 * wi; } // a storm sky is darker still
  }
  // The menu's live island floats in a pale blue sky by day (like the menu picture), rain or shine
  if (live && !inGame) light.sky.lerp(MENU_SKY, 0.6 * (1 - light.night));
  Ambience.night = light.night;
  tickLuxe(performance.now() / 1000, light.night); // the Xa Xỉ metal's clock and night (flair/luxe-metal.js)

  const { scene, sun, hemi, sunOffset, controls } = engine;
  scene.background.copy(light.sky);
  if (scene.fog) scene.fog.color.copy(light.sky);
  sun.color.copy(light.sun); sun.intensity = light.sunI;
  hemi.color.copy(light.hemiSky); hemi.groundColor.copy(light.hemiGround); hemi.intensity = light.hemiI;
  sunOffsetAt(held != null ? held : onClock ? heldSunT(tod.t) : MENU_T, _off);
  // Swing to a new direction (the moon rising does not snap the shadows), then sit exactly on it:
  // an easing that never ends would keep the shadows crawling by a hair every frame
  if (sunOffset.distanceToSquared(_off) < 1e-4) sunOffset.copy(_off);
  else sunOffset.lerp(_off, 1 - Math.exp(-2.5 * dt));

  // Lamps glow brighter after dark; clouds go grey-blue
  for (const [key, m] of glowMats) {
    if (key.startsWith('egg:')) m.emissiveIntensity = 0.3 + 0.5 * light.night; // (Linh Thú eggs: the shell holds its colour in the dark)
    else if (key === 'lamp' || key === 'nightlamp' || key.startsWith('lamp:')) m.emissiveIntensity = 0.4 + 1.8 * light.night; // 'lamp:*' = world decor lanterns
  }
  kit.cloudMat.color.setHex(0xffffff).lerp(_a.setHex(0x7d8ab0), light.night * 0.7);

  // Lamps light the ground around them, walkers carry their own light: from dusk to full night
  const target = controls.target;
  updateNightLight(scene, onClock ? getWorld() : null, target,
    onClock ? Math.min(1, Math.max(0, light.night - 0.25) / 0.6) : 0, me);

  // Weather particles: build when a shower starts, drop when it ends or quality changes
  const want = onClock && held == null && w.kind !== 'clear' ? w.kind : null;
  // the pool is what a zoomed-in box can hold: boxRatio screens' worth (updatePrecip lights only what one screen needs)
  const sc = skyCfg(w.kind), count = Math.round((sc.screen[Settings.get('quality')] || sc.screen.medium) * sc.boxRatio);
  if (precip && (precip.kind !== want || precip.count !== count)) disposePrecip();
  if (want && !precip && count > 0) {
    precip = buildPrecip(want, count);
    scene.add(precip.obj);
  }
  if (precip) updatePrecip(Math.min(dt, 0.05), engine, target, wi, light.night, onClock && w.storm ? 1 : 0);

  // Fireflies by night, leaves in the wind, storm clouds + lightning (sky-life.js)
  const flash = updateSky(Math.min(dt, 0.05), scene, engine, target, {
    glow: onClock && held == null ? Math.min(1, Math.max(0, (light.night - 0.45) / 0.3)) : 0,
    rain: w.kind === 'clear' ? 0 : wi * (w.kind === 'rain' ? 1 : 0.5),
    wind: onClock && held == null ? wind : 0,
    storm: wi > 0 && w.storm ? wi : 0,
    night: light.night, quality: Settings.get('quality'), reduce: !!Settings.get('reduceMotion'),
  });
  if (flash > 0.01) hemi.intensity += flash * 1.4; // the bolt lights the whole sky for a blink

  if (inGame) renderDayClock(tod, w.kind);
}

/* ── Animal behaviour by hour and weather ─────────────────────── */
const NOCTURNAL = new Set(Object.keys(gameData.species).filter(id => gameData.species[id].zone === 'nocturnal'));
const SWIMMERS = new Set(Object.keys(gameData.species).filter(id => gameData.species[id].zone === 'aquarium'));
const COLD_LOVERS = new Set(Object.keys(gameData.species).filter(id => gameData.species[id].zone === 'arctic'));

/** Multiply some behaviours' weights. */
function scale(weights, factors) {
  return weights.map(([s, wgt]) => [s, wgt * (factors[s] !== undefined ? factors[s] : 1)]);
}

/**
 * How likely an animal is to go to sleep when it next picks something to do, 0..1.
 * Day animals sleep through the night, night animals (owl, bat, firefly) through the day; the
 * chance rises over dusk and falls over dawn, so they do not all drop at once. Fish, mini-pets and
 * animals of a running chaos event stay awake.
 * @param {{type: string, isPet?: boolean, _chaosEntity?: boolean}} a
 */
export function sleepChance(a) {
  if (!Ambience.phase || a.isPet || a._chaosEntity || SWIMMERS.has(a.type)) return 0;
  const n = Ambience.night;
  const k = NOCTURNAL.has(a.type) ? (0.35 - n) / 0.3 : (n - 0.6) / 0.3;
  return 0.9 * Math.min(1, Math.max(0, k));
}

/**
 * Adjust a species' behaviour weights for the hour and the weather: day animals rest at night,
 * night animals rest by day, rain sends land animals to rest, snow livens up the polar ones.
 * (Sleep itself is decided before this, from sleepChance.) Fish do not care.
 * @param {{type: string}} a animal
 * @param {Array<[string, number]>} weights from def.behavior
 */
export function adjustBehavior(a, weights) {
  if (!Ambience.phase) return weights;
  const n = Ambience.night;
  if (SWIMMERS.has(a.type)) return swimmerNight(a, weights, n);
  let out = weights;
  if (NOCTURNAL.has(a.type)) {
    const day = 1 - n;
    out = scale(out, { rest: 1 + 3 * day, idle: 1 + 1.5 * day, wander: 1 + 0.8 * n - 0.6 * day, run: 1 - 0.7 * day });
  } else if (n > 0) {
    out = scale(out, { rest: 1 + 3 * n, wander: 1 - 0.6 * n, run: 1 - 0.7 * n, graze: 1 - 0.4 * n });
  }
  const wi = Ambience.intensity;
  if (Ambience.weather === 'snow' && COLD_LOVERS.has(a.type)) {
    out = scale(out, { wander: 1 + 0.5 * wi, run: 1 + 0.8 * wi, roll: 1 + 2 * wi });
  } else if (Ambience.weather !== 'clear') {
    out = scale(out, { wander: 1 - 0.5 * wi, run: 1 - 0.5 * wi, rest: 1 + 0.8 * wi, idle: 1 + 0.4 * wi });
  }
  return out;
}

/* Fish at night: they keep swimming (no 'sleep' pose in water), but hang still more often and
 * slower when they move. The octopus is a night hunter, so it is left as it is. */
const NIGHT_ACTIVE_SWIMMERS = new Set(['octopus']);
const SWIM_NIGHT_PACE = 0.45;   // speed at full night, as a share of the day's
const SWIM_NIGHT_HOVER = 0.6;   // share of decisions that become hanging still at full night

function swimmerNight(a, weights, n) {
  if (n <= 0 || NIGHT_ACTIVE_SWIMMERS.has(a.type)) return weights;
  // Fewer leaps, clownfish tuck into their anemone
  const out = scale(weights, { surface: 1 - 0.8 * n, hide: 1 + 2 * n });
  const total = out.reduce((s, [, w]) => s + w, 0);
  const hover = total * SWIM_NIGHT_HOVER * n / (1 - SWIM_NIGHT_HOVER * n);
  const idle = out.find(([s]) => s === 'idle');
  if (idle) idle[1] += hover; else out.push(['idle', hover]);
  return out;
}

/** How much longer a fish hangs still at night than an ordinary idle (1 by day). */
export function swimRestStretch(a) {
  if (!Ambience.phase || !SWIMMERS.has(a.type) || NIGHT_ACTIVE_SWIMMERS.has(a.type)) return 1;
  return 1 + 2.5 * Ambience.night; // 2–5 s by day → 7–17 s at full night
}

/**
 * Speed factor for the hour: fish swim slower at night. 1 for everything else.
 * @param {{type: string, isPet?: boolean}} a
 */
export function swimPace(a) {
  if (!Ambience.phase || a.isPet || !SWIMMERS.has(a.type) || NIGHT_ACTIVE_SWIMMERS.has(a.type)) return 1;
  return 1 - (1 - SWIM_NIGHT_PACE) * Ambience.night;
}

/** Clear particles when the world goes away (back to the menu). */
export function resetAmbience() {
  disposePrecip();
  if (lampPools) disposePool(lampPools.mesh);
  lampPools = null;
  if (walkerPools) walkerPools.visible = false;
  if (lantern) lantern.intensity = 0;
  playerLamps.begin();
  playerLamps.end(null);
  for (const m of litCopies.values()) m.emissiveIntensity = 0;
  lastPhase = null; lastWeather = null;
}
