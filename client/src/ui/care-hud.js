/**
 * Care HUD — the one look of a care moment with an animal (Vuốt ve: game/pet-strokes.js). While a session runs the
 * screen is the animal's (body.care-on):
 *   - focus mode: the animal menu closes, the dock and other buttons that do nothing here hide;
 *   - the one action is a big round thumb button where the main button is (bottom right), "VUỐT!",
 *     with a ring round it (patience or the combo's time) and a small ✕ beside it; the joystick stays;
 *   - feedback sits on the animal: a mood face over its head, the running coin pill that pops with each
 *     action, a key hint on desktop (Space);
 *   - the camera frames the animal a little closer (app.viewFocus; feature code never moves the camera).
 * API: CareHud.open(spec) → session; session.set({ ring, tone, label, sub, coins, mood, hint }), .pop(), .close().
 * spec: { label, sub, anchor() → {x, y, z} world point over the head, focus() → {x, y, z, closer} | null,
 *   onDown(e), onMove(dx, dy, e), onUp({ dx, dy, ms }), onClose(), hint }.
 * One session at a time: a new one closes the old one.
 */
import { onFrame } from '../game/frame-hooks.js';
import * as THREE from 'three';
import { getEngine } from '../game/state.js';
import { app } from '../game/player.js';
import { Settings } from '../game/settings.js';
import { t } from '../i18n.js';
import { el } from './dom.js';
import { setIconText, pixelIcon } from './icons.js';

const MOODS = ['mood_happy', 'mood_meh', 'mood_mad'];
const v3 = new THREE.Vector3();
let cur = null;

const root = el('div', 'careHud');
root.hidden = true;
const thumb = el('button', 'care-thumb');
thumb.type = 'button';
thumb.innerHTML = '<svg class="ct-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="ct-track" cx="50" cy="50" r="46" pathLength="100"/><circle class="ct-arc" cx="50" cy="50" r="46" pathLength="100"/></svg>';
const label = el('b', 'ct-label');
const sub = el('small', 'ct-sub');
thumb.append(label, sub);
const x = el('button', 'care-x');
x.type = 'button';
x.textContent = '✕';
x.title = t('play2.done');
x.setAttribute('aria-label', 'Xong');
const tag = el('div', 'care-tag');
tag.setAttribute('aria-hidden', 'true');
const mood = el('span', 'ct-mood');
const coins = el('span', 'ct-coins');
const hint = el('span', 'ct-hint');
tag.append(mood, coins, hint);
root.append(tag, thumb, x);
document.body.append(root);

const arc = thumb.querySelector('.ct-arc');
let down = null;
thumb.addEventListener('pointerdown', (e) => {
  if (!cur) return;
  e.preventDefault();
  try { thumb.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ }
  down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  thumb.classList.add('down');
  if (cur.spec.onDown) cur.spec.onDown(e);
});
thumb.addEventListener('pointermove', (e) => {
  if (!cur || !down || e.pointerId !== down.id) return;
  if (cur.spec.onMove) cur.spec.onMove(e.clientX - down.x, e.clientY - down.y, e);
});
const up = (e) => {
  if (!down || e.pointerId !== down.id) return;
  const d = { dx: e.clientX - down.x, dy: e.clientY - down.y, ms: performance.now() - down.t, cancel: e.type === 'pointercancel' };
  down = null;
  thumb.classList.remove('down');
  if (cur && cur.spec.onUp) cur.spec.onUp(d);
};
thumb.addEventListener('pointerup', up);
thumb.addEventListener('pointercancel', up);
thumb.addEventListener('contextmenu', e => e.preventDefault());
x.addEventListener('click', () => { if (cur && cur.spec.onClose) cur.spec.onClose(); });

/** Place the tag over the animal's head every frame (clamped inside the screen, never under the thumb). */
function frame() {
  if (!cur) return;
  const p = cur.spec.anchor && cur.spec.anchor();
  const eng = getEngine();
  if (p && eng && eng.camera) {
    v3.set(p.x, p.y, p.z).project(eng.camera);
    const r = eng.renderer.domElement.getBoundingClientRect();
    const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height;
    const w = tag.offsetWidth, h = tag.offsetHeight, W = innerWidth, H = innerHeight;
    const cx = Math.min(Math.max(sx, 8 + w / 2), W - 8 - w / 2);
    // never lower than the top of the thumb button's row, never under the top bar
    const cy = Math.min(Math.max(sy, 84 + h), H - 150);
    tag.style.transform = `translate(${Math.round(cx - w / 2)}px, ${Math.round(cy - h)}px)`;
    tag.hidden = v3.z > 1;
  }
  const f = cur.spec.focus && cur.spec.focus();
  if (f) app.viewFocus = f;
}

/** The session handle. */
function session(spec) {
  const s = {
    spec, raf: null, // the per-frame hook (game/frame-hooks.js)
    set(o = {}) {
      if (cur !== s) return s;
      if (o.label !== undefined) setIconText(label, o.label);
      if (o.sub !== undefined) setIconText(sub, o.sub || '');
      if (o.ring !== undefined) arc.style.strokeDashoffset = String(100 - Math.round(Math.max(0, Math.min(1, o.ring)) * 100));
      if (o.tone !== undefined) thumb.dataset.tone = o.tone || '';
      if (o.coins !== undefined) { coins.hidden = o.coins == null; if (o.coins != null) setIconText(coins, o.coins); }
      if (o.hint !== undefined) { hint.hidden = !o.hint; if (o.hint) setIconText(hint, o.hint); }
      if (o.mood !== undefined) {
        mood.hidden = o.mood == null;
        if (o.mood != null && mood.dataset.mood !== String(o.mood)) {
          mood.dataset.mood = String(o.mood);
          mood.replaceChildren(pixelIcon(MOODS[o.mood]) || document.createTextNode(''));
          if (o.mood > 0) s.pop(mood);
        }
      }
      if (o.on !== undefined) thumb.classList.toggle('on', !!o.on);
      return s;
    },
    /** A small pop: the coin pill (default) or another part, and the thumb's ring flash. */
    pop(part = coins) {
      if (cur !== s || Settings.get('reduceMotion')) return;
      for (const n of [part, thumb]) { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); }
    },
    close() {
      if (cur !== s) return;
      if (s.raf) s.raf();
      cur = null;
      down = null;
      root.hidden = true;
      thumb.classList.remove('down', 'on');
      document.body.classList.remove('care-on');
      if (s.ownsFocus) app.viewFocus = null;
    },
  };
  return s;
}

export const CareHud = {
  /** Open a care session (closes one already open). */
  open(spec) {
    if (cur) cur.close();
    const s = session(spec);
    cur = s;
    s.ownsFocus = !!spec.focus;
    root.hidden = false;
    root.dataset.kind = spec.kind || '';
    mood.dataset.mood = '';
    tag.hidden = true;
    document.body.classList.add('care-on');
    s.set({ label: spec.label || '', sub: spec.sub || '', ring: 0, tone: 'leaf', coins: null, mood: null, hint: spec.hint || null });
    s.raf = onFrame('careHud', frame);
    return s;
  },
  get active() { return !!cur; },
  close() { if (cur) cur.close(); },
};
