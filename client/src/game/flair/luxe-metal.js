/**
 * Precious metal and gems for the "Xa Xỉ" tier (luxe-looks.js, the outfit pieces with `gate`, the luxe hair
 * colours): toon shading, no PBR. A toon material with the colours in the vertices, patched so that
 *
 *   - the facets pick up a stepped "studio" reflection by the way they face the camera: a bright sky band on
 *     top, a dark horizon band, a warm floor below (the chrome line that makes a toy read as metal), and a
 *     hard glint on the faces turned to the key light;
 *   - the grazing faces darken towards the part's deep tone (a dark edge, not a glowing one);
 *   - a thin band of light travels up over the part every few seconds (the shine sweep);
 *   - at night it keeps a warm light of its own, so it still reads by the lantern.
 *
 * The colour of a part says its metal: PALETTE tones (gold, platinum, emerald, ruby, sapphire, diamond) are
 * picked darker than the colour seen, because daylight lights a face ~1.6× (kit.js TAME); a bright lemon
 * `0xffd23f` would clip to a flat yellow. Shapes are built like any toy (B / add(G.*) into a group) and merged
 * once (`luxeGeo`), one draw call per part. `LUXE_U` holds the clock and the night: ambience.js sets them once
 * a frame (the bag preview its own clock). The hooks survive the night copies (player-light.js lanternCopy
 * keeps a material's own hooks); the material has an emissive, so ambience.js litCopy leaves it alone.
 * The pixel skin (person-skin.js) reuses `LUXE_SKIN_GLSL` for the metal hair colours.
 */
import * as THREE from 'three';
import { kit, mergeParts } from '../../engine/kit.js';

/** One clock and one night for every luxe material (ambience.js and the bag preview set them). */
export const LUXE_U = { uLuxTime: { value: 0 }, uLuxNight: { value: 0 } };
/** Set the clock (seconds) and the night (0..1) once a frame. */
export function tickLuxe(t, night) { LUXE_U.uLuxTime.value = t; if (night !== undefined) LUXE_U.uLuxNight.value = night; }

/**
 * The tones of each precious material: hi (raised parts, top edges), mid (the body), lo (recesses), deep
 * (rims, grooves). Darker than they look: the reflection and the sun lift them.
 */
export const PALETTE = {
  gold: { hi: 0xf2c84a, mid: 0xd8a428, lo: 0xb07a18, deep: 0x704610 },
  rose: { hi: 0xf2a070, mid: 0xd47a4c, lo: 0xa85536, deep: 0x6a2e1c },
  plat: { hi: 0xd6e0e8, mid: 0xaab6c2, lo: 0x7a8794, deep: 0x4a5562 },
  emerald: { hi: 0x3fd48a, mid: 0x14a05c, lo: 0x0a7a44, deep: 0x05482a },
  ruby: { hi: 0xf04a5e, mid: 0xc8203a, lo: 0x961028, deep: 0x5a0818 },
  sapphire: { hi: 0x5a9cf0, mid: 0x2a64c8, lo: 0x1a4296, deep: 0x0c2258 },
  diamond: { hi: 0xe8f8ff, mid: 0xb4dcf0, lo: 0x86b8d8, deep: 0x5a86a8 },
  pearl: { hi: 0xf6efe4, mid: 0xe0d4c0, lo: 0xbcae96, deep: 0x8a7c66 },
};

/* ── The shader ───────────────────────────────────────────────── */
const VERT_PARS = `varying vec3 vLuxRel;
void main() {`;
const VERT = `#include <project_vertex>
	vec4 luxP = vec4( transformed, 1.0 ), luxO = vec4( 0.0, 0.0, 0.0, 1.0 );
	#ifdef USE_INSTANCING
	luxP = instanceMatrix * luxP; luxO = instanceMatrix * luxO;
	#endif
	vLuxRel = ( modelMatrix * luxP ).xyz - ( modelMatrix * luxO ).xyz;
	#ifdef USE_SKINNING
	vLuxRel = mat3( modelMatrix * bindMatrixInverse * boneMatX ) * position; // a rigid skin (rigid-skin.js): the part's own frame, as unskinned
	#endif`;
