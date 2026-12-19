import { t } from '../i18n.js';
import * as FeatureHooks from './feature-hooks.js';
/**
 * Client Game Registry — the client half of server/src/games (DEFS). A booth game (hide and seek,
 * the race, and the ones added later) registers ONE entry here; core code (player.js, app.js,
 * multiplayer.js, auto-walk.js, notifications, icons, tips…) only asks this registry and never
 * names a game.
 *
 * ADD A GAME (client side) = a module that calls `Games.define({...})` + one import line in
 * `game/game-list.js`. Nothing in the core files changes.
 *
 * Leaf module: imports only the leaf feature-hooks, so any module may import it without an import cycle.
 *
 * def (every hook but `id` is optional):
 *   id, order                → order: lower first (update/reset, and which game's message wins)
 *   control()                → the local player's control object while they play, else null
 *   joined()                 → the local player is in this game now: its lobby (waiting for the start)
 *                              or a round, until it ends (not the result); the event banner steps aside
 *   setDeps(deps)            → { model, me, remotes, UI, travel: { roomId(), go(roomId) } } from multiplayer.js; a game defined
 *                              after that call gets the same deps at once
 *   update(dt)               → every frame while in a room
 *   preFrame(dt)             → every frame in app.js before the camera is placed: a game that moves the local
 *                              player itself (and frames it with app.viewFocus) does it here, or the camera
 *                              trails it by one frame (real seconds)
 *   reset()                  → leaving the room / reconnecting
 *   resume(payload)          → MSG.RESUME { kind: id, level, ...the server game's payload }: a held seat is back after a reload; restore the screen (idempotent, shows state only)
 *   agentProps(model, data)  → another player's snapshot props (e.g. a disguise)
 *   lookPuff(x, z)           → draws the puff a player's new look appears in (a character change); the first game
 *                              that has one draws it (hide and seek's ninja smoke)
 *   tap(clientX, clientY)    → a tap on the 3D view; truthy = the game took it, nothing else gets it
 *   onState(state)           → the game's room state (MSG.GAME_STATE { game: id, state }, envelope)
 *   onMessage(type, payload) → any other server message of the game (MSG.GAME { game: id, type,
 *                              payload }: a blow, a dodge… — server/src/games emitGame)
 *   keepOut()                → { x, z, r } the local player may not step into now (a ring closed to
 *                              outsiders while a match is on; the server's keepOut agrees), or null
 *   ahead(id, remote)        → { delay?, extrap?, clamp?(x, z) } how to play another player back this frame
 *                              (multiplayer.js, remote-interp.js: ms behind the server clock, ms it may run
 *                              on past its newest sample, a bound): a rival drawn close to where the server
 *                              has it by now; null for the default playback
 *   footprint(model)         → { x, y, z, r } where a model's ground ring goes (a mount), else null
 *   followersWait(model)     → { x, z, h } where that person's Linh Thú team waits while the game holds
 *                              them (a match in a closed ring), gathered round it as round its owner
 *                              facing h (ai.js updateSpirit), or null: the team follows as usual. Answer
 *                              null for a model the game does not hold
 *   tips                     → [{ id, when(), front? }] the game's first-round tips (ids in game-data
 *                              `tips.minigame`); shown while when() holds (game/tips.js), in front
 *                              of other tips unless front: false
 *   tipButtons               → { '<game>:<what>': css selector } the buttons those tips glow
 *   dev                      → object (or () => object) merged into window.__zoo in dev builds
 *
 * control (every hook optional) — what the core reads while the local player plays:
 *   frozen()        → stand still now (start grid, counting, stunned); act() → the pose meanwhile
 *   still()/moved() → an object until a movement key; moved() is told about the key
 *   speedMult()     → walking factor
 *   leash()         → { x, z, r } the player must stay in, or null
 *   wade()          → may cross rivers;  noPush → other walkers do not push me
 *   hideMarks       → the ground's marker badges (collectibles) are not drawn (a game high above the zoo)
 *   skill()         → what Space does (the core does nothing else on Space)
 *   busyMsg         → toast when another action (sit, wave, photo…) is tried
 *   focus           → quiet screen: no animal/player rings, room news, own bubbles, zone toasts,
 *                     binoculars or pickups (hide and seek)
 *   look()          → { x, z } where the camera looks, as an offset from the player (a course's goal
 *                     ahead stays on screen), or null; binoculars still win while used
 *   drift(dt)       → { dx, dz } metres the game moves the player this step whatever the keys say
 *                     (knocked back, a dodge dash)
 *   faceLock()      → a heading the player keeps (a blow winding up), or null
 *   holdsKeys()     → the keyboard is the game's: the global shortcuts (panels, map, actions) stay
 *                     quiet; onKey(code, down, repeat) → true = the game took that key (first)
 *   keys            → key codes the game uses while the rest of the keyboard stays free (raid: ['KeyL']):
 *                     listeners of their own (the Hub's tab keys) leave them alone (Games.ownsKey)
 *   ownsPointer     → clicks and taps on the world are the game's moves (no player menu, no tap-to-walk)
 *   level           → 'ambient' | 'lobby' | 'match' (the server's seat level): the active game with the highest owns the slot (a control with none: match)
 *   viewFocus()     → app.viewFocus-shaped frame the owner wants, or null (Games.viewFocus: app.js reads it when nothing else holds the camera)
 *   primary()       → the game's one main action now, as a big round thumb button at the bottom right on
 *                     touch screens and tablets (ui/game-hud.js): { label, icon?, ready? (0..1: how far the
 *                     cooldown has filled back), on? (working now), disabled?, count? (a badge), run() }, or { el } (the game's own
 *                     round button, kept in the slot by ui/game-hud.js on every screen size), or null;
 *                     an action held gives `down()` / `up()` instead of run(). The game's own button for it
 *                     (desktop) stays where it is; CSS hides it where the thumb button shows.
 *   extras()        → up to three more actions as smaller round buttons beside the thumb button on touch screens
 *                     (ui/game-hud.js): [{ id, label, icon?, ready?, on?, disabled?, count?, big?, run() | down()+up() }],
 *                     or null; on desktop the game's own bar or keys do them
 *   status()        → { tone: 'go' | 'warn' | 'stop', word? } what the game says right now: a coloured frame
 *                     round the screen (green run, yellow turning, red freeze) and `word` shown big for a
 *                     moment when it changes (ui/game-hud.js), or null
 *   seatView(view)  → on the definition, not the control (asked while I only watch): what a seat's view
 *                     ({ x, y, z, r }, the stands) should frame while the game is on there, { r, below?,
 *                     above?, closer?, at? } (closer = how much nearer than the usual zoom the camera may come;
 *                     at = { x, y, z } to aim at instead of the view's middle), or null for the seat's own view (app.js)
 *   camera(engine, dt) → true when the game placed the camera itself this frame (a race in a scene of its own:
 *                     position, lookAt, fov, controls.target): app.js then neither frames the player nor runs the orbit
 *   plainView       → true: while active, the third-person view steps aside for the usual booth camera (a ground race; chase-aside.js);
 *                     a control with `camera` does so too
 *   fitArea()       → { r } metres round the camera's target the view should hold (the floor, the course,
 *                     the ring): the camera pulls back while playing (app.js; never closer than usual, at
 *                     most a little), or null
 *
 * The server keeps a player in one game at a time (games `busy()`), so at most one control is
 * active; the helpers still read every active control, in `order`.
 */

