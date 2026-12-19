/**
 * Stateless GPU particles: formula-driven pieces (rings, puffs, sparks, falling chips) written ONCE when an effect
 * starts and moved entirely by the vertex shader from the pool clock: no mesh, no material and no CPU work per piece
 * per frame. One pool = one draw call for every piece of its shape on screen, whatever made them.
 *
 *   spawnParticle(kind, shape, rec)   kind 'ring' | 'puff' | 'spark' | 'chip' | 'swirl' | 'streak'; shape: a key of SHAPES (the geometry
 *                                     and its material); rec: gpu-particles-rules.js packRecord fields, t0 relative to
 *                                     the pool clock (gpNow(); fx.js passes the delay of a ring)
 *   gpNow()                           the pool clock (s), advanced by updateGpuParticles(dt) (fx.js updateFx)
 *   gpBusy() / clearGpuParticles() / warmGpuParticles(group)
 *
 * The motion of each kind is in gpu-particles-rules.js (pure, tested; `particleAt` is the JS mirror of the GLSL
 * here). The GLSL hooks classic materials (kit.js toon, MeshBasic): the look of the old per-burst meshes is kept
 * (toon light, TAME, fog, flat shading). The WebGPU twin is engine/gpu/looks.js `gpuParticle` (program keys
 * 'gpu-particle-<kind>'): keep the two in step.
 *
 * Pools live on the current world's dynamicRoot (moved when the world changes) and are never freed (a handful).
 */
import * as THREE from 'three';
import { kit } from '../engine/kit.js';
import { getWorld } from './state.js';
import { KINDS, REC, Slots, packRecord, SPARK_G, CHIP_BOUNCES, CHIP_FLOOR, CHIP_BOUNCE } from './gpu-particles-rules.js';

/** Instances per pool. Past it the particle that ends first is cut short (never a new one refused). */
const CAP = { ring: 192, puff: 768, spark: 768, chip: 640, swirl: 640, streak: 640 };

/** The pool clock shared by every pool (s); rebased to 0 whenever nothing lives (float precision). */
const clock = { value: 0 };
/** The clock's own `{ value }` (a shader uniform: game/impact-pool.js). */
export const gpClock = clock;
/** Another pool on this clock (impact-pool.js): `{ busy(), rebase() }`, so the clock starts again only when it is idle too. */
const clockUsers = new Set();
export function addClockUser(u) { clockUsers.add(u); }

