/**
 * The fighters (game/brawl-fx): the battle demo's fight choreography (battle-dev client/src/battle/units.js) for any beasts a host
 * hands over: they run in at a foe, step round it and bounce, wind up (backing off for a ram or a running charge), lunge, strike,
 * recover; bites come in chains of three (the third a heavy one), a tank stomps the ground round it, a flier dives, a ranged one
 * spits; a hit flashes and freezes both, knocks the one hit away by the weight difference (a light one flies and tumbles), the big
 * ones burst in the hitter's element (game/skill-fx, by quality); two who trade blows face to face long enough vanish into a dust
 * cloud for a moment; winners hop and cheer, the beaten sit dizzy. The host owns who fights whom and when the big blows land
 * (a server's script): `strike`; between them the fighters spar by themselves. Numbers: look.js LOOK.fight, BUDGET (spar, skill,
 * tier). No THREE objects of its own, no text, no sound (the brawl-fx callbacks carry them).
 *
 *   const ring = createFighters({ fx, quality, look })            fx = createBrawlFx(...) (the same quality)
 *   const g = ring.group({ x, z, words, loud, tint })              one fight: its middle, its pop words, loud = skill bursts on, tint(side) = a CSS colour for that side's hit words
 *   ring.enter(g, a, { side, mass, element, rarity, role, fly, spot, face })  a beast joins (the host stops moving it: held)
 *   ring.leave(a)                                                   it is out (the host releases it from fx)
 *   ring.strike(g, u, v, { level: 0|1|2, word, onHit })            a scripted blow: light | big | knock-out (onHit(kind) when it lands)
 *   ring.spar(g, on) · ring.place(a, spot, face) · ring.cheer(a) · ring.sit(a) · ring.cloud(g, [a], sec) · ring.foe(a, v)
 *   ring.heat(g) → blows per second lately (the din)   ring.loud(g, on)   ring.step(dt) once a frame BEFORE fx.update()
 *   ring.drop(g)  the fight is over: every beast out     ring.stats() { groups, fighters, blows }
 * A beast is a world model { g, heading, vel, state }: this moves g.position x/z and sets heading / vel / state for the host's
 * own pose (AnimalAI.pose), which runs before fx.apply() adds the blow offsets.
 */
import { impact as skillImpact, playSkillFx } from '../skill-fx/index.js';
import { playVfx } from '../skill-fx/vfx-play.js';
import { VFX_SIGNATURES } from '../skill-fx/vfx-names.js';
import { mergeLook, budgetFor } from './look.js';
import { BLOW } from './blows.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const headingTo = (dx, dz) => Math.atan2(-dz, dx);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const STRONG = new Set(['ram', 'stomp', 'heavy', 'charge']);

/** The blow family of a card's role (the battle's roleOf): which light and big blows it throws. */
export function styleOf(role, fly) {
  if (fly) return 'bird';
  return { tank: 'tank', skirmisher: 'runner', pack: 'pack', support: 'ranged', control: 'ranged' }[role] || 'fighter';
}

