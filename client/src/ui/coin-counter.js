/**
 * The HUD coin counter: every place that shows my purse (the profile chip, the Hub header, the folded tab bar)
 * shows one rolled value through here, written by big-number formatBig ("1,25M").
 *
 * The counter rolls up instead of jumping, and coins that fly in (game/coin-juice.js) push it up as they land:
 *   CoinCounter.set(coins)      the profile's purse (profile-chip.js and hub.js call it on every PROFILE_UPDATE)
 *   CoinCounter.claim(amount)   a burst is on its way with this much: the counter holds it back until
 *     → { land(part, k), done() }  each coin lands (a tick a step higher, a bump) and the rest at done();
 *                               { holdMs } holds it longer (a box: from the server's answer to the card);
 *                               { quiet: true } = the caller plays its own sound per coin (the pen's Gom Xèng)
 *   CoinCounter.point()         where the coins fly to on screen ({ x, y }), showing the phone pill if needed
 *   CoinCounter.sparkle()       pixel stars round the counter (an XL burst)
 * A rise with no burst (a sale, a refund) rolls by itself after GRACE_MS, the time a REWARD may take to follow
 * its PROFILE_UPDATE. Spending shows at once. The HUD card (ui/hud-glue.js) binds its coin number here;
 * the pill is only for coins that land while no counter is on screen.
 */
import { onFrame } from '../game/frame-hooks.js';
import { el } from './dom.js';
import { setIcon } from './icons.js';
import { formatBig } from './big-number.js';
import { Sound } from '../audio/sound.js';
import { Profile } from '../game/profile-state.js';
import { rollToward, tickOf } from '../game/coin-juice-rules.js';

const GRACE_MS = 220;       // a rise waits this long for the burst that may claim it
const CLAIM_MAX_MS = 3500;  // a claim that never landed lets go after this
const PILL_HOLD_MS = 1400;  // the phone pill stays this long after the last move
const TICKS_PER_SEC = 18;   // coin ticks at most this often

const bound = [];           // elements that show the purse
const textOnly = new WeakSet(); // bound elements that only take the number (their coin picture is drawn beside them)
let actual = null, shown = null, holdUntil = 0, lastText = '';
const claims = new Set();   // { left, until }
let raf = null, lastT = 0, lastTick = 0, pillUntil = 0, sparkleUntil = 0;

const pill = el('div', 'coinHud');
pill.hidden = true;
const pillCoins = el('span', 'ph-coins');
pill.append(pillCoins);
document.body.append(pill);
bound.push(pillCoins);

// The pill stands in only while coins move and no counter shows (the chip hidden): under the chip, below any HUD layer
const LAYER_IDS = ['layersTop', 'layersHeader', 'layersNews'];
window.addEventListener('resize', () => { if (!pill.hidden) placePill(); });

const pending = () => { let n = 0; for (const c of claims) n += c.left; return n; };

function render() {
  if (shown === null) return;
  const text = formatBig(Math.round(shown));
  if (text === lastText) return;
  lastText = text;
  for (const e of bound) paint(e, text);
}

function paint(e, text) {
  if (!textOnly.has(e)) setIcon(e, '🪙', text);
  else if (e.textContent !== text) e.textContent = text;
}

function visible(e) { return !!(e && e.isConnected && e.offsetParent !== null && e.getClientRects().length); }

/** The counter on screen to fly to: the last bound one showing (the Hub header over the chip when the Hub is open), never the pill. */
function onScreen() { for (let i = bound.length - 1; i >= 0; i--) if (bound[i] !== pillCoins && visible(bound[i])) return bound[i]; return null; }

/** The visible HUD layers' boxes (banners, cards, a game's bar, news lines) the pill must not cover. */
function layerBoxes() {
  const out = [];
  for (const id of LAYER_IDS) {
    const root = document.getElementById(id);
    if (!root) continue;
    for (const e of root.children) if (!e.hidden && e.getClientRects().length) { const b = e.getBoundingClientRect(); if (b.width && b.height) out.push(b); }
  }
  return out;
}
/** Under the top buttons, right-aligned with them; pushed below any layer in the way, never over it. */
function placePill() {
  const bar = document.querySelector('[data-ui="hud-row"]');
  const r = bar && bar.getBoundingClientRect();
  const right = r && r.width ? Math.max(8, Math.round(window.innerWidth - r.right)) : 12;
  let top = r && r.width ? Math.round(r.bottom + 10) : 64;
  const w = pill.offsetWidth || 90, h = pill.offsetHeight || 30;
  const x1 = window.innerWidth - right - w, x2 = window.innerWidth - right;
  const boxes = layerBoxes();
  for (let moved = true, n = 0; moved && n < 8; n++) {
    moved = false;
    for (const b of boxes) if (b.right > x1 && b.left < x2 && b.bottom > top && b.top < top + h) { top = Math.round(b.bottom + 6); moved = true; }
  }
  pill.style.top = `${top}px`;
  pill.style.right = `${right}px`;
}

