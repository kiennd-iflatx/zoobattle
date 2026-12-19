/**
 * What the player (and later Dad) can DO in the homestead, each a declared action in game-data `homestead.actions`:
 *   { label (i18n key, or [on, off] for a toggle), spot | spots (a name, or names → what they give), seconds, act (the arm
 *     pose), posture + hold (sit and stay), sound, needs { held }, gives { held } (`@spot`: the value named by the
 *     spot), consumes, parts [{ part, anim: spin | lift | swing | toggle | hide | shake | bob | whirl, … }],
 *     places (a posture's body place by spot), endLabel (the button's word while it lasts), endAct (an arm pose on ending), item (held
 *     while it lasts), catchEverySec, toast, crops (picks the yard's crops: one press for every bed, field and fruit tree, the area
 *     itself is the point: crops.js), grind (wheat in hand becomes grain), puff (a cloud at the spot), scope (a hold
 *     that looks through the telescope: game/scope.js) }
 * The runtime is generic: it makes one Space interaction per action (the game's own prompt, poses and sounds), puts a
 * point at every spot, and moves the named parts (parts.js) as the action says; nothing here names a piece. The held
 * thing is one word the player carries between actions (draw water → water a bed); food is held in carry.js. Idle
 * motion (the washing, the boat, the windmill) runs only while the player is within IDLE_M metres.
 */
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { Sound } from '../../audio/sound.js';
import { onFrame } from '../frame-hooks.js';
import { headingTo } from '../util.js';
import { Player } from '../player.js';
import { fxPuffs, fxSparks } from '../fx.js';
import { FOOD_COLORS } from '../animal-actions.js';
import { Scope } from '../scope.js';
import { Carry } from './carry.js';
import { Network } from '../../network.js';
import { MSG } from '@shared/protocol';
import { Bag } from '../../ui/bag.js';
import { t as tt } from '../../i18n.js';
import { startRest } from './rest.js';
import '../life-acts.js'; // the everyday acts (cook, sweep, water, read…): every screen draws them on anyone at home

const IDLE_M = 26;
/** When the hen's egg / the cow's milk is ready again (ms, this tab's clock; the server keeps the real wait): the quest arrow (homequest/go.js) walks to the one that is ready. */
export const Produce = { until: {}, left: kind => Math.max(0, (Produce.until[kind] || 0) - performance.now()) };
const ease = k => k * k * (3 - 2 * k);
// arm poses by act (the right arm's angle): the game's own mechanism for what a hand does
Registry.defineArmPose('home_crank', (t) => 1.1 + Math.sin(t * 5) * 0.9);
Registry.defineArmPose('home_water', (t) => 1.0 + Math.sin(t * 2.4) * 0.35);
Registry.defineArmPose('home_pick', (t) => 0.9 + Math.abs(Math.sin(t * 3.5)) * 0.8);
Registry.defineArmPose('home_ring', (t) => 2.3 + Math.sin(t * 10) * 0.5);
Registry.defineArmPose('home_look', () => 1.7);
Registry.defineArmPose('home_stir', (t) => 1.1 + Math.sin(t * 7) * 0.4);

