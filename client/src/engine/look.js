/**
 * The game's look was tuned on three r128: no colour management (a hex colour reaches the GPU as it is
 * and the picture is written out without re-encoding) and "legacy" lights (three multiplied every
 * light by π and a point light faded linearly to its `distance`). Every colour, light number and
 * shader hook (palette, ambience LOOK, kit.js TAME, the player lamps) was set under those rules, so
 * the newer three is told to draw the same way:
 *   - colour management off (imported first by every page, before any THREE.Color is made);
 *   - `oldLook(renderer)`: output in linear space, as r128 did by default;
 *   - lights in the old units, inside the shader: ×π and the old distance falloff
 *     (player-light.js repeats that falloff for the ground round other players).
 * Imported for its side effects by kit.js and engine.js too, so no page can draw without it.
 */
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

/**
 * Newer three (r151+) draws a transparent double-sided material in two passes (back faces, then front) and flags it
 * `needsUpdate` before each, so the renderer picks its shader program again for every such object every frame:
 * in a crowd the rings, glows, auras and glass made ~14% of a phone's CPU (getParameters / getProgram) and doubled
 * their draw calls. r128, which the game's look was tuned on, drew them in one pass: so does every material here
 * (first only the additive ones; the normal-blended ones kept paying, 2026-12-08). Nothing sets it per material.
 */
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', {
  configurable: true,
  get() { return true; },
  set(v) { /* always one pass, as r128 (the constructor's `false` lands here) */ },
});

/** One text replacement in a shader chunk; a missing piece means three changed: say so loudly. */
function patchChunk(name, from, to) {
  const src = THREE.ShaderChunk[name];
  const next = src.replace(from, to);
  if (next === src) console.error(`[look] shader chunk ${name} changed: ${from}`);
  THREE.ShaderChunk[name] = next;
}

if (!THREE.ShaderChunk.lights_pars_begin.includes('LEGACY_LIGHTS_R128')) {
  patchChunk('lights_pars_begin', 'uniform bool receiveShadow;', '// LEGACY_LIGHTS_R128\nuniform bool receiveShadow;');
  patchChunk('lights_pars_begin', 'vec3 irradiance = ambientLightColor;', 'vec3 irradiance = ambientLightColor * PI;');
  patchChunk('lights_pars_begin', /float getDistanceAttenuation\([^)]*\) \{[\s\S]*?\n\}/, `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {

	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) {

		return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );

	}

	return 1.0;

}`);
  patchChunk('lights_pars_begin', 'light.color = directionalLight.color;', 'light.color = directionalLight.color * PI;');
  patchChunk('lights_pars_begin', 'light.color = pointLight.color;', 'light.color = pointLight.color * PI;');
  patchChunk('lights_pars_begin', 'light.color = spotLight.color * spotAttenuation;', 'light.color = spotLight.color * spotAttenuation * PI;');
  patchChunk('lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );',
    'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;');
}

/**
 * Shadow edges as r128 drew them: the same filter taps on every pixel. three r17x+ turns its PCF taps by a noise of
 * the screen pixel (interleaved gradient noise): a face that is half in its own shadow (a tree crown the sun grazes)
 * became a patch of dots stuck to the screen that crawled whenever the camera moved (seen on a phone at high
 * quality, 2026-12-08). Unturned, such a face is plain light or plain shade. The WebGPU twin: gpu/steady-shadow.js.
 */
if (THREE.ShaderChunk.shadowmap_pars_fragment.includes('interleavedGradientNoise( gl_FragCoord.xy )')) {
  patchChunk('shadowmap_pars_fragment', /interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2/g, '0.0');
}

/** Write the picture out as the shaders compute it (r128's default linear output, no tone mapping). */
export function oldLook(renderer) {
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  return renderer;
}
