/**
 * Other players at night. The player you control is lit by a real light (ambience.js lantern); every
 * other player (on foot or on a mount) must look just as bright, and so must the ground round them,
 * without a second PointLight. Both are the lantern's own light worked out again as if it hung over
 * that player, keeping the brightest of all of them: passing each other never doubles the light.
 *   - lanternCopy(material) / origin(copy): a copy lit by the lamps (shared per source) and back;
 *   - lanternModel(root): a whole model in them (mounts and pups from birth, mounts.js animalModel);
 *   - playerLamps: the lamps of this frame, set by ambience.js; none = no extra light;
 *   - the ground: one disc per lamp that multiplies what is drawn there (a lit ground keeps its
 *     colour: an added glow washes it out); where discs meet, only the nearest lamp draws, the level being a smooth maximum of all the lamps (a plain nearest-lamp level showed the cells' creases as moving polygons on a crowded floor);
 *   - cloneLit: a clone of any material that keeps its shader hooks.
 */
import * as THREE from 'three';

const MAX_LAMPS = 16; // players near enough to be on screen; the rest only glow in their own colour
// One array for every copy: xyz in the world, w = 1 for a lamp in use
const lamps = { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) };

const origins = new WeakMap(); // any night copy → the material it was made from
export const setOrigin = (copy, src) => { origins.set(copy, src); return copy; };
export const origin = m => origins.get(m) || m;

const VERT_PARS = `
uniform vec4 playerLamps[${MAX_LAMPS}];
varying vec4 vPlayerLamp;
void main() {`;
// The lamp nearest to this part of the model (the same for all its vertices), in view space; `at`: the model's place
const vert = at => `#include <begin_vertex>
	vPlayerLamp = vec4(0.0);
	float lampBest = 1.0e9;
	for (int i = 0; i < ${MAX_LAMPS}; i++) {
		if (playerLamps[i].w < 0.5) break;
		vec3 lampTo = playerLamps[i].xyz - ${at};
		float lampD = dot(lampTo, lampTo);
		if (lampD < lampBest) { lampBest = lampD; vPlayerLamp = vec4((viewMatrix * vec4(playerLamps[i].xyz, 1.0)).xyz, 1.0); }
	}`;
// The lantern is the only PointLight: the same light at the rider's lamp, less what it already gives
const FRAG = `#include <lights_fragment_begin>
	#if NUM_POINT_LIGHTS > 0
	if (vPlayerLamp.w > 0.5) {
		PointLight lampLight = pointLights[0];
		IncidentLight lampIn;
		ReflectedLight lampReal = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
		ReflectedLight lampOwn = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
		getPointLightInfo(lampLight, geometryPosition, lampIn);
		RE_Direct(lampIn, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, lampReal);
		lampLight.position = vPlayerLamp.xyz;
		getPointLightInfo(lampLight, geometryPosition, lampIn);
		RE_Direct(lampIn, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, lampOwn);
		reflectedLight.directDiffuse += max(vec3(0.0), lampOwn.directDiffuse - lampReal.directDiffuse);
	}
	#endif`;

/**
 * The lamps' light on a toon shader. `at`: GLSL of the model's place in the world (one object: its matrix; the
 * batched crowd, crowd-instanced.js: each vertex's own player).
 */
export function lanternHook(shader, at = 'modelMatrix[3].xyz') {
  shader.uniforms.playerLamps = lamps;
  shader.vertexShader = shader.vertexShader.replace('void main() {', VERT_PARS).replace('#include <begin_vertex>', vert(at));
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec4 vPlayerLamp;\nvoid main() {').replace('#include <lights_fragment_begin>', FRAG);
}
const compile = shader => lanternHook(shader);
const cacheKey = () => 'playerLantern';

const copies = new Map();
function lanternCopy(m) {
  const src = origin(m);
  if (!src || !src.isMeshToonMaterial) return src;
  let c = copies.get(src);
  if (!c) {
    c = setOrigin(src.clone(), src);
    // A material's own look that must survive the night (the Xa Xỉ metal, the metal hair shine: flair/luxe-metal.js)
    const own = src.userData.luxeHook;
    c.onBeforeCompile = own ? s => { own(s); compile(s); } : compile;
    c.customProgramCacheKey = own ? () => 'playerLantern|' + src.customProgramCacheKey() : cacheKey;
    copies.set(src, c);
  }
  return c;
}

export function lanternModel(root) {
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(lanternCopy) : lanternCopy(o.material);
  });
}

