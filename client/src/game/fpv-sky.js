/**
 * The sky of the first-person view (🎥): the usual camera looks down and never sees it, so it is built
 * the first time FPV opens, drawn only while FPV is on and freed when it closes (costs nothing otherwise).
 *
 *   - a faceted dome (one flat colour per face, from the haze colour at the horizon to a deeper one
 *     overhead), so the ground's haze runs straight into it;
 *   - the sun by day, the moon by night: a block with a soft shell round it, where the light comes from
 *     (engine.sunOffset), hidden behind rain clouds;
 *   - a few clouds (the menu's cloud shape, instanced) drifting slowly round, greyer and more in the rain;
 *   - stars at night in clear weather;
 *   - a painted ring of land round the horizon (fpv-horizon.js): trees and bushes like the game's, hills,
 *     far mountains, fading into the haze.
 *
 * Colours follow ambience.js (scene.background is its sky after the weather, Ambience.night). Everything
 * rides with the camera across the ground (never its turn nor its height), lies inside the far plane (the whole
 * picture is shrunk to the graphics level's FPV distance, game-data `fpv`: the angles are the same) and ignores
 * the fog. Six draw calls, about 1300 triangles; on Thấp only the dome and the land (two).
 * `fpvView()` = the seeing distances engine.setFpvView takes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kit } from '../engine/kit.js';
import gameData from '@shared/game-data';
import { Ambience } from './ambience.js';
import { Settings } from './settings.js';
import { hash01 } from './util.js';
import { buildHorizon } from './fpv-horizon.js';

const R = 300;                 // dome radius (m) before the picture is shrunk to the FPV far plane (FAR_ROOM)
const FAR_ROOM = 12;           // the picture ends this far inside the far plane
const SUN_D = 250, SUN_SIZE = 16;
const STAR_D = 280, STARS = 90;
const CLOUDS = 14;             // most copies (game-data `fpv`.clouds + rainClouds, never more)
const ZENITH_DAY = 0x86acd8, ZENITH_NIGHT = 0x121a34, ZENITH_GREY = 0x7d8794;
const SUN_COL = 0xffd86a, MOON_COL = 0xe6ecff;
const CLOUD_DAY = 0xe8eef6, CLOUD_NIGHT = 0x5d6684, CLOUD_RAIN = 0x8d97a3;

const CFG = () => gameData.fpv;
/** The level's numbers (fpv.<quality>). */
const level = () => {
  const L = CFG()[Settings.get('quality')] || CFG().medium;
  return document.body.classList.contains('in-plaza') ? { ...L, ...L.zoo } : L; // Sở Thú: a nearer far plane and haze
};
/** What engine.setFpvView takes: the near plane, the far plane and where the haze begins and closes. */
export function fpvView() {
  const C = CFG(), L = level();
  return { near: C.near, zoom: C.zoom, far: L.far, fogNear: L.fogNear, fogFar: L.fogFar };
}

// One cloud's shape: lumps [x, y, z, size] (dodeca and ico alternately), the bottom cut flat (the old menu sky's clouds)
const LUMPS = [[0, 0, 0, 1.2], [1.15, -0.2, 0.25, 0.9], [-1.1, -0.25, -0.15, 0.85], [0.35, 0.5, -0.2, 0.85],
  [-0.45, 0.35, 0.35, 0.75], [1.95, -0.42, -0.1, 0.55], [-1.85, -0.45, 0.2, 0.55]];
