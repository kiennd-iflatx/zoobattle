/**
 * Dev-only driver for /review-lab.html?audit=1 (scripts/qa/creature-audit.mjs).
 * Not imported by the game (creature-audit-page). Exposes window.__audit: list, show, pose, play, measure, shot, sounds.
 * Model numbers come from the Three.js object. Skill pixels are read in the same turn as the render.
 * Sounds are the shipped sample, or the game's synth replayed into an OfflineAudioContext.
 */
import { entryOf, pickFile } from './audio/sfx-manifest.js';
import { TONE, planOf } from './game/skill-fx/skill-fx-rules.js';
import * as THREE from 'three';
import { kit } from './engine/kit.js';
import { farPlan, isEmptyFar, emptyFar } from './game/far-lod.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ANGLES = {
  front: { yaw: 0.62, pitch: 0.36 },
  side: { yaw: Math.PI / 2, pitch: 0.28 },
  back: { yaw: Math.PI - 0.62, pitch: 0.36 },
  // the template contest's views (scripts/qa/khuon-score.mjs): the card duel's camera (from +z, 0.9 rad down: duel/player.js)
  // and the world's (engine.js POLAR 0.9 from straight down, any turn), side-on, and the 3/4 at the world's tilt
  duel: { yaw: Math.PI / 2, pitch: 0.9, dist: 1.75 },
  zoo: { yaw: 0.95, pitch: Math.PI / 2 - 0.9, dist: 2.2 },
  flat: { yaw: Math.PI / 2, pitch: 0.02, dist: 1.6 },
};

function quantKey(r, g, b) {
  const q = v => Math.max(0, Math.min(15, Math.round(v * 15)));
  return (q(r) << 8) | (q(g) << 4) | q(b);
}
function lin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function luma(r, g, b) { return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
function hueSat(r, g, b) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
  let h = 0;
  if (d > 1e-5) {
    if (M === r) h = ((g - b) / d) % 6;
    else if (M === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, sat: M < 1e-5 ? 0 : d / M, v: M };
}
function hexRgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}
function sizeOf(box) {
  const s = new THREE.Vector3();
  box.getSize(s);
  return {
    x: round(s.x), y: round(s.y), z: round(s.z),
    minY: round(box.min.y), maxY: round(box.max.y),
    vol: round(Math.max(0, s.x) * Math.max(0, s.y) * Math.max(0, s.z)),
  };
}
const round = n => Math.round(n * 1000) / 1000;
function finiteBox(box) {
  return box && !box.isEmpty() && Number.isFinite(box.min.x + box.max.x + box.min.y + box.max.y);
}
function worldBox(obj) {
  if (!obj) return null;
  obj.updateWorldMatrix(true, true);
  const b = new THREE.Box3().setFromObject(obj);
  return finiteBox(b) ? b : null;
}
function under(obj, root) {
  for (let o = obj; o; o = o.parent) if (o === root) return true;
  return false;
}
/** The model's radius in its own units (what the animal batch takes from the rest sphere of a skin). */
function modelRadius(g) {
  const sk = (g._rigidSkins || [])[0];
  if (sk && sk._rigid) return Math.max(0.05, (sk._rigid.rest.radius - 0.3) / 1.6);
  const box = new THREE.Box3().setFromObject(g), s = new THREE.Sphere();
  box.getBoundingSphere(s);
  return Math.max(0.05, s.radius / (g.scale.x || 1));
}
/** The far geometry of each mesh (far-lod.js farPlan: a folded mesh is judged from its small parts), the empty one when it goes. */
function farGeos(geos, radius) {
  const { list, keep } = farPlan(geos.map(geometry => ({ geometry })), radius);
  return geos.map((_, i) => {
    const gs = list.filter(l => keep[l.bone] === i).map(l => l.geometry);
    return !gs.length ? emptyFar : gs.length === 1 ? gs[0] : mergeGeometries(gs);
  });
}
function gTris(g) { return Math.round((g.index ? g.index.count : g.attributes.position.count) / 3); }
function trisOf(mesh) {
  const g = mesh.geometry;
  if (!g) return 0;
  let t = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
  if (mesh.isInstancedMesh) t *= mesh.count || 1;
  return t;
}
function coloursOf(mesh) {
  const out = [];
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    const attr = m.vertexColors && mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.color;
    if (attr) {
      const step = Math.max(1, Math.floor(attr.count / 32));
      for (let i = 0; i < attr.count; i += step) out.push([attr.getX(i), attr.getY(i), attr.getZ(i)]);
    } else if (m.color) out.push([m.color.r, m.color.g, m.color.b]);
  }
  return out;
}

