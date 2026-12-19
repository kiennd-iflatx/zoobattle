/**
 * The newcomer's scenario (FEATURES.homeIntro; docs/nana/luat-choi.md): the scenes of game-data homeQuest.intro, one
 * lit thing at a time, everything else asleep. The server says which scene is at hand (homequest/state.js `Quest.intro`) and
 * pays; this package, downloaded for a newcomer only (homequest/plugin.js), plays it and starts it again after a reload or a
 * lost connection. A scene = an entry of ./scenes.js; the spotlight and the hand: ./light.js; things of the world: ./props.js;
 * the buttons coming out: ./hud.js. Remove it: this folder and what homequest/plugin.js and homequest.css say of it.
 */
import './intro.css';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Network } from '../../network.js';
import { Registry } from '../../engine/registry.js';
import { Sound } from '../../audio/sound.js';
import { MomentHold } from '../../ui/moment-hold.js';
import { closeOthers } from '../../ui/overlays.js';
import { rewardPop } from '../../ui/sfx-text.js';
import { canvasRect } from '../../ui/canvas-rect.js';
import { holdLook } from '../ambience.js';
import { app, Player } from '../player.js';
import { AutoWalk } from '../auto-walk.js';
import { loadGame, loadHome } from '../duel/parts.js';
import { onFrame } from '../frame-hooks.js';
import { homesteadState } from '../homestead/index.js';
import { markDevice } from '../newbie-device.js';
import { getEngine, getWorld } from '../state.js';
import { firstBeast, lightBeast } from '../homequest/beast.js';
import { walk } from '../homequest/go.js';
import { Quest } from '../homequest/state.js';
import { Light } from './light.js';
import { SCENES } from './scenes.js';
import { reveal, itemIconOf } from './hud.js';

const STOP = Symbol('stop');
const AGAIN_SEC = 3, ANSWER_SEC = 6, FRAME_MAX = 0.1;
/** No wait of the scenario lasts forever: what nobody can be waited for gives up after this (and says so); a wait for her own tap says `HUMAN`. */
const FAILSAFE_SEC = 40, HUMAN = Infinity;
const seen = Object.fromEntries(gameData.homeQuest.intro.map(s => [s.id, !!s.event])); // scenes the server sees over by itself
const v = new THREE.Vector3();

/** One playing of it, from the scene at hand; what the scenes ask for (`c`). */
class Run {
  constructor() {
    this.waits = []; this.mine = []; // what is waited for; what the scene at hand takes back
    this.focus = null; this.payFrom = null; this.onPaid = null;
    this.light = new Light({ skip: () => this.skip() });
    this.unframe = onFrame('intro', dt => this.frame(Math.min(dt, FRAME_MAX)));
    this.unlook = holdLook('intro'); // daylight, whatever the hour and the weather
    this.keys = e => this.key(e);
    window.addEventListener('keydown', this.keys, true);
    MomentHold.set('intro', true);
    document.body.classList.add('intro-on');
  }
  get home() { return homesteadState(); }
  get me() { return app.player; }
  get dueling() { return document.body.classList.contains('duel-on'); }

  async play() {
    if (!await this.until(() => app.screen === 'game' && this.me && this.home && this.home.world === getWorld(), 180)) { console.error('[intro] the home never came up'); this.skip(); return; }
    closeOthers();
    while (Quest.intro) {
      const id = Quest.intro;
      if (SCENES[id]) await SCENES[id](this);
      this.clean();
      if (!seen[id]) await this.done(id);
      await this.wait(0.05);
    }
  }

