/**
 * Controls (target 02): the touch control layer. Bottom-left joystick, bottom-right cluster with the big Tương tác
 * (Space) button and Ném above it, Đi săn as a small medallion top right under the HUD buttons (or the ride skill in Ném's slot). Pure view: no game, sound, storage or network.
 * Words arrive translated in `update(data)`; the view's own words (aria labels) come from `t`.
 *
 * createControlsView({ t, tn, icon, onHunt, onHuntGoal, onInteract, onTossDown, onTossMove, onTossUp,
 *   onTossCancel, onRide }) -> { el, update(data), destroy(), nudge(), joy: { zone, base, knob }, cluster, toss }
 *
 * Joystick: the GAME listens on `joy.zone` (pointer events) and moves `joy.base` (inline left/top/bottom) and
 * `joy.knob` (inline transform). The view never listens there and never writes those inline styles, except the
 * knob transform when `update` is given `joystick.knob` (then that one write is the only per-move write).
 * Ném is a gesture: one delegated pointer handler on the cluster turns down / move / up / cancel into the
 * onToss* callbacks (dx, dy from the press point); the game reads `toss` (the button) for its screen rect.
 * Slots are fixed: a hidden button leaves its place empty, the others never move.
 */
import { anchor } from '../ui2/anchor.js';
import { count, roundbtn } from '../ui2/widgets.js';
import { arm, same, setAttr, setClass, setText, snap } from '../ui2/live.js';
import { loadFeature, iconUrl } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

/* data icon names the contract gives -> the designed pack icon for the face (hand at home, paw fallback) */
const FACE = { hand: 'act-use', paw: 'act-pet' };
const SKILLS = ['dash', 'soar', 'splash'];