const FRAG_PARS = `uniform float uLuxTime;
uniform float uLuxNight;
uniform float uLuxSweep;
uniform float uLuxPhase;
varying vec3 vLuxRel;
void main() {`;
/**
 * The facet's reflection, a stepped studio: view-space normal n, albedo a. Returns the light it adds.
 * Bands by n.y (up on screen): sky 1.25, upper wall 0.95, the dark horizon 0.38, the warm floor 0.7.
 */
const FRAG_OUT = `
	vec3 luxN = normal;
	vec3 luxA = vColor.rgb;
	float luxUp = luxN.y;
	float luxEnv = luxUp > 0.6 ? 1.3 : luxUp > 0.18 ? 0.95 : luxUp > -0.22 ? 0.36 : 0.66;
	float luxFace = abs( luxN.z );
	luxEnv *= mix( 0.55, 1.0, smoothstep( 0.12, 0.5, luxFace ) );
	vec3 luxRefl = luxA * luxEnv;
	vec3 luxOut = outgoingLight * mix( 0.5, 0.35, uLuxNight ) + luxRefl * mix( 0.62, 0.55, uLuxNight ) + luxA * uLuxNight * 0.12;
	// over-bright: scaled down whole, keeping the hue (a lit gold face stays gold instead of clipping to lemon)
	luxOut /= max( 1.0, max( luxOut.r, max( luxOut.g, luxOut.b ) ) );
	// the faces turned to the key light: a pale glint; the shine band sweeping up the part
	float luxKey = dot( luxN, normalize( vec3( -0.42, 0.62, 0.66 ) ) );
	luxOut += step( 0.9, luxKey ) * mix( luxA, vec3( 1.0, 0.97, 0.9 ), 0.5 ) * 0.22;
	float luxP = vLuxRel.y + ( vLuxRel.x + vLuxRel.z ) * 0.35;
	float luxC = mod( uLuxTime * 0.75 + uLuxPhase, 3.6 ) * uLuxSweep - 0.9 * uLuxSweep;
	float luxB = 1.0 - smoothstep( 0.0, 0.07 * uLuxSweep, abs( luxP - luxC ) );
	luxOut = mix( luxOut, mix( luxA, vec3( 1.0, 0.97, 0.86 ), 0.6 ) * 1.15, luxB * 0.7 );
	gl_FragColor = vec4( luxOut, diffuseColor.a );`;

/**
 * Hooks the moments module (luxe-moments.js) fills in: a sound (its gain by distance) and the entrance others
 * see. Kept here so the looks and outfits.js need neither the sound nor the UI (both stay testable alone).
 */
export const luxeHooks = {
  /** Play a luxe sound for something at world point p ({x, z}); null = not in the world (the bag preview). */
  sfx(/* name, p */) {},
  /** A short entrance round a model that put a luxe thing on (or arrived wearing one). */
  entrance(/* model */) {},
};

function patch(sh, sweep, phase) {
  sh.uniforms.uLuxTime = LUXE_U.uLuxTime; sh.uniforms.uLuxNight = LUXE_U.uLuxNight;
  sh.uniforms.uLuxSweep = { value: sweep }; sh.uniforms.uLuxPhase = { value: phase };
  sh.vertexShader = sh.vertexShader.replace('void main() {', VERT_PARS).replace('#include <project_vertex>', VERT);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_PARS).replace('#include <opaque_fragment>', FRAG_OUT);
}

const MATS = new Map();
/**
 * The metal material (vertex colours), one per (sweep, phase): `sweep` = how tall the part is in metres (the
 * shine runs over that height), `phase` offsets the sweep so the parts of one look do not flash together.
 */
