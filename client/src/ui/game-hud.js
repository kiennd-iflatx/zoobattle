/**
 * Compact game mode — the booth games on touch screens and tablets (styles/features/games/compact.css, `COMPACT` below):
 * while the local player is in a round (Games.playing(), body.game-playing) the screen is the game's.
 *
 *   - The game's one main action (Games.primary(): the race's skill, "Hù!" in hide and seek…) is a big
 *     round thumb button at the bottom right, where the social dock was (the dock keeps only a small
 *     Chat button then). Its cooldown fills it back up from the bottom. Up to three smaller ones sit beside
 *     it (Games.extras()); `big: true` makes one thumb-sized. A button whose action is held (a drift, a
 *     long press) gives `down()` / `up()` instead of `run()`: called when the finger goes down and lifts
 *     (or slides off); `count` = a small badge (a level, uses left); `ring: true` = its cooldown is a ring
 *     round the edge (CSS var --ready) instead of the fill, so a label stays readable.
 *   - What the game says now (Games.status(): run / turning / freeze) is a coloured frame round the
 *     screen and its word shown big for a moment when it changes (no pop and no blink with "Giảm
 *     chuyển động"); the game's own one-line bar says it in small text too.
 *   - The pieces the games' own cards share there: `leaveX` (a small ✕ that asks once more before
 *     leaving the round).
 *
 * Names no game: everything comes through the Game Registry (game/games.js).
 */
import { t } from '../i18n.js';
import { Games } from '../game/games.js';
import { app } from '../game/player.js';
import { Settings } from '../game/settings.js';
import { el, confirmTap, setHidden } from './dom.js';
import { button as kitButton } from '../ui2/button.js';
import { setIconText } from './icons.js';
import { DESKTOP } from './screen.js';
import { claimBigWord, releaseBigWord } from './big-word.js';
import { slotKind } from './slot-rules.js';

/** Every screen but a desktop (ui/screen.js; styles: html:not(.scr-desk)): compact game mode. */
export const COMPACT = { get matches() { return !DESKTOP.matches; }, addEventListener: (type, fn) => DESKTOP.addEventListener(type, fn) };
const REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const calm = () => !!Settings.get('reduceMotion') || REDUCED.matches;

/* ── Shared pieces for the games' own cards ───────────────────── */

/**
 * A small ✕ for the corner of a game's bar: the first tap arms it (`armedLabel`, sun yellow), a second one
 * within 3 s runs `onConfirm` (confirmTap). Shown in compact game mode only (compact.css `.gc-x`).
 */
// A game's card is built again at every phase (a new question, the reveal): a ✕ armed on the card before
// stays armed on the new one for the rest of its time, so the second tap is not lost to the rebuild
const ARM_MS = 3000;
const armedAt = new Map(); // armedLabel → when it was armed
export function leaveX(armedLabel, onConfirm, title = t('games.leave')) {
  /* the kit ✕ (a small icon button), never a hand-built glyph; armed = sun yellow with the question as a tip under it (compact.css .gc-x) */
  const b = kitButton({ kind: 'icon', glyph: '\u2715', className: 'ui-x gc-x', label: title }).el;
  b.title = title;
  b.setAttribute('data-armed', armedLabel);
  const done = () => { armedAt.delete(armedLabel); onConfirm(); };
  const left = ARM_MS - (performance.now() - (armedAt.get(armedLabel) ?? -Infinity));
  if (left > 0) {
    // Armed on the card this one replaces: the next tap confirms (a capture listener fires before confirmTap's)
    b.addEventListener('click', (e) => {
      if (!b.classList.contains('pre-armed')) return;
      e.stopImmediatePropagation();
      b.classList.remove('pre-armed', 'armed');
      done();
    }, { capture: true });
  }
  confirmTap(b, { label: '✕', armedLabel, setText: () => {}, onConfirm: done });
  // Remember the arming for a rebuilt card (after confirmTap's own listener has armed or fired)
  b.addEventListener('click', () => { if (b.classList.contains('armed')) armedAt.set(armedLabel, performance.now()); else armedAt.delete(armedLabel); });
  if (left > 0) {
    b.classList.add('armed', 'pre-armed');
    setTimeout(() => { if (b.classList.contains('pre-armed')) b.classList.remove('armed', 'pre-armed'); }, left);
  }
  return b;
}

