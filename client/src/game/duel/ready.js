/**
 * Everything a match will show, made before it shows: an old tablet takes 50 to 800 ms to bake an effect's film, link a
 * shader, build and send up a model, and a fight has no such moment. Under the first screen: the effects and their
 * shaders, the props. Then, whenever nothing moves on the table, the beasts whose cards are
 * known, one step a frame. What was made stays until the match is over: nothing is thrown away in the middle of it.
 */
import { makeAura } from '../spirit-aura.js';
import { makeBeast } from './beast.js';
import { prop, swarm, KINDS } from './props.js';
import gameData from '@shared/game-data';
import { combosWith, isBig } from '@shared/duel/combos';
import { actorsOf } from './act.js';
import { flockOf, hasFlock } from './flock.js';

const ELEMENTS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const FILMS = ['poof', 'heart-pickup', 'status/burning', { id: 'stunned', span: [0, 1.2] }];
/** Far under the table: drawn, never seen. */
const UNDER = -40, UNDER_VIEW = -2;
/** A shader that takes longer is waited for no more, ms. */
const SHADERS_MS = 2500;

export class Ready {
  constructor(show) {
    this.show = show;
    this.stock = new Map();   // beast id → [beast], the ones put by
    this.wanted = new Set();  // beast ids to make
    this.crowds = new Set();  // crowds to make (flock.js)
    this.making = null;       // { id, b }: the one being made
    this.jobs = [];
    this.first = null;        // the first screen's job: it goes on whatever the match
  }
  /* ── The first screen ───────────────────────────────── */
  begin() {
    const { fx } = this.show;
    fx.warm(ELEMENTS.map(element => ({ recipe: 'strike', element })), FILMS);
    this.jobs.push(this.first = this.effects(), this.props());
  }
  /** A beast's card is known: it may come out. */
  want(card) {
    if (!card || !card.id || card.kind === 'trick') return;
    for (const id of [card.id, ...actorsOf(card)]) if (!this.has(id)) this.wanted.add(id);
    const small = combosWith(gameData.duel, card).filter(id => !isBig(gameData.duel.combos[id]));
    this.show.cutin.load(card.id, small.length > 0);
    for (const id of small) this.wantCombo(id);
  }
  /** A combo may go off soon: its beasts, its paintings, its crowds (one of the cards that make it, '@0', is known by its card). */
  wantCombo(id) {
    const score = gameData.comboActs[id];
    if (!score) return;
    for (const a of Object.values(score.actors || {})) if (a.beast[0] !== '@' && !this.has(a.beast)) this.wanted.add(a.beast);
    for (const [, what, p] of score.beats) {
      if (what !== 'picture' && what !== 'flock') continue;
      if (p.of[0] === '@') continue;
      if (what === 'picture') this.show.cutin.load(p.of, true); else if (!hasFlock(p.of)) this.crowds.add(p.of);
    }
  }
  has(id) { return (this.stock.get(id) || []).length > 0 || (this.making !== null && this.making.id === id); }
  get idle() { return !this.jobs.length && !this.wanted.size && !this.crowds.size && !this.show.cutin.fresh.length; }

