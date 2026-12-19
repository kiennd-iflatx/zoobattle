/**
 * Đột Nhập Bất Ổn — how a precious animal shines (what makes a Thú Quý read as precious at a glance).
 * The rules (sizes, colours, counts per tier and variant) are pure, in precious-rules.js, from game-data
 * raid.looks; this module draws them:
 *   - the body: its own materials patched in the toon shader (the player lamp's hooks kept): `shimmer` = a
 *     band of light sweeping over the legendary ones, `gold` = Vàng Ròng (the colours mapped to a gold ramp
 *     + the sweep), `rainbow` = Cầu Vồng (hues flowing over the body), `glow` = Dạ Quang (glows by night);
 *   - the halo: back faces of a slightly bigger shell round the body and head (flair-kit hullGeo/hullMat,
 *     never an additive blob over the animal), its strength per tier and star;
 *   - the shared stage of a pen (PreciousStage, one draw call per kind for every animal): ground rings of
 *     blocky tiles (+ sun rays for legendaries), orbiting diamonds, a floating crown, rising glints, coins.
 * Low quality: fewer sparkles, no glints, no halo on the lowest tier. Reduced motion: slower, calmer.
 */
import * as THREE from 'three';
import { add, B, G } from '../../engine/kit.js';
import { hullGeo, hullMat, DIAMOND, Particles } from '../flair/flair-kit.js';
import { toyGeo, toyMat } from '../flair/look-kit.js';
import { Settings } from '../settings.js';
import { animalModel } from '../mounts.js';
import { lookOf, scaleOf } from './precious-rules.js';
import { PRECIOUS_U } from './precious-u.js';
export { PRECIOUS_U };

const TAU = Math.PI * 2;

/* ── body materials ── */
const FRAG_PARS = `uniform float uTime;
uniform float uNight;
uniform vec3 uGlow;
varying vec3 vPWorld;
vec3 preciousHue( float h ) { return clamp( abs( mod( h * 6.0 + vec3( 0.0, 4.0, 2.0 ), 6.0 ) - 3.0 ) - 1.0, 0.0, 1.0 ); }
float preciousBand( float speed, float sharp ) {
	return pow( max( 0.0, sin( ( vPWorld.x * 0.9 + vPWorld.y * 1.7 + vPWorld.z * 0.55 ) * 1.25 - uTime * speed ) ), sharp );
}
void main() {`;
const MODES = {
  // A thin sweep of the tier's colour over the body (legendaries)
  shimmer: `float pl = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
	totalEmissiveRadiance += uGlow * preciousBand( 2.2, 18.0 ) * 0.55 * step( 0.1, pl );`,
  // Vàng Ròng: every colour on a gold ramp (dark parts stay dark: eyes), a bright sweep, a warm floor
  gold: `float pl = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
	if ( pl > 0.1 ) {
		diffuseColor.rgb = mix( vec3( 0.62, 0.36, 0.05 ), vec3( 1.0, 0.86, 0.32 ), smoothstep( 0.08, 0.8, pl ) );
		totalEmissiveRadiance += vec3( 1.0, 0.82, 0.4 ) * preciousBand( 2.6, 14.0 ) * 0.7 + vec3( 0.16, 0.1, 0.0 ) * ( 1.0 + uNight * 1.5 );
	}`,
  // Cầu Vồng: hues flow up the body; the shading of the colour underneath is kept
  rainbow: `float pl = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
	if ( pl > 0.1 ) {
		vec3 hc = mix( vec3( 1.0, 0.96, 0.9 ), preciousHue( fract( uTime * 0.12 + vPWorld.y * 0.45 + ( vPWorld.x + vPWorld.z ) * 0.15 ) ), 0.5 );
		diffuseColor.rgb = hc * ( 0.42 + 0.5 * pl );
		totalEmissiveRadiance += hc * ( 0.04 + uNight * 0.3 ) + vec3( 1.0, 0.95, 0.85 ) * preciousBand( 3.0, 22.0 ) * 0.3;
	}`,
  // Dạ Quang: a pale tint by day, its own light by night, breathing slowly
  glow: `float pl = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
	if ( pl > 0.1 ) {
		diffuseColor.rgb = mix( diffuseColor.rgb, uGlow, 0.38 );
		totalEmissiveRadiance += uGlow * ( 0.06 + uNight * 0.8 ) * ( 0.6 + 0.4 * pl ) * ( 0.85 + 0.15 * sin( uTime * 2.0 + vPWorld.y * 3.0 ) );
	}`,
};
const bodyMats = new Map();
/** The precious copy of a body material (keeps its own shader hooks: the player lamp's lighting). */
function preciousMat(src, mode, glow) {
  const key = `${src.uuid}|${mode}|${glow}`;
  let m = bodyMats.get(key);
  if (m) return m;
  m = src.clone();
  const prev = src.onBeforeCompile, prevKey = src.customProgramCacheKey;
  const col = new THREE.Color(glow);
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uTime = PRECIOUS_U.uTime; sh.uniforms.uNight = PRECIOUS_U.uNight; sh.uniforms.uGlow = { value: col };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vPWorld;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n\tvPWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_PARS)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n\t${MODES[mode]}`);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey.call(src) : ''}|precious|${mode}`;
  m.userData.precious = true;
  bodyMats.set(key, m);
  return m;
}