/** Fold a card again (a new question, a new phase). */
export function fold(card) { card.classList.remove('gc-open'); }

/* ── The thumb button ─────────────────────────────────────────── */
const thumb = el('button', 'gameThumb');
thumb.type = 'button';
thumb.hidden = true;
const thumbFill = el('i', 'gt-fill');
const thumbLabel = el('span', 'gt-label');
const thumbBadge = el('b', 'gx-count');
thumbBadge.hidden = true;
thumb.append(thumbFill, thumbLabel, thumbBadge);
holdable(thumb, () => Games.primary());

/**
 * A button's press: `run()` on a click, or `down()` / `up()` for an action held (pointer down → up, cancel or
 * leaving the button). `get()` = the button's entry now.
 */
function holdable(b, get) {
  let held = null;
  const lift = () => { if (held) { const x = held; held = null; b.classList.remove('held'); if (x.up) x.up(); } };
  b.addEventListener('pointerdown', e => {
    const x = get();
    if (!x || x.disabled || !x.down) return;
    e.preventDefault();
    if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (_) { /* gone already */ }
    held = x; b.classList.add('held');
    x.down();
  });
  b.addEventListener('pointerup', lift);
  b.addEventListener('pointercancel', lift);
  b.addEventListener('lostpointercapture', lift);
  b.addEventListener('click', () => { const x = get(); if (x && !x.disabled && x.run && !x.down) x.run(); b.blur(); });
}

/* ── Up to three smaller buttons beside it (Games.extras(): a dodge, a tool bag…) ── */
const extraBox = el('div', 'gameExtras');
extraBox.hidden = true;
const extraBtns = [0, 1, 2].map(i => {
  const b = el('button', 'gameExtra');
  b.type = 'button';
  const fill = el('i', 'gt-fill'), label = el('span', 'gt-label'), badge = el('b', 'gx-count');
  badge.hidden = true;
  b.append(fill, label, badge);
  holdable(b, () => (Games.extras() || [])[i]);
  extraBox.append(b);
  return { b, fill, label, badge, text: null };
});

/* ── The status frame and its word ────────────────────────────── */
const frame = el('div', 'gameTone');
frame.hidden = true;
frame.setAttribute('aria-hidden', 'true');
const word = el('b', 'gameWord');
word.hidden = true;
word.setAttribute('aria-hidden', 'true'); // the game's own bar says it in words (aria-live there)
document.body.append(frame, word, thumb, extraBox);

const WORD_MS = 950;
let wordTimer = 0;
const hideWord = () => { clearTimeout(wordTimer); word.hidden = true; releaseBigWord('game'); };
function showWord(text, tone) {
  clearTimeout(wordTimer);
  word.textContent = text;
  word.className = `gameWord gw-${tone}${calm() ? ' calm' : ''}`;
  word.hidden = false;
  claimBigWord('game', word, () => { clearTimeout(wordTimer); word.hidden = true; }); // one big word at a time (ui/big-word.js)
  if (!calm()) { word.classList.remove('pop'); void word.offsetWidth; word.classList.add('pop'); }
  wordTimer = setTimeout(hideWord, WORD_MS);
}