/** @returns {{ stop(): void }} */
export function attachActions({ world, origin, data, parts, crops, app, UI, mine }) {
  const runs = [], toggles = {}, respawns = [], loops = new Set(), state = { held: null };
  let fishing = null;
  const spotAt = n => { const s = data.spots[n]; return s ? { x: origin.x + s.x, z: origin.z + s.z } : null; };

  /** Start the part motions of an action; `done` is called when the longest one ends. */
  function play(list, seconds, again = 0) {
    for (const spec of list || []) {
      const obj = parts[spec.part];
      if (!obj) continue;
      const dur = spec.seconds || seconds || 1;
      if (spec.anim === 'bob') { loops.add(obj); continue; }
      if (spec.anim === 'hide') { runs.push({ obj, spec, t: 0, dur: 0.4 }); if (again || spec.respawnSec) respawns.push({ obj, at: performance.now() + (again || spec.respawnSec) * 1000 }); continue; }
      if (spec.anim === 'toggle') { const open = toggles[spec.part] = !toggles[spec.part]; runs.push({ obj, spec, t: 0, dur, open }); continue; }
      runs.push({ obj, spec, t: 0, dur });
    }
  }
  const base = o => o.userData.base;
  const unplay = list => { for (const spec of list || []) if (spec.anim === 'bob') { const o = parts[spec.part]; if (o) { loops.delete(o); o.rotation.copy(base(o).rot); } } };

  const stop = onFrame('homesteadActs', (dt, now) => {
    for (let i = runs.length - 1; i >= 0; i--) {
      const r = runs[i], p = Math.min(1, (r.t += dt) / r.dur), { obj, spec } = r, b = base(obj), ax = spec.axis || 'x';
      if (spec.anim === 'spin') obj.rotation[ax] = b.rot[ax] + spec.turns * Math.PI * 2 * ease(p);
      else if (spec.anim === 'lift') obj.position.y = b.pos.y + spec.height * (p < 0.55 ? ease(p / 0.55) : p < 0.8 ? 1 : 1 - ease((p - 0.8) / 0.2));
      else if (spec.anim === 'swing') obj.rotation[ax] = b.rot[ax] + spec.angle * Math.sin(p * Math.PI * 4) * (1 - p);
      else if (spec.anim === 'shake') obj.rotation.z = b.rot.z + 0.07 * Math.sin(p * 40) * (1 - p);
      else if (spec.anim === 'whirl') obj.rotation[ax] += dt * spec.rate * Math.sin(p * Math.PI); // faster and faster, then slowing back to the idle turn
      else if (spec.anim === 'toggle') {
        const k = ease(p), f = r.open ? k : 1 - k; // 0 closed .. 1 open
        if (spec.slide) obj.position.y = b.pos.y + spec.slide * f; else obj.rotation[ax] = b.rot[ax] + spec.angle * f;
      } else if (spec.anim === 'hide') { if (p >= 1) obj.visible = false; }
      if (p >= 1) { if (spec.anim === 'spin') obj.rotation[ax] = b.rot[ax]; if (spec.anim === 'lift') obj.position.y = b.pos.y; if (spec.anim === 'swing') obj.rotation[ax] = b.rot[ax]; if (spec.anim === 'shake') obj.rotation.z = b.rot.z; runs.splice(i, 1); }
    }
    for (let i = respawns.length - 1; i >= 0; i--) if (now >= respawns[i].at) { respawns[i].obj.visible = true; respawns.splice(i, 1); }
    // while fishing the rod bobs; at rest nothing runs
    for (const o of loops) o.rotation.z = base(o).rot.z + Math.sin(now / 330) * 0.05;
    // idle motion near the player only
    const me = app && app.player;
    if (me && me.g) {
      const px = me.g.position.x, pz = me.g.position.z, near = o => o && Math.hypot(o.position.x + origin.x - px, o.position.z + origin.z - pz) < IDLE_M;
      const wash = parts.laundry_cloths, boat = parts.boat, sails = parts.windmill_sails;
      if (near(wash)) wash.rotation.x = Math.sin(now / 700) * 0.09 + Math.sin(now / 310) * 0.03;
      if (near(sails)) sails.rotation.x += dt * 0.55;
      if (near(boat)) { boat.position.y = base(boat).pos.y + Math.sin(now / 900) * 0.025; boat.rotation.z = Math.sin(now / 1300) * 0.03; }
    }
    // a bite while fishing
    if (fishing && now > fishing.next) { fishing.next = now + fishing.every; state.held = 'fish'; Sound.play('pop'); if (UI) UI.toast(tt(fishing.toast)); }
  });

  /** One Space interaction per declared action. */
  const points = [], SLAB = data.slab.height, mill = data.crops.mill;
  const foodName = item => (gameData.items[item].name || '').toLowerCase();
  // a crop can be picked when something ripe is within reach of where she stands
  const here = () => { const p = app.player.g.position; return { x: p.x - origin.x, z: p.z - origin.z }; };
  const grindable = () => Object.keys(mill).find(id => Carry.countOf(id)); // what she carries that the windmill can grind
  const pickable = q => crops.ripe(q.plot, here().x, here().z);
  for (const [id, def] of Object.entries(data.actions || {})) {
    const kind = 'home:' + id;
    const labelOf = q => {
      if (def.crops) return tt(def.label, { food: foodName(q.plot.item) });
      if (def.grind) return tt(grindable() ? def.labelGrind : def.label);
      return tt(Array.isArray(def.label) ? def.label[toggles[def.parts[0].part] ? 1 : 0] : def.label);
    };
    const waits = () => def.produce ? Math.ceil(Produce.left(def.produce) / 1000) : 0; // (egg, milk: seconds left of its wait, 0 = ready)
    const interaction = Registry.defineInteraction({
      id: kind, npc: false, range: def.range || 2.4, duration: def.seconds || 0.1, act: def.act || null, posture: def.posture || null, hold: !!def.hold,
      // a posture: where the body goes (`places`: spot → [x, z, heading°] on the bed or the stool, the spot is where she walks up), else on the spot
      place: def.posture ? (p => { const s = def.places && def.places[p.spot]; return s ? { x: origin.x + s[0], z: origin.z + s[1], heading: s[2] * Math.PI / 180 } : { x: p.x, z: p.z, heading: Math.PI }; }) : undefined,
      item: def.item || null, endLabel: def.endLabel ? () => tt(def.endLabel) : null,
      label: q => (waits() ? tt('home.waitProduce', { what: tt(def.label), sec: waits() }) : labelOf(q)),
      canUse: (a, q) => { const n = def.needs || {}; return def.crops ? pickable(q) : !('held' in n) || (n.held === null ? state.held === null : state.held === n.held); },
      onStart: (a, p) => {
        if (waits()) { UI.toast(tt('home.waitProduce', { what: tt(def.label), sec: waits() })); return; } // (not ready: it says so, nothing else)
        if (def.sound) Sound.play(def.sound);
        play(def.parts, def.seconds || 1, def.produce ? gameData.linhPen.produce[def.produce].sec : 0); // (what a home animal gives comes back after the server's wait: game-data linhPen.produce)
        if (def.hold) { if (def.catchEverySec) fishing = { next: performance.now() + def.catchEverySec * 1000, every: def.catchEverySec * 1000, toast: def.toast }; }
        if (def.puff) fxPuffs(p.x, p.z, { count: def.puff.count, color: def.puff.color, base: SLAB, y: 1.2, spread: 1.4 });
        if (def.scope) { const me = a.g.position; Scope.enter({ x: me.x, y: me.y + def.scope.eyeM, z: me.z }, spotAt(def.scope.aim), def.scope, () => Player.endBusyOf(app.player)); }
      },
      onEnd: (a) => {
        if (def.hold) { fishing = null; unplay(def.parts); }
        if (def.scope) Scope.leave();
        if (def.endAct && a) a.overlay = { id: def.endAct, act: def.endAct, t: 1.3 }; // (a stretch on getting up: the others see it, it rides on `act`)
      },
      onDone: (a, p) => {
        if (waits()) return; // (it only told the wait)
        if (def.consumes) state.held = null;
        if (def.produce) { Produce.until[def.produce] = performance.now() + gameData.linhPen.produce[def.produce].sec * 1000; Network.send(MSG.HOME_PEN, { op: 'produce', kind: def.produce }); } // (the egg, the milk: into the food bag, the server decides)
        if (def.gives) state.held = def.gives.held === '@spot' ? (def.spots[p.spot] || null) : def.gives.held;
        if (def.grind && grindable()) { Carry.convert(grindable(), mill[grindable()]); Network.send(MSG.CROP_GRIND, {}); }
        if (def.crops) {
          const me = a.g.position, { x, z } = here();
          const took = crops.pick(p.plot, x, z);
          if (took.length) { // the plant pops, the fruit flies to the bag, the server pays (rewards.cropPick)
            Carry.add(p.plot.item);
            fxSparks(me.x, me.y + 1.3, me.z, { count: 6, color: FOOD_COLORS[p.plot.item], speed: 2, up: 2 });
            Bag.fly(p.plot.item, me);
            Network.send(MSG.CROP_PICK, { plot: p.plot.id, idx: took });
          }
        }
      },
      doneToast: () => (def.toast && !def.hold && !def.produce ? tt(def.toast) : null), // (egg, milk: the server's own line says it, or says to wait)
    });
    if (def.produce) { // (the registry copies values: these two follow the wait) a ready egg / milk beats the hen's and the cow's own pet / feed beside it; a wait is a short tell
      Object.defineProperty(interaction, 'bias', { get: () => (waits() ? 0 : -2) });
      Object.defineProperty(interaction, 'duration', { get: () => (waits() ? 0.1 : def.seconds || 0.1) });
    }
    if (def.crops) { // every bed, field and fruit tree is one point: the whole area counts (a rect), not one spot
      for (const plot of crops.plots) {
        const [x1, z1, x2, z2] = plot.rect, q = { kind, actionId: id, spot: plot.id, plot, x: origin.x + (x1 + x2) / 2, z: origin.z + (z1 + z2) / 2, rect: [origin.x + x1, origin.z + z1, origin.x + x2, origin.z + z2], range: plot.reachM, face: null, occ: null };
        world.points.push(q); points.push(q); if (mine) mine.points.push(q);
      }
      continue;
    }
    const spotNames = def.spots ? (Array.isArray(def.spots) ? def.spots : Object.keys(def.spots)) : [def.spot];
    for (const n of spotNames) {
      const at = spotAt(n);
      if (!at) continue;
      // she turns to what she uses: the part it moves, or where the telescope points
      const part = def.parts && parts[def.parts[0].part], to = part ? { x: origin.x + part.position.x, z: origin.z + part.position.z } : def.scope ? spotAt(def.scope.aim) : null;
      const q = { kind, actionId: id, spot: n, x: at.x, z: at.z, face: to ? headingTo(to.x - at.x, to.z - at.z) : null, occ: null };
      world.points.push(q); points.push(q); if (mine) mine.points.push(q);
    }
  }
  const stopRest = startRest({ app });
  return {
    stop() {
      stop(); stopRest();
      for (const q of points) { const i = world.points.indexOf(q); if (i >= 0) world.points.splice(i, 1); }
      Scope.leave();
    },
  };
}