function frame(_dt, t) {
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  const now = performance.now();
  for (const c of claims) if (now > c.until) claims.delete(c);
  if (actual !== null) {
    const target = actual - pending();
    if (shown === null) shown = target;
    else if (actual < shown) shown = Math.max(0, target); // spent: at once
    else if (target > shown && now >= holdUntil) shown = rollToward(shown, target, dt);
  }
  render();
  const moving = actual !== null && (Math.round(shown) !== actual || claims.size > 0);
  if (moving) pillUntil = now + PILL_HOLD_MS;
  const usePill = !onScreen() && now < pillUntil;
  if (usePill && pill.hidden) { placePill(); pill.hidden = false; }
  else if (!usePill && !pill.hidden) pill.hidden = true;
  if (!moving && pill.hidden) { lastT = 0; raf(); raf = null; }
}

function wake() { if (!raf) raf = onFrame('coinCounter', frame); }

function bump(e, cls = 'cc-bump') {
  if (!e) return;
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}

export const CoinCounter = {
  /** Show the purse in `e` too (it is written by this module from now on). */
  bind(e) { if (e && !bound.includes(e)) { bound.push(e); if (shown !== null) setIcon(e, '🪙', formatBig(Math.round(shown))); } },

  /** Like bind, but `e` takes the number only (the HUD card draws its own coin picture beside it). */
  bindText(e) { if (e && !bound.includes(e)) { textOnly.add(e); bound.push(e); if (shown !== null) paint(e, formatBig(Math.round(shown))); } },

  /** The profile's coins. The first value shows at once; a rise rolls (after the grace), a fall shows at once. */
  set(coins) {
    const v = Math.max(0, Math.floor(Number(coins) || 0));
    if (actual === null || shown === null) { actual = v; shown = v; lastText = ''; render(); return; }
    if (v > actual && claims.size === 0) holdUntil = performance.now() + GRACE_MS;
    actual = v;
    wake();
  },

  /** A burst of `amount` coins is on its way: hold it back and let it land coin by coin. */
  claim(amount, { holdMs = CLAIM_MAX_MS, quiet = false } = {}) {
    const a = Math.max(0, Math.floor(Number(amount) || 0));
    const c = { left: a, until: performance.now() + holdMs, landed: 0 };
    if (a > 0) claims.add(c);
    pillUntil = performance.now() + PILL_HOLD_MS;
    wake();
    return {
      /** One coin of `part` landed; k = its note (0 = the first of the burst). */
      land(part, k = c.landed) {
        const p = Math.min(c.left, Math.max(0, Math.floor(part) || 0));
        c.left -= p; c.landed++;
        holdUntil = 0;
        bump(onScreen() || pillCoins);
        const now = performance.now();
        if (!quiet && now - lastTick >= 1000 / TICKS_PER_SEC) { lastTick = now; Sound.play('coin_tick', { k: tickOf(k) }); }
        if (c.left <= 0) claims.delete(c);
        wake();
      },
      /** The burst is over: whatever did not land counts now. */
      done() { c.left = 0; claims.delete(c); holdUntil = 0; wake(); },
    };
  },

  /** Where flying coins go on screen (the counter's middle). Shows the phone pill when the chip has no coins. */
  point() {
    let e = onScreen();
    if (!e) {
      pillUntil = performance.now() + PILL_HOLD_MS;
      if (pill.hidden) { placePill(); pill.hidden = false; }
      wake();
      e = pillCoins;
    }
    const r = e.getBoundingClientRect();
    const icon = e.querySelector('.pix') || (textOnly.has(e) && e.parentNode && e.parentNode.querySelector('.pix'));
    const ir = icon ? icon.getBoundingClientRect() : r;
    return { x: ir.left + ir.width / 2, y: ir.top + ir.height / 2 };
  },

  /** A few pixel stars round the counter (an XL burst); and a bigger bump. */
  sparkle() {
    const now = performance.now();
    if (now < sparkleUntil) return; // a flood of big rewards sparkles once, not once each
    sparkleUntil = now + 600;
    const e = onScreen() || pillCoins;
    const r = e.getBoundingClientRect();
    bump(e, 'cc-big');
    for (let i = 0; i < 8; i++) {
      const s = el('i', 'ccStar');
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      s.style.left = `${r.left + r.width / 2}px`;
      s.style.top = `${r.top + r.height / 2}px`;
      s.style.setProperty('--sx', `${Math.cos(a) * (26 + Math.random() * 14)}px`);
      s.style.setProperty('--sy', `${Math.sin(a) * (18 + Math.random() * 10)}px`);
      s.style.animationDelay = `${i * 25}ms`;
      document.body.append(s);
      setTimeout(() => s.remove(), 900);
    }
  },

  /** Show `v` for now (the "Tiền mới!" card starts from the old purse); it rolls on from there. */
  startFrom(v) {
    shown = Math.max(0, Math.floor(Number(v) || 0));
    lastText = '';
    render();
    pillUntil = performance.now() + PILL_HOLD_MS;
    wake();
  },

  /** What the counter shows now (tests, the new-money card). */
  shown() { return shown === null ? null : Math.round(shown); },

  /** Leaving the room: claims in flight count at once. */
  reset() { claims.clear(); holdUntil = 0; wake(); },
};

Profile.on(() => { if (Profile.state) CoinCounter.set(Profile.state.coins); });
