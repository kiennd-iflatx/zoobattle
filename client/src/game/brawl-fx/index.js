/**
 * Brawl effects (game/brawl-fx): the shared look of beasts fighting, for the Cà Khịa brawls and later the battle. No game
 * logic, no server, no numbers (look.js), no player text (the host passes every word in), no sound (a callback).
 *
 *   const fx = createBrawlFx({ root, toonMat: kit.toonMat, quality: 'low'|'medium'|'high', look, onSound, onShake });
 *   fx.cloud(members, { x, z, words, onBlow })  the Tom & Jerry dust cloud over a set of beasts (members vanish into it,
 *        limbs / stars / words pop out); handle { join(a, color), leave(a), burst(), alive, size }; leaving restores the beast
 *   fx.blow(a, kind, { toward, onStrike })      wind-up -> strike -> recover of bite|ram|spit|dive|stomp (onStrike fires once)
 *   fx.hit(victim, hitter, kind, { word, wordColor })  white flash + freeze + dust/sparks + knock by the weight difference (+ tumble)
 *   fx.dizzy(a, sec)                            stars circling over a beaten one, a slow sway
 *   fx.word(text, x, y, z, k, tint)             a pop word (tint: a CSS colour)          fx.spit(from, to, { sec, onLand })  a blob in flight
 *   fx.update(dt)  once a frame, then the host poses its beasts (AnimalAI.pose), then fx.apply(): our offsets on top
 *   fx.frozen(a)                                the host may skip a's pose for the hit-freeze frames
 *   fx.release(a)                               a beast left (removed from the room): it is undone and forgotten
 *   fx.weigh(a, mass) · fx.grow(a, k) · fx.hop(a, vy) · fx.fold(a)   its mass for the knock, a scale-up eased to k (restored on
 *        release), a little hop (no dust), a finished knock slide made its own place (the host moves it from there on)
 *   ./fighter.js: the battle's fight choreography on top of this (approach, back off, lunge, chains, circling, skill bursts)
 *   fx.stats()  { pieces, drawn, words, clouds, beasts }          fx.dispose()  frees every mesh, texture, listener
 * A beast is any model { g: Group (heading in g.rotation.y, forward = +x) }; the white flash shows on batched animals (a._flash).
 * One instanced mesh per kind for the whole scene, pooled, nothing at module level that holds a world.
 */
import * as THREE from 'three';
import { fxImpact, fxSparks, fxPuffs } from '../fx.js';
import { mergeLook, budgetFor } from './look.js';
import { BLOW, blowPose, blowSeconds, knockOf } from './blows.js';
import { createPieces } from './pieces.js';
import { createWords } from './words.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _box = new THREE.Box3(), _sz = new THREE.Vector3();

