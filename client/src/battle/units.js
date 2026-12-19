/**
 * The beasts of the battle: how each is built (its zoo model, sized by its card's weight, the guards in a red band),
 * how it thinks (by its card's role), moves (the shared distance map, separation, the house and posts as blocks), and
 * fights (the 5 blows: bite, ram, spit, dive, stomp), how it is hit (white flash, a 50 / 80 ms freeze, knocked away by
 * the weight difference), and how it leaves (dizzy with stars, then a puff of smoke: nobody dies).
 *
 * Every beast is a world animal with a rigid skin, drawn by the animal batch (one draw call for all of them); its
 * model hangs under two groups of ours: `root` (place, heading) and `body` (lean, lunge, tumble, squash), which turn
 * about the middle of its box. The zoo's animal faces +x: heading h faces (cos h, -sin h).
 */
import * as THREE from 'three';
import { Registry } from '../engine/registry.js';
import { B } from '../engine/kit.js';
import { cardOf } from '@shared/creature-card';
import { AnimalAI } from '../game/ai.js';
import { mergeAnimalParts } from '../game/part-merge.js';
import { rigidSkin } from '../game/rigid-skin.js';
import { HANH_HEX } from '../game/wild-beast/beast-body.js';
import { fxImpact, fxPuffs, fxRing, fxSparks, fxStars } from '../game/fx.js';
import { impact as skillImpact, playSkillFx } from '../game/skill-fx/index.js';
import { LAYOUT, SIZE, TUNE, PAINT } from './config.js';
import { HOUSE } from './house.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const headingTo = (dx, dz) => Math.atan2(-dz, dx);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const GUARD_RED = 0xd8342a;

/** The blow a beast fights with, by its card. */
export function roleOf(card) {
  if (card.body.way === 'fly') return 'bird';
  return { tank: 'tank', skirmisher: 'runner', pack: 'pack', support: 'support', control: 'ranged' }[card.role] || 'fighter';
}
const BLOW = {
  //        windup  strike  recover  dmg×  knock  up   freeze(s)  reach+
  bite:   { w: 0.09, s: 0.07, r: 0.07, dmg: 0.8, kb: 1.4, up: 0.4, stop: 0.05, sound: 'bt_bite' },   // ×2 light, then the 3rd is the big one
  heavy:  { w: 0.09, s: 0.07, r: 0.10, dmg: 2.0, kb: 7.0, up: 3.6, stop: 0.08, sound: 'bt_ram' },    // (the 3rd bite of a chain)
  charge: { w: 0.10, s: 0.18, r: 0.12, dmg: 1.5, kb: 7.0, up: 3.8, stop: 0.08, sound: 'bt_ram' },    // the first clash: a running crash
  ram:    { w: 0.22, s: 0.16, r: 0.14, dmg: 1.45, kb: 7.5, up: 4.5, stop: 0.08, sound: 'bt_ram' },
  spit:   { w: 0.14, s: 0.04, r: 0.12, dmg: 0.85, kb: 2.2, up: 0.8, stop: 0.05, sound: 'bt_spit' },
  dive:   { w: 0.20, s: 0.16, r: 0.26, dmg: 1.1, kb: 3.6, up: 1.4, stop: 0.06, sound: 'bt_dive' },
  land:   { w: 0, s: 0, r: 0, dmg: 0.7, kb: 5.0, up: 2.8, stop: 0.05, sound: 'bt_land' },                 // a drop on top of foes
  smite:  { w: 0, s: 0, r: 0, dmg: 1.0, kb: 6.0, up: 4.2, stop: 0.08, sound: 'bt_land' },                 // the player's bolt
  stomp:  { w: 0.26, s: 0.10, r: 0.18, dmg: 1.2, kb: 6.5, up: 3.5, stop: 0.08, sound: 'bt_stomp' },
};
export { BLOW };

