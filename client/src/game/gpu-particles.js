/**
 * Stateless GPU particles: formula-driven pieces (rings, puffs, sparks, falling chips) written ONCE when an effect
 * starts and moved entirely by the vertex shader from the pool clock: no mesh, no material and no CPU work per piece
 * per frame. One pool = one draw call for every piece of its shape on screen, whatever made them.
 *
 *   spawnParticle(kind, shape, rec)   kind 'ring' | 'puff' | 'spark' | 'chip' | 'swirl' | 'streak' | 'stake'; shape: a key of SHAPES (the geometry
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
const CAP = { ring: 192, puff: 768, spark: 768, chip: 640, swirl: 640, streak: 896, stake: 160 };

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
// turn +y along d (a streak points the way it flies; engine/gpu/looks.js gpAlign)
mat3 gpAlign( vec3 d ) {
	float l = length( d );
	vec3 y = l < 1e-5 ? vec3( 0.0, 1.0, 0.0 ) : d / l; // a still piece stands up
	vec3 x = normalize( cross( abs( y.y ) < 0.99 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ), y ) );
	return mat3( x, y, cross( x, y ) );
}
float gpPop( float u ) { return max( 0.01, min( 1.0, u / 0.15 ) * ( u > 0.7 ? 1.0 - ( u - 0.7 ) / 0.3 : 1.0 ) ); }
// a stake's turn: yaw about y, then tilt about its own x
mat3 gpYawTilt( float y, float t ) {
	float cy = cos( y ), sy = sin( y ), ct = cos( t ), st = sin( t );
	return mat3( cy, 0.0, - sy, 0.0, 1.0, 0.0, sy, 0.0, cy ) * mat3( 1.0, 0.0, 0.0, 0.0, ct, st, 0.0, - st, ct );
}
// the piece's own shape at size s: a ring's inner edge (made at 0.5) moved to 1 − its width; a streak s wide and as
// long as its mode says; a stake stretched along its height
vec3 gpShape( vec3 q, float s ) {
#if GP_KIND == ${KINDS.ring}
	float rho = length( q.xz );
	return q * ( ( 1.0 - gpD.z * ( 1.0 - rho ) * 2.0 ) / max( rho, 1e-4 ) ) * s;
#elif GP_KIND == ${KINDS.streak}
	float su = ( uGpTime - gpA.w ) / gpB.w, L = gpD.y;
	if ( gpE.z > 1.5 && gpE.z < 2.5 ) L = length( gpB.xyz ) * min( 1.0, su / 0.12 );
	else if ( gpE.z > 0.5 && gpE.z < 1.5 ) L = gpD.y * max( 0.3, 1.0 - su );
	else L = gpD.y * gpPop( su );
	return vec3( q.x * s, q.y * L, q.z * s );
#elif GP_KIND == ${KINDS.stake}
	return vec3( q.x, q.y * gpD.y, q.z ) * s;
#else
	return q * s;
#endif
}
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
	s = gpD.x * gpPop( u );
	if ( gpE.z > 2.5 ) { // weaving round its line
		vec3 side = normalize( vec3( - gpB.z, 0.0, gpB.x ) + vec3( 1e-5, 0.0, 0.0 ) );
		float ph = gpD.w * age + gpE.w;
		p += gpB.xyz * age + side * sin( ph ) * gpD.z + vec3( 0.0, cos( ph ) * gpD.z * 0.6, 0.0 );
		dir = gpB.xyz + side * ( cos( ph ) * gpD.z * gpD.w ) - vec3( 0.0, sin( ph ) * gpD.z * 0.6 * gpD.w, 0.0 );
	} else if ( gpE.z > 1.5 ) { // a still segment A → A + B, growing in, flickering
		p += gpB.xyz * 0.5 * min( 1.0, u / 0.12 );
		s = gpD.x * max( 0.01, u > 0.7 ? 1.0 - ( u - 0.7 ) / 0.3 : 1.0 ) * ( gpE.w > 0.0 ? 0.35 + 0.65 * step( fract( age * gpE.w ), 0.5 ) : 1.0 );
	} else if ( gpE.z > 0.5 ) {
		p += gpB.xyz * ( age - age * age / ( 2.0 * dur ) );
	} else {
		p += vec3( gpB.x * age, 0.0, gpB.z * age );
		p.y = max( gpE.y, gpA.y + gpB.y * age - 0.5 * gpE.x * age * age );
		dir.y -= gpE.x * age;
	}
	R = gpAlign( dir );
	al = gpC.a;
#elif GP_KIND == ${KINDS.stake}
	float k = clamp( u / max( gpE.x, 1e-3 ), 0.0, 1.0 ), m = k - 1.0;
	float e = gpB.y > 0.0 ? k * k : 1.0 + 2.70158 * m * m * m + 1.70158 * m * m;
	p.y += gpB.y * ( 1.0 - e );
	R = gpYawTilt( gpB.x + gpB.z * age, gpD.z + ( gpD.w - gpD.z ) * ( 1.0 - ( 1.0 - k ) * ( 1.0 - k ) ) );
	s = gpD.x * ( u > gpE.y ? max( 0.001, 1.0 - ( u - gpE.y ) / max( 1.0 - gpE.y, 1e-3 ) ) : 1.0 );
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
	vec3 transformed = gpR * gpShape( position, gpS ) + gpP;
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
/**
 * Parts [geometry, tone] into one non-indexed geometry whose white `color` carries each part's tone (the particle's
 * colour multiplies it): a stake's blade lighter than its hilt.
 */