const f = n => n.toFixed(4);
const HEAD = `
attribute vec4 gpA; attribute vec4 gpB; attribute vec4 gpC; attribute vec4 gpD; attribute vec4 gpE;
uniform float uGpTime;
varying float vGpA;
#ifdef GP_GLOW
varying vec3 vGpGlow;
#endif
mat3 gpEuler( vec3 r ) { // three.js Euler 'XYZ'
	float a = cos( r.x ), b = sin( r.x ), c = cos( r.y ), d = sin( r.y ), e = cos( r.z ), f = sin( r.z );
	return mat3( c * e, a * f + b * e * d, b * f - a * e * d, - c * f, a * e - b * f * d, b * e + a * f * d, d, - b * c, a * c );
}
// the piece's own shape: a ring's inner edge (made at 0.5) moved to 1 − its width; a streak stretched along its y
vec3 gpShape( vec3 q ) {
#if GP_KIND == ${KINDS.ring}
	float rho = length( q.xz );
	return q * ( ( 1.0 - gpD.z * ( 1.0 - rho ) * 2.0 ) / max( rho, 1e-4 ) );
#elif GP_KIND == ${KINDS.streak}
	float su = ( uGpTime - gpA.w ) / gpB.w;
	float k = gpD.y / max( gpD.x, 1e-4 ) * ( gpE.z > 0.5 ? max( 0.3, 1.0 - su ) : 1.0 );
	return vec3( q.x, q.y * k, q.z );
#else
	return q;
#endif
}
// turn +y along d (a streak points the way it flies; engine/gpu/looks.js gpAlign)
mat3 gpAlign( vec3 d ) {
	float l = length( d );
	vec3 y = l < 1e-5 ? vec3( 0.0, 1.0, 0.0 ) : d / l; // a still piece stands up
	vec3 x = normalize( cross( abs( y.y ) < 0.99 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ), y ) );
	return mat3( x, y, cross( x, y ) );
}
float gpPop( float u ) { return max( 0.01, min( 1.0, u / 0.15 ) * ( u > 0.7 ? 1.0 - ( u - 0.7 ) / 0.3 : 1.0 ) ); }
void gpPose( out vec3 p, out mat3 R, out float s, out float al ) {
	float age = uGpTime - gpA.w, dur = gpB.w, u = age / dur;
	p = gpA.xyz; R = mat3( 1.0 ); s = 0.0; al = 0.0;
	if ( age < 0.0 || age >= dur ) return;
#if GP_KIND == ${KINDS.ring}
	s = gpD.x + ( gpD.y - gpD.x ) * ( 1.0 - ( 1.0 - u ) * ( 1.0 - u ) );
	al = gpC.a * ( 1.0 - u );
#elif GP_KIND == ${KINDS.puff}
	float slow = 1.0 - u, h = age - age * age / ( 2.0 * dur );
	p += vec3( gpB.x * h, gpB.y * age, gpB.z * h );
	R = gpEuler( vec3( gpD.w, gpE.x + gpD.z * age, 0.0 ) );
	s = gpD.x + ( gpD.y - gpD.x ) * ( 1.0 - slow * slow );
	al = gpC.a * pow( slow, 1.4 );
#elif GP_KIND == ${KINDS.spark}
	p += vec3( gpB.x * age, 0.0, gpB.z * age );
	p.y = max( gpE.y, gpA.y + gpB.y * age - ${f(SPARK_G / 2)} * age * age );
	R = gpEuler( vec3( gpD.z + gpD.y * age, gpD.w + gpD.y * age, 0.0 ) );
	s = gpD.x * max( 0.01, u > 0.7 ? 1.0 - ( u - 0.7 ) / 0.3 : 1.0 );
	al = gpC.a;
#elif GP_KIND == ${KINDS.swirl}
	float ang = gpE.x + gpD.w * age, rr = gpD.y + ( gpD.z - gpD.y ) * ( 1.0 - ( 1.0 - u ) * ( 1.0 - u ) );
	p += vec3( cos( ang ) * rr, gpB.y * age, sin( ang ) * rr );
	R = gpEuler( vec3( gpE.y * age, - ang, 0.0 ) );
	s = gpD.x * gpPop( u );
	al = gpC.a;
#elif GP_KIND == ${KINDS.streak}
	vec3 dir = gpB.xyz;
	if ( gpE.z > 0.5 ) {
		p += gpB.xyz * ( age - age * age / ( 2.0 * dur ) );
	} else {
		p += vec3( gpB.x * age, 0.0, gpB.z * age );
		p.y = max( gpE.y, gpA.y + gpB.y * age - 0.5 * gpE.x * age * age );
		dir.y -= gpE.x * age;
	}
	R = gpAlign( dir );
	s = gpD.x * gpPop( u );
	al = gpC.a;
#else
	float g = gpE.x, t = age, y = gpA.y, vy = gpB.y, side = 1.0, h = age, yy = gpA.y + gpB.y * age;
	if ( g > 0.0 ) {
		h = 0.0; yy = ${f(CHIP_FLOOR)};
		for ( int k = 0; k <= ${CHIP_BOUNCES}; k ++ ) {
			float hit = ( vy + sqrt( vy * vy + 2.0 * g * max( 0.0, y - ${f(CHIP_FLOOR)} ) ) ) / g;
			if ( t < hit ) { yy = max( ${f(CHIP_FLOOR)}, y + vy * t - 0.5 * g * t * t ); h += t * side; t = -1.0; break; }
			h += hit * side; t -= hit;
			vy = abs( vy - g * hit ) * ${f(CHIP_BOUNCE)}; y = ${f(CHIP_FLOOR)}; side *= 0.6;
		}
	}
	float sw = gpE.y != 0.0 ? gpE.y * ( cos( ( dur - age ) * 6.0 + gpE.z ) - cos( dur * 6.0 + gpE.z ) ) / 6.0 : 0.0;
	p = vec3( gpA.x + gpB.x * h + sw, yy, gpA.z + gpB.z * h );
	R = gpEuler( vec3( gpD.z + gpD.y * age, gpD.w + gpD.y * 0.7 * age, gpE.w ) );
	s = gpD.x * max( 0.001, u > 0.7 ? 1.0 - ( u - 0.7 ) / 0.3 : 1.0 );
	al = gpC.a;
#endif
}
`;

