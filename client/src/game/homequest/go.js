/**
 * A tap on a quest that is not done: she walks to where it is done (the game's own tap-to-walk), or the button it needs pulses.
 * Nothing opens by itself.
 */
import gameData from '@shared/game-data';
import { app, Player } from '../player.js';
import { AutoWalk } from '../auto-walk.js';
import { Produce } from '../homestead/actions.js';
import { homesteadState } from '../homestead/index.js';
import { getWorld } from '../state.js';
import { Booth } from '../booth.js';
import * as Hooks from '../feature-hooks.js';
import { personTapTaken } from '../ground-tap.js';
import { foodSource, cropPlot, edgeOf } from '../food-source.js';
import { UI } from '../../ui/hud.js';
import { t } from '../../i18n.js';
import { inZoo } from './state.js';

const PULSE_MS = 2600;
export function pulse(selector) {
  const all = [...document.querySelectorAll(selector)]; // (a hidden twin can come first: the home button of a visit, the Hunt button in Sở Thú)
  const b = all.find(e => e.getClientRects().length) || all[0];
  if (!b) return;
  b.classList.remove('hq-pulse'); void b.offsetWidth; b.classList.add('hq-pulse');
  setTimeout(() => b.classList.remove('hq-pulse'), PULSE_MS);
}
export function walk(x, z) {
  const me = app.player;
  if (!me) return;
  if (me.busy || me.state === 'sit') Player.endBusyOf(me);
  if (AutoWalk.pick(x, z).error) return;
  AutoWalk.pending.tapped = true; // (the arrow of a tapped walk)
  AutoWalk.go({ quiet: true });
}
const near = (list, at) => { // the nearest of them to her
  const p = app.player.g.position;
  return list.slice().sort((a, b) => Math.hypot(at(a).x - p.x, at(a).z - p.z) - Math.hypot(at(b).x - p.x, at(b).z - p.z))[0];
};
const placeOf = an => an.g.position;
/** To the swirl of Sở Thú by my yard (the plaza plug-in's gate point): the way to any task that is done there. */
const toGate = () => { const w = getWorld(), p = w && w.points && w.points.find(q => q.kind === 'plaza_gate'); if (p) walk(p.x, p.z); };

