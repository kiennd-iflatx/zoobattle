/**
 * A skill in the new style, played in the duel: the library's show (skill-show/library.js: a motion template + the element's
 * emitters, tiered) laid on the table as an `Act`. The template is turned into a score (moves, hits with their stand-still and
 * shake, the foe's flinch, one `vfx` beat per effect part) so act.js does what it always did (the beasts' moves, the freezes, the
 * camera, `how.hit`), and the effects kit draws sprites, ribbons, bolts and decals in the stage's own scene. The slanted cut-in
 * (cutin.js) plays over its first moments by the rules of cut-rules.js. One kit per Show (`show.skillV`).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Settings } from '../settings.js';
import { Act, ONCE } from './act.js';
import { VFX } from '../skill-show/vfx.js';
import { skillEntry, basicEntry, showOf, entries } from '../skill-show/library.js';
import { place } from './combo-act.js';
import { finishFx } from '../skill-show/parts.js';
import { cutIn, stopCutIn } from '../skill-show/cutin.js';
import { cutKind, layoutOf, memory } from '../skill-show/cut-rules.js';
import { colourOf } from './cards.js';
import { t } from '../../i18n.js';

const BOARD = 3.4; // the lab's board: the foe this far from the attacker (the effects are written on it)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The library entry that plays a card's skill: a Linh Thú's own, else its element's ordinary hit. */
export const entryOf = card => skillEntry(card.id) || basicEntry(card.el);

/** The effects kit of this Show (made once, in its scene). */
export function kitOf(show) {
  if (!show.skillV) {
    show.skillV = new VFX(show.stage.scene, show.stage.camera);
    try { show.skillV.warm(() => show.stage.engine.renderer.render(show.stage.scene, show.stage.camera)); } catch (_) { /* a frame later */ }
  }
  return show.skillV;
}

/** Per match: what has been seen (the cut-in rules), and the layout last used. */
export function matchOf(show) {
  if (!show.cutRules) show.cutRules = { seen: new Set(), last: -1, big: 0, played: [] };
  return show.cutRules;
}

/** How long the card's skill lasts (ms at ×1, the cut-in runs inside it): the last blow and a short tail. */
export function lengthOf(card) {
  const S = showOf(entryOf(card), { small: 1 }), last = S.hits[S.hits.length - 1];
  return Math.min(S.end, last.at + 700);
}
const hexOf = n => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
const speedOf = show => (show.speed || 1) * (show.clock && show.clock.fast ? 3 : 1);

class SkillAct extends Act {
  /**
   * @param {object} show player.js Show
   * @param {object} entry skill-show library entry
   * @param {{ me: object, foe?: object }} cast the fighters (fight.js sides)
   * @param {{ rate?: number, hit?: (share: number) => void, rarity?: string, bigTurn?: boolean }} how
   */
  constructor(show, entry, cast, how = {}) {
    const small = show.T.beast, S = showOf(entry, { small }), feel = gameData.duelFeel, tier = entry.type === 'divine' ? 'big' : 'skill';
    const last = S.hits[S.hits.length - 1], n = S.hits.length, beats = [];
    for (const m of S.moves) beats.push([m.at, m.what, { ...m.p }]);
    // the tier's own landing (skillLooks tiers.<tier>.finish): bloom, rings, sparks (a Linh Thú's skill only), a stronger shake, a flash, a dim, aftershocks
    const L = S.look, F = entry.type === 'skill' && L && L.T.finish, quality = Settings.get('quality') || 'high';
    if (F) {
      S.fx.push([last.at, finishFx(L)]);
      for (let i = 1; i <= (quality === 'high' ? F.pops : Math.min(1, F.pops)); i++) { // (Medium: one aftershock)
        S.fx.push([last.at + 105 * i, finishFx(L, i)]);
        beats.push([last.at + 105 * i, 'shake', { by: feel.shake.skill * (L.T.power || 1) * F.shake * 0.5 / i }]);
      }
      if (F.flash) beats.push([last.at, 'flash', { ms: 170, power: F.flash, tint: hexOf(L.acc.col) }]);
      if (F.dim && quality === 'high') beats.push([last.at - 240, 'dim', { to: F.dim, tint: hexOf(L.pal.dark), ms: 220 }], [last.at + 380, 'dim', { to: 0, ms: 300 }]);
    }
    S.hits.forEach((h, i) => {
      const final = i === n - 1;
      beats.push([h.at, 'hit', { share: final ? 1 : (i + 1) / (n + 0.5) }]);
      beats.push([h.at, 'shake', { by: feel.shake[final ? tier : 'hit'] * (final ? (h.power || 1) * (F ? F.shake : 1) : 1), push: final ? 0.04 : 0 }]);
      beats.push([h.at, 'freeze', { ms: final ? 90 : feel.stop.hit * 0.6 }]);
      beats.push([h.at + 2, 'flinch', { who: 'foe', ms: final ? 140 : 80, far: final ? 0.4 : 0.2 }]);
    });
    S.fx.sort((a, b) => a[0] - b[0]);
    S.fx.forEach(([at], i) => beats.push([at, 'vfx', { i }]));
    if (S.summon) {
      const sky = '#' + (S.sky ? S.sky.col : 0x203040).toString(16).padStart(6, '0');
      beats.push([S.sky ? S.sky.at : 100, 'dim', { to: 0.7, tint: sky, ms: 360 }], [S.end - 500, 'dim', { to: 0, ms: 400 }]);
    }
    const end = Math.min(S.end, last.at + 700);
    super(show, { ms: end, beats }, cast, { ...how, tier, band: false });
    this.entry = entry; this.S = S; this.loops = []; this.vdt = 0; this.landAt = last.at;
    const V = this.V = kitOf(show), me = cast.me.home, foe = cast.foe ? cast.foe.home : { x: me.x + BOARD, z: me.z };
    this.far = Math.hypot(foe.x - me.x, foe.z - me.z) || BOARD;
    this.k = this.far / BOARD;
    this.dir = { x: (foe.x - me.x) / this.far, z: (foe.z - me.z) / this.far };
    this.ctx = { A: { root: { position: new THREE.Vector3() } }, F: new THREE.Vector3(BOARD, 0, 0), loop: (ms, fn) => this.loops.push({ t0: this.t, t1: this.t + ms, fn }), sky: () => {} };
    V.setQuality(Settings.get('quality') || 'high');
  }
  get verbs() { return VERBS; }
  /** The kit lies on this table: the attacker at the origin, the foe `BOARD` metres along +x. */
  frame() { const m = this.cast.me.home; this.V.setFrame(m.x, m.z, this.dir.x, this.dir.z, this.k); }
  sync() {
    this.frame();
    const b = this.cast.me.beast, V = this.V;
    this.ctx.A.root.position.set(V.lx(b.m.x, b.m.z), (b.m.y + (b.floor || 0)) / this.k, V.lz(b.m.x, b.m.z));
  }
  /** Low plays the landing's parts only (blow, number, sound and one burst); the wind-up and the trails are left out. */
  fire(i) {
    if (Settings.get('quality') === 'low' && this.S.fx[i][0] < this.landAt - 130) return;
    this.sync(); try { this.S.fx[i][1](this.V, this.ctx, {}); } catch (e) { console.error('skill fx', this.entry.id, e); }
  }
  step(r) {
    const was = this.t;
    super.step(r);
    const dt = Math.min(0.066, Math.max(0, this.t - was) / 1000);
    this.sync();
    for (let i = this.loops.length - 1; i >= 0; i--) {
      const l = this.loops[i];
      if (this.t > l.t1) { this.loops.splice(i, 1); continue; }
      if (this.t >= l.t0) { try { l.fn(dt); } catch (e) { console.error('skill loop', e); } }
    }
    this.V.update(dt);
  }
  over() {
    super.over();
    this.V.clear();
    stopCutIn();
  }
}