export function createUnits(ctx) {
  const { world, root: sceneRoot, house, flow, posts, sound } = ctx;
  const units = [];
  let nextId = 1;
  /** The attackers' frenzy (the viewer's combo): faster, harder, quicker blows. */
  let boost = 1;
  const boostOf = u => (u.side === 'atk' ? boost : 1);

  /* ── build ─────────────────────────────────────────────────── */
  function make(species, side) {
    const def = Registry.animals.get(species), card = cardOf(species);
    if (!def || !card) throw new Error('no beast ' + species);
    const a = Object.assign(def.model(1), {
      type: species, def, sp: { y: 0, agents: [] }, r: def.r, speed: def.speed, reach: def.reach,
      heading: 0, turn: 8, vel: 0, stride: rnd(0, 6), amp: 0, lie: 0, state: 'called', timer: 0, lookT: 9, lookY: 0, ph: rnd(0, 6),
    });
    a.g.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(a.g), size0 = box0.getSize(new THREE.Vector3());
    const longest = Math.max(size0.x, size0.y, size0.z);
    const want = SIZE.min + (SIZE.max - SIZE.min) * clamp((card.base.mass - SIZE.massLo) / (SIZE.massHi - SIZE.massLo), 0, 1);
    let k = want / longest;
    k = Math.min(k, SIZE.tall / size0.y); // the house is over 3× the tallest
    if (side === 'def' && a.head) band(a);
    mergeAnimalParts(a);
    rigidSkin(a);
    a.g.scale.setScalar(k);
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body); body.add(a.g);
    sceneRoot.add(root);
    world.animals.push(a);
    const h = size0.y * k, len = size0.x * k, wid = size0.z * k;
    const role = roleOf(card), B0 = card.base;
    const isG = side === 'def';
    const u = {
      id: nextId++, side, species, card, role, a, root, body, h, len, wid, size: longest * k,
      rad: clamp(Math.max(len, wid) * 0.36, 0.45, 1.1),
      elem: card.element, color: HANH_HEX[card.element] || 0xf26b3a,
      hpMax: B0.hp * TUNE.hp * (isG ? TUNE.guardHp : 1), hp: 0, atk: B0.atk * TUNE.atk * (isG ? TUNE.guardAtk : 1),
      cd: B0.cd, mass: B0.mass, speed: B0.spd * TUNE.speed * (role === 'bird' ? 1.15 : 1),
      reach: 0.35 + Math.min(1.2, (B0.rng - 1.6) * 0.5),
      x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, heading: 0, spin: 0, spinAxis: 'z',
      state: 'idle', st: 0, cdT: rnd(0, 0.6), freeze: 0, flash: 0, showHp: false, hitBy: null, target: null, think: 0,
      blow: null, blowT: 0, strikeAt: null, fightT: 0, cloud: null, group: null, home: null, squash: 0, lift: 0,
      poseAcc: 0, alive: true, out: false, kills: 0, dives: 0, healT: rnd(0, 1), ammo: null, wanderT: 0, wx: 0, wz: 0,
    };
    u.hp = u.hpMax;
    units.push(u);
    return u;
  }
  /** The guards' team mark: a red band round the head (merged into the model, so it costs no draw call). */
  function band(a) {
    const head = a.head;
    head.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(head.matrixWorld).invert();
    const box = new THREE.Box3();
    head.traverse(o => { if (o.isMesh && o !== head) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
    if (box.isEmpty()) return;
    const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    B(s.x * 0.82, Math.max(0.07, s.y * 0.2), s.z * 1.12, GUARD_RED, c.x - s.x * 0.05, c.y + s.y * 0.12, c.z, head);
    B(Math.max(0.08, s.x * 0.18), Math.max(0.07, s.y * 0.2), s.z * 0.3, GUARD_RED, box.min.x - s.x * 0.05, c.y + s.y * 0.02, c.z + s.z * 0.2, head).rotation.z = 0.5;
  }

  function place(u, x, z, y = 0) { u.x = x; u.z = z; u.y = y; u.root.position.set(x, y, z); }
  function remove(u) {
    u.out = true; u.alive = false;
    u.root.removeFromParent();
    const i = world.animals.indexOf(u.a); if (i >= 0) world.animals.splice(i, 1);
    const j = units.indexOf(u); if (j >= 0) units.splice(j, 1);
  }

  /* ── helpers ───────────────────────────────────────────────── */
  const alive = u => u && u.alive && !u.out && u.hp > 0 && u.state !== 'dizzy' && u.state !== 'fall';
  const foes = u => units.filter(o => o.side !== u.side && alive(o));
  const ground = u => u.role !== 'bird';
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  function nearest(u, list, maxD = Infinity, from = u) {
    let best = null, bd = maxD * maxD;
    for (const o of list) { const d = d2(from, o); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  function face(u, x, z, dt, rate = 10) {
    const want = headingTo(x - u.x, z - u.z);
    u.heading += clamp(wrap(want - u.heading), -rate * dt, rate * dt);
  }
  const houseDist = u => {
    const blk = HOUSE.block;
    const dx = Math.max(blk.x1 - u.x, 0, u.x - blk.x2), dz = Math.max(blk.z1 - u.z, 0, u.z - blk.z2);
    return Math.hypot(dx, dz);
  };
  function houseAim(u) {
    const blk = HOUSE.block;
    return { x: clamp(u.x, blk.x1, blk.x2), z: clamp(u.z, blk.z1, blk.z2) };
  }

  /* ── thinking: who to go for ───────────────────────────────── */
  function think(u, game) {
    const enemy = foes(u);
    if (u.side === 'def') return thinkGuard(u, enemy, game);
    // a beast that was hit hits back (a runner only when the hitter is right there)
    const hb = u.hitBy && alive(u.hitBy) && u.hitBy.role !== 'bird' ? u.hitBy : null;
    if (hb && u.role !== 'bird' && d2(u, hb) < (u.role === 'runner' ? 2.5 : 6) ** 2) { u.target = hb; return; }
    switch (u.role) {
      case 'tank': {
        const busy = enemy.filter(o => o.target === u && d2(o, u) < 9);
        if (busy.length) { u.target = nearest(u, busy); return; }
        const p = nearest(u, posts.filter(q => !q.taken));
        u.target = p ? { post: p } : 'house';
        return;
      }
      case 'pack': {
        const lead = u.group && u.group.find(m => alive(m)) || u;
        if (lead === u || !lead.target || lead.target === 'house') {
          const gx = u.group ? avg(u.group.filter(alive), 'x') : u.x, gz = u.group ? avg(u.group.filter(alive), 'z') : u.z;
          const g = nearest({ x: gx, z: gz }, enemy.filter(ground), 15);
          u.target = g || 'house';
        } else u.target = lead.target;
        return;
      }
      case 'fighter': { const g = nearest(u, enemy.filter(ground), 7); u.target = g || 'house'; return; }
      case 'ranged': { const g = nearest(u, enemy.filter(ground), 7.5); u.target = g || 'house'; return; }
      case 'runner': u.target = 'house'; return;
      case 'support': u.target = 'follow'; return;
      case 'bird': {
        if (u.dives < 2) {
          const g = nearest(u, enemy.filter(o => units.some(m => m.side === u.side && m.target === o && d2(m, o) < 9)), 9);
          if (g) { u.target = g; return; }
        }
        u.target = 'house'; return;
      }
    }
  }
  function thinkGuard(u, enemy, game) {
    const p = u.home, R = LAYOUT.postR;
    // a standing post also guards its corner of the house: its guards go out to whoever paints that corner
    const leash = R + LAYOUT.chase + (p.taken ? 3 : LAYOUT.houseGuard);
    const fromPost = Math.hypot(u.x - p.x, u.z - p.z);
    const hb = u.hitBy && alive(u.hitBy) && u.hitBy.role !== 'bird' ? u.hitBy : null;
    if (u.target && typeof u.target === 'object' && alive(u.target) && Math.hypot(u.target.x - p.x, u.target.z - p.z) < leash && fromPost < leash) return;
    if (fromPost > leash) { u.target = 'home'; u.hitBy = null; return; }
    if (hb && Math.hypot(hb.x - p.x, hb.z - p.z) < leash) { u.target = hb; return; }
    const intr = enemy.filter(o => ground(o) && (Math.hypot(o.x - p.x, o.z - p.z) < R + 1.2 + (p.taken ? 2 : 0)
      || (!p.taken && o.target === 'house' && houseDist(o) < 1.6 && Math.hypot(o.x - p.x, o.z - p.z) < leash)));
    // spread over the intruders: the one fewest of us are on, then the nearest
    if (intr.length) {
      let best = null, bs = Infinity;
      for (const o of intr) { const on = units.filter(m => m.side === 'def' && m !== u && m.target === o).length; const s = on * 6 + Math.sqrt(d2(u, o)); if (s < bs) { bs = s; best = o; } }
      u.target = best; return;
    }
    u.target = fromPost > R * 0.75 ? 'home' : 'wander';
  }
  const avg = (list, k) => list.length ? list.reduce((s, o) => s + o[k], 0) / list.length : 0;

  /* ── moving ────────────────────────────────────────────────── */
  const _dir = { x: 0, z: 0 };
  function moveTo(u, x, z, dt, speedK = 1) {
    const dx = x - u.x, dz = z - u.z, l = Math.hypot(dx, dz);
    if (l < 0.05) { u.a.vel = 0; return; }
    step(u, dx / l, dz / l, dt, speedK, Math.min(1, l / 0.6));
  }
  function step(u, nx, nz, dt, speedK = 1, ease = 1) {
    const sp = u.speed * speedK * ease * (u.side === 'atk' ? 1 + (boost - 1) * 0.8 + (u.rally > 0 ? 0.35 : 0) : 1);
    u.x += nx * sp * dt; u.z += nz * sp * dt;
    face(u, u.x + nx, u.z + nz, dt);
    u.a.vel = sp;
  }
  /** Out of the house and the posts (walkers), inside the field. */
  function solid(u) {
    if (!ground(u)) return;
    const blk = HOUSE.block, r = u.rad * 0.8;
    if (u.x > blk.x1 - r && u.x < blk.x2 + r && u.z > blk.z1 - r && u.z < blk.z2 + r) {
      const ex = [u.x - (blk.x1 - r), blk.x2 + r - u.x, u.z - (blk.z1 - r), blk.z2 + r - u.z];
      const m = Math.min(...ex), i = ex.indexOf(m);
      if (i === 0) u.x = blk.x1 - r; else if (i === 1) u.x = blk.x2 + r; else if (i === 2) u.z = blk.z1 - r; else u.z = blk.z2 + r;
    }
    for (const p of posts) {
      const dx = u.x - p.x, dz = u.z - p.z, d = Math.hypot(dx, dz), m = 1.25 + r * 0.6;
      if (d < m && d > 1e-4) { u.x = p.x + dx / d * m; u.z = p.z + dz / d * m; }
    }
    const R = LAYOUT.field - 0.5, d = Math.hypot(u.x, u.z);
    if (d > R) { u.x *= R / d; u.z *= R / d; }
  }
  function separate() {
    const list = units.filter(u => !u.out && u.state !== 'fall' && u.state !== 'cloud' && ground(u) && u.y < 0.5);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = b.x - a.x, dz = b.z - a.z, m = (a.rad + b.rad) * 0.85, dd = dx * dx + dz * dz;
      if (dd >= m * m || dd < 1e-6) continue;
      const d = Math.sqrt(dd), push = (m - d) * 0.5;
      const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
      const fa = a.state === 'dizzy' ? 0.2 : 1, fb = b.state === 'dizzy' ? 0.2 : 1;
      a.x -= dx / d * push * wa * 2 * fa; a.z -= dz / d * push * wa * 2 * fa;
      b.x += dx / d * push * wb * 2 * fb; b.z += dz / d * push * wb * 2 * fb;
    }
  }

  /* ── fighting ──────────────────────────────────────────────── */
  function blowOf(u, tgt) {
    if (u.role === 'bird') return 'dive';
    // the first clash with a new foe is a running crash (a beast that comes from afar)
    if (tgt && typeof tgt === 'object' && !tgt.post && u.role !== 'ranged' && u.role !== 'support' && u.charged !== tgt && u.st > 0.4) return 'charge';
    if (u.role === 'ranged') return 'spit';
    if (u.role === 'tank') {
      if (u.stomper && tgt !== 'house' && !tgt.post) {
        const near = foes(u).filter(o => ground(o) && d2(o, u) < 3.4 * 3.4).length;
        if (near >= 2 && Math.random() < 0.7) return 'stomp';
      }
      return 'ram';
    }
    return 'bite';
  }
  function startBlow(u, tgt, game) {
    const kind = blowOf(u, tgt);
    u.blow = kind; u.blowT = 0; u.blowTgt = tgt; u.state = 'blow';
    if (kind === 'charge') u.charged = tgt;
    u.blowFrom = { x: u.x, z: u.z };
    if (kind === 'dive') u.diveFrom = { y: u.y };
    if (kind === 'stomp') sound('bt_rear', u);
  }
  function aimPoint(u, tgt) {
    if (tgt === 'house') {
      if (u.role === 'bird') return { x: u.perch.x, y: u.perch.y, z: u.perch.z };
      const p = houseAim(u); return { x: p.x, y: 0, z: p.z };
    }
    if (tgt && tgt.post) return { x: tgt.post.x, y: 0, z: tgt.post.z };
    return { x: tgt.x, y: tgt.y, z: tgt.z };
  }
  function blowStep(u, dt, game) {
    const K = BLOW[u.blow], tgt = u.blowTgt;
    const gone = tgt !== 'house' && !(tgt && tgt.post) && !alive(tgt);
    u.blowT += dt;
    const t = u.blowT, aim = aimPoint(u, tgt);
    const dx = aim.x - u.x, dz = aim.z - u.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l;
    if (u.blow !== 'dive') face(u, aim.x, aim.z, dt, 14);
    // the moves of each blow
    switch (u.blow) {
      case 'bite': case 'heavy':
        if (t < K.w) { u.lean = 0.3 * (t / K.w); u.fwd = -0.35 * (t / K.w); }
        else if (t < K.w + K.s) { const q = (t - K.w) / K.s; u.lean = -0.25 * q; u.fwd = -0.35 + 1.0 * q; }
        else { const q = clamp((t - K.w - K.s) / K.r, 0, 1); u.lean = -0.25 * (1 - q); u.fwd = 0.65 * (1 - q); }
        break;
      case 'ram': case 'charge': {
        // back off, run up, crash in
        if (t < K.w) { const q = t / K.w; u.lean = 0.2 * q; u.x -= nx * 2.6 * dt; u.z -= nz * 2.6 * dt; u.a.vel = 2.5; }
        else if (t < K.w + K.s) { const q = (t - K.w) / K.s; u.lean = -0.22; const sp = Math.max(0, l - u.rad * 0.6) / Math.max(0.01, K.w + K.s - t + 0.02); u.x += nx * Math.min(sp, 14) * dt; u.z += nz * Math.min(sp, 14) * dt; u.a.vel = 9; }
        else { const q = clamp((t - K.w - K.s) / K.r, 0, 1); u.lean = -0.22 * (1 - q); u.a.vel = 0; }
        break;
      }
      case 'spit':
        if (t < K.w) { u.lean = 0.35 * (t / K.w); } else { u.lean = Math.max(-0.2, 0.35 - (t - K.w) * 6); }
        break;
      case 'stomp':
        if (t < K.w) { const q = t / K.w; u.lean = 0.55 * q; u.lift = 0.6 * q; }
        else if (t < K.w + K.s) { const q = (t - K.w) / K.s; u.lean = 0.55 * (1 - q) - 0.1 * q; u.lift = 0.6 * (1 - q); }
        else { u.lean = -0.1 * (1 - clamp((t - K.w - K.s) / K.r, 0, 1)); u.lift = 0; }
        break;
      case 'dive': {
        const top = Math.max(u.diveFrom.y, aim.y + 3.2);
        if (t < K.w) { const q = t / K.w; u.y = u.diveFrom.y + (top - u.diveFrom.y) * q; u.lean = 0.3 * q; face(u, aim.x, aim.z, dt, 14); }
        else if (t < K.w + K.s) { const q = (t - K.w) / K.s; u.y = top + (aim.y + (tgt === 'house' ? 0.3 : (tgt.h || 1) * 0.6) - top) * q * q; u.x += (aim.x - u.x) * Math.min(1, q * 0.9); u.z += (aim.z - u.z) * Math.min(1, q * 0.9); u.lean = -0.9; face(u, aim.x, aim.z, dt, 14); }
        else { const q = clamp((t - K.w - K.s) / K.r, 0, 1); u.y += (aim.y + (tgt === 'house' ? 2.4 : 4.5) - u.y) * Math.min(1, dt * 6); u.lean = -0.9 * (1 - q) + 0.2 * q; }
        break;
      }
    }
    // the moment it lands
    if (!u.struck && t >= K.w + K.s) {
      u.struck = true;
      if (!gone) land(u, tgt, game);
    }
    if (t >= K.w + K.s + K.r) {
      u.state = 'go'; u.struck = false; u.lean = 0; u.fwd = 0; u.lift = 0;
      // a chain's light blows follow at once; after the big one (or any other blow) it gets its breath back
      const inChain = u.blow === 'bite' && u.chain % 3 !== 0 && tgt !== 'house';
      u.cdT = inChain ? TUNE.chainEvery : u.cd * TUNE.cdK * rnd(0.85, 1.15) * (u.role === 'bird' && tgt === 'house' ? 1.25 : 1) / boostOf(u);
      u.blow = null;
      if (u.role === 'bird' && tgt !== 'house') { u.dives++; }
    }
  }
  /** A blow lands. */
  function land(u, tgt, game) {
    const K = BLOW[u.blow];
    if (u.blow === 'spit') { shoot(u, tgt, game); return; }
    if (u.blow === 'stomp') {
      fxRing(u.x, u.z, { color: 0xf5e6c0, from: 0.5, to: 4.2, dur: 0.5, width: 0.3 });
      fxPuffs(u.x, u.z, { count: 14, spread: 2.2, color: 0xd9c3a0, dur: 0.8 });
      game.shake(0.45);
      sound('bt_stomp', u);
      if (game.skillOn) playSkillFx({ recipe: 'ring', element: u.elem, tier: game.lv.tier, from: { x: u.x, y: 0, z: u.z }, r: 3.8 });
      for (const o of foes(u)) if (ground(o) && d2(o, u) < 3.8 * 3.8) hit(u, o, game, 'stomp');
      u.freeze = K.stop;
      return;
    }
    if (tgt === 'house') { paintHit(u, game); return; }
    if (tgt && tgt.post) { postHit(u, tgt.post, game); return; }
    const reach = u.reach + u.rad + tgt.rad + (u.blow === 'ram' ? 0.9 : u.blow === 'dive' ? 1.6 : 0.6);
    if (d2(u, tgt) > reach * reach && u.blow !== 'dive') { u.fwd = 0; return; } // it moved away: a miss
    if (u.blow === 'bite') {
      u.chain = u.chainTgt === tgt && u.chainT > 0 ? u.chain + 1 : 1; u.chainTgt = tgt; u.chainT = 0.9;
      hit(u, tgt, game, u.chain % 3 === 0 ? 'heavy' : 'bite');
    } else hit(u, tgt, game, u.blow);
  }
  function hit(u, v, game, kind, dmgK = 1) {
    const K = BLOW[kind];
    const dmg = u.atk * K.dmg * dmgK * boostOf(u) * rnd(0.85, 1.15);
    v.hp -= dmg; v.showHp = true; v.flash = 0.11;
    const strong = kind === 'ram' || kind === 'stomp' || kind === 'heavy' || kind === 'charge' || kind === 'smite';
    v.freeze = Math.max(v.freeze, strong ? 0.08 : 0.05); u.freeze = Math.max(u.freeze, strong ? 0.08 : 0.05);
    v.hitBy = u;
    // knocked away by the weight difference: a light beast hit by a heavy one flies and tumbles
    const ratio = clamp(u.mass / v.mass, 0.35, 3.2);
    let dx = v.x - u.x, dz = v.z - u.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const kb = K.kb * Math.sqrt(ratio);
    v.vx = dx * kb; v.vz = dz * kb;
    const up = K.up * (strong ? Math.max(0.35, ratio - 0.4) : 1);
    if (up > 1.2 && ground(v)) {
      v.vy = up; v.y = Math.max(v.y, 0.02); v.state = 'air'; v.blow = null; v.struck = false; v.lean = 0; v.fwd = 0; v.lift = 0;
      v.spin = (Math.random() < 0.5 ? -1 : 1) * rnd(8, 13); v.spinAxis = Math.random() < 0.6 ? 'z' : 'x';
    }
    const cx = (u.x + v.x) / 2, cz = (u.z + v.z) / 2, cy = Math.max(0.5, (v.y || 0) + v.h * 0.6);
    fxImpact(v.x - dx * v.rad * 0.5, cy, v.z - dz * v.rad * 0.5, { dir: { x: dx, z: dz }, size: strong ? 1.3 : 0.8, big: strong });
    if (strong) {
      fxSparks(cx, cy, cz, { count: 10 * game.lv.sparks, color: u.side === 'def' ? 0xff7a5a : u.color, speed: 5, up: 3.5, dur: 0.55, size: 1.3 });
      game.shake(kind === 'stomp' ? 0.4 : 0.25);
      // the big blows burst in the hitter's element (the skill library: a guard's in red fire)
      if (game.skillOn && kind !== 'stomp' && kind !== 'smite') skillImpact(u.side === 'def' ? 'hoa' : u.elem, { x: v.x, y: 0, z: v.z }, kind === 'heavy' ? 0.9 : 1.1);
    }
    sound(K.sound, u, { heavy: strong, n: u.chain || 0 });
    if (game.wordsOn) {
      if (kind === 'heavy') game.words.pop(cx, cy + 1.2, cz, 'x3 BỐP!', 1.15);
      else if (kind === 'charge') { if (Math.random() < 0.7) game.words.pop(cx, cy + 1, cz, 'XÔNG!', 1); }
      else if (kind === 'ram') { if (Math.random() < 0.6) game.words.pop(cx, cy + 1, cz, 'HÚC!', 1); }
      else if (kind === 'bite' && u.chain === 2 && Math.random() < 0.5) game.words.pop(cx, cy + 0.9, cz, 'x2', 0.7);
    }
    if (v.hp <= 0) beaten(v, game);
  }
  function beaten(v, game) {
    if (v.state === 'dizzy' || v.out) return;
    v.hp = 0;
    if (v.state === 'air') { v.beatenInAir = true; return; }
    v.state = 'dizzy'; v.st = 0; v.blow = null; v.lean = 0; v.fwd = 0; v.lift = 0; v.showHp = false;
    v.y = 0;
    fxStars(v.a, TUNE.dizzy + 0.2, v.h * 1.05 + 0.4);
    sound('bt_dizzy', v);
    game.onBeaten(v);
  }
  function postHit(u, p, game) {
    const dmg = u.atk * BLOW[u.blow].dmg;
    p.hp -= dmg; p.shake = 1;
    fxImpact(p.x + (u.x - p.x) * 0.35, 1.4, p.z + (u.z - p.z) * 0.35, { size: 1.4, big: true });
    fxSparks(p.x, 2, p.z, { count: 10 * game.lv.sparks, color: 0xc28a4a, speed: 4, up: 4, dur: 0.6, size: 1.4 });
    sound('bt_ram', u, { heavy: true });
    game.shake(0.3);
    u.freeze = 0.08;
    if (game.wordsOn && Math.random() < 0.5) game.words.pop(p.x, 3.5, p.z, 'HÚC!', 1);
    if (p.hp <= 0 && !p.taken) game.takePost(p, u);
  }
  /** A blow on the house: paint. */
  function paintHit(u, game) {
    const kind = u.blow;
    let pt;
    if (u.role === 'bird') pt = { x: u.perch.x, y: u.perch.y, z: u.perch.z };
    else {
      const a = houseAim(u);
      pt = { x: a.x, y: clamp(u.h * rnd(0.5, 1.2) + rnd(0, 1.6), 0.4, HOUSE.eave - 0.2), z: a.z };
    }
    game.paint(u, pt, (PAINT.cells[kind] || 2));
    u.freeze = BLOW[kind].stop;
  }

  /* ── spit blobs in flight ─────────────────────────────────── */
  const shots = [];
  function shoot(u, tgt, game) {
    const from = { x: u.x + Math.cos(u.heading) * u.len * 0.45, y: u.h * 0.8, z: u.z - Math.sin(u.heading) * u.len * 0.45 };
    let to;
    if (tgt === 'house') { const a = houseAim(u); to = { x: a.x, y: clamp(u.h + rnd(0.5, 2.5), 0.6, HOUSE.eave), z: a.z }; }
    else to = { x: tgt.x + (tgt.vx || 0) * 0.3, y: tgt.h * 0.5, z: tgt.z + (tgt.vz || 0) * 0.3 };
    const l = Math.hypot(to.x - from.x, to.z - from.z);
    shots.push({ u, tgt, from, to, t: 0, T: clamp(0.35 + l * 0.05, 0.4, 0.75), arc: 1.2 + l * 0.18, color: u.color });
    sound('bt_spit', u);
  }
  function stepShots(dt, game) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.t += dt;
      const q = Math.min(1, s.t / s.T);
      s.x = s.from.x + (s.to.x - s.from.x) * q; s.z = s.from.z + (s.to.z - s.from.z) * q;
      s.y = s.from.y + (s.to.y - s.from.y) * q + s.arc * 4 * q * (1 - q);
      if (q < 1) continue;
      shots.splice(i, 1);
      fxPuffs(s.x, s.z, { count: 7, base: Math.max(0, s.y - 0.3), y: 0.3, spread: 0.9, color: s.color, dur: 0.5 });
      fxSparks(s.x, s.y, s.z, { count: 7 * game.lv.sparks, color: s.color, speed: 3, up: 2, dur: 0.5 });
      sound('bt_splat', null, { x: s.x, z: s.z, small: true });
      if (s.tgt === 'house') game.paint(s.u, { x: s.x, y: s.y, z: s.z }, PAINT.cells.spit, true);
      else if (alive(s.tgt) && Math.hypot(s.tgt.x - s.x, s.tgt.z - s.z) < s.tgt.rad + 1.3 && alive(s.u)) hit(s.u, s.tgt, game, 'spit');
      else if (alive(s.tgt) && s.u.out === false) hit(s.u, s.tgt, game, 'spit', 0.5);
    }
  }

  /* ── the brain + body, once a frame ───────────────────────── */
  function update(dt, game) {
    for (const u of units.slice()) {
      if (u.out) continue;
      if (u.flash > 0) u.flash -= dt;
      if (u.chainT > 0) u.chainT -= dt;
      if (u.rally > 0) u.rally -= dt;
      if (u.freeze > 0) { u.freeze -= dt; continue; } // the freeze of a blow: it holds its pose
      u.st += dt;
      if (u.state === 'cloud') continue;
      if (u.state === 'fall') { stepFall(u, dt, game); continue; }
      if (u.state === 'dizzy') { if (u.st > TUNE.dizzy) { poof(u, game); } continue; }
      if (u.state === 'cheer') { u.a.vel = 0; continue; }
      if (u.state === 'land') { u.squash = Math.max(0, u.squash - dt * 5); if (u.st > 0.22) { u.state = 'go'; u.think = 0; } continue; }
      if (u.state === 'air') { stepAir(u, dt, game); continue; }
      // knock slides out
      if (u.vx || u.vz) {
        u.x += u.vx * dt; u.z += u.vz * dt;
        const f = Math.max(0, 1 - dt * 7); u.vx *= f; u.vz *= f;
        if (Math.abs(u.vx) + Math.abs(u.vz) < 0.05) { u.vx = 0; u.vz = 0; }
      }
      if (u.cdT > 0) u.cdT -= dt;
      if (u.state === 'blow') { blowStep(u, dt, game); continue; }
      if (game.over) { u.a.vel = 0; continue; }
      u.think -= dt;
      if (u.think <= 0) { think(u, game); u.think = rnd(0.18, 0.32); }
      act(u, dt, game);
    }
    separate();
    for (const u of units) if (!u.out && u.state !== 'cloud') solid(u);
    stepShots(dt, game);
  }
  function act(u, dt, game) {
    const tgt = u.target;
    u.a.vel = 0;
    if (u.role === 'bird') return actBird(u, dt, game);
    if (u.role === 'support') return actSupport(u, dt, game);
    if (u.side === 'def') {
      if (tgt === 'home' || tgt === 'wander') {
        const p = u.home;
        if (tgt === 'home') { moveTo(u, p.x + u.wx * 0.5, p.z + u.wz * 0.5, dt, 1); if (Math.hypot(u.x - p.x, u.z - p.z) < LAYOUT.postR * 0.6) u.target = 'wander'; }
        else {
          u.wanderT -= dt;
          if (u.wanderT <= 0) { const a = rnd(0, 6.28), r = rnd(1.6, LAYOUT.postR * 0.8); u.wx = Math.cos(a) * r; u.wz = Math.sin(a) * r; u.wanderT = rnd(1.5, 3.2); }
          moveTo(u, p.x + u.wx, p.z + u.wz, dt, 0.35);
        }
        if (u.hp < u.hpMax && Math.hypot(u.x - p.x, u.z - p.z) < LAYOUT.postR) u.hp = Math.min(u.hpMax, u.hp + u.hpMax * 0.06 * dt); // at home it gets its breath back
        return;
      }
    }
    if (tgt === 'house') {
      const hd = houseDist(u);
      const range = u.role === 'ranged' ? 4.2 : 0.55 + u.rad * 0.2;
      if (hd > range) {
        const d = u.role === 'ranged' && hd < 7 ? (() => { const a = houseAim(u); const dx = a.x - u.x, dz = a.z - u.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })() : flow.dir(u.x, u.z, _dir);
        if (d) step(u, d.x, d.z, dt, u.role === 'runner' ? 1.1 : 1);
        else { const a = houseAim(u); moveTo(u, a.x, a.z, dt); }
        return;
      }
      const a = houseAim(u); face(u, a.x, a.z, dt, 12);
      if (u.cdT <= 0) startBlow(u, 'house', game);
      return;
    }
    if (tgt && tgt.post) {
      const p = tgt.post;
      if (p.taken) { u.target = null; u.think = 0; return; }
      const d = Math.hypot(p.x - u.x, p.z - u.z), want = 1.3 + u.rad + 1.2;
      if (d > want) { moveTo(u, p.x, p.z, dt); return; }
      face(u, p.x, p.z, dt, 12);
      if (u.cdT <= 0) startBlow(u, tgt, game);
      return;
    }
    if (tgt && typeof tgt === 'object' && alive(tgt)) {
      const d = Math.sqrt(d2(u, tgt));
      const range = u.role === 'ranged' ? 4.6 : u.reach + u.rad + tgt.rad;
      if (u.role === 'ranged' && d < 2.2 && u.side === 'atk') { moveTo(u, u.x - (tgt.x - u.x), u.z - (tgt.z - u.z), dt, 0.8); return; } // keep its distance
      if (d > range) { moveTo(u, tgt.x, tgt.z, dt); return; }
      face(u, tgt.x, tgt.z, dt, 12);
      // two locked in a fight long enough become a brawl cloud
      if (tgt.target === u && u.role !== 'ranged' && tgt.role !== 'ranged') { u.fightT += dt; if (u.fightT > TUNE.brawlAfter) game.brawl(u, tgt); }
      if (u.cdT <= 0) startBlow(u, tgt, game);
      return;
    }
    u.fightT = 0;
  }
  function actBird(u, dt, game) {
    const tgt = u.target;
    const cruise = 6.2;
    if (tgt === 'house') {
      if (!u.perch) { const z = rnd(-HOUSE.hz + 0.6, HOUSE.hz - 0.6), x = (Math.random() < 0.5 ? -1 : 1) * rnd(0.6, HOUSE.roofHalf - 0.8); u.perch = { x, z, y: house.roofY(x, z) }; }
      const p = u.perch, d = Math.hypot(p.x - u.x, p.z - u.z);
      if (d > 0.4) { moveTo(u, p.x, p.z, dt); u.y += (Math.max(cruise, p.y + 1.5) - u.y) * Math.min(1, dt * 2); return; }
      // on the roof: perch, then dive at it again
      u.y += (p.y + 0.05 - u.y) * Math.min(1, dt * 5);
      face(u, 0, p.z, dt, 3);
      if (u.cdT <= 0) { u.perch = { ...p }; startBlow(u, 'house', game); }
      return;
    }
    if (tgt && typeof tgt === 'object' && alive(tgt)) {
      const d = Math.sqrt(d2(u, tgt));
      u.y += (cruise - 1 - u.y) * Math.min(1, dt * 2);
      if (d > 2.5) { moveTo(u, tgt.x, tgt.z, dt); return; }
      if (u.cdT <= 0) startBlow(u, tgt, game);
      return;
    }
    u.y += (cruise - u.y) * Math.min(1, dt * 2);
  }
  function actSupport(u, dt, game) {
    const mates = units.filter(o => o.side === u.side && o !== u && alive(o) && ground(o));
    const hb = u.hitBy && alive(u.hitBy) && d2(u, u.hitBy) < 4 ? u.hitBy : null;
    if (hb) {
      face(u, hb.x, hb.z, dt, 12);
      if (Math.sqrt(d2(u, hb)) > u.reach + u.rad + hb.rad) moveTo(u, hb.x, hb.z, dt);
      else if (u.cdT <= 0) startBlow(u, hb, game);
    } else if (mates.length) {
      // the thickest crowd: the mate with the most mates near it
      let best = mates[0], bs = -1;
      for (const m of mates) { let s = 0; for (const o of mates) if (d2(m, o) < 25) s += o.hp < o.hpMax ? 1.5 : 1; if (s > bs) { bs = s; best = m; } }
      const dx = u.x - best.x, dz = u.z - best.z, l = Math.hypot(dx, dz) || 1;
      if (l > 2.4) moveTo(u, best.x + dx / l * 2, best.z + dz / l * 2, dt);
      else u.a.vel = 0;
    } else if (houseDist(u) > 3) { const d = flow.dir(u.x, u.z, _dir); if (d) step(u, d.x, d.z, dt, 0.8); }
    u.healT -= dt;
    if (u.healT <= 0) {
      u.healT = TUNE.healEvery;
      const hurt = units.filter(o => o.side === u.side && alive(o) && o.hp < o.hpMax && d2(o, u) < TUNE.healR ** 2);
      if (hurt.length) {
        fxRing(u.x, u.z, { color: 0x6dff7a, from: 0.4, to: TUNE.healR, dur: 0.7, width: 0.22 });
        for (const o of hurt) { o.hp = Math.min(o.hpMax, o.hp + TUNE.heal); fxSparks(o.x, o.h + 0.3, o.z, { count: 3, color: 0x8dff8a, speed: 0.6, up: 2.2, dur: 0.6, size: 0.8 }); }
        sound('bt_heal', u);
      }
    }
  }
  function stepAir(u, dt, game) {
    u.x += u.vx * dt; u.z += u.vz * dt; u.vy -= 22 * dt; u.y += u.vy * dt;
    u.tumble = (u.tumble || 0) + u.spin * dt;
    if (u.y <= 0) {
      u.y = 0; u.vy = 0; u.vx *= 0.3; u.vz *= 0.3; u.tumble = 0; u.spin = 0;
      fxPuffs(u.x, u.z, { count: 6, spread: 0.8 + u.rad * 0.5, dur: 0.5 });
      sound('bt_land', u);
      if (u.hp <= 0 || u.beatenInAir) { u.state = 'go'; beaten(u, game); return; }
      u.state = 'land'; u.st = 0; u.squash = 0.6;
    }
  }
  function stepFall(u, dt, game) {
    const T = u.fallT;
    const q = Math.min(1, Math.max(0, u.st / T));
    u.y = u.fallH * (1 - q * q);
    if (q >= 1) {
      u.y = u.role === 'bird' ? 0 : 0;
      u.state = 'land'; u.st = 0; u.squash = 1;
      fxPuffs(u.x, u.z, { count: 9, spread: 0.9 + u.rad * 0.6, color: 0xd9c3a0, dur: 0.6 });
      fxRing(u.x, u.z, { color: 0xffffff, from: 0.3, to: 1.2 + u.rad, dur: 0.35, width: 0.2 });
      sound('bt_drop', u, { n: game.dropStreak });
      if (u.role === 'bird') { u.state = 'go'; u.y = 0.5; }
      if (game.onLand) game.onLand(u);
    }
  }
  function poof(u, game) {
    fxPuffs(u.x, u.z, { count: 12, y: u.h * 0.5, spread: 1 + u.rad * 0.6, color: 0xcfcfcf, dur: 0.8, rise: 1.4, drift: 0.4 });
    sound('poof', u);
    remove(u);
    game.onGone(u);
  }

  /* ── drawing: the model's pose under root/body ───────────── */
  function pose(dt, t, game, camT) {
    const lv = game.lv;
    for (const u of units) {
      if (u.out) continue;
      const r = u.root, b = u.body, a = u.a;
      r.position.set(u.x, u.y, u.z);
      r.rotation.y = u.heading;
      r.visible = u.state !== 'cloud';
      if (!r.visible) continue;
      // far beasts doing nothing much are posed every 2nd / 3rd frame
      const far = Math.hypot(u.x - camT.x, u.z - camT.z) > 13 && u.state === 'go' && !u.blow;
      u.poseAcc += dt;
      if (far && (game.frame + u.id) % lv.poseFar) continue;
      const pdt = u.poseAcc; u.poseAcc = 0;
      if (u.freeze > 0) continue;
      a.heading = 0;
      a.state = u.state === 'dizzy' ? 'rest' : u.state === 'cheer' ? 'happy' : a.vel > u.speed * 0.8 ? 'run' : 'called';
      if (u.state === 'cheer') a.hopLift = Math.abs(Math.sin(t * 7 + u.id)) * 0.6; else a.hopLift = 0;
      AnimalAI.pose(a, pdt, t);
      const gy = Math.max(0, a.g.position.y);
      a.g.position.set(0, -u.h / 2 + (u.state === 'dizzy' ? 0 : gy * (ground(u) ? 1 : 0)), 0); a.g.rotation.y = 0;
      // lean (pitch about z), lunge, tumble, squash
      const lean = u.lean || 0;
      const e = 1 - Math.exp(-16 * pdt);
      b.rotation.z += (lean - b.rotation.z) * e;
      b.position.x += ((u.fwd || 0) - b.position.x) * e;
      b.rotation.x = u.state === 'dizzy' ? Math.sin(t * 6 + u.id) * 0.12 : 0;
      if (u.state === 'air') { if (u.spinAxis === 'z') b.rotation.z = u.tumble; else b.rotation.x = u.tumble; }
      const sq = u.squash || 0;
      b.scale.set(1 + sq * 0.25, 1 - sq * 0.35, 1 + sq * 0.25);
      b.position.y = u.h / 2 * (1 - sq * 0.35) + (u.lift || 0);
      // the white flash: the animal batch draws it (a._flash; game/animal-batch.js). Never a material swap on the skin:
      // the rigid skin would drop itself and the beast would leave the batch for good
      a._flash = u.flash > 0 ? 0.9 : 0;
    }
  }

  return { units, make, place, remove, update, pose, alive, foes, shots, hit, beaten, houseDist, setBoost: k => { boost = k; } };
}
