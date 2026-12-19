/**
 * A crowd on screen (200–400 players in one room): the browser drew every other player in full — the person, the
 * Phong cách looks, the companion and up to five Linh Thú each — and 200 players came to ~5 600 draw calls a
 * frame (27 fps on a desktop). Here every other player gets a tier by distance from me, ~4 times a second:
 *   full    the nearest `full` (by quality): drawn as now;
 *   inst    the next `inst` ones (by quality) that can be: drawn as lite, but all of them in ONE batched draw call
 *           (crowd-instanced.js: each its own real geometry, posed every frame from its model's limbs); they take
 *           the lite places first, then reach past `shown` up to `inst`, before the impostors start. A real player
 *           (not a bot) among the NEAR_KEEP nearest within NEAR_REAL keeps its model (the rings, taps and menus of
 *           ui/player-icons.js reach the 5 nearest within 6 m). `?inst=0`: off;
 *   lite    the next ones up to `shown` that are not batched (a rider, or the batch full): the person (and the
 *           mount it rides) only: no companion, no Linh Thú team, no looks, no name tag unless talking;
 *   far     the next `far` ones, farther than `keepM` metres: one flat picture each of their own look, all in one
 *           draw call (crowd-impostor.js; the model itself not drawn nor posed, `_crowdFar`); tag and minimap dot as
 *           lite. Until its look is baked a far player stays as it was drawn (plain, or not at all);
 *   hidden  the rest: not drawn at all (conceal.js reason `_crowd`: no tag, no minimap dot, as a player out of
 *           the server's view).
 * Linh Thú teams also share one budget for the whole screen (`spirits`, nearest owners first), on top of the
 * per-player cap of Settings.qualityProfile().spirits. With the animal batch on (animal-batch.js: a companion or a
 * Linh Thú costs no draw call of its own) the players drawn plain or batched keep their followers too: their
 * companions up to `pets` (nearest first) and their teams in the same `spirits` budget (`spiritsAll`, larger).
 * Nothing here touches the game: positions, collisions and rules are the same; only what this screen draws. My own
 * model and my team are never touched.
 * The rules are pure (`crowdTiers`); `updateCrowd` applies them (multiplayer.js, each frame, throttled).
 */
import { refreshConcealed } from './conceal.js';
import { Settings } from './settings.js';
import { impostorReady, showImpostor, resetImpostors } from './crowd-impostor.js';
import { canInst, instReady, showInst, instTick, resetInst } from './crowd-instanced.js';
import { INST } from './crowd-instanced-rules.js';
import { crowdLimits } from './frame-budget-rules.js';
import { animalBatchOn } from './animal-batch.js';

/**
 * `inst`: players in the batched draw (crowd-instanced-rules.js INST, the pool sizes go with it). With the animal
 * batch on: `pets` companions of players past the `full` ones, `spiritsAll` Linh Thú for every player drawn as a
 * person (instead of `spirits` for the `full` ones). A batched follower is no draw call but still its AI, its pose
 * and its matrices (~0.02 ms on a desktop, ~0.1 ms at CPU ×4): 40 more companions and 18 more Linh Thú ≈ 1 ms at ×4.
 */
// spiritsAll / pets: every player's squad and companion is drawn at every quality (owner decision: nothing automatic hides a beast; Settings hideOthersBeasts is the player's choice)
export const CROWD = {
  low:    { full: 12, shown: 45, spirits: 8,  keepM: 18, far: 150, inst: INST.low.max, pets: 500, spiritsAll: 1000 },
  medium: { full: 24, shown: 80, spirits: 18, keepM: 22, far: 250, inst: INST.medium.max, pets: 500, spiritsAll: 1000 },
  high:   { full: 40, shown: 130, spirits: 36, keepM: 28, far: 400, inst: INST.high.max, pets: 500, spiritsAll: 1000 },
};
/** `?inst=0`: no batched tier (today's tiers, for comparison). */
export const INST_ON = !(typeof location !== 'undefined' && /[?&]inst=0\b/.test(location.search || ''));
/** A real player this near keeps its model: ui/player-icons.js rings, taps and menus reach 6 m. */
export const NEAR_REAL = 7, NEAR_KEEP = 5;
/** This screen's crowd row (quality, the batch off with ?inst=0): crowd-lod.js and frame-budget.js judge the same one. */
export function crowdRow() {
  return crowdRowFor(CROWD[Settings.get('quality')] || CROWD.medium, instOn, animalBatchOn());
}
/** The row with the people batch (`inst`) and the animal batch (followers of players past `full`) on or off (pure). */
export function crowdRowFor(row, inst, animals) {
  const { pets, spiritsAll, ...base } = row;
  if (!inst) base.inst = 0;
  if (animals) { base.pets = pets || 0; base.spirits = spiritsAll || base.spirits; base.teamAll = true; } else base.pets = 0;
  return base;
}
let instOn = INST_ON;
// the setting applies at once: the next update is not throttled
Settings.on(k => { if (k === 'hideOthersBeasts') lastAt = 0; });
const EVERY_MS = 250;
/** A player's tier, once changed, holds this long (a player at the edge of a tier no longer blinks in and out). */
export const HOLD_MS = 3000;