/** One cloud, about 4.5 units long at spread 1: the lumps merged into plain triangles, vertices under -0.42 pushed up to it. A new geometry. */
function cloudShape(spread = 1) {
  const list = LUMPS.map(([x, y, z, k], i) => {
    const g = (i % 2 ? new THREE.IcosahedronGeometry(1, 0) : new THREE.DodecahedronGeometry(1, 0)).toNonIndexed();
    g.applyMatrix4(new THREE.Matrix4().compose(_p.set(x * spread, y, z * (spread > 1 ? 1.2 : 1)), _q.setFromEuler(_e.set(0, i * 1.3, 0)), _s.set(k, k * 0.85, k)));
    return g;
  });
  const geo = mergeGeometries(list);
  for (const g of list) g.dispose();
  const P = geo.attributes.position.array;
  for (let i = 1; i < P.length; i += 3) if (P[i] < -0.42) P[i] = -0.42;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

let sky = null;
const _c = new THREE.Color(), _c2 = new THREE.Color(), _z = new THREE.Color(), _t = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function build(scene) {
  const L = level(), root = new THREE.Group();
  root.name = 'fpvSky';

  // Dome: flat bands, one colour per ring of faces (both triangles of a quad span the same two rings)
  const geo = new THREE.SphereGeometry(R, 16, 12).toNonIndexed();
  const pos = geo.attributes.position.array, tris = pos.length / 9;
  const lift = new Float32Array(tris); // 0 at (or under) the horizon .. 1 overhead
  for (let i = 0; i < tris; i++) {
    const a = pos[i * 9 + 1], b = pos[i * 9 + 4], c = pos[i * 9 + 7];
    const y = (Math.min(a, b, c) + Math.max(a, b, c)) / 2;
    lift[i] = Math.pow(Math.max(0, y / R), 0.6);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;

  // Sun / moon: a turning block and a bigger see-through shell round it
  const sunMat = new THREE.MeshBasicMaterial({ color: SUN_COL, fog: false, transparent: true });
  const haloMat = new THREE.MeshBasicMaterial({ color: SUN_COL, fog: false, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.BackSide });
  const sunGeo = new THREE.BoxGeometry(SUN_SIZE, SUN_SIZE, SUN_SIZE);
  const sun = new THREE.Mesh(sunGeo, sunMat);
  const halo = new THREE.Mesh(sunGeo, haloMat);
  halo.scale.setScalar(1.7);
  sun.add(halo);

  // Clouds: toon blobs lit by the sun like the menu's, slowly circling (none on Thấp)
  let clouds = null, cloudMat = null, cloudGeo = null;
  const cloudList = [];
  if (L.clouds > 0) {
    cloudGeo = cloudShape(1.2);
    cloudMat = kit.toonMat({ color: CLOUD_DAY, emissive: 0xffffff, emissiveIntensity: 1, fog: false });
    clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUDS);
    clouds.frustumCulled = false;
    for (let i = 0; i < CLOUDS; i++) {
      const h = k => hash01(i, k, 71);
      cloudList.push({ a: (i + h(1) * 0.7) / CLOUDS * Math.PI * 2, d: 150 + h(2) * 80, y: 45 + h(3) * 45, s: 7 + h(4) * 6, ry: h(5) * 6.3, sp: 0.004 + h(6) * 0.004 });
    }
  }

  // Stars: tiny blocks over the upper dome, the same on every screen (none on Thấp)
  let stars = null, starMat = null;
  if (L.stars > 0) {
    starMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false, transparent: true, depthWrite: false });
    stars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), starMat, L.stars);
    stars.frustumCulled = false;
    for (let i = 0; i < L.stars; i++) {
      const h = k => hash01(i, k, 113);
      const az = h(1) * Math.PI * 2, el = 0.12 + Math.asin(h(2)) * 0.95, s = 0.9 + h(3) * 1.1;
      _p.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(STAR_D);
      stars.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e.set(h(4), h(5), 0)), _s.set(s, s, s)));
    }
  }

  const land = buildHorizon();
  const parts = [dome, sun, clouds, stars, land.mesh].filter(Boolean);
  for (const o of [...parts, halo]) { o.castShadow = false; o.receiveShadow = false; }
  root.add(...parts);
  scene.add(root);
  return { root, scene, dome, lift, land, sun, sunMat, haloMat, sunGeo, clouds, cloudMat, cloudGeo, cloudList, stars, starMat, twinkle: !!L.twinkle, nStars: L.stars, scale: 1, kh: -1, kz: -1, t: 0 };
}

/** Paint the dome's faces between the horizon colour and the overhead one. */
function paintDome(S, horizon, zenith) {
  const col = S.dome.geometry.attributes.color, a = col.array;
  for (let i = 0; i < S.lift.length; i++) {
    _c.copy(horizon).lerp(zenith, S.lift[i]);
    for (let v = 0; v < 3; v++) { const o = i * 9 + v * 3; a[o] = _c.r; a[o + 1] = _c.g; a[o + 2] = _c.b; }
  }
  col.needsUpdate = true;
}

/**
 * Once a frame. `camera` = the first-person camera while FPV is on, else null (the sky hides).
 * @param {number} dt seconds
 * @param {THREE.Camera|null} camera
 * @param {{ scene: THREE.Scene, sunOffset: THREE.Vector3, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight }} engine
 */
