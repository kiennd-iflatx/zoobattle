// Lớp Chạy (SCENES-DEV §3): plain code, no tokens. Plays a plan beat by beat in real time: says, faces and the
// activity card (with the camera hint) go out at the start of a beat; goto and act move the body, one at a time,
// each waiting for the game's `done` (and an act also for its seconds, so the pace is right even if `done` comes
// early). A goto that fails picks the nearest other spot. Long acts are cut in chunks the game accepts (≤ actSecMax).
// The layer above may insert beats after the current one, replace the rest, or ask to stop at the next boundary.
import { SCENE_MOODS } from './vocab.js';

export class Runner {
  // io: { heavy(op, fields) -> cmd id | null, light(cmd), log(s) }; hooks: { onBeat(beat, i, plan), onEnd(plan, result) }
  constructor({ cfg, vocab, io, hooks = {} }) {
    this.cfg = cfg;
    this.vocab = vocab;
    this.io = io;
    this.hooks = hooks;
    this.plan = null;
    this.i = -1;          // current beat index
    this.steps = [];      // what is left of the current beat
    this.cur = null;      // the heavy step in flight { k, id, sentAt, until, spot, tries }
    this.stopAtBoundary = null; // a reason: the layer wants to switch jobs after this beat
    this.pausedUntil = 0;
    this.lastActivity = null;
    this.busyUntil = 0;   // ms: the body is doing something until then (for "never stand still" stats)
    this.failed = new Set();
    this.fixes = [];
  }

  get running() { return !!this.plan; }
  get beat() { return this.plan && this.i >= 0 ? this.plan.beats[this.i] : null; }
  // can she talk right now (the mouth is free)? Between beats: yes.
  get talkable() { const b = this.beat; return !b || b.talkable !== false; }
  get atBoundary() { return !this.plan || (!this.cur && !this.steps.length); }
  get remaining() { return this.plan ? this.plan.beats.slice(this.i + 1) : []; }
  // what she is doing, for a line like "đợi Nana {doing} xong nha"
  get doing() { const b = this.beat; return (b && (b.activity || b.note)) || this.plan?.title || null; }

  start(plan, now) {
    this.plan = plan;
    this.i = -1;
    this.steps = [];
    this.cur = null;
    this.stopAtBoundary = null;
    this.failed = new Set();
    this.fixes = [];
    this.lastActivity = null;
    this.startedAt = now;
  }

  end(result, now) {
    const plan = this.plan;
    this.plan = null;
    this.steps = [];
    this.cur = null;
    this.i = -1;
    if (plan) this.hooks.onEnd?.(plan, result, now);
  }

  pause(ms, now) { this.pausedUntil = Math.max(this.pausedUntil, now + ms); }

  insertNext(beats) {
    if (!this.plan) return false;
    this.plan.beats.splice(this.i + 1, 0, ...beats);
    return true;
  }

  replaceRest(beats) {
    if (!this.plan) return false;
    this.plan.beats.splice(this.i + 1, this.plan.beats.length, ...beats);
    return true;
  }

  // The game's answer to a command. Returns true when it was one of ours.
  onDone(id, ok, why, now) {
    const c = this.cur;
    if (!c || c.id !== id) return false;
    c.done = true;
    c.ok = ok;
    c.why = why;
    if (c.k === 'goto') this.afterGoto(c, now);
    return true;
  }

  afterGoto(c, now) {
    if (c.ok) { this.cur = null; return; }
    this.failed.add(c.spot);
    const alt = c.tries < 2 ? this.vocab.alternativeSpot(c.spot, this.failed) : null;
    this.io.log(`goto ${c.spot} failed (${c.why || '?'})${alt ? `: trying ${alt}` : ': staying here'}`);
    this.fixes.push({ spot: c.spot, alt, why: c.why || null });
    this.cur = null;
    if (alt) this.steps.unshift({ k: 'goto', spot: alt, tries: c.tries + 1 });
    // the beats after this one that go to the failed spot go to the alternative too
    if (alt && this.plan) for (const b of this.plan.beats.slice(this.i + 1)) if (b.goto === c.spot) b.goto = alt;
    void now;
  }