const defs = [];
/** A MSG.RESUME of a game that is not defined yet (a lazy plug-in): kept until it defines itself; a new room forgets it (reset). */
const waitingResume = new Map();
let deps = null;
const DEFAULT_BUSY = t('play.dangChoiTroChoi2');

function activeOf(d) { return d.control ? d.control() : null; }
/** The claim levels of the server's seats (server/src/seats.js): the active game with the highest one owns the action slot. A control with none counts as a match. */
const LEVEL = { ambient: 1, lobby: 2, match: 3 };
const rank = c => LEVEL[c && c.level] || LEVEL.match;
/** Every active control, the owner of the slot first (highest level, then definition order). */
const ACT_D = [], ACT_C = []; // the active games and controls of the last `ordered()`, reused: nothing is allocated on a frame where nobody plays
function ordered() {
  let n = 0;
  for (const d of defs) {
    const c = d.control ? d.control() : null;
    if (!c) continue;
    let i = n++; // (insertion by rank, stable: the owner first)
    while (i > 0 && rank(c) > rank(ACT_C[i - 1])) { ACT_C[i] = ACT_C[i - 1]; ACT_D[i] = ACT_D[i - 1]; i--; }
    ACT_C[i] = c; ACT_D[i] = d;
  }
  ACT_C.length = ACT_D.length = n; // (no stale reference past the active ones)
  return n;
}
/** The active controls to iterate: the shared list when there is at most one, else a copy: a hook that asks the registry again (or switches a game off) mid-loop must not change what this loop walks. */
const snap = n => (n <= 1 ? ACT_C : ACT_C.slice(0, n));
/** An ambient game (Thú Hoang) owns the slot (button, its keys, camera) but is not "playing": riders stay mounted, tourists stay, the HUD and shortcuts are the player's. */
const isAmbient = c => c.level === 'ambient';
/** The first truthy answer of an active control's `hook()`, the owner first, else null. */
function firstOf(hook) {
  const n = ordered(), cs = snap(n);
  for (let i = 0; i < n; i++) { const c = cs[i]; if (c[hook]) { const v = c[hook](); if (v) return v; } }
  return null;
}
/** Core buttons that sit among the side buttons while a game owns the slot (the ride skill): fn() → an entry like a control's extras, or null. */
const sides = [];