function pngOf(pixels, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const img = g.createImageData(w, h);
  const row = w * 4;
  for (let y = 0; y < h; y++) img.data.set(pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  g.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  return url.slice(url.indexOf(',') + 1);
}

function audioStats(samples, rate) {
  let peak = 0, sum = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, n));
  const thr = 0.02;
  let lead = -1, last = -1;
  for (let i = 0; i < n; i++) if (Math.abs(samples[i]) >= thr) { lead = i; break; }
  for (let i = n - 1; i >= 0; i--) if (Math.abs(samples[i]) >= thr) { last = i; break; }
  const silent = peak < 0.01 || rms < 0.003;
  return {
    peak: round(peak), rms: round(rms),
    leadMs: Math.round(lead < 0 ? (n / rate) * 1000 : (lead / rate) * 1000),
    lengthMs: Math.round(lead < 0 ? 0 : ((last - lead) / rate) * 1000),
    durationMs: Math.round((n / rate) * 1000),
    clip: peak >= 0.99, silent,
  };
}

/** Record the nodes the synth builds on the live context, then play that graph offline. */
async function renderSynth(run) {
  const Base = window.BaseAudioContext || window.AudioContext;
  const proto = Base.prototype;
  const names = ['createOscillator', 'createGain', 'createBufferSource', 'createBiquadFilter', 'createStereoPanner'];
  const saved = {};
  const nodes = new WeakMap();
  const list = [];
  const t0 = { v: null };
  const stamp = ctx => { if (t0.v == null) t0.v = ctx.currentTime; return t0.v; };
  function add(node, kind, ctx) {
    const r = {
      id: list.length, kind, connects: [], freq: [], gain: [],
      q: 0, type: kind === 'osc' ? 'sine' : 'lowpass', detune: 0,
      loop: false, rate: 1, start: null, stop: null, offset: 0,
      samples: null, rateHz: ctx.sampleRate || 48000,
    };
    list.push(r);
    nodes.set(node, r);
    return r;
  }
  function tapParam(param, arr, ctx) {
    const set = param.setValueAtTime.bind(param);
    const exp = param.exponentialRampToValueAtTime.bind(param);
    param.setValueAtTime = (v, t) => { arr.push({ op: 'set', v, t: t - stamp(ctx) }); return set(v, t); };
    param.exponentialRampToValueAtTime = (v, t) => {
      arr.push({ op: 'exp', v: Math.max(1e-5, v), t: t - stamp(ctx) });
      return exp(v, t);
    };
  }
  function tapConnect(node, r) {
    const c = node.connect.bind(node);
    node.connect = dest => {
      if (r.kind === 'osc') { r.type = node.type || 'sine'; r.detune = node.detune ? node.detune.value : 0; }
      if (r.kind === 'filter') { r.type = node.type || 'lowpass'; r.q = node.Q ? node.Q.value : 0.7; }
      if (r.kind === 'noise' && node.buffer) {
        r.loop = !!node.loop;
        r.rate = node.playbackRate ? node.playbackRate.value : 1;
        try { r.samples = new Float32Array(node.buffer.getChannelData(0)); } catch (_) { r.samples = null; }
      }
      r.connects.push(dest && nodes.has(dest) ? nodes.get(dest).id : 'out');
      return c(dest);
    };
  }
  function tapStart(node, r, ctx) {
    const s = node.start.bind(node);
    const p = node.stop.bind(node);
    node.start = (when, off) => {
      r.start = (when == null ? ctx.currentTime : when) - stamp(ctx);
      if (off) r.offset = off;
      if (r.kind === 'osc') r.type = node.type || r.type;
      return s(when, off);
    };
    node.stop = when => { r.stop = (when == null ? ctx.currentTime : when) - stamp(ctx); return p(when); };
  }
  for (const k of names) saved[k] = proto[k];
  proto.createOscillator = function () {
    const n = saved.createOscillator.call(this);
    const r = add(n, 'osc', this);
    tapParam(n.frequency, r.freq, this);
    tapConnect(n, r);
    tapStart(n, r, this);
    return n;
  };
  proto.createGain = function () {
    const n = saved.createGain.call(this);
    const r = add(n, 'gain', this);
    tapParam(n.gain, r.gain, this);
    tapConnect(n, r);
    return n;
  };
  proto.createBufferSource = function () {
    const n = saved.createBufferSource.call(this);
    const r = add(n, 'noise', this);
    tapConnect(n, r);
    tapStart(n, r, this);
    return n;
  };
  proto.createBiquadFilter = function () {
    const n = saved.createBiquadFilter.call(this);
    const r = add(n, 'filter', this);
    tapParam(n.frequency, r.freq, this);
    tapConnect(n, r);
    return n;
  };
  proto.createStereoPanner = function () {
    const n = saved.createStereoPanner.call(this);
    const r = add(n, 'pan', this);
    tapConnect(n, r);
    return n;
  };
  try { run(); }
  finally { for (const k of names) proto[k] = saved[k]; }
  if (!list.length) return null;
  return replay(list);
}