let lastLabel = null, lastTone = null, lastWord = null, thumbOn = false, wasPlaying = false, slotEl = null;
function sync() {
  const inGame = app.screen === 'game' && Games.playing(), compact = COMPACT.matches;
  const playing = inGame && compact; // (the compact game mode: the thumb, the side buttons, the frame)
  const slotOn = app.screen === 'game' && Games.owner() !== null; // (an ambient game, Thú Hoang, owns the slot without being "playing")
  // A round starts: windows that would lie over the game fold away (ui/chat-panel.js listens)
  if (playing && !wasPlaying) document.dispatchEvent(new Event('game:compact'));
  wasPlaying = playing;
  // The one action slot: the owner's main action (Games.primary), as the thumb button or as the game's own button ({ el }) kept in the corner
  const main = slotOn ? Games.primary() : null, kind = slotKind(main, compact);
  const want = kind === 'el' ? main.el : null;
  if (want !== slotEl) { if (slotEl) slotEl.remove(); slotEl = want; }
  if (slotEl && slotEl.parentNode !== document.body) document.body.append(slotEl);
  if (slotEl && !slotEl.hasAttribute('data-slot-el')) slotEl.setAttribute('data-slot-el', ''); // (care.css: hidden while a care moment runs)
  const p = kind === 'thumb' ? main : null;
  setHidden(thumb, !p);
  if (!!p !== thumbOn) { thumbOn = !!p; document.body.classList.toggle('game-thumb', thumbOn); }
  if (p) {
    const txt = p.sub ? `${p.label}\n${p.sub}` : p.label;
    if (txt !== lastLabel) {
      lastLabel = txt; delete thumbLabel.dataset.iconText; setIconText(thumbLabel, p.label);
      if (p.sub) thumbLabel.append(el('small', 'gx-sub', p.sub)); // how to use it, small under the word
      thumb.setAttribute('aria-label', thumbLabel.textContent);
    }
    const ready = typeof p.ready === 'number' ? Math.max(0, Math.min(1, p.ready)) : 1;
    thumbFill.style.height = `${Math.round((1 - ready) * 100)}%`;
    thumb.classList.toggle('cooling', ready < 1);
    thumb.classList.toggle('on', !!p.on);
    thumb.disabled = !!p.disabled;
    setHidden(thumbBadge, !p.count); if (p.count) thumbBadge.textContent = String(p.count);
  } else lastLabel = null;
  // The smaller buttons beside it
  const xs = playing ? Games.extras() : null;
  setHidden(extraBox, !xs);
  extraBtns.forEach((e, i) => {
    const x = xs && xs[i];
    setHidden(e.b, !x);
    if (!x) { e.text = null; return; }
    const txt = x.sub ? `${x.label}\n${x.sub}` : x.label;
    if (txt !== e.text) {
      e.text = txt; delete e.label.dataset.iconText; setIconText(e.label, x.label);
      if (x.sub) e.label.append(el('small', 'gx-sub', x.sub)); // a small second line: how to use it ("giữ: lướt")
      e.b.setAttribute('aria-label', e.label.textContent);
    }
    const ready = typeof x.ready === 'number' ? Math.max(0, Math.min(1, x.ready)) : 1;
    e.fill.style.setProperty('--cool', x.ring ? '0%' : `${Math.round((1 - ready) * 100)}%`);
    e.b.classList.toggle('ring', !!x.ring); // `ring: true` = the cooldown drawn as a ring round the edge (--ready), the label left clear
    if (x.ring) e.b.style.setProperty('--ready', ready.toFixed(3));
    e.b.classList.toggle('cooling', ready < 1);
    e.b.classList.toggle('on', !!x.on);
    e.b.classList.toggle('big', !!x.big);
    e.b.disabled = !!x.disabled;
    e.badge.hidden = !x.count; if (x.count) e.badge.textContent = String(x.count);
  });
  // The frame and the word
  const s = playing ? Games.status() : null;
  const tone = s && s.tone ? s.tone : null;
  frame.hidden = !tone;
  if (tone !== lastTone) {
    lastTone = tone;
    frame.className = 'gameTone' + (tone ? ` gt-${tone}${calm() ? ' calm' : ''}` : '');
  }
  const w = tone && s.word ? s.word : null;
  if (w !== lastWord) { lastWord = w; if (w) showWord(w, tone); }
  if (!playing && !word.hidden) hideWord();
}
setInterval(sync, 100);
