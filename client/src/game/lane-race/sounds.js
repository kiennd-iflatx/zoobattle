/**
 * The lane race's own synth sounds, defined into the shared Sound table when the package loads (audio/sound.js
 * Sound.define): items (boost, shield, magnet), place changes and the final stretch. The flight wind is Sound.bed('lane').
 */
import { Sound } from '../../audio/sound.js';

const { tone, noise } = Sound.voice;
const LANE_SOUNDS = {
  lane_boost: d => { noise(d, { dur: 0.5, vol: 0.16, type: 'bandpass', freq: 400, to: 3600, q: 0.8 }); tone(d, { type: 'sine', freq: 260, to: 900, glide: 0.4, dur: 0.5, vol: 0.09 }); },
  lane_shield: d => { tone(d, { type: 'sine', freq: 988, dur: 0.7, vol: 0.1 }); tone(d, { type: 'triangle', freq: 1480, at: 0.03, dur: 0.55, vol: 0.05 }); tone(d, { type: 'sine', freq: 1976, at: 0.06, dur: 0.4, vol: 0.03 }); },
  lane_magnet: d => { tone(d, { type: 'triangle', freq: 180, to: 220, dur: 0.6, vol: 0.06, attack: 0.1 }); [0, 0.08, 0.16, 0.24, 0.32].forEach((at, i) => tone(d, { type: 'sine', freq: 1800 + (i % 2) * 700, at, dur: 0.1, vol: 0.05, detune: i * 9 })); noise(d, { dur: 0.5, vol: 0.03, type: 'highpass', freq: 6000 }); },
  lane_pass: d => { tone(d, { type: 'triangle', freq: 660, to: 990, dur: 0.09, vol: 0.09 }); tone(d, { type: 'triangle', freq: 880, to: 1320, at: 0.07, dur: 0.11, vol: 0.08 }); },
  lane_passed: d => tone(d, { type: 'triangle', freq: 320, to: 170, dur: 0.2, vol: 0.1 }),
  lane_dodge: d => { tone(d, { type: 'sine', freq: 620, to: 1500, glide: 0.12, dur: 0.14, vol: 0.1 }); noise(d, { dur: 0.16, vol: 0.07, type: 'highpass', freq: 3500, to: 7000 }); tone(d, { type: 'triangle', freq: 1760, at: 0.09, dur: 0.1, vol: 0.05 }); },
  lane_final: d => { [523, 659, 784, 1047].forEach((f, i) => tone(d, { type: 'triangle', freq: f, at: i * 0.1, dur: 0.22, vol: 0.09 })); tone(d, { type: 'sine', freq: 400, to: 1400, glide: 0.5, dur: 0.6, vol: 0.05 }); },
};
for (const [name, fn] of Object.entries(LANE_SOUNDS)) Sound.define(name, fn);

/** My flight wind: level 0..1 (speed), null to stop. */
export const windBed = level => Sound.bed('lane', level);