/**
 * The tier of each other player (pure). list: [{ id, d (metres from me), keep? (never hidden: a friend, linked
 * with me, in my game), inst? (can be batched) }] → Map id → 'full' | 'inst' | 'lite' | 'far' | 'hidden', nearest
 * first; `keep` ones are never far or hidden and take a full slot first. Batched ones (up to `lim.inst`, nearest
 * first) take the lite places, then the places after `shown` before any impostor.
 */
export function crowdTiers(list, lim) {
  const out = new Map();
  const sorted = list.slice().sort((a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || a.d - b.d);
  const instMax = lim.inst || 0;
  let n = 0, far = 0, inst = 0;
  for (const e of sorted) {
    n++;
    const batch = e.inst && inst < instMax;
    if (n <= lim.full) out.set(e.id, 'full');
    else if (n <= lim.shown || e.keep || e.d <= lim.keepM) { out.set(e.id, batch ? 'inst' : 'lite'); if (batch) inst++; }
    else if (batch) { out.set(e.id, 'inst'); inst++; }
    else if (far++ < (lim.far || 0)) out.set(e.id, 'far');
    else out.set(e.id, 'hidden');
  }
  return out;
}

let lastAt = 0;
/**
 * The crowd step set by the frame budget (frame-budget.js: a slow device in a crowd cuts what other players bring
 * before its resolution; frame-budget-rules.js crowdLimits), and what the last update saw, for it to judge.
 */
let crowdLevel = 0;
let seen = { others: 0, spirits: 0, inst: 0 };
export function setCrowdLevel(n) { if (n !== crowdLevel) { crowdLevel = n; lastAt = 0; } }
export const crowdLevelNow = () => crowdLevel;
export const crowdSeen = () => seen;
/** A tier may change once it has been held HOLD_MS (pure). */
export function settledTier(prev, want, since, now) {
  if (!prev) return want;
  return prev !== want && now - since >= HOLD_MS ? want : prev;
}
/**
 * Which players' followers are drawn (pure). list: [{ id, tier, team (Linh Thú count), pet (has a companion),
 * petOn, petAt, teamOn, teamAt }] nearest first; lim: { spirits, pets, teamAll }. A `full` player always keeps its
 * companion; past them (plain or batched, `pets` > 0) the nearest up to `pets`. Teams share `spirits`: the `full`
 * players' only, or every player drawn as a person (`teamAll`). Those already on keep their places first (no
 * shuffling); one may come on HOLD_MS after it last changed. → { pets: Set, teams: Set, spirits (used), petsUsed }
 */
export function followerPlan(list, lim, now) {
  const person = t => t === 'full' || ((t === 'inst' || t === 'lite') && !!lim.teamAll);
  const extra = t => t === 'inst' || t === 'lite';
  const pets = new Set(), teams = new Set();
  let spiritsLeft = lim.spirits || 0, petsLeft = lim.pets || 0;
  for (const e of list) if (e.pet && e.tier === 'full') pets.add(e.id);
  for (const e of list) if (e.pet && extra(e.tier) && e.petOn && petsLeft > 0) { pets.add(e.id); petsLeft--; }
  for (const e of list) if (e.pet && extra(e.tier) && !pets.has(e.id) && petsLeft > 0 && now - (e.petAt || 0) >= HOLD_MS) { pets.add(e.id); petsLeft--; }
  for (const e of list) if (e.team && person(e.tier) && e.teamOn && e.team <= spiritsLeft) { teams.add(e.id); spiritsLeft -= e.team; }
  for (const e of list) if (e.team && person(e.tier) && !teams.has(e.id) && e.team <= spiritsLeft && now - (e.teamAt || 0) >= HOLD_MS) { teams.add(e.id); spiritsLeft -= e.team; }
  return { pets, teams, spirits: (lim.spirits || 0) - spiritsLeft, petsUsed: (lim.pets || 0) - petsLeft };
}

/** Followers (companion, Linh Thú team) are left out by a flag the frame loop honours (app.js activeAnimals). */
function setOff(a, off) { if (a && a.g) { a._crowdOff = off; if (off) a.g.visible = false; } }

/** Apply the tiers to the remote players (multiplayer.js remoteAgents: id → { model }), around `me`. */
export function updateCrowd(remotes, me, keep = () => false) {
  const now = performance.now();
  if (now - lastAt < EVERY_MS || !me || !me.g) return;
  lastAt = now;
  const lim = crowdLimits(crowdRow(), crowdLevel);
  const p = me.g.position, list = [], models = new Map();
  for (const [id, r] of remotes) {
    const m = r && r.model;
    if (!m || !m.g) continue;
    if (m._farOff) { // out of the server's view: not drawn anyway, takes no place in the tiers (nor in the batch)
      if (m._crowdDraw === 'inst') { showInst(m, false, false); m._crowdInst = false; m._crowdDraw = 'hidden'; m.g.matrixWorldAutoUpdate = true; }
      continue;
    }
    models.set(id, m);
    const d = Math.hypot(m.g.position.x - p.x, m.g.position.z - p.z);
    list.push({ id, d, keep: keep(id, m), inst: !!lim.inst && canInst(m), real: !m.isBot && !!m.isRemotePlayer });
  }
  // the few nearest real players keep their models (player-icons.js rings and menus)
  list.sort((a, b) => a.d - b.d);
  let near = 0;
  for (const e of list) { if (e.d > NEAR_REAL || near >= NEAR_KEEP) break; if (e.real) { e.inst = false; near++; } }
  const want = crowdTiers(list, lim);
  // the tier each one gets now (held HOLD_MS before it changes again)
  for (const e of list) {
    const m = models.get(e.id);
    const tier = settledTier(m._crowdTier, want.get(e.id), m._crowdAt || 0, now);
    if (tier !== m._crowdTier) { m._crowdTier = tier; m._crowdAt = now; }
  }
  // the followers drawn: companions and the Linh Thú budget (followerPlan: those on keep their places first)
  const plan = followerPlan(list.map(e => {
    const m = models.get(e.id);
    return { id: e.id, tier: m._crowdTier, team: (m._spirits || []).length, pet: !!m._pet,
      petOn: !!m._crowdPetOn, petAt: m._crowdPetAt, teamOn: !!m._crowdTeamOn, teamAt: m._crowdTeamAt };
  }), lim, now);
  instTick();
  const hideBeasts = !!Settings.get('hideOthersBeasts'); // the player's own choice (Settings), never the frame budget's
  let batched = 0;
  for (const e of list) {
    const m = models.get(e.id);
    let tier = m._crowdTier;
    const was = m._crowdDraw;
    // batched: once its look is in the pool (nearest copied first, a few an update); until then as it was drawn
    if (tier === 'inst' && !instReady(m)) tier = was === 'far' ? 'far' : was === 'model' || was === 'inst' ? 'lite' : 'hidden';
    // far: drawn as a picture once its look is baked (nearest asked first); until then as it was drawn
    if (tier === 'far' && !impostorReady(m)) tier = was === 'model' || was === 'inst' ? 'lite' : was === 'far' ? 'far' : 'hidden';
    const far = tier === 'far', inst = tier === 'inst', off = far || inst;
    if (inst) batched++;
    if (far !== !!m._crowdFar || inst !== !!m._crowdInst) {
      // (app.js activePeople keeps a far or batched one out of the drawing, a far one out of the posing too; back to
      // a model: drawn this frame)
      m._crowdFar = far; m._crowdInst = inst; m.g.visible = !off && !m.concealed && !m._homeHidden; // (_homeHidden: inside a closed building, homestead/building-view.js)
      m.g.matrixWorldAutoUpdate = !off && tier !== 'hidden';
      if (m._mount && m._mount.g) { m._mount.g.visible = !far; m._mount.g.matrixWorldAutoUpdate = !far; }
    }
    // in place from or to a model, a picture or the batch (same size and pose: no fade); from or to nothing: a fade
    m._crowdDraw = far ? 'far' : inst ? 'inst' : tier === 'hidden' ? 'hidden' : 'model';
    const fromNothing = was !== 'model' && was !== 'far' && was !== 'inst';
    if (far) showImpostor(m, true, fromNothing); // (again each time: a quality change starts it afresh)
    else if (was === 'far') showImpostor(m, false, m._crowdDraw === 'hidden');
    if (inst) showInst(m, true, fromNothing);
    else if (was === 'inst') showInst(m, false, m._crowdDraw === 'hidden');
    const hide = tier === 'hidden', lite = tier !== 'full';
    if (!!m._crowd !== hide) {
      m._crowd = hide; refreshConcealed(m);
      // hidden: three.js stops walking its whole tree for matrices too (visible=false alone still did, every frame)
      m.g.matrixWorldAutoUpdate = !hide && !off;
      for (const s of m._spirits || []) if (s.g) s.g.matrixWorldAutoUpdate = !hide;
      if (m._pet && m._pet.g) m._pet.g.matrixWorldAutoUpdate = !hide;
      // a rider's mount is its own model in the world: it goes with its rider
      if (m._mount && m._mount.g) { m._mount.g.visible = !hide; m._mount.g.matrixWorldAutoUpdate = !hide; }
    }
    m._crowdLite = lite;
    // (a player not drawn as a person after all, its look not copied yet: no followers either)
    const person = m._crowdDraw === 'model' || m._crowdDraw === 'inst';
    const on = person && plan.teams.has(e.id), petOn = person && plan.pets.has(e.id);
    if (!!m._crowdTeamOn !== on) { m._crowdTeamOn = on; m._crowdTeamAt = now; }
    if (!!m._crowdPetOn !== petOn) { m._crowdPetOn = petOn; m._crowdPetAt = now; }
    setOff(m._pet, hideBeasts || !petOn);
    for (const s of m._spirits || []) setOff(s, hideBeasts || !on);
  }
  seen = { others: list.length, spirits: plan.spirits, pets: plan.petsUsed, inst: batched };
}

/** Leaving the room: the next one starts from scratch. */
export function resetCrowd() { lastAt = 0; resetImpostors(); resetInst(); }
