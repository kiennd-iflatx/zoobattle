/**
 * The turn's time as a line round a portrait's frame: full when the time starts, shorter clockwise as it runs out
 * (green, then yellow at half, red in the last third); the last seconds it blinks, the face trembles and a soft tick
 * sounds. One SVG path animated by the browser (stroke-dashoffset): no per-frame code, no layout.
 */
import { Settings } from '../settings.js';
import { snd } from './sounds.js';

const NS = 'http://www.w3.org/2000/svg';
const HURRY_MS = 5000;
const GREEN = '#5fd04a', YELLOW = '#ffd23f', RED = '#f0483a';

export class Ring {
  /** @param {HTMLElement} photo the portrait box; @param {HTMLElement} plate the plate (gets `.hurry`) */
  constructor(photo, plate, face) {
    this.plate = plate; this.face = face;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'du-ring');
    svg.setAttribute('viewBox', '0 0 66 66');
    svg.setAttribute('aria-hidden', 'true');
    this.path = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({ x: 1, y: 1, width: 64, height: 64, rx: 9 })) this.path.setAttribute(k, v);
    this.len = 240.2;   // the rect's outline (px of the 66 box): a dash and a gap of this length make the line
    this.path.style.strokeDasharray = `${this.len} ${this.len}`;
    svg.append(this.path);
    photo.append(svg);
    this.svg = svg;
    this.anim = null;
    this.timers = [];
    this.sync = () => { if (!document.hidden && this.anim) this.anim.currentTime = performance.now() - this.t0; };
  }
  /** Runs from `from` (of the turn; over 1: stands full for the surplus first) to nothing in `ms`; `tick`: the last seconds make a sound. */
  run(from, ms, tick) {
    this.stop();
    if (!(ms > 0) || !(from > 0)) return;
    const delay = from > 1 ? ms * (from - 1) / from : 0, f = Math.min(1, from), at = x => Math.min(1, Math.max(0, (f - x) / f));
    this.t0 = performance.now();
    this.anim = this.path.animate([
      { strokeDashoffset: 0, stroke: GREEN, offset: 0 },
      { stroke: GREEN, offset: at(0.5) },
      { stroke: YELLOW, offset: at(0.5) },
      { stroke: YELLOW, offset: at(1 / 3) },
      { stroke: RED, offset: at(1 / 3) },
      { strokeDashoffset: -this.len, stroke: RED, offset: 1 },
    ], { duration: ms - delay, delay, fill: 'both', easing: 'linear' });
    this.svg.classList.add('on');
    document.addEventListener('visibilitychange', this.sync);
    const late = ms - HURRY_MS;
    this.timers.push(setTimeout(() => this.hurry(tick), Math.max(0, late)));
  }
  hurry(tick) {
    this.plate.classList.add('hurry');
    const shake = !Settings.get('reduceMotion');
    if (shake) this.shaking = this.face.animate([0, -1, 1, -1, 1, 0].map(x => ({ transform: `translate(${x * 1.5}px, ${x * 0.5}px)` })), { duration: 260, iterations: Infinity });
    if (tick) { const beat = () => snd('duel_tick'); beat(); this.timers.push(setInterval(beat, 1000)); }
  }
  /** Freezes where it is (a show plays); `run` starts it again. */
  hold() { if (this.anim) this.anim.pause(); this.quiet(); }
  quiet() {
    for (const t of this.timers) { clearTimeout(t); clearInterval(t); }
    this.timers = [];
    this.plate.classList.remove('hurry');
    if (this.shaking) { this.shaking.cancel(); this.shaking = null; }
  }
  stop() {
    this.quiet();
    document.removeEventListener('visibilitychange', this.sync);
    if (this.anim) { this.anim.cancel(); this.anim = null; }
    this.svg.classList.remove('on');
  }
}