  /** Once a frame while nothing moves. @returns whether something is being made */
  step() {
    if (!this.jobs.length) {
      if (this.show.cutin.upload(this.show.stage.engine.renderer)) return true;
      if (!this.wanted.size && this.crowds.size) { const id = this.crowds.values().next().value; this.crowds.delete(id); this.jobs.push(this.crowd(id)); return true; }
      if (!this.wanted.size) return false;
      const id = this.wanted.values().next().value;
      this.wanted.delete(id);
      if (this.has(id)) return false;
      this.jobs.push(this.beast(id));
    }
    const job = this.jobs[0];
    let done = true;
    try { done = job.next().done; } catch (e) { console.error(e); }
    if (done) { const i = this.jobs.indexOf(job); if (i >= 0) this.jobs.splice(i, 1); }
    return true;
  }
  /** Its shaders made while the frames go on. */
  *compiled(...things) {
    // a scene piece by piece, a frame each: where the browser links a shader at once (no parallel compile: Safari), all at one go was a stall
    const parts = things.flatMap(o => (o.isScene ? o.children.slice() : [o]));
    let left = parts.length;
    const until = performance.now() + SHADERS_MS, done = () => { left--; };
    for (const o of parts) { this.show.stage.compile(o).then(done, done); yield; }
    while (left > 0 && performance.now() < until) yield;
  }
  *effects() {
    const { fx, stage, cards, shapes } = this.show, scene = stage.scene;
    stage.hold = true;
    try {
      yield;
      const from = { x: 0, y: UNDER, z: 0 }, to = { x: 1, y: UNDER, z: 0 }, playing = [];
      for (const element of ELEMENTS) {
        for (const h of [fx.skill({ recipe: 'strike', element, tier: 2, from, to, r: 1, size: 0.6, sec: 0.4 }), fx.impact(element, to, 1)]) if (h) playing.push(h);
        yield;
      }
      // the skills' painted shapes: their picture on the GPU
      let here = false;
      const until = performance.now() + SHADERS_MS;
      shapes.load().then(() => { here = true; });
      while (!here && performance.now() < until) yield;
      if (shapes.map) stage.engine.renderer.initTexture(shapes.map);
      yield; // (a frame for each piece below: together they were one 0.3 s frame on a weak device)
      shapes.warming = true;
      for (let i = 0; i < 3; i++) { fx.blow(0, UNDER, 0, { dir: { x: 1, z: 0 }, big: i > 0 }); yield; }
      // the auras' shapes, every one of them between these two
      const auras = [];
      for (const el of ['hoa', 'moc']) {
        const a = makeAura({ el, rank: 'legendary', rad: 1, h: 1 });
        auras.push(a); a.position.y = UNDER_VIEW; scene.add(a); stage.inside(() => a.step(1));
        yield;
      }
      fx.ring(0, 0, { y: UNDER, dur: 0.3 }); fx.puffs(0, 0, { base: UNDER, dur: 0.3 }); yield;
      fx.sparks(0, UNDER, 0, { dur: 0.3 }); yield;
      fx.sparks(0, UNDER, 0, { dur: 0.3, glow: 0.5 });
      yield;
      yield* this.compiled(scene);
      stage.hold = false;
      yield; yield; // (drawn: their buffers are on the GPU)
      shapes.warming = false;
      for (const h of playing) h.dispose();
      for (const a of auras) { a.free(); scene.remove(a); }
    } finally { stage.hold = shapes.warming = false; }
    while (cards.tint()) yield;
  }
  /** Shown to the GPU once, too small to be seen. */
  *drawn(o) {
    const { scene } = this.show.stage, s = o.scale.x;
    scene.add(o);
    o.scale.setScalar(0.001);
    yield; yield;
    o.scale.setScalar(s);
    scene.remove(o);
  }
  *props() {
    const { scene } = this.show.stage;
    for (const kind of KINDS) {
      const p = prop(kind, scene);
      p.scale.setScalar(0.001);
      yield;
      p.free();
    }
    const s = swarm(12, scene);
    s.place(0, 0, 0, 0.1, 0, 0.001);
    yield* this.compiled(s.mesh);
    yield;
    s.free();
  }

  /* ── The beasts ─────────────────────────────────────── */
  build(id) { const b = makeBeast(id).dress(); b.of = id; return b; }
  *beast(id) {
    const b = this.build(id), { scene } = this.show.stage;
    this.making = { id, b };
    yield;
    yield* this.compiled(b.root);
    scene.add(b.root);
    b.m.s = 0.01; b.m.y = -2; b.update(0);
    b.root.visible = true;
    yield; yield;          // (as itself, then as it is when hit and when a counter blackens it)
    for (const kind of ['white', 'soot']) { b.paint(kind); yield* this.compiled(b.root); yield; yield; }
    this.making = null;
    this.put(b);
  }
  /** A crowd: made, its shaders linked, drawn once where nobody looks. */
  *crowd(id) {
    const f = flockOf(id), { scene } = this.show.stage;
    yield;
    f.open(scene, 1); f.put(0, UNDER_VIEW, 0, 0, 0, 0.01); f.end();
    yield* this.compiled(...f.list);
    yield; yield;
    f.close();
  }
  /** The crowd of a combo's show. */
  flock(id) { return flockOf(id); }
  /** A beast put by for its next turn. */
  put(b) {
    b.rest();
    const by = this.stock.get(b.of) || [];
    this.stock.set(b.of, by);
    by.push(b);
  }
  /** A beast for the table: one put by, one being made (as far as it is), else a new one. */
  take(id) {
    const by = this.stock.get(id);
    let b = by && by.pop();
    if (!b && this.making && this.making.id === id) { b = this.making.b; this.making = null; this.jobs.shift(); b.rest(); }
    this.wanted.delete(id);
    if (b) b.gone = false; else { b = this.build(id); this.hurry(b); }
    return b;
  }
  /** One whose card was only turned now: its shaders are made before it is drawn. */
  hurry(b) {
    b.root.visible = false;
    const show = () => { b.root.visible = true; };
    this.show.stage.compile(b.root).then(show, show);
    setTimeout(show, 900);
  }
  /** Another match: what was made for this one goes. */
  empty() {
    for (const by of this.stock.values()) for (const b of by) b.free(true);
    if (this.making) this.making.b.free(true);
    this.making = null;
    this.stock.clear(); this.wanted.clear(); this.crowds.clear();
    this.jobs = this.jobs.filter(j => j === this.first);
    if (!this.jobs.length) this.show.stage.hold = false;
  }
}