const VERBS = { ...ONCE, vfx(act, p) { act.fire(p.i); } };

/**
 * Play a card's skill in the new style; resolves when it is over. The cut-in comes by the rules (cut-rules.js): first use of a
 * epic / legendary skill in full, then short, a name pop for the rest; a big scene in the turn shrinks it.
 * @returns {Promise<void>}
 */
export async function playSkill(show, card, cast, how) {
  const entry = how.entry || entryOf(card), M = matchOf(show);
  const seenInMatch = M.seen.has(entry.id);
  M.seen.add(entry.id); M.played.push(entry.id);
  const setting = Settings.get('cutScene') || 'full';
  const kind = entry.type === 'basic' ? 'none' : cutKind({ tier: entry.tier, divine: entry.type === 'divine', setting, seenInMatch, seenRecently: memory.seen(entry.id), bigTurn: !!how.bigTurn });
  const act = new SkillAct(show, entry, cast, { ...how, rate: (how.rate || 1) * (seenInMatch ? 1 / show.T.again : 1) });
  if (kind !== 'none') {
    const layout = layoutOf(entry.id, entry.el, M.last);
    M.last = layout.index;
    const side = act.left ? 'L' : 'R', quality = Settings.get('quality') || 'high', name = nameOf(entry, card);
    cutIn({ id: entry.beast, colour: '#' + colourOf(entry.el).getHexString(), name }, { kind, quality, side, speed: speedOf(show), layout, at: 0.3, x: 0.5 });
    const host = document.getElementById('cutin2');
    if (host) host.style.pointerEvents = 'none'; // (the duel's taps go through it)
  }
  await act.play();
}
/** What the skill is called (its key), else the beast's name. */
function nameOf(entry, card) {
  if (entry.key) { const s = t(entry.key); if (s && s !== entry.key) return s; }
  return card.name || entry.id;
}
/**
 * A Thần Thú's summon for an element combo (`kind: 'element'`, three beasts of one hành): the beast of the element rises from the
 * middle of the cards that made it, grows to a giant and strikes the foes' row; the sky takes the element's colour. `hit(1)` is
 * the blow landing (the combo's effects are shown then).
 */
export async function playDivine(show, ev, el, hit) {
  const T = show.table, entry = entries().find(e => e.id === `divine_${el}`);
  const mid = list => ({ x: list.reduce((n, p) => n + p.x, 0) / list.length, z: list.reduce((n, p) => n + p.z, 0) / list.length });
  const home = mid(ev.slots.map(i => T.slot(ev.side, i))), far = mid([0, 1, 2].map(i => T.slot(1 - ev.side, i)));
  const b = show.beast(entry.beast, (show.tall ? 1.4 : 1.5) * show.T.beast);
  b.floor = 0.145; b.glow = true; show.beasts.add(b);
  const me = { beast: b, home, face: Math.atan2(-(far.z - home.z), far.x - home.x), card: { el, id: entry.beast }, obj: null, extra: true, hidden: true };
  const foe = place(far);
  try { await playSkill(show, me.card, { me, foe }, { entry, rate: 1, hit: share => hit(share), rarity: 'legendary', bigTurn: false }); } finally { show.dropBeast(b); }
}
export { clamp };
