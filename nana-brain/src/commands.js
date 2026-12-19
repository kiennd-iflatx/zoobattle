// Permissions outside the agent: every command the mind proposes is checked here against
// the allowed list and limits. Invalid ones are dropped with a reason.
import { clip } from './util.js';

export const MIND_OPS = ['say', 'act', 'goto', 'face', 'activity', 'music', 'wish', 'note', 'project'];
export const TAB_OPS = ['say', 'act', 'goto', 'face', 'activity', 'music'];
const SPOT_RE = /^[A-Za-z0-9_\-:.]{1,40}$/;
const ACT_RE = /^[a-z0-9_]{2,40}$/;

// ctx: { cfg, safety, tracks }. Returns { ok:[...], dropped:[{cmd, why}] }.
export function validateCommands(list, ctx) {
  const { cfg, safety, tracks = [] } = ctx;
  const L = cfg.limits;
  const ok = [];
  const dropped = [];
  if (!Array.isArray(list)) return { ok, dropped: [{ cmd: list, why: 'not a list' }] };
  let says = 0;
  for (const raw of list.slice(0, 20)) {
    const why = (w) => dropped.push({ cmd: raw, why: w });
    if (!raw || typeof raw !== 'object' || !MIND_OPS.includes(raw.op)) { why('unknown op'); continue; }
    if (ok.length >= L.maxCmdsPerCall) { why('too many commands'); continue; }
    const c = { op: raw.op };
    switch (raw.op) {
      case 'say': {
        if (typeof raw.text !== 'string' || !raw.text.trim()) { why('empty say'); continue; }
        if (says >= 2) { why('too many says'); continue; }
        c.text = clip(raw.text, L.sayMaxChars);
        if (!safety.sayIsSafe(c.text)) { why('unsafe say'); continue; }
        says += 1;
        break;
      }
      case 'act': {
        const name = String(raw.name || '');
        const allowed = cfg.acts.includes(name) || (cfg.actPrefixes.some((p) => name.startsWith(p)) && ACT_RE.test(name));
        if (!allowed) { why(`act not allowed: ${name}`); continue; }
        c.name = name;
        const sec = Number.isFinite(raw.sec) ? raw.sec : L.actSecDefault;
        c.sec = Math.max(L.actSecMin, Math.min(L.actSecMax, Math.round(sec)));
        break;
      }
      case 'goto': {
        const spot = String(raw.spot || raw.name || '');
        if (!SPOT_RE.test(spot)) { why('bad spot'); continue; }
        if (cfg.spots.length && !cfg.spots.includes(spot) && !(ctx.seenSpots || new Set()).has(spot)) { why('unknown spot'); continue; }
        c.spot = spot;
        break;
      }
      case 'face': {
        if (!cfg.faces.includes(raw.name)) { why('bad face'); continue; }
        c.name = raw.name;
        if (Number.isFinite(raw.sec)) c.sec = Math.max(1, Math.min(120, Math.round(raw.sec)));
        break;
      }
      case 'activity': {
        if (typeof raw.text !== 'string' || !raw.text.trim()) { why('empty activity'); continue; }
        c.text = clip(raw.text, L.activityMaxChars);
        if (!safety.sayIsSafe(c.text)) { why('unsafe activity'); continue; }
        break;
      }
      case 'music': {
        const name = String(raw.name || '');
        if (name === 'stop') { c.name = 'stop'; break; }
        if (name === 'auto') { c.name = 'auto'; break; }
        if (!tracks.some((t) => t.file === name)) { why('unknown track'); continue; }
        c.name = name;
        break;
      }
      case 'wish': {
        if (typeof raw.text !== 'string' || !raw.text.trim()) { why('empty wish'); continue; }
        c.text = clip(raw.text, L.noteMaxChars);
        if (!safety.factIsSafe(c.text)) { why('unsafe wish'); continue; }
        break;
      }
      case 'note': {
        if (typeof raw.text !== 'string' || !raw.text.trim()) { why('empty note'); continue; }
        c.name = clip(raw.name || 'home', 40);
        c.text = clip(raw.text, L.noteMaxChars);
        if (!safety.factIsSafe(c.text) || !safety.factIsSafe(c.name)) { why('unsafe note'); continue; }
        break;
      }
      case 'project': {
        if (typeof raw.text !== 'string' || !raw.text.trim()) { why('empty project'); continue; }
        c.name = clip(raw.name || '', 60);
        c.text = clip(raw.text, L.noteMaxChars);
        if (!safety.factIsSafe(c.text)) { why('unsafe project'); continue; }
        break;
      }
      default: why('unknown op'); continue;
    }
    ok.push(c);
  }
  return { ok, dropped };
}

// Outbox rate limits for "say": min gap, per-minute cap, and a quiet start.
export class SayLimiter {
  constructor(limits) {
    this.L = limits;
    this.times = [];
    this.startAt = null;
  }

  start(now) { this.startAt = now; this.times = []; }

  // 'ok' (sent now), 'wait' (min gap not reached yet, try again soon) or 'drop'.
  // The quiet start only holds back unprompted lines; replies to chat still go.
  allow(now, { reply = false } = {}) {
    const L = this.L;
    this.times = this.times.filter((t) => now - t < 60e3);
    if (!reply && this.startAt != null && now - this.startAt < L.startQuietSec * 1000) {
      const inQuiet = this.times.filter((t) => t >= this.startAt).length;
      if (inQuiet >= L.startQuietSays) return 'drop';
    }
    if (this.times.length >= L.sayPerMin) return 'drop';
    const last = this.times[this.times.length - 1];
    if (last != null && now - last < L.sayMinGapSec * 1000) return 'wait';
    this.times.push(now);
    return 'ok';
  }
}