/** The shader hook of a pool's material (classic renderer). */
function hook(kind, glow) {
  return (sh) => {
    sh.uniforms.uGpTime = clock;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= gpC.rgb;')
      // toon: the normal turns with the piece (flat shading takes the faces' own anyway)
      .replace('#include <beginnormal_vertex>', '#define GP_POSED\n\tvec3 gpP; mat3 gpR; float gpS, gpAl;\n\tgpPose( gpP, gpR, gpS, gpAl );\n\tvec3 objectNormal = gpR * normal;')
      .replace('#include <begin_vertex>', `#ifndef GP_POSED
	vec3 gpP; mat3 gpR; float gpS, gpAl;
	gpPose( gpP, gpR, gpS, gpAl );
#endif
	vec3 transformed = gpR * ( gpShape( position ) * gpS ) + gpP;
	vGpA = gpAl;
#ifdef GP_GLOW
	vGpGlow = gpC.rgb * gpE.x;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGpA;\n#ifdef GP_GLOW\nvarying vec3 vGpGlow;\n#endif')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vGpA;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef GP_GLOW\n\ttotalEmissiveRadiance += vGpGlow;\n#endif');
  };
}

/** A pool's material: the classic look of its effect, white (the colour is the particle's), its hook named for the twin. */
function makeMat(kind, { basic = false, transparent = false, side = THREE.FrontSide, glow = false } = {}) {
  const props = { color: 0xffffff, vertexColors: true, side };
  if (transparent) Object.assign(props, { transparent: true, depthWrite: false });
  const m = basic ? new THREE.MeshBasicMaterial(props) : kit.toonMat(props);
  m.defines = Object.assign(m.defines || {}, { GP_KIND: KINDS[kind] }, glow ? { GP_GLOW: 1 } : {});
  m.onBeforeCompile = hook(kind, glow);
  const key = 'gpu-particle-' + kind + (glow ? '-glow' : '');
  m.customProgramCacheKey = () => key;
  return m;
}

/** The base geometry with a white `color` (the particle's colour multiplies it). */
function base(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
}
/** The rings: flat on the ground, made 0.5..1 (the shader moves the inner edge to 1 − the ring's width). */
const ringGeo = seg => base(new THREE.RingGeometry(0.5, 1, seg).rotateX(-Math.PI / 2));

/**
 * The shapes, each one pool: `kind`, its geometry and material. fx.js and spirit-summon.js keep their old looks:
 * ring (fx.js fxRing: 0.85..1, spirit-summon.js rings: their own widths; 40 segments, MeshBasic both sides), puff
 * (fxPuffs: icosahedron, toon see-through), spark / sparkGlow (fxSparks: 0.12 box, toon; the glow lights itself in
 * its colour) and chip (spirit-summon.js parts: unit box, MeshBasic).
 */
const SHAPES = {
  ring: { kind: 'ring', geo: () => ringGeo(40), mat: 'ring' },
  puff: { kind: 'puff', geo: () => base(new THREE.IcosahedronGeometry(1, 0)), mat: 'puff' },
  spark: { kind: 'spark', geo: () => base(new THREE.BoxGeometry(0.12, 0.12, 0.12)), mat: 'spark' },
  sparkGlow: { kind: 'spark', geo: () => base(new THREE.BoxGeometry(0.12, 0.12, 0.12)), mat: 'sparkGlow' },
  chip: { kind: 'chip', geo: () => base(new THREE.BoxGeometry(1, 1, 1)), mat: 'chip' },
  // skill-fx/vfx-play.js (the code-name effects): toon boxes going round a point, unlit boxes stretched along their flight
  swirl: { kind: 'swirl', geo: () => base(new THREE.BoxGeometry(1, 1, 1)), mat: 'swirl' },
  streak: { kind: 'streak', geo: () => base(new THREE.BoxGeometry(1, 1, 1)), mat: 'streak' },
};
/** The materials (one each, shared by the shapes naming it). */
const MATS = {
  ring: () => makeMat('ring', { basic: true, transparent: true, side: THREE.DoubleSide }),
  puff: () => makeMat('puff', { transparent: true }),
  spark: () => makeMat('spark'),
  sparkGlow: () => makeMat('spark', { glow: true }),
  chip: () => makeMat('chip', { basic: true }),
  swirl: () => makeMat('swirl'),
  streak: () => makeMat('streak', { basic: true }),
};

const pools = new Map(); // shape → { mesh, geo, buf, arr, slots, lo, hi }
const mats = new Map();
const matOf = k => { let m = mats.get(k); if (!m) { m = MATS[k](); mats.set(k, m); } return m; };

function makePool(shape) {
  const S = SHAPES[shape];
  const cap = CAP[S.kind];
  const src = S.geo();
  const geo = new THREE.InstancedBufferGeometry();
  for (const k of Object.keys(src.attributes)) geo.setAttribute(k, src.attributes[k]);
  const arr = new Float32Array(cap * REC);
  const buf = new THREE.InstancedInterleavedBuffer(arr, REC, 1);
  buf.setUsage(THREE.DynamicDrawUsage);
  ['gpA', 'gpB', 'gpC', 'gpD', 'gpE'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, matOf(S.mat));
  mesh.name = 'gpu-particles:' + shape;
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.visible = false;
  mesh.userData.fx = true;
  return { mesh, geo, buf, arr, slots: new Slots(cap), lo: Infinity, hi: -1 };
}

function pool(shape) {
  let p = pools.get(shape);
  if (!p) { p = makePool(shape); pools.set(shape, p); }
  const w = getWorld();
  if (w && w.dynamicRoot && p.mesh.parent !== w.dynamicRoot) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); w.dynamicRoot.add(p.mesh); }
  return p;
}

/**
 * One particle of `shape` (SHAPES): `rec` as packRecord takes it, `t0` relative to now (a delay; default 0).
 * Returns its slot (cutParticle), or -1 without a world.
 */
export function spawnParticle(shape, rec) {
  if (!getWorld()) return -1;
  const p = pool(shape);
  const t0 = clock.value + (rec.t0 || 0), dur = rec.dur || 1;
  const i = p.slots.take(clock.value, t0 + dur);
  rec.t0 = t0;
  packRecord(p.arr, i, rec);
  if (i < p.lo) p.lo = i;
  if (i > p.hi) p.hi = i;
  p.geo.instanceCount = Math.max(p.geo.instanceCount, p.slots.top);
  p.mesh.visible = true;
  return i;
}

/**
 * The particles' frame for a caller that runs its effects where fx.js updateFx may not run (a ceremony previewed off
 * line: main.ts steps only SpiritFx): it does updateGpuParticles' work only when updateFx has not run lately, once a
 * frame however many callers ask, so the clock never runs twice as fast.
 */
let lastFx = -Infinity, lastTick = -1;
function advance(dt) { clock.value += Math.max(0, dt || 0); }

/** Pieces drawn now per pool (the labs' counter: skill-fx/vfx-play.js vfxStats). */
export function gpStats() {
  const out = {};
  for (const [shape, p] of pools) out[shape] = p.geo.instanceCount;
  return out;
}

/** Anything still to draw (fx.js fxBusy). */
export function gpBusy() {
  for (const p of pools.values()) if (p.slots.busy(clock.value)) return true;
  return false;
}

/** Once a frame (fx.js updateFx): the clock moves on; the records written since last frame go up in one range. */
export function updateGpuParticles(dt) {
  lastFx = performance.now();
  // (a ceremony's gpTick already ran this frame, before updateFx took over: no second step)
  if (lastTick >= 0 && document.timeline && document.timeline.currentTime === lastTick) { lastTick = -1; return; }
  frame(dt);
}
function frame(dt) {
  advance(dt);
  let any = false;
  for (const p of pools.values()) {
    if (p.hi >= 0) {
      p.buf.clearUpdateRanges();
      p.buf.addUpdateRange(p.lo * REC, (p.hi - p.lo + 1) * REC);
      p.buf.needsUpdate = true;
      p.lo = Infinity; p.hi = -1;
    }
    const n = p.slots.settle(clock.value);
    p.geo.instanceCount = n;
    p.mesh.visible = n > 0;
    if (p.slots.busy(clock.value)) any = true;
  }
  // nothing lives: start the clock again from 0 (a float clock running for hours loses its milliseconds)
  if (!any && clock.value > 600) {
    for (const u of clockUsers) if (u.busy()) return;
    clock.value = 0;
    for (const p of pools.values()) p.slots.clear();
    for (const u of clockUsers) u.rebase();
  }
}

/** Leaving the room: every particle goes (the pools stay). */
export function clearGpuParticles() {
  for (const p of pools.values()) { p.slots.clear(); p.geo.instanceCount = 0; p.mesh.visible = false; p.lo = Infinity; p.hi = -1; }
}

/**
 * Meshes standing for every pool's material, to compile them before the first effect shows (fx.js warmFx,
 * fx-warm.js): the caller adds them to the scene, compiles and removes them (they share the pools' geometry and
 * material: nothing to free).
 */
export function gpuParticleWarmers() {
  const out = [];
  for (const shape of Object.keys(SHAPES)) {
    const p = pool(shape);
    const m = new THREE.Mesh(p.geo, p.mesh.material);
    m.frustumCulled = false;
    out.push(m);
  }
  return out;
}
