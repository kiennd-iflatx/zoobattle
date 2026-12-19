/**
 * The brawl cloud: two beasts locked in a fight long enough vanish into a ball of dust, Tom & Jerry style, with legs and
 * paws poking out (in each side's colours: the guards' red, the attackers' own), stars going round and "BỐP!" words
 * popping off it. Others who come for one of them join in. The blows inside are real (the same atk), a few a second;
 * when one side in it is all beaten, the cloud bursts: the winners hop out and go on, the beaten sit there dizzy.
 * Drawn with the overlays' instanced puffs / limbs / stars (no draw call of its own).
 */
import * as THREE from 'three';
import { fxPuffs } from '../game/fx.js';
import { TUNE } from './config.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const GUARD_LIMB = [0xd8342a, 0x8a5530];

export function createBrawls(game) {
  const clouds = [];
  let n = 0;
  function start(a, b) {
    if (a.cloud || b.cloud) { const c = a.cloud || b.cloud; join(c, a.cloud ? b : a); return; }
    if (clouds.length >= game.lv.clouds) return;
    const c = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, members: new Set(), t: 0, tick: 0.2, r: 1.2, limbs: [] };
    clouds.push(c);
    join(c, a); join(c, b);
    game.sound('bt_cloud', a);
    fxPuffs(c.x, c.z, { count: 10, y: 0.8, spread: 1.6, color: 0xeadfc8, dur: 0.6 });
  }
  function join(c, u) {
    if (!u || u.cloud === c || c.members.size >= 7) return;
    if (u.cloud) return;
    u.cloud = c; u.state = 'cloud'; u.blow = null; u.struck = false; u.fightT = 0; u.lean = 0; u.fwd = 0; u.lift = 0;
    c.members.add(u);
    c.r = Math.min(2.2, 1 + c.members.size * 0.22);
  }
  function sides(c) {
    const s = { atk: [], def: [] };
    for (const m of c.members) if (m.hp > 0) s[m.side].push(m);
    return s;
  }
  function update(dt, units) {
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      c.t += dt; c.tick -= dt;
      // whoever runs at one inside joins
      for (const u of units) {
        if (u.cloud || u.out || u.hp <= 0 || u.role === 'bird' || u.role === 'ranged' || u.state === 'air' || u.state === 'fall' || u.state === 'dizzy') continue;
        if (u.target && u.target.cloud === c && Math.hypot(u.x - c.x, u.z - c.z) < c.r + 1.2) join(c, u);
      }
      const s = sides(c);
      if (c.tick <= 0 && s.atk.length && s.def.length) {
        c.tick = TUNE.brawlTick * rnd(0.7, 1.3);
        // one blow inside: a random fighter of a random side hits one of the other side
        const side = Math.random() < s.atk.length / (s.atk.length + s.def.length) ? 'atk' : 'def';
        const hitter = s[side][Math.floor(Math.random() * s[side].length)], other = side === 'atk' ? s.def : s.atk;
        const v = other[Math.floor(Math.random() * other.length)];
        v.hp -= hitter.atk * rnd(0.7, 1.1); v.showHp = true; v.hitBy = hitter;
        n++;
        game.sound('bt_bop', null, { x: c.x, z: c.z, n });
        if (game.wordsOn && Math.random() < 0.55) { const a = rnd(0, Math.PI * 2); game.words.pop(c.x + Math.cos(a) * c.r, 1.2 + rnd(0, 1.2), c.z + Math.sin(a) * c.r, null, 0.8); }
        if (Math.random() < 0.3) game.shake(0.08);
        // a limb pokes out for the blow
        const lv = game.lv.limbs;
        if (c.limbs.length < lv) c.limbs.push({ a: rnd(0, Math.PI * 2), y: rnd(0.4, 1.6), t: 0, life: rnd(0.3, 0.55), color: hitter.side === 'def' ? GUARD_LIMB[Math.floor(Math.random() * 2)] : hitter.color, len: rnd(0.6, 1.0) });
      }
      const s2 = sides(c);
      if (!s2.atk.length || !s2.def.length || c.t > 9) burst(c, i);
    }
  }
  function burst(c, i) {
    clouds.splice(i, 1);
    fxPuffs(c.x, c.z, { count: 14, y: 1, spread: 2, color: 0xeadfc8, dur: 0.7, rise: 1 });
    game.sound('poof', null, { x: c.x, z: c.z });
    let k = 0;
    for (const u of c.members) {
      u.cloud = null;
      const a = (k++ / c.members.size) * Math.PI * 2 + rnd(-0.3, 0.3), r = c.r * rnd(0.7, 1.1);
      u.x = c.x + Math.cos(a) * r; u.z = c.z + Math.sin(a) * r;
      u.state = 'go'; u.st = 0; u.fightT = 0; u.think = 0;
      if (u.hp <= 0) game.units.beaten(u, game);
      else { u.vx = Math.cos(a) * 3; u.vz = Math.sin(a) * 3; u.vy = 4; u.y = 0.05; u.state = 'air'; u.spin = 0; u.tumble = 0; }
    }
  }
  const _q = new THREE.Quaternion(), _e = new THREE.Euler();
  /** The cloud's look this frame, into the shared instanced puffs / limbs / stars. */
  function draw(o, t) {
    for (const c of clouds) {
      const k = Math.min(1, c.t * 5), R = c.r * k;
      for (let j = 0; j < 10; j++) {
        const a = j * 0.63 + t * (j % 2 ? 2.6 : -2.1), w = 0.75 + 0.25 * Math.sin(t * 11 + j * 2);
        const s = R * (0.42 + 0.1 * Math.sin(t * 15 + j)) * w;
        const col = j % 3 === 0 ? 0xffffff : j % 3 === 1 ? 0xfff3dc : 0xf2e4c8;
        _q.setFromEuler(_e.set(t * 3 + j, t * 2 + j * 0.7, 0));
        o.puff.add(c.x + Math.cos(a) * R * 0.55, R * 0.7 + Math.sin(a * 1.7 + t * 4) * R * 0.3 + 0.2, c.z + Math.sin(a) * R * 0.55, s, s * 0.9, s, _q, col);
      }
      for (let j = c.limbs.length - 1; j >= 0; j--) {
        const L = c.limbs[j];
        L.t += 1 / 60;
        if (L.t > L.life) { c.limbs.splice(j, 1); continue; }
        const out = Math.sin((L.t / L.life) * Math.PI) * L.len;
        const x = c.x + Math.cos(L.a) * (R * 0.6 + out * 0.5), z = c.z + Math.sin(L.a) * (R * 0.6 + out * 0.5);
        _q.setFromEuler(_e.set(0, -L.a, Math.sin(t * 30 + j) * 0.3));
        o.limb.add(x, L.y, z, 0.3 + out, 0.22, 0.22, _q, L.color);
      }
      for (let j = 0; j < 3; j++) {
        const a = t * 4 + j * 2.1;
        _q.setFromEuler(_e.set(0, t * 5, 0));
        o.star.add(c.x + Math.cos(a) * R * 0.7, R * 1.45 + 0.3, c.z + Math.sin(a) * R * 0.7, 1, 1, 1, _q);
      }
    }
  }
  return { clouds, start, update, draw, get count() { return clouds.length; } };
}