/* ── halo shells ── */
const haloMats = new Map();
function haloFor(color, opacity) {
  const key = `${color}|${opacity.toFixed(2)}`;
  let m = haloMats.get(key);
  if (!m) { m = hullMat(color, 0.05, opacity); m.blending = THREE.NormalBlending; m.userData.base = opacity; haloMats.set(key, m); }
  return m;
}

/**
 * Dress a precious animal model (mounts.js animalModel) with its look. Returns what the stage and the
 * animation need: its size on the ground and its height, and the halo material to pulse.
 * @param {object} a the model  @param {ReturnType<import('./precious-rules.js').lookOf>} L
 */
export function dressPrecious(a, L) {
  const low = Settings.get('quality') === 'low';
  const mode = L.kind === 'gold' ? 'gold' : L.kind === 'rainbow' ? 'rainbow' : L.kind === 'glow' ? 'glow' : L.shimmer ? 'shimmer' : null;
  const meshes = [];
  a.g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material && !Array.isArray(o.material) && !o.material.transparent) meshes.push(o); });
  if (mode) for (const o of meshes) o.material = preciousMat(o.material, mode, L.glow);
  // Size in the rest pose
  a.g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(a.g), size = box.getSize(new THREE.Vector3());
  const foot = Math.max(size.x, size.z) / 2;
  // The halo: on the biggest part (the body; legendary: body and head) only, to keep the draw calls down
  let halo = null;
  if (L.halo > 0 && !(low && L.rank === 0)) {
    halo = haloFor(L.glow, Math.min(0.75, L.halo));
    const big = meshes.map(o => { o.geometry.computeBoundingSphere(); return [o, o.geometry.boundingSphere.radius]; })
      .sort((x, y) => y[1] - x[1]).slice(0, L.rank >= 2 ? 2 : 1).map(x => x[0]);
    for (const o of big) {
      const h = new THREE.Mesh(hullGeo(o.geometry), halo);
      h.userData.fx = true; h.renderOrder = 2; h.castShadow = false;
      o.add(h);
    }
  }
  return { foot, height: size.y, halo, low };
}

/** A precious animal's model: the zoo model of its species (mounts.js), sized by its tier, stars and variant
 *  and dressed; `m.precious = { L, dress }`. */
export function preciousModel(a) {
  const m = animalModel(a.species, scaleOf(a));
  if (!m) return null;
  const L = lookOf(a);
  m.precious = { L, dress: dressPrecious(m, L) };
  return m;
}

