/**
 * The sounds of the card rules v3 (audio/sound.js Sound.define: the duel's one toy-synth voice): act cues, the trap flips, the
 * ambush sting, the chain's climbing note, a blocked hop's boong, the whistle, the win bell, the card's cộp. Each is short and quiet.
 * `snd` (../sounds.js) lets at most three start together.
 */
import { Sound } from '../../../audio/sound.js';
import { noteOf } from './rules.js';

const { tone, noise } = Sound.voice;
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
/** One consistent family: wood for cards, bright triangle for things going up, low sine for weight. */
Sound.define('duel_cue', (d, a = {}) => { const n = a.act || 1, base = [72, 74, 67][n - 1]; [0, 4, 7].forEach((s, i) => tone(d, { freq: midi(base + s), at: i * 0.09, dur: 0.5 - i * 0.08, vol: 0.09, type: n === 3 ? 'square' : 'triangle', attack: 0.01 })); noise(d, { dur: 0.35, vol: 0.07, type: 'bandpass', freq: 600, to: 2600, q: 0.9 }); if (n === 3) tone(d, { freq: 72, to: 40, dur: 0.6, vol: 0.3, glide: 0.5 }); });
Sound.define('duel_tach', (d, a = {}) => { const n = a.n || 0; noise(d, { dur: 0.04, vol: 0.22, type: 'bandpass', freq: 2400 + n * 300, q: 1.2 }); tone(d, { freq: 900 + n * 120, to: 420, dur: 0.07, vol: 0.12, type: 'square' }); });
Sound.define('duel_ambush', d => { tone(d, { freq: 160, to: 70, dur: 0.5, vol: 0.34, type: 'sawtooth', glide: 0.4 }); noise(d, { dur: 0.4, vol: 0.2, type: 'bandpass', freq: 300, to: 1800, q: 0.8 }); tone(d, { freq: midi(79), at: 0.06, dur: 0.18, vol: 0.09, type: 'square' }); });
/** The chain's multiplier: step 0.. → each note higher and a little shorter (faster). */
Sound.define('duel_mult', (d, a = {}) => { const n = a.step || 0, f = midi(72 + noteOf(n)), len = Math.max(0.09, 0.2 - n * 0.02); tone(d, { freq: f, dur: len, vol: 0.12, type: 'triangle', attack: 0.004 }); tone(d, { freq: f * 2, at: 0.02, dur: len * 0.8, vol: 0.05, type: 'sine' }); if (n >= 2) tone(d, { freq: f * 1.5, at: 0.04, dur: len, vol: 0.05, type: 'square' }); });
Sound.define('duel_fire', d => { noise(d, { dur: 0.5, vol: 0.14, type: 'lowpass', freq: 2400, to: 400 }); [0.04, 0.12, 0.2, 0.3].forEach((at, i) => noise(d, { at, dur: 0.03, vol: 0.08, type: 'highpass', freq: 3600 + i * 400 })); });
Sound.define('duel_boong', d => { tone(d, { freq: 233, to: 196, dur: 0.5, vol: 0.28, type: 'sine', glide: 0.45 }); tone(d, { freq: 466, to: 392, dur: 0.3, vol: 0.1, type: 'triangle' }); noise(d, { dur: 0.04, vol: 0.2, type: 'bandpass', freq: 1800, q: 1.4 }); });
Sound.define('duel_scorch', d => { noise(d, { dur: 0.45, vol: 0.12, type: 'bandpass', freq: 3000, to: 900, q: 0.7 }); tone(d, { freq: 140, to: 70, dur: 0.25, vol: 0.14, type: 'sawtooth' }); });
Sound.define('duel_cap', d => { tone(d, { freq: midi(79), dur: 0.08, vol: 0.09, type: 'triangle' }); tone(d, { freq: midi(72), at: 0.09, dur: 0.18, vol: 0.09, type: 'triangle' }); });
Sound.define('duel_whistle', d => { for (const dt of [0, 0.22]) { tone(d, { freq: 2900, at: dt, dur: 0.18, vol: 0.1, type: 'sine', attack: 0.01 }); tone(d, { freq: 3010, at: dt, dur: 0.18, vol: 0.08, type: 'sine', attack: 0.01 }); } noise(d, { dur: 0.4, vol: 0.05, type: 'highpass', freq: 5200 }); });
Sound.define('duel_clear', d => { [72, 76, 79, 84, 88].forEach((n, i) => tone(d, { freq: midi(n), at: i * 0.07, dur: 0.35, vol: 0.1, type: 'triangle' })); noise(d, { dur: 0.3, vol: 0.12, type: 'highpass', freq: 3000 }); });
Sound.define('duel_winbell', d => { [[880, 0.16], [1320, 0.1], [2217, 0.06]].forEach(([f, v], i) => tone(d, { freq: f, dur: 0.9 - i * 0.2, vol: v, type: 'sine', attack: 0.003 })); noise(d, { dur: 0.05, vol: 0.12, type: 'highpass', freq: 5000 }); });
Sound.define('duel_pop', d => { noise(d, { dur: 0.08, vol: 0.14, type: 'highpass', freq: 2500 }); tone(d, { freq: 700, to: 1400, dur: 0.06, vol: 0.06, type: 'triangle' }); });
/** A card put down: wood on wood. */
Sound.define('duel_cop', d => { tone(d, { freq: 210, to: 95, dur: 0.11, vol: 0.3, type: 'triangle' }); noise(d, { dur: 0.04, vol: 0.2, type: 'bandpass', freq: 1300, q: 1 }); noise(d, { at: 0.02, dur: 0.1, vol: 0.08, type: 'lowpass', freq: 400, to: 120 }); });
Sound.define('duel_lift', d => { tone(d, { freq: 380, to: 760, dur: 0.08, vol: 0.06, type: 'triangle' }); noise(d, { dur: 0.08, vol: 0.05, type: 'bandpass', freq: 2000, to: 4000 }); });
Sound.define('duel_spot', d => { tone(d, { freq: 110, to: 220, dur: 0.5, vol: 0.12, type: 'sine', glide: 0.45 }); noise(d, { dur: 0.06, vol: 0.14, type: 'highpass', freq: 4000 }); [659, 988].forEach((f, i) => tone(d, { freq: f, at: 0.3 + i * 0.1, dur: 0.3, vol: 0.07, type: 'triangle' })); });
Sound.define('duel_one', d => { tone(d, { freq: 70, to: 42, dur: 0.18, vol: 0.4 }); tone(d, { freq: 62, to: 40, at: 0.22, dur: 0.2, vol: 0.34 }); [784, 1047].forEach((f, i) => tone(d, { freq: f, at: 0.4 + i * 0.07, dur: 0.25, vol: 0.08, type: 'square' })); });
Sound.define('duel_tie', d => { [523, 523, 392].forEach((f, i) => tone(d, { freq: f, at: i * 0.18, dur: 0.3, vol: 0.1, type: 'triangle' })); });
Sound.define('duel_thud', d => { tone(d, { freq: 90, to: 36, dur: 0.4, vol: 0.4 }); noise(d, { dur: 0.25, vol: 0.2, type: 'lowpass', freq: 900, to: 120 }); });
