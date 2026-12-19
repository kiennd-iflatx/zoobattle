/**
 * The battle's sounds, made in code on the game's own synth (audio/sound.js: Sound.define + Sound.voice), so nothing is
 * downloaded: one sound per blow, the "bộp" of a drop that climbs while drops keep coming, the "toẹt" of paint, the
 * brawl's thumps; a noise bed of the crowd that swells with the fighting; and a little march whose tempo and layers
 * climb with the paint and the clock.
 */
import { Sound } from '../audio/sound.js';

const { tone, noise } = Sound.voice;
const semi = n => Math.pow(2, n / 12);

const DEFS = {
  // a drop: a soft thump and a "bộp" that rises with each drop in a quick run (arg.n)
  bt_drop: (d, a = {}) => { const k = semi(Math.min(14, a.n | 0)); tone(d, { freq: 160 * k, to: 70, dur: 0.12, vol: 0.22, type: 'sine' }); tone(d, { freq: 520 * k, to: 300 * k, dur: 0.07, vol: 0.1, type: 'triangle', at: 0.01 }); noise(d, { dur: 0.08, vol: 0.08, type: 'lowpass', freq: 900 }); },
  bt_bite: (d, a = {}) => { const k = semi(((a.n | 0) % 3) * 3); noise(d, { dur: 0.05, vol: 0.18, type: 'bandpass', freq: 2400 * k, q: 1.4 }); tone(d, { freq: 300 * k, to: 140, dur: 0.07, vol: 0.12, type: 'square' }); noise(d, { at: 0.05, dur: 0.04, vol: 0.1, type: 'bandpass', freq: 1800, q: 2 }); },
  bt_ram: d => { tone(d, { freq: 120, to: 40, dur: 0.26, vol: 0.32, type: 'sine' }); noise(d, { dur: 0.2, vol: 0.22, type: 'lowpass', freq: 700, to: 120 }); tone(d, { freq: 240, to: 90, dur: 0.12, vol: 0.12, type: 'square' }); },
  bt_spit: d => { noise(d, { dur: 0.12, vol: 0.16, type: 'bandpass', freq: 900, to: 2600, q: 2 }); tone(d, { freq: 420, to: 760, dur: 0.1, vol: 0.06, type: 'triangle' }); },
  bt_splat: (d, a = {}) => { const s = a.small ? 0.6 : 1; noise(d, { dur: 0.22 * s + 0.05, vol: 0.24 * s, type: 'lowpass', freq: 1800, to: 300 }); noise(d, { at: 0.02, dur: 0.12, vol: 0.12 * s, type: 'bandpass', freq: 3200, q: 1.2, to: 1200 }); tone(d, { freq: 260 + Math.random() * 60, to: 110, dur: 0.14, vol: 0.12 * s, type: 'triangle' }); },
  bt_dive: d => { tone(d, { freq: 1500, to: 380, glide: 0.24, dur: 0.26, vol: 0.08, type: 'triangle' }); noise(d, { at: 0.2, dur: 0.08, vol: 0.14, type: 'bandpass', freq: 1500, q: 1.5 }); },
  bt_rear: d => { tone(d, { freq: 90, to: 140, dur: 0.4, vol: 0.12, type: 'sawtooth' }); },
  bt_stomp: d => { tone(d, { freq: 70, to: 30, dur: 0.5, vol: 0.4, type: 'sine' }); noise(d, { dur: 0.45, vol: 0.25, type: 'lowpass', freq: 500, to: 80 }); noise(d, { at: 0.03, dur: 0.3, vol: 0.08, type: 'bandpass', freq: 1400, q: 0.8 }); },
  bt_land: d => { tone(d, { freq: 130, to: 60, dur: 0.12, vol: 0.16 }); noise(d, { dur: 0.1, vol: 0.08, type: 'lowpass', freq: 600 }); },
  bt_dizzy: d => [0, 0.09, 0.18].forEach((at, i) => tone(d, { freq: 1300 - i * 160, to: 1500 - i * 160, at, dur: 0.09, vol: 0.06, type: 'sine' })),
  bt_heal: d => { tone(d, { freq: 880, to: 1320, dur: 0.25, vol: 0.06, type: 'sine' }); tone(d, { freq: 1320, to: 1760, at: 0.08, dur: 0.25, vol: 0.05, type: 'sine' }); },
  bt_bop: (d, a = {}) => { const k = semi((a.n | 0) % 7); noise(d, { dur: 0.06, vol: 0.2, type: 'lowpass', freq: 900 * k }); tone(d, { freq: 180 * k, to: 90 * k, dur: 0.08, vol: 0.14, type: 'square' }); },
  bt_cloud: d => { noise(d, { dur: 0.5, vol: 0.12, type: 'bandpass', freq: 700, to: 1600, q: 0.7 }); tone(d, { freq: 300, to: 600, dur: 0.2, vol: 0.06, type: 'triangle' }); },
  bt_no: d => { tone(d, { freq: 300, to: 220, dur: 0.12, vol: 0.12, type: 'square' }); tone(d, { freq: 220, to: 180, at: 0.1, dur: 0.12, vol: 0.08, type: 'square' }); },
  bt_star: d => [0, 0.08, 0.16, 0.26].forEach((at, i) => tone(d, { freq: [1047, 1319, 1568, 2093][i], at, dur: i === 3 ? 0.4 : 0.14, vol: 0.13, type: 'square' })),
  bt_post: d => { noise(d, { dur: 0.5, vol: 0.2, type: 'lowpass', freq: 1200, to: 200 }); [523, 659, 784].forEach((f, i) => tone(d, { freq: f, at: 0.15 + i * 0.07, dur: 0.18, vol: 0.12, type: 'triangle' })); },
  bt_wave: d => { tone(d, { freq: 392, dur: 0.12, vol: 0.12, type: 'square' }); tone(d, { freq: 523, at: 0.12, dur: 0.12, vol: 0.12, type: 'square' }); tone(d, { freq: 784, at: 0.24, dur: 0.3, vol: 0.12, type: 'square' }); },
  bt_win: d => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(d, { freq: f, at: i * 0.11, dur: i === 6 ? 0.7 : 0.16, vol: 0.15, type: 'square' })); noise(d, { at: 0.3, dur: 1.2, vol: 0.1, type: 'bandpass', freq: 900, q: 0.6, to: 1400 }); },
  bt_lose: d => [392, 330, 262, 196].forEach((f, i) => tone(d, { freq: f, at: i * 0.18, dur: 0.24, vol: 0.12, type: 'triangle' })),
  bt_slowhit: d => { tone(d, { freq: 60, to: 28, dur: 1.2, vol: 0.45, type: 'sine' }); noise(d, { dur: 1.0, vol: 0.25, type: 'lowpass', freq: 900, to: 90 }); noise(d, { at: 0.05, dur: 0.6, vol: 0.12, type: 'bandpass', freq: 2600, q: 1, to: 600 }); },
  bt_smite: d => { noise(d, { dur: 0.08, vol: 0.3, type: 'highpass', freq: 3000 }); tone(d, { freq: 1800, to: 120, dur: 0.3, vol: 0.18, type: 'sawtooth' }); tone(d, { freq: 70, to: 30, at: 0.04, dur: 0.5, vol: 0.4, type: 'sine' }); noise(d, { at: 0.04, dur: 0.6, vol: 0.2, type: 'lowpass', freq: 1200, to: 100 }); },
  bt_frenzy: d => { [262, 330, 392, 523, 659].forEach((f, i) => tone(d, { freq: f, at: i * 0.05, dur: 0.22, vol: 0.13, type: 'sawtooth' })); tone(d, { freq: 55, to: 110, dur: 0.6, vol: 0.3, type: 'sine' }); noise(d, { dur: 0.7, vol: 0.14, type: 'bandpass', freq: 600, to: 2400, q: 0.8 }); },
  bt_tick: d => tone(d, { freq: 1568, dur: 0.05, vol: 0.08, type: 'square' }),
};
for (const [k, fn] of Object.entries(DEFS)) Sound.define(k, fn);

