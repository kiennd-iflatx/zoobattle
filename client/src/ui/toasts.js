/**
 * The notice lines' state (UI.toast): what is on screen, the repeat count, the timers, the queue behind a full stack. The lines are drawn
 * by ui/notices-view.js (a pure view, fed after every change); this file decides which lines exist.
 *
 * createToasts({ view, limits }) -> { toast(msg, ms, raw, opts), toastOff(key) }
 *   view   = { update({ lines: [{ id, icon, text, raw, count, leaving }], limit }) }
 *   limits = () => { max, maxMs, wait } (ui/notice-rules.js toastLimits)
 */
import { hasIcon, iconText } from './icons.js';

const FADE_MS = 300;
// More than `max` at once: the rest wait their turn (the oldest line hurries), instead of pushing
// lines out before anyone read them ("+20 🪙" vanished under three other lines)
const HURRY_MS = 1100;
/** A leading emoji that has a pixel icon goes to the line's icon box. */
const LEAD_EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})️?)\s*/u;

export function createToasts({ view, limits }) {
  const lines = []; // oldest first: { id, icon, parts, raw, count, same, key, timer, leaving, hurried }
  const fading = []; // lines on their way out (the view fades them; they leave after FADE_MS)
  const waiting = [];
  let seq = 0;

  function redraw() {
    view.update({
      lines: [...fading, ...lines].map(l => ({ id: l.id, icon: l.icon, text: l.parts, raw: l.raw, count: l.count, leaving: l.leaving })),
      limit: limits().max,
    });
  }

  function drop(line) {
    const i = lines.indexOf(line);
    if (i < 0) return;
    lines.splice(i, 1);
    clearTimeout(line.timer);
    line.leaving = true;
    fading.push(line);
    redraw();
    // Once faded it leaves the stack; the line that waited comes in then (not before: the stack holds two lines, a fading one would be cut)
    setTimeout(() => {
      fading.splice(fading.indexOf(line), 1);
      redraw();
      if (waiting.length && lines.length < limits().max) { const w = waiting.shift(); toast(w.msg, w.ms, w.raw, w.opts); }
    }, FADE_MS);
  }

  /** Words (a string, or strings and pixel-icon nodes when an emoji in the middle has an icon) and the icon of the line. */
  function fill(line, msg, raw) {
    const lead = LEAD_EMOJI.exec(msg);
    const lone = !!lead && hasIcon(lead[1]);
    const words = lone ? msg.slice(lead[0].length) : msg;
    line.icon = lone ? lead[1] : null;
    const nodes = iconText(words); // (text nodes and pixel icons)
    line.parts = nodes.every(n => n.nodeType === 3) ? words : nodes.map(n => (n.nodeType === 3 ? n.data : n));
    line.raw = raw || '';
  }

  /**
   * Up to `max` lines show at once (the next waits: the oldest goes a little sooner). The same message again does not add
   * a line: the one on screen gets "×2" and stays longer. `opts.key` names a line that a later
   * message with the same key rewrites in place (a counter going up). `raw` follows the words as plain text (what a player wrote).
   * @param {number} [ms] how long it stays before fading
   * @param {string} [raw]
   * @param {{ key?: string }} [opts]
   */
  function toast(msg, ms = 2400, raw = '', opts = {}) {
    const same = msg + '\n' + raw;
    const lim = limits(), max = lim.max;
    ms = Math.min(ms, lim.maxMs);
    let line = lines.find(l => (opts.key && l.key === opts.key) || l.same === same);
    if (!line && lines.length >= max) {
      const w = waiting.find(x => x.same === same || (opts.key && x.opts.key === opts.key));
      if (w) Object.assign(w, { msg, ms, raw, opts });
      else { waiting.push({ same, msg, ms, raw, opts }); while (waiting.length > lim.wait) waiting.shift(); }
      const old = lines[0];
      if (!old.hurried) { old.hurried = true; clearTimeout(old.timer); old.timer = setTimeout(() => drop(old), HURRY_MS); }
      return;
    }
    if (line) {
      line.count = line.same === same ? line.count + 1 : 1;
    } else {
      line = { id: 'n' + (++seq), icon: null, parts: '', raw: '', count: 1, timer: 0, leaving: false };
      lines.push(line);
      while (lines.length > max) drop(lines[0]);
    }
    line.same = same; line.key = opts.key || '';
    fill(line, msg, raw);
    clearTimeout(line.timer);
    line.timer = setTimeout(() => drop(line), ms);
    redraw();
  }

  /** Take the line shown with `opts.key` off at once (its moment is over before its time ran out). */
  function toastOff(key) {
    if (!key) return;
    const line = lines.find(l => l.key === key); if (line) drop(line);
    for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].opts && waiting[i].opts.key === key) waiting.splice(i, 1);
  }

  return { toast, toastOff };
}