  /* ── Waiting ── */
  frame(dt) {
    if (!this.me) return;
    for (const w of [...this.waits]) {
      const i = this.waits.indexOf(w);
      if (i >= 0 && w.fn(dt)) this.waits.splice(i, 1);
    }
    this.light.frame(dt, this.dueling);
  }
  /** Until fn(dt) is true (resolves true), with `most` seconds at most (false: it ran out, and a client error says what was waited for, unless `quiet`: a wait that is allowed to run out). */
  until(fn, most = FAILSAFE_SEC, quiet = false) {
    let t = 0;
    const loud = !quiet;
    return new Promise((ok, no) => {
      if (this.dead) no(STOP);
      else this.waits.push({ fn: dt => { if (fn(dt)) { ok(true); return true; } if ((t += dt) < most) return false; if (loud) console.error(`[intro] "${Quest.intro}" gave up waiting ${most} s for: ${String(fn).slice(0, 90)}`); ok(false); return true; }, ok: () => {}, no });
    });
  }
  /** A promise of a loaded part, `sec` at most (null: it did not come, and a client error says so). */
  async within(promise, sec, what) {
    let timer;
    const late = new Promise(ok => { timer = setTimeout(() => ok(null), sec * 1000); });
    const got = await Promise.race([promise.catch(e => { console.error(`[intro] ${what}:`, e); return null; }), late]);
    clearTimeout(timer);
    if (got === null) console.error(`[intro] ${what} did not come within ${sec} s`);
    return got;
  }
  /** Her own tap, her own pace: nothing gives up. */
  human(fn) { return this.until(fn, HUMAN); }
  wait(sec) { let t = 0; return this.until(dt => (t += dt) >= sec); }
  /** Every frame until it says true, with nobody waiting. */
  run(fn) { this.until(fn, HUMAN).catch(() => {}); }
  /** Something the scene takes back when it ends, however it ends. */
  own(back) { this.mine.push(back); }
  /** The server told that a scene is over, until it says so too. */
  async done(id) {
    let at = AGAIN_SEC;
    await this.until(dt => {
      if (Quest.intro !== id) return true;
      if ((at += dt) >= AGAIN_SEC) { at = 0; Quest.introDone({ done: id }); }
      return false;
    }, ANSWER_SEC * 3); // (still not told over: the scene plays again, whatever it left)
  }