function applyCurve(param, events) {
  let primed = false;
  for (const e of events) {
    const t = Math.max(0, e.t || 0);
    const v = e.op === 'exp' ? Math.max(1e-5, e.v) : e.v;
    if (!primed) {
      param.setValueAtTime(e.op === 'exp' ? Math.max(1e-4, v) : v, Math.max(0, t - 0.001));
      primed = true;
      if (e.op === 'set') continue;
    }
    if (e.op === 'exp') param.exponentialRampToValueAtTime(Math.max(1e-5, v), t);
    else param.setValueAtTime(v, t);
  }
}

async function replay(list) {
  let end = 0.35;
  for (const n of list) {
    if (n.stop != null) end = Math.max(end, n.stop + 0.08);
    for (const e of n.freq) end = Math.max(end, e.t + 0.05);
    for (const e of n.gain) end = Math.max(end, e.t + 0.05);
  }
  end = Math.min(3.2, Math.max(0.4, end));
  const rate = (list[0] && list[0].rateHz) || 48000;
  const off = new OfflineAudioContext(1, Math.ceil(rate * end), rate);
  const made = new Map();
  for (const n of list) {
    let node = null;
    if (n.kind === 'osc') {
      node = off.createOscillator();
      node.type = n.type || 'sine';
      if (n.detune) node.detune.value = n.detune;
      applyCurve(node.frequency, n.freq);
    } else if (n.kind === 'gain') {
      node = off.createGain();
      applyCurve(node.gain, n.gain);
    } else if (n.kind === 'noise') {
      node = off.createBufferSource();
      if (n.samples && n.samples.length) {
        const buf = off.createBuffer(1, n.samples.length, rate);
        buf.copyToChannel(n.samples, 0);
        node.buffer = buf;
      }
      node.loop = !!n.loop;
      node.playbackRate.value = n.rate || 1;
    } else if (n.kind === 'filter') {
      node = off.createBiquadFilter();
      node.type = n.type || 'lowpass';
      node.Q.value = n.q || 0.7;
      applyCurve(node.frequency, n.freq);
    } else if (n.kind === 'pan') {
      node = off.createGain();
    }
    if (node) made.set(n.id, node);
  }
  for (const n of list) {
    const node = made.get(n.id);
    if (!node) continue;
    for (const c of n.connects) {
      if (c === 'out') node.connect(off.destination);
      else if (made.get(c)) node.connect(made.get(c));
    }
    if ((n.kind === 'osc' || n.kind === 'noise') && node.start) {
      const st = Math.max(0, n.start || 0);
      node.start(st, n.offset || 0);
      node.stop(Math.max(st + 0.02, n.stop != null ? n.stop : end));
    }
  }
  const buf = await off.startRendering();
  return { samples: buf.getChannelData(0), rate: buf.sampleRate };
}