/** Pulse every halo once a frame (shared materials: all animals of a tier breathe together). */
export function pulseHalos(t, calm) {
  for (const m of haloMats.values()) {
    const k = 0.8 + 0.2 * Math.sin(t * (calm ? 1.2 : 2.4));
    m.opacity = m.userData.base * k;
    m.userData.push.value = 0.04 + 0.025 * k;
  }
}

/* ── the shared stage ── */
const TILE = new THREE.BoxGeometry(1, 1, 1);
new THREE.BoxGeometry(1, 1, 1);
const coinGeo = () => toyGeo('raid.coin', g => {
  const c = add(G.cyl(0.13, 0.13, 0.045, 10), 0xffd23f, 0, 0, 0, g); c.rotation.x = Math.PI / 2;
  const i = add(G.cyl(0.085, 0.085, 0.05, 8), 0xe0a81f, 0, 0, 0, g); i.rotation.x = Math.PI / 2;
  B(0.03, 0.1, 0.055, 0xfff2b0, 0, -0.05, 0, g);
});
const crownGeo = () => toyGeo('raid.crown', g => {
  B(0.36, 0.1, 0.36, 0xffd23f, 0, 0, 0, g);
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) B(0.08, 0.14, 0.08, 0xffd23f, x, 0.1, z, g);
  for (const [x, z] of [[0, -0.16], [0, 0.16], [-0.16, 0], [0.16, 0]]) B(0.06, 0.06, 0.06, 0xe0a81f, x, 0.1, z, g);
  B(0.08, 0.08, 0.04, 0xd8483c, 0, 0.03, 0.18, g); B(0.08, 0.08, 0.04, 0x4fb0e6, 0, 0.03, -0.18, g);
  B(0.04, 0.08, 0.08, 0x6cb33a, 0.18, 0.03, 0, g); B(0.04, 0.08, 0.08, 0x9a6bd6, -0.18, 0.03, 0, g);
});
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const RAINBOW = [0xff6a6a, 0xffb347, 0xffe066, 0x8fe05a, 0x5fc8ff, 0xb08cff];

/**
 * One per pen (or the gallery, or the hatch): every animal's ring, sparkles and crown in one draw call per
 * kind, plus the coins they pop and the glints they shed. add() an entry per animal, update() each frame.
 */