  expand(beat) {
    const s = [];
    const light = [];
    if (beat.face) light.push({ op: 'face', name: beat.face, sec: Math.min(60, Math.max(4, beat.sec || 6)) });
    const text = beat.activity || this.plan.title;
    const cam = beat.cam || null;
    const key = `${text}|${cam}`;
    if (key !== this.lastActivity) {
      light.push({ op: 'activity', text, cam, mood: SCENE_MOODS[this.plan.mood]?.director || 'calm' });
      this.lastActivity = key;
    }
    if (beat.say) light.push({ op: 'say', text: beat.say, scene: true });
    if (light.length) s.push({ k: 'light', cmds: light });
    if (beat.goto) s.push({ k: 'goto', spot: beat.goto, tries: 0 });
    const max = this.cfg.limits.actSecMax;
    let left = beat.act ? (beat.sec || this.cfg.limits.actSecDefault) : (beat.sec || 0);
    const act = beat.act || (left ? 'home_look' : null);
    while (act && left > 0) {
      const sec = Math.min(max, left);
      s.push({ k: 'act', name: act, sec: Math.max(this.cfg.limits.actSecMin, sec) });
      left -= sec;
    }
    if (!beat.act && !beat.goto && !left && beat.say) s.push({ k: 'pause', ms: Math.min(6000, 1500 + beat.say.length * 40) });
    return s;
  }

  // One tick. Returns 'idle' (no plan), 'run', 'paused'.
  step(now) {
    if (!this.plan) return 'idle';
    if (now < this.pausedUntil) return 'paused';
    for (let guard = 0; guard < 20; guard += 1) {
      if (this.cur) {
        const c = this.cur;
        if (c.k === 'pause') { if (now < c.until) return 'run'; this.cur = null; continue; }
        const tmo = (this.cfg.limits.cmdTimeoutSec[c.k] || 10) * 1000 + (c.k === 'act' ? c.sec * 1000 : 0);
        if (c.k === 'act') {
          if (now >= c.until && (c.done || now - c.sentAt >= tmo)) { this.cur = null; continue; }
          return 'run';
        }
        if (!c.done && now - c.sentAt >= tmo) { this.io.log(`goto ${c.spot} timed out`); this.cur = null; continue; }
        return 'run';
      }
      if (this.steps.length) {
        const st = this.steps.shift();
        if (st.k === 'light') { for (const c of st.cmds) this.io.light(c); continue; }
        if (st.k === 'pause') { this.cur = { k: 'pause', until: now + st.ms }; this.busyUntil = Math.max(this.busyUntil, now + st.ms); continue; }
        if (st.k === 'goto') {
          const id = this.io.heavy('goto', { spot: st.spot });
          if (!id) return 'run';
          this.cur = { k: 'goto', id, spot: st.spot, sentAt: now, tries: st.tries };
          this.busyUntil = Math.max(this.busyUntil, now + 4000);
          return 'run';
        }
        if (st.k === 'act') {
          const id = this.io.heavy('act', { name: st.name, sec: st.sec });
          if (!id) return 'run';
          this.cur = { k: 'act', id, name: st.name, sec: st.sec, sentAt: now, until: now + st.sec * 1000 };
          this.busyUntil = Math.max(this.busyUntil, now + st.sec * 1000);
          return 'run';
        }
        continue;
      }
      // beat boundary
      if (this.stopAtBoundary) { const why = this.stopAtBoundary; this.stopAtBoundary = null; this.end(why, now); return 'idle'; }
      this.i += 1;
      const beat = this.plan.beats[this.i];
      if (!beat) { this.end('done', now); return 'idle'; }
      this.steps = this.expand(beat);
      this.hooks.onBeat?.(beat, this.i, this.plan, now);
    }
    return 'run';
  }
}
