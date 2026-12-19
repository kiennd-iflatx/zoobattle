/** The duel's own sounds (audio/sound.js Sound.define: synthesized, the game's voices) and short names for the rest. */
import gameData from '@shared/game-data';
import { Sound } from '../../audio/sound.js';
import { voiceFree, voicePri } from './impact-rules.js';

const { tone, noise } = Sound.voice;
Sound.define('duel_draw', d => { noise(d, { dur: 0.13, vol: 0.12, type: 'highpass', freq: 2600, to: 5200 }); tone(d, { freq: 620, to: 900, at: 0.08, dur: 0.05, vol: 0.05, type: 'triangle' }); });
Sound.define('duel_slap', d => { noise(d, { dur: 0.05, vol: 0.3, type: 'bandpass', freq: 1900, q: 0.8 }); tone(d, { freq: 150, to: 55, dur: 0.16, vol: 0.34 }); noise(d, { at: 0.02, dur: 0.14, vol: 0.14, type: 'lowpass', freq: 500, to: 120 }); });
Sound.define('duel_flip', d => { noise(d, { dur: 0.2, vol: 0.13, type: 'bandpass', freq: 900, to: 3600, q: 0.9 }); tone(d, { freq: 520, to: 1040, at: 0.1, dur: 0.1, vol: 0.08, type: 'triangle' }); });
Sound.define('duel_whoom', d => { tone(d, { freq: 190, to: 52, dur: 0.5, vol: 0.2, type: 'sine' }); noise(d, { dur: 0.45, vol: 0.12, type: 'lowpass', freq: 1400, to: 160 }); });
Sound.define('duel_glow', d => { [784, 988, 1319, 1568].forEach((f, i) => tone(d, { freq: f, at: i * 0.05, dur: 0.24, vol: 0.07, type: 'sine' })); });
Sound.define('duel_egg', d => { tone(d, { freq: 520, to: 980, dur: 0.09, vol: 0.13, type: 'triangle' }); tone(d, { freq: 1480, at: 0.07, dur: 0.07, vol: 0.06 }); });
Sound.define('duel_bell', d => { for (const at of [0, 0.34, 0.68]) [880, 1320, 2217].forEach((f, i) => tone(d, { freq: f, at, dur: 0.5 - i * 0.1, vol: 0.15 - i * 0.04, type: 'sine' })); });
Sound.define('duel_drum', d => { tone(d, { freq: 120, to: 48, dur: 0.3, vol: 0.42 }); noise(d, { dur: 0.1, vol: 0.2, type: 'lowpass', freq: 700, to: 200 }); });
Sound.define('duel_hit', d => { tone(d, { freq: 170, to: 50, dur: 0.2, vol: 0.36 }); noise(d, { dur: 0.05, vol: 0.3, type: 'bandpass', freq: 1500, q: 0.9 }); noise(d, { at: 0.02, dur: 0.18, vol: 0.14, type: 'lowpass', freq: 900, to: 160 }); });
Sound.define('duel_counter', d => { tone(d, { freq: 90, to: 34, dur: 0.6, vol: 0.4, glide: 0.4 }); noise(d, { dur: 0.1, vol: 0.3, type: 'highpass', freq: 2200 }); [523, 784, 1047, 1568].forEach((f, i) => tone(d, { freq: f, at: 0.05 + i * 0.05, dur: 0.3, vol: 0.12, type: 'square' })); });
Sound.define('duel_peek', d => { tone(d, { freq: 420, to: 1100, glide: 0.3, dur: 0.34, vol: 0.1, type: 'sine' }); tone(d, { freq: 1319, at: 0.36, dur: 0.14, vol: 0.1, type: 'triangle' }); });
Sound.define('duel_dash', d => { noise(d, { dur: 0.22, vol: 0.22, type: 'bandpass', freq: 500, to: 2400, q: 0.9 }); tone(d, { freq: 260, to: 130, dur: 0.14, vol: 0.1, type: 'triangle' }); });
// Names the acts call that had no voice (duelActs: bubble, unicorn, wave, whirlwind, rain): short, quiet, loud from the first 10 ms
Sound.define('bubble', d => { [0, 0.07, 0.14].forEach((at, i) => tone(d, { freq: 380 + i * 90, to: 760 + i * 160, at, dur: 0.08, vol: 0.14, type: 'sine' })); });
Sound.define('unicorn', d => { [880, 1175, 1568, 2093].forEach((f, i) => tone(d, { freq: f, at: i * 0.06, dur: 0.3, vol: 0.1, type: 'triangle' })); });
Sound.define('wave', d => { noise(d, { dur: 0.6, vol: 0.2, type: 'lowpass', freq: 400, to: 1800 }); tone(d, { freq: 140, to: 90, dur: 0.5, vol: 0.12, type: 'sine' }); });
Sound.define('whirlwind', d => { noise(d, { dur: 0.6, vol: 0.2, type: 'bandpass', freq: 500, to: 2200, q: 1.2 }); noise(d, { at: 0.3, dur: 0.3, vol: 0.14, type: 'bandpass', freq: 2200, to: 700, q: 1.2 }); });
Sound.define('rain', d => { noise(d, { dur: 0.7, vol: 0.14, type: 'highpass', freq: 2500 }); [0, 0.11, 0.2, 0.33, 0.45].forEach((at, i) => tone(d, { freq: 1500 + (i % 3) * 400, to: 900, at, dur: 0.05, vol: 0.09, type: 'sine' })); });

