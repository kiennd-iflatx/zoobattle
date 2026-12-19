/** The sounds of the beast carried home (carry.js), synthesized as the rest (audio/sound.js): a note, a chord, a coin on the scale. `f`: Hz. */
import { Sound } from '../../audio/sound.js';

const { tone, noise } = Sound.voice;
/** A lead-in beat: a soft knock and a small note. */
Sound.define('carry_beat', (d, { f = 523 }) => { tone(d, { freq: 120, to: 70, dur: 0.1, vol: 0.12 }); tone(d, { freq: f, at: 0.02, dur: 0.14, vol: 0.05, type: 'triangle' }); });
/** The beast's own note (one) or chord (several), the last beat. */
Sound.define('carry_note', (d, { fs = [523] }) => { fs.forEach(f => { tone(d, { freq: f, dur: 0.5, vol: 0.09 / Math.sqrt(fs.length), type: 'triangle' }); tone(d, { freq: f * 2, dur: 0.3, vol: 0.025, type: 'sine' }); }); noise(d, { dur: 0.05, vol: 0.05, type: 'highpass', freq: 3500 }); });
Sound.define('carry_coin', (d, { f = 880 }) => { tone(d, { freq: f, dur: 0.12, vol: 0.07, type: 'square' }); tone(d, { freq: f * 1.5, at: 0.05, dur: 0.14, vol: 0.04, type: 'sine' }); });