export function createBrawlFx({ root, toonMat, quality = 'medium', look: over, onSound = null, onShake = null } = {}) {
  const L = mergeLook(over), B = budgetFor(quality);
  const pieces = createPieces(root, toonMat, B, L), words = createWords(root, B.words, L);
  const beasts = new Map(), clouds = [], shots = [];
  let time = 0, dead = false;
  const sound = (name, info) => { if (onSound) onSound(name, info); };
  const shake = k => { if (onShake) onShake(k); };

  /** The per-beast state, made on first use (its size measured once). */
  function st(a) {
    let s = beasts.get(a);
    if (s) return s;
    _box.setFromObject(a.g); _box.getSize(_sz);
    s = { a, h: Math.max(0.5, _sz.y), rad: Math.max(0.3, Math.max(_sz.x, _sz.z) / 2), mass: a.mass || Math.max(0.2, (a.s || 1) ** 2),
      blow: null, lean: 0, fwd: 0, lift: 0, squash: 0, ox: 0, oz: 0, oy: 0, vx: 0, vz: 0, vy: 0, tumble: 0, spin: 0, flash: 0, freeze: 0,
      dizzy: 0, dizzyT: 0, cloud: null, hidden: false, wasVisible: true, ax: 0, az: 0, ay: 0, baseY: 0, sy: 0, base: null, mark: null, grow: 1, growTo: 1, hopping: false };
    beasts.set(a, s);
    return s;
  }
  const grounded = s => s.oy <= 0.001 && s.vy <= 0;
  const heading = a => a.g.rotation.y;

  /* ── a blow ─────────────────────────────────────────────── */
  function blow(a, kind, o = {}) {
    if (dead || !BLOW[kind] || !a || !a.g) return false;
    const s = st(a);
    if (s.cloud || s.dizzy > 0 || !grounded(s)) return false;
    s.blow = { kind, t: 0, struck: false, onStrike: o.onStrike || null };
    const to = o.toward && (o.toward.g ? o.toward.g.position : o.toward);
    if (to) { const p = a.g.position; a.g.rotation.y = Math.atan2(-(to.z - p.z), to.x - p.x); }
    return true;
  }

  /* ── a hit ──────────────────────────────────────────────── */
  function hit(v, u, kind, o = {}) {
    if (dead || !v || !v.g) return null;
    const K = BLOW[kind] || BLOW.bite, H = L.hit, s = st(v), su = u ? st(u) : null;
    s.flash = H.flash; s.freeze = Math.max(s.freeze, K.strong ? H.freezeStrong : H.freeze);
    if (su) su.freeze = Math.max(su.freeze, K.strong ? H.freezeStrong : H.freeze);
    const vp = v.g.position, up = u ? u.g.position : { x: vp.x - 1, z: vp.z };
    let dx = vp.x - up.x, dz = vp.z - up.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const kn = knockOf(kind, su ? su.mass : s.mass, s.mass, { x: dx, z: dz }, L);
    s.vx = kn.vx; s.vz = kn.vz;
    if (kn.tumble && grounded(s) && !s.cloud) {
      s.vy = kn.vy; s.oy = Math.max(s.oy, 0.02); s.blow = null; s.lean = s.fwd = s.lift = 0;
      s.spin = (Math.random() < 0.5 ? -1 : 1) * rnd(H.spin[0], H.spin[1]);
    }
    const cy = Math.max(0.5, vp.y + s.h * 0.6);
    fxImpact(vp.x - dx * s.rad * 0.5, cy, vp.z - dz * s.rad * 0.5, { dir: { x: dx, z: dz }, size: K.strong ? 1.3 : 0.8, big: K.strong });
    if (K.strong) {
      fxSparks((vp.x + up.x) / 2, cy, (vp.z + up.z) / 2, { count: Math.round(10 * B.sparks), color: o.sparkColor || 0xffd23f, speed: 5, up: 3.5, dur: 0.55, size: 1.3, min: 0 });
      shake(kind === 'stomp' ? H.shakeStomp : H.shake);
    }
    if (o.word) words.pop(o.word, (vp.x + up.x) / 2, cy + 1, (vp.z + up.z) / 2, K.strong ? 1.1 : 0.8, o.wordColor || null);
    sound(K.sound, { strong: K.strong, hitter: u, victim: v });
    return { ...kn, strong: K.strong };
  }

  function dizzy(a, sec = L.dizzy.sec) {
    if (dead || !a || !a.g) return;
    const s = st(a);
    s.dizzy = s.dizzyT = Math.max(0, sec); s.blow = null;
    sound('dizzy', { victim: a });
  }

  const word = (text, x, y, z, k = 1, tint = null) => { if (!dead) words.pop(text, x, y, z, k, tint); };

  function spit(from, to, o = {}) {
    if (dead || shots.length >= B.shots) return false;
    shots.push({ from: { x: from.x, y: from.y || 1, z: from.z }, to: { x: to.x, y: to.y || 0.5, z: to.z }, t: 0, sec: o.sec || L.spit.sec, onLand: o.onLand || null });
    return true;
  }

  /* ── the dust cloud ─────────────────────────────────────── */
  function hide(s, on) {
    if (on && !s.hidden) { s.wasVisible = s.a.g.visible; s.a.g.visible = false; s.hidden = true; }
    else if (!on && s.hidden) { s.a.g.visible = s.wasVisible; s.hidden = false; }
  }
  function cloud(members = [], o = {}) {
    const C = L.cloud;
    const c = { alive: true, x: 0, z: 0, r: C.minR, t: 0, tick: 0.2, members: new Map(), limbs: [], words: o.words || [], onBlow: o.onBlow || null, fixed: o.x !== undefined };
    if (dead || clouds.length >= B.clouds) { c.alive = false; return cloudHandle(c, false); }
    c.x = o.x || 0; c.z = o.z || 0;
    clouds.push(c);
    for (const m of members) join(c, m.a || m, m.color);
    if (!c.fixed) centre(c);
    sound('cloud', { x: c.x, z: c.z });
    fxPuffs(c.x, c.z, { count: Math.round(10 * B.sparks), y: 0.8, spread: 1.6, color: L.dust.puffColor, dur: 0.6 });
    return cloudHandle(c, true);
  }
  function cloudHandle(c, ok) {
    return { get alive() { return c.alive; }, get size() { return c.members.size; }, join: (a, color) => ok && c.alive && join(c, a, color), leave: a => leave(c, a, false), burst: () => burst(c), get x() { return c.x; }, get z() { return c.z; } };
  }
  function centre(c) {
    if (!c.members.size) return;
    let x = 0, z = 0;
    for (const a of c.members.keys()) { x += a.g.position.x; z += a.g.position.z; }
    c.x = x / c.members.size; c.z = z / c.members.size;
  }
  function join(c, a, color = 0xd8a060) {
    if (!c.alive || !a || !a.g || c.members.size >= L.cloud.maxMembers) return false;
    const s = st(a);
    if (s.cloud) return false;
    s.cloud = c; s.blow = null; s.lean = s.fwd = s.lift = 0; hide(s, true);
    c.members.set(a, color);
    c.r = Math.min(L.cloud.maxR, L.cloud.minR + c.members.size * L.cloud.perMember);
    return true;
  }
  /** A beast steps out of the cloud: it hops away from the middle (a burst) or just reappears (it left the room). */
  function leave(c, a, hop) {
    if (!c.members.delete(a)) return;
    const s = beasts.get(a);
    if (!s) return;
    s.cloud = null; hide(s, false);
    if (hop) {
      const ang = rnd(0, Math.PI * 2);
      s.vx = Math.cos(ang) * L.cloud.hopOut; s.vz = Math.sin(ang) * L.cloud.hopOut; s.vy = L.cloud.hop; s.oy = 0.05; s.spin = 0;
    }
  }
  function burst(c) {
    if (!c.alive) return;
    c.alive = false;
    fxPuffs(c.x, c.z, { count: Math.round(14 * B.sparks) + 2, y: 1, spread: 2, color: L.dust.puffColor, dur: 0.7, rise: 1 });
    sound('poof', { x: c.x, z: c.z });
    for (const a of [...c.members.keys()]) leave(c, a, true);
    const i = clouds.indexOf(c);
    if (i >= 0) clouds.splice(i, 1);
  }
  function stepCloud(c, dt) {
    const C = L.cloud;
    c.t += dt; c.tick -= dt;
    for (const a of [...c.members.keys()]) if (!a.g.parent) { c.members.delete(a); beasts.delete(a); } // removed from the room
    if (!c.members.size) { burst(c); return; }
    if (!c.fixed) centre(c);
    if (c.tick <= 0) {
      c.tick = C.blowEvery * rnd(0.7, 1.3);
      const list = [...c.members.keys()], hitter = pick(list), victim = pick(list);
      if (c.onBlow) c.onBlow(hitter, victim);
      sound('bop', { x: c.x, z: c.z });
      if (c.words.length && Math.random() < B.wordChance) { const a = rnd(0, Math.PI * 2); words.pop(pick(c.words), c.x + Math.cos(a) * c.r, 1.2 + rnd(0, 1.2), c.z + Math.sin(a) * c.r, 0.8); }
      if (Math.random() < 0.3) shake(0.08);
      if (c.limbs.length < Math.max(1, Math.floor(B.limbs / B.clouds))) c.limbs.push({ a: rnd(0, Math.PI * 2), y: rnd(0.4, 1.6), t: 0, life: rnd(...C.limbLife), color: c.members.get(hitter), len: rnd(...C.limbLen) });
    }
  }
  function drawCloud(c) {
    const D = L.dust, k = Math.min(1, c.t * D.grow), R = c.r * k, t = time;
    const n = Math.min(D.puffs, Math.floor(B.puffs / B.clouds));
    for (let j = 0; j < n; j++) {
      const a = j * 0.63 + t * (j % 2 ? 2.6 : -2.1), w = 0.75 + 0.25 * Math.sin(t * 11 + j * 2);
      const sz = R * (D.base + 0.1 * Math.sin(t * 15 + j)) * w;
      _q.setFromEuler(_e.set(t * 3 + j, t * 2 + j * 0.7, 0));
      pieces.puff.add(c.x + Math.cos(a) * R * D.ring, R * 0.7 + Math.sin(a * 1.7 + t * 4) * R * 0.3 + 0.2, c.z + Math.sin(a) * R * D.ring, sz, sz * 0.9, sz, _q, D.colors[j % D.colors.length]);
    }
    for (let j = c.limbs.length - 1; j >= 0; j--) {
      const m = c.limbs[j];
      if (m.t > m.life) { c.limbs.splice(j, 1); continue; }
      const out = Math.sin((m.t / m.life) * Math.PI) * m.len;
      _q.setFromEuler(_e.set(0, -m.a, Math.sin(t * 30 + j) * 0.3));
      pieces.limb.add(c.x + Math.cos(m.a) * (R * 0.6 + out * 0.5), m.y, c.z + Math.sin(m.a) * (R * 0.6 + out * 0.5), 0.3 + out, 0.22, 0.22, _q, m.color);
    }
    for (let j = 0; j < L.dizzy.stars; j++) {
      const a = t * L.dizzy.spin + j * 2.1;
      _q.setFromEuler(_e.set(0, t * 5, 0));
      pieces.star.add(c.x + Math.cos(a) * R * 0.7, R * 1.45 + 0.3, c.z + Math.sin(a) * R * 0.7, 1, 1, 1, _q);
    }
  }

  /* ── one frame ──────────────────────────────────────────── */
  function update(dt) {
    if (dead) return;
    dt = Math.min(0.05, Math.max(0, dt || 0)); // a hidden tab's long gap never jumps the effects
    time += dt;
    const G = L.hit.gravity, drag = L.hit.drag;
    for (const [a, s] of beasts) {
      if (!a.g.parent && !s.cloud) { release(a); continue; }
      s.flash = Math.max(0, s.flash - dt);
      if (s.freeze > 0) { s.freeze -= dt; continue; } // the hit-freeze: everything on this beast waits
      if (s.blow) {
        s.blow.t += dt;
        const p = blowPose(s.blow.kind, s.blow.t);
        if (p.phase === 'done') { s.blow = null; s.lean = s.fwd = s.lift = s.squash = 0; }
        else {
          s.lean = p.lean; s.fwd = p.fwd * s.rad; s.lift = p.lift * s.h * 0.5; s.squash = p.squash;
          if (p.struck && !s.blow.struck) { s.blow.struck = true; sound('swing', { a, kind: s.blow.kind }); if (s.blow.onStrike) s.blow.onStrike(s.blow.kind); }
        }
      }
      // knock: slide / flight / tumble / landing, as offsets on the beast's own position
      if (s.vx || s.vz || s.vy || s.oy > 0) {
        s.ox += s.vx * dt; s.oz += s.vz * dt;
        if (s.oy > 0 || s.vy > 0) {
          s.vy -= G * dt; s.oy += s.vy * dt; s.tumble += s.spin * dt;
          if (s.oy <= 0) {
            s.oy = 0; s.vy = 0; s.tumble = 0; s.spin = 0;
            if (s.hopping) { s.hopping = false; s.squash = 0.25; } // (a little hop lands quietly)
            else { s.squash = 0.6; fxPuffs(a.g.position.x + s.ox, a.g.position.z + s.oz, { count: 3, y: 0.15, spread: 0.6, dur: 0.4 }); sound('land', { a }); }
          }
        } else { const k = Math.max(0, 1 - drag * dt); s.vx *= k; s.vz *= k; if (Math.abs(s.vx) + Math.abs(s.vz) < 0.05) s.vx = s.vz = 0; }
      }
      if (s.squash && !s.blow && s.oy <= 0) s.squash *= Math.max(0, 1 - 12 * dt);
      if (s.dizzy > 0) { s.dizzy -= dt; if (s.dizzy <= 0) s.dizzy = 0; }
      if (s.grow !== s.growTo) { const d = s.growTo - s.grow; s.grow = Math.abs(d) < 0.002 ? s.growTo : s.grow + d * Math.min(1, dt * 4); }
    }
    for (let i = clouds.length - 1; i >= 0; i--) if (clouds[i]) stepCloud(clouds[i], dt);
    for (const c of clouds) for (const m of c.limbs) m.t += dt;
    for (let i = shots.length - 1; i >= 0; i--) { const sh = shots[i]; sh.t += dt; if (sh.t >= sh.sec) { shots.splice(i, 1); fxPuffs(sh.to.x, sh.to.z, { count: 3, y: 0.3, spread: 0.5, dur: 0.4 }); if (sh.onLand) sh.onLand(sh.to); } }
    words.update(dt);
    // draw: every kind rebuilt, each ONE instanced mesh
    pieces.begin();
    for (const c of clouds) drawCloud(c);
    for (const s of beasts.values()) {
      if (s.dizzy > 0 && s.a.g.parent) {
        const p = s.a.g.position;
        for (let j = 0; j < L.dizzy.stars; j++) {
          const ang = time * L.dizzy.spin + j * ((Math.PI * 2) / L.dizzy.stars);
          _q.setFromEuler(_e.set(0, time * 5, 0));
          pieces.star.add(p.x + s.ox + Math.cos(ang) * L.dizzy.radius * s.rad * 1.6, p.y + s.h + 0.25, p.z + s.oz + Math.sin(ang) * L.dizzy.radius * s.rad * 1.6, 1, 1, 1, _q);
        }
      }
    }
    for (const sh of shots) {
      const k = sh.t / sh.sec, y = sh.from.y + (sh.to.y - sh.from.y) * k + Math.sin(k * Math.PI) * L.spit.arc;
      pieces.shot.add(sh.from.x + (sh.to.x - sh.from.x) * k, y, sh.from.z + (sh.to.z - sh.from.z) * k, L.spit.size, L.spit.size, L.spit.size, null, 0xb6e24a);
    }
    pieces.end();
  }

  /** Our offsets on top of the host's pose of this frame (call after AnimalAI.pose). Position x/z are undone and redone (the host moves
   *  them relatively); y / scale are re-based when the host rewrote them, undone when it did not. */
  function apply() {
    if (dead) return;
    for (const s of beasts.values()) {
      const g = s.a.g, p = g.position;
      const h = heading(s.a), tx = s.ox + Math.cos(h) * s.fwd, tz = s.oz - Math.sin(h) * s.fwd; // (forward = +x turned by the heading)
      p.x += tx - s.ax; p.z += tz - s.az; s.ax = tx; s.az = tz;
      if (s.mark !== null && p.y === s.mark) p.y = s.baseY; // the host did not repose: undo our lift
      s.baseY = p.y;
      p.y = s.baseY + s.oy + s.lift; s.mark = p.y;
      const sc = g.scale;
      if (s.base && sc.y === s.sy) sc.set(s.base.x, s.base.y, s.base.z);
      s.base = s.base || new THREE.Vector3();
      s.base.copy(sc);
      const sq = s.squash, k = s.grow;
      if (sq || k !== 1) sc.set(sc.x * k * (1 + sq * 0.25), sc.y * k * (1 - sq * 0.35), sc.z * k * (1 + sq * 0.25));
      s.sy = sc.y;
      g.rotation.z = s.lean + (s.oy > 0 ? s.tumble : 0) + (s.dizzy > 0 ? Math.sin(time * 6) * L.dizzy.sway : 0);
      s.a._flash = s.flash > 0 ? L.hit.flashK : 0;
    }
  }

  function release(a) {
    const s = beasts.get(a);
    if (!s) return;
    if (s.cloud) s.cloud.members.delete(a);
    hide(s, false);
    const p = a.g.position;
    p.x -= s.ax; p.z -= s.az; if (s.mark !== null && p.y === s.mark) p.y = s.baseY;
    if (s.base && a.g.scale.y === s.sy) a.g.scale.copy(s.base);
    a.g.rotation.z = 0; a._flash = 0;
    beasts.delete(a);
  }

  /** Its mass (the knock by the weight difference); a scale-up eased to k (1: back); a little hop; a finished slide made its own place. */
  function weigh(a, mass) { if (!dead && a && a.g && mass > 0) st(a).mass = mass; }
  function grow(a, k = 1) { if (!dead && a && a.g) st(a).growTo = Math.max(0.5, Math.min(1.5, k)); }
  function hop(a, vy = 2.5) {
    if (dead || !a || !a.g) return false;
    const s = st(a);
    if (s.cloud || s.dizzy > 0 || !grounded(s) || s.freeze > 0) return false;
    s.vy = vy; s.oy = 0.01; s.spin = 0; s.hopping = true;
    return true;
  }
  function fold(a) {
    const s = beasts.get(a);
    if (!s || s.vx || s.vz || s.oy > 0 || s.vy > 0 || (!s.ox && !s.oz)) return false;
    s.ax -= s.ox; s.az -= s.oz; s.ox = s.oz = 0; // (where it was knocked to is now its own place: release keeps it there)
    return true;
  }

  function dispose() {
    if (dead) return;
    for (const a of [...beasts.keys()]) release(a);
    clouds.length = shots.length = 0;
    words.dispose(); pieces.dispose();
    dead = true;
  }

  return {
    /** The camera shake of a code-named skill's beat (0..1) and a hit-stop of `sec` on a beast. */
    shake, stop: (a, sec) => { const s = beasts.get(a); if (s) s.freeze = Math.max(s.freeze, Math.min(0.12, sec || 0)); },
    cloud, blow, hit, dizzy, word, spit, update, apply, release, dispose, blowSeconds, weigh, grow, hop, fold,
    frozen: a => { const s = beasts.get(a); return !!s && s.freeze > 0; },
    busy: a => { const s = beasts.get(a); return !!s && (!!s.blow || s.dizzy > 0 || !!s.cloud || (s.oy > 0 && !s.hopping)); },
    /** In the air from a hit / knocked sliding / in a cloud / dizzy: it cannot act now. */
    down: a => { const s = beasts.get(a); return !!s && (s.dizzy > 0 || !!s.cloud || (s.oy > 0 && !s.hopping) || !!(s.vx || s.vz) || s.freeze > 0); },
    inCloud: a => { const s = beasts.get(a); return !!(s && s.cloud); },
    stats: () => ({ pieces: pieces.pieces, drawn: pieces.drawn, words: words.live, clouds: clouds.length, beasts: beasts.size, shots: shots.length }),
    get disposed() { return dead; },
  };
}
export { BLOW_KINDS } from './blows.js';
export { BUDGET, LOOK } from './look.js';
