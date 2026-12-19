/**
 * Đấu trường thú (game/arena/index.js, the arena lab) — blow and skill effects in the blocky style (art-style §5), built to be cheap:
 *   - slash: a low-poly arc ribbon swept by a tiny unlit shader (blocky steps along the arc, a
 *     procedural noise dissolve from a DataTexture made here, no image file); one shared geometry,
 *     a pool of materials of one program;
 *   - shock: an expanding cracked ring decal on the ground + a ring of blocks that pop out of the
 *     ground and sink, + flying chunks;
 *   - trail: after-image blocks and dust boxes behind a dash.
 * Every block of every effect is one instance of ONE InstancedMesh (toon material, instance colours):
 * one draw call for all the particles. The block budget and counts follow the graphics level
 * (Settings.qualityProfile through `level`), effects that do not involve me get fewer blocks and
 * die sooner, and at most MAX_BIG ribbons/rings/trails live at once (the oldest of others goes).
 * Telegraphs and my aim indicator (arena-decals.js) draw over all of this (renderOrder).
 * No bloom, no light pillars, no lights.
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { noiseTexture } from '../../engine/noise-texture.js'; // shared with the WebGPU twins (engine/gpu/shader-looks.js)

export const LEVELS = {
  low:    { blocks: 300, k: 0.5 },
  medium: { blocks: 600, k: 0.75 },
  high:   { blocks: 1200, k: 1 },
};
export const MAX_BIG = 12;
const DIRT = 0xb8834c, DIRT_D = 0x8c5a2e, STONE = 0x938c7c, DUST = 0xd9c3a0, CREAM = 0xfff8e7, SUN = 0xffd23f;

/* ── Procedural noise: engine/noise-texture.js (blocky value noise, made once below) ── */

/** A strip of `segs` × 1 quads with uv (u along, v across): the shaders place it. */
function stripGeo(segs) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) for (let j = 0; j <= 1; j++) { pos.push(0, 0, 0); uv.push(i / segs, j); }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6); // placed by the shader
  return g;
}

const SLASH_VS = `
uniform float arc, r0, r1, lift, tilt, flip;
varying vec2 vUv;
void main() {
  vUv = uv;
  float u = flip > 0.5 ? 1.0 - uv.x : uv.x;
  float a = -arc * 0.5 + u * arc;
  float r = mix(r0, r1, uv.y);
  vec3 p = vec3(cos(a) * r, lift + tilt * (u - 0.5) + uv.y * 0.18, -sin(a) * r);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SLASH_FS = `