export function makeSounds(listener) {
  // a beast far from the middle of the view is quieter
  return function play(name, u, arg = {}) {
    const x = u ? u.x : arg.x, z = u ? u.z : arg.z;
    let g = 1;
    if (Number.isFinite(x) && listener) { const L = listener(); g = Math.max(0.35, 1 - Math.hypot(x - L.x, z - L.z) / 40); }
    if (name === 'bt_bite' || name === 'bt_bop') g *= 0.85;
    Sound.play(name, { ...arg, gain: g * (arg.gain || 1) });
  };
}

/* ── The music: a small march on the music bus, faster and fuller as the paint rises and the clock runs down ── */
const BASS = [0, 0, 7, 5, 0, 0, 3, 5];   // degrees (semitones) over the root, one per beat pair
const ROOTS = [45, 45, 41, 43];          // A, A, F, G (midi), one per bar
const LEAD = [12, 15, 19, 15, 17, 19, 22, 19, 24, 22, 19, 17, 15, 17, 19, 12];
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

export function makeMusic() {
  let next = 0, step = 0, on = false;
  return {
    start() { on = true; next = 0; step = 0; Sound.hushZone(true); },
    stop() { on = false; },
    /** Each frame: `heat` 0..1 (paint and clock), schedules the notes of the next 0.15 s. */
    update(heat, ended) {
      const dest = Sound.musicDest(), now = Sound.clock();
      if (!on || !dest) return;
      if (next < now) next = now + 0.05;
      const bpm = ended ? 0 : 112 + heat * 52; // 112 → 164
      if (!bpm) return;
      const sixteenth = 60 / bpm / 4;
      while (next < now + 0.15) {
        const at = next - now, s = step % 16, bar = Math.floor(step / 16) % 4, root = ROOTS[bar];
        // drums: kick on the beat, snare on 2 and 4, hats fill in as it heats up
        if (s % 4 === 0) { tone(dest, { at, freq: 140, to: 45, dur: 0.16, vol: 0.5, type: 'sine' }); }
        if (s === 4 || s === 12) noise(dest, { at, dur: 0.12, vol: 0.28, type: 'bandpass', freq: 1800, q: 0.8 });
        if (heat > 0.25 && s % 2 === 1) noise(dest, { at, dur: 0.03, vol: 0.08 + heat * 0.06, type: 'highpass', freq: 7000 });
        if (heat > 0.6 && (s === 14 || s === 15)) noise(dest, { at, dur: 0.07, vol: 0.18, type: 'bandpass', freq: 1500, q: 0.9 });
        // bass every 8th
        if (s % 2 === 0) tone(dest, { at, freq: midi(root + BASS[(s / 2) | 0] - 12), dur: sixteenth * 1.7, vol: 0.3, type: 'triangle' });
        // lead: sparse at first, every 8th later, every 16th near the end
        const every = heat > 0.75 ? 1 : heat > 0.35 ? 2 : 4;
        if (s % every === 0) tone(dest, { at, freq: midi(root + LEAD[s] + 12), dur: sixteenth * (every > 1 ? 1.6 : 0.9), vol: 0.07 + heat * 0.05, type: 'square' });
        next += sixteenth; step++;
      }
    },
  };
}
