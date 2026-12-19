/**
 * Every blow of fx.js fxImpact in ONE mesh: each blow's pieces (the three splash layers, the shards, the chips; built
 * once by fx.js, their facet tones baked in vertex colours as before) are copied into a shared vertex pool with what
 * moves them, and the vertex shader plays the whole burst from the particle clock (gpu-particles.js gpNow): pop,
 * hold, break, shards and chips flying out, facing the camera, 1.5 m nearer it. One draw call for all the blows on
 * screen, no mesh, material or GPU buffer made per blow, nothing stepped per frame (a blow riding a model only has its
 * place rewritten).
 *
 *   addImpact({ at, size, rate, still, parts })   parts: [{ geo, kind: 0 body | 1 shard | 2 chip, p: [4], q: [4], s (× its size) }]
 *       body  p = [0, ox, oy, oz] (the layer's offset), shrinks by the core scale
 *       shard p = [1, angle, from, far], q = [late, spin]
 *       chip  p = [2, angle, far, spin], q = [size]
 *   moveImpact(h, at) / impactBusy() / updateImpacts() / clearImpacts() / impactWarmer()
 *
 * The motion is fx.js poseImpact's (IMPACT_SEC, POP_SEC, BREAK_SEC, TO_CAMERA_M); the GLSL is here and its WebGPU twin
 * is engine/gpu/shader-looks.js `impactPool`: keep the three in step.
 */
import * as THREE from 'three';
import { getWorld } from './state.js';
import { gpClock, addClockUser } from './gpu-particles.js';

export const IMPACT_SEC = 0.38, POP_SEC = 0.05, BREAK_SEC = 0.13, TO_CAMERA_M = 1.5;
/** Vertices in the pool (~1 200 a blow: 16 and more blows at once). */
const CAP = 24576;
/** Floats per vertex: position 3, colour 3, aBlow 4 (place, start), aSet 4 (size, rate, still), aPart 4, aPart2 4. */
const STRIDE = 22;

const f = n => n.toFixed(4);
const VS = `
attribute vec3 color; attribute vec4 aBlow; attribute vec4 aSet; attribute vec4 aPart; attribute vec4 aPart2;
uniform float uGpTime;
varying vec3 vColor;
mat3 rotXY( float a ) { // Euler XYZ (a, a, 0)
	float c = cos( a ), s = sin( a );
	return mat3( c, s * s, - c * s, 0.0, c, s, s, - s * c, c * c );
}
void main() {
	vColor = color;
	float t = ( uGpTime - aBlow.w ) * aSet.y;
	gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
	if ( t < 0.0 || t >= ${f(IMPACT_SEC)} ) return;
	float pop = t < ${f(POP_SEC)} ? 0.45 + 0.65 * ( t / ${f(POP_SEC)} ) : max( 1.0, 1.1 - ( t - ${f(POP_SEC)} ) * 2.5 );
	float b = max( 0.0, ( t - ${f(BREAK_SEC)} ) / ${f(IMPACT_SEC - BREAK_SEC)} );
	bool still = aSet.z > 0.5;
	vec3 p;
	if ( aPart.x < 0.5 ) {
		float core = max( 0.001, 1.0 - b * ( still ? 1.0 : 2.6 ) );
		if ( core <= 0.001 ) return;
		p = aPart.yzw + position * core;
	} else if ( aPart.x < 1.5 ) {
		if ( b <= 0.0 || still ) return;
		float k = max( 0.0, ( b - aPart2.x ) / ( 1.0 - aPart2.x ) ), o = 1.0 - ( 1.0 - k ) * ( 1.0 - k );
		float r = aPart.z + aPart.w * o, a = aPart.y + aPart2.y * o, c = cos( a ), s = sin( a );
		vec3 q = position * max( 0.001, 1.0 - k * k );
		p = vec3( cos( aPart.y ) * r, sin( aPart.y ) * r, 0.0 ) + vec3( c * q.x - s * q.y, s * q.x + c * q.y, q.z );
	} else {
		if ( b <= 0.0 ) return;
		float r = 0.3 + aPart.z * ( 1.0 - ( 1.0 - b ) * ( 1.0 - b ) );
		p = vec3( cos( aPart.y ) * r, sin( aPart.y ) * r - 0.3 * b * b, 0.1 ) + rotXY( t * aPart.w ) * ( position * max( 0.001, aPart2.x * ( 1.0 - b * b ) ) );
	}
	vec4 mv = viewMatrix * vec4( aBlow.xyz, 1.0 );
	mv.xyz += p * aSet.x * pop + vec3( 0.0, 0.0, ${f(TO_CAMERA_M)} );
	gl_Position = projectionMatrix * mv;
}`;
const FS = `varying vec3 vColor;\nvoid main() { gl_FragColor = vec4( vColor, 1.0 ); }`;

let mesh = null, arr = null, buf = null, head = 0, lo = Infinity, hi = -1;
const live = []; // { start, count, end, follow, off }