/* ── The ground ───────────────────────────────────────────────── */
export const LIFT = 0.18; // above the paving stones (ambience.js POOL_LIFT)
export const groundUniforms = { // also the lantern's numbers for the WebGPU twin of the lamp light (engine/gpu/looks.js)
  playerLamps: lamps,
  lantern: { value: new THREE.Vector3() },      // the real light
  lampColor: { value: new THREE.Color() },      // × intensity
  lampReach: { value: new THREE.Vector2(8, 1) }, // distance, decay
  ambient: { value: new THREE.Color() },        // the light on flat ground without any lamp
};
// A point light on flat ground (three.js punctual falloff); the toon ramp is at its top step all
// the way to the light's reach, the lamp being this high
const GROUND_VERT = `
varying vec3 vAt;
varying vec2 vMid;
void main() {
	vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0);
	vAt = at.xyz;
	vMid = instanceMatrix[3].xz;
	gl_Position = projectionMatrix * viewMatrix * at;
}`;
const GROUND_FRAG = `
uniform vec4 playerLamps[${MAX_LAMPS}];
uniform vec3 lantern, lampColor, ambient;
uniform vec2 lampReach;
varying vec3 vAt;
varying vec2 vMid;
float fall(vec3 l) { return pow(clamp(1.0 - distance(l, vAt - vec3(0.0, ${LIFT}, 0.0)) / lampReach.x, 0.0, 1.0), lampReach.y); }
void main() {
	float best = 1.0e9, sum6 = 0.0;
	vec3 lampAt = vec3(0.0);
	for (int i = 0; i < ${MAX_LAMPS}; i++) {
		if (playerLamps[i].w < 0.5) break;
		float d = distance(playerLamps[i].xyz, vAt);
		if (d < best) { best = d; lampAt = playerLamps[i].xyz; }
		float f2 = fall(playerLamps[i].xyz); f2 *= f2; sum6 += f2 * f2 * f2;
	}
	if (distance(lampAt.xz, vMid) > 0.02) discard; // another lamp's ground: its disc draws it
	float real = fall(lantern);
	vec3 gain = lampColor * max(0.0, pow(sum6, 1.0 / 6.0) - real) / (ambient + lampColor * real);
	gl_FragColor = vec4(min(gain, vec3(1.0)), 1.0);
}`;
let ground = null;
function groundMesh() {
  if (ground) return ground;
  const mat = new THREE.ShaderMaterial({
    uniforms: groundUniforms, vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
    userData: { nodeLook: 'lampGround' }, // its WebGPU twin: engine/gpu/shader-looks.js
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    // what is there × (1 + gain); the canvas' own alpha stays
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  ground = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, MAX_LAMPS);
  ground.renderOrder = 1;
  ground.frustumCulled = false;
  ground.visible = false;
  return ground;
}

const list = []; // { x, y, z, groundY, d2 }
const free = [];
const _m = new THREE.Matrix4();
/** This frame's lamps: begin, add each, end (the MAX_LAMPS nearest to the camera's target are kept). */
export const playerLamps = {
  max: MAX_LAMPS,
  begin() { while (list.length) free.push(list.pop()); },
  /** A lamp at (x, y, z) over the ground at groundY; d2 = how far off (squared) it is from the target. */
  add(x, y, z, groundY, d2) {
    for (const l of list) if (Math.abs(l.x - x) < 0.05 && Math.abs(l.z - z) < 0.05) return; // one over both
    const l = free.pop() || {};
    l.x = x; l.y = y; l.z = z; l.groundY = groundY; l.d2 = d2;
    list.push(l);
  },
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PointLight} [real] the lantern; without it nothing is lit
   * @param {THREE.Color} [ambient] the light on flat ground without a lamp
   */
  end(scene, real, ambient) {
    if (list.length > MAX_LAMPS) list.sort((a, b) => a.d2 - b.d2);
    const n = real && real.intensity > 0 ? Math.min(MAX_LAMPS, list.length) : 0;
    for (let i = 0; i < n; i++) lamps.value[i].set(list[i].x, list[i].y, list[i].z, 1);
    if (n < MAX_LAMPS) lamps.value[n].w = 0;
    if (!n) { if (ground) ground.visible = false; return; }
    const g = groundMesh(), U = groundUniforms;
    if (g.parent !== scene) scene.add(g);
    g.visible = true;
    U.lantern.value.copy(real.position);
    U.lampColor.value.copy(real.color).multiplyScalar(real.intensity);
    U.lampReach.value.set(real.distance, real.decay);
    U.ambient.value.copy(ambient);
    for (let i = 0; i < n; i++) {
      const l = list[i], h = l.y - l.groundY, r = Math.sqrt(Math.max(0.01, real.distance * real.distance - h * h));
      g.setMatrixAt(i, _m.makeScale(r, 1, r).setPosition(l.x, l.groundY + LIFT, l.z));
    }
    g.count = n;
    g.instanceMatrix.needsUpdate = true;
  },
};

/** Fallen mounts (mounts.js dropMount) keep the lamp that hung over their rider until they are gone. */
export const fallenMounts = new Set();
