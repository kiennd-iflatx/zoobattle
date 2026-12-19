/**
 * Thú Hoang's ONE button, at the hand's corner (bottom right), nothing else on the screen's middle: a big "ĐÁNH!" button. Every tap makes
 * my mount strike. A ring round it fills with taps (the energy); when it is full the SAME button, in the same place, turns into the skill
 * button: it shows the face of the beast whose skill is next, an element-coloured rim, a "ting"; the next tap fires that beast's skill
 * and the button goes back to ĐÁNH. A ready skill waits for the tap (a skilled player holds it for SƠ HỞ). While the giant flashes gold
 * (SƠ HỞ) the button is gold and blinks; while it gathers (the tug of war) the ring shows the room's pull and the label reads KÉO!.
 * The press matches the feel of the Vuốt ve thumb (ui/care-hud.js, game/pet-strokes.js): it answers on `pointerdown` (never click), at
 * once: squash-and-pop (CSS), a sound, a short vibration (unless reduced motion), and the caller starts its effect in the same event.
 *   createPad({ onTap() → true, onSkill() → true | false, onThrow() }) → { set(team), tick(state), throwing(on), shake(), mount(), unmount(), dispose() }
 * Keys: Space / E / J / Enter = the button (PAD_KEYS; fight.js's control takes them through Games.key, there is no listener of its own);
 * touch screens show no key cap. The button's element is the game's `primary()` ({ el: pad.root }): ui/game-hud.js keeps it in the corner.
 */
import './wild.css';
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { Sound } from '../../audio/sound.js';
import { Settings } from '../settings.js';
import { pictureUrl } from '../duel/art.js';
import { t } from '../../i18n.js';

const buzz = p => { try { if (navigator.vibrate && !Settings.get('reduceMotion')) navigator.vibrate(p); } catch (_) { /* no haptics here */ } };
export const PAD_KEYS = ['Space', 'KeyE', 'KeyJ', 'Enter', 'NumpadEnter'];

export function createPad({ onTap, onSkill, onThrow }) {
  const root = el('div', 'wb-hit'), b = el('button', 'wb-btn');
  b.type = 'button';
  const ring = el('s', 'wb-en'), face = el('i', 'wb-face'), label = el('b', 'wb-lbl', t('wild.hit')), key = el('kbd', '', 'Space'), burst = el('span', 'wb-burst');
  for (let k = 0; k < 6; k++) { const d = el('i'); d.style.setProperty('--a', `${k * 60 + 17}deg`); burst.append(d); }
  b.append(ring, face, label, burst, key);
  root.append(b);
  root.hidden = true;
  let mounted = false, mode = 'hit', frac = -1, taps = 0, shown = '', soOn = false;

  function restart(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  /** One press: the squash-and-pop, the sound and the buzz now; the caller strikes / fires in the same event. */
  function press() {
    if (root.hidden) return;
    restart(b, 'down');
    if (mode === 'throw') { if (onThrow) onThrow(); Sound.play('wb_press'); buzz(14); return; }
    if (mode === 'skill') {
      const went = onSkill();
      if (went) { restart(b, 'hit'); restart(burst, 'go'); Sound.play('wb_press', { combo: pad.combo || 0 }); buzz(18); } else { restart(b, 'no'); Sound.play('wb_no'); }
      return;
    }
    onTap();
    taps++;
    restart(b, 'tap'); if (!(taps % 3)) restart(burst, 'go');
    Sound.play(mode === 'tug' ? 'wb_tug' : 'wb_tap', { n: taps });
    buzz(6);
  }
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ } press(); });
  b.addEventListener('contextmenu', e => e.preventDefault());

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    root.dataset.mode = m;
    label.textContent = m === 'skill' ? t('wild.skill') : m === 'throw' ? t('wild.ringThrow') : m === 'tug' ? t('wild.tugBtn') : t('wild.hit');
  }
  /** The team (mine): the button shows once I have one. */
  function set(team) { root.hidden = !team.length; }
  /**
   * The ring and the mode, ten times a second (and on every tap). `s`: { energy 0..1, next (the next beast's species, or null),
   * so (Sơ Hở on), tug (0..1 the room's pull, or -1 when no tug), dizzy }. Writes only what changed.
   */
  function tick(s) {
    const full = s.energy >= 0.999 && !!s.next, was = mode;
    setMode(s.tug >= 0 ? 'tug' : full ? 'skill' : 'hit');
    if (!!s.so !== soOn) { soOn = !!s.so; root.classList.toggle('so', soOn); if (soOn) { Sound.play('wb_keng'); buzz([20, 40, 20]); } }
    const f = Math.round((s.tug >= 0 ? s.tug : s.energy) * 100) / 100;
    if (f !== frac) { frac = f; root.style.setProperty('--e', String(f)); }
    if (mode === 'skill') {
      if (s.next !== shown) {
        shown = s.next;
        const sp = gameData.spirits.species[s.next] || {}, E = gameData.spirits.elements[sp.element] || { color: '#ffd23f' };
        face.style.backgroundImage = `url(${pictureUrl(s.next)})`;
        root.style.setProperty('--el', E.color);
      }
      if (was !== 'skill') { restart(b, 'ting'); Sound.play('wb_ting'); buzz(10); }
    }
  }
  /** The catch ring is on: the same button throws the ball (on = true), the ring in the energy's place; off = back to ĐÁNH. */
  function throwing(on) { setMode(on ? 'throw' : 'hit'); root.hidden = false; root.classList.remove('so'); soOn = false; if (on) root.style.setProperty('--e', '1'); }
  function shake() { restart(b, 'no'); }
  /** The pad is the owner's button now (its element goes to the slot through the game's primary()); unmount takes it out of the page. */
  function mount() { mounted = true; }
  function unmount() { mounted = false; root.remove(); }

  const pad = { root, press, set, tick, throwing, shake, mount, unmount, combo: 0, get mounted() { return mounted; }, get mode() { return mode; }, dispose() { unmount(); } };
  return pad;
}