function parts(list) {
  const pos = [], col = [];
  for (const [geo, tone] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      const t = typeof tone === 'function' ? tone(P.getX(i), P.getY(i), P.getZ(i)) : tone;
      col.push(t, t, t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/**
 * The stakes' shapes (skill-fx/vfx-play.js signature skills), unit size, base at the origin, standing up +y: a sword
 * point down (it falls and sticks: its point 0.25 under the origin), a five-sided spike, a long crystal, a block
 * pillar, a petal (a thin diamond). Low-poly, flat toon like the rest of the game.
 */
const STAKE_GEO = {
  blade: () => parts([
    [new THREE.ConeGeometry(0.1, 1.05, 4).rotateX(Math.PI).scale(1, 1, 0.35).translate(0, 0.27, 0), 1],
    [new THREE.BoxGeometry(0.34, 0.06, 0.09).translate(0, 0.82, 0), 0.72],
    [new THREE.BoxGeometry(0.07, 0.24, 0.07).translate(0, 0.97, 0), 0.55],
    [new THREE.BoxGeometry(0.11, 0.08, 0.11).translate(0, 1.11, 0), 0.72],
  ]),
  spike: () => parts([[new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0), (x, y) => 0.78 + 0.3 * y]]),
  crystal: () => parts([[new THREE.OctahedronGeometry(0.5, 0).scale(0.55, 1.6, 0.55).translate(0, 0.8, 0), (x, y, z) => (x + z > 0 ? 1.05 : 0.82)]]),
  pillar: () => parts([[new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), (x, y) => (y > 0.99 ? 1.08 : 0.86)]]),
  petal: () => parts([[new THREE.OctahedronGeometry(0.5, 0).scale(0.5, 1, 0.14).translate(0, 0.5, 0), (x, y, z) => (z > 0 ? 1 : 0.8)]]),
};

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
  // the signature skills' standing shapes (one pool, one draw call each; one shared material)
  blade: { kind: 'stake', geo: STAKE_GEO.blade, mat: 'stake' },
  spike: { kind: 'stake', geo: STAKE_GEO.spike, mat: 'stake' },
  crystal: { kind: 'stake', geo: STAKE_GEO.crystal, mat: 'stake' },
  pillar: { kind: 'stake', geo: STAKE_GEO.pillar, mat: 'stake' },
  petal: { kind: 'stake', geo: STAKE_GEO.petal, mat: 'stake' },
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
  stake: () => makeMat('stake'),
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
 * spawnParticle with the record's numbers given one by one (A, B, C, D, E as gpu-particles-rules.js packs them; t0
 * relative to now), written straight into the pool: no object per particle (skill-fx/vfx-play.js starts hundreds a
 * second in a crowded fight). Returns the slot, or -1 without a world.
 */
export function putParticle(shape, x, y, z, t0, vx, vy, vz, dur, r, g, b, a, d0, d1, d2, d3, e0, e1, e2, e3) {
  if (!getWorld()) return -1;
  const p = pool(shape), T0 = clock.value + (t0 || 0);
  const i = p.slots.take(clock.value, T0 + dur), A = p.arr, o = i * REC;
  A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = T0;
  A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = dur;
  A[o + 8] = r; A[o + 9] = g; A[o + 10] = b; A[o + 11] = a;
  A[o + 12] = d0; A[o + 13] = d1; A[o + 14] = d2; A[o + 15] = d3;
  A[o + 16] = e0; A[o + 17] = e1; A[o + 18] = e2; A[o + 19] = e3;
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
