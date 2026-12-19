/**
 * Gom Xèng, the show of emptying the Rương Xu (presentation only: the server pays at once, nothing here waits for the show).
 *   GomXu.begin(button)   the collect button was pressed: it squashes, stays grey until the show is over, its place is kept
 *   GomXu.paid(coins)     the server's pay came (MSG.REWARD): the chest bursts, the coins fountain out and fly one after another into the
 *                         HUD coin counter (ui/coin-counter.js holds the amount back and counts it up as each lands), "+N" counts up beside it
 *   GomXu.settle(coins)   the pen's answer: plays the show if no reward was heard, and lets go of a refused press
 *   GomXu.busy()          the button stays grey while true;  GomXu.cancel()  leaving the room: everything goes, held coins count at once
 * Coins are pooled DOM pixel coins on one fixed layer (taken off the page when the show is over); the chest's part (lid, squash, puff, sparks) is
 * pen-extras.js burst. Graphics: gom-rules.js showOf (Thấp: a few coins, no sparkle; reduced motion: one coin straight in, no arc).
 */
import './gom-xu.css';
import { onFrame } from '../frame-hooks.js';
import { Network } from '../../network.js';
import { Sound } from '../../audio/sound.js';
import { CoinCounter } from '../../ui/coin-counter.js';
import { pixelIcon, setIconText } from '../../ui/icons.js';
import { formatGain } from '../../ui/big-number.js';
import { Settings } from '../settings.js';
import { fxTune } from '../spirit-fx/burst.js';
import { jiggle, penJarScreen } from './pen-world.js';
import { showOf, noteOf, buzzOf, coinPos, LAUNCH_SEC } from './gom-rules.js';
import { uiRef } from '../../ui2/ref.js';

const HOLD_MS = 2500; // a press nobody answered lets go after this
let jarWas = 0, drain = null, pressedAt = 0, placeRect = null, run = null, off = null, layer = null, gainEl = null;
const pool = []; // coin elements not in use (kept off the page)

const calm = () => !!Settings.get('reduceMotion');
const buzz = p => { try { if (p && navigator.vibrate) navigator.vibrate(p); } catch (_) { /* no haptics here */ } };

function coinEl() {
  const e = pool.pop() || (() => { const i = document.createElement('i'); i.className = 'gomCoin'; i.append(pixelIcon('coin') || document.createElement('span')); return i; })();
  return e;
}
function ensureLayer() {
  if (!layer) { layer = document.createElement('div'); layer.className = 'gomLayer'; }
  if (!layer.isConnected) document.body.append(layer);
  return layer;
}

/** Where the coins spring from: the pressed button while the panel is open, else the chest when it shows, else the button, else the lower middle. */
function originOf() {
  const pan = uiRef('pen'), pr = pan && pan.getBoundingClientRect(), open = !!(pr && pr.width > 0 && pan.getClientRects().length); // (the pen's panel is on screen)
  if (placeRect && placeRect.width && open) return { x: placeRect.left + placeRect.width / 2, y: placeRect.top + placeRect.height / 2 }; // (the panel is open: the chest is behind it, the coins leave the button)
  const at = penJarScreen();
  const under = at && open && at.x > pr.left && at.x < pr.right && at.y > pr.top && at.y < pr.bottom;
  if (at && !under) return at;
  if (placeRect && placeRect.width) return { x: placeRect.left + placeRect.width / 2, y: placeRect.top + placeRect.height / 2 };
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
}

function finish() {
  if (!run) return;
  const r = run; run = null;
  if (off) { off(); off = null; }
  r.handle.done(); drain = null; if (GomXu.onChange) GomXu.onChange();
  for (const c of r.coins) { c.el.remove(); pool.push(c.el); }
  if (r.gainTimer) clearTimeout(r.gainTimer);
  if (gainEl) { gainEl.remove(); gainEl = null; }
  if (layer && layer.isConnected) layer.remove();
}

function gainPop(total, to) {
  if (!gainEl) { gainEl = document.createElement('b'); gainEl.className = 'gomGain'; ensureLayer().append(gainEl); }
  gainEl.style.left = `${Math.round(Math.min(window.innerWidth - 90, to.x + 58))}px`; // (beside the counter, level with it: nothing of the panel under it)
  gainEl.style.top = `${Math.round(to.y - 13)}px`;
  setIconText(gainEl, `${formatGain(total)} 🪙`);
  gainEl.classList.remove('hit'); void gainEl.offsetWidth; gainEl.classList.add('hit');
}

