/**
 * Thú Hoang's skill shows: a Linh Thú's REAL 3D skill show from the one library the duel plays (game/skill-show/: game-data
 * skillLooks, templates + emitters), laid on the world from the casting beast to the giant, never a skill look of this mode's own.
 *   - one effects kit (skill-show/vfx.js) for mine and one for the others, made on first use; the kit's one PointLight is taken out
 *     of the scene at once (no light the world did not have: a changing light count recompiles every material);
 *   - the show's `fx` parts fire on the clock of the show (each `[ms, fn(V, ctx)]`), its loops run each frame, its `hits` say when the
 *     blow lands (the caller shakes, flashes, counts); the kit's frame (`setFrame`) is set to this show before its parts run;
 *   - anti-fatigue, as the duel's (skill-show/cut-rules.js): mine play whole, with a cut-in only as a mini band (the first of a kind
 *     of a fight, a band for epic / legendary; a pop for the rest), the others' play SHORT (to the first blow, a bit quicker) at High,
 *     MINI (the blow's own part only) at Medium, and at Low only a flash and a number (no kit at all: `play` returns 0 and the caller does that);
 *   - at most MINE_MAX of mine and OTHERS_MAX of the others at once; a skill past it is a flash and a number as at Low.
 *   createShows({ engine, quality }) → { play(o) → ms | 0, update(dt), cutIn(species, o), clear(), dispose() }
 */
import * as THREE from 'three';
import { VFX } from '../skill-show/vfx.js';
import { skillEntry, basicEntry, showOf } from '../skill-show/library.js';
import { cutIn, stopCutIn, screenFlash } from '../skill-show/cutin.js';
import { cutKind, layoutOf, memory } from '../skill-show/cut-rules.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import gameData from '@shared/game-data';
import { elementOf } from '@shared/wild-beast';

const BOARD = 3.4;                                  // the shows are written on a board: the foe this far from the caster
const MINE_MAX = 3, OTHERS_MAX = { high: 4, medium: 2, low: 0 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const entryOf = species => skillEntry(species) || basicEntry(elementOf(species, gameData) || 'tho');

export function createShows({ engine, quality = 'high' }) {
  const kits = {}, live = [];
  const kitFor = mine => {
    const key = mine ? 'mine' : 'others';
    if (!kits[key]) {
      const V = new VFX(engine.scene, engine.camera);
      if (V.light) V.light.removeFromParent();      // (no PointLight of ours in the world)
      V.setQuality(quality);
      kits[key] = V;
    }
    return kits[key];
  };
  let lastLayout = -1;

  /**
   * Play the show of `o.species` from `o.from` to `o.to` ({ x, z }). o: { mine, onHit(hit, i), speed? }.
   * @returns {number} how long it runs (ms), or 0 when it is a flash and a number only (Low, too many at once, no show)
   */
  function play(o) {
    const entry = entryOf(o.species);
    if (!entry || quality === 'low') return 0;
    const same = live.filter(s => s.mine === !!o.mine).length;
    if (same >= (o.mine ? MINE_MAX : OTHERS_MAX[quality] || 0)) return 0;
    let S;
    try { S = showOf(entry, { small: 1 }); } catch (e) { console.error('wild show', e); return 0; }
    const V = kitFor(o.mine), hits = S.hits.slice(), first = hits[0] ? hits[0].at : 600, last = hits[hits.length - 1].at;
    let fx = S.fx, end = Math.min(S.end, last + 700), speed = o.speed || 1;
    if (!o.mine) { // the others': short (to the first blow, quicker) at High, mini (the blow's own part) at Medium
      if (quality === 'high') { fx = fx.filter(f => f[0] <= first + 150); end = first + 450; speed *= 1.5; hits.length = 1; } else { fx = fx.filter(f => f[0] >= first - 350 && f[0] <= first + 120); end = first + 350; speed *= 1.9; hits.length = 1; }
    }
    const dx = o.to.x - o.from.x, dz = o.to.z - o.from.z, dist = Math.hypot(dx, dz) || BOARD;
    const s = { S, V, mine: !!o.mine, t: 0, fi: 0, hi: 0, fx, hits, end, speed, loops: [], from: { x: o.from.x, z: o.from.z }, dir: { x: dx / dist, z: dz / dist }, k: clamp(dist / BOARD * 1.5, 0.9, 3.6), onHit: o.onHit, entry };
    s.ctx = { A: { root: { position: new THREE.Vector3() } }, F: new THREE.Vector3(BOARD, 0, 0), loop: (ms, fn) => s.loops.push({ t0: s.t, t1: s.t + ms, fn }), sky: () => {} };
    live.push(s);
    Sound.at(`skill_${entry.el === 'thuy' ? 'thuy' : entry.el}_cast`, o.from.x, o.from.z, { gain: o.mine ? 0.8 : 0.3 });
    return end / speed;
  }

  function frameOf(s) { s.V.setFrame(s.from.x, s.from.z, s.dir.x, s.dir.z, s.k); }
  /** Each frame: the shows run on their own clocks; the kits step once. */
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i];
      s.t += dt * 1000 * s.speed;
      frameOf(s);
      while (s.fi < s.fx.length && s.fx[s.fi][0] <= s.t) { try { s.fx[s.fi][1](s.V, s.ctx, {}); } catch (e) { console.error('wild show fx', s.entry.id, e); } s.fi++; }
      while (s.hi < s.hits.length && s.hits[s.hi].at <= s.t) { const h = s.hits[s.hi]; s.hi++; if (s.onHit) { try { s.onHit(h, s.hi - 1, s.entry); } catch (e) { console.error(e); } } }
      for (let j = s.loops.length - 1; j >= 0; j--) {
        const l = s.loops[j];
        if (s.t > l.t1) { s.loops.splice(j, 1); continue; }
        if (s.t >= l.t0) { try { l.fn(dt * s.speed); } catch (e) { console.error('wild show loop', e); } }
      }
      if (s.t >= s.end) live.splice(i, 1);
    }
    for (const V of Object.values(kits)) V.update(dt);
  }

  /**
   * The slanted cut-in of a skill: mine only, and kept off the middle of the fight: a mini band for epic / legendary, a name pop
   * for the rest; `big` (the finisher) gets the full band. @returns {number} ms
   */
  function cut(species, { big = false, side = 'R' } = {}) {
    const entry = entryOf(species);
    if (!entry || entry.type === 'basic') return 0;
    const kind = cutKind({ tier: entry.tier, setting: 'full', seenInMatch: !big, seenRecently: false, bigTurn: false });
    const layout = layoutOf(entry.id, entry.el, lastLayout); lastLayout = layout.index;
    const name = (t(entry.key) !== entry.key && t(entry.key)) || (gameData.spirits.species[species] || {}).name || species;
    const ms = cutIn({ id: entry.beast, colour: entry.colour, name }, { kind, quality, side, speed: big ? 1 : 1.25, layout, at: 0.3, x: 0.5 });
    const host = document.getElementById('cutin2');
    if (host) host.style.pointerEvents = 'none'; // (the buttons under it keep answering)
    return ms;
  }

  function clear() { live.length = 0; for (const V of Object.values(kits)) V.clear(); stopCutIn(); }
  function dispose() {
    clear();
    for (const V of Object.values(kits)) { V.root.removeFromParent(); V.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const m of [].concat(o.material)) m.dispose(); } }); }
    for (const k of Object.keys(kits)) delete kits[k];
  }
  return { play, update, cut, clear, dispose, flash: screenFlash, remember: ids => memory.save(ids) };
}
