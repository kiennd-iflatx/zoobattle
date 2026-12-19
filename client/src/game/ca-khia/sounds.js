/**
 * Cà khịa's own synth sounds (audio/sound.js define: tone / noise, no files), made like the battle demo's (battle-dev
 * client/src/battle/sounds.js): one per blow kind of brawl-fx (a hit sounds by the weight of the one hit: arg.k, a heavy one thuds
 * lower and louder), the cloud's rumble and bops, a dizzy whistle, a landing thud, the cheer of a win and the boo of a loss, the
 * bandage coming off. The crowd round a fight (an "o!", a whistle, claps) is short entries played now and then (./show.js). `brawlSound(name)` turns brawl-fx's onSound names into these.
 */
import { Sound } from '../../audio/sound.js';

const { tone, noise } = Sound.voice;
const kOf = a => Math.max(0.6, Math.min(1.8, (a && a.k) || 1)); // the weight of the one hit (1 = a usual beast)
const DEFS = {
  khia_bite: (d, a) => { const k = 1 / Math.sqrt(kOf(a)); noise(d, { dur: 0.05, vol: 0.18, type: 'bandpass', freq: 2400 * k, q: 1.4 }); tone(d, { freq: 300 * k, to: 140, dur: 0.07, vol: 0.12, type: 'square' }); noise(d, { at: 0.05, dur: 0.04, vol: 0.1, type: 'bandpass', freq: 1800, q: 2 }); },
  khia_heavy: (d, a) => { const k = kOf(a); tone(d, { freq: 150 / k, to: 50, dur: 0.22, vol: 0.28 }); noise(d, { dur: 0.06, vol: 0.2, type: 'bandpass', freq: 2200, q: 1.2 }); noise(d, { at: 0.02, dur: 0.16, vol: 0.18, type: 'lowpass', freq: 800, to: 140 }); },
  khia_ram: (d, a) => { const k = kOf(a); tone(d, { freq: 120 / k, to: 40, dur: 0.26, vol: 0.3, type: 'sine' }); noise(d, { dur: 0.2, vol: 0.2, type: 'lowpass', freq: 700, to: 120 }); tone(d, { freq: 240 / k, to: 90, dur: 0.12, vol: 0.12, type: 'square' }); },
  khia_charge: (d, a) => { const k = kOf(a); noise(d, { dur: 0.1, vol: 0.12, type: 'bandpass', freq: 900, to: 2400, q: 1 }); tone(d, { freq: 130 / k, to: 42, at: 0.04, dur: 0.26, vol: 0.32 }); noise(d, { at: 0.04, dur: 0.2, vol: 0.2, type: 'lowpass', freq: 800, to: 120 }); },
  khia_spit: d => { noise(d, { dur: 0.12, vol: 0.15, type: 'bandpass', freq: 900, to: 2600, q: 2 }); tone(d, { freq: 420, to: 760, dur: 0.1, vol: 0.06, type: 'triangle' }); },
  khia_dive: d => { tone(d, { freq: 1500, to: 380, dur: 0.26, vol: 0.08, type: 'triangle' }); noise(d, { at: 0.2, dur: 0.08, vol: 0.14, type: 'bandpass', freq: 1500, q: 1.5 }); },
  khia_stomp: d => { tone(d, { freq: 70, to: 30, dur: 0.5, vol: 0.36, type: 'sine' }); noise(d, { dur: 0.45, vol: 0.22, type: 'lowpass', freq: 500, to: 80 }); noise(d, { at: 0.03, dur: 0.3, vol: 0.08, type: 'bandpass', freq: 1400, q: 0.8 }); },
  khia_bop: d => { const k = Math.pow(2, Math.floor(Math.random() * 7) / 12); noise(d, { dur: 0.06, vol: 0.18, type: 'lowpass', freq: 900 * k }); tone(d, { freq: 180 * k, to: 90 * k, dur: 0.08, vol: 0.13, type: 'square' }); },
  khia_cloud: d => { noise(d, { dur: 0.5, vol: 0.12, type: 'bandpass', freq: 700, to: 1600, q: 0.7 }); tone(d, { freq: 300, to: 600, dur: 0.2, vol: 0.06, type: 'triangle' }); },
  khia_swing: d => noise(d, { dur: 0.1, vol: 0.06, type: 'bandpass', freq: 900, to: 2200 }),
  khia_dizzy: d => { for (let i = 0; i < 3; i++) tone(d, { freq: 1300 - i * 160, to: 1500 - i * 160, at: i * 0.09, dur: 0.09, vol: 0.05, type: 'sine' }); },
  khia_land: d => { tone(d, { freq: 130, to: 60, dur: 0.12, vol: 0.15 }); noise(d, { dur: 0.1, vol: 0.08, type: 'lowpass', freq: 600 }); },
  khia_cheer: d => { noise(d, { dur: 0.75, vol: 0.12, type: 'bandpass', freq: 900, q: 0.6, to: 1500 }); [523, 659, 784, 1047].forEach((f, i) => tone(d, { freq: f, at: 0.06 + i * 0.09, dur: i === 3 ? 0.3 : 0.14, vol: 0.07, type: 'square' })); },
  khia_boo: d => { [392, 330, 262, 196].forEach((f, i) => tone(d, { freq: f, at: i * 0.16, dur: 0.2, vol: 0.08, type: 'triangle' })); noise(d, { dur: 0.7, vol: 0.05, type: 'lowpass', freq: 500, to: 300 }); },
  khia_oh: d => { tone(d, { freq: 330, to: 520, dur: 0.12, vol: 0.05, type: 'triangle' }); tone(d, { freq: 520, to: 280, at: 0.12, dur: 0.22, vol: 0.05, type: 'triangle' }); },
  khia_whistle: d => { tone(d, { freq: 1900, to: 2500, dur: 0.14, vol: 0.04, type: 'sine' }); tone(d, { freq: 2500, to: 2300, at: 0.14, dur: 0.16, vol: 0.04, type: 'sine' }); },
  khia_clap: d => { for (let i = 0; i < 4; i++) noise(d, { at: i * 0.11 + Math.random() * 0.04, dur: 0.03, vol: 0.05, type: 'bandpass', freq: 1800 + Math.random() * 800, q: 1 }); },
  khia_unwrap: d => { noise(d, { dur: 0.2, vol: 0.14, type: 'bandpass', freq: 2200, to: 800 }); tone(d, { freq: 480, to: 960, at: 0.1, dur: 0.1, vol: 0.1, type: 'triangle' }); },
};
for (const [name, fn] of Object.entries(DEFS)) Sound.define(name, fn);

const FROM = { bite: 'khia_bite', heavy: 'khia_heavy', ram: 'khia_ram', charge: 'khia_charge', spit: 'khia_spit', dive: 'khia_dive', stomp: 'khia_stomp', bop: 'khia_bop', cloud: 'khia_cloud', swing: 'khia_swing', dizzy: 'khia_dizzy', land: 'khia_land', poof: 'poof' };
/** brawl-fx's sound name → ours (null: not ours to play). */
export const brawlSound = name => FROM[name] || null;