function play(amount) {
  const a = Math.max(0, Math.floor(Number(amount) || 0));
  if (!a) return;
  if (run) finish();
  const tune = fxTune(), isCalm = calm(), show = showOf(a, tune.quality, isCalm);
  const from = originOf(), to = CoinCounter.point(), L = ensureLayer();
  const handle = CoinCounter.claim(a, { holdMs: 4000, quiet: true });
  jiggle(isCalm ? 0 : show.size);
  Sound.play('gom_open');
  buzz(buzzOf(show.size, isCalm));
  const n = show.count, scale = Math.min(1, Math.max(0.55, Math.min(window.innerWidth, window.innerHeight) / 700));
  const coins = [];
  drain = jarWas; // (the panel's jar drains as the coins land)
  const share = (i) => { const base = Math.floor(a / n); return base + (i < a - base * n ? 1 : 0); };
  for (let i = 0; i < n; i++) {
    const el = coinEl(); el.style.opacity = '0'; L.append(el);
    const spread = (i / Math.max(1, n - 1) - 0.5) * 2; // -1..1: the fan of the fountain, jittered
    coins.push({
      el, i, landed: false,
      arc: isCalm ? { dx: 0, h: 0, bend: 0 } : { dx: (spread * 120 + (Math.random() - 0.5) * 50) * scale, h: (70 + Math.random() * 90 + show.size * 14) * scale, bend: (i % 2 ? 1 : -1) * (0.3 + Math.random() * 0.7) },
      start: isCalm ? 0 : i * 0.012, leave: isCalm ? 0 : LAUNCH_SEC + i * show.stagger,
    });
  }
  let t = 0, got = 0, last = 0;
  run = { handle, coins, a, gainTimer: null };
  const r = run;
  off = onFrame('linhPenGom', dt => {
    if (run !== r) return;
    t += Math.min(dt, 0.05);
    let live = 0;
    for (const c of coins) {
      if (c.landed) continue;
      const u = t - c.start;
      if (u < 0) { live++; continue; }
      const p = coinPos(from, to, c.arc, isCalm ? LAUNCH_SEC + u : u, isCalm ? LAUNCH_SEC : c.leave, isCalm ? 0.45 : show.flySec);
      if (p.done) {
        c.landed = true; c.el.style.opacity = '0';
        const k = noteOf(c.i, n), part = share(c.i);
        handle.land(part, c.i); got += part; last = t;
        drain = Math.max(0, jarWas * (1 - got / a)); if (GomXu.onChange) GomXu.onChange();
        Sound.play(c.i === n - 1 ? 'gom_chaching' : 'gom_clink', c.i === n - 1 ? { big: show.size >= 2 } : { k });
        gainPop(got, to);
        if (c.i === n - 1 && show.sparkle) CoinCounter.sparkle();
        continue;
      }
      live++;
      const w = Math.max(0.15, Math.abs(Math.cos(p.spin)));
      c.el.style.opacity = '1';
      c.el.style.transform = `translate3d(${(Math.min(window.innerWidth - 24, Math.max(2, p.x - 13))).toFixed(1)}px,${(p.y - 13).toFixed(1)}px,0) scale(${w.toFixed(2)},1)`;
    }
    if (!live) { r.gainTimer = setTimeout(() => { if (run === r) finish(); }, 950); off(); off = null; }
  });
}

export const GomXu = {
  begin(btn, jar = 0) {
    pressedAt = performance.now(); jarWas = Math.max(0, jar);
    placeRect = btn && btn.getBoundingClientRect ? btn.getBoundingClientRect() : null;
  },
  paid(coins) { if (this.pending()) { pressedAt = 0; play(coins); } },
  settle(delta) { if (this.pending() && delta > 0) { pressedAt = 0; play(delta); } else pressedAt = 0; },
  release() { pressedAt = 0; },
  pending() { return pressedAt > 0 && performance.now() - pressedAt < HOLD_MS; },
  /** What the panel's jar shows while the show plays (it drains to 0 as the coins land), or null. */
  jarShown() { return drain; },
  onChange: null,
  busy() { return this.pending() || !!run; },
  cancel() { pressedAt = 0; finish(); },
};

Network.on('onReward', r => { if (r && r.coins > 0) GomXu.paid(r.coins); });
