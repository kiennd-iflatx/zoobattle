/**
 * The shader side of the animal batch (animal-batch.js), GLSL for the classic WebGLRenderer, kept apart so a WebGPU
 * path can port these hooks to TSL one for one (as crowd-instanced-shader.js):
 *  - animVertexHook: every vertex carries (bone slot, header slot) in `aAnim`; it reads its bone's world matrix (3
 *    texels, the rows of an affine matrix: what the bone's matrixWorld was this frame) and goes through it, the batch
 *    mesh itself sitting at the origin. Normals follow (as three's own skinning: no inverse transpose). The header's
 *    `shown` 0 collapses the whole animal to a point (nothing drawn); a zero bone collapses that part (hidden).
 *  - animEmissiveHook: the night self-light of a walker animal (ambience.js litCopy: emissive = its vertex colour ×
 *    the copy's emissiveIntensity), per animal from its header.
 *  - animRecvHook: an animal whose skin does not receive shadows (the Linh Thú) is not shaded by them here either
 *    (the batch mesh receives; three's `receiveShadow` is and-ed with the animal's own, from its header). An animal that
 *    casts none (a plaza squad, the Linh Thú of a pen) is in the batch too: its header says so, the shadow pass skips it.
 *  - animTintHook: the debug tint of `?instAnimals=tint` (which animals the batch draws).
 * Lighting, the toon ramp, TAME / SHOULDER, fog and shadows are the toon material's own (kit.js).
 */
import { SLOTS_ROW, SLOT_TEXELS } from './animal-batch-rules.js';

const VERT_PARS = `
attribute vec2 aAnim;
uniform highp sampler2D uAnim;
varying float vAnimEm;
varying float vAnimTint;
varying float vAnimRecv;
vec4 animR0, animR1, animR2;
float animShown;
ivec2 animAt( int slot, int k ) { return ivec2( ( slot - ( slot / ${SLOTS_ROW} ) * ${SLOTS_ROW} ) * ${SLOT_TEXELS} + k, slot / ${SLOTS_ROW} ); }
void animLoad() {
	int bone = int( aAnim.x + 0.5 ), head = int( aAnim.y + 0.5 );
	vec4 h = texelFetch( uAnim, animAt( head, 0 ), 0 );
	vAnimEm = h.x; vAnimTint = h.y; animShown = h.z; vAnimRecv = mod( h.w, 2.0 );
	animR0 = texelFetch( uAnim, animAt( bone, 0 ), 0 );
	animR1 = texelFetch( uAnim, animAt( bone, 1 ), 0 );
	animR2 = texelFetch( uAnim, animAt( bone, 2 ), 0 );
}
vec3 animPlace( vec3 p ) {
	vec4 q = vec4( p, 1.0 );
	return vec3( dot( animR0, q ), dot( animR1, q ), dot( animR2, q ) ) * animShown;
}
vec3 animTurn( vec3 n ) { return vec3( dot( animR0.xyz, n ), dot( animR1.xyz, n ), dot( animR2.xyz, n ) ); }
void main() {
	animLoad();`;

/**
 * The vertex side; `uniforms`: { uAnim } shared by the colour and depth materials. Header .w: bit 0 receives shadows,
 * bit 1 casts them; `depth` (the shadow pass): an animal that casts none collapses to a point, so it adds no shadow.
 */
export function animVertexHook(sh, uniforms, depth = false) {
  sh.uniforms.uAnim = uniforms.uAnim;
  let v = sh.vertexShader.replace('void main() {', depth ? VERT_PARS.replace('animShown = h.z;', 'animShown = h.z * step( 1.5, h.w );') : VERT_PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed = animPlace( transformed );');
  if (v.includes('#include <beginnormal_vertex>')) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tobjectNormal = animTurn( objectNormal );');
  sh.vertexShader = v;
}

/** The self-light at night, in the vertex colour (ambience.js litCopy of a vertex-colour material). */
export function animEmissiveHook(sh) {
  sh.fragmentShader = 'varying float vAnimEm;\n' + sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;',
    'vec3 totalEmissiveRadiance = vAnimEm * vColor.rgb;');
}

/** Shadows received only where the animal's own skin receives them (header .w). */
export function animRecvHook(sh) {
  sh.fragmentShader = 'varying float vAnimRecv;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>',
    'bool animRecvOn = receiveShadow && vAnimRecv > 0.5;\n#define receiveShadow animRecvOn\n\t#include <lights_fragment_begin>');
}

/**
 * A white flash of one animal (header .y below 0: `a._flash` 0..1, game/brawl-fx: a beast struck). Always compiled; 0 for
 * every animal that sets nothing, so it changes no picture elsewhere. WebGPU twin: engine/gpu/looks.js animInst.
 */
export function animFlashHook(sh) {
  sh.fragmentShader = (sh.fragmentShader.includes('varying float vAnimTint;') ? sh.fragmentShader : 'varying float vAnimTint;\n' + sh.fragmentShader).replace('#include <color_fragment>',
    '#include <color_fragment>\n\tif ( vAnimTint < -0.001 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0 ), clamp( -vAnimTint, 0.0, 1.0 ) );')
    .replace('vec3 totalEmissiveRadiance = vAnimEm * vColor.rgb;', 'vec3 totalEmissiveRadiance = vAnimEm * vColor.rgb + vec3( max( 0.0, -vAnimTint ) * 0.55 );');
}

/** `?instAnimals=tint`: the batched animals in a pink wash (debug shots only). */
export function animTintHook(sh) {
  sh.fragmentShader = 'varying float vAnimTint;\n' + sh.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n\tif ( vAnimTint > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.15, 0.85 ), 0.5 );');
}

/** Every anchor the hooks replace (a three update that renames one fails the test, not the picture). */
export const ANIM_ANCHORS = {
  vertex: ['void main() {', '#include <begin_vertex>'],
  fragment: ['vec3 totalEmissiveRadiance = emissive;', '#include <color_fragment>', '#include <lights_fragment_begin>'],
};