export function updateFpvSky(dt, camera, engine) {
  if (!camera) { if (sky) disposeFpvSky(); return; }
  if (!sky) sky = build(engine.scene);
  const S = sky;
  const want = (level().far - FAR_ROOM) / R;
  if (S.scale !== want) { S.scale = want; S.root.scale.setScalar(want); } // all of it inside this level's far plane, the same angles
  S.root.position.set(camera.position.x, 0, camera.position.z); // on the zoo's ground level: the horizon's land sits under it
  const still = Settings.get('reduceMotion');
  if (!still) S.t += dt;

  const night = Ambience.night;
  const wet = Ambience.weather === 'clear' ? 0 : Ambience.intensity;
  const horizon = engine.scene.background;

  // Dome: repainted only when its colours change
  _z.setHex(ZENITH_DAY).lerp(_c2.setHex(ZENITH_NIGHT), night).lerp(_c2.setHex(ZENITH_GREY).lerp(horizon, night), wet * 0.7);
  const kh = horizon.getHex(), kz = _z.getHex();
  if (kh !== S.kh || kz !== S.kz) { S.kh = kh; S.kz = kz; paintDome(S, horizon, _z); }
  // The land picture takes the light on flat ground (sun + sky light), a little under a lit top face
  _t.copy(engine.sun.color).multiplyScalar(engine.sun.intensity).add(_c2.copy(engine.hemi.color).multiplyScalar(engine.hemi.intensity)).multiplyScalar(0.72);
  S.land.paint(horizon, wet, _t);

  // Sun or moon where the light comes from; rain clouds hide it
  _p.copy(engine.sunOffset).normalize().multiplyScalar(SUN_D);
  S.sun.position.copy(_p);
  S.sun.rotation.set(0.6, S.t * 0.15, 0.3);
  const moon = night > 0.5;
  S.sun.scale.setScalar(moon ? 0.7 : 1);
  S.sunMat.color.setHex(moon ? MOON_COL : SUN_COL);
  S.haloMat.color.copy(S.sunMat.color).lerp(_c.setRGB(1, 1, 1), 0.65); // a pale rim: yellow over blue would read grey
  S.sunMat.opacity = 1 - Math.min(1, wet * 1.3);
  S.haloMat.opacity = 0.4 * (1 - Math.min(1, wet * 1.3)) * (moon ? 0.6 : 1);
  S.sun.visible = S.sunMat.opacity > 0.05;

  // Clouds: more and greyer in the rain, darker at night, a touch of the horizon's haze
  if (S.clouds) {
  const n = Math.min(CLOUDS, Math.round(level().clouds + wet * CFG().rainClouds));
  _c.setHex(CLOUD_DAY).lerp(_c2.setHex(CLOUD_NIGHT), night * 0.85).lerp(_c2.setHex(CLOUD_RAIN), wet * 0.7).lerp(horizon, 0.2);
  S.cloudMat.color.copy(_c);
  S.cloudMat.emissive.copy(_c).multiplyScalar(0.3 - 0.12 * night); // soft shaded side by day, no glow at night
  for (let i = 0; i < n; i++) {
    const c = S.cloudList[i], a = c.a + S.t * c.sp;
    _p.set(Math.cos(a) * c.d, c.y, Math.sin(a) * c.d);
    S.clouds.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e.set(0, c.ry - a, 0)), _s.set(c.s * 1.3, c.s * 0.8, c.s)));
  }
  S.clouds.count = n;
  S.clouds.instanceMatrix.needsUpdate = true;
  }

  // Stars: out from deep dusk, under a clear sky only; they twinkle on the top level only
  if (S.stars) {
    const show = Math.max(0, Math.min(1, (night - 0.45) / 0.4)) * (1 - wet);
    S.starMat.opacity = show * (S.twinkle ? 0.75 + 0.25 * Math.sin(S.t * 1.7) : 0.85);
    S.stars.visible = show > 0.02;
  }
}

/** Free the picture (FPV closed): its meshes leave the scene and every geometry, material and the land's texture go. */
export function disposeFpvSky() {
  const S = sky;
  if (!S) return;
  sky = null;
  S.scene.remove(S.root);
  S.dome.geometry.dispose(); S.dome.material.dispose();
  S.sunGeo.dispose(); S.sunMat.dispose(); S.haloMat.dispose();
  if (S.clouds) { S.cloudGeo.dispose(); S.cloudMat.dispose(); S.clouds.dispose(); }
  if (S.stars) { S.stars.geometry.dispose(); S.starMat.dispose(); S.stars.dispose(); }
  S.land.dispose();
}
