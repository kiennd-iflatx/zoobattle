/**
 * The film director on the live view's page (game/live-view: the AI live channel "Nana"). It reads what the player of
 * the page (Nana) does each frame, asks the pure director (./core.js) for the shot and puts the game's camera on it
 * (./stage.js): straight cuts, a dip through dark on a place or time-of-day change, black on a new day.
 *
 * Hooked in by ONE line in ../view.js (in place of `startCamera();`, the calm follow camera it replaces):
 *   import('./director/live.js').then((m) => m.startDirector());
 *
 * For the brain (window.__live, set up by view.js), once it runs:
 *   __live.director.hint({ mood: 'calm'|'happy'|'emotional', focus: personId|null })   soft, read at the next cut
 *   __live.director.event({ kind: 'chat'|'guest', priority: 1|2|3, focus })             a surprise (chat lines and
 *                                         guests coming into the home are sent by themselves: pushChat is wrapped)
 *   __live.director.log() / .stats() / .current()                                      what it cut and why
 * Only on the live view's page; a normal player's camera is never touched.
 */
import { app } from '../../player.js';
import { getEngine, getWorld } from '../../state.js';
import { onFrame } from '../../frame-hooks.js';
import { homesteadState } from '../../homestead/index.js';
import { worldNow } from '../../server-clock.js';
import { buildingAt } from '@shared/homestead';
import { timeOfDay, DAY_MS, DAY_OFFSET_MS } from '@shared/world-clock';
import { createDirector } from './core.js';
import { takeCamera, applyPose, makeCurtain, sceneSight } from './stage.js';
import { PERSON_H } from './frame.js';

export const NEAR_M = 14;              // people within this many metres are passed to the director
export const DOLLHOUSE_AZ = Math.PI / 4; // the side the cabin opens to (building-view.js frames it from +x +z)
export const SIT_K = 0.76;               // a seated person's height as a share of the standing one
export const WAIT_SIGHT = 4;             // seconds the first shot may wait for the scene's sight test to be folded

/** A person of the game as the director reads them. */
export function personState(a, id, nowSec) {
  const p = a.g.position, s = a.g.scale.x || 1;
  const sitting = a.state === 'sit' || /sit/.test(a.posture || ''); // seated (her root sinks with the seat): a shorter figure to frame
  return {
    id, x: p.x, y: p.y, z: p.z, heading: a.heading || 0, height: PERSON_H * s * (sitting ? SIT_K : 1),
    act: (a.overlay && a.overlay.act) || a.act || (a.state === 'sit' ? (a.posture || 'sit') : null),
    moving: (a.vel || 0) > 0.25 || a.state === 'go',
    talking: !!(a.chat && !a.chat.thought && a.chat.until > nowSec),
  };
}

/**
 * The director's input from the game: `me` (Nana: the player of this page) and the people near her, where she is (her
 * yard, the cabin = the dollhouse inside, Sở Thú) and the game clock (`clock`: { day, phase } to fake one, the lab).
 */
export function readGameState({ me = app.player, world = getWorld(), clock = null, inRoom = app.inRoom } = {}) {
  if (!me || !me.g || !world) return null;
  const nowSec = performance.now() / 1000, nana = personState(me, 'nana', nowSec);
  const people = [];
  for (const a of world.people || []) {
    if (a === me || !a.g || a.g.visible === false || a.concealed) continue;
    const p = a.g.position;
    if (Math.hypot(p.x - nana.x, p.z - nana.z) > NEAR_M) continue;
    people.push(personState(a, String(a.id != null ? a.id : a.name || people.length), nowSec));
  }
  const h = homesteadState();
  let place = 'world', indoor = false, room = null;
  if (typeof document !== 'undefined' && document.body.classList.contains('in-plaza')) place = 'plaza';
  else if (h && h.world === world) {
    const b = buildingAt(h.origin, nana.x, nana.z);
    place = b || 'yard'; indoor = !!b; room = b ? inRoom || null : null;
  }
  let day = 0, phase = 'morning';
  if (clock) ({ day, phase } = clock);
  else { const now = worldNow(); day = Math.floor((now - DAY_OFFSET_MS) / DAY_MS); phase = timeOfDay(now).phase; }
  return { nana, people, place, indoor, room, openAz: DOLLHOUSE_AZ, day, phase };
}

/**
 * Start the director. `o`: seed, engine, world (default: the game's), read() → state (default readGameState),
 * stage (the element the curtain covers), hook (false: no frame hook, the caller calls step(dt) itself — the lab's
 * fast-forward), wire (false: leave window.__live alone), onCut(entry, out).
 * @returns {{ director, step(dt), hint, event, stop() }}
 */
export function startDirector(o = {}) {
  const d = createDirector({ seed: o.seed == null ? 1 : o.seed });
  const engineOf = () => o.engine || getEngine();
  const read = o.read || (() => (app.screen === 'game' ? readGameState() : null));
  let world = null, sight = null, release = null, curtain = null, waited = 0;
  const last = { out: null };

  function step(dt) {
    const engine = engineOf(), st = engine && read();
    if (!st) { // the menu, a loading world: the camera is not ours
      if (release) { release(); release = null; }
      if (curtain) curtain.set(0);
      return null;
    }
    const w = o.world || getWorld();
    if (w !== world) { world = w; sight = sceneSight(w); d.setSight(sight.blocked); }
    if (sight) sight.step(sight.ready ? 1.5 : 4); // (folded faster until the first grid serves)
    // the first shot waits (at most WAIT_SIGHT s, the game's own camera meanwhile) for the scene's sight test
    if (!release && sight && !sight.ready && (waited += dt) < WAIT_SIGHT) return null;
    if (!release) release = takeCamera(engine);
    if (!curtain) curtain = makeCurtain(o.stage || engine.renderer.domElement.parentElement);
    d.setAspect(engine.camera.aspect || 16 / 9);
    const out = d.tick(st, dt);
    if (out.pose) applyPose(engine, out.pose);
    curtain.set(out.curtain);
    if (out.entry && o.onCut) o.onCut(out.entry, out);
    last.out = out;
    return out;
  }
  const stopHook = o.hook === false ? null : onFrame('live.director', (dt) => step(Math.min(dt, 0.1)), { order: 50 }); // after the game placed its camera and the other hooks ran

  // the brain's door, and chat lines as surprises
  const api = o.wire === false || typeof window === 'undefined' ? null : window.__live;
  let unwrap = null;
  if (api && typeof api.pushChat === 'function') {
    const push = api.pushChat;
    api.pushChat = (line) => { const ok = push(line); if (ok) d.event({ kind: 'chat', priority: (line && line.priority) || 2 }); return ok; };
    unwrap = () => { if (api.pushChat !== push) api.pushChat = push; };
  }
  const ctl = {
    director: d, step,
    hint: (h) => d.hint(h),
    event: (e) => d.event(e),
    log: () => d.log.slice(-60),
    stats: () => d.stats(),
    current: () => d.current,
    get last() { return last.out; },
    get sight() { return sight; },
    stop() {
      if (stopHook) stopHook();
      if (unwrap) unwrap();
      if (api && api.director === ctl) delete api.director;
      if (release) { release(); release = null; }
      if (curtain) { curtain.remove(); curtain = null; }
    },
  };
  if (api) api.director = ctl;
  return ctl;
}
