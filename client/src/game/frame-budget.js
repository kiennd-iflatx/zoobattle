/**
 * Frame budget — a device that cannot keep up draws fewer pixels by itself.
 *
 * Old tablets and phones cannot be told apart from new ones: Safari names every GPU "Apple GPU" and
 * has no navigator.deviceMemory, so a 2015 iPad Pro (A9X) and a new one get the same defaults
 * (touch screens start at 'low', settings.js). What can be measured is the frame time: when the
 * frame 70% of a WINDOW_MS window stays under (frame-budget-rules.js upper) takes more than SLOW_MS (fewer than ~28 a second; a phone in
 * battery saving caps at 30 and stays out of it; a few hitches do not move the middle), the canvas
 * resolution steps down (× STEP) towards 1 pixel per CSS pixel, after SLOW_WINDOWS such windows in a
 * row, never below; the first SETTLE_MS in a new world (models and shaders being built) are not judged.
 * In a crowd the crowd steps come first (frame-budget-rules.js judge / crowdLimits, applied by crowd-lod.js):
 * other players' Linh Thú, then how many are drawn in full, then how soon far ones turn to pictures; only
 * a step that cuts something on this screen is taken, so with few players the resolution steps as it always did.
 * A crowd step comes back after a smooth stretch, then the resolution (dynamic resolution: frames under 20 ms for 6
 * windows; a raise that is slow again within 20 s locks it, no flicker between two sizes); choosing a graphics level in the settings starts again from that level's own ratio
 * (engine.js applies it) and from crowd step 0. Gaps over a second (tab hidden) are left out.
 */
import { getEngine, getWorld } from './state.js';
import { Settings } from './settings.js';
import { devLog } from '../dev-log.js';
import { judge, upper, WINDOW_MS, GAP_MS, SETTLE_MS, UP_WINDOWS, cutAt, HITCH_MS, HITCH_SETTLE_MS, SETTLE_MAX_MS } from './frame-budget-rules.js';
import { crowdRow, setCrowdLevel, crowdLevelNow, crowdSeen } from './crowd-lod.js';

let last = 0, start = 0, times = [], world = null, settle = 0, settleEnd = 0;
const FRESH = () => ({ slow: 0, fast: 0, up: UP_WINDOWS, upAt: 0, rUp: 0, rUpAt: 0, rLock: false });
let st = FRESH();
const fresh = () => { start = 0; times = []; st = FRESH(); setCrowdLevel(0); };
/**
 * Set the pixel ratio and draw at once. three.js sizes the canvas again, which clears the drawing buffer; left for the
 * next frame, Safari composites the empty buffer (a white or bright flash of the whole screen). Drawn here, in the same
 * task, the cleared buffer never reaches the screen.
 */
function setRatio(e, r) {
  e.renderer.setPixelRatio(r);
  try { e.render(); } catch (err) { devLog(`[frame-budget] redraw after resize failed: ${err && err.message}`); }
}
/**
 * The card duel asks for a sharper picture (cards and their text are small): while it is open the pixel ratio is at least
 * `floor` and the budget never steps under it; 0 (the duel closed) gives the previous ratio back. Low keeps its own.
 */
let duelFloor = 0, duelPrev = 0;
export function holdRatio(floor) {
  const e = getEngine();
  if (!e || !e.renderer) { duelFloor = 0; duelPrev = 0; return; }
  if (floor > 0) {
    if (Settings.get('quality') === 'low' || duelFloor) return;
    const cap = Math.min((typeof devicePixelRatio === 'number' && devicePixelRatio) || 1, floor), r = e.renderer.getPixelRatio();
    duelFloor = cap; duelPrev = r;
    if (r < cap - 0.01) setRatio(e, cap);
  } else if (duelFloor) {
    const back = duelPrev; duelFloor = 0; duelPrev = 0;
    if (back > 0 && Math.abs(e.renderer.getPixelRatio() - back) > 0.01) setRatio(e, back);
  }
}
/** A weak device (graphics level Low or Medium: touch screens start at Medium) enters a world at one pixel per CSS pixel; the budget's own step up raises it once frames are steady. */
function startLow() {
  const e = getEngine();
  if (!e || !e.renderer || Settings.get('quality') === 'high') return;
  const r = e.renderer.getPixelRatio();
  if (r > 1.01) { setRatio(e, 1); devLog(`[frame-budget] weak device: start at pixel ratio 1 (was ${r})`); }
}
/** `?budget=0`: no crowd steps nor resolution changes (measuring a fixed setting). */
const OFF = typeof location !== 'undefined' && /[?&]budget=0\b/.test(location.search || '');
/** Called by the main loop (app.js) after each DRAWN frame: callbacks the 60 fps cap skips are not frames. */
export function noteRenderedFrame(now) {
  if (OFF) return;
  if (typeof document !== 'undefined' && document.hidden) { last = 0; return; }
  // A new world (entering the game, another room): its first seconds build models and shaders, not judged
  const w = getWorld();
  // No world yet (booting, start card, entering): shaders compile and the world builds, nothing is judged
  if (!w) { world = null; last = now; times = []; start = 0; return; }
  if (w !== world) { world = w; settle = now + SETTLE_MS; settleEnd = now + SETTLE_MAX_MS; fresh(); startLow(); }
  if (last && now - last < GAP_MS) {
    times.push(now - last);
    // A hitch (shader compile, a wave of spawned models) is still loading: the settle period starts over from it
    if (now - last > HITCH_MS) settle = Math.min(settleEnd, Math.max(settle, now + HITCH_SETTLE_MS));
  }
  last = now;
  if (now < settle) { times = []; return; }
  if (!start) start = now;
  if (now - start < WINDOW_MS) return;
  const mid = times.length >= 5 ? upper(times) : 0;
  start = now; times = [];
  const e = getEngine();
  if (!e || !e.renderer) return;
  // a crowd step first when it cuts something on this screen; else (few players, every step taken) the resolution
  const ratio = e.renderer.getPixelRatio(), crowd = crowdLevelNow();
  const lim = crowdRow();
  const cap = Math.min((typeof devicePixelRatio === 'number' && devicePixelRatio) || 1, (Settings.qualityProfile() || {}).pixelRatio || 1);
  // a step that would cut nothing here (few Linh Thú to drop) is jumped over: the first step on that does cut something is the one taken
  const at = cutAt(lim, crowd, crowdSeen());
  const next = judge(mid, { ...st, ratio, crowd }, at >= 0, now, cap);
  if (next.crowd === crowd + 1 && at > crowd) next.crowd = at + 1;
  if (duelFloor && next.ratio < duelFloor) next.ratio = ratio < duelFloor ? duelFloor : ratio; // (a duel is open: never under its floor)
  const { ratio: _r, crowd: _c, ...keep } = next;
  st = keep;
  if (next.crowd !== crowd) {
    setCrowdLevel(next.crowd);
    devLog(`[frame-budget] ${mid.toFixed(1)} ms/frame → crowd step ${crowd} → ${next.crowd}`);
  }
  if (next.ratio !== ratio) {
    setRatio(e, next.ratio);
    devLog(`[frame-budget] ${mid.toFixed(1)} ms/frame → pixel ratio ${ratio} → ${next.ratio}`);
  }
}
// A new graphics level: judge it from scratch (engine.js has set its ratio again), every crowd step back
Settings.on(key => { if (key === 'quality') fresh(); });