function ensure() {
  const w = getWorld();
  if (!w || !w.dynamicRoot) return null;
  if (!mesh) {
    arr = new Float32Array(CAP * STRIDE);
    buf = new THREE.InterleavedBuffer(arr, STRIDE);
    buf.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry();
    [['position', 3, 0], ['color', 3, 3], ['aBlow', 4, 6], ['aSet', 4, 10], ['aPart', 4, 14], ['aPart2', 4, 18]]
      .forEach(([n, size, off]) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, size, off)));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uGpTime: gpClock }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
      userData: { nodeLook: 'impactPool' }, // its WebGPU twin: engine/gpu/shader-looks.js
    });
    mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'fx-impacts';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.fx = true;
  }
  if (mesh.parent !== w.dynamicRoot) { if (mesh.parent) mesh.parent.remove(mesh); w.dynamicRoot.add(mesh); }
  return mesh;
}

/** One blow: its pieces copied into the pool. Returns its handle (for moveImpact), or null. */
export function addImpact({ at, size, rate, still, parts, follow = null }) {
  if (!ensure()) return null;
  let n = 0;
  for (const p of parts) n += p.geo.attributes.position.count;
  if (n > CAP) return null;
  const now = gpClock.value;
  for (let i = live.length - 1; i >= 0; i--) if (live[i].end <= now) live.splice(i, 1);
  if (!live.length) head = 0;
  if (head + n > CAP) head = 0; // wrap: the oldest blows (long over by now) give their place
  const start = head;
  // a live blow overwritten by the wrap is over
  for (let i = live.length - 1; i >= 0; i--) { const b = live[i]; if (b.start < start + n && b.start + b.count > start) live.splice(i, 1); }
  let o = start * STRIDE;
  for (const p of parts) {
    const P = p.geo.attributes.position, C = p.geo.attributes.color, k = p.s || 1; // s: a shared piece's size (fx.js shards)
    for (let v = 0; v < P.count; v++, o += STRIDE) {
      arr[o] = P.getX(v) * k; arr[o + 1] = P.getY(v) * k; arr[o + 2] = P.getZ(v) * k;
      arr[o + 3] = C.getX(v); arr[o + 4] = C.getY(v); arr[o + 5] = C.getZ(v);
      arr[o + 6] = at.x; arr[o + 7] = at.y; arr[o + 8] = at.z; arr[o + 9] = now;
      arr[o + 10] = size; arr[o + 11] = rate; arr[o + 12] = still ? 1 : 0; arr[o + 13] = 0;
      arr[o + 14] = p.p[0]; arr[o + 15] = p.p[1]; arr[o + 16] = p.p[2]; arr[o + 17] = p.p[3];
      arr[o + 18] = p.q[0] || 0; arr[o + 19] = p.q[1] || 0; arr[o + 20] = 0; arr[o + 21] = 0;
    }
  }
  head = start + n;
  mark(start, n);
  const h = { start, count: n, end: now + IMPACT_SEC / rate, follow, off: follow ? at.clone().sub(follow.position) : null };
  live.push(h);
  mesh.visible = true;
  return h;
}
function mark(start, n) {
  if (start < lo) lo = start;
  if (start + n - 1 > hi) hi = start + n - 1;
}

/** Where a blow riding a model is now (its place written again). */
function place(h, x, y, z) {
  for (let v = 0, o = h.start * STRIDE + 6; v < h.count; v++, o += STRIDE) { arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; }
  mark(h.start, h.count);
}

export function impactBusy() { const now = gpClock.value; for (const b of live) if (b.end > now) return true; return false; }

/** Once a frame (fx.js updateFx, after the clock moved): blows riding a model follow it, the range drawn shrinks. */
export function updateImpacts() {
  if (!mesh) return;
  const now = gpClock.value;
  let top = 0;
  for (let i = live.length - 1; i >= 0; i--) {
    const b = live[i];
    if (b.end <= now) { live.splice(i, 1); continue; }
    if (b.follow && b.follow.parent) place(b, b.follow.position.x + b.off.x, b.follow.position.y + b.off.y, b.follow.position.z + b.off.z);
    top = Math.max(top, b.start + b.count);
  }
  if (hi >= 0) {
    buf.clearUpdateRanges(); buf.addUpdateRange(lo * STRIDE, (hi - lo + 1) * STRIDE); buf.needsUpdate = true;
    lo = Infinity; hi = -1;
  }
  mesh.geometry.setDrawRange(0, top);
  mesh.visible = top > 0;
}

/** Leaving the room: every blow goes. */
export function clearImpacts() {
  live.length = 0; head = 0; lo = Infinity; hi = -1;
  if (mesh) { mesh.geometry.setDrawRange(0, 0); mesh.visible = false; }
}

addClockUser({ busy: impactBusy, rebase: clearImpacts });

/** The pool's mesh (fx-warm.js compiles its shader at world load). */
export function impactWarmer() { return ensure(); }