export const Games = {
  define(def) {
    if (!def || !def.id) throw new Error('Games.define: missing id');
    if (defs.some(d => d.id === def.id)) throw new Error('Games.define: duplicate id ' + def.id);
    defs.push(def);
    if (def.resume && waitingResume.has(def.id)) { const p = waitingResume.get(def.id); waitingResume.delete(def.id); def.resume(p); }
    defs.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    if (deps && def.setDeps) def.setDeps(deps);
    return def;
  },
  /** Every defined game, in order. */
  list() { return defs.slice(); },
  /** The local player's active controls, in order (none when not playing). */
  controls() {
    const out = [];
    for (const d of defs) { const c = activeOf(d); if (c) out.push(c); }
    return out;
  },
  /** An active control placed the camera this frame (control.camera(engine, dt) → true). */
  placeCamera(engine, dt) {
    for (const d of defs) { const c = activeOf(d); if (c && c.camera && c.camera(engine, dt)) return true; }
    return false;
  },
  /** A race round wants its own view now (control.camera: Đua Mây's road; control.plainView: Đua Thú's booth view): the chase view steps aside (chase-aside.js). */
  fpvAside() { for (const d of defs) { const c = activeOf(d); if (c && (c.camera || c.plainView)) return true; } return false; },
  /** The local player is in a game round (no auto-walk, no Space prompt, news held back). */
  playing() { for (const d of defs) { const c = activeOf(d); if (c && !isAmbient(c)) return true; } return false; },
  /** The id of the game the local player is in a round of, or null. */
  activeId() { for (const d of defs) { const c = activeOf(d); if (c && !isAmbient(c)) return d.id; } return null; },
  /** The local player waits in a game's lobby or plays a round of it (body.game-joined: no event banner). */
  joined() { for (const d of defs) { const c = activeOf(d); if ((c && !isAmbient(c)) || (d.joined && d.joined())) return true; } return false; },
  /** A game wants the quiet focus screen. */
  focus() { for (const d of defs) { const c = activeOf(d); if (c && c.focus && !isAmbient(c)) return true; } return false; },
  /** Camera offset from the player a game asks for ({ x, z }), or null: the first game with one decides. */
  look() {
    for (const d of defs) { const c = activeOf(d); if (c && c.look) { const l = c.look(); if (l) return l; } }
    return null;
  },
  /** The keyboard is a game's now (global shortcuts quiet). */
  holdsKeys() { for (const d of defs) { const c = activeOf(d); if (c && c.holdsKeys && !isAmbient(c) && c.holdsKeys()) return true; } return false; }, // (an ambient game holds only the keys it declares: ownsKey)
  /** A key code a game claims now (control `keys`): other listeners leave it alone. */
  ownsKey(code) { for (const d of defs) { const c = activeOf(d); if (c && c.keys && c.keys.includes(code)) return true; } return false; },
  /** A key down / up for the games first; true when one took it. */
  key(code, down, repeat) {
    const n = ordered(), cs = snap(n);
    for (let i = 0; i < n; i++) { const c = cs[i]; if (c.onKey && c.onKey(code, down, repeat)) return true; }
    return false;
  },
  /** Clicks and taps on the world belong to a game now. */
  ownsPointer() { for (const d of defs) { const c = activeOf(d); if (c && c.ownsPointer) return true; } return false; },
  /** Rings the local player may not step into now: [{ x, z, r }]. */
  keepOuts() { const out = []; for (const g of defs) if (g.keepOut) { const k = g.keepOut(); if (k) out.push(k); } return out; },
  /** How to play another player back this frame ({ delay, extrap, clamp }), or null: the first game with one decides. */
  ahead(id, remote) {
    for (const g of defs) if (g.ahead) { const a = g.ahead(id, remote); if (a) return a; }
    return null;
  },
  /** May cross rivers now (read on every step: no array built). */
  wade() { for (const d of defs) { const c = activeOf(d); if (c && c.wade && c.wade()) return true; } return false; },
  /** The ground's marker badges (collectibles) are not drawn: a game seen from high above (Đua Mây). */
  hideMarks() { for (const d of defs) { const c = activeOf(d); if (c && c.hideMarks) return true; } return false; },
  /** Other walkers do not push the local player. */
  noPush() { for (const d of defs) { const c = activeOf(d); if (c && c.noPush) return true; } return false; },
  /** Space while playing: the game's own action. True when a game took it. */
  skill() {
    const n = ordered(), cs = snap(n);
    for (let i = 0; i < n; i++) { const c = cs[i]; if (c.skill) { c.skill(); return true; } }
    return false;
  },
  /** The main action for the thumb button ({ label, icon, ready, on, disabled, run }), or null: the first game with one decides. */
  primary() { return firstOf('primary'); },
  /** Up to two smaller actions beside the thumb button ([{ id, label, icon, ready, on, disabled, count, run }]), or null. */
  extras() {
    if (!Games.playing()) return null;
    const v = firstOf('extras'), out = Array.isArray(v) ? v.slice() : [];
    for (const fn of sides) { const x = fn(); if (x) out.push(x); }
    return out.length ? out.slice(0, 3) : null;
  },
  /** A core button among the side buttons while a game owns the slot (the ride skill: ui/ride-skill-button.js). @returns a function that takes it away */
  addSide(fn) { sides.push(fn); return () => { const i = sides.indexOf(fn); if (i >= 0) sides.splice(i, 1); }; },
  /** The id of the game that owns the action slot (the active one with the highest claim level), or null. */
  owner() { return ordered() ? ACT_D[0].id : null; },
  /** Where the owner wants the camera framed ({ x, y, z, closer, fit }, as app.viewFocus), or null: a game never writes app.viewFocus itself. */
  viewFocus() { return firstOf('viewFocus'); },
  /** What the game says now ({ tone, word }), or null: the first game with one decides. */
  status() { return firstOf('status'); },
  /** The area the view should hold ({ r } metres round the camera's target), or null: the first game with one decides. */
  fitArea() { return firstOf('fitArea'); },
  /** How a seat's view should be framed now ({ r, below, above, closer }), or null: the first game with one decides. */
  seatView(view) {
    for (const d of defs) if (d.seatView) { const v = d.seatView(view); if (v) return v; }
    return null;
  },
  setDeps(d) { deps = d; for (const g of defs) if (g.setDeps) g.setDeps(d); },
  /** My agent id in this room (multiplayer.js deps), or null. */
  me() { return deps && deps.me ? deps.me() : null; },
  update(dt) { for (const g of defs) if (g.update) g.update(dt); },
  preFrame(dt) { for (const g of defs) if (g.preFrame) g.preFrame(dt); },
  reset() { waitingResume.clear(); for (const g of defs) if (g.reset) g.reset(); },
  agentProps(model, data) { for (const g of defs) if (g.agentProps) g.agentProps(model, data); },
  /** The puff of a player's new look at (x, z): the first game that draws one. @returns whether one did */
  lookPuff(x, z) { const g = defs.find(d => d.lookPuff); if (g) g.lookPuff(x, z); return !!g; },
  /** MSG.GAME_STATE { game, state }: to the game with that id. */
  state(id, payload) { const g = defs.find(d => d.id === id); if (g && g.onState) g.onState(payload || { phase: 'idle' }); },
  /**
   * MSG.RESUME { kind, level, ...payload }: a held seat is back. The game with that id restores its screen from the payload
   * (`resume(payload)`, idempotent: it only shows state, the server already paid and emitted what was due); a plug-in that
   * is not loaded yet gets it when it defines itself; a game that wants a hook signal instead listens to `resume:<kind>`.
   */
  resume(kind, payload) {
    const g = defs.find(d => d.id === kind);
    if (g && g.resume) { g.resume(payload); return true; }
    waitingResume.set(kind, payload);
    FeatureHooks.emit('resume:' + kind, payload);
    return false;
  },
  /** MSG.GAME { game, type, payload } from the server: to the game with that id. */
  message(id, type, payload) { const g = defs.find(d => d.id === id); if (g && g.onMessage) g.onMessage(type, payload); },
  tap(clientX, clientY) {
    for (const g of defs) if (g.tap) { const r = g.tap(clientX, clientY); if (r) return r; }
    return null;
  },
  footprint(model) {
    for (const g of defs) if (g.footprint) { const f = g.footprint(model); if (f) return f; }
    return null;
  },
  /** Where `model`'s Linh Thú team waits while a game holds it ({ x, z, h }), or null: the first game with one decides. */
  followersWait(model) {
    for (const g of defs) if (g.followersWait) { const w = g.followersWait(model); if (w) return w; }
    return null;
  },
  /** Every game's tips: [{ id, when }]. */
  tips() { const out = []; for (const g of defs) if (g.tips) out.push(...g.tips); return out; },
  /** The selector of a game tip's button target ('hide:guess'…), or null. */
  tipButton(target) {
    for (const g of defs) if (g.tipButtons && g.tipButtons[target]) return g.tipButtons[target];
    return null;
  },
  /** Dev console handles of every game (main.ts attaches them under import.meta.env.DEV). */
  dev() {
    const o = {};
    for (const g of defs) if (g.dev) Object.assign(o, typeof g.dev === 'function' ? g.dev() : g.dev);
    return o;
  },
};

