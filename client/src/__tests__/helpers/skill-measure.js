/**
 * Counts what a skill's show would put on the screen, without a browser: the template's effect parts run against a counting
 * stand-in of the effects kit (vfx.js). `n` mirrors the kit's quality scaling; `hi` is High only (decals, flashes of light).
 * Cost is a proxy: sprites made, and their screen area (additive overdraw), ribbons, bolts, decals.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { entries, showOf } from '../../game/skill-show/library.js';
import { finishFx } from '../../game/skill-show/parts.js';

const ADD = new Set(['glow', 'flameA', 'flameB', 'spark', 'ring', 'bubble', 'slash', 'rays', 'glyph']);
const IMPACT_LAYERS = ['ring', 'rays', 'slash', 'spark', 'smoke', 'rock', 'leaf', 'flameA', 'flameB', 'bubble'];

export function counter(quality) {
  const m = { areaBy: {}, sprites: 0, area: 0, layers: {}, ribbons: 0, bolts: 0, decals: 0, flashes: 0, flashPower: 0, atHit: { sprites: 0 }, rings: 0 };
  const V = {
    quality, get hi() { return quality === 'high'; }, get on() { return quality !== 'low'; },
    n: (n, vital = false) => (quality === 'high' ? n : quality === 'medium' ? Math.max(1, Math.round(n * (vital ? 0.6 : 0.35))) : 0),
    emit(name, o) {
      m.sprites++; m.layers[name] = (m.layers[name] || 0) + 1;
      const s = Math.max(o.s0 ?? 0.4, o.s1 ?? o.s0 ?? 0.4) * (name === 'spark' ? 1.4 : 1);
      const a = s * s * (ADD.has(name) ? 1 : 0.6) * (o.flat ? 0.5 : 1);
      m.area += a; m.areaBy[name] = (m.areaBy[name] || 0) + a;
      if (name === 'ring') m.rings++;
    },
    ring(x, z, o = {}) { this.emit('ring', { s0: o.from ?? 0.3, s1: o.to ?? 3 }); },
    ribbon() { m.ribbons++; }, bolt() { m.bolts++; },
    decal() { if (quality === 'high') m.decals++; },
    flash(col, power) { if (quality === 'high') { m.flashes++; m.flashPower += power; } },
    later(sec, fn) { fn(); },
    setQuality() {},
  };
  return { V, m };
}

/** One show's numbers at a quality. */
export function measure(entry, quality = 'high', small = 1) {
  const S = showOf(entry, { small }), { V, m } = counter(quality);
  const c = {
    A: { root: { position: new THREE.Vector3(0, 0, 0) } }, F: new THREE.Vector3(3.4, 0, 0),
    loop: (ms, fn) => { for (let i = 0; i < Math.ceil(ms / 16.7); i++) fn(1 / 60); },
  };
  const last = S.hits[S.hits.length - 1];
  const F = entry.type === 'skill' && S.look.T.finish; // (what skill-act.js adds on top of the template)
  if (F) { S.fx.push([last.at, finishFx(S.look)]); for (let i = 1; i <= (quality === 'high' ? F.pops : Math.min(1, F.pops)); i++) S.fx.push([last.at + 105 * i, finishFx(S.look, i)]); }
  const land = { sprites: 0, area: 0, kinds: new Set(), flashes: 0 };
  for (const [at, fn] of S.fx) {
    const was = { s: m.sprites, a: m.area, l: { ...m.layers }, f: m.flashes };
    try { fn(V, c, {}); } catch (e) { m.err = String(e).slice(0, 80); }
    if (at >= last.at - 130) { // (the landing: parts from just before the last blow on)
      land.sprites += m.sprites - was.s; land.area += m.area - was.a; land.flashes += m.flashes - was.f;
      for (const k of Object.keys(m.layers)) if (m.layers[k] !== (was.l[k] || 0) && IMPACT_LAYERS.includes(k)) land.kinds.add(k);
    }
  }
  return { id: entry.id, tier: entry.tier, template: entry.template, hits: S.hits.length, len: Math.min(S.end, last.at + 700), landAt: last.at, fx: S.fx.length, ...m, area: +m.area.toFixed(1), flashPower: +m.flashPower.toFixed(1), land: { sprites: land.sprites, area: +land.area.toFixed(1), kinds: land.kinds.size, flashes: land.flashes }, kinds: Object.keys(m.layers).filter(k => IMPACT_LAYERS.includes(k)).length };
}
export const allSkills = () => entries().filter(e => e.type === 'skill');
export const basics = () => entries().filter(e => e.type === 'basic');
export { gameData };