export function metalMat(sweep = 1, phase = 0) {
  const key = `${sweep}|${phase}`;
  let m = MATS.get(key);
  if (!m) {
    m = kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x0a0804 });
    m.onBeforeCompile = sh => patch(sh, sweep, phase);
    m.customProgramCacheKey = () => 'luxeMetal';
    m.userData.luxe = true;
    m.userData.luxeHook = sh => patch(sh, sweep, phase); // night copies (player-light.js) put it back
    MATS.set(key, m);
  }
  return m;
}

const GEOS = new Map();
/** One merged geometry of the boxes / shapes `build(group)` adds (colours in the vertices), made once per key. */
export function luxeGeo(key, build) {
  let g = GEOS.get(key);
  if (!g) {
    const tmp = new THREE.Group();
    build(tmp);
    const m = mergeParts(tmp, 'luxe|' + key);
    g = m ? m.geometry : new THREE.BufferGeometry();
    GEOS.set(key, g);
  }
  return g;
}

/**
 * Merge the meshes directly under `group` into one mesh in the metal material (outfit pieces: outfits.js keeps
 * them apart from the cloth). Returns the mesh (or null when nothing was there).
 */
export function metalPart(group, key, sweep = 1, phase = 0) {
  const m = mergeParts(group, 'luxeOutfit|' + key);
  if (!m) return null;
  m.material = metalMat(sweep, phase);
  m.castShadow = true; m.receiveShadow = false; // its own brim / rim would print soft shadow-map blotches on it
  return m;
}

/* ── The pixel skin (person-skin.js): metal hair pixels ───────── */
/**
 * Pixels painted with this alpha (out of 255) are metal (luxe hair colours): the skin's shader runs a shine band
 * over them. Opaque enough for the alpha test (0.5), far from what mipmaps of plain pictures give inside a shape.
 */
export const METAL_ALPHA = 212;
/** GLSL for the skin material, after the lights: a shine band over metal pixels (texelColor.a ≈ METAL_ALPHA). */
const LUXE_SKIN_GLSL = {
  vertPars: VERT_PARS,
  vert: VERT,
  fragPars: `uniform float uLuxTime;
uniform float uLuxNight;
varying vec3 vLuxRel;
void main() {`,
  // diffuseColor.a is the atlas alpha × 1 (the material is opaque): a band of light every ~3 s, a little light by night
  frag: `
	float luxMetal = smoothstep( 0.76, 0.8, diffuseColor.a ) * ( 1.0 - smoothstep( 0.86, 0.9, diffuseColor.a ) );
	float luxP = vLuxRel.y * 2.2 + ( vLuxRel.x + vLuxRel.z ) * 0.9;
	float luxC = mod( uLuxTime * 1.1, 4.2 ) - 0.6;
	float luxB = ( 1.0 - smoothstep( 0.0, 0.16, abs( luxP - luxC ) ) ) * luxMetal;
	vec3 luxOut = outgoingLight + diffuseColor.rgb * luxMetal * ( 0.1 + uLuxNight * 0.22 );
	luxOut /= mix( 1.0, max( 1.0, max( luxOut.r, max( luxOut.g, luxOut.b ) ) ), luxMetal ); // metal keeps its hue in the sun
	luxOut = mix( luxOut, mix( diffuseColor.rgb, vec3( 1.0, 0.97, 0.88 ), 0.6 ) * 1.2, luxB * 0.6 );
	gl_FragColor = vec4( luxOut, 1.0 );`,
};

/** Patch a skin shader (person-skin.js and its night copies) with the metal hair shine. */
export function luxeSkinHook(sh) {
  sh.uniforms.uLuxTime = LUXE_U.uLuxTime; sh.uniforms.uLuxNight = LUXE_U.uLuxNight;
  sh.vertexShader = sh.vertexShader.replace('void main() {', LUXE_SKIN_GLSL.vertPars).replace('#include <project_vertex>', LUXE_SKIN_GLSL.vert);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', LUXE_SKIN_GLSL.fragPars).replace('#include <opaque_fragment>', LUXE_SKIN_GLSL.frag);
}