/**
 * What a ROOM_JOINED is for the games (multiplayer.js onJoined): 'first' = the page's first room; 'rejoin' = the
 * dropped socket came back into the room we stand in (resyncAfterReconnect resets them); 'switch' = another room
 * than the one we stood in, from the zoo or from a world: every game resets (reset() = leaving the room). A world
 * left without it kept its game on screen: a raid the server forgot when it restarted showed its clock and exit
 * rings in the next room, and walking into a ring did nothing.
 */
export function joinKind(hadWorld, prevRoomId, roomId) {
  if (!hadWorld) return 'first';
  return roomId === prevRoomId ? 'rejoin' : 'switch';
}

/* ── Pure helpers over a list of active controls (player.js) — unit tested ── */

/**
 * Movement gate for this step. null: walk on. Otherwise stand still; `act` is the pose to show
 * (undefined: leave the pose as it is). A still object told about a movement key (len > 0.3)
 * turns back via moved(), and walks once it is no longer still.
 */
export function moveGate(controls, len) {
  for (const c of controls) {
    if (c.frozen && c.frozen()) return { act: c.act ? c.act() : undefined };
    if (c.still) {
      if (c.still() && len > 0.3 && c.moved) c.moved();
      if (c.still()) return { act: c.act ? c.act() : undefined };
    }
  }
  return null;
}