export function createFighters({ fx, quality = 'medium', look: over } = {}) {
  const L = mergeLook(over), F = L.fight, B = budgetFor(quality);
  const fighters = new Map(), groups = new Set();
  let blows = 0;
  const V = L.vfx, sigEnds = []; // the signature skills on screen (their end times, s): the cap is for the whole room
  const clock = () => performance.now() / 1000;
  const newLook = f => !!f.el && !!F.elementColor[f.el] && Math.random() < V.mix; // this blow plays the new effect, not the older one

  function group({ x = 0, z = 0, words = [], loud = false, tint = null } = {}) {
    const g = { x, z, words, loud: !!loud, tint, spar: false, members: new Set(), heat: 0, clouds: [] };
    groups.add(g);
    return g;
  }
  const radOf = a => { const s = a.g.scale.x || 1; return Math.max(0.3, (a.r || 0.5) * 0.9 * Math.min(2, s)); };

  function enter(g, a, o = {}) {
    if (!a || !a.g) return null;
    let f = fighters.get(a);
    if (f && f.g !== g) leave(a);
    f = fighters.get(a);
    if (!f) {
      f = { a, g, side: o.side | 0, style: styleOf(o.role, o.fly), el: o.element || null, rad: radOf(a), spot: o.spot || null, face: o.face || null, tier: V.tierOf[o.rarity] || 1,
        foe: null, want: null, blow: null, cd: rnd(0.2, 0.9), chain: 0, chainT: 0, mode: 'go', orbit: Math.random() < 0.5 ? -1 : 1, hopT: rnd(...F.hopEvery),
        lockT: 0, charged: null, came: 0, cheerT: 0 };
      fighters.set(a, f);
      g.members.add(f);
      fx.weigh(a, o.mass || 1);
    } else { if (o.spot) f.spot = o.spot; if (o.face) f.face = o.face; }
    return f;
  }
  function leave(a) {
    const f = fighters.get(a);
    if (!f) return;
    f.g.members.delete(f);
    fighters.delete(a);
    for (const o of f.g.members) { if (o.foe === f) o.foe = null; if (o.want && o.want.v === f) o.want = null; }
  }
  function drop(g) {
    for (const f of [...g.members]) leave(f.a);
    for (const c of g.clouds) c.h.burst();
    g.clouds.length = 0;
    groups.delete(g);
  }

  /* ── who is who ─────────────────────────────────────── */
  const live = f => !!f && fighters.get(f.a) === f && !!f.a.g.parent && f.mode === 'go';
  const foesOf = f => [...f.g.members].filter(o => o.side !== f.side && live(o) && !fx.inCloud(o.a));
  const pos = f => f.a.g.position;
  const dist = (f, o) => Math.hypot(pos(o).x - pos(f).x, pos(o).z - pos(f).z);
  const range = (f, v) => (f.style === 'ranged' ? F.rangedReach : F.reach + f.rad + v.rad);
  /** The foe it squares up to: its own pick while it lasts, else the nearest who is not mobbed. */
  function foeOf(f) {
    if (f.foe && live(f.foe) && !fx.inCloud(f.foe.a)) return f.foe;
    const list = foesOf(f);
    if (!list.length) return (f.foe = null);
    let best = null, bs = Infinity;
    for (const o of list) { let n = 0; for (const m of f.g.members) if (m.foe === o) n++; const s = dist(f, o) + n * 2.5; if (s < bs) { bs = s; best = o; } }
    return (f.foe = best);
  }

  /* ── moving ─────────────────────────────────────────── */
  function face(f, x, z, dt) {
    const p = pos(f), want = headingTo(x - p.x, z - p.z);
    f.a.heading = (f.a.heading || 0) + wrap(want - (f.a.heading || 0)) * Math.min(1, dt * F.turn);
  }
  function go(f, x, z, speed, dt, look = null) {
    const p = pos(f), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.08) { f.a.vel = 0; f.a.state = 'idle'; if (look) face(f, look.x, look.z, dt); return true; }
    const st = Math.min(d, speed * dt);
    p.x += (dx / d) * st; p.z += (dz / d) * st;
    f.a.vel = speed; f.a.state = speed > F.step + 0.5 ? 'run' : 'walk';
    if (look) face(f, look.x, look.z, dt); else face(f, x, z, dt);
    return false;
  }
  /** Knocked out of the fight's room: once it stands again it walks back in (never pulled while it flies or slides). */
  function keepIn(f, dt) {
    if (fx.down(f.a)) return;
    const p = pos(f), g = f.g, dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz);
    if (d > F.roam) { const st = Math.min(d - F.roam, F.step * dt); p.x -= dx / d * st; p.z -= dz / d * st; }
  }
  /** The bodies push each other apart (the heavier gives less), never inside a cloud. */
  function separate(g) {
    const list = [...g.members].filter(f => f.a.g.parent && !fx.inCloud(f.a));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], pa = pos(a), pb = pos(b);
      const dx = pb.x - pa.x, dz = pb.z - pa.z, m = (a.rad + b.rad) * 0.85, dd = dx * dx + dz * dz;
      if (dd >= m * m || dd < 1e-6) continue;
      const d = Math.sqrt(dd), push = (m - d) * 0.5;
      pa.x -= dx / d * push; pa.z -= dz / d * push; pb.x += dx / d * push; pb.z += dz / d * push;
    }
  }

  /* ── blows ──────────────────────────────────────────── */
  /** The blow of a fighter at v: level 0 light, 1 big, 2 the knock-out (the battle's blowOf). */
  function kindOf(f, v, level) {
    const s = f.style;
    if (s === 'bird') return 'dive';
    if (level >= 2) return s === 'tank' ? 'stomp' : s === 'ranged' ? 'ram' : 'heavy';
    if (s !== 'ranged' && f.charged !== v && f.came > F.chargeFrom) return 'charge';
    if (s === 'ranged') return level ? 'ram' : 'spit';
    if (s === 'tank') return level && foesOf(f).filter(o => dist(f, o) < F.stompR).length >= 2 ? 'stomp' : 'ram';
    if (level) return Math.random() < 0.5 ? 'ram' : 'heavy';
    return f.chainT > 0 && f.chain % F.chainN === F.chainN - 1 ? 'heavy' : 'bite';
  }
  function start(f, v, kind, o = {}) {
    if (!fx.blow(f.a, kind, { toward: v.a })) return false;
    f.blow = { kind, v, t: 0, o, landed: false };
    f.a.heading = f.a.g.rotation.y;
    if (kind === 'charge') f.charged = v;
    if (kind === 'bite' || kind === 'heavy') { f.chain = f.chainT > 0 ? f.chain + 1 : 1; f.chainT = 0.9; }
    f.came = 0;
    return true;
  }
  function blowStep(f, dt) {
    const b = f.blow, K = BLOW[b.kind], v = b.v, p = pos(f), vp = pos(v);
    b.t += dt;
    const dx = vp.x - p.x, dz = vp.z - p.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l;
    f.a.vel = 0; f.a.state = 'idle';
    if (b.kind === 'ram' || b.kind === 'charge') { // back off, run up, crash in
      if (b.t < K.w) { p.x -= nx * F.backOff * dt; p.z -= nz * F.backOff * dt; f.a.vel = F.backOff; f.a.state = 'walk'; }
      else if (b.t < K.w + K.s) { const sp = Math.min(F.crash, Math.max(0, l - (f.rad + v.rad) * 0.7) / Math.max(0.02, K.w + K.s - b.t + 0.02)); p.x += nx * sp * dt; p.z += nz * sp * dt; f.a.vel = 9; f.a.state = 'run'; }
    }
    if (!b.landed && b.t >= K.w + K.s) { b.landed = true; land(f, v, b.kind, b.o); }
    if (b.t >= K.w + K.s + K.r) {
      f.blow = null;
      const inChain = (b.kind === 'bite') && f.chain % F.chainN !== 0;
      f.cd = inChain ? F.chainEvery : rnd(...F.cd) / B.spar;
    }
  }
  function land(f, v, kind, o) {
    if (kind === 'spit') {
      const p = pos(f), vp = pos(v);
      fx.spit({ x: p.x, y: 0.8, z: p.z }, { x: vp.x, y: 0.6, z: vp.z }, { onLand: () => { if (fighters.get(v.a) === v) hit(f, v, 'spit', o); } });
      return;
    }
    if (kind === 'stomp') {
      if (f.g.loud && Math.random() < B.skill) {
        if (newLook(f)) playVfx(`${f.el}.impact.${f.tier}`, { from: pos(f), to: { x: pos(f).x, y: 0, z: pos(f).z }, scale: V.stompScale });
        else playSkillFx({ recipe: 'ring', element: f.el, tier: B.tier, from: { x: pos(f).x, y: 0, z: pos(f).z }, r: F.stompR + 0.4 });
      }
      signature(f, v);
      let any = false;
      for (const o2 of foesOf(f)) if (dist(f, o2) < F.stompR) { hit(f, o2, 'stomp', o2 === v ? o : {}); any = true; }
      if (!any && o.onHit) hit(f, v, 'stomp', o); // (a scripted blow always lands on its own)
      return;
    }
    const reach = range(f, v) + (kind === 'ram' || kind === 'charge' ? 0.9 : kind === 'dive' ? 1.6 : 0.6);
    if (dist(f, v) > reach && !o.onHit) return; // it stepped away: a miss (a scripted blow always lands)
    hit(f, v, kind, o);
  }
  /** Now and then a strong blow of a drawn fight plays one of its element's signature skills (never at low quality; capped per fight and room). */
  function signature(f, v) {
    const g = f.g, now = clock();
    if (!g.loud || quality === 'low' || !f.el || !F.elementColor[f.el] || Math.random() >= V.sigChance || now < (g.sigAt || 0)) return;
    while (sigEnds.length && sigEnds[0] <= now) sigEnds.shift();
    if (sigEnds.length >= V.sigMax) return;
    const name = pick(VFX_SIGNATURES.filter(n => n.startsWith(`${f.el}.sig.`)));
    const p = pos(f), vp = pos(v);
    const extra = foesOf(f).filter(o => o !== v && dist(o, v) < V.extraR).slice(0, V.extraFoes).map(o => ({ x: pos(o).x, y: 0, z: pos(o).z }));
    g.sigAt = now + V.sigEvery;
    sigEnds.push(now + V.sigSec); sigEnds.sort((a, b) => a - b);
    playVfx(name, { from: { x: p.x, y: 0, z: p.z }, to: { x: vp.x, y: 0, z: vp.z }, model: f.a, targets: extra,
      onShake: k => fx.shake(k), onHitStop: sec => { fx.stop(v.a, sec); fx.stop(f.a, sec); } });
  }
  function hit(f, v, kind, o = {}) {
    const strong = STRONG.has(kind), vp = pos(v), g = f.g;
    let word = o.word || null;
    if (!word && g.words.length) {
      if (kind === 'heavy' && f.chain >= F.chainN) word = Math.random() < B.wordChance ? `x${F.chainN}` : null;
      else if (strong && Math.random() < B.wordChance * 0.6) word = pick(g.words);
    }
    fx.hit(v.a, f.a, kind, { word, wordColor: f.g.tint ? f.g.tint(f.side) : null, sparkColor: F.elementColor[f.el] || 0xffd23f });
    if (strong && g.loud && kind !== 'stomp' && Math.random() < B.skill) {
      const size = kind === 'heavy' ? 0.9 : 1.1;
      if (newLook(f)) playVfx(`${f.el}.impact.${f.tier}`, { from: pos(f), to: { x: vp.x, y: 0, z: vp.z }, scale: size });
      else skillImpact(f.el, { x: vp.x, y: 0, z: vp.z }, size);
    }
    if (strong && kind !== 'stomp') signature(f, v);
    g.heat += strong ? 2 : 1; blows++;
    if (!v.blow && !v.want) v.foe = f; // it turns on whoever hit it
    if (o.onHit) o.onHit(kind);
  }

  /* ── one frame ──────────────────────────────────────── */
  function step(dt) {
    dt = Math.min(0.05, Math.max(0, dt || 0));
    for (const g of groups) {
      g.heat *= Math.pow(0.5, dt / F.heatHalf);
      for (let i = g.clouds.length - 1; i >= 0; i--) { const c = g.clouds[i]; c.left -= dt; if (c.left <= 0 || !c.h.alive) { c.h.burst(); g.clouds.splice(i, 1); } }
      for (const f of [...g.members]) {
        const a = f.a;
        if (!a.g.parent) { leave(a); continue; }
        fx.fold(a);
        if (fx.frozen(a)) { a.vel = 0; continue; } // the hit-stop: it holds still
        if (f.chainT > 0) f.chainT -= dt;
        if (f.blow) { blowStep(f, dt); continue; }
        if (fx.down(a)) { a.vel = 0; f.lockT = 0; continue; }
        if (f.mode === 'sit') { a.vel = 0; a.state = 'rest'; continue; }
        if (f.mode === 'cheer') {
          a.vel = 0; a.state = 'happy'; f.cheerT -= dt;
          if (f.cheerT <= 0) { f.cheerT = rnd(...F.cheerHop); fx.hop(a, F.hop * rnd(0.8, 1.2)); }
          continue;
        }
        f.cd -= dt;
        if (f.want) { want(f, dt); continue; }
        const v = g.spar ? foeOf(f) : null;
        if (!v) { f.lockT = 0; if (f.spot) go(f, f.spot.x, f.spot.z, F.step * 1.6, dt, f.face); else { a.vel = 0; a.state = 'idle'; } continue; }
        spar(f, v, dt);
      }
      if (g.members.size > 1) separate(g);
      for (const f of g.members) if (!f.blow) keepIn(f, dt);
    }
  }
  /** A scripted blow: run in, then strike (late: from where it is). */
  function want(f, dt) {
    const w = f.want, v = w.v;
    if (!live(v) && !(fighters.get(v.a) === v)) { f.want = null; return; }
    w.t += dt;
    const d = dist(f, v), kind = kindOf(f, v, w.level), r = range(f, v) * (kind === 'ram' || kind === 'charge' ? 2.4 : 1.05);
    if (d <= r || w.t > F.late || fx.inCloud(v.a)) {
      if (start(f, v, kind, { word: w.word, onHit: w.onHit || (() => {}) })) f.want = null;
      else if (w.t > F.late * 2) f.want = null;
      return;
    }
    f.came += F.run * dt;
    go(f, pos(v).x, pos(v).z, F.run, dt);
  }
  /** Squared up to v: close in, step round it, bounce, hit when ready; locked face to face long enough → a dust cloud. */
  function spar(f, v, dt) {
    const a = f.a, p = pos(f), vp = pos(v), d = dist(f, v), r = range(f, v);
    if (d > r) {
      const sp = d > 2 ? F.run : F.step * 1.4;
      f.came += sp * dt;
      go(f, vp.x, vp.z, sp, dt);
      f.lockT = 0;
      if (f.cd <= 0 && f.came > F.chargeFrom && d < F.chargeFrom * 1.6 && f.style !== 'ranged' && f.style !== 'bird' && f.charged !== v) start(f, v, 'charge');
      return;
    }
    // in reach: step round it, keep the distance, bounce now and then
    const dx = p.x - vp.x, dz = p.z - vp.z, l = Math.hypot(dx, dz) || 1, tx = -dz / l * f.orbit, tz = dx / l * f.orbit;
    const keep = (r * 0.9 - l) * 2;
    p.x += (tx * F.orbit * l * 0.5 + dx / l * keep) * dt; p.z += (tz * F.orbit * l * 0.5 + dz / l * keep) * dt;
    face(f, vp.x, vp.z, dt);
    a.vel = 1; a.state = 'walk';
    f.hopT -= dt;
    if (f.hopT <= 0) { f.hopT = rnd(...F.hopEvery); if (Math.random() < 0.3) f.orbit = -f.orbit; fx.hop(a, F.hop * rnd(0.7, 1.1)); }
    if (v.foe === f && !fx.busy(v.a)) {
      f.lockT += dt;
      if (f.lockT > F.lockAfter && f.g.clouds.length < Math.max(1, Math.floor(B.clouds / 2)) && Math.random() < 0.5) { cloud(f.g, [f.a, v.a], rnd(...F.lockSec)); f.lockT = 0; v.lockT = 0; return; }
    }
    if (f.cd <= 0) start(f, v, kindOf(f, v, 0));
  }

  /** A dust cloud over some beasts of a fight for `sec` (the cloud's own blows go on inside it). */
  function cloud(g, beasts, sec) {
    const members = beasts.map(a => fighters.get(a)).filter(f => f && f.g === g && live(f) && !f.blow && !fx.down(f.a));
    if (members.length < 2) return null;
    const colors = [0xd8a060, 0x8a5530];
    let x = 0, z = 0;
    for (const f of members) { x += pos(f).x; z += pos(f).z; }
    const h = fx.cloud(members.map(f => ({ a: f.a, color: colors[f.side] || colors[0] })), { x: x / members.length, z: z / members.length, words: g.words, onBlow: () => { g.heat += 1; blows++; } });
    if (!h.alive) return null;
    g.clouds.push({ h, left: sec });
    return h;
  }

  return {
    group, enter, leave, drop, step, cloud,
    strike(g, u, v, o = {}) {
      const f = fighters.get(u), t = fighters.get(v);
      if (!f || !t || f.g !== g || t.g !== g || f.mode !== 'go') return false;
      f.want = { v: t, level: o.level | 0, word: o.word || null, onHit: o.onHit || null, t: 0 };
      f.foe = t;
      return true;
    },
    spar(g, on) { g.spar = !!on; },
    loud(g, on) { g.loud = !!on; },
    place(a, spot, faceTo) { const f = fighters.get(a); if (f) { f.spot = spot; f.face = faceTo || null; } },
    foe(a, v) { const f = fighters.get(a), t = fighters.get(v); if (f && t) f.foe = t; },
    cheer(a) { const f = fighters.get(a); if (f) { f.mode = 'cheer'; f.want = null; f.cheerT = rnd(0, 0.3); } },
    sit(a) { const f = fighters.get(a); if (f) { f.mode = 'sit'; f.want = null; } },
    heat: g => g.heat / F.heatHalf,
    has: a => fighters.has(a),
    stats: () => ({ groups: groups.size, fighters: fighters.size, blows }),
  };
}
