/**
 * Thú Hoang's brawl on the screen (./fight.js drives it): every fighter's team of Linh Thú as puppets that JOUST the giant. The lead of
 * each team carries its tamer, the real avatar (a double of the person's model on the REAL mount code: game/mounts.js setMount /
 * placeRider / settleRider; the real avatar stays hidden at its spot while the fight lasts), the other beasts follow. Nothing stands
 * still: each puppet, on its own rhythm, circles the giant, CHARGES in, RAMS it, bounces off and curves away in an arc, circles, and charges
 * again, so the arena is a swirling crowd. When the giant telegraphs a swat or stomp the beasts auto-DODGE with a hop (some roll, some
 * only just make it); now and then one of them fails comically, is thrown, lands, shakes its head and runs back. A tap of mine (./pad.js)
 * makes my team ram NOW; a Sơ Hở or a won tug sends the whole swarm in at once (`volley`). Nothing here decides anything (the server does:
 * server/src/wild-beast/fight.js): it is a crowd scene.
 *
 * Cheap by design: the lesser puppets are world animals (`world.spawnAnimal`: one rigid skin, drawn by the animal batch) and the logic is
 * a handful of numbers a frame in polar coordinates round the giant; the others' puppets (and far ones) step every 2nd / 3rd frame by
 * quality, no pair-push, a cap by quality drops the back rows of the others' teams (mine is always whole), riders only up to a quality
 * cap (Low: none), mine has a ring under the feet, nothing casts a shadow.
 *   createBrawl({ boss: () => { x, z, br }, quality, onRam(p) }) → { add(agentId, species[], opt), drop(agentId), step(dt, t, mode), telegraph(shape),
 *   knock(shape, power, thin), knockAll(power), strike(agentId, n), volley(share), frenzy(on), cast(agentId, slot), pos(agentId, slot), leadOf(agentId),
 *   cheer(), count(), hide(on), dispose() }
 * Axes: the zoo's animal faces +x; its `heading` h turns it to (cos h, -sin h) in the x–z plane (game/ai.js), so facing (dx, dz) needs h = atan2(-dz, dx).
 */
import * as THREE from 'three';
import { inShape } from '@shared/wild-beast';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { Multiplayer } from '../../multiplayer.js';
import { petScale, removePet, applyHair, applyOutfit } from '../outfits.js';
import { setMount, placeRider, settleRider } from '../mounts.js';
import { fxPuffs } from '../fx.js';
import { Sound } from '../../audio/sound.js';
import { crowdLevelNow } from '../crowd-lod.js';