let peopleWatch = 0;
const PEOPLE_MS = 9000, PEOPLE_NEAR = 2.6; // m: close enough for their card; after this long (they walk on, and fast) the card opens where she stands
const WAYS = {
  hunt: () => pulse('[data-ui="ctl-hunt"]'),
  /** The hunting map at one home's card (`row.node`): "Săn … → ★3". */
  map: row => import('../duel/parts.js').then(p => p.loadMap()).then(m => m.openMap(false, row && row.node ? { node: row.node } : null)).catch(e => console.error(e)),
  friends: () => pulse('[data-ui="hud-btn-friends"]'),
  /** The button that clears a prank at my home (game/home-friends: "Gỡ ngay"). */
  fix: () => pulse('.hf-prank'),
  /** The Chuồng Linh Thú (game/linh-pen): its panel opens at once (hook pen.go; "put" with the sheet of the yard Linh Thú); not at my own pen: to its gate. */
  pen: row => { if (Hooks.call('pen.go', false, row && row.id)) return; const at = Hooks.call('pen.spot', null); if (at) walk(at.x, at.z); },
  /** The nearest Linh Thú anywhere at home (the yard or the pen): feeding and riding are done beside it, not at the pen's gate. */
  beast() {
    const h = homesteadState(), list = h ? h.mine.animals.filter(a => a.isSpirit && a.g && a.g.visible) : [];
    const an = list.length && near(list, placeOf);
    if (an) walk(an.g.position.x, an.g.position.z); else WAYS.pen(); // (none drawn yet: to the pen's gate)
  },
  /** Where the hen's egg / the cow's milk is taken (the action points of the yard): the nearest that is not in its wait; both waiting: the nearer. */
  produce(row) {
    const w = getWorld(), acts = gameData.homestead.actions, kind = row && row.kind; // (kind: only that one, the egg or the milk)
    const at = w ? w.points.filter(q => q.actionId && acts[q.actionId] && acts[q.actionId].produce && (!kind || acts[q.actionId].produce === kind)) : [];
    if (!at.length) return false;
    const ready = at.filter(q => !Produce.left(acts[q.actionId].produce)), q = near(ready.length ? ready : at, a => a);
    if (kind && !ready.length) return Produce.left(kind); // (waiting: how long, ms; she does not walk to a nest with nothing in it)
    walk(q.x, q.z);
    return true;
  },
  garden() {
    const h = homesteadState(), bed = h && near(h.data.pieces.filter(p => p.kind === 'veg_bed').map(p => ({ x: h.origin.x + p.x, z: h.origin.z + p.z })), p => p);
    if (bed) walk(bed.x, bed.z);
  },
};
// Sở Thú's tasks: to the nearest one there to challenge, the booth, the moment, the stage. At home they all walk to the gate of Sở Thú (the swirl by the yard) first.
const others = () => { const w = getWorld(); return w ? w.people.filter(p => p !== app.player && p.g && p.g.visible) : []; };
Object.assign(WAYS, {
  /** To the nearest one there to challenge; on arrival their card opens (Challenge, Play together, Add friend), as a tap on them does. */
  zooPeople(_row, until = Date.now() + PEOPLE_MS) {
    if (!inZoo()) { toGate(); return; }
    const p = others().length && near(others(), placeOf);
    if (!p) return;
    clearInterval(peopleWatch);
    const at = () => { const me = app.player && app.player.g.position; return me ? Math.hypot(p.g.position.x - me.x, p.g.position.z - me.z) : Infinity; };
    const started = performance.now();
    walk(p.g.position.x, p.g.position.z);
    peopleWatch = setInterval(() => {
      const d = at();
      if (!app.player || AutoWalk.handAt > started) { clearInterval(peopleWatch); return; } // (the stick / a key took the walk over: it ends for good)
      if (Date.now() > until) { clearInterval(peopleWatch); AutoWalk.cancel(null); const q = others().length && near(others(), placeOf); if (q) personTapTaken(q); return; } // (never stand there with nothing: their card, as a tap on them)
      if (!p.g || !p.g.visible) { clearInterval(peopleWatch); WAYS.zooPeople(null, until); return; } // (they left Sở Thú: the next nearest, same deadline, not a stop in the middle of the square)
      if (d <= PEOPLE_NEAR) { clearInterval(peopleWatch); personTapTaken(p); return; }
      if (!AutoWalk.walking) walk(p.g.position.x, p.g.position.z); // (they moved on: after them)
    }, 400);
  },
  zooMoment() { if (inZoo()) Hooks.call('moment.go', null); else toGate(); },
  zooRace() { if (!inZoo()) { toGate(); return; } const b = Booth.spot(); if (b) walk(b.x, b.z + 2); }, // (to the 🎮 booth, where both races are entered)
  /** Thú Hoang: to the stage (game/wild-beast), from home to the gate. */
  wild() { if (inZoo()) Hooks.call('wild.go', null); else toGate(); },
});
/**
 * The quick-food button with none of `item` in the bag: where that food is got (food-source.js, from game data) - the ripe plot of
 * its crop, the hen's nest / the cow when ready, else what is the wait, or that only the Sở Thú stall sells it. @returns whether it was handled
 */
function goFood(item) {
  const src = app.player && foodSource(item), h = homesteadState(), food = ((gameData.items[item] || {}).name || '').toLowerCase();
  const wait = ms => UI.toast(t('pen.foodWait', { food, sec: Math.max(1, Math.ceil(ms / 1000)) }), 5200);
  if (!src) return false;
  if (src.type === 'stall') { UI.toast(t('pen.foodStall', { food }), 5200); return true; }
  if (src.type === 'produce') {
    const r = WAYS.produce({ kind: src.kind });
    if (typeof r === 'number') { wait(r); return true; }
    return r !== false;
  }
  if (!h) return false;
  const p = app.player.g.position, from = { x: p.x - h.origin.x, z: p.z - h.origin.z};
  const res = cropPlot(h.crops.plots, item, performance.now(), from);
  if (!res) return false;
  if (res.plot) { const e = edgeOf(res.plot.rect, from); walk(h.origin.x + e.x, h.origin.z + e.z); } else wait(res.wait);
  return true;
}
Hooks.define('home.food', item => !!(app.player && goFood(item)));
/** Other plug-ins ask for a way by name (the pen's "Cho ăn" with an empty bag: to the garden). */
Hooks.define('home.go', way => { if (app.player && Object.hasOwn(WAYS, way || '')) WAYS[way]({}); });
export function go(row) { if (app.player && Object.hasOwn(WAYS, row.go || '')) WAYS[row.go](row); }
