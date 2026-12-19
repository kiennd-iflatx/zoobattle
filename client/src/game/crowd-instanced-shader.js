/**
 * The shader side of the batched crowd (crowd-instanced.js), GLSL for the classic WebGLRenderer, kept apart so a
 * WebGPU path can port these hooks to TSL one for one:
 *  - crowdVertexHook: every vertex reads its player's row of the data texture (crowd-instanced-rules.js TEXELS
 *    layout), turns its part about the part's pivot by the part's quaternion, then goes through the model's matrix
 *    (world space: the batch mesh itself sits at the origin). Normals follow. A player's row of zeros collapses it
 *    to a point (nothing drawn).
 *  - crowdFadeHook: a player coming in or going out fades in a dither (as the impostors do).
 *  - crowdPressHook: the pixel skin's extra press of its brightest colours (person-skin.js) only on the vertices
 *    that came from it.
 * Lighting, the toon ramp, TAME / SHOULDER, fog and shadows are the toon material's own (kit.js); the night lantern
 * is player-light.js lanternHook with this player's place as the anchor (`crowdAt`).
 */
import { PRESS } from './crowd-instanced-rules.js';

const VERT_PARS = `
attribute vec2 aCrowd;
uniform highp sampler2D uCrowd;
varying float vCrowdFade;
varying float vCrowdPress;
vec4 crowdR0, crowdR1, crowdR2, crowdQ;
vec3 crowdPiv, crowdAt;
bool crowdPart;
vec3 crowdRot( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
void crowdLoad() {
	int crowdSlot = int( aCrowd.x + 0.5 ), crowdPP = int( aCrowd.y + 0.5 );
	int part = crowdPP - ( crowdPP / ${PRESS} ) * ${PRESS};
	vCrowdPress = crowdPP >= ${PRESS} ? 1.0 : 0.0;
	crowdR0 = texelFetch( uCrowd, ivec2( 0, crowdSlot ), 0 );
	crowdR1 = texelFetch( uCrowd, ivec2( 1, crowdSlot ), 0 );
	crowdR2 = texelFetch( uCrowd, ivec2( 2, crowdSlot ), 0 );
	vCrowdFade = texelFetch( uCrowd, ivec2( 3, crowdSlot ), 0 ).x;
	crowdAt = vec3( crowdR0.w, crowdR1.w, crowdR2.w );
	crowdPart = part > 0;
	crowdQ = vec4( 0.0, 0.0, 0.0, 1.0 ); crowdPiv = vec3( 0.0 );
	if ( crowdPart ) {
		crowdQ = texelFetch( uCrowd, ivec2( 2 + 2 * part, crowdSlot ), 0 );
		crowdPiv = texelFetch( uCrowd, ivec2( 3 + 2 * part, crowdSlot ), 0 ).xyz;
	}
}
vec3 crowdPlace( vec3 p ) {
	if ( crowdPart ) p = crowdPiv + crowdRot( crowdQ, p );
	vec4 h = vec4( p, 1.0 );
	return vec3( dot( crowdR0, h ), dot( crowdR1, h ), dot( crowdR2, h ) );
}
vec3 crowdTurn( vec3 n ) {
	if ( crowdPart ) n = crowdRot( crowdQ, n );
	return vec3( dot( crowdR0.xyz, n ), dot( crowdR1.xyz, n ), dot( crowdR2.xyz, n ) );
}
void main() {
	crowdLoad();`;

/** The vertex side; `uniforms`: { uCrowd } shared by the colour and depth materials. */
export function crowdVertexHook(sh, uniforms) {
  sh.uniforms.uCrowd = uniforms.uCrowd;
  let v = sh.vertexShader.replace('void main() {', VERT_PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed = crowdPlace( transformed );');
  if (v.includes('#include <beginnormal_vertex>')) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tobjectNormal = crowdTurn( objectNormal );');
  sh.vertexShader = v;
}

/** The fade in a dither (screen-space hash, as crowd-impostor.js). */
export function crowdFadeHook(sh) {
  sh.fragmentShader = 'varying float vCrowdFade;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
	if ( vCrowdFade < 0.999 && vCrowdFade < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;`);
}

/** person-skin.js's press, only where the vertex came from the pixel skin. `press(expr)`: that module's GLSL line. */
export function crowdPressHook(sh, pressLine) {
  sh.fragmentShader = 'varying float vCrowdPress;\n' + sh.fragmentShader.replace('diffuseColor.rgb = tameWhite( diffuseColor.rgb );',
    `diffuseColor.rgb = tameWhite( diffuseColor.rgb );\n\tif ( vCrowdPress > 0.5 ) { ${pressLine} }`);
}