export function installAudit(ctx) {
  const {
    engine, ground, rows, byId, FOE_X,
    getBeast, getFoe, getCurrent, select, setMode, playAttack, playHit,
    armShow, setBusy, stepSim, renderNow, soundNames, realFx, setHitWatch, Sound, hear, hasAttack,
  } = ctx;
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  let grabBuf = new Uint8Array(0);

  function hideFoe(v) {
    const foe = getFoe();
    if (foe && foe.root) foe.root.visible = !!v;
  }

  function grab() {
    const gl = engine.renderer.getContext();
    const cvs = engine.renderer.domElement;
    const w = cvs.width, h = cvs.height;
    if (!w || !h || !gl) return null;
    const need = w * h * 4;
    if (grabBuf.length !== need) grabBuf = new Uint8Array(need);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, grabBuf);
    return { w, h, data: grabBuf };
  }

  function modelOf(beast) {
    const root = beast.a && beast.a.g;
    if (!root) return { broken: true };
    root.updateWorldMatrix(true, true);
    const meshes = [];
    let triangles = 0;
    const colourKeys = new Set();
    const lumas = [];
    root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const box = worldBox(o);
      if (!box) return;
      const tris = trisOf(o);
      triangles += tris;
      for (const c of coloursOf(o)) {
        colourKeys.add(quantKey(c[0], c[1], c[2]));
        lumas.push(luma(c[0], c[1], c[2]));
      }
      meshes.push({ box, name: o.name || '' });
    });
    let lmin = 1, lmax = 0;
    for (const L of lumas) { if (L < lmin) lmin = L; if (L > lmax) lmax = L; }
    const contrast = lumas.length ? (lmax - lmin) / Math.max(1e-4, lmax + lmin) : 0;
    const head = worldBox(beast.a.head);
    let legs = null;
    const legRoots = beast.a.legs || [];
    for (const leg of legRoots) {
      const b = worldBox(leg);
      if (!b) continue;
      if (!legs) legs = b.clone();
      else legs.union(b);
    }
    const legSet = new Set(legRoots);
    const body = new THREE.Box3();
    let bodyN = 0;
    root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (beast.a.head && under(o, beast.a.head)) return;
      for (const leg of legSet) if (under(o, leg)) return;
      const b = worldBox(o);
      if (!b) return;
      if (!bodyN) body.copy(b);
      else body.union(b);
      bodyN++;
    });
    const overall = worldBox(root);
    const pad = 0.02;
    let floating = 0;
    const floatNames = [];
    for (let i = 0; i < meshes.length; i++) {
      const a = meshes[i].box.clone().expandByScalar(pad);
      let touch = false;
      for (let j = 0; j < meshes.length; j++) {
        if (i === j) continue;
        if (a.intersectsBox(meshes[j].box.clone().expandByScalar(pad))) { touch = true; break; }
      }
      if (!touch && meshes.length > 1) {
        floating++;
        if (floatNames.length < 8) floatNames.push(meshes[i].name || ('#' + i));
      }
    }
    const feetGap = overall ? round(Math.max(0, overall.min.y)) : null;
    const sunk = overall ? round(Math.min(0, overall.min.y)) : null;
    const headS = head ? sizeOf(head) : null;
    const bodyS = bodyN ? sizeOf(body) : (overall ? sizeOf(overall) : null);
    const legS = legs ? sizeOf(legs) : null;
    const ratio = (a, b) => (a && b && b > 0.02 ? round(a / b) : null);
    return {
      meshes: meshes.length,
      triangles: Math.round(triangles),
      colours: colourKeys.size,
      contrast: round(contrast),
      floating, floatNames,
      feetGap, sunk,
      way: beast.way || '',
      boxes: { head: headS, body: bodyS, legs: legS, overall: overall ? sizeOf(overall) : null },
      ratios: {
        headBody: ratio(headS && headS.y, bodyS && bodyS.y),
        legBody: ratio(legS && legS.y, bodyS && bodyS.y),
      },
    };
  }

  function silhouette(beast) {
    const root = beast.a && beast.a.g;
    if (!root || !engine) return null;
    const saved = [];
    root.traverse(o => { if (o.isMesh) { saved.push([o, o.material, o.castShadow]); o.material = black; o.castShadow = false; } });
    const foeVis = getFoe() && getFoe().root ? getFoe().root.visible : true;
    hideFoe(false);
    const gVis = ground.visible;
    ground.visible = false;
    const scene = engine.scene;
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevShadow = engine.renderer.shadowMap.enabled;
    scene.background = new THREE.Color(0xffffff);
    scene.fog = null;
    engine.renderer.shadowMap.enabled = false;
    const box = worldBox(root) || new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const c = new THREE.Vector3();
    box.getCenter(c);
    const halfW = Math.max(0.15, sz.z * 0.5 * 1.18);
    const halfH = Math.max(0.15, sz.y * 0.5 * 1.18);
    const half = Math.max(halfW, halfH);
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.05, 80);
    cam.position.set(c.x, c.y, c.z + Math.max(sz.x, 1) + 4);
    cam.lookAt(c.x, c.y, c.z);
    cam.up.set(0, 1, 0);
    cam.updateProjectionMatrix();
    const N = 256;
    const rt = new THREE.WebGLRenderTarget(N, N);
    let contour = 0, area = 0;
    try {
      engine.renderer.setRenderTarget(rt);
      engine.renderer.setClearColor(0xffffff, 1);
      engine.renderer.render(scene, cam);
      const buf = new Uint8Array(N * N * 4);
      engine.renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf);
      const ink = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) {
        const o = i * 4;
        if (buf[o] + buf[o + 1] + buf[o + 2] < 600) { ink[i] = 1; area++; }
      }
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          if (!ink[i]) continue;
          const edge = x === 0 || y === 0 || x === N - 1 || y === N - 1
            || !ink[i - 1] || !ink[i + 1] || !ink[i - N] || !ink[i + N];
          if (edge) contour++;
        }
      }
    } finally {
      engine.renderer.setRenderTarget(null);
      engine.renderer.setClearColor(prevBg ? prevBg : 0x000000, 1);
      scene.background = prevBg;
      scene.fog = prevFog;
      engine.renderer.shadowMap.enabled = prevShadow;
      ground.visible = !!gVis;
      hideFoe(foeVis);
      for (const [o, m, sh] of saved) { o.material = m; o.castShadow = !!sh; }
      rt.dispose();
    }
    const ratio = area ? contour / area : 0;
    const iso = area ? contour / Math.sqrt(area) : 0;
    return { contour, area, ratio: round(ratio), iso: round(iso), px: N };
  }

  function analyse(base, frames, hits, draws, programs0, idleCalls) {
    const w = base.w, h = base.h, step = 4;
    let maxMean = 0, maxFrac = 0, maxRight = 0;
    const bins = new Map();
    let weight = 0;
    const stride = w * 4;
    function diffAt(data) {
      let sum = 0, n = 0, changed = 0, right = 0, rightN = 0;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const o = y * stride + x * 4;
          const d = Math.abs(data[o] - base.data[o]) + Math.abs(data[o + 1] - base.data[o + 1]) + Math.abs(data[o + 2] - base.data[o + 2]);
          sum += d;
          n++;
          if (x > w * 0.55) {
            rightN++;
            if (d > 36) right++;
          }
          if (d > 36) {
            changed++;
            const r = data[o] / 255, g = data[o + 1] / 255, b = data[o + 2] / 255;
            const hs = hueSat(r, g, b);
            if (hs.sat >= 0.16 && hs.v >= 0.12) {
              const k = Math.round(hs.h / 12) * 12;
              const wgt = d * hs.sat;
              bins.set(k, (bins.get(k) || 0) + wgt);
              weight += wgt;
            }
          }
        }
      }
      return { mean: n ? sum / n : 0, frac: n ? changed / n : 0, right: rightN ? right / rightN : 0 };
    }
    for (const f of frames) {
      const d = diffAt(f);
      if (d.mean > maxMean) maxMean = d.mean;
      if (d.frac > maxFrac) maxFrac = d.frac;
      if (d.right > maxRight) maxRight = d.right;
    }
    let hue = null, best = 0;
    for (const [k, v] of bins) if (v > best) { best = v; hue = k; }
    const satShare = weight > 0 ? best / weight : 0;
    const programs1 = (engine.renderer.info.programs && engine.renderer.info.programs.length) || programs0;
    let maxCalls = idleCalls;
    for (const c of draws) if (c > maxCalls) maxCalls = c;
    return {
      meanDiff: round(maxMean), changed: round(maxFrac), targetChanged: round(maxRight),
      hue, hueShare: round(satShare),
      draws: { idle: idleCalls, max: maxCalls, added: Math.max(0, maxCalls - idleCalls) },
      programsAdded: Math.max(0, programs1 - programs0),
      hits,
    };
  }

  function colourVs(element, hue, hueShare) {
    const tone = TONE[element] || TONE.wind;
    const rgb = hexRgb(tone.main);
    const want = hueSat(rgb[0], rgb[1], rgb[2]);
    if (hue == null || hueShare < 0.15) {
      return { distance: want.sat < 0.18 ? 0 : 80, elementHue: round(want.h), elementSat: round(want.sat), pale: true };
    }
    let distance = Math.abs(hue - want.h);
    distance = Math.min(distance, 360 - distance);
    if (want.sat < 0.18) distance = 0;
    return { distance: round(distance), elementHue: round(want.h), elementSat: round(want.sat), pale: false };
  }

  async function unlock() {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
  }

  async function oneSound(role, name, species) {
    const base = { role, name };
    if (species) {
      let rendered = null;
      await unlock();
      try {
        rendered = await renderSynth(() => hear(() => Sound.animalQuiet(species, 1)));
      } catch (e) {
        return { ...base, source: 'synth', error: String(e && e.message || e) };
      }
      if (!rendered) {
        await unlock();
        try { rendered = await renderSynth(() => hear(() => Sound.animalQuiet(species, 1))); } catch (_) { /* still blocked */ }
      }
      if (!rendered) return { ...base, source: 'synth', missing: false, blocked: true };
      return { ...base, source: 'synth', ...audioStats(rendered.samples, rendered.rate) };
    }
    const entry = entryOf(name);
    if (entry) {
      const file = pickFile(entry, () => 0);
      try {
        const ab = await fetch('/sfx/' + file).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); });
        const rate = 48000;
        const off = new OfflineAudioContext(1, rate, rate);
        const buf = await off.decodeAudioData(ab.slice(0));
        const ch = buf.getChannelData(0);
        const gain = entry.gain || 1;
        const scaled = new Float32Array(ch.length);
        for (let i = 0; i < ch.length; i++) scaled[i] = ch[i] * gain;
        return { ...base, source: 'sample', file, ...audioStats(scaled, buf.sampleRate) };
      } catch (e) {
        return { ...base, source: 'sample', error: String(e && e.message || e), missing: true };
      }
    }
    if (!Sound.can(name)) return { ...base, source: 'none', missing: true, silent: true, peak: 0, rms: 0, leadMs: 0, lengthMs: 0 };
    let rendered = null;
    await unlock();
    try { rendered = await renderSynth(() => hear(() => Sound.playSynth(name))); }
    catch (e) { return { ...base, source: 'synth', error: String(e && e.message || e) }; }
    if (!rendered) return { ...base, source: 'synth', blocked: true };
    return { ...base, source: 'synth', ...audioStats(rendered.samples, rendered.rate) };
  }

  function shot(angle) {
    const beast = getBeast();
    const spec = ANGLES[angle] || ANGLES.front;
    if (!beast || !engine) return { error: 'no beast' };
    const foeVis = getFoe() && getFoe().root ? getFoe().root.visible : true;
    hideFoe(false);
    if (ctx.endShot) ctx.endShot();
    // (the template sheet's views show the bare model: a Linh Thú's aura is its own effect)
    const auras = [];
    if (spec.dist) beast.root.traverse(o => { if (o !== beast.a.g && o.visible && ((o.name || '').startsWith('spirit-aura') || (beast.aura && o === beast.aura.g))) { auras.push(o); o.visible = false; } });
    const scene = engine.scene;
    const prevFog = scene.fog ? { near: scene.fog.near, far: scene.fog.far } : null;
    if (scene.fog) { scene.fog.near = 40; scene.fog.far = 180; }
    const cam = engine.camera;
    const oldAspect = cam.aspect, oldFov = cam.fov;
    const N = 384;
    const rt = new THREE.WebGLRenderTarget(N, N);
    try {
      ctx.setYawPitch(spec.yaw, spec.pitch);
      ctx.frameBeast(beast, spec.dist);
      cam.aspect = 1;
      cam.fov = 36;
      cam.updateProjectionMatrix();
      renderNow();
      if (scene.fog) { scene.fog.near = 50; scene.fog.far = 200; }
      engine.renderer.setRenderTarget(rt);
      engine.renderer.render(scene, cam);
      const buf = new Uint8Array(N * N * 4);
      engine.renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf);
      engine.renderer.setRenderTarget(null);
      return { angle, w: N, h: N, png: pngOf(buf, N, N) };
    } finally {
      engine.renderer.setRenderTarget(null);
      cam.aspect = oldAspect;
      cam.fov = oldFov;
      cam.updateProjectionMatrix();
      if (prevFog && scene.fog) { scene.fog.near = prevFog.near; scene.fog.far = prevFog.far; }
      hideFoe(foeVis);
      for (const o of auras) o.visible = true;
      rt.dispose();
    }
  }

  async function play(kind) {
    const id = getCurrent();
    const row = byId.get(id);
    if (!row || !engine) return { none: true, reason: 'no row' };
    const fx = realFx(id);
    const wantSkill = kind !== 'attack' && !!fx;
    if (kind === 'attack' && (!getBeast() || !hasAttack())) return { none: true, reason: 'no attack' };
    if (!wantSkill && kind !== 'attack') return { none: true, reason: 'no skill' };
    setBusy(true);
    ctx.resetSim();
    // A grey floor while the colour is read: a skill tints or darkens the grass, and its hue (green, 96°) then read as the skill's own
    const grass = ground.material;
    ground.material = kit.mat(0x9a9a9a);
    const hits = [];
    setHitWatch((el, at) => {
      const p = at || {};
      hits.push({
        t: ctx.simTime(), el: el || '',
        x: round(p.x || 0), y: round(p.y || 0), z: round(p.z || 0),
        dist: round(Math.hypot((p.x || 0) - FOE_X, (p.y || 0) - 0.4, (p.z || 0))),
      });
    });
    const programs0 = (engine.renderer.info.programs && engine.renderer.info.programs.length) || 0;
    let job = null;
    try {
      if (wantSkill) {
        job = armShow(true, true);
        if (!job) return { none: true, reason: 'empty show' };
        renderNow();
      } else {
        playAttack();
        renderNow();
      }
      const baseGrab = grab();
      if (!baseGrab) return { error: 'no pixels' };
      const base = { w: baseGrab.w, h: baseGrab.h, data: baseGrab.data.slice(0) };
      const idleCalls = engine.drawStats ? engine.drawStats().calls : (engine.renderer.info.render.calls || 0);
      if (job) job.spawn();
      const frames = [];
      const draws = [];
      const t0 = performance.now();
      let guard = 0;
      while (guard++ < 160) {
        stepSim(1 / 20);
        const g = grab();
        if (g) frames.push(g.data.slice(0));
        const calls = engine.drawStats ? engine.drawStats().calls : 0;
        draws.push(calls);
        const clipOn = ctx.clipOn();
        const fxOn = ctx.fxOn();
        const elapsed = ctx.simTime();
        if (elapsed > 0.35 && !clipOn && !fxOn) break;
        if (elapsed > 4.6) break;
        if (guard % 24 === 0) await new Promise(r => setTimeout(r, 0));
      }
      const pic = analyse(base, frames, hits, draws, programs0, idleCalls);
      const element = (fx && fx.element) || '';
      let expectHit = false;
      if (fx && wantSkill) {
        try {
          const plan = planOf(fx.recipe, fx.element);
          expectHit = !!(plan && (plan.impact || plan.hit !== undefined));
        } catch (_) { expectHit = false; }
      }
      const colour = element ? colourVs(element, pic.hue, pic.hueShare) : null;
      const hit = hits[0] || null;
      return {
        kind: wantSkill && fx ? 'skill' : 'attack',
        recipe: fx && wantSkill ? fx.recipe : '',
        element, tier: fx && wantSkill ? fx.tier : 0,
        expectHit,
        durationMs: Math.round(ctx.simTime() * 1000),
        onHit: hit,
        onHitInside: !!(hit && hit.t >= 0 && hit.t <= ctx.simTime() + 0.02),
        onHitNear: !!(hit && hit.dist <= 0.85),
        draws: pic.meanDiff > 0,
        meanDiff: pic.meanDiff, changed: pic.changed, targetChanged: pic.targetChanged,
        hue: pic.hue, colour,
        drawCalls: pic.draws, programsAdded: pic.programsAdded,
        ms: Math.round(performance.now() - t0),
      };
    } finally {
      ground.material = grass;
      setHitWatch(null);
      setBusy(false);
    }
  }

  window.__audit = {
    ready: true,
    list() {
      return rows.map(r => ({
        id: r.id, name: r.name, tags: r.tags.slice(), element: r.el || '', rarity: r.rarity,
        group: r.tags.includes('spirit') ? 'spirit' : 'ordinary',
      }));
    },
    show(id) {
      if (!byId.has(id)) return { id, ok: false, missing: true };
      select(id);
      setBusy(true);
      try { for (let i = 0; i < 4; i++) stepSim(1 / 30); }
      finally { setBusy(false); }
      const beast = getBeast();
      return { id, ok: !!beast, broken: !beast, name: byId.get(id).name };
    },
    pose(name, t0) {
      if (Number.isFinite(t0) && getBeast()) getBeast().t = t0; // (the beast's own clock: two pages shot at the same moment of the pose)
      if (name === 'attack') playAttack();
      else if (name === 'hit') playHit();
      else setMode(name || 'idle');
      setBusy(true);
      try { for (let i = 0; i < 4; i++) stepSim(1 / 30); }
      finally { setBusy(false); }
      return { pose: name, ok: !!getBeast() };
    },
    async play(kind) { return play(kind || 'skill'); },
    measure() {
      const beast = getBeast();
      if (!beast) return { broken: true };
      setMode('idle');
      setBusy(true);
      try {
        for (let i = 0; i < 5; i++) stepSim(1 / 30);
        const model = modelOf(beast);
        model.silhouette = silhouette(beast);
        return model;
      } finally { setBusy(false); }
    },
    shot(angle) { return shot(angle || 'front'); },
    /** The far level (game/far-lod.js, as the animal batch draws it) on the shown beast, or back to near. */
    lod(far) {
      const beast = getBeast();
      if (!beast) return { error: 'no beast' };
      const ms = [];
      beast.a.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.name !== 'spirit-aura' && o.geometry) ms.push(o); });
      for (const o of ms) if (!o.userData.near) o.userData.near = o.geometry;
      const fs = far ? farGeos(ms.map(o => o.userData.near), modelRadius(beast.a.g)) : null;
      ms.forEach((o, i) => { o.geometry = fs ? fs[i] : o.userData.near; });
      return { parts: ms.length };
    },
    /** Numbers for the score card: triangles near / far, meshes, materials, the rig's handles, every pose run. */
    card() {
      const beast = getBeast();
      if (!beast) return { broken: true };
      const a = beast.a, mats = new Set(), ms = [];
      a.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.name !== 'spirit-aura') ms.push(o); });
      const fs = farGeos(ms.map(o => o.userData.near || o.geometry), modelRadius(a.g));
      let near = 0, far = 0, bones = ms.length, farBones = 0;
      const meshes = ms.length;
      ms.forEach((o, i) => {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid));
        near += gTris(o.userData.near || o.geometry);
        if (!isEmptyFar(fs[i])) { far += gTris(fs[i]); farBones++; }
      });
      const skins = (a.g._rigidSkins || []).length;
      const rig = { head: !!a.head, legs: (a.legs || []).length, tail: !!a.tail, legH: a.legH > 0 ? +a.legH.toFixed(3) : 0 };
      const poses = {};
      for (const p of ['idle', 'walk', 'run', 'eat', 'rest', 'sleep', 'attack', 'hit']) {
        try {
          if (p === 'attack') playAttack(); else if (p === 'hit') playHit(); else setMode(p);
          setBusy(true);
          for (let i = 0; i < 6; i++) stepSim(1 / 30);
          poses[p] = getBeast() === beast && !beast.poseBroken ? 'ok' : 'broken';
        } catch (e) { poses[p] = 'error: ' + e.message; } finally { setBusy(false); }
      }
      setMode('idle');
      return { near, far, meshes, materials: mats.size, skins, bones, farBones, rig, poses };
    },
    async sounds() {
      const id = getCurrent();
      const names = soundNames(id);
      const fx = realFx(id);
      const row = byId.get(id);
      const jobs = [];
      if (names.attack) jobs.push(['attack', names.attack, '']);
      if (names.hit && names.hit !== names.attack) jobs.push(['hit', names.hit, '']);
      jobs.push(['cry', 'call', id]);
      if (fx && row && row.tags.includes('spirit')) {
        jobs.push(['cast', 'skill_' + fx.element + '_cast', '']);
        jobs.push(['impact', 'skill_' + fx.element + '_impact', '']);
      }
      const out = [];
      for (const [role, name, species] of jobs) out.push(await oneSound(role, name, species));
      return out;
    },
  };
}