uniform float head, tail, fade, seed;
uniform vec3 colA, colB;
uniform sampler2D noise;
varying vec2 vUv;
void main() {
  float u = floor(vUv.x * 12.0) / 12.0;            // blocky steps along the arc
  float behind = head - u;
  float k = clamp(behind / tail, 0.0, 1.0);
  float on = step(0.0, behind) * step(behind, tail);
  float n = texture2D(noise, vec2(u * 1.7 + seed, floor(vUv.y * 3.0) / 3.0 * 0.4)).r;
  float keep = step(k * 0.85 + fade, n + 0.12);    // dissolve from the back of the tail
  vec3 c = mix(colA, colB, k);
  c += step(0.66, vUv.y) * 0.12;                    // a lighter outer band
  gl_FragColor = vec4(c, 0.92 * on * keep);
}`;
const SHOCK_VS = `
uniform float rad, width;
varying vec2 vUv;
void main() {
  vUv = uv;
  float a = uv.x * 6.2831853;
  float r = max(0.0, rad - width * (1.0 - uv.y));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(a) * r, 0.0, -sin(a) * r, 1.0);
}`;
const SHOCK_FS = `
uniform float fade, seed;
uniform vec3 colA, colB;
uniform sampler2D noise;
varying vec2 vUv;
void main() {
  float seg = floor(vUv.x * 28.0) / 28.0;            // 28 blocky cracks round the ring
  float n = texture2D(noise, vec2(seg * 3.0 + seed, 0.3)).r;
  float bite = step(n * 0.6 + fade * 0.7, vUv.y + 0.25);
  vec3 c = mix(colB, colA, step(0.6, vUv.y));
  gl_FragColor = vec4(c, (1.0 - fade) * 0.85 * bite);
}`;

/**
 * The effects of one scene. parent: world.dynamicRoot; level: 'low' | 'medium' | 'high'.
 */
export function createVfx(parent, level = 'low') {
  const noise = noiseTexture();
  let L = LEVELS[level] || LEVELS.low;

  /* Blocks: one InstancedMesh for every particle of every effect */
  const CAP = LEVELS.high.blocks;
  const blockMat = kit.toonMat({ color: 0xffffff });
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), blockMat, CAP);
  blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blocks.setColorAt(0, new THREE.Color(1, 1, 1));
  blocks.count = 0; blocks.frustumCulled = false; blocks.castShadow = false; blocks.renderOrder = 2;
  parent.add(blocks);
  const P = []; // { x,y,z, vx,vy,vz, g, age, life, s, spin, rx, ry, mode, y0, owner, color }
  const dummy = new THREE.Object3D(), col = new THREE.Color(), rollQ = new THREE.Quaternion(), AXIS_Z = new THREE.Vector3(0, 0, 1);
  function block(o) {
    if (P.length >= L.blocks) return null;
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, age: 0, life: 0.6, s: 0.15, spin: 0, rx: 0, ry: 0, mode: 0, y0: 0, owner: null, color: 0xffffff, ...o };
    // a scripted block (the blow shapes): script(p, q) places it each frame; sx/sy/sz stretch it, rz rolls it (Euler YXZ)
    P.push(p);
    return p;
  }
  const n = (count, mine) => Math.max(1, Math.round(count * L.k * (mine ? 1 : 0.6)));

  /* Ribbons and rings: pools of meshes, one program each */
  const slashGeo = stripGeo(14), shockGeo = stripGeo(40);
  const slashBase = new THREE.ShaderMaterial({
    vertexShader: SLASH_VS, fragmentShader: SLASH_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    userData: { nodeLook: 'arenaSlash' }, // its WebGPU twin: engine/gpu/shader-looks.js
    uniforms: { arc: { value: 1 }, r0: { value: 0.5 }, r1: { value: 2 }, lift: { value: 0.8 }, tilt: { value: 0.3 }, flip: { value: 0 },
      head: { value: 0 }, tail: { value: 0.6 }, fade: { value: 0 }, seed: { value: 0 },
      colA: { value: new THREE.Color(CREAM) }, colB: { value: new THREE.Color(SUN) }, noise: { value: noise } },
  });
  const shockBase = new THREE.ShaderMaterial({
    vertexShader: SHOCK_VS, fragmentShader: SHOCK_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    userData: { nodeLook: 'arenaShock' }, // its WebGPU twin: engine/gpu/shader-looks.js
    uniforms: { rad: { value: 1 }, width: { value: 0.5 }, fade: { value: 0 }, seed: { value: 0 },
      colA: { value: new THREE.Color(CREAM) }, colB: { value: new THREE.Color(DIRT) }, noise: { value: noise } },
  });
  const pool = { slash: [], shock: [] };
  function take(kind) {
    const free = pool[kind].find(e => !e.live);
    if (free) return free;
    const base = kind === 'slash' ? slashBase : shockBase;
    const m = new THREE.Mesh(kind === 'slash' ? slashGeo : shockGeo, base.clone());
    m.material.uniforms.noise.value = noise;
    m.renderOrder = kind === 'slash' ? 5 : 1; m.frustumCulled = false; m.visible = false;
    parent.add(m);
    const e = { kind, mesh: m, u: m.material.uniforms, live: false };
    pool[kind].push(e);
    return e;
  }
  const big = []; // live ribbons, rings and trails, oldest first
  function admit(e) {
    if (big.length >= MAX_BIG) {
      const i = big.findIndex(b => !b.mine);
      kill(big[i >= 0 ? i : 0]);
    }
    big.push(e);
  }
  function kill(e) {
    const i = big.indexOf(e);
    if (i >= 0) big.splice(i, 1);
    e.live = false;
    if (e.mesh) e.mesh.visible = false;
  }

  /**
   * A slash: an arc ribbon round (x, z) facing heading h. r: reach; arc (rad); color: the species'
   * tint at the tail; flip: swings the other way (combo); owner: whose (hit-stop holds it).
   */
  function slash(x, y, z, h, { r = 2.4, arc = 1.4, color = SUN, flip = false, owner = null, mine = false } = {}) {
    const e = take('slash');
    Object.assign(e, { live: true, t: 0, owner, mine, swing: 0.11, hold: mine ? 0.22 : 0.15 });
    e.mesh.position.set(x, y, z); e.mesh.rotation.set(0, h, 0); e.mesh.visible = true;
    e.u.arc.value = arc + 0.25; e.u.r0.value = Math.max(0.4, r * 0.35); e.u.r1.value = r + 0.2; e.u.flip.value = flip ? 1 : 0;
    e.u.lift.value = 0.75; e.u.tilt.value = flip ? -0.35 : 0.35; e.u.tail.value = 0.55; e.u.head.value = 0; e.u.fade.value = 0;
    e.u.seed.value = Math.random(); e.u.colB.value.setHex(color); e.u.colA.value.setHex(mine ? CREAM : 0xffe9c2);
    admit(e);
    // a few chips flung off the tip
    const f = { x: Math.cos(h), z: -Math.sin(h) };
    for (let i = 0, c = n(4, mine); i < c; i++) {
      const a = h + (Math.random() - 0.5) * arc;
      block({ x: x + Math.cos(a) * r, y: y + 0.8, z: z - Math.sin(a) * r, vx: f.x * 3 + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 1.5, vz: f.z * 3 + (Math.random() - 0.5) * 2,
        g: 9, life: 0.35, s: 0.1, spin: 12, color: i % 2 ? color : CREAM, owner });
    }
    return e;
  }

  /*
   * The plain blows, one shape per way of striking (the card's `attack`), drawn big enough to read at the game camera,
   * where the blow lands (`reach` m ahead of the mount at chest height), all blocks of the shared InstancedMesh:
   *   bite  two rows of teeth snapping shut on a red gum (CHOMP), sparks off the bite;
   *   paw   three claw streaks wiping across, one after the other;
   *   horn  speed lines converging on the tip of a thrust, a burst at the tip;
   *   kickF a hoof print flashing up in front, dust off the ground;
   *   tusk  an upward crescent (an uppercut with the tusks), stones thrown up.
   * White first (the frame of the hit), then the mount's colour (mine sun, a rival's red), gone within ~0.35 s.
   */
  const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  /**
   * The blow's frame: its centre `reach` m along h, `lift` m up; the shape itself is drawn in the camera's own plane
   * (its quaternion: screen right, screen up, toward the eye), like a comic's strike lines, so it reads from any side and
   * the camera's pitch never squeezes it. at(u, v, w): u along screen right, v screen up, w toward the camera (m).
   */
  const camQ = new THREE.Quaternion(), camR = new THREE.Vector3(), camU = new THREE.Vector3(), camB = new THREE.Vector3();
  function frameOf(x, y, z, h, reach, lift, camera) {
    const fx = Math.cos(h), fz = -Math.sin(h);
    if (camera) camera.getWorldQuaternion(camQ); else camQ.identity();
    const q = camQ.clone(), R = camR.set(1, 0, 0).applyQuaternion(q).clone(), U = camU.set(0, 1, 0).applyQuaternion(q).clone(), B = camB.set(0, 0, 1).applyQuaternion(q).clone();
    const ox = x + fx * reach, oz = z + fz * reach, oy = y + lift;
    // which way the blow goes on the screen (the shapes lean that way): + = towards screen right
    const lean = fx * R.x + fz * R.z >= 0 ? 1 : -1;
    return { h, cam: q, ground: y, lean, fx, fz,
      at: (u, v, w = 0) => ({ x: ox + R.x * u + U.x * v + B.x * w, y: oy + R.y * u + U.y * v + B.y * w, z: oz + R.z * u + U.z * v + B.z * w }) };
  }
  const white = mine => (mine ? CREAM : 0xfff1dc);
  const fade = (q, from = 0.72) => (q < from ? 1 : 1 - (q - from) / (1 - from));
  function sparks(F, sz, color, owner, count, speed = 4.5) {
    const o = F.at(0, 0, 0.2);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = speed * (0.7 + Math.random() * 0.6);
      block({ x: o.x, y: o.y, z: o.z, vx: F.fx * 2 + Math.cos(a) * out * 0.7, vy: Math.sin(a) * out + 1, vz: F.fz * 2 + Math.sin(a + 1) * out * 0.7,
        g: 7, life: 0.32, s: (0.1 + Math.random() * 0.06) * sz, spin: 14, color: i % 2 ? color : CREAM, owner });
    }
  }
  /** Cắn: an open mouth (two arched jaws, a red gum, white fangs) snapping shut, then sparks. */
  function bite(F, sz, color, owner, mine) {
    const life = 0.46, gap = sz * 0.62, n = 6;
    const arch = t => t * t * 0.5 * sz; // the jaw's corners rise (upper) / dip (lower): a mouth, not a bar
    for (const jaw of [1, -1]) {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) - 0.5, u = t * sz * 1.25, fang = i === 1 || i === n - 2, tall = fang ? 0.42 : 0.24;
        const at = q => { const c = ease((q - 0.05) / 0.3); return jaw * (gap * (1 - c) + sz * 0.22 + arch(t * 2) * 0.35); };
        block({ life, s: sz, sx: 0.2, sy: 0.16, sz: 0.27, color: 0xd8483c, owner, cam: F.cam, rx: -jaw * t * 0.9,
          script(p, q) { const o = F.at(u, at(q) + jaw * 0.1 * sz, -0.02); p.x = o.x; p.y = o.y; p.z = o.z; p.k = fade(q); } });
        block({ life, s: sz, sx: 0.12, sy: tall, sz: fang ? 0.15 : 0.13, color: white(mine), owner, cam: F.cam, rx: -jaw * t * 0.9,
          script(p, q) { const o = F.at(u, at(q) - jaw * sz * (tall / 2 - 0.02), 0.06); p.x = o.x; p.y = o.y; p.z = o.z; p.k = fade(q); p.color = q < 0.5 ? white(mine) : color; } });
      }
    }
    // the bite's word drawn in blocks would be too much: the snap is sparks and a quick flash ring
    sparks(F, sz, color, owner, mine ? 10 : 6);
  }
  /** Vả / cào: three thick claw streaks wiping across the screen one after the other, white turning to colour. */
  function claw(F, sz, color, owner, mine, flip) {
    const life = 0.42, seg = 5, dir = F.lean * (flip ? -1 : 1), tilt = dir * 0.85;
    for (let k = -1; k <= 1; k++) {
      for (let j = 0; j < seg; j++) {
        const t = j / (seg - 1), t0 = 0.02 + (k + 1) * 0.045 + t * 0.09, thin = 1 - Math.abs(t - 0.5) * 1.1;
        block({ life, s: sz, sx: 0.1, sy: 0.13 * thin + 0.04, sz: 0.42, color: white(mine), owner, cam: F.cam, rx: tilt,
          script(p, q) {
            const along = (-0.75 + 1.5 * t) * sz, off = k * 0.46 * sz;
            const o = F.at(along * Math.cos(tilt) + off * Math.sin(tilt), -along * Math.sin(tilt) + off * Math.cos(tilt), 0.1); // off: square to the streak
            p.x = o.x; p.y = o.y; p.z = o.z;
            p.k = q < t0 ? 0 : q < t0 + 0.06 ? (q - t0) / 0.06 * 1.2 : fade(q, 0.6) * 1.05;
            p.color = q < t0 + 0.14 ? white(mine) : color;
          } });
      }
    }
    sparks(F, sz, color, owner, mine ? 5 : 3, 3);
  }
  /** Húc: a white spike thrusting out (blocks shrinking to a point), speed lines behind it, a burst at the tip. */
  function gore(F, sz, color, owner, mine) {
    const life = 0.38, n = 5, dir = F.lean;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), thick = 0.42 * (1 - t) + 0.08;
      block({ life, s: sz, sx: 0.2, sy: thick, sz: 0.3, color: white(mine), owner, cam: F.cam, rx: 0,
        script(p, q) { const c = ease(q / 0.2), o = F.at(dir * ((-0.55 + t * 0.95) * sz + (c - 1) * 0.7 * sz), 0.05); p.x = o.x; p.y = o.y; p.z = o.z; p.k = fade(q, 0.55); p.color = q < 0.3 ? white(mine) : color; } });
    }
    for (let i = 0; i < 3; i++) {
      const v = (i - 1) * 0.32 * sz;
      block({ life: 0.3, s: sz, sx: 0.07, sy: 0.07, sz: 0.9, color, owner, cam: F.cam, rx: 0,
        script(p, q) { const o = F.at(dir * (-1.1 * sz - q * 0.6 * sz), v); p.x = o.x; p.y = o.y; p.z = o.z; p.k = 1 - q; } });
    }
    sparks(F, sz, color, owner, mine ? 10 : 6, 5.5);
  }
  /** Đá hậu / đá: a horseshoe flashing up big and settling, dust kicked off the ground. */
  function hoof(F, sz, color, owner, mine) {
    const life = 0.46, n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.12 + 0.76 * i / (n - 1)), u = Math.cos(a) * 0.5 * sz, v = Math.sin(a) * 0.55 * sz + 0.25 * sz;
      block({ life, s: sz, sx: 0.2, sy: 0.24, sz: 0.24, color: white(mine), owner, cam: F.cam, rx: -a,
        script(p, q) { const o = F.at(u, v, 0.05); p.x = o.x; p.y = o.y; p.z = o.z; p.k = q < 0.1 ? 1.6 - q * 4 : fade(q, 0.6) * 1.2; p.color = q < 0.22 ? white(mine) : color; } });
    }
    for (let i = 0, c = mine ? 8 : 5; i < c; i++) {
      const o = F.at((Math.random() - 0.5) * sz, 0);
      block({ x: o.x, y: F.ground + 0.1, z: o.z, vx: F.fx * 2 + (Math.random() - 0.5) * 2, vy: 1 + Math.random(), vz: F.fz * 2 + (Math.random() - 0.5) * 2, g: 2, life: 0.55, s: 0.3 * sz, spin: 3, color: DUST, owner, mode: 3 });
    }
    sparks(F, sz, color, owner, mine ? 5 : 3, 3.5);
  }
  /** Hất ngà: a thick crescent sweeping up from low to high on the side the blow goes, stones thrown up. */
  function tusk(F, sz, color, owner, mine) {
    const life = 0.42, n = 8, dir = F.lean;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = -0.9 + t * 1.9, u = dir * Math.cos(a) * 0.65 * sz, v = Math.sin(a) * 0.8 * sz + 0.1 * sz, t0 = t * 0.16, thick = 0.34 - Math.abs(t - 0.45) * 0.3;
      block({ life, s: sz, sx: 0.16, sy: thick, sz: 0.36, color: white(mine), owner, cam: F.cam, rx: -dir * (a + Math.PI / 2),
        script(p, q) { const o = F.at(u, v, 0.05); p.x = o.x; p.y = o.y; p.z = o.z; p.k = q < t0 ? 0 : Math.min(1, (q - t0) / 0.07) * fade(q, 0.65); p.color = q < t0 + 0.14 ? white(mine) : color; } });
    }
    for (let i = 0, c = mine ? 7 : 4; i < c; i++) {
      const o = F.at((Math.random() - 0.5) * sz, -0.5 * sz);
      block({ x: o.x, y: o.y, z: o.z, vx: F.fx * 2 + (Math.random() - 0.5) * 2, vy: 5 + Math.random() * 3, vz: F.fz * 2 + (Math.random() - 0.5) * 2, g: 14, life: 0.6, s: (0.12 + Math.random() * 0.1) * sz, spin: 8, color: i % 2 ? DIRT : STONE, owner });
    }
  }
  /**
   * A plain blow of a mount striking `kind` (bite | paw | horn | kickF | tusk; others: the bite) at (x, y, z) facing h:
   * its shape `reach` m ahead, `lift` m over the ground, `size` ≈ the mount's body, facing `camera`,
   * `flip` = the other paw (combo).
   */
  function blow(kind, x, y, z, h, { reach = 1.6, lift = 0.9, size = 1, camera = null, color = SUN, owner = null, mine = false, flip = false } = {}) {
    const F = frameOf(x, y, z, h, reach, lift, camera), sz = Math.max(0.8, Math.min(2.4, size));
    if (kind === 'paw') claw(F, sz, color, owner, mine, flip);
    else if (kind === 'horn') gore(F, sz, color, owner, mine);
    else if (kind === 'kickF') hoof(F, sz, color, owner, mine);
    else if (kind === 'tusk') tusk(F, sz, color, owner, mine);
    else bite(F, sz, color, owner, mine);
  }

  /** A ground slam at (x, z) of radius r: the cracked ring, a ring of rising blocks, flying chunks. */
  function shock(x, y, z, { r = 2.6, owner = null, mine = false } = {}) {
    const e = take('shock');
    Object.assign(e, { live: true, t: 0, owner, mine, life: mine ? 0.7 : 0.5, r });
    e.mesh.position.set(x, y + 0.07, z); e.mesh.visible = true;
    e.u.seed.value = Math.random(); e.u.fade.value = 0; e.u.rad.value = 0.3;
    admit(e);
    const ring = n(14, mine);
    for (let i = 0; i < ring; i++) {
      const a = i / ring * Math.PI * 2 + Math.random() * 0.2, rr = r * (0.75 + Math.random() * 0.2);
      block({ x: x + Math.cos(a) * rr, y, z: z - Math.sin(a) * rr, mode: 1, y0: y, life: 0.55 + Math.random() * 0.15, s: 0.32 + Math.random() * 0.18,
        ry: a, color: i % 3 ? DIRT : STONE, owner });
    }
    for (let i = 0, c = n(12, mine); i < c; i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 3.5;
      block({ x: x + Math.cos(a) * 0.6, y: y + 0.2, z: z - Math.sin(a) * 0.6, vx: Math.cos(a) * v, vy: 4 + Math.random() * 3, vz: -Math.sin(a) * v,
        g: 16, life: 0.7, s: 0.14 + Math.random() * 0.14, spin: 9, color: i % 2 ? DIRT_D : DUST, owner });
    }
    return e;
  }

  /**
   * A dash trail following `src()` → {x, y, z, h} for `sec`: after-image blocks in `color` and dust
   * boxes at the feet. → the trail (stop it early with trail.until = 0).
   */
  function trail(src, { sec = 0.35, color = CREAM, owner = null, mine = false } = {}) {
    const e = { kind: 'trail', live: true, t: 0, sec, src, color, owner, mine, acc: 0 };
    admit(e);
    return e;
  }
  function emitTrail(e, dt) {
    const p = e.src();
    if (!p) return;
    e.acc += dt * (mine(e) ? 40 : 24) * L.k;
    while (e.acc >= 1) {
      e.acc -= 1;
      const j = () => (Math.random() - 0.5) * 0.5;
      block({ x: p.x + j(), y: (p.y || 0) + 0.5 + Math.random() * 0.6, z: p.z + j(), life: 0.28, s: 0.34, ry: p.h || 0, color: e.color, owner: e.owner, mode: 2 });
      if (Math.random() < 0.6) {
        const b = -Math.cos(p.h || 0), c = Math.sin(p.h || 0);
        block({ x: p.x + j(), y: (p.y || 0) + 0.08, z: p.z + j(), vx: b * 1.2 + j(), vy: 0.6 + Math.random() * 0.5, vz: c * 1.2 + j(), g: 0.6, life: 0.5, s: 0.2, spin: 3, color: DUST, owner: e.owner, mode: 3 });
      }
    }
  }
  const mine = e => !!e.mine;

  /**
   * Per frame. frozen(owner) → true while my hit-stop holds that owner's effects.
   */
  function update(dt, frozen = () => false) {
    if (!big.length && !P.length) { if (blocks.count) blocks.count = 0; return; }
    for (const e of [...big]) {
      const edt = frozen(e.owner) ? 0 : dt;
      e.t += edt;
      if (e.kind === 'slash') {
        const p = e.t / e.swing;
        e.u.head.value = Math.min(1, p) + Math.max(0, (e.t - e.swing) / e.hold) * (1 + e.u.tail.value);
        e.u.fade.value = Math.max(0, (e.t - e.swing) / e.hold) * 0.6;
        if (e.t > e.swing + e.hold) kill(e);
      } else if (e.kind === 'shock') {
        const p = Math.min(1, e.t / e.life), out = 1 - Math.pow(1 - p, 3);
        e.u.rad.value = 0.3 + (e.r + 0.4) * out;
        e.u.width.value = 0.55 * (1 - p * 0.5);
        e.u.fade.value = p * p;
        if (p >= 1) kill(e);
      } else if (e.kind === 'trail') {
        if (edt > 0 && e.t < e.sec) emitTrail(e, edt);
        if (e.t >= e.sec) kill(e);
      }
    }
    let k = 0;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      const pdt = p.owner != null && frozen(p.owner) ? 0 : dt;
      p.age += pdt;
      if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const q = p.age / p.life;
      let s = p.s, y = p.y;
      if (p.script) {
        p.script(p, q);
        if (p.k <= 0) continue;
        dummy.position.set(p.x, p.y, p.z);
        // facing the camera (a blow shape): sz runs along screen right, sy up, sx toward the camera; rx rolls it on the screen
        if (p.cam) { dummy.quaternion.copy(p.cam).multiply(rollQ.setFromAxisAngle(AXIS_Z, -p.rx)); dummy.scale.set(Math.max(0.001, p.s * p.k * (p.sz || 1)), Math.max(0.001, p.s * p.k * (p.sy || 1)), Math.max(0.001, p.s * p.k * (p.sx || 1))); }
        else { dummy.rotation.set(p.rx, p.ry, p.rz || 0, 'YXZ'); dummy.scale.set(Math.max(0.001, p.s * p.k * (p.sx || 1)), Math.max(0.001, p.s * p.k * (p.sy || 1)), Math.max(0.001, p.s * p.k * (p.sz || 1))); }
        dummy.updateMatrix();
        dummy.rotation.set(0, 0, 0, 'XYZ');
        blocks.setMatrixAt(k, dummy.matrix);
        blocks.setColorAt(k, col.setHex(p.color));
        k++;
        continue;
      }
      if (p.mode === 1) { // pops out of the ground and sinks back
        const up = Math.sin(Math.min(1, q * 1.4) * Math.PI);
        y = p.y0 - s * 0.5 + up * s * 1.1; s *= 0.6 + 0.4 * up;
      } else {
        p.vy -= p.g * pdt; p.x += p.vx * pdt; p.y += p.vy * pdt; p.z += p.vz * pdt;
        if (p.y < 0.05 && p.g > 1) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        y = p.y;
        if (p.mode === 2) s *= 1 - q;                 // after-image: shrinks away
        else if (p.mode === 3) s *= q < 0.3 ? 0.6 + q * 1.4 : 1 - (q - 0.3) / 0.7; // dust: swells, then shrinks
        else if (q > 0.7) s *= 1 - (q - 0.7) / 0.3;  // others shrink at the end
      }
      p.rx += p.spin * pdt;
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(p.rx, p.ry + p.rx * 0.7, 0);
      dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix();
      blocks.setMatrixAt(k, dummy.matrix);
      blocks.setColorAt(k, col.setHex(p.color));
      k++;
    }
    blocks.count = k;
    if (k) { blocks.instanceMatrix.needsUpdate = true; blocks.instanceColor.needsUpdate = true; }
  }

  /** Everything gone at once (a room reset): no effect stays alive. */
  function clear() {
    for (const e of [...big]) kill(e);
    P.length = 0; blocks.count = 0;
  }
  /** Off the scene and freed (the world goes, or the arena is left). */
  function dispose() {
    clear();
    for (const list of Object.values(pool)) for (const e of list) { if (e.mesh.parent) e.mesh.parent.remove(e.mesh); e.mesh.material.dispose(); }
    pool.slash.length = pool.shock.length = 0;
    if (blocks.parent) blocks.parent.remove(blocks);
    blocks.geometry.dispose(); blocks.dispose && blocks.dispose(); blockMat.dispose();
    slashGeo.dispose(); shockGeo.dispose(); slashBase.dispose(); shockBase.dispose(); noise.dispose();
  }

  return {
    slash, shock, trail, blow, update, clear, dispose,
    setLevel(lv) { L = LEVELS[lv] || L; while (P.length > L.blocks) P.pop(); },
    get level() { return Object.keys(LEVELS).find(k => LEVELS[k] === L); },
    stats: () => ({ big: big.length, blocks: P.length, cap: L.blocks }),
    /** Compile both programs now (no stall on the first blow). */
    warm(renderer, scene, camera) {
      const s = slash(0, -50, 0, 0), r = shock(0, -50, 0), b = block({ y: -50, life: 0.05 });
      update(0);
      renderer.compile(scene, camera);
      kill(s); kill(r); if (b) b.age = 1;
    },
  };
}