  /* ── Showing ── */
  /** One lit thing (`at()` → a place on the screen, words: an i18n key of homequest.intro_*) until it is tapped. */
  async tap(spec) {
    let hit = false;
    this.light.show({ ...spec, tapped: () => { hit = true; } });
    await this.human(() => hit);
    this.light.hide();
    Sound.play('pop');
  }
  /** A place of the world on the screen, `m` metres round it. */
  at(p, m, up = 0) {
    const cam = getEngine().camera, r = canvasRect(getEngine().renderer.domElement);
    v.set(p.x, p.y + up, p.z).project(cam);
    const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
    v.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(m); v.x += p.x; v.y += p.y + up; v.z += p.z;
    v.project(cam);
    return { x, y, r: Math.max(34, Math.hypot(r.left + (v.x + 1) / 2 * r.width - x, r.top + (1 - v.y) / 2 * r.height - y)) };
  }
  /** An element of the screen. */
  el(selector) {
    const e = document.querySelector(selector), r = e && e.getBoundingClientRect();
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(r.width, r.height) / 2 + 8 } : null;
  }
  ground(x, z) { const w = getWorld(); return w.lifts.length ? w.liftAt(x, z) : 0; }
  /** The camera there ({ x, z, closer }, nearer than usual); none: back on her. */
  look(to) {
    if (this.focus && app.viewFocus === this.focus) app.viewFocus = null;
    this.focus = to ? { y: this.ground(to.x, to.z), ...to } : null;
    if (this.focus) app.viewFocus = this.focus;
  }
  /** The camera from her to a place, at its own pace, in a wide swoop by `over` ({ x, z, closer } off the straight way). */
  async glide(to, over, sec) {
    const p = this.me.g.position, from = { x: p.x, z: p.z, closer: 1 };
    this.look({ ...from, snap: true });
    const f = this.focus;
    if (to.fit) f.fit = to.fit; // (the circle that stays in view: where she stands and where it falls)
    let t = 0;
    await this.until(dt => {
      t += dt;
      const k = Math.min(1, t / sec), e = k * k * (3 - 2 * k), out = Math.sin(e * Math.PI);
      for (const a of ['x', 'z', 'closer']) f[a] = from[a] + (to[a] - from[a]) * e + over[a] * out;
      return k >= 1;
    });
    f.snap = false;
  }
  far(p) { const q = this.me.g.position; return Math.hypot(p.x - q.x, p.z - q.z); }
  /** She walks there by herself; over within `near` metres of it, or once she stands still. */
  async walk(p, near = 0.8) {
    walk(p.x, p.z);
    let on = false, still = 0;
    await this.until(dt => {
      on = on || AutoWalk.walking;
      still = AutoWalk.walking ? 0 : still + dt;
      return this.far(p) < near || (on ? still > 0.1 : still > 0.6);
    }, 12, true);
    AutoWalk.cancel();
  }
  face(p) { const q = this.me.g.position; this.me.heading = Math.atan2(-(p.z - q.z), p.x - q.x); }
  /** What she is doing is over. */
  idle() { return this.until(() => !this.me.busy && !this.me.overlay, 4, true); }
  /** Uses a point of the world as the hand button does (a bed to pick, a beast to pet). */
  async use(point) {
    if (!point || !Registry.interactions.get(point.kind)) return;
    Player.use(this.me, point);
    await this.idle();
  }
  paid(d) {
    if (this.onPaid) this.onPaid(d);
    else if (this.me) rewardPop(this.me, { coins: d.coins, xp: d.xp, item: itemIconOf(d.item), from: this.payFrom });
  }

  /* ── Ending ── */
  key(e) {
    if (this.dueling || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) this.light.press();
  }
  skip() {
    if (this.skipped) return;
    this.skipped = true;
    Quest.introDone({ skip: true });
    if (this.dueling) loadGame().then(m => m.closeDuel()).catch(() => {});
    this.stop();
  }
  stop() {
    this.dead = true;
    for (const w of this.waits.splice(0)) w.no(STOP);
  }
  /** What the scene brought, taken back. */
  clean() {
    for (const back of this.mine.splice(0).reverse()) { try { back(); } catch (e) { console.error(e); } }
    this.light.hide();
    this.look(null);
    this.payFrom = this.onPaid = null;
    lightBeast(null);
  }
  /** Skipped: the Linh Thú stands there, the buttons are back, the same pay. */
  async leave() {
    for (let t = 0; Quest.intro && t < ANSWER_SEC; t += 0.1) await new Promise(r => setTimeout(r, 100));
    const s = Quest.state;
    if (s && s.beast && !firstBeast()) loadHome().then(m => m.yard([s.beast])).catch(e => console.error(e));
    await reveal(90);
  }
  free() {
    this.clean();
    this.unframe(); this.unlook();
    window.removeEventListener('keydown', this.keys, true);
    MomentHold.set('intro', false);
    this.light.free();
    document.body.classList.remove('intro-on');
    for (const e of document.querySelectorAll('.in-out')) e.classList.remove('in-out');
  }
}

let run = null;
export async function start() {
  if (run || !Quest.intro) return;
  const r = run = new Run();
  try { await r.play(); } catch (e) { if (e !== STOP) { console.error(e); r.skip(); } } // (a scene that broke never holds her)
  r.clean(); r.light.off();
  if (r.skipped) await r.leave().catch(e => console.error(e));
  r.free();
  run = null;
  if (!Quest.intro) markDevice(); // (a guest with nothing saved: not again on this device)
}
const stop = () => { if (run && !run.skipped) run.stop(); };
Network.on('onDisconnect', stop);
Network.on('onJoined', stop);
Quest.on((what, d) => {
  if (what === 'state' && !Quest.state) stop();
  if (what === 'paid' && d.what === 'intro' && run) run.paid(d);
});
