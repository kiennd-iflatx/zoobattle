/**
 * Travel cover — the one cream card that stands over the game from the moment a trip is asked (zoo ⇄ my home ⇄ a
 * friend's home, "Đến chỗ bạn") until the new world's first complete frame is drawn: the old frame never shows a
 * half-built world (bare ground, an empty place card, no profile chip). Every trip goes through it:
 *
 *   start(kind)   a trip was asked ('zoo' | 'home' | 'visit' | 'room'); the cover is up at once, panels close
 *   ready()       the new world is built and the HUD filled (multiplayer.js onJoined): lifts after two drawn frames
 *   cancel(why)   the trip failed (the server refused, the build threw, the socket dropped): lifts at once
 *
 * A trip that never answers lifts by itself after TIMEOUT_MS with an error toast, so the cover is never stuck.
 * `busy()` is true from start to the lift: work the player cannot see yet (the zoo walkers) waits for it.
 */
import { setIcon } from './icons.js';
import { registerCloser, closeOthers } from './overlays.js';
import { t } from '../i18n.js';
import { whileFrame } from '../game/frame-hooks.js';

const TIMEOUT_MS = 8000;
const FADE_MS = 220;
const KINDS = {
  zoo: { icon: 'lion', key: 'world.coverZoo' },
  home: { icon: 'home_mine', key: 'world.coverHome' },
  visit: { icon: 'visit', key: 'world.coverVisit' },
  room: { icon: 'visit', key: 'world.coverRoom' },
};

let root = null, iconEl = null, textEl = null;
let on = false, timer = 0, fadeTimer = 0, toast = null;

function ensure() {
  if (root || typeof document === 'undefined') return !!root;
  root = document.createElement('div');
  root.id = 'travelCover';
  root.className = 'travelCover';
  root.hidden = true;
  root.setAttribute('role', 'status');
  const card = document.createElement('div');
  card.className = 'tc-card';
  iconEl = document.createElement('span');
  iconEl.className = 'tc-icon';
  textEl = document.createElement('b');
  textEl.className = 'tc-text';
  const dots = document.createElement('span');
  dots.className = 'tc-steps';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
  card.append(iconEl, textEl, dots);
  root.append(card);
  document.body.append(root);
  return true;
}

function lift(fast) {
  clearTimeout(timer); timer = 0;
  if (!on) return;
  on = false;
  if (!root) return;
  clearTimeout(fadeTimer);
  if (fast) { root.hidden = true; root.classList.remove('on', 'out'); return; }
  root.classList.add('out');
  fadeTimer = setTimeout(() => { if (!on) { root.hidden = true; root.classList.remove('on', 'out'); } }, FADE_MS);
}

export const TravelCover = {
  /** The toast function for the timeout / failure line (main wires UI.toast). */
  setToast(fn) { toast = fn; },
  start(kind) {
    if (!ensure()) return;
    const k = KINDS[kind] || KINDS.room;
    closeOthers(null); // an open panel would stay over the new world
    setIcon(iconEl, k.icon);
    textEl.textContent = t(k.key);
    clearTimeout(fadeTimer);
    root.hidden = false;
    root.classList.remove('out');
    void root.offsetWidth;
    root.classList.add('on');
    on = true;
    clearTimeout(timer);
    timer = setTimeout(() => this.cancel(t('world.coverFail')), TIMEOUT_MS);
  },
  /** The new world stands and its HUD is filled: lift once it has been drawn (two frames: built, then presented). */
  ready() {
    if (!on) return;
    clearTimeout(timer);
    timer = setTimeout(() => lift(false), 2500); // a hidden tab draws no frames: never wait for them for long
    let n = 0; // through the one frame loop (game/frame-hooks.js): lift after two drawn frames
    whileFrame('travelCover', () => { if (++n < 2) return true; lift(false); return false; });
  },
  /** A trip that did not happen: the cover goes at once; `why` (a line) is toasted when given. */
  cancel(why) {
    const was = on;
    lift(true);
    if (was && why && toast) toast(why);
  },
  busy() { return on; },
};

registerCloser(() => {}, () => on); // a main layer: the centre cards wait behind it (it never closes on Esc, only by the trip's end)