const CAP = { high: 48, medium: 32, low: 18 };   // puppets drawn at most, by quality
const RIDERS = { high: 10, medium: 5, low: 0 };  // leads that carry a real avatar at most
const EVERY = { high: 2, medium: 2, low: 3 };    // logic steps once in so many frames for the lesser ones
const SIZE_UP = 2.1, LEAD_UP = 1.15;              // brawlers are bigger than the plaza's pets, the lead biggest
const RUN = 9.5, BACK_RUN = 7.5;                 // m/s: the charge in from the tamer, the run back
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const headingTo = (dx, dz) => Math.atan2(-dz, dx);
const modelOf = id => (id === Multiplayer.localAgentId ? app.player : ((Multiplayer.remoteAgents.get(id) || {}).model || null));
const easeOut = u => 1 - (1 - u) * (1 - u);
const easeIn = u => u * u;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export function createBrawl({ boss, quality = 'high', onRam }) {
  const ps = [];                 // every puppet
  const teams = new Map();       // agentId → { id, mine, species, name, color, dir, list: [puppet], src (the real avatar) }
  const rings = [];              // my rings under the feet
  let frame = 0, dirty = true, riders = 0, frenzied = false, ringGeo = null, ringMat = null;
  const cap = CAP[quality] || CAP.high, every = EVERY[quality] || 1, riderCap = RIDERS[quality] ?? 0;

  function world() { const w = getWorld(); return w && w.dynamicRoot ? w : null; }

  /** Where the tamer stands now (the puppets start there), kept within 38 m of the giant. */
  function startAt(id) {
    const b = boss(), m = modelOf(id), p = m && m.g ? m.g.position : null;
    let x = p ? p.x : b.x + rnd(-30, 30), z = p ? p.z : b.z + rnd(14, 30);
    const d = Math.hypot(x - b.x, z - b.z);
    if (d > 38) { x = b.x + (x - b.x) * 38 / d; z = b.z + (z - b.z) * 38 / d; }
    return { x, z };
  }

  /** The tamer's double on the real mount code: their looks (the model's own base look, hair and outfit), seated on `species`. */
  function makeRider(team, species, at) {
    const w = world(), src = team.src || modelOf(team.id);
    if (!w || !src || !src.g || riders >= riderCap) return null;
    try {
      const sp = src.sp || w.spaces[0];
      const d = w.spawnPerson(sp, at.x, at.z, src.baseLook || src.look, 'plaza', { name: team.name || src.name || '' });
      if (!d) return null;
      d.isRemotePlayer = true; d.isBot = true; d.controlled = false; d._wildRider = true; // (no AI of its own, no player menu)
      if (src._hairData !== undefined) applyHair(d, src._hairData);
      if (src._outfitData !== undefined) applyOutfit(d, src._outfitData);
      d.heading = 0; d.vel = 0; d.sp = d.sp || sp; d.groundY = 0;
      setMount(d, species, 1);
      if (!d._mount) { dropRider(d, w); return null; }
      riders++;
      return d;
    } catch (e) { console.error('wild rider', e); return null; }
  }
  function dropRider(d, w) {
    try {
      const m = d._mount;
      setMount(d, null);
      if (m && m.g.parent) m.g.parent.remove(m.g);
      if (d.g.parent) d.g.parent.remove(d.g);
      const i = w.people.indexOf(d); if (i >= 0) w.people.splice(i, 1);
      const list = d.sp && d.sp.agents; if (list && list.includes(d)) list.splice(list.indexOf(d), 1);
    } catch (e) { console.error(e); }
  }

  function make(team, species, slot, at) {
    const w = world();
    if (!w) return null;
    const lead = slot === 0, scale = petScale(species) * SIZE_UP * (lead ? LEAD_UP : 1);
    let home;
    try { home = w.homeFor(app.player); } catch (_) { home = null; }
    if (!home || !home.sp) return null;
    const rider = lead ? makeRider(team, species, at) : null;
    let a;
    if (rider) { a = rider._mount; a.r = a.r || 1; } else {
      a = w.spawnAnimal(species, scale, home.sp, at.x + rnd(-0.6, 0.6), at.z + rnd(-0.6, 0.6), { isPet: true, isSpirit: true, owner: modelOf(team.id) || app.player, noShadow: true, held: true, _wild: true });
      a.g.scale.setScalar(scale); a.s = scale; a.r *= scale;
      a.state = 'called'; a.vel = 0;
    }
    const p = { a, rider, team, slot, species, lead, scale, state: 'wait', t: -(slot * 0.16 + rnd(0, 0.25)), x: at.x, z: at.z, i: ps.length, acc: 0,
      th: 0, R: 0, Rf: 0, w: 0, vt: rnd(6, 9) * (lead ? 1.1 : 1), orbT: rnd(0.5, 1.6), cT: 0, cD: 0.5, bT: 0, bD: 0.6, rT: 0, hop: 0, fly: null, dodge: null,
      doom: false, hd: 0, lastRam: 0, cheerAt: 0 };
    p.hd = a.heading || 0;
    if (!rider && lead) { a.tagName = team.name; (w.tagged || (w.tagged = [])).push(a); }
    if (team.mine && quality !== 'low') ring(p);
    ps.push(p); team.list.push(p);
    return p;
  }

  /** A soft gold ring under each of my beasts: where my team is, in the crowd (one shared geometry and material). */
  function ring(p) {
    if (!ringGeo) {
      ringGeo = new THREE.RingGeometry(0.72, 1, 20);
      ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    }
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.rotation.x = -Math.PI / 2; r.renderOrder = 3; r.castShadow = false; r.frustumCulled = false;
    const k = Math.max(1.1, p.a.r * (p.rider ? 1.1 : 1.5));
    r.scale.set(k, k, k);
    const w = world(); if (w) w.dynamicRoot.add(r);
    rings.push({ mesh: r, p });
  }

  /** Where each puppet circles: the radius and speed of its own lane (the lead nearest, the others behind and out). */
  function layout() {
    dirty = false;
    const b = boss(), list = [...teams.values()];
    list.forEach((tm, i) => {
      tm.dir = tm.dir || (Math.random() < 0.5 ? -1 : 1);
      const th0 = (i / Math.max(1, list.length)) * Math.PI * 2 + (tm.mine ? 0.6 : rnd(0, 0.5));
      for (const p of tm.list) {
        p.Rf = b.br + (frenzied ? 3.2 : 5.2) + p.slot * 0.8 + rnd(0, 1.6) + (tm.mine ? 0 : 0.6);
        if (!p.th) p.th = th0 + p.slot * 0.34 * -tm.dir;
        p.w = (Math.random() < 0.2 ? -tm.dir : tm.dir) * p.vt / p.Rf;
      }
    });
  }

  /** A fighter's team joins: puppets for the slots the cap leaves (mine whole). */
  function add(id, species, { mine = false, name = '', color = 0x6cb33a } = {}) {
    if (!world() || teams.has(id) || !species.length) return;
    const team = { id, mine, species, name, color, list: [], src: modelOf(id) };
    teams.set(id, team);
    const at = startAt(id), room = Math.max(0, (crowdLevelNow() >= 2 ? Math.ceil(cap / 2) : cap) - ps.length); // (the frame budget's crowd step 2+ halves what a late team gets)
    // the cap drops the back rows of the others: a late team gets what is left, at least its lead
    const take = mine ? species.length : Math.max(1, Math.min(species.length, room));
    for (let s = 0; s < take; s++) make(team, species[s], s, at);
    dirty = true;
  }
  function drop(id) {
    const team = teams.get(id), w = world();
    if (!team) return;
    for (const p of team.list) kill(p, w);
    ps.splice(0, ps.length, ...ps.filter(p => p.team !== team));
    teams.delete(id);
    dirty = true;
  }
  function kill(p, w) {
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].p === p) { rings[i].mesh.removeFromParent(); rings.splice(i, 1); }
    if (p.rider) { if (w) dropRider(p.rider, w); riders--; return; }
    if (p.a.tagName && w && w.tagged) { const i = w.tagged.indexOf(p.a); if (i >= 0) w.tagged.splice(i, 1); }
    if (w) removePet(w, p.a);
  }

  /** The thrown: a slide away that eases out, a hop, a tumble; then it lands, shakes its head and runs back. */
  function throwAt(p, fromX, fromZ, power) {
    if (p.fly || p.state === 'cheer') return;
    const dx = p.x - fromX, dz = p.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const dist = rnd(7, 11) * power, T = rnd(0.85, 1.15) * (0.8 + 0.2 * power);
    p.fly = { t: 0, T, x0: p.x, z0: p.z, ux: dx / d + rnd(-0.25, 0.25), uz: dz / d + rnd(-0.25, 0.25), dist, H: rnd(2.2, 4.2) * power, turns: (Math.random() < 0.5 ? -1 : 1) * rnd(0.6, 1.4) };
    p.state = 'fly'; p.doom = false; p.dodge = null; p.a.vel = 0;
    if (p.team.mine && p.lead) Sound.play('hit_knock', { gain: 0.6 });
  }

  /** A swat landed: the puppets that did not dodge (the doomed, a few caught off guard) are thrown from the giant. `thin`: the share of the rest. */
  function knock(shape, power = 1, thin = 1) {
    const b = boss();
    for (const p of ps) {
      if (p.state === 'wait' || p.state === 'fly' || p.state === 'cheer') continue;
      if (p.doom || (p.state !== 'dodge' && inShape(shape, p.x, p.z) && Math.random() < thin * 0.35)) throwAt(p, b.x, b.z, power);
      p.doom = false;
    }
  }
  function knockAll(power = 1.35) { const b = boss(); for (const p of ps) if (p.state !== 'wait') throwAt(p, b.x, b.z, power); }

  /**
   * The giant telegraphs a swat (its shape for the next ~second): the beasts inside AUTO-DODGE with a hop (some roll, a few only just
   * make it); now and then one fails, comically: it stays and is thrown when the swat lands (`knock`). Mine fails a little more often.
   */
  function telegraph(shape) {
    for (const p of ps) {
      if (p.state === 'wait' || p.state === 'fly' || p.state === 'cheer' || p.state === 'dodge' || p.state === 'shake') continue;
      if (!inShape(shape, p.x, p.z)) continue;
      if (Math.random() < (p.team.mine ? (p.lead ? 0.22 : 0.12) : 0.1)) { p.doom = true; continue; }
      let best = null;
      for (let k = 0; k < 8; k++) {
        const ang = k * Math.PI / 4 + rnd(-0.2, 0.2);
        for (const step of [2.2, 3.4, 5]) {
          const x = p.x + Math.cos(ang) * step, z = p.z + Math.sin(ang) * step;
          if (inShape(shape, x, z)) continue;
          if (!best || step < best.step) best = { x, z, step };
          break;
        }
      }
      if (!best) { p.doom = true; continue; }
      const near = Math.random() < 0.22; // just made it: a late, high hop
      p.dodge = { t: -rnd(near ? 0.5 : 0.04, near ? 0.6 : 0.3), T: near ? 0.38 : 0.5, x0: p.x, z0: p.z, x1: best.x, z1: best.z, H: near ? 1.9 : 1.1, roll: !p.rider && Math.random() < 0.5 };
      p.state = 'dodge';
    }
  }

  /** My tap: `n` strikes. My lead rams NOW, a follower of my team sometimes with it. */
  function strike(id) {
    const team = teams.get(id);
    if (!team || !team.list.length) return;
    team.turn = ((team.turn || 0) + 1) % team.list.length;
    kick(team.list[Math.random() < 0.55 ? 0 : team.turn], 0.24);
  }
  /** Send one puppet in now, if it is circling or bouncing. */
  function kick(p, dur) {
    if (!p) return;
    if (p.state === 'orbit' || p.state === 'bounce') toCharge(p, dur);
    else if (p.state === 'charge') p.cD = Math.min(p.cD, Math.max(0.2, p.cT + 0.1));
  }
  /** The whole swarm (or a share) goes in at once: Sơ Hở, a won tug. */
  function volley(share = 1) {
    for (const p of ps) if ((p.state === 'orbit' || p.state === 'bounce') && Math.random() < share) { p.state = 'orbit'; p.orbT = p.t + rnd(0, 0.35); }
  }
  /** The tug of war or a stunned giant: tighter circles, quicker rams. */
  function frenzy(on) { if (on !== frenzied) { frenzied = on; dirty = true; for (const p of ps) p.Rf = 0; } }

  /** The beast of team slot `slot` strikes with a skill: it rears and rams; where it stands (for the effect to come from). */
  function cast(id, slot) {
    const team = teams.get(id), p = team && (team.list[slot] || team.list[team.list.length - 1]);
    if (!p) return null;
    p.hop = 0.5; kick(p, 0.22);
    return { x: p.x, y: 0.8, z: p.z, scale: p.scale };
  }
  function pos(id, slot) {
    const team = teams.get(id), p = team && (team.list[slot] || team.list[0]);
    return p ? { x: p.x, z: p.z, state: p.state } : null;
  }
  /** The round is won: everyone hops and spins for joy. */
  function cheer() { for (const p of ps) { p.state = 'cheer'; p.fly = null; p.dodge = null; p.cheerAt = rnd(0, 0.4); p.t = 0; p.a.vel = 0; } }
  const count = () => ps.length;
  /** The real avatars of the fighters stay hidden at their spots while their doubles ride (every frame: the crowd system shows people again). */
  function hide(on) { for (const tm of teams.values()) if (tm.list[0] && tm.list[0].rider && tm.src && tm.src.g) tm.src.g.visible = !on; }

  function toCharge(p, dur) {
    const b = boss();
    p.th = Math.atan2(p.z - b.z, p.x - b.x); p.R = Math.hypot(p.x - b.x, p.z - b.z);
    p.state = 'charge'; p.cT = 0; p.cD = dur || rnd(0.4, 0.55) * (frenzied ? 0.7 : 1); p.cR0 = p.R; p.cThD = (Math.random() < 0.5 ? -1 : 1) * rnd(0.05, 0.3);
  }
  function toOrbit(p) {
    const b = boss();
    p.th = Math.atan2(p.z - b.z, p.x - b.x); p.R = clamp(Math.hypot(p.x - b.x, p.z - b.z), b.br + 1, b.br + 14);
    p.state = 'orbit'; p.orbT = p.t + rnd(0.7, 2.2) * (frenzied ? 0.35 : 1) * (p.lead ? 0.85 : 1);
    if (Math.random() < 0.25) p.w = -p.w;
  }

  /** The ram: the beast hits the giant's flank; the screen reacts (./fight.js onRam). */
  function ram(p, t) {
    p.state = 'ram'; p.rT = 0; p.hop = 0.55; p.lastRam = t;
    if (onRam) { try { onRam(p); } catch (e) { console.error(e); } }
  }

  /** One frame. mode: the giant's server mode ('enter' …), t the clock (s). */
  function step(dt, t, mode) {
    frame++;
    if (dirty) layout();
    const b = boss();
    for (const p of ps) {
      const a = p.a;
      if (!a.g.parent) continue;
      if (!p.team.mine && every > 1 && (frame + p.i) % every && p.state !== 'fly') { p.acc += dt; continue; }
      if (!p.Rf) p.Rf = b.br + 5.2 + p.slot * 0.8;
      const h = p.acc + dt; p.acc = 0;
      p.t += h;
      const ox = p.x, oz = p.z;
      let lift = 0, roll = 0, speed = 0;
      switch (p.state) {
        case 'wait': {
          if (p.t < 0) break;
          const tx = b.x + Math.cos(p.th) * p.Rf, tz = b.z + Math.sin(p.th) * p.Rf;
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), st = Math.min(d, RUN * (p.lead ? 1.1 : 1) * h);
          if (d < 0.5) { toOrbit(p); p.orbT = p.t + rnd(0.1, 0.8); break; }
          p.x += dx / d * st; p.z += dz / d * st; speed = RUN;
          lift = Math.abs(Math.sin(p.t * 12)) * 0.12;
          break;
        }
        case 'orbit': {
          p.th += p.w * h; p.R += (p.Rf - p.R) * Math.min(1, h * 2.5);
          p.x = b.x + Math.cos(p.th) * p.R; p.z = b.z + Math.sin(p.th) * p.R; speed = p.vt;
          lift = Math.abs(Math.sin(p.t * 11 + p.i)) * 0.1;
          if (p.t >= p.orbT && mode !== 'enter') toCharge(p);
          break;
        }
        case 'charge': {
          p.cT += h;
          const u = clamp(p.cT / p.cD, 0, 1), Rh = b.br + 0.55 + p.a.r * 0.35;
          p.R = p.cR0 + (Rh - p.cR0) * easeIn(u); p.th += p.cThD * h;
          p.x = b.x + Math.cos(p.th) * p.R; p.z = b.z + Math.sin(p.th) * p.R; speed = RUN * 1.5;
          lift = Math.abs(Math.sin(p.t * 16)) * 0.1;
          if (u >= 1) ram(p, t);
          break;
        }
        case 'ram': {
          p.rT += h;
          const u = clamp(p.rT / 0.14, 0, 1);
          lift = Math.sin(u * Math.PI) * 0.35; speed = 1;
          if (u >= 1) {
            p.state = 'bounce'; p.bT = 0; p.bD = rnd(0.5, 0.75); p.bR0 = p.R;
            p.bRt = b.br + (frenzied ? 3.2 : 5.2) + rnd(0, 4) + p.slot * 0.5; p.bTh = (Math.random() < 0.5 ? -1 : 1) * rnd(0.7, 1.4); p.th0 = p.th;
          }
          break;
        }
        case 'bounce': {
          p.bT += h;
          const u = clamp(p.bT / p.bD, 0, 1), e = easeOut(u);
          p.R = p.bR0 + (p.bRt - p.bR0) * e; p.th = p.th0 + p.bTh * e;
          p.x = b.x + Math.cos(p.th) * p.R; p.z = b.z + Math.sin(p.th) * p.R; speed = RUN * (1 - u * 0.4);
          lift = Math.sin(u * Math.PI) * 0.55;
          if (u >= 1) { p.R = p.bRt; toOrbit(p); }
          break;
        }
        case 'dodge': {
          const f = p.dodge;
          f.t += h;
          if (f.t < 0) break;
          const u = clamp(f.t / f.T, 0, 1);
          p.x = f.x0 + (f.x1 - f.x0) * easeOut(u); p.z = f.z0 + (f.z1 - f.z0) * easeOut(u);
          lift = f.H * 4 * u * (1 - u); speed = 5;
          if (f.roll) roll = u * Math.PI * 2;
          if (u >= 1) { p.dodge = null; toOrbit(p); }
          break;
        }
        case 'fly': {
          const f = p.fly;
          f.t += h;
          const u = clamp(f.t / f.T, 0, 1), e = easeOut(u);
          p.x = f.x0 + f.ux * f.dist * e; p.z = f.z0 + f.uz * f.dist * e;
          lift = f.H * 4 * u * (1 - u);
          if (!p.rider) roll = u * Math.PI * 2 * f.turns;
          p.hd += 7 * h;
          if (u >= 1) {
            p.fly = null; p.state = 'shake'; p.t = 0; p.base = p.hd;
            if (every === 1 || p.team.mine) fxPuffs(p.x, p.z, { count: 3, spread: 0.7, dur: 0.6 });
            if (p.team.mine && p.lead) Sound.play('heavy_thud', { gain: 0.4 });
          }
          break;
        }
        case 'shake': {
          p.hd = p.base + Math.sin(p.t * 28) * 0.55 * Math.max(0, 1 - p.t / 0.95);
          lift = Math.max(0, Math.sin(p.t * 16)) * 0.05;
          if (p.t > 0.95) { p.state = 'back'; p.t = 0; }
          break;
        }
        case 'back': {
          const th = Math.atan2(p.z - b.z, p.x - b.x), tx = b.x + Math.cos(th) * p.Rf, tz = b.z + Math.sin(th) * p.Rf;
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), st = Math.min(d, BACK_RUN * h);
          if (d < 0.4) { toOrbit(p); break; }
          p.x += dx / d * st; p.z += dz / d * st; speed = BACK_RUN;
          lift = Math.abs(Math.sin(p.t * 12)) * 0.1;
          break;
        }
        case 'cheer': {
          const k = Math.max(0, p.t - p.cheerAt);
          lift = Math.abs(Math.sin(k * 7)) * 0.7; p.hd += 3 * h;
          break;
        }
        default: break;
      }
      // facing: along the motion (the giant's way during a ram), turning smoothly; a flying / shaking / cheering one has its own
      if (p.state !== 'fly' && p.state !== 'shake' && p.state !== 'cheer') {
        const mx = p.x - ox, mz = p.z - oz;
        const want = p.state === 'ram' ? headingTo(b.x - p.x, b.z - p.z) : (mx * mx + mz * mz > 1e-5 ? headingTo(mx, mz) : p.hd);
        p.hd += wrap(want - p.hd) * Math.min(1, h * (p.state === 'charge' ? 18 : 10));
      }
      lift += p.hop > 0 ? Math.sin(clamp(p.hop / 0.5, 0, 1) * Math.PI) * 0.4 : 0;
      p.hop = Math.max(0, p.hop - h);
      pose(p, speed, lift, roll, h, t);
    }
    if (rings.length) { if (ringMat) ringMat.opacity = 0.65 + 0.3 * Math.sin(t * 6); for (const r of rings) r.mesh.position.set(r.p.x, 0.08, r.p.z); }
  }

  /** Put the puppet's body where its numbers say (the rider's double through the mount code, the others as animals). */
  function pose(p, speed, lift, roll, h, t) {
    const a = p.a, d = p.rider;
    if (d) {
      d.g.position.x = p.x; d.g.position.z = p.z;
      d.heading = p.hd; d.vel = Math.min(speed, 10); d.groundY = 0; d.posture = 'ride';
      const m = placeRider(d, h, t);
      if (m) { m.g.position.y += lift; settleRider(d); }
      return;
    }
    a.hopLift = lift; a.vel = speed; a.heading = p.hd; a.g.position.x = p.x; a.g.position.z = p.z; a.g.rotation.z = roll;
  }

  function dispose() {
    const w = world();
    for (const p of ps) kill(p, w);
    ps.length = 0; teams.clear();
    for (const r of rings) r.mesh.removeFromParent();
    rings.length = 0;
    if (ringGeo) { ringGeo.dispose(); ringMat.dispose(); ringGeo = null; ringMat = null; }
  }
  return { add, drop, step, telegraph, knock, knockAll, strike, volley, frenzy, cast, pos, cheer, count, hide, dispose, has: id => teams.has(id), relayout() { dirty = true; } };
}