export function createControlsView({ t, icon, onHunt, onHuntGoal, onInteract, onTossDown, onTossMove, onTossUp, onTossCancel, onRide } = {}) {
  loadFeature('controls');
  const say = (key) => (t ? t(key) : '');
  const pics = new Map();
  const pic = (name) => {
    if (!pics.has(name)) pics.set(name, icon ? icon(name) : null);
    return pics.get(name);
  };

  const root = el('div', 'ctl');
  /* the Space ring art (pack icons): round for touch, with the SPACE band for PC; the stylesheet picks by the input class */
  for (const [v, name] of [['m-n', 'space-normal'], ['m-p', 'space-pressed'], ['m-d', 'space-disabled'], ['pc-n', 'space-pc-normal'], ['pc-p', 'space-pc-pressed'], ['pc-d', 'space-pc-disabled']]) {
    const url = iconUrl(name);
    if (url) root.style.setProperty('--ctl-' + v, 'url("' + url + '")');
  }
  setAttr(root, 'data-ui', 'controls');

  /* Joystick: zone (the game's touch area, base x 1.3) > base > knob. Plain shapes, no arrows. */
  const zone = el('div', 'ctl-zone');
  setAttr(zone, 'data-ui', 'ctl-joy-zone');
  setAttr(zone, 'role', 'group');
  setAttr(zone, 'aria-label', say('play-b.joystick'));
  const base = el('div', 'ctl-joy');
  setAttr(base, 'data-ui', 'ctl-joy');
  const knob = el('div', 'ctl-knob');
  setAttr(knob, 'data-ui', 'ctl-knob');
  const arrows = () => ['up', 'down', 'left', 'right'].map(d => el('span', 'ctl-arr ctl-arr-' + d));
  knob.append(...arrows());
  base.append(...arrows(), knob);
  zone.append(base);

  /* Cluster: three fixed slots inside one compact box (its rect is the game's no-ground-tap box). */
  const cluster = el('div', 'ctl-cluster');
  setAttr(cluster, 'data-ui', 'ctl-cluster');
  setAttr(cluster, 'role', 'group');
  setAttr(cluster, 'aria-label', say('play-b.actions'));

  const huntSlot = el('div', 'ctl-slot ctl-hunt');
  const huntPic = el('span', 'ctl-pic');
  const hunt = roundbtn({ ui: 'ctl-hunt', act: 'hunt', label: say('duel.hunt'), icon: huntPic });
  const goal = el('span', 'ctl-goal');
  const goalText = el('span', 'ctl-goal-text');
  let goalNum = null, goalArrow = null, goalReady = null, goalChestIco = null;
  goal.append(goalText);
  const huntKey = el('span', 'ctl-key');
  huntSlot.append(hunt.el, goal, huntKey);

  const actSlot = el('div', 'ctl-slot ctl-act');
  const actPic = el('span', 'ctl-pic ctl-actpic');
  const act = roundbtn({ size: 'lg', ui: 'ctl-interact', act: 'interact', label: say('play-b.actions'), icon: actPic });
  act.el.classList.add('ctl-actbtn');
  act.el.firstChild.classList.add('ctl-actface');
  const actSay = el('span', 'ctl-say');
  const actSayText = el('span', 'ctl-say-text ctl-plank');
  actSay.append(actSayText);
  const actKey = el('span', 'ctl-key');
  actSlot.append(actSay, act.el, actKey);

  const throwSlot = el('div', 'ctl-slot ctl-throw');
  const tossPic = el('span', 'ctl-pic ctl-actpic');
  const badge = count({ text: '+' });
  const toss = roundbtn({ ui: 'ctl-throw', act: 'toss', label: say('play.tossBtn'), icon: tossPic, badge });
  const ridePic = el('span', 'ctl-pic ctl-ridepic');
  const rideIco = el('span', 'ctl-ride-ico');
  const cool = el('span', 'ctl-cool');
  const secs = el('span', 'ctl-secs');
  ridePic.append(rideIco, cool, secs);
  const ride = roundbtn({ ui: 'ctl-ride', act: 'ride', label: '', icon: ridePic });
  const rideName = el('span', 'ctl-ridename ctl-plank');
  const throwKey = el('span', 'ctl-key');
  throwSlot.append(toss.el, ride.el, rideName, throwKey);

  /* Space / Tương tác is the big button under the right thumb with Ném to its left, level with the ring; Đi săn is a
     small medallion in the top-right corner under the HUD button row. */
  cluster.append(actSlot, throwSlot);
  const corner = anchor({ zone: 'br', children: [cluster] });
  const huntCorner = anchor({ zone: 'tr', children: [huntSlot] });
  huntCorner.el.classList.add('ctl-huntcorner');
  root.append(zone, corner.el, huntCorner.el);

  /* ---- state ---- */
  let cur = {};
  const last = {};
  const shown = {};
  let first = true;
  let gesture = null;

  function changed(part, value) {
    const v = snap(value);
    if (part in last && same(last[part], v)) return false;
    last[part] = v;
    return true;
  }

  /* hidden slot keeps its place; a slot that comes back after the first draw pops in (newcomer reveal) */
  function show(node, name, on) {
    const was = shown[name];
    shown[name] = on;
    if (on) {
      if (node.hidden) node.hidden = false;
      if (!first && was === false) setClass(node, 'ctl-pop', true);
    } else if (!node.hidden) node.hidden = true;
  }

  function keyCap(node, key) {
    const k = key ? String(key) : '';
    setText(node, k);
    if (node.hidden !== !k) node.hidden = !k;
  }

  function swap(box, name) {
    const n = name ? pic(name) : null;
    if (n) { if (box.firstChild !== n || box.childNodes.length !== 1) box.replaceChildren(n); }
    else if (box.firstChild) box.replaceChildren();
  }

  function drawJoy(j) {
    show(zone, 'joy', j.visible !== false);
    setClass(base, 'ctl-on', !!j.active);
    if (j.knob && typeof j.knob.x === 'number' && typeof j.knob.y === 'number') {
      const tr = 'translate(' + Math.round(j.knob.x) + 'px, ' + Math.round(j.knob.y) + 'px)';
      if (knob.style.transform !== tr) knob.style.transform = tr;
    }
  }

  function drawHunt(h) {
    show(huntSlot, 'hunt', h.visible !== false);
    swap(huntPic, 'hunt');
    setClass(huntSlot, 'ctl-busy', !!h.busy);
    setAttr(hunt.el, 'aria-busy', h.busy ? 'true' : null);
    hunt.update({ ui: 'ctl-hunt', act: 'hunt', label: h.label || say('duel.hunt'), icon: huntPic, onClick: tapHunt });
    const text = h.goal ? String(h.goal) : '';
    const chest = text && h.goalChest ? h.goalChest : null;
    if (chest) {
      /* one short line in every language: "11★ → [chest]", or "[chest] Go" when it is ready; the full sentence is the title and the name */
      if (!goalNum) { goalNum = el('span', 'ctl-goal-part'); goalArrow = el('span', 'ctl-goal-part'); goalReady = el('span', 'ctl-goal-part'); goalChestIco = el('span', 'ctl-goal-ico'); }
      const left = Number(chest.left) || 0;
      setText(goalNum, left + '★'); setText(goalArrow, '→'); setText(goalReady, String(chest.ready || ''));
      const ico = pic('coinChest');
      if (ico && goalChestIco.firstChild !== ico) goalChestIco.replaceChildren(ico);
      const parts = left > 0 ? [goalNum, goalArrow, goalChestIco] : [goalChestIco, goalReady];
      if (goalText.childNodes.length !== parts.length || parts.some((q, k) => goalText.childNodes[k] !== q)) goalText.replaceChildren(...parts);
    } else setText(goalText, text);
    setAttr(goal, 'title', chest ? text : null);
    setAttr(goal, 'aria-label', chest ? text : null);
    if (goal.hidden !== !text) goal.hidden = !text;
    const opens = !!(text && h.goalOpensMap);
    setClass(goal, 'ctl-goal-tap', opens);
    setAttr(goal, 'role', opens ? 'button' : null);
    setAttr(goal, 'tabindex', opens ? '0' : null);
    arm(goal, opens ? { act: 'goal', ui: 'ctl-hunt-goal' } : { ui: 'ctl-hunt-goal' }, opens ? tapGoal : null);
    keyCap(huntKey, h.key);
  }

  function drawAct(a) {
    show(actSlot, 'act', a.visible !== false);
    const on = a.state === 'active';
    swap(actPic, FACE[a.icon] || a.icon || 'act-use');
    setClass(actSlot, 'ctl-idle', !on);
    const words = on && a.label ? String(a.label) : '';
    act.update({ size: 'lg', ui: 'ctl-interact', act: 'interact', label: (on && a.title) || words || say('play-b.actions'), icon: actPic, disabled: !on, onClick: tapAct });
    setAttr(act.el, 'title', on && a.title && a.title !== words ? String(a.title) : null);
    setAttr(act.el, 'aria-disabled', on ? null : 'true');
    setText(actSayText, words);
    if (actSay.hidden !== !words) actSay.hidden = !words;
    keyCap(actKey, a.key);
  }

  function drawThrow(tz, rd) {
    const riding = !!rd;
    show(throwSlot, 'throw', riding || !!tz);
    if (toss.el.hidden !== (riding || !tz)) toss.el.hidden = riding || !tz;
    if (ride.el.hidden !== !riding) ride.el.hidden = !riding;
    if (rideName.hidden !== !riding) rideName.hidden = !riding;
    if (riding) {
      const skill = SKILLS.includes(rd.skill) ? rd.skill : '';
      swap(rideIco, skill ? 'ride_' + skill : 'ride');
      const name = rd.label || (skill ? say('ride.' + skill) : '');
      const left = Number(rd.left) > 0 ? Math.ceil(Number(rd.left)) : 0;
      const frac = Math.max(0, Math.min(1, Number(rd.frac) || 0));
      ride.update({ ui: 'ctl-ride', act: 'ride', label: name, title: rd.title || '', icon: ridePic, disabled: !rd.ready, onClick: tapRide });
      setText(rideName, name);
      setText(secs, left ? String(left) : '');
      const cooling = !rd.ready && (left > 0 || frac > 0);
      if (cool.hidden !== !cooling) cool.hidden = !cooling;
      if (secs.hidden !== !left) secs.hidden = !left;
      const f = String(frac);
      if (cool.style.getPropertyValue('--ctl-left') !== f) cool.style.setProperty('--ctl-left', f);
      keyCap(throwKey, rd.key);
    } else if (tz) {
      swap(tossPic, 'act-toss');
      const n = Number(tz.count) || 0;
      badge.update({ text: n > 0 ? String(n) : '+' });
      toss.update({ ui: 'ctl-throw', act: 'toss', label: tz.label || say('play.tossBtn'), title: tz.title || '', icon: tossPic, badge, pressed: !!tz.aiming, dim: !tz.ready });
      keyCap(throwKey, tz.key);
    } else keyCap(throwKey, '');
  }

  function update(data) {
    cur = data && typeof data === 'object' ? data : {};
    const j = cur.joystick || {};
    if (changed('joy', j)) drawJoy(j);
    const h = cur.hunt || {};
    if (changed('hunt', h)) drawHunt(h);
    const a = cur.interact || {};
    if (changed('act', a)) drawAct(a);
    const tz = cur.toss || null;
    const rd = cur.ride || null;
    if (changed('throw', { tz, rd })) drawThrow(tz, rd);
    // The cluster keeps a fixed box after its slots hide, and that box sits above the care thumb.
    // Hide the box itself or a stroke lands on empty wood.
    const live = !actSlot.hidden || !throwSlot.hidden;
    if (cluster.hidden === live) cluster.hidden = !live;
    first = false;
  }

  /* ---- input: clicks through the anchor's one listener; Ném's gesture through one pointer handler ---- */
  function tapHunt() {
    const h = cur.hunt || {};
    if (h.busy || h.visible === false) return;
    if (onHunt) onHunt();
  }
  function tapGoal(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    if (onHuntGoal) onHuntGoal();
  }
  function tapAct() {
    if ((cur.interact || {}).state !== 'active') return;
    if (onInteract) onInteract();
  }
  function tapRide() {
    if (!cur.ride || !cur.ride.ready) return;
    if (onRide) onRide();
  }

  function onPointer(e) {
    const type = e.type;
    if (type === 'contextmenu') { e.preventDefault(); return; }
    if (type === 'animationend') {
      const n = e.target;
      if (n && n.classList) { setClass(n, 'ctl-pop', false); setClass(n, 'ctl-nope', false); }
      return;
    }
    if (type === 'pointerdown') {
      if (gesture || !cur.toss || cur.ride || !toss.el.contains(e.target)) return;
      if (e.button > 0) return;
      gesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (toss.el.setPointerCapture) { try { toss.el.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } }
      e.preventDefault();
      if (onTossDown) onTossDown();
      return;
    }
    if (!gesture || e.pointerId !== gesture.id) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    if (type === 'pointermove') { if (onTossMove) onTossMove(dx, dy); return; }
    gesture = null;
    if (type === 'pointerup') { if (onTossUp) onTossUp(dx, dy); }
    else if (onTossCancel) onTossCancel();
  }
  const TYPES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'contextmenu', 'animationend'];
  for (const type of TYPES) cluster.addEventListener(type, onPointer);

  /** No animal in reach: a short one-shot shake of Ném (the game calls it). */
  function nudge() {
    if (throwSlot.hidden) return;
    setClass(throwSlot, 'ctl-nope', false);
    void throwSlot.offsetWidth;
    setClass(throwSlot, 'ctl-nope', true);
  }

  function destroy() {
    for (const type of TYPES) cluster.removeEventListener(type, onPointer);
    if (corner.destroy) corner.destroy();
    if (huntCorner.destroy) huntCorner.destroy();
    gesture = null;
  }

  return { el: root, update, destroy, nudge, joy: { zone, base, knob }, cluster, toss: toss.el };
}