export class PreciousStage {
  constructor(parent, max = 20) {
    this.parent = parent; this.list = [];
    const basic = (o) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false });
    this.tileMat = basic(0.8);
    this.tiles = this._im(TILE, this.tileMat, max * 24, true);
    this.sparkMat = basic(0.95);
    this.sparks = this._im(DIAMOND, this.sparkMat, max * 14, true);
    this.crownMat = toyMat('raid.crown', 0x3a2a00);
    this.crowns = this._im(crownGeo(), this.crownMat, max, false);
    this.coinMat = toyMat('raid.coin', 0x4a3200);
    this.coins = this._im(coinGeo(), this.coinMat, 96, false);
    this.flying = []; // { x, y, z, vx, vy, vz, age, life, spin, to? }
    this.glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glints = new Particles(parent, DIAMOND, this.glintMat, 90, { colors: true });
  }
  _im(geo, mat, n, colors) {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.frustumCulled = false; im.castShadow = false; im.userData.fx = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // (three r128 sizes the colour buffer by `count`: colours first, then count 0)
    if (colors) { for (let i = 0; i < n; i++) im.setColorAt(i, _c.setHex(0xffffff)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    im.count = 0;
    this.parent.add(im);
    return im;
  }
  /** e = { L (lookOf), dress (dressPrecious), pos: () => Vector3-like of the feet, head: () => y of the head top, hidden?: () => bool } */
  add(e) { e.ph = e.ph != null ? e.ph : Math.random() * TAU; e.glintT = Math.random(); this.list.push(e); return e; }
  remove(e) { const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); }
  /**
   * A coin out of (x, y, z). Without `to`: it rises straight up from that spot, slow and light like a bubble
   * (no sideways throw, no fall: an arc thrown aside read as coins flying off crooked over the pen), turning
   * slowly, and fades. `to` = a swoop into that spot (the jar when the owner collects).
   */
  coin(x, y, z, to = null, delay = 0) {
    if (this.flying.length >= 96) this.flying.shift();
    this.flying.push({ x, y, z, x0: x, y0: y, z0: z, vx: 0, vy: 0, vz: 0, age: -delay, life: to ? 0.75 : 1.6, spin: to ? 9 + Math.random() * 6 : 3, to, float: !to });
  }
  /** A fountain of coins out of a spot (the jar when the owner collects). */
  fountain(x, y, z, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = 0.8 + Math.random() * 1.6;
      this.flying.push({ x, y, z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 2.2, vz: Math.sin(a) * s, age: -i * 0.03, life: 1.1, spin: 10 + Math.random() * 8, to: null });
    }
  }
  update(dt, t, calm = false) {
    const low = Settings.get('quality') === 'low';
    let nt = 0, ns = 0, nc = 0;
    const ts = this.tiles, sp = this.sparks, cr = this.crowns;
    const slow = calm ? 0.35 : 1;
    for (const e of this.list) {
      if (e.hidden && e.hidden()) continue;
      const p = e.pos(), L = e.L, d = e.dress, sc = Math.max(0.6, d.foot);
      const col = L.kind === 'rainbow' ? null : L.glow;
      // Ground ring: blocky tiles round the feet, turning slowly, a soft breath
      const R = sc * 0.8 + 0.12, n = L.ring, spin = t * 0.5 * slow * (L.rank % 2 ? -1 : 1) + e.ph;
      for (let i = 0; i < n && nt < ts.instanceMatrix.count; i++) {
        const a = spin + i / n * TAU, br = 0.75 + 0.25 * Math.sin(t * 3 * slow + i * 0.9 + e.ph);
        const along = TAU * R / n * 0.55 * br, deep = (0.07 + 0.025 * L.rank) * Math.min(1.5, sc);
        _q.setFromEuler(_e.set(0, -a + Math.PI / 2, 0)); // the long side along the circle
        _m.compose(_p.set(p.x + Math.cos(a) * R, 0.07 + p.y, p.z + Math.sin(a) * R), _q, _s.set(along, 0.02, deep));
        ts.setMatrixAt(nt, _m); ts.setColorAt(nt, _c.setHex(col != null ? col : RAINBOW[i % RAINBOW.length])); nt++;
      }
      // Sun rays (legendary): long thin slabs turning the other way, under the tiles
      for (let i = 0; i < L.rays && nt < ts.instanceMatrix.count; i++) {
        const a = -t * 0.3 * slow + i / L.rays * TAU + e.ph, len = R * (0.5 + 0.12 * Math.sin(t * 2 * slow + i)), at = R + 0.06 + len / 2;
        _q.setFromEuler(_e.set(0, -a, 0));
        _m.compose(_p.set(p.x + Math.cos(a) * at, 0.055 + p.y, p.z + Math.sin(a) * at), _q, _s.set(len, 0.02, 0.07 * Math.min(1.5, sc)));
        ts.setMatrixAt(nt, _m); ts.setColorAt(nt, _c.setHex(0xfff0a8)); nt++;
      }
      // Orbiting diamonds at two heights, twinkling
      const h = e.head(), m = Math.max(1, Math.round(L.sparkles * (low ? 0.5 : 1)));
      for (let i = 0; i < m && ns < sp.instanceMatrix.count; i++) {
        const lane = i % 2, a = t * (0.9 + 0.25 * lane) * slow * (lane ? -1 : 1) + i / m * TAU + e.ph;
        const rr = sc * (0.9 + 0.25 * lane) + 0.2, y = p.y + h * (0.35 + 0.4 * lane) + Math.sin(t * 2 + i) * 0.08;
        const tw = 0.6 + 0.4 * Math.abs(Math.sin(t * 3.2 * slow + i * 1.7 + e.ph)), s = (0.045 + 0.018 * L.rank) * tw;
        _q.setFromEuler(_e.set(0, t * 2 + i, 0));
        _m.compose(_p.set(p.x + Math.cos(a) * rr, y, p.z + Math.sin(a) * rr), _q, _s.set(s, s * 1.5, s));
        sp.setMatrixAt(ns, _m); sp.setColorAt(ns, _c.setHex(col != null ? (i % 3 === 2 ? 0xffffff : col) : RAINBOW[(i + Math.floor(t * 2)) % RAINBOW.length])); ns++;
      }
      // A crown floating over the head (legendary)
      if (L.crown && nc < cr.instanceMatrix.count) {
        const cs = Math.min(1.4, 0.75 + 0.3 * sc);
        _q.setFromEuler(_e.set(0.12 * Math.sin(t * 1.4 + e.ph), t * 0.8 * slow, 0));
        _m.compose(_p.set(p.x, p.y + h + 0.22 + Math.sin(t * 2 * slow + e.ph) * 0.06, p.z), _q, _s.set(cs, cs, cs));
        cr.setMatrixAt(nc++, _m);
      }
      // Rising glints (rare and up): now and then a diamond leaves the body and floats up
      if (!low && L.rank >= 1) {
        e.glintT -= dt * (L.rank === 2 ? 2.6 : 1.4) * slow;
        if (e.glintT <= 0) {
          e.glintT += 1;
          const a = Math.random() * TAU;
          this.glints.emit(p.x + Math.cos(a) * sc * 0.7, p.y + Math.random() * h, p.z + Math.sin(a) * sc * 0.7,
            { vy: 0.5 + Math.random() * 0.4, size: 0.05 + 0.02 * L.rank, life: 1.1, shape: 'twinkle', spin: 3, color: col != null ? col : RAINBOW[Math.floor(Math.random() * 6)] });
        }
      }
    }
    const flush = (im, n, colors) => {
      im.count = n; im.visible = n > 0;
      im.instanceMatrix.needsUpdate = true; if (colors && im.instanceColor) im.instanceColor.needsUpdate = true;
    };
    flush(ts, nt, true); flush(sp, ns, true); flush(cr, nc, false);
    // Coins: arcs (gravity), or a straight swoop to a target (the jar), spinning, shrinking at the end
    let k = 0;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const c = this.flying[i];
      c.age += dt;
      if (c.age < 0) continue;
      if (c.age >= c.life) { this.flying.splice(i, 1); continue; }
      const u = c.age / c.life;
      if (c.to) {
        const e2 = u * u * (3 - 2 * u);
        c.x = c.x0 + (c.to.x - c.x0) * e2; c.z = c.z0 + (c.to.z - c.z0) * e2;
        c.y = c.y0 + (c.to.y - c.y0) * e2 + Math.sin(Math.PI * u) * 1.4;
      } else if (c.float) {
        c.y = c.y0 + 1.1 * (1 - (1 - u) * (1 - u)); // eases out: quick start, slow drift at the top
      } else { c.vy -= 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; }
      if (k >= this.coins.instanceMatrix.count) continue;
      const s = (u < 0.15 ? u / 0.15 : u > 0.75 ? (1 - u) / 0.25 : 1) * 1.1;
      _q.setFromEuler(_e.set(0, c.age * c.spin, 0));
      _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(s, s, s));
      this.coins.setMatrixAt(k++, _m);
    }
    flush(this.coins, k, false);
    this.glints.update(dt, null);
  }
  dispose() {
    for (const im of [this.tiles, this.sparks, this.crowns, this.coins]) { if (im.parent) im.parent.remove(im); im.dispose(); }
    this.glints.dispose();
    this.tileMat.dispose(); this.sparkMat.dispose(); this.glintMat.dispose();
    this.list.length = 0; this.flying.length = 0;
  }
}