/** The match jar's "ting" (jar.js): a bright bell that climbs a whole tone with each coin in a turn (arg.step 0..6). */
Sound.define('duel_ting', (d, a) => { const f = 1319 * 1.1225 ** (a.step || 0); tone(d, { freq: f, dur: 0.2, vol: 0.09, type: 'triangle' }); tone(d, { freq: f * 2, at: 0.02, dur: 0.14, vol: 0.04, type: 'sine' }); });
Sound.define('duel_tick', d => { tone(d, { freq: 1100, to: 800, dur: 0.05, vol: 0.05, type: 'triangle' }); });

/* A blow's own tail by element, each short (≤ 0.6 s), quiet under the blow, in the one toy-synth voice: tone + noise, a filter sweep, a few ticks.
   fire crackles, water drips, wood rustles and knocks, metal rings, earth rumbles and clatters. */
Sound.define('duel_tail_hoa', d => { noise(d, { at: 0.04, dur: 0.5, vol: 0.1, type: 'lowpass', freq: 1800, to: 300 }); [0.06, 0.13, 0.22, 0.31, 0.42].forEach((at, i) => noise(d, { at, dur: 0.03, vol: 0.09 - i * 0.012, type: 'highpass', freq: 3200 + i * 500 })); tone(d, { at: 0.04, freq: 110, to: 60, dur: 0.3, vol: 0.12, type: 'sawtooth' }); });
Sound.define('duel_tail_thuy', d => { [0.05, 0.12, 0.2, 0.3].forEach((at, i) => tone(d, { at, freq: 1500 - i * 150, to: 700 - i * 60, dur: 0.07, vol: 0.075 - i * 0.012, type: 'sine' })); noise(d, { at: 0.03, dur: 0.28, vol: 0.09, type: 'bandpass', freq: 1300, to: 3200, q: 0.9 }); });
Sound.define('duel_tail_moc', d => { noise(d, { at: 0.04, dur: 0.34, vol: 0.09, type: 'bandpass', freq: 2600, to: 4600, q: 1.4 }); tone(d, { at: 0.05, freq: 330, to: 250, dur: 0.09, vol: 0.13, type: 'triangle' }); tone(d, { at: 0.13, freq: 262, to: 200, dur: 0.1, vol: 0.1, type: 'triangle' }); });
Sound.define('duel_tail_kim', d => { noise(d, { at: 0.02, dur: 0.05, vol: 0.13, type: 'highpass', freq: 6000 }); [[2093, 0.07], [3136, 0.045], [4186, 0.03]].forEach(([freq, vol], i) => tone(d, { at: 0.03, freq, dur: 0.55 - i * 0.12, vol, type: 'sine' })); });
Sound.define('duel_tail_tho', d => { tone(d, { at: 0.03, freq: 72, to: 44, dur: 0.45, vol: 0.2, type: 'sine' }); noise(d, { at: 0.03, dur: 0.38, vol: 0.13, type: 'lowpass', freq: 420, to: 140 }); [0.14, 0.21, 0.32].forEach((at, i) => noise(d, { at, dur: 0.04, vol: 0.07 - i * 0.015, type: 'bandpass', freq: 1300 - i * 250, q: 1.2 })); });
/** A counter's bonus: a bright three-note sting over the blow. A Thần Thú's landing: a deep boom with a shimmer. */
Sound.define('duel_crit', d => { [784, 1047, 1568].forEach((f, i) => tone(d, { freq: f, at: 0.02 + i * 0.045, dur: 0.16, vol: 0.085, type: 'square' })); noise(d, { dur: 0.06, vol: 0.14, type: 'highpass', freq: 3200 }); });
Sound.define('duel_big', d => { tone(d, { freq: 78, to: 30, dur: 0.75, vol: 0.4, glide: 0.5 }); noise(d, { dur: 0.6, vol: 0.24, type: 'lowpass', freq: 1500, to: 100 }); [1175, 1568, 2349].forEach((f, i) => tone(d, { at: 0.08 + i * 0.05, freq: f, dur: 0.4, vol: 0.06, type: 'sine' })); });

const recent = []; // (the sounds that started in the last moments: at most duelFeel.voices.most at once, a weaker one over that is dropped)
export const snd = (name, arg) => {
  const now = performance.now(), pri = voicePri(name);
  if (!voiceFree(gameData.duelFeel.voices, recent, now, pri)) return;
  recent.push({ at: now, pri });
  Sound.play(name, arg);
};
export const call = id => Sound.animal(id);
