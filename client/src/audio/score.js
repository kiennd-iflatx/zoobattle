/**
 * A layered score in the one toy-synth voice (Sound.voice), for a scene that has its own music: the duel's three acts.
 * Layers (pad, lead, drums, pulse, heart) fade in and out by act; the bpm follows the act. It schedules a short way ahead
 * like the zone tune (sound.js), plays on the music bus (the music slider and the mute apply) and lets the zone tune rest.
 */
import { Sound } from './sound.js';

const { tone, noise } = Sound.voice;
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const ROOT = 60, SCALE = [0, 2, 4, 7, 9], PROG = [0, 9, 5, 7];
const LAYERS = ['pad', 'lead', 'drums', 'pulse', 'heart'];
const AHEAD = 0.4, EVERY = 100;

let S = null;

/** One eighth note of the score at audio time `t` (pure of state but the walk of the lead). */
function step(s, t, i) {
  const beat = 30 / s.bpm, bar = Math.floor(i / 8) % PROG.length, k = i % 8, root = ROOT + PROG[bar], g = s.g, at = t - Sound.clock(), v = s.act;
  const dest = Sound.musicDest();
  if (!dest) return;
  if (k === 0 && g.pad > 0.02) {
    tone(dest, { freq: midi(root - 24), at, dur: beat * 7, vol: 0.12 * g.pad, attack: 0.05 });
    tone(dest, { type: 'triangle', freq: midi(root - 12), at, dur: beat * 8, vol: 0.045 * g.pad, attack: 0.3 });
    tone(dest, { type: 'triangle', freq: midi(root - 5), at, dur: beat * 8, vol: 0.035 * g.pad, attack: 0.3, detune: 6 });
  }
  if (g.lead > 0.02) {
    const dense = v === 1 ? 0.55 : v === 2 ? 0.7 : 0.9;
    if (((i * 2654435761) >>> 0) / 4294967296 < dense) {
      s.degree = Math.max(0, Math.min(SCALE.length * 2 - 1, s.degree + (((i * 40503) >>> 3) % 5) - 2));
      const note = ROOT + SCALE[s.degree % SCALE.length] + Math.floor(s.degree / SCALE.length) * 12 + (v === 3 ? 12 : 0);
      tone(dest, { type: v === 3 ? 'square' : 'triangle', freq: midi(note), at, dur: beat * (v === 3 ? 0.9 : 1.5), vol: (v === 3 ? 0.03 : 0.08) * g.lead, attack: 0.01 });
    }
  }
  if (g.drums > 0.02) {
    if (k === 0 || k === 4) tone(dest, { freq: 130, to: 46, at, dur: 0.22, vol: 0.2 * g.drums });
    if (k % 2 === 1) noise(dest, { at, dur: 0.04, vol: 0.05 * g.drums, type: 'highpass', freq: 6000 });
    if (v === 3 && (k === 2 || k === 6)) noise(dest, { at, dur: 0.1, vol: 0.09 * g.drums, type: 'bandpass', freq: 1800, q: 0.8 });
  }
  if (g.pulse > 0.02) tone(dest, { type: 'sawtooth', freq: midi(root - 24 + (k % 4 === 3 ? 7 : 0)), at, dur: beat * 0.8, vol: 0.05 * g.pulse, attack: 0.01 });
  if (g.heart > 0.02 && k % 4 === 0) {
    const vol = (s.heartVol || 0.05) * g.heart;
    tone(dest, { freq: 62, to: 40, at, dur: 0.14, vol, attack: 0.01 });
    tone(dest, { freq: 54, to: 38, at: at + 0.2, dur: 0.16, vol: vol * 0.8, attack: 0.01 });
  }
}

function tick() {
  const s = S;
  if (!s) return;
  const now = Sound.clock();
  if (!now) return;
  if (!s.nextAt || s.nextAt < now) s.nextAt = now + 0.1;
  const dt = EVERY / 1000;
  for (const l of LAYERS) { const to = s.want.has(l) ? 1 : 0, rate = dt / Math.max(0.1, s.fadeS); s.g[l] += Math.sign(to - s.g[l]) * Math.min(Math.abs(to - s.g[l]), rate); }
  while (s.nextAt < now + AHEAD) { step(s, s.nextAt, s.i++); s.nextAt += 30 / s.bpm; }
}

export const Score = {
  /** Start (or change) the score: act 1..3 with its bpm and layers (`spec.acts[act]`), layers fading over `spec.fadeS`. */
  play(act, spec) {
    const A = spec.acts[act];
    if (!A) return;
    if (!S) {
      if (!Sound.musicDest()) return;
      S = { g: Object.fromEntries(LAYERS.map(l => [l, 0])), want: new Set(), i: 0, nextAt: 0, degree: 2, bpm: A.bpm, act, fadeS: spec.fadeS, heartVol: spec.heart.base, timer: setInterval(tick, EVERY) };
      Sound.hushZone(true);
    }
    S.act = act; S.bpm = A.bpm; S.fadeS = spec.fadeS; S.want = new Set(A.layers); S.heartVol = spec.heart.base;
  },
  /** The heartbeat louder (`loud`) or as the act has it. */
  heart(spec, loud) { if (S) S.heartVol = loud ? spec.heart.loud : spec.heart.base; },
  get on() { return !!S; },
  /** The layers fade out, then it ends (a new `play` meanwhile keeps it). */
  stop(fadeMs = 1200) {
    const s = S;
    if (!s) return;
    s.want = new Set(); s.fadeS = fadeMs / 1000;
    setTimeout(() => { if (S !== s || s.want.size) return; clearInterval(s.timer); S = null; Sound.hushZone(false); }, fadeMs + 300);
  },
};
