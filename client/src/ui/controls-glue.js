/**
 * The controls' glue (UI v2, contract 02): builds the pure view (ui/controls-view.js) once and feeds it from what the old
 * #joy / #dock / .duel-btn pieces were fed with:
 *   - the joystick: the view only gives the three nodes (zone, base, knob); ui/hud.js keeps the finger logic;
 *   - Đi săn (bottom right): game/duel/plugin.js says when it is there and what a tap does, game/duel/map-entry.js its goal line;
 *   - Tương tác: ui/hud-home.js setPrompt (the action in reach, its words), a tap = the game's doAction (game/app.js);
 *   - Ném: ui/toss-button.js (game/feed-toss.js decides), the gesture goes back there;
 *   - the rider's skill: ui/ride-skill-button.js (game/spirit-ride.js decides).
 * Every change marks the controls dirty and they are drawn at most once per animation frame (the view writes only what changed).
 * Where each piece shows is decided here from the body classes the old CSS used.
 */
import { createControlsView } from './controls-view.js';
import { Profile } from '../game/profile-state.js';
import { controlsIcon, kindIcon } from './controls-icons.js';

/* The Space plank's short word (<= 12 chars, verb first): by the action's kind, else the label's first words. The full label stays as the button's name. */
const PLANK = {
  pet_animal: 'pet', pet_companion: 'pet', pet_spirit: 'pet', feed_companion: 'feed', eat: 'eat', seat: 'sit', sit_ground: 'sit', lie: 'lie', bench_lie: 'lie',
  wave: 'wave', photo: 'photo', collect: 'collect', linh_pen: 'pen', drink: 'drink', trash: 'trash', shop: 'shop', zoo_shop: 'shop', game_booth: 'booth',
};
const PLANK_MAX = 12;
function plankWord(label, kind, tr) {
  const k = typeof kind === 'string' ? kind.replace(/^(action|point):/, '').replace(/@.*$/, '') : '';
  if (PLANK[k] && tr) return tr('play.plank.' + PLANK[k]);
  const words = String(label || '').split(/\s*[·|:(–—]\s*/)[0].replace(/^[^\p{L}\p{N}]+/u, '').split(/\s+/).filter(Boolean);
  let out = '';
  for (const w of words) { const n = out ? out + ' ' + w : w; if (n.length > PLANK_MAX) break; out = n; }
  return out || (words[0] || '').slice(0, PLANK_MAX - 1) + '…';
}
import { t } from '../i18n.js';

const has = (c) => document.body.classList.contains(c);
const root = () => document.documentElement;

/** What shows now, from the classes the old stylesheets keyed on. */
function placeState() {
  const ingame = has('ingame');
  const compactGame = (has('game-playing') && !root().classList.contains('scr-desk')) || has('game-thumb');
  const away = !ingame || has('scope-on') || has('care-on') || compactGame || has('wb-fight') || has('lane-racing') || has('editor');
  return {
    joy: ingame && root().classList.contains('hud-touch') && !has('wb-fight') && !has('lane-racing') && !has('editor'),
    act: !away,
    toss: !away && !(has('fpv-on') && !root().classList.contains('scr-desk')),
    hunt: !away && !has('in-plaza') && !has('visiting'),
    mouse: root().classList.contains('hud-mouse'),
  };
}

function createControls({ mount = true } = {}) {
  const S = {
    joyOn: false,
    online: !!Profile.state, busy: false, goal: '', goalOpens: false, goalChest: null, onHunt: null, onGoal: null,
    prompt: null, off: false, kind: null, onAct: null,
    toss: null, touch: true, h: { down() {}, move() {}, up() {}, cancel() {} },
    ride: null, rideKey: 'E', onRide: null,
  };

  const view = createControlsView({
    t, icon: controlsIcon,
    onHunt: () => { if (S.onHunt) S.onHunt(); },
    onHuntGoal: () => { if (S.onGoal) S.onGoal(); },
    onInteract: () => { if (S.onAct) S.onAct(); },
    onTossDown: () => S.h.down(),
    onTossMove: (dx, dy) => S.h.move(dx, dy),
    onTossUp: (dx, dy) => S.h.up(dx, dy),
    onTossCancel: () => S.h.cancel(),
    onRide: () => { if (S.onRide) S.onRide(); },
  });
  if (mount) document.body.append(view.el);

  function data() {
    const st = placeState();
    const key = (k) => (st.mouse ? k : '');
    const ride = S.ride && st.toss ? S.ride : null;
    const toss = S.toss && st.toss && !ride ? S.toss : null;
    return {
      joystick: { active: S.joyOn, visible: st.joy },
      hunt: { label: t('duel.hunt'), visible: st.hunt && S.online, busy: S.busy, goal: S.goal, goalOpensMap: S.goalOpens, goalChest: S.goalChest ? { left: S.goalChest.left, ready: t('duelmap.chestGo') } : null },
      interact: { state: S.prompt && !S.off ? 'active' : 'idle', label: S.prompt && !S.off ? plankWord(S.prompt, S.kind, t) : '', title: S.prompt && !S.off ? S.prompt : '', icon: S.prompt && !S.off ? kindIcon(S.kind) : 'hand', visible: st.act, key: key('Space') },
      toss: toss ? { item: toss.item, count: toss.count, ready: toss.count > 0, aiming: !!toss.aiming, title: toss.title, label: t('play.tossBtn'), key: key('R') } : null,
      ride: ride ? { skill: ride.skill, label: t('ride.' + ride.skill), ready: !!ride.ready, left: ride.left > 0 ? Math.ceil(ride.left) : 0, frac: Math.round((ride.frac || 0) * 100) / 100, title: t(`ride.${ride.skill}Title`, { key: S.rideKey }), key: key(S.rideKey) } : null,
    };
  }

  let queued = false;
  const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16);
  function flush() {
    queued = false;
    try { view.update(data()); } catch (e) { console.error('[controls]', e); }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    later(flush);
  }

  Profile.on((p) => { S.online = !!p; schedule(); });
  let mo = null;
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(schedule);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mo.observe(root(), { attributes: true, attributeFilter: ['class'] }); // (a touch screen turns the HUD touch: hud-touch)
  }
  schedule();

  const api = {
    view, flush, schedule,
    joy: view.joy,
    /** The finger holds the stick (the base turns opaque). */
    setJoyActive(on) { if (S.joyOn !== !!on) { S.joyOn = !!on; schedule(); } },
    /** Đi săn: what a tap does, the loading look, the goal line under it (text '' = none; `onGoal` only for a chest; `chest` = { left } draws the short form: "3★ → chest" or "chest Go"). */
    onHunt(fn) { S.onHunt = fn; },
    setHuntBusy(on) { if (S.busy !== !!on) { S.busy = !!on; schedule(); } },
    setHuntGoal(text, onGoal, chest = null) {
      const goal = text ? String(text) : '', opens = !!(goal && onGoal), pick = goal && chest ? { left: Number(chest.left) || 0 } : null;
      S.onGoal = opens ? onGoal : null;
      if (S.goal !== goal || S.goalOpens !== opens || (S.goalChest && S.goalChest.left) !== (pick && pick.left) || !S.goalChest !== !pick) { S.goal = goal; S.goalOpens = opens; S.goalChest = pick; schedule(); }
    },
    /** Tương tác: the action in reach (label null = none; `off` = it is there but not now), and what a tap does. */
    onInteract(fn) { S.onAct = fn; },
    setPrompt(label, off = false, kind = null) {
      const l = label || null, k = l ? kind || null : null;
      if (S.prompt === l && S.off === !!off && S.kind === k) return;
      S.prompt = l; S.off = !!off; S.kind = k;
      schedule();
    },
    /** Ném: view = null (hidden) or { item, count, food, species, aiming } (game/feed-toss.js); the gesture goes to `handlers`. */
    setToss(v, touch) {
      let next = null;
      if (v) {
        const title = !(v.count > 0) ? t('play.tossNeed', { food: v.food, species: v.species }) : t(touch ? 'play.tossTitle' : 'play.tossTitleKey', { food: v.food, species: v.species });
        next = { item: v.item, count: v.count, aiming: !!v.aiming, title };
      }
      const a = S.toss, same = a && next && a.item === next.item && a.count === next.count && a.aiming === next.aiming && a.title === next.title;
      if (same || (!a && !next)) return;
      S.toss = next;
      schedule();
    },
    onTossGesture(h) { S.h = { ...S.h, ...h }; },
    nudge() { view.nudge(); },
    /** The button's screen rect (for "dragged back onto the button = cancel"), null while it is not there. */
    tossRect() { const e = view.toss; return e && e.getClientRects().length ? e.getBoundingClientRect() : null; },
    /** The rider's skill: view = null or { skill, ready, left, frac }; `key` = the key's name. */
    setRide(v, key = 'E') {
      const a = S.ride;
      const same = (!a && !v) || (a && v && a.skill === v.skill && a.ready === !!v.ready && Math.ceil(a.left || 0) === Math.ceil(v.left || 0) && Math.round((a.frac || 0) * 100) === Math.round((v.frac || 0) * 100) && S.rideKey === key);
      if (same) return;
      S.ride = v ? { skill: v.skill, ready: !!v.ready, left: v.left || 0, frac: v.frac || 0 } : null;
      S.rideKey = key;
      schedule();
    },
    onRide(fn) { S.onRide = fn; },
    /** The cluster's screen rect: a tap on the ground inside it is not a walk. null while it is not on screen. */
    clusterRect() { const e = view.cluster; return e && e.getClientRects().length ? e.getBoundingClientRect() : null; },
    destroy() { if (mo) mo.disconnect(); view.destroy(); view.el.remove(); },
  };
  return api;
}

export const Controls = createControls();