/** The games' walking factor (hunger never slows anyone). */
export function speedFactor(controls) {
  let m = 1;
  for (const c of controls) if (c.speedMult) m *= c.speedMult();
  return m;
}

/** Metres the games move the player this step whatever the keys say ({ dx, dz }), or null. */
export function driftOf(controls, dt) {
  let dx = 0, dz = 0;
  for (const c of controls) if (c.drift) { const d = c.drift(dt); if (d) { dx += d.dx || 0; dz += d.dz || 0; } }
  return dx || dz ? { dx, dz } : null;
}

/** A heading a game holds the player to, or null. */
export function faceLockOf(controls) {
  for (const c of controls) if (c.faceLock) { const h = c.faceLock(); if (h !== null && h !== undefined) return h; }
  return null;
}

/** Where the player must stay: the first game with a leash decides. */
export function leashOf(controls) {
  for (const c of controls) if (c.leash) return c.leash();
  return null;
}

/**
 * How far (dx, dz) is from a leash's middle, in its own shape: a circle, or with `corner` a square
 * with its corners cut (`corner` as shared/show-stage: 0 = square, 0.586 = regular octagon; the
 * distance is to the sides, so the arena's fence is { r: fenceA, corner }). The server measures the same.
 */
export function leashNorm(leash, dx, dz) {
  if (!(leash.corner >= 0)) return Math.hypot(dx, dz);
  const ax = Math.abs(dx), az = Math.abs(dz);
  return Math.max(ax, az, (ax + az) / (2 - leash.corner));
}

/** The step back inside a leash from (dx, dz) off its middle: { dx, dz }, or null when inside. */
export function leashPull(leash, dx, dz) {
  if (!leash) return null;
  const d = leashNorm(leash, dx, dz);
  if (d <= leash.r || d < 1e-6) return null;
  const k = (d - leash.r) / d; // the norm scales with the offset: pull straight towards the middle
  return { dx: -dx * k, dz: -dz * k };
}

/** The toast when another action is tried while playing, or null when not playing. */
export function busyMessage(controls) {
  if (!controls.length) return null;
  for (const c of controls) if (c.busyMsg) return c.busyMsg;
  return DEFAULT_BUSY;
}
