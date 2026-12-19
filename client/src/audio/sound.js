/**
 * Sound — everything is synthesized with WebAudio: no audio files to download or license.
 *
 *   Sound.play(name)            UI and game effects (click, coin, success, fanfare, notify, error, shutter, pop)
 *   Sound.animal(speciesId)     a short call for the species' family (roar, trumpet, chirp, bubbles…)
 *   Sound.update(dt, scene)     per frame: music and ambience follow zone, hour and weather
 *
 * Four buses (music, sfx, ambient → master) follow the volume settings. The AudioContext is
 * created on the first tap or key press (browsers block sound before that) and suspended while
 * the tab is hidden.
 */
import gameData from '@shared/game-data';
import { Settings } from '../game/settings.js';
import { Portal } from '../portal/index.js';
import { assetUrl } from '../ui/asset-url.js';
import { gainAt } from './falloff.js';
import { WARM, entryOf, atPeak, pickFile, rateOf, route } from './sfx-manifest.js';
import { makeVoices } from './voices.js';
import { kindOf, setTapPlayer } from './ui-tap.js';

let ctx = null, master = null, noiseBuf = null, zoneBus = null, ambientDuck = null, bandBus = null;
const bus = {};
const BUS_MIX = { music: 0.32, sfx: 0.9, ambient: 0.5 }; // relative loudness at the same slider value
// The band on stage follows the music slider but plays out loud (a show, not background music)
const BAND_MIX = 0.95; // how much of the ambience (rain, wind, birds, crickets) steps aside near the show

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(Settings.get('muted') || Portal.muted() ? 0 : Settings.get('master'), t, 0.05);
  for (const k of Object.keys(BUS_MIX)) bus[k].gain.setTargetAtTime(Settings.get(k) * BUS_MIX[k], t, 0.05);
  bandBus.gain.setTargetAtTime(Settings.get('music') * BAND_MIX, t, 0.05);
}
Portal.onChange(applyVolumes); // the portal's mute (portal build) overrides the game's own
Settings.on(key => { if (['master', 'music', 'sfx', 'ambient', 'muted'].includes(key)) applyVolumes(); });

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  for (const k of Object.keys(BUS_MIX)) { bus[k] = ctx.createGain(); bus[k].connect(master); }
  // The zone's own tune and the ambience go through gains of their own, so a band on stage can push
  // them aside (Synth.mix duck)
  zoneBus = ctx.createGain(); zoneBus.connect(bus.music);
  ambientDuck = ctx.createGain();
  bus.ambient.disconnect(); bus.ambient.connect(ambientDuck); ambientDuck.connect(master);
  // The band's own bus (music slider × BAND_MIX), through a compressor so a loud chord never clips
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  bandBus = ctx.createGain(); bandBus.connect(comp); comp.connect(master);
  // Two seconds of white noise, shared by rain, wind, shutter and growls
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  return true;
}
const ready = () => ctx && ctx.state === 'running';

// Browsers only allow sound after a user gesture
const unlock = () => { if (ensure() && ctx.state !== 'running') ctx.resume().catch(() => {}); };
window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
window.addEventListener('keydown', unlock, { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
});

/* ── Building blocks ──────────────────────────────────────────── */
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

/** The pitch factor of the sound being played now (set by `juiced`: a small random lean, a rising repeat). 1 outside a play. */
let pitchMul = 1;

/** One oscillator note with an attack/decay envelope. */
function tone(dest, { type = 'sine', freq, to, at = 0, dur = 0.15, vol = 0.3, attack = 0.005, glide, detune = 0 }) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq * pitchMul, t); o.detune.value = detune;
  if (to) o.frequency.exponentialRampToValueAtTime(to * pitchMul, t + (glide || dur));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}

/** A burst of filtered noise. */
function noise(dest, { at = 0, dur = 0.1, vol = 0.3, type = 'highpass', freq = 1000, q = 0.7, to }) {
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq * pitchMul, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to * pitchMul, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

/** A stereo-panned send, for ambient calls that come from somewhere around the player. */
function panned(dest, pan) {
  if (!ctx.createStereoPanner) return dest;
  const p = ctx.createStereoPanner();
  p.pan.value = pan; p.connect(dest);
  return p;
}

/* ── Samples (recorded effects, behind Settings sfxRecorded; the synth below is the fallback) ──────────────
   audio/sfx-manifest.js names the files; they are fetched and decoded lazily, kept, and played through the same
   bus.sfx as the synth (volume sliders, the band's duck and `arg.gain` all apply). */
const bufs = new Map(); // file -> AudioBuffer, or null while loading / after a failure (the synth plays then)
const samplesOn = () => Settings.get('sfxRecorded') === true;

/** Fetch + decode one file once; resolves with the buffer (or null when it cannot be had). */
function loadSample(file) {
  if (bufs.has(file)) return bufs.get(file) ? Promise.resolve(bufs.get(file)) : (pending.get(file) || Promise.resolve(null));
  if (!ensure()) return Promise.resolve(null);
  bufs.set(file, null);
  const p = fetch(assetUrl(`sfx/${file}`))
    .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    // the callback form: Safari 16 has no promise decodeAudioData
    .then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
    .then(b => { bufs.set(file, b); pending.delete(file); return b; })
    .catch(() => { pending.delete(file); return null; });
  pending.set(file, p);
  return p;
}
const pending = new Map();

/** Decode the most played effects ahead of their first use. */
function warmSamples() {
  if (!samplesOn() || !ensure()) return;
  for (const name of WARM) { const e = entryOf(name); if (e) for (const f of e.files) loadSample(f); }
}

function playBuffer(buf, dest, { gain = 1, rate = 1, delay = 0 } = {}) {
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); g.connect(dest);
  s.start(ctx.currentTime + delay);
  return s;
}

window.addEventListener('pointerdown', () => { setTimeout(warmSamples, 0); }, { capture: true, passive: true, once: true });
window.addEventListener('keydown', () => { setTimeout(warmSamples, 0); }, { capture: true, once: true });
Settings.on(key => { if (key === 'sfxRecorded') warmSamples(); });

/* ── Effects ──────────────────────────────────────────────────── */
const SFX = {
  // Đêm Nhạc: one clap (two quick slaps of noise), the crowd's cheer, a firework bursting
  clap: d => { noise(d, { dur: 0.05, vol: 0.2, type: 'bandpass', freq: 1500, q: 1.2 }); noise(d, { at: 0.018, dur: 0.06, vol: 0.14, type: 'bandpass', freq: 2200, q: 1 }); },
  // A clap off the beat (game/concert/index.js): dull and muffled, two notes a semitone apart sliding down under it
  clapMiss: d => {
    noise(d, { dur: 0.07, vol: 0.16, type: 'lowpass', freq: 520 });
    tone(d, { freq: 233, to: 175, glide: 0.2, dur: 0.22, vol: 0.07, type: 'square' });
    tone(d, { freq: 247, to: 185, glide: 0.2, dur: 0.22, vol: 0.06, type: 'square' });
  },
  cheer: d => { noise(d, { dur: 1.2, vol: 0.12, type: 'bandpass', freq: 900, q: 0.6, to: 1400 }); tone(d, { type: 'triangle', freq: 523, to: 784, dur: 0.5, vol: 0.05, at: 0.1 }); },
  firework: d => { noise(d, { dur: 0.35, vol: 0.16, type: 'lowpass', freq: 900, to: 200 }); noise(d, { at: 0.08, dur: 0.6, vol: 0.06, type: 'highpass', freq: 5000 }); },
  // Đêm Nhạc combo: every tenth beat in a row a bright "ting-ting"; a coin mark (30/60/120) a rising run;
  // the combo lost: a soft slide down
  combo: d => { tone(d, { freq: 1047, dur: 0.08, vol: 0.12, type: 'square' }); tone(d, { freq: 1568, at: 0.07, dur: 0.16, vol: 0.12, type: 'square' }); },
  comboBig: d => [784, 988, 1175, 1568].forEach((f, i) => tone(d, { freq: f, at: i * 0.06, dur: i === 3 ? 0.32 : 0.12, vol: 0.14, type: 'square' })),
  comboBreak: d => tone(d, { freq: 523, to: 262, glide: 0.25, dur: 0.28, vol: 0.08, type: 'triangle' }),
  // A ❤️ took a missed beat: a quick bright "bling" up a fourth, the combo goes on
  comboSave: d => { tone(d, { freq: 784, dur: 0.08, vol: 0.12, type: 'triangle' }); tone(d, { freq: 1047, at: 0.06, dur: 0.2, vol: 0.12, type: 'triangle' }); },
  click: d => tone(d, { freq: 880, dur: 0.05, vol: 0.08 }),
  // Vuốt ve (game/pet-strokes.js): a soft pat that climbs with the combo, the combo step, the patience warning
  pet_stroke: (d, a = {}) => { const k = Math.min(12, (a.combo | 0)); tone(d, { freq: 330 * Math.pow(2, k / 12), to: 300 * Math.pow(2, k / 12), dur: 0.07, vol: 0.1, type: 'triangle' }); noise(d, { dur: 0.05, vol: 0.03, type: 'lowpass', freq: 900 }); },
  // Thú Hoang's skill press (game/wild-beast/pad.js): a punchy pop that climbs with the combo, a soft refusal, a power-gathering hum
  wb_press: (d, a = {}) => { const k = Math.min(8, (a.combo | 0)); tone(d, { freq: 392 * Math.pow(2, k / 12), to: 640 * Math.pow(2, k / 12), dur: 0.09, vol: 0.14, type: 'triangle' }); tone(d, { freq: 120, to: 70, dur: 0.1, vol: 0.12 }); noise(d, { dur: 0.05, vol: 0.04, type: 'lowpass', freq: 1400 }); },
  wb_no: d => { tone(d, { freq: 260, to: 190, dur: 0.1, vol: 0.07, type: 'triangle' }); tone(d, { freq: 190, to: 150, at: 0.08, dur: 0.1, vol: 0.05, type: 'triangle' }); },
  // Thú Hoang's ONE button (game/wild-beast/pad.js): a tap = a short thud + click that climbs a little with the ring, "ting" when the ring is full
  // (the button turns into the next beast's skill), "keng" when it flashes gold (Sơ Hở), a kettle-drum roll for the tug of war
  wb_tap: (d, a = {}) => { const k = Math.min(6, (a.n | 0) % 7); tone(d, { freq: 150 + k * 14, to: 80, dur: 0.07, vol: 0.13, type: 'triangle' }); noise(d, { dur: 0.03, vol: 0.05, type: 'highpass', freq: 2200 }); },
  wb_ting: d => { tone(d, { freq: 1568, dur: 0.1, vol: 0.12, type: 'triangle' }); tone(d, { freq: 2349, at: 0.06, dur: 0.22, vol: 0.1, type: 'sine' }); },
  wb_keng: d => { tone(d, { freq: 880, to: 700, dur: 0.22, vol: 0.12, type: 'square' }); tone(d, { freq: 1320, to: 1100, at: 0.02, dur: 0.3, vol: 0.08, type: 'triangle' }); noise(d, { dur: 0.06, vol: 0.06, type: 'highpass', freq: 3000 }); },
  wb_tug: d => { tone(d, { freq: 90, to: 60, dur: 0.14, vol: 0.14, type: 'sawtooth' }); noise(d, { dur: 0.1, vol: 0.05, type: 'lowpass', freq: 500 }); },
  wb_thump: d => { tone(d, { freq: 110, to: 45, dur: 0.18, vol: 0.2 }); noise(d, { dur: 0.1, vol: 0.12, type: 'lowpass', freq: 700 }); },
  wb_gather: d => { tone(d, { freq: 70, to: 150, dur: 1.1, vol: 0.12, type: 'sawtooth' }); noise(d, { dur: 1.0, vol: 0.05, type: 'lowpass', freq: 300, to: 1200 }); },
  combo_up: d => [0, 0.07, 0.14].forEach((at, i) => tone(d, { freq: [784, 988, 1319][i], at, dur: 0.1, vol: 0.12, type: 'square' })),
  // coins knocked out of a stroked animal clink on the ground; the golden stroke chimes
  coin_drop: d => { tone(d, { freq: 1480 + Math.random() * 300, dur: 0.06, vol: 0.09, type: 'square' }); tone(d, { freq: 2100, at: 0.05, dur: 0.1, vol: 0.05, type: 'triangle' }); },
  gold_stroke: d => [0, 0.06, 0.12, 0.18].forEach((at, i) => tone(d, { freq: [1047, 1319, 1568, 2093][i], at, dur: 0.14, vol: 0.12, type: 'square' })),
  // The cabin's bed and table (game/homestead/rest.js): a comic snore (in through the nose, out with a buzz), a slurp of tea, a content "ahh"
  snore: d => {
    noise(d, { dur: 0.7, vol: 0.1, type: 'lowpass', freq: 260, to: 800, q: 0.8 }); tone(d, { type: 'sawtooth', freq: 78, to: 118, dur: 0.6, vol: 0.035, attack: 0.25 });
    noise(d, { at: 0.8, dur: 0.8, vol: 0.12, type: 'lowpass', freq: 700, to: 200, q: 0.9 }); tone(d, { type: 'sawtooth', freq: 124, to: 66, at: 0.8, dur: 0.75, vol: 0.05, attack: 0.1 });
    tone(d, { type: 'square', freq: 92, to: 80, at: 1.0, dur: 0.18, vol: 0.02, detune: 30 });
  },
  tea_sip: d => { noise(d, { dur: 0.45, vol: 0.07, type: 'bandpass', freq: 1500, q: 1.6, to: 2600 }); tone(d, { freq: 620, to: 880, dur: 0.1, vol: 0.03, type: 'sine', at: 0.28 }); },
  tea_ahh: d => { tone(d, { type: 'triangle', freq: 420, to: 300, dur: 0.6, vol: 0.06, attack: 0.08 }); tone(d, { type: 'sine', freq: 840, to: 600, dur: 0.5, vol: 0.02, attack: 0.08 }); noise(d, { dur: 0.45, vol: 0.02, type: 'bandpass', freq: 1200, q: 0.8 }); },
  grumble: d => { tone(d, { freq: 160, to: 120, dur: 0.25, vol: 0.12, type: 'square' }); tone(d, { freq: 140, to: 110, at: 0.22, dur: 0.2, vol: 0.09, type: 'square' }); },
  pop: d => tone(d, { freq: 420, to: 980, dur: 0.12, vol: 0.22, type: 'triangle' }),
  // the newcomer chain opened a button (game/guide-chain.js): a bright two-note "ting"
  guide_unlock: d => { tone(d, { freq: 1319, dur: 0.16, vol: 0.16, type: 'triangle' }); tone(d, { freq: 1976, at: 0.08, dur: 0.32, vol: 0.12, type: 'triangle' }); },
  // Vẹt Lắm Mồm squawks (a word bubble, a crash)
  parrot: d => { tone(d, { freq: 1500, to: 2300, dur: 0.07, vol: 0.09, type: 'square' }); tone(d, { freq: 2100, to: 1300, at: 0.08, dur: 0.09, vol: 0.08, type: 'square' }); },
  coin: d => { tone(d, { freq: 988, dur: 0.09, vol: 0.18, type: 'square' }); tone(d, { freq: 1319, at: 0.08, dur: 0.22, vol: 0.18, type: 'square' }); },
  success: d => [523, 659, 784].forEach((f, i) => tone(d, { freq: f, at: i * 0.07, dur: 0.22, vol: 0.2, type: 'triangle' })),
  // Phóng sinh (raid-farewell.js): two soft hops, a bird's trill, a rising chime as it flies off
  farewell: d => {
    [0, 0.18].forEach(at => tone(d, { freq: 392, to: 523, at, dur: 0.1, vol: 0.14, type: 'triangle' }));
    [1568, 1976, 1568, 2349].forEach((f, i) => tone(d, { freq: f, to: f * 1.12, at: 0.4 + i * 0.07, dur: 0.07, vol: 0.07, type: 'sine' }));
    tone(d, { freq: 784, to: 1568, at: 0.7, dur: 0.6, vol: 0.09, type: 'sine' });
  },
  notify: d => { tone(d, { freq: 1047, dur: 0.6, vol: 0.14 }); tone(d, { freq: 1568, at: 0.01, dur: 0.45, vol: 0.06 }); },
  // Xa Xỉ (game/flair/luxe-moments.js, luxe-looks.js): a richer fanfare with bells for an unlock, a shimmer up the
  // scale when one is tried on, a two-note chime for an entrance, coins jingling, a wing beat, the carpet unrolling
  luxe_unlock: d => {
    [523, 659, 784, 1047].forEach((f, i) => tone(d, { freq: f, at: i * 0.09, dur: i === 3 ? 0.8 : 0.18, vol: 0.2, type: 'triangle' }));
    [2093, 2637, 3136].forEach((f, i) => tone(d, { freq: f, at: 0.36 + i * 0.07, dur: 0.9, vol: 0.06, type: 'sine' }));
    tone(d, { freq: 262, at: 0.27, dur: 0.9, vol: 0.12, type: 'sine' }); tone(d, { freq: 392, at: 0.27, dur: 0.9, vol: 0.07, type: 'sine' });
    noise(d, { at: 0.36, dur: 0.5, vol: 0.05, type: 'highpass', freq: 6000 });
  },
  luxe_try: d => {
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(d, { freq: f, at: i * 0.05, dur: 0.3, vol: 0.08, type: 'sine' }));
    noise(d, { dur: 0.45, vol: 0.04, type: 'highpass', freq: 4000, to: 9000 });
  },
  luxe_enter: d => { tone(d, { freq: 1568, dur: 0.3, vol: 0.12, type: 'sine' }); tone(d, { freq: 2093, at: 0.1, dur: 0.5, vol: 0.12, type: 'sine' }); noise(d, { at: 0.08, dur: 0.3, vol: 0.03, type: 'highpass', freq: 7000 }); },
  luxe_crown: d => { tone(d, { freq: 2637, dur: 0.25, vol: 0.1, type: 'sine' }); tone(d, { freq: 1760, at: 0.02, dur: 0.35, vol: 0.06, type: 'triangle' }); },
  luxe_jingle: d => [1976, 2349, 2093, 2637].forEach((f, i) => tone(d, { freq: f, at: i * 0.045 + Math.random() * 0.02, dur: 0.09, vol: 0.05, type: 'square' })),
  luxe_flap: d => noise(d, { dur: 0.16, vol: 0.07, type: 'bandpass', freq: 500, q: 0.8, to: 1100 }),
  luxe_unroll: d => { noise(d, { dur: 0.5, vol: 0.06, type: 'lowpass', freq: 300, to: 900 }); tone(d, { freq: 1568, at: 0.45, dur: 0.25, vol: 0.07, type: 'sine' }); },
  luxe_pop: d => { noise(d, { dur: 0.12, vol: 0.12, type: 'lowpass', freq: 700 }); [1319, 1760].forEach((f, i) => tone(d, { freq: f, at: 0.05 + i * 0.05, dur: 0.2, vol: 0.05, type: 'triangle' })); },
  // Tips: a secret found (game/tips.js) — two bright bell notes and a sparkle
  secret: d => {
    tone(d, { freq: 1319, dur: 0.16, vol: 0.12, type: 'triangle' });
    tone(d, { freq: 1976, at: 0.1, dur: 0.32, vol: 0.12, type: 'triangle' });
    [0.24, 0.3, 0.36].forEach((at, i) => tone(d, { freq: 2637 + i * 330, at, dur: 0.1, vol: 0.04 }));
  },
  error: d => { tone(d, { freq: 196, dur: 0.12, vol: 0.14, type: 'square' }); tone(d, { freq: 156, at: 0.12, dur: 0.18, vol: 0.14, type: 'square' }); },
  // Làng toys (game/world-toys.js): a springy trampoline "boing", the chest's creak then a sparkle
  boing: d => { tone(d, { freq: 220, to: 660, glide: 0.18, dur: 0.22, vol: 0.14, type: 'triangle' }); tone(d, { freq: 660, to: 330, glide: 0.2, at: 0.2, dur: 0.2, vol: 0.08, type: 'sine' }); },
  // An ice block cracking and falling to shards (hit-react.js freeze): a dry crack, a glassy ring, tiny pieces tinkling down
  hit_freeze_crack: d => {
    noise(d, { dur: 0.04, vol: 0.26, type: 'highpass', freq: 3200 });
    tone(d, { freq: 2400, to: 900, glide: 0.08, dur: 0.1, vol: 0.09, type: 'triangle' });
    [0.07, 0.11, 0.17, 0.22].forEach((at, i) => tone(d, { freq: 2100 + i * 380, at, dur: 0.07, vol: 0.05, type: 'sine' }));
    noise(d, { at: 0.05, dur: 0.18, vol: 0.08, type: 'bandpass', freq: 4200, q: 1.4, to: 2400 });
  },
  alarm: d => [0, 0.18, 0.36].forEach(at => tone(d, { freq: 740, to: 988, glide: 0.12, at, dur: 0.15, vol: 0.13, type: 'square' })),
  // Rename / character card used: a rising sweep, then a sparkle
  transform: d => {
    tone(d, { freq: 392, to: 1047, glide: 0.28, dur: 0.3, vol: 0.12, type: 'triangle' });
    [0.3, 0.38, 0.46].forEach((at, i) => tone(d, { freq: 1568 + i * 392, at, dur: 0.18, vol: 0.06 }));
  },
  // Hide and seek: the ninja's change (a puff of air and a little pop), and seeing stars
  poof: d => { noise(d, { dur: 0.32, vol: 0.2, type: 'bandpass', freq: 1800, to: 500 }); tone(d, { freq: 620, to: 260, dur: 0.14, vol: 0.12, type: 'triangle' }); },
  // Hunger: a low tummy rumble (two wobbling growls over a muffled grumble)
  tummy: d => {
    noise(d, { dur: 0.7, vol: 0.12, type: 'lowpass', freq: 160, q: 4, to: 90 });
    tone(d, { freq: 82, to: 110, glide: 0.18, dur: 0.3, vol: 0.12, type: 'triangle' });
    tone(d, { freq: 98, to: 70, at: 0.3, glide: 0.3, dur: 0.4, vol: 0.1, type: 'triangle' });
  },
  dizzy: d => [0, 0.13, 0.26, 0.39].forEach((at, i) => tone(d, { freq: 1175 - i * 90, to: 1320 - i * 90, at, dur: 0.11, vol: 0.07, type: 'sine' })),
  // Race skills (game/race/index.js): a speed-up, a leap, bamboo crunched, a splash
  zoom: d => { tone(d, { freq: 330, to: 700, glide: 0.18, dur: 0.24, vol: 0.1, type: 'triangle' }); noise(d, { dur: 0.2, vol: 0.06, type: 'bandpass', freq: 1200, to: 2400 }); },
  whoosh: d => noise(d, { dur: 0.28, vol: 0.14, type: 'bandpass', freq: 700, to: 2600 }),
  crunch: d => [0, 0.11, 0.22].forEach(at => noise(d, { at, dur: 0.06, vol: 0.15, type: 'bandpass', freq: 1500, q: 2 })),
  splash: d => { noise(d, { dur: 0.4, vol: 0.16, type: 'lowpass', freq: 1400, to: 300 }); tone(d, { freq: 320, to: 120, dur: 0.16, vol: 0.06, type: 'sine' }); },
  // Ghost event (game/ghost-zap.js): the electric zap, the ghost's wobbly "hú", the camera flash, the ghost gone
  zap: d => {
    [0, 0.06, 0.12, 0.2].forEach((at, i) => tone(d, { freq: 95 + i * 18, at, dur: 0.07, vol: 0.09, type: 'square', detune: 20 }));
    noise(d, { dur: 0.36, vol: 0.12, type: 'bandpass', freq: 3200, q: 3, to: 1800 });
  },
  ghost: d => { tone(d, { freq: 520, to: 330, glide: 0.5, dur: 0.6, vol: 0.08, attack: 0.08, type: 'sine', detune: 15 }); tone(d, { freq: 470, to: 300, at: 0.08, glide: 0.5, dur: 0.6, vol: 0.05, type: 'triangle' }); },
  // A ghost after me: a low thump-thump (ghost-zap.js plays it faster as the ghost closes in)
  heartbeat: d => { tone(d, { freq: 62, to: 48, glide: 0.1, dur: 0.12, vol: 0.2, type: 'sine' }); tone(d, { freq: 58, to: 44, glide: 0.1, at: 0.16, dur: 0.11, vol: 0.14, type: 'sine' }); },
  charge: d => { tone(d, { freq: 180, to: 720, glide: 0.4, dur: 0.42, vol: 0.06, type: 'square', detune: 25 }); noise(d, { dur: 0.4, vol: 0.05, type: 'bandpass', freq: 2400, q: 4 }); },
  flash: d => { tone(d, { freq: 1800, to: 3600, glide: 0.08, dur: 0.1, vol: 0.06, type: 'triangle' }); noise(d, { at: 0.06, dur: 0.08, vol: 0.2, freq: 3000 }); },
  banish: d => {
    noise(d, { dur: 0.3, vol: 0.16, type: 'bandpass', freq: 2000, to: 400 });
    [0.15, 0.24, 0.33].forEach((at, i) => tone(d, { freq: 784 + i * 262, at, dur: 0.16, vol: 0.08, type: 'triangle' }));
  },
  // A short tick (countdown, build rotate, raid lure)
  tick: d => tone(d, { freq: 1320, dur: 0.04, vol: 0.07, type: 'square' }),
  // Chồn Hôi Xì Hơi (game/skunk-stink.js): the "uh-oh" before a spray, the toot of the spray, a yuck,
  // a fly buzzing round a stinky player, a skunk dozing off
  skunk_warn: d => { tone(d, { freq: 660, to: 620, dur: 0.16, vol: 0.1, type: 'triangle' }); tone(d, { freq: 520, to: 470, at: 0.2, dur: 0.22, vol: 0.1, type: 'triangle' }); },
  skunk_spray: d => {
    noise(d, { dur: 0.5, vol: 0.16, type: 'lowpass', freq: 900, q: 3, to: 220 });
    tone(d, { freq: 120, to: 70, glide: 0.45, dur: 0.5, vol: 0.1, type: 'square', detune: 30 });
  },
  yuck: d => { tone(d, { freq: 300, to: 180, dur: 0.22, vol: 0.1, type: 'square' }); tone(d, { freq: 240, to: 150, at: 0.12, dur: 0.2, vol: 0.06, type: 'triangle' }); },
  buzz: d => { tone(d, { freq: 210, to: 240, dur: 0.4, vol: 0.03, type: 'square', detune: 40, attack: 0.05 }); tone(d, { freq: 230, to: 200, at: 0.15, dur: 0.35, vol: 0.025, type: 'square', attack: 0.05 }); },
  skunk_calm: d => [784, 659, 523].forEach((f, i) => tone(d, { freq: f, at: i * 0.12, dur: 0.24, vol: 0.08, type: 'triangle' })),
  // Khỉ Rải Vỏ Chuối (game/banana-peel.js): the slide-whistle of a slip, landing on your back
  slip: d => { tone(d, { freq: 1400, to: 380, glide: 0.32, dur: 0.34, vol: 0.09, type: 'triangle' }); noise(d, { dur: 0.18, vol: 0.06, type: 'bandpass', freq: 2600, to: 900 }); },
  // Đua Mây (game/lane-race; the kart_ names stay: recorded files and icons are keyed by them): hop, boosts, boxes, hits, the countdown
  kart_hop: d => tone(d, { freq: 300, to: 520, dur: 0.1, vol: 0.08, type: 'triangle' }),
  kart_box: d => { // an item box bursts: a pop, then a bright rising two-note sparkle
    noise(d, { dur: 0.07, vol: 0.1, type: 'bandpass', freq: 1400, to: 3200, q: 1.2 });
    tone(d, { freq: 520, to: 1040, dur: 0.1, vol: 0.12, type: 'triangle' });
    tone(d, { freq: 1319, at: 0.08, dur: 0.09, vol: 0.07, type: 'square' });
    tone(d, { freq: 1976, at: 0.15, dur: 0.14, vol: 0.06, type: 'triangle' });
  },
  kart_whiff: d => noise(d, { dur: 0.16, vol: 0.08, type: 'bandpass', freq: 2400, to: 700 }),
  // Thunder (the storm, game/sky-life.js): a mid-band crack and a rumble that still has body at 400-900 Hz, so small speakers play it
  kart_thunder: d => {
    noise(d, { dur: 0.12, vol: 0.14, type: 'bandpass', freq: 2200, to: 700, q: 0.8 });
    noise(d, { dur: 0.9, vol: 0.2, type: 'lowpass', freq: 900, to: 160, at: 0.04 });
    tone(d, { freq: 140, to: 70, dur: 0.7, vol: 0.1, type: 'triangle', at: 0.05 });
  },
  kart_warn: d => [0, 0.14].forEach(at => tone(d, { freq: 980, at, dur: 0.09, vol: 0.07, type: 'square' })),
  // A slide whistle down (a peel), a "trúng rồi" ding (my hit)
  kart_slide: d => tone(d, { freq: 1500, to: 300, glide: 0.5, dur: 0.55, vol: 0.12, type: 'sine' }),
  kart_ding: d => { tone(d, { freq: 1047, dur: 0.1, vol: 0.12, type: 'triangle' }); tone(d, { freq: 1568, at: 0.09, dur: 0.22, vol: 0.12, type: 'triangle' }); },
  kart_egg: d => { noise(d, { dur: 0.18, vol: 0.16, type: 'lowpass', freq: 900, to: 200 }); tone(d, { freq: 180, to: 70, dur: 0.16, vol: 0.14, type: 'sine' }); },
  kart_zap: d => { noise(d, { dur: 0.35, vol: 0.12, type: 'bandpass', freq: 3000, to: 600 }); tone(d, { freq: 1800, to: 200, dur: 0.3, vol: 0.08, type: 'square' }); },
  kart_hit: d => { noise(d, { dur: 0.12, vol: 0.15, type: 'lowpass', freq: 700, to: 150 }); tone(d, { freq: 160, to: 70, dur: 0.12, vol: 0.13, type: 'sine' }); },
  // The countdown: a beep each second, a higher one at the green light
  kart_count: d => tone(d, { freq: 660, dur: 0.16, vol: 0.12, type: 'square' }),
  kart_go: d => tone(d, { freq: 1320, dur: 0.4, vol: 0.13, type: 'square' }),
  thud: d => { noise(d, { dur: 0.2, vol: 0.16, type: 'lowpass', freq: 500, to: 120 }); tone(d, { freq: 140, to: 60, dur: 0.18, vol: 0.14, type: 'sine' }); },
  // Gấu Trúc Hắt Xì (game/panda-sneeze.js): the breath in of "Ha…", the big sneeze, a tiny one into a tissue
  ha: d => { noise(d, { dur: 0.35, vol: 0.05, type: 'bandpass', freq: 600, q: 2, to: 1400 }); tone(d, { freq: 330, to: 440, dur: 0.3, vol: 0.05, type: 'triangle', attack: 0.08 }); },
  achoo: d => { noise(d, { dur: 0.4, vol: 0.2, type: 'highpass', freq: 1500, to: 700 }); tone(d, { freq: 560, to: 180, dur: 0.22, vol: 0.12, type: 'square' }); },
  achoo_small: d => { noise(d, { dur: 0.18, vol: 0.08, type: 'highpass', freq: 2400 }); tone(d, { freq: 880, to: 520, dur: 0.14, vol: 0.07, type: 'triangle' }); },

  /* Skill and hit sounds (the shared skill library: `skill_<element>_<phase>`, `hit_<kind>`; each mode just plays the
     name). All synth, layered tone + noise with filter sweeps; the family list is SKILL_SOUNDS below. */
  // hoa (fire): a rising flame whoosh; a crackling rush; a fireball boom; a steady roar
  skill_hoa_cast: d => { noise(d, { dur: 0.45, vol: 0.2, type: 'bandpass', freq: 250, q: 0.9, to: 2200 }); tone(d, { type: 'sawtooth', freq: 90, to: 260, dur: 0.4, vol: 0.06, attack: 0.15 }); noise(d, { at: 0.3, dur: 0.15, vol: 0.1, type: 'highpass', freq: 3500 }); },
  skill_hoa_travel: d => { noise(d, { dur: 0.6, vol: 0.16, type: 'lowpass', freq: 1400, to: 500, q: 0.8 }); [0.05, 0.14, 0.2, 0.33, 0.41].forEach(at => noise(d, { at, dur: 0.03, vol: 0.12, type: 'highpass', freq: 3000 + at * 4000 })); tone(d, { type: 'sawtooth', freq: 150, to: 110, dur: 0.6, vol: 0.04 }); },
  skill_hoa_impact: d => { tone(d, { freq: 130, to: 36, dur: 0.55, vol: 0.34, glide: 0.4 }); noise(d, { dur: 0.7, vol: 0.28, type: 'lowpass', freq: 2200, to: 120, q: 0.6 }); noise(d, { at: 0.02, dur: 0.12, vol: 0.2, type: 'highpass', freq: 2500 }); [0.12, 0.2, 0.3, 0.42].forEach(at => noise(d, { at, dur: 0.04, vol: 0.1, type: 'highpass', freq: 4000 })); },
  skill_hoa_loop: d => { noise(d, { dur: 1, vol: 0.14, type: 'lowpass', freq: 900, to: 650, q: 0.7 }); tone(d, { type: 'sawtooth', freq: 70, to: 62, dur: 1, vol: 0.05, attack: 0.2 }); [0.1, 0.27, 0.45, 0.6, 0.83].forEach(at => noise(d, { at, dur: 0.03, vol: 0.09, type: 'highpass', freq: 3500 })); },
  // thuy (water): bubbling rise; a flowing swell; a splash; a rushing stream
  skill_thuy_cast: d => { noise(d, { dur: 0.4, vol: 0.1, type: 'bandpass', freq: 500, q: 1, to: 1600 }); [0, 0.07, 0.15, 0.24].forEach((at, i) => tone(d, { freq: 300 + i * 160, to: 520 + i * 260, dur: 0.1, vol: 0.12, at })); },
  skill_thuy_travel: d => { noise(d, { dur: 0.6, vol: 0.14, type: 'bandpass', freq: 800, q: 1.2, to: 1300 }); tone(d, { freq: 420, to: 640, dur: 0.5, vol: 0.04, attack: 0.15 }); },
  skill_thuy_impact: d => { noise(d, { dur: 0.6, vol: 0.28, type: 'lowpass', freq: 4000, to: 350, q: 0.5 }); noise(d, { dur: 0.1, vol: 0.18, type: 'highpass', freq: 2500 }); tone(d, { freq: 200, to: 60, dur: 0.3, vol: 0.2 }); [0.1, 0.2, 0.32].forEach((at, i) => tone(d, { freq: 700 + i * 200, to: 1200 + i * 300, dur: 0.07, vol: 0.08, at })); },
  skill_thuy_loop: d => { noise(d, { dur: 1, vol: 0.15, type: 'bandpass', freq: 900, q: 0.7, to: 1100 }); noise(d, { dur: 1, vol: 0.06, type: 'highpass', freq: 3500 }); [0.15, 0.45, 0.7].forEach(at => tone(d, { freq: 500, to: 900, dur: 0.08, vol: 0.06, at })); },
  // kim (metal): a drawn blade's shing; a whistling blade; a clang with a crack; a shimmering ring
  skill_kim_cast: d => { noise(d, { dur: 0.3, vol: 0.12, type: 'highpass', freq: 4000, to: 9000 }); [2400, 3600, 5100].forEach((f, i) => tone(d, { type: 'triangle', freq: f, to: f * 1.01, dur: 0.5 - i * 0.1, vol: 0.07, at: 0.04 })); },
  skill_kim_travel: d => { noise(d, { dur: 0.5, vol: 0.12, type: 'bandpass', freq: 3500, q: 5, to: 2200 }); tone(d, { freq: 2600, to: 1800, dur: 0.5, vol: 0.05, type: 'sine' }); },
  skill_kim_impact: d => { noise(d, { dur: 0.05, vol: 0.28, type: 'highpass', freq: 2000 }); [520, 1330, 2210, 3300].forEach((f, i) => tone(d, { type: 'triangle', freq: f, dur: 0.6 - i * 0.1, vol: 0.14 - i * 0.02 })); tone(d, { freq: 160, to: 70, dur: 0.15, vol: 0.2 }); },
  skill_kim_loop: d => { [1760, 2640, 3520].forEach((f, i) => tone(d, { type: 'triangle', freq: f, detune: i * 7, dur: 1, vol: 0.05, attack: 0.25 })); noise(d, { dur: 1, vol: 0.04, type: 'highpass', freq: 6000 }); },
  // moc (wood): creaking growth; leaves rustling past; a vine snap and a branch knock; swaying foliage
  skill_moc_cast: d => { tone(d, { type: 'sawtooth', freq: 140, to: 320, dur: 0.4, vol: 0.05, attack: 0.1 }); noise(d, { dur: 0.45, vol: 0.12, type: 'bandpass', freq: 1800, q: 1.5, to: 3200 }); tone(d, { freq: 520, to: 780, dur: 0.12, vol: 0.08, at: 0.28, type: 'triangle' }); },
  skill_moc_travel: d => { noise(d, { dur: 0.55, vol: 0.14, type: 'bandpass', freq: 2600, q: 1.1, to: 1800 }); [0.05, 0.19, 0.3, 0.44].forEach(at => noise(d, { at, dur: 0.05, vol: 0.08, type: 'highpass', freq: 5000 })); },
  skill_moc_impact: d => { noise(d, { dur: 0.04, vol: 0.3, type: 'bandpass', freq: 2400, q: 1.5 }); tone(d, { freq: 420, to: 130, dur: 0.1, vol: 0.2, type: 'triangle' }); tone(d, { freq: 190, to: 110, dur: 0.14, vol: 0.2, at: 0.03 }); noise(d, { at: 0.06, dur: 0.3, vol: 0.12, type: 'bandpass', freq: 2200, q: 1, to: 900 }); },
  skill_moc_loop: d => { noise(d, { dur: 1, vol: 0.13, type: 'bandpass', freq: 2300, q: 0.9, to: 3000 }); tone(d, { type: 'sine', freq: 180, to: 210, dur: 1, vol: 0.04, attack: 0.3 }); [0.2, 0.55, 0.8].forEach(at => noise(d, { at, dur: 0.06, vol: 0.06, type: 'highpass', freq: 5500 })); },
  // tho (earth): a low rumble rising; rolling stone; a crunching crash; grinding
  skill_tho_cast: d => { tone(d, { freq: 45, to: 95, dur: 0.5, vol: 0.28, attack: 0.15 }); noise(d, { dur: 0.5, vol: 0.2, type: 'lowpass', freq: 250, to: 800, q: 0.7 }); noise(d, { at: 0.35, dur: 0.1, vol: 0.12, type: 'bandpass', freq: 900 }); },
  skill_tho_travel: d => { noise(d, { dur: 0.6, vol: 0.2, type: 'lowpass', freq: 500, to: 300 }); tone(d, { freq: 65, to: 52, dur: 0.6, vol: 0.12 }); [0.04, 0.17, 0.26, 0.4, 0.5].forEach(at => noise(d, { at, dur: 0.05, vol: 0.12, type: 'lowpass', freq: 1200 })); },
  skill_tho_impact: d => { tone(d, { freq: 100, to: 32, dur: 0.5, vol: 0.38, glide: 0.35 }); noise(d, { dur: 0.08, vol: 0.28, type: 'lowpass', freq: 1800, to: 300 }); [0.05, 0.1, 0.17, 0.26, 0.37].forEach((at, i) => noise(d, { at, dur: 0.07, vol: 0.2 - i * 0.025, type: 'bandpass', freq: 700 + (i % 2) * 600, q: 1.2 })); },
  skill_tho_loop: d => { noise(d, { dur: 1, vol: 0.2, type: 'lowpass', freq: 350, to: 250, q: 0.9 }); tone(d, { type: 'sawtooth', freq: 48, to: 55, dur: 1, vol: 0.07, attack: 0.25 }); [0.1, 0.4, 0.7].forEach(at => noise(d, { at, dur: 0.09, vol: 0.1, type: 'bandpass', freq: 1000, q: 1.5 })); },
  // wind: a rising gust; a whistle; a burst; a howl
  skill_wind_cast: d => { noise(d, { dur: 0.5, vol: 0.2, type: 'bandpass', freq: 350, q: 1.3, to: 2600 }); tone(d, { freq: 400, to: 900, dur: 0.45, vol: 0.04, attack: 0.2 }); },
  skill_wind_travel: d => { noise(d, { dur: 0.6, vol: 0.14, type: 'bandpass', freq: 1500, q: 7, to: 1100 }); noise(d, { dur: 0.6, vol: 0.08, type: 'highpass', freq: 3000 }); },
  skill_wind_impact: d => { noise(d, { dur: 0.45, vol: 0.28, type: 'bandpass', freq: 2400, q: 0.7, to: 450 }); tone(d, { freq: 140, to: 60, dur: 0.25, vol: 0.18 }); noise(d, { dur: 0.06, vol: 0.2, type: 'highpass', freq: 3000 }); },
  skill_wind_loop: d => { noise(d, { dur: 1, vol: 0.14, type: 'bandpass', freq: 900, q: 4, to: 1500 }); noise(d, { at: 0.4, dur: 0.6, vol: 0.1, type: 'bandpass', freq: 1500, q: 4, to: 800 }); tone(d, { freq: 330, to: 400, dur: 1, vol: 0.03, attack: 0.3 }); },
  // hit sounds, one per hit kind (hitReaction): spin, toss, bump, slow, burn, stall, freeze, shock, blind, stun, knock
  hit_spin: d => { noise(d, { dur: 0.5, vol: 0.12, type: 'bandpass', freq: 800, q: 2, to: 2000 }); [0, 0.12, 0.24, 0.36].forEach((at, i) => tone(d, { freq: 500 + (i % 2) * 300, to: 800 - (i % 2) * 300, dur: 0.12, vol: 0.09, at, type: 'triangle' })); },
  hit_toss: d => { noise(d, { dur: 0.3, vol: 0.18, type: 'bandpass', freq: 400, q: 1, to: 2500 }); tone(d, { freq: 220, to: 700, dur: 0.3, vol: 0.14 }); tone(d, { freq: 500, to: 180, dur: 0.18, vol: 0.12, at: 0.28 }); },
  hit_bump: d => { noise(d, { dur: 0.12, vol: 0.2, type: 'lowpass', freq: 800, to: 150 }); tone(d, { freq: 170, to: 55, dur: 0.18, vol: 0.28 }); tone(d, { freq: 320, to: 200, dur: 0.06, vol: 0.1, type: 'triangle' }); },
  hit_slow: d => { tone(d, { freq: 520, to: 110, dur: 0.6, vol: 0.12, type: 'sawtooth', glide: 0.55 }); tone(d, { freq: 530, to: 100, dur: 0.6, vol: 0.1, type: 'square', glide: 0.55 }); noise(d, { dur: 0.5, vol: 0.12, type: 'lowpass', freq: 900, to: 150, q: 1.5 }); },
  hit_burn: d => { noise(d, { dur: 0.45, vol: 0.2, type: 'highpass', freq: 3500, to: 1800 }); noise(d, { dur: 0.25, vol: 0.18, type: 'bandpass', freq: 500, q: 1, to: 1800 }); [0.08, 0.17, 0.26].forEach(at => noise(d, { at, dur: 0.03, vol: 0.12, type: 'highpass', freq: 4500 })); tone(d, { freq: 800, to: 380, dur: 0.18, vol: 0.06, type: 'square' }); },
  hit_stall: d => { [0, 0.09, 0.2, 0.34].forEach((at, i) => tone(d, { type: 'square', freq: 180 - i * 28, to: 120 - i * 22, dur: 0.07 + i * 0.01, vol: 0.12, at })); tone(d, { freq: 120, to: 35, dur: 0.4, vol: 0.18, at: 0.3 }); noise(d, { at: 0.3, dur: 0.3, vol: 0.08, type: 'lowpass', freq: 400, to: 100 }); },
  hit_freeze: d => { noise(d, { dur: 0.12, vol: 0.2, type: 'highpass', freq: 6000 }); [0, 0.03, 0.06, 0.1].forEach((at, i) => tone(d, { freq: 2600 + i * 700, to: 3400 + i * 500, dur: 0.05, vol: 0.07, at })); [0.2, 0.23, 0.27, 0.31, 0.37].forEach((at, i) => { noise(d, { at, dur: 0.05, vol: 0.2, type: 'highpass', freq: 5000 + i * 700 }); tone(d, { freq: 2000 + (i * 997) % 2800, dur: 0.18, vol: 0.06, at, type: 'triangle' }); }); noise(d, { at: 0.2, dur: 0.25, vol: 0.1, type: 'bandpass', freq: 3500, q: 0.8 }); },
  hit_shock: d => { noise(d, { dur: 0.45, vol: 0.2, type: 'highpass', freq: 2500 }); for (let i = 0; i < 9; i++) tone(d, { type: 'square', freq: 700 + (i * 487) % 1900, to: 300 + (i * 211) % 700, dur: 0.035, vol: 0.09, at: i * 0.045 }); tone(d, { type: 'sawtooth', freq: 120, dur: 0.4, vol: 0.08 }); tone(d, { type: 'square', freq: 2400, to: 150, dur: 0.18, vol: 0.1 }); },
  hit_blind: d => { noise(d, { dur: 0.12, vol: 0.22, type: 'highpass', freq: 3000, to: 9000 }); tone(d, { freq: 2200, to: 3300, dur: 0.1, vol: 0.12, type: 'sine' }); tone(d, { freq: 3300, to: 1800, dur: 0.45, vol: 0.06, at: 0.1, type: 'sine' }); noise(d, { at: 0.08, dur: 0.4, vol: 0.1, type: 'bandpass', freq: 5000, q: 1, to: 1200 }); },
  hit_stun: d => { noise(d, { dur: 0.1, vol: 0.18, type: 'lowpass', freq: 900, to: 200 }); tone(d, { freq: 210, to: 70, dur: 0.15, vol: 0.24 }); [0.14, 0.26, 0.38].forEach((at, i) => { tone(d, { freq: 1040 + i * 150, dur: 0.14, vol: 0.09, at, type: 'triangle' }); tone(d, { freq: 1320 + i * 190, dur: 0.1, vol: 0.05, at: at + 0.04, type: 'sine' }); }); },
  hit_knock: d => { noise(d, { dur: 0.06, vol: 0.3, type: 'bandpass', freq: 1400, q: 0.9 }); tone(d, { freq: 190, to: 50, dur: 0.22, vol: 0.34 }); noise(d, { at: 0.04, dur: 0.35, vol: 0.18, type: 'bandpass', freq: 500, q: 0.8, to: 2400 }); tone(d, { freq: 110, to: 45, dur: 0.3, vol: 0.18, at: 0.12 }); },
  // Arena (game/arena/index.js): a blow lands, a combo's heavy blow, a mount falls, a perfect dodge
  parry: d => { tone(d, { freq: 1568, to: 2093, glide: 0.08, dur: 0.18, vol: 0.08, type: 'triangle' }); tone(d, { freq: 2637, at: 0.07, dur: 0.22, vol: 0.05, type: 'sine' }); },
  bonk:d => { tone(d, { freq: 220, to: 90, dur: 0.14, vol: 0.2, type: 'triangle' }); noise(d, { dur: 0.08, vol: 0.12, type: 'lowpass', freq: 900 }); },
  clang: d => { tone(d, { freq: 1175, dur: 0.3, vol: 0.1, type: 'square' }); tone(d, { freq: 1568, at: 0.01, dur: 0.22, vol: 0.06, type: 'triangle' }); },
  heavy_thud: d => { tone(d, { freq: 130, to: 55, dur: 0.3, vol: 0.2, type: 'sine' }); noise(d, { dur: 0.25, vol: 0.14, type: 'lowpass', freq: 400, to: 120 }); }, // a mount falls, a heavy blow lands (arena)
  // Comedy gags (game/comedy): the slap's crack, a spin's falling slide whistle, dizzy birds, a banana-leaf
  // smack, a tomato splat, a broom swish, a gust, a kazoo phrase (o.n picks one of 4), a clown horn, the net
  // snapping up, the giant fan's drone, coins spilling, a giggle, a rising slide whistle (trampoline), a mocking "ồ"
  slap: d => {
    noise(d, { dur: 0.045, vol: 0.32, type: 'highpass', freq: 2400 });
    noise(d, { at: 0.008, dur: 0.1, vol: 0.18, type: 'bandpass', freq: 1100, q: 1.4 });
    tone(d, { freq: 540, to: 170, dur: 0.1, vol: 0.09, type: 'triangle' });
  },
  whirl: d => [0, 0.3, 0.6].forEach((at, i) => tone(d, { freq: 1500 - i * 300, to: 900 - i * 260, glide: 0.28, at, dur: 0.3, vol: 0.06 - i * 0.012, type: 'sine' })),
  tweet: d => [0, 0.11, 0.3, 0.41].forEach((at, i) => tone(d, { freq: 2500 + (i % 2) * 500, to: 3300 + (i % 2) * 300, glide: 0.05, at, dur: 0.07, vol: 0.035, type: 'sine' })),
  smack: d => { noise(d, { dur: 0.09, vol: 0.26, type: 'lowpass', freq: 900, to: 300 }); tone(d, { freq: 190, to: 85, dur: 0.12, vol: 0.14, type: 'triangle' }); },
  splat: d => { noise(d, { dur: 0.18, vol: 0.22, type: 'lowpass', freq: 1400, to: 250 }); tone(d, { freq: 300, to: 110, dur: 0.16, vol: 0.1, type: 'sine' }); noise(d, { at: 0.12, dur: 0.12, vol: 0.05, type: 'bandpass', freq: 2200, q: 3 }); },
  sweep: d => noise(d, { dur: 0.34, vol: 0.09, type: 'bandpass', freq: 2600, q: 0.9, to: 4200 }),
  gust: d => { noise(d, { dur: 1.0, vol: 0.13, type: 'lowpass', freq: 300, q: 1.5, to: 1300 }); noise(d, { at: 0.2, dur: 0.7, vol: 0.05, type: 'bandpass', freq: 2200, q: 2, to: 900 }); },
  kazoo: (d, o) => {
    const P = [[392, 440, 392, 330], [349, 392, 440, 523], [523, 440, 392, 294], [330, 330, 392, 262]][(o.n | 0) % 4];
    P.forEach((f, i) => { const at = i * 0.17; tone(d, { freq: f, at, dur: i === 3 ? 0.3 : 0.15, vol: 0.05, type: 'square', attack: 0.02 }); tone(d, { freq: f * 1.01, at, dur: i === 3 ? 0.3 : 0.15, vol: 0.03, type: 'sawtooth', attack: 0.02 }); });
  },
  horn: d => { tone(d, { freq: 330, to: 300, dur: 0.22, vol: 0.09, type: 'square' }); tone(d, { freq: 415, to: 380, dur: 0.22, vol: 0.06, type: 'square' }); },
  netSnap: d => { noise(d, { dur: 0.16, vol: 0.2, type: 'bandpass', freq: 900, q: 1, to: 4000 }); tone(d, { freq: 240, to: 900, glide: 0.14, dur: 0.16, vol: 0.08, type: 'triangle' }); },
  fanHum: d => { tone(d, { freq: 82, dur: 0.9, vol: 0.07, type: 'triangle', attack: 0.15 }); noise(d, { dur: 0.9, vol: 0.06, type: 'lowpass', freq: 700, q: 0.8 }); },
  spill: d => [0, 0.06, 0.13, 0.19, 0.27].forEach((at, i) => tone(d, { freq: 1760 + ((i * 7) % 5) * 220, at, dur: 0.09, vol: 0.05, type: 'triangle' })),
  giggle: d => [0, 0.1, 0.2, 0.3, 0.42].forEach((at, i) => tone(d, { freq: 620 + (i % 2) * 140 - i * 20, to: 560 + (i % 2) * 120, at, dur: 0.08, vol: 0.05, type: 'triangle', attack: 0.015 })),
  slideUp: d => tone(d, { freq: 300, to: 1500, glide: 0.45, dur: 0.48, vol: 0.06, type: 'sine' }),
  // a raid gone wrong (caught, out of time): "wah wah wah waaah"
  sad_trombone: d => {
    [392, 370, 349].forEach((f, i) => tone(d, { freq: f, to: f * 0.97, glide: 0.15, at: i * 0.2, dur: 0.18, vol: 0.08, type: 'triangle' }));
    tone(d, { freq: 330, to: 294, glide: 0.45, at: 0.6, dur: 0.5, vol: 0.09, type: 'triangle' });
  },
  mock: d => { tone(d, { freq: 392, to: 523, glide: 0.18, dur: 0.24, vol: 0.05, type: 'triangle', attack: 0.04 }); tone(d, { freq: 523, to: 349, glide: 0.3, at: 0.24, dur: 0.34, vol: 0.05, type: 'triangle' }); },
  // Hộp Quà Bất Ổn (game/boxes/box-open.js; from the prototype room's sounds). `o` = the cue's own numbers:
  // the box lands (big: a heavier one), one rattle (k: how hard it shakes now), a drum roll under the shake of
  // Hộp Vàng and up (dur), the top box floating up (dur), the lid popping (big: the tier, 0..3), the reveal run
  // (tier: longer for higher tiers), the rarity stamp on the card, the top tier's fanfare
  box_thud: (d, { big = false } = {}) => {
    tone(d, { freq: big ? 150 : 190, to: big ? 55 : 80, dur: big ? 0.3 : 0.18, vol: big ? 0.22 : 0.16, type: 'sine' });
    noise(d, { dur: big ? 0.22 : 0.12, vol: big ? 0.12 : 0.07, type: 'lowpass', freq: 600, to: 120 });
  },
  // Coin juice (game/coin-juice.js): each coin landing in the HUD counter ticks one step up a pentatonic run
  // (k = how many landed before it in this burst, up to 12 notes); the burst when coins spring out; the gold rain
  coin_tick: (d, { k = 0 } = {}) => {
    const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
    const f = 1175 * Math.pow(2, STEPS[Math.min(STEPS.length - 1, Math.max(0, k | 0))] / 12);
    tone(d, { freq: f, dur: 0.04, vol: 0.06, type: 'square' });
    tone(d, { freq: f * 2, at: 0.012, dur: 0.03, vol: 0.025, type: 'triangle' });
  },
  coin_burst: d => {
    noise(d, { dur: 0.07, vol: 0.07, type: 'highpass', freq: 3200 });
    tone(d, { freq: 988, at: 0.01, dur: 0.07, vol: 0.12, type: 'square' });
    tone(d, { freq: 1319, at: 0.07, dur: 0.16, vol: 0.12, type: 'square' });
  },
  // Gom Xèng (game/linh-pen/gom-xu.js): the chest's lid bursts (a wooden knock and a puff), each coin that lands clinks a step higher
  // (k 0..1 across the burst, a major run), the last coin ends with a "cha-ching" (two bright bells and a drawer ring)
  gom_open: d => {
    tone(d, { freq: 210, to: 90, glide: 0.12, dur: 0.16, vol: 0.2, type: 'sine' });
    noise(d, { dur: 0.1, vol: 0.09, type: 'bandpass', freq: 900, q: 1.2 });
    tone(d, { freq: 1175, at: 0.05, dur: 0.1, vol: 0.07, type: 'triangle' });
  },
  gom_clink: (d, { k = 0 } = {}) => {
    const STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
    const f = 1319 * Math.pow(2, STEPS[Math.min(STEPS.length - 1, Math.max(0, Math.round(k * (STEPS.length - 1))))] / 12);
    tone(d, { freq: f, dur: 0.07, vol: 0.1, type: 'square' });
    tone(d, { freq: f * 2.01, at: 0.008, dur: 0.12, vol: 0.05, type: 'triangle' });
    noise(d, { dur: 0.015, vol: 0.03, type: 'highpass', freq: 6000 });
  },
  gom_chaching: (d, { big = false } = {}) => {
    noise(d, { dur: 0.04, vol: 0.08, type: 'highpass', freq: 4500 });
    tone(d, { freq: 1568, dur: 0.1, vol: 0.14, type: 'square' });
    tone(d, { freq: 2093, at: 0.09, dur: big ? 0.5 : 0.32, vol: 0.14, type: 'square' });
    tone(d, { freq: 4186, at: 0.09, dur: big ? 0.45 : 0.26, vol: 0.05, type: 'triangle' });
    if (big) tone(d, { freq: 2637, at: 0.2, dur: 0.45, vol: 0.09, type: 'triangle' });
  },
  gold_rain: d => {
    [784, 988, 1175, 1319, 1568, 1976, 2349].forEach((f, i) => tone(d, { freq: f, at: i * 0.09, dur: 0.18, vol: 0.12, type: 'triangle' }));
    for (let i = 0; i < 6; i++) noise(d, { at: 0.1 + i * 0.2, dur: 0.12, vol: 0.04, type: 'highpass', freq: 6000 + i * 300 });
    tone(d, { freq: 523, at: 0.6, dur: 0.8, vol: 0.1, type: 'sine' });
  },
  // Photo together: a tick for 3-2-1 (k 0..1 rises), the shutter of the picture
  photo_tick: (d, { k = 0 } = {}) => {
    tone(d, { freq: 660 + 220 * k, dur: 0.09, vol: 0.1, type: 'square' });
  },
  shutter: d => {
    noise(d, { dur: 0.05, vol: 0.14, type: 'highpass', freq: 3000 });
    tone(d, { freq: 1200, to: 500, glide: 0.04, dur: 0.06, vol: 0.08, type: 'square' });
    noise(d, { dur: 0.07, vol: 0.1, type: 'bandpass', freq: 1800, q: 1.5, at: 0.07 });
    tone(d, { freq: 880, dur: 0.14, vol: 0.06, type: 'triangle', at: 0.16 });
  },
  box_tick: (d, { k = 0 } = {}) => {
    noise(d, { dur: 0.045, vol: 0.05 + 0.07 * k, type: 'bandpass', freq: 900 + 1400 * k, q: 2.5 });
    tone(d, { freq: 300 + 260 * k, dur: 0.05, vol: 0.035 + 0.035 * k, type: 'square' });
  },
  box_roll: (d, { dur = 1 } = {}) => {
    let at = 0, gap = 0.11; // hits closer and closer together, louder and louder (a toy snare)
    while (at < dur) {
      const k = at / dur;
      noise(d, { at, dur: 0.06, vol: 0.03 + 0.08 * k, type: 'bandpass', freq: 1800, q: 0.8 });
      tone(d, { at, freq: 140 + 40 * k, dur: 0.06, vol: 0.03 + 0.04 * k, type: 'triangle' });
      at += gap; gap = Math.max(0.035, gap * 0.93);
    }
  },
  box_rise: (d, { dur = 0.6 } = {}) => {
    tone(d, { freq: 220, to: 880, glide: dur, dur, vol: 0.07, type: 'triangle', attack: 0.08 });
    noise(d, { dur, vol: 0.04, type: 'bandpass', freq: 500, to: 3000, q: 1.2 });
  },
  box_pop: (d, { big = 0 } = {}) => {
    tone(d, { freq: 420, to: 1100, dur: 0.14, vol: 0.18, type: 'triangle' });
    noise(d, { dur: 0.08, vol: 0.1, type: 'highpass', freq: 2200 });
    if (big) {
      tone(d, { freq: 120, to: 45, dur: 0.45 + big * 0.1, vol: 0.15 + big * 0.02, type: 'sine' });
      noise(d, { dur: 0.4 + big * 0.1, vol: 0.1 + big * 0.02, type: 'lowpass', freq: 900, to: 150 });
    }
  },
  box_chime: (d, { tier = 0 } = {}) => {
    const step = n => 523.25 * Math.pow(2, n / 12), MAJOR = [0, 4, 7, 12, 16, 19, 24, 28];
    const notes = MAJOR.slice(0, 3 + tier * 1.5 | 0);
    notes.forEach((n, i) => tone(d, { freq: step(n), at: 0.06 + i * 0.075, dur: i === notes.length - 1 ? 0.5 : 0.2, vol: 0.12, type: 'triangle' }));
    [0, 1, 2].slice(0, tier + 1).forEach(i => tone(d, { freq: step(36 + i * 4), at: 0.1 + notes.length * 0.075 + i * 0.06, dur: 0.12, vol: 0.035 }));
  },
  box_stamp: d => { noise(d, { dur: 0.07, vol: 0.12, type: 'lowpass', freq: 800 }); tone(d, { freq: 200, to: 120, dur: 0.1, vol: 0.1, type: 'square' }); },
  box_fanfare: d => {
    const step = n => 523.25 * Math.pow(2, n / 12);
    [0, 4, 7, 12].forEach((n, i) => tone(d, { freq: step(n), at: i * 0.12, dur: i === 3 ? 0.75 : 0.2, vol: 0.16, type: 'triangle' }));
    [7, 12, 16].forEach((n, i) => tone(d, { freq: step(n), at: 0.5 + i * 0.02, dur: 0.7, vol: 0.05, type: 'square' }));
    tone(d, { freq: step(-12), at: 0.36, dur: 0.8, vol: 0.1, type: 'sine' });
  },
  // Đột Nhập Bất Ổn (game/raid): a precious animal's coin (tiny, often: pitch arg.k 0..1 so a pen sounds
  // like a little tune), the Hũ Xèng emptied, an egg cracking, an egg hatching (arg.tier 1..3: bigger)
  jar_burst: d => {
    [0, 0.06, 0.12, 0.2, 0.3, 0.42].forEach((at, i) => tone(d, { freq: 1319 + i * 180, at, dur: 0.08, vol: 0.09, type: 'square' }));
    tone(d, { freq: 523, at: 0.05, dur: 0.4, vol: 0.12, type: 'triangle' }); tone(d, { freq: 784, at: 0.18, dur: 0.5, vol: 0.1, type: 'triangle' });
  },
  // a shell tick with a little light in it: it rises with each crack stage (k 0..1)
  egg_crack: (d, a) => { const k = a.k || 0; noise(d, { dur: 0.05, vol: 0.14, type: 'highpass', freq: 2500 + k * 800 }); tone(d, { freq: 700 + k * 300, dur: 0.05, vol: 0.06, type: 'square' }); tone(d, { freq: 1175 + k * 500, to: 1760 + k * 600, at: 0.04, dur: 0.22, vol: 0.05, type: 'triangle' }); },
  egg_land: d => { tone(d, { freq: 160, to: 70, dur: 0.18, vol: 0.2, type: 'sine' }); [1047, 1568].forEach((f, i) => tone(d, { freq: f, at: 0.08 + i * 0.07, dur: 0.3, vol: 0.05, type: 'triangle' })); },
  // Linh Thú (game/spirit-summon.js), the design page's sounds: the summon rising, each tier step, a crack, the
  // burst out of the egg, a legendary's fanfare; the egg flying off home
  spirit_summon: d => { noise(d, { dur: 1.2, vol: 0.12, type: 'bandpass', freq: 300, to: 2400, q: 1.2 }); tone(d, { freq: 196, to: 523, glide: 1.1, dur: 1.2, vol: 0.1, type: 'triangle', attack: 0.3 }); },
  spirit_rarity_up: d => { [784, 1047, 1319].forEach((f, i) => tone(d, { freq: f, at: i * 0.06, dur: 0.3, vol: 0.13, type: 'triangle' })); noise(d, { dur: 0.25, vol: 0.08, freq: 4000 }); },
  spirit_crack: d => { noise(d, { dur: 0.07, vol: 0.3, type: 'bandpass', freq: 2200, q: 3 }); tone(d, { freq: 330, to: 220, dur: 0.06, vol: 0.08, type: 'square' }); },
  spirit_hatch: d => {
    noise(d, { dur: 0.5, vol: 0.28, type: 'lowpass', freq: 900, to: 120 }); tone(d, { freq: 110, to: 55, glide: 0.4, dur: 0.45, vol: 0.18, type: 'sine' });
    [0.18, 0.26, 0.34, 0.42, 0.5].forEach((at, i) => tone(d, { freq: 1319 + i * 262, at, dur: i === 4 ? 0.5 : 0.18, vol: 0.07, type: 'triangle' }));
    noise(d, { at: 0.1, dur: 0.4, vol: 0.05, type: 'highpass', freq: 5000 });
  },
  spirit_legendary: d => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, { freq: f, at: i * 0.1, dur: i === 4 ? 1.1 : 0.25, vol: 0.2, type: 'triangle' }));
    tone(d, { freq: 131, at: 0.4, dur: 1.2, vol: 0.14, type: 'sine' });
    [0.6, 0.7, 0.8, 0.9].forEach((at, i) => tone(d, { freq: 2093 + i * 330, at, dur: 0.14, vol: 0.05 }));
  },
  spirit_fly: d => { tone(d, { freq: 523, to: 1568, glide: 0.45, dur: 0.5, vol: 0.08, type: 'sine' }); noise(d, { dur: 0.4, vol: 0.06, type: 'highpass', freq: 1800 }); },
  // the pen's hatch show (spirit-fx/hatch-show.js): the shell pops (the crack lands ~30 ms in; the show starts it that much before the pop), a sparkle run
  // up the scale (longer for a rarer egg, tier 1..3), then the beast's landing: a soft thud and a boing
  egg_pop: (d, a) => {
    const n = Math.max(1, Math.min(3, a.tier || 1)), step = s => 784 * Math.pow(2, s / 12);
    noise(d, { at: 0.02, dur: 0.09, vol: 0.2, type: 'bandpass', freq: 2600, q: 1.4 }); tone(d, { freq: 180, to: 520, glide: 0.07, at: 0.02, dur: 0.12, vol: 0.14, type: 'square' });
    noise(d, { at: 0.06, dur: 0.3, vol: 0.07, type: 'highpass', freq: 4500 });
    [0, 4, 7, 12, 16, 19].slice(0, 2 + n * 1).forEach((s, i) => tone(d, { freq: step(s), at: 0.1 + i * 0.07, dur: 0.18 + (i > 2 ? 0.2 : 0), vol: 0.09, type: 'triangle' }));
    if (n >= 3) [24, 28].forEach((s, i) => tone(d, { freq: step(s), at: 0.5 + i * 0.05, dur: 0.6, vol: 0.05, type: 'square' }));
  },
  beast_land: d => { tone(d, { freq: 140, to: 60, dur: 0.14, vol: 0.2, type: 'sine' }); tone(d, { freq: 330, to: 760, glide: 0.1, at: 0.05, dur: 0.16, vol: 0.09, type: 'triangle' }); tone(d, { freq: 760, to: 520, at: 0.16, dur: 0.14, vol: 0.05, type: 'triangle' }); },
  // the merge show (spirit-fx/merge-show.js): the copy runs in and the two leap together, the orb enters the old one, one pip lights per note (k = which: rising), a new star
  merge_leap: d => { tone(d, { freq: 392, to: 784, glide: 0.18, dur: 0.22, vol: 0.09, type: 'triangle' }); noise(d, { dur: 0.2, vol: 0.05, type: 'highpass', freq: 3000 }); },
  merge_in: d => { tone(d, { freq: 880, to: 1320, glide: 0.08, dur: 0.16, vol: 0.1, type: 'sine' }); tone(d, { freq: 200, to: 120, dur: 0.12, vol: 0.12, type: 'sine' }); tone(d, { freq: 1760, at: 0.09, dur: 0.14, vol: 0.05, type: 'triangle' }); },
  pip_on: (d, a) => { const f = 659 * Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][Math.max(0, Math.min(7, a.k | 0))] / 12); tone(d, { freq: f, dur: 0.14, vol: 0.09, type: 'triangle' }); tone(d, { freq: f * 2, at: 0.02, dur: 0.1, vol: 0.03 }); },
  star_up: d => {
    [523, 659, 784, 1047].forEach((f, i) => tone(d, { freq: f, at: i * 0.07, dur: 0.2, vol: 0.12, type: 'triangle' }));
    tone(d, { freq: 1319, at: 0.3, dur: 0.7, vol: 0.12, type: 'triangle' }); tone(d, { freq: 659, at: 0.3, dur: 0.7, vol: 0.07, type: 'sine' }); tone(d, { freq: 131, at: 0.3, dur: 0.5, vol: 0.1, type: 'sine' });
    [0, 1, 2, 3, 4].forEach(i => tone(d, { freq: 2093 + i * 260, at: 0.38 + i * 0.07, dur: 0.12, vol: 0.04 }));
  },
};

const lite = () => Settings.get('quality') === 'low'; // a weak device: the sparkle layer of a moment is left out
Object.assign(SFX, makeVoices({ tone, noise, lite }));

/* ── Animal calls by family ───────────────────────────────────── */
const CALLS = {
  roar: d => { tone(d, { type: 'sawtooth', freq: 110, to: 70, dur: 0.9, vol: 0.18, attack: 0.08 }); noise(d, { dur: 0.8, vol: 0.12, type: 'lowpass', freq: 500, to: 200 }); },
  grunt: d => { tone(d, { type: 'sawtooth', freq: 85, to: 65, dur: 0.4, vol: 0.18, attack: 0.03 }); noise(d, { dur: 0.35, vol: 0.08, type: 'lowpass', freq: 300 }); },
  trumpet: d => { tone(d, { type: 'sawtooth', freq: 300, to: 620, glide: 0.25, dur: 0.85, vol: 0.13, attack: 0.04 }); tone(d, { type: 'square', freq: 305, to: 610, glide: 0.25, dur: 0.8, vol: 0.05, detune: 12 }); },
  chirp: d => [0, 0.11, 0.2].forEach((at, i) => tone(d, { freq: 2200 + i * 500, to: 3400 + i * 300, at, dur: 0.07, vol: 0.09 })),
  squawk: d => { tone(d, { type: 'square', freq: 900, to: 600, dur: 0.18, vol: 0.08 }); tone(d, { type: 'square', freq: 1100, to: 700, at: 0.2, dur: 0.15, vol: 0.07 }); },
  hoot: d => { tone(d, { freq: 392, to: 370, dur: 0.35, vol: 0.18, attack: 0.04 }); tone(d, { freq: 349, to: 330, at: 0.45, dur: 0.5, vol: 0.16, attack: 0.04 }); },
  bark: d => { tone(d, { type: 'square', freq: 360, to: 240, dur: 0.1, vol: 0.1 }); tone(d, { type: 'square', freq: 380, to: 250, at: 0.16, dur: 0.12, vol: 0.1 }); },
  honk: d => { tone(d, { type: 'square', freq: 480, to: 420, dur: 0.16, vol: 0.09 }); tone(d, { type: 'square', freq: 520, to: 440, at: 0.2, dur: 0.2, vol: 0.09 }); },
  monkey: d => [0, 0.16, 0.3].forEach((at, i) => tone(d, { type: 'square', freq: 450 + i * 120, to: 900 + i * 150, at, dur: 0.12, vol: 0.07 })),
  howl: d => { const o = tone(d, { freq: 420, to: 700, glide: 0.5, dur: 1.4, vol: 0.14, attack: 0.04 }); o.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 1.3); },
  squeak: d => { tone(d, { freq: 760, to: 1250, dur: 0.12, vol: 0.12, type: 'triangle' }); tone(d, { freq: 900, to: 1400, at: 0.15, dur: 0.1, vol: 0.09, type: 'triangle' }); },
  whinny: d => { const o = tone(d, { type: 'triangle', freq: 700, to: 1100, glide: 0.15, dur: 0.55, vol: 0.12 }); o.frequency.exponentialRampToValueAtTime(500, ctx.currentTime + 0.5); },
  bubbles: d => { for (let i = 0; i < 4; i++) tone(d, { freq: 300 + Math.random() * 200, to: 700 + Math.random() * 400, at: i * 0.08 + Math.random() * 0.04, dur: 0.07, vol: 0.1 }); },
  whistle: d => { tone(d, { freq: 3000, to: 4800, glide: 0.2, dur: 0.35, vol: 0.06 }); [0.4, 0.45, 0.5].forEach(at => noise(d, { at, dur: 0.02, vol: 0.12, freq: 4000 })); },
  twinkle: d => [0, 0.09, 0.17].forEach((at, i) => tone(d, { freq: 2600 + i * 700, at, dur: 0.25, vol: 0.05 })),
  moo: d => { const o = tone(d, { type: 'sawtooth', freq: 120, to: 165, glide: 0.3, dur: 1.0, vol: 0.12, attack: 0.1 }); o.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.95); },
  oink: d => [0, 0.2].forEach(at => { tone(d, { type: 'sawtooth', freq: 210, to: 130, at, dur: 0.14, vol: 0.1 }); noise(d, { at, dur: 0.12, vol: 0.07, type: 'bandpass', freq: 700, q: 2 }); }),
  baa: d => [0, 0.09, 0.18, 0.27, 0.36].forEach((at, i) => tone(d, { type: 'square', freq: 400 - i * 8, to: 360 - i * 8, at, dur: 0.1, vol: 0.055 })),
  cluck: d => [0, 0.14, 0.26, 0.4].forEach((at, i) => tone(d, { type: 'triangle', freq: i === 3 ? 900 : 620, to: i === 3 ? 1250 : 480, at, dur: i === 3 ? 0.16 : 0.07, vol: 0.11 })),
  quack: d => [0, 0.2].forEach(at => tone(d, { type: 'sawtooth', freq: 360, to: 250, at, dur: 0.15, vol: 0.09 })),
  bat: d => [0, 0.05, 0.1, 0.15].forEach(at => tone(d, { freq: 4200, to: 3000, at, dur: 0.03, vol: 0.05 })),
  // Alpaca's soft "mmm" hum: a low triangle that wavers up and settles
  hum: d => { tone(d, { freq: 220, to: 262, glide: 0.25, dur: 0.6, vol: 0.1, type: 'triangle', attack: 0.08 }); tone(d, { freq: 262, to: 233, at: 0.4, dur: 0.35, vol: 0.07, type: 'triangle', attack: 0.05 }); },
  // Wild rare species (species-wild.js): the shoebill's bill clatter, a hiss (turtle, slow loris),
  // the black-footed ferret's chattering "dook dook"
  clatter: d => { for (let i = 0; i < 7; i++) { noise(d, { at: i * 0.055, dur: 0.03, vol: 0.22, type: 'bandpass', freq: 1800 + (i % 2) * 500, q: 3 }); tone(d, { freq: 900 + (i % 2) * 250, to: 600, at: i * 0.055, dur: 0.03, vol: 0.08, type: 'square' }); } },
  hiss: d => noise(d, { dur: 0.55, vol: 0.09, type: 'highpass', freq: 3200, to: 2400 }),
  dook: d => [0, 0.09, 0.18, 0.27].forEach((at, i) => tone(d, { freq: 520 + (i % 2) * 90, to: 380, at, dur: 0.06, vol: 0.09, type: 'triangle' })),
  // The cat's "mee-ow": the voice rises on "mee" and falls on "ow", a soft nasal overtone an octave up rides along
  meow: d => {
    const o = tone(d, { type: 'triangle', freq: 560, to: 860, glide: 0.2, dur: 0.6, vol: 0.11, attack: 0.03 });
    o.frequency.exponentialRampToValueAtTime(470 * pitchMul, ctx.currentTime + 0.58);
    const h = tone(d, { type: 'sawtooth', freq: 1120, to: 1720, glide: 0.2, dur: 0.55, vol: 0.022, attack: 0.04 });
    h.frequency.exponentialRampToValueAtTime(940 * pitchMul, ctx.currentTime + 0.53);
  },
};
const FAMILY = {
  lion: 'roar', tiger: 'roar', cub: 'squeak', bear: 'grunt', polar_bear: 'grunt', hippo: 'grunt',
  elephant: 'trumpet', baby: 'trumpet', parrot: 'squawk', toucan: 'squawk', peacock: 'squawk', flamingo: 'honk',
  penguin: 'honk', owl: 'hoot', monkey: 'monkey', wolf: 'howl', arctic_fox: 'squeak', red_panda: 'squeak',
  panda: 'grunt', koala: 'squeak', zebra: 'whinny', antelope: 'whinny', giraffe: 'grunt',
  dolphin: 'whistle', beluga: 'whistle', shark: 'bubbles', sea_turtle: 'bubbles', manta_ray: 'bubbles',
  octopus: 'bubbles', clownfish: 'bubbles', jellyfish: 'twinkle', chameleon: 'twinkle', butterfly: 'twinkle',
  firefly: 'twinkle', bat: 'bat',
  // World-only species (species-extra.js); the aquarium ones default to bubbles
  saola: 'whinny', douc: 'monkey', lemur: 'monkey', sun_bear: 'grunt', snow_leopard: 'grunt', reindeer: 'grunt',
  pheasant: 'squawk', kiwi: 'chirp', alpaca: 'hum', narwhal: 'whistle',
  // Red List species (species-redbook.js)
  pygmy_hippo: 'grunt', tasmanian_devil: 'grunt', komodo: 'grunt', golden_tamarin: 'monkey', wild_dog: 'howl',
  pygmy_elephant: 'trumpet', proboscis_monkey: 'monkey', orangutan: 'monkey', aye_aye: 'squeak', gharial: 'grunt',
  okapi: 'whinny', whooping_crane: 'honk', javan_rhino: 'grunt', amur_leopard: 'roar', kakapo: 'squawk', philippine_eagle: 'squawk',
  cow: 'moo', pig: 'oink', sheep: 'baa', goat: 'baa', chicken: 'cluck', duck: 'quack', horse: 'whinny',
  chick: 'chirp', rooster: 'cluck', dog: 'bark', cat: 'meow', piglet: 'oink', duckling: 'quack',
  // Wild rare species (species-wild.js, the Săn Ảnh Thú Hiếm event)
  cheo_cheo: 'squeak', cao_vit_gibbon: 'howl', snub_nosed_monkey: 'monkey', owston_civet: 'squeak',
  swinhoe_turtle: 'hiss', sarus_crane: 'honk', shoebill: 'clatter', malayan_tapir: 'squeak', sifaka: 'squeak',
  pygmy_loris: 'hiss', hirola: 'whinny', black_footed_ferret: 'dook',
  // Linh Thú (species-spirit.js)
  bach_ho: 'roar', voi_chin_nga: 'trumpet', thanh_su: 'roar', thanh_long: 'roar', hoang_long: 'roar', nhan_su: 'roar',
  bach_trach: 'grunt', ga_chin_cua: 'cluck', cuu_long_vang: 'baa', giai_trai: 'baa', bach_hac: 'honk', chim_lac: 'honk',
  bach_loc: 'whinny', hippocampus: 'whinny', ngua_giong: 'whinny', ngua_chin_hong_mao: 'whinny', ky_lan: 'whinny',
  thunderbird: 'squawk', thanh_dieu: 'squawk', phuong_hoang: 'squawk', chu_tuoc: 'squawk', kim_o: 'squawk',
  quetzalcoatl: 'hiss', huyen_vu: 'hiss', kim_quy: 'hiss', salamander: 'hiss',
  ca_chep_hoa_rong: 'bubbles', ca_ong: 'whistle', nghe: 'bark', kim_nguu: 'moo',
  griffin: 'squawk', pegasus: 'whinny', nemean: 'roar', ty_huu: 'grunt', kiem_lang: 'howl', co_quan_long: 'clatter',
  unicorn: 'whinny', cuu_sac_loc: 'whinny', ho_diep_tien: 'hum', co_moc_hung: 'roar', cu_athena: 'squawk', ngoc_tho: 'squeak',
  kraken: 'bubbles', leviathan: 'roar', thuong_luong: 'hiss', con_bang: 'whistle', yeti: 'roar', bang_phuong: 'squawk',
  hoa_long: 'roar', cuu_vi_ho: 'squeak', cerberus: 'bark', nien_thu: 'roar', chimera: 'roar', hoa_hau: 'monkey',
  minotaur: 'moo', golem: 'clatter', coc_tia: 'hum', behemoth: 'roar', thao_thiet: 'grunt', anubis: 'bark',
};
const familyOf = id => FAMILY[id] || (gameData.species[id] && gameData.species[id].zone === 'aquarium' ? 'bubbles' : 'squeak');

/* ── Ambience: continuous beds whose level follows the scene ─── */
let beds = null;
function loopNoise(filterType, freq, q = 0.7) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(bus.ambient);
  s.start();
  return g;
}
function buildBeds() {
  // Crickets: a high tone gated by a fast pulse, itself gated by a slow one (chirp trains)
  const cr = ctx.createOscillator(), crG = ctx.createGain(), pulse = ctx.createOscillator(), pulseG = ctx.createGain();
  const train = ctx.createOscillator(), trainG = ctx.createGain(), crOut = ctx.createGain();
  cr.frequency.value = 4300; pulse.type = 'square'; pulse.frequency.value = 28; train.type = 'square'; train.frequency.value = 0.9;
  pulseG.gain.value = 0.5; trainG.gain.value = 0.5; crG.gain.value = 0.5;
  pulse.connect(pulseG); pulseG.connect(crG.gain);
  cr.connect(crG); crG.connect(crOut);
  const crTrain = ctx.createGain(); crTrain.gain.value = 0.5;
  train.connect(trainG); trainG.connect(crTrain.gain);
  crOut.connect(crTrain); crTrain.connect(bus.ambient);
  crOut.gain.value = 0;
  cr.start(); pulse.start(); train.start();
  beds = {
    crickets: crOut,
    rain: loopNoise('bandpass', 1400, 0.4),
    rainLow: loopNoise('lowpass', 350),
    wind: loopNoise('lowpass', 420),
    water: loopNoise('bandpass', 500, 1.2),
  };
}
function setBed(g, level, t) { g.gain.setTargetAtTime(level, t, 0.8); }

const CRICKET_FROM = 0.8; // crickets wait until it already looks dark (dusk is 0.6, dawn 0.35)
let birdTimer = 2, bubbleTimer = 1;
function updateAmbient(dt, s) {
  if (!beds) buildBeds();
  const t = ctx.currentTime, night = s.night, rain = s.weather === 'rain' ? s.intensity : 0, snow = s.weather === 'snow' ? s.intensity : 0;
  const zone = s.zone;
  const outdoors = s.inGame && !s.covered ? 1 : 0; // covered: a full-screen card table hides the world
  setBed(beds.crickets, outdoors * 0.025 * Math.max(0, night - CRICKET_FROM) / (1 - CRICKET_FROM) * (1 - rain), t);
  setBed(beds.rain, outdoors * 0.22 * rain, t);
  setBed(beds.rainLow, outdoors * 0.18 * rain, t);
  setBed(beds.wind, outdoors * (0.12 * snow + 0.14 * (s.wind || 0) + (zone === 'arctic' ? 0.08 : 0)), t);
  setBed(beds.water, outdoors * (zone === 'aquarium' ? 0.05 : 0), t);
  if (!s.inGame) return;
  // Birdsong by day, in fair weather; bubbles in the aquarium
  if ((birdTimer -= dt) <= 0) {
    birdTimer = 2 + Math.random() * 5;
    if (outdoors && night < 0.4 && rain < 0.3 && zone !== 'aquarium' && zone !== 'arctic') {
      const d = panned(bus.ambient, Math.random() * 1.6 - 0.8), base = 2400 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) tone(d, { freq: base, to: base * (1.2 + Math.random() * 0.4), at: i * 0.09, dur: 0.06, vol: 0.05 + Math.random() * 0.04 });
    }
  }
  if (zone === 'aquarium' && (bubbleTimer -= dt) <= 0) {
    bubbleTimer = 0.6 + Math.random() * 2;
    CALLS.bubbles(panned(bus.ambient, Math.random() * 1.4 - 0.7));
  }
}

/* ── Music: a soft generative tune, its scale and pace set by the zone and hour ── */
// scale: semitones above the root; root: MIDI note; voice: oscillator of the lead
const STYLES = {
  plaza:     { root: 60, scale: [0, 2, 4, 7, 9], voice: 'triangle', density: 0.7 },
  savanna:   { root: 62, scale: [0, 2, 4, 7, 9], voice: 'triangle', density: 0.65 },
  forest:    { root: 57, scale: [0, 3, 5, 7, 10], voice: 'sine', density: 0.55 },
  arctic:    { root: 64, scale: [0, 2, 4, 7, 11], voice: 'sine', density: 0.4, octave: 12 },
  tropical:  { root: 65, scale: [0, 2, 4, 7, 9], voice: 'square', density: 0.75 },
  aquarium:  { root: 55, scale: [0, 2, 5, 7, 9], voice: 'sine', density: 0.35 },
  nocturnal: { root: 57, scale: [0, 3, 5, 7, 10], voice: 'sine', density: 0.35 },
};
const PROGRESSION = [0, 9, 5, 7]; // I – vi – IV – V, as semitones above the root
const music = { nextAt: 0, step: 0, degree: 2, style: STYLES.plaza, hushed: false };

function scheduleMusic(s) {
  const t = ctx.currentTime;
  if (music.hushed) { music.nextAt = t + 0.1; return; } // (a score plays: audio/score.js)
  if (music.nextAt < t) music.nextAt = t + 0.1;
  const night = s.night > 0.6;
  const beat = 60 / (night ? 64 : 84) / 2; // eighth notes
  const st = music.style;
  while (music.nextAt < t + 0.35) {
    const at = music.nextAt - t, stepInBar = music.step % 8, bar = Math.floor(music.step / 8) % PROGRESSION.length;
    const chordRoot = st.root + PROGRESSION[bar];
    if (stepInBar === 0) {
      // Bass and a soft two-note pad at each bar
      tone(zoneBus, { freq: midi(chordRoot - 24), at, dur: beat * 7, vol: 0.16, attack: 0.04 });
      tone(zoneBus, { type: 'triangle', freq: midi(chordRoot - 12), at, dur: beat * 8, vol: 0.05, attack: 0.3 });
      tone(zoneBus, { type: 'triangle', freq: midi(chordRoot - 5), at, dur: beat * 8, vol: 0.04, attack: 0.3, detune: 6 });
    }
    // Lead: a random walk over the scale, resting now and then (more at night)
    if (Math.random() < st.density * (night ? 0.6 : 1)) {
      music.degree = Math.max(0, Math.min(st.scale.length * 2 - 1, music.degree + Math.floor(Math.random() * 5) - 2));
      const oct = Math.floor(music.degree / st.scale.length) * 12 + (st.octave || 0);
      const note = st.root + st.scale[music.degree % st.scale.length] + oct;
      const vol = st.voice === 'square' ? 0.035 : 0.09;
      tone(zoneBus, { type: st.voice, freq: midi(note), at, dur: beat * (Math.random() < 0.3 ? 2.5 : 1.4), vol, attack: 0.01 });
    }
    music.nextAt += beat;
    music.step++;
  }
}

/* ── The band on stage (game/concert/music.js plays it through here) ── */
let band = null;

/** The shared skill/hit sound family: `skill_<element>_<phase>` and `hit_<kind>` (every mode plays these names). */
export const SKILL_ELEMENTS = ['hoa', 'thuy', 'kim', 'moc', 'tho', 'wind'];
export const SKILL_PHASES = ['cast', 'travel', 'impact', 'loop'];
export const HIT_KINDS = ['spin', 'toss', 'bump', 'slow', 'burn', 'stall', 'freeze', 'shock', 'blind', 'stun', 'knock'];

/* ── Juice: a small lean in pitch, rising repeats, a duck of music and ambience under a big sound, a limit on how many start at once.
   The numbers are game-data soundFeel (read at every use). Work is a few numbers per play: no timers, nothing per frame. ── */
const feel = () => gameData.soundFeel;
const lastStart = new Map(); // name -> ms of its last start
const runs = new Map(); // name -> { n, at }: a repeat of a small sound climbs a semitone each time, back to 0 after a pause
const starts = []; // ms of the starts inside the limiter's window
let skipSrc = null, skipSet = null;
const silent = () => Settings.get('muted') || Portal.muted() || !(Settings.get('master') > 0) || !(Settings.get('sfx') > 0);

/** false = this play is dropped: the same sound twice within `sameMs`, or more than `most` starts in the window (a big sound always passes). */
function admit(name, now) {
  const F = feel();
  if (!F) return true;
  const last = lastStart.get(name);
  if (last !== undefined && now - last < F.limit.sameMs) return false;
  while (starts.length && now - starts[0] > F.limit.windowMs) starts.shift();
  if (starts.length >= F.limit.most && !F.duck.holdMs[name]) return false;
  starts.push(now);
  lastStart.set(name, now);
  return true;
}

/** The pitch factor of one play: a lean of ±spread (never on a musical sting, or a sound that pitches itself by an arg), times the repeat's climb. */
function pitchFor(name, arg, now) {
  const F = feel();
  if (!F) return 1;
  if (skipSrc !== F.pitch.skip) { skipSrc = F.pitch.skip; skipSet = new Set(skipSrc); }
  let m = 1;
  const own = arg && ('k' in arg || 'combo' in arg || 'step' in arg || 'n' in arg || 'tier' in arg);
  if (!own && !skipSet.has(name)) m *= 1 + (Math.random() * 2 - 1) * F.pitch.spread;
  if (F.escalate.names.includes(name)) {
    const r = runs.get(name) || { n: -1, at: -1e9 };
    r.n = now - r.at < F.escalate.windowMs ? Math.min(F.escalate.maxSteps, r.n + 1) : 0;
    r.at = now;
    runs.set(name, r);
    m *= Math.pow(2, (r.n * F.escalate.stepSemis) / 12);
  }
  return m;
}

/** Music and ambience step aside under a big sound, then come back (a later big sound extends it: the restore is re-planned). */
function duck(name) {
  const F = feel(), hold = F && F.duck.holdMs[name];
  if (!hold) return;
  const D = F.duck, t = ctx.currentTime, back = t + hold / 1000;
  for (const [g, depth] of [[zoneBus.gain, D.depth.music], [ambientDuck.gain, D.depth.ambient]]) {
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, D.attack);
    g.setTargetAtTime(1, back, D.release / 3);
  }
}

/** Run `fn` with the pitch factor set (tone and noise read it), always put back. */
function pitched(m, fn) {
  pitchMul = m;
  try { fn(); } finally { pitchMul = 1; }
}

/* ── Public API ───────────────────────────────────────────────── */
function playNow(name, arg) {
  if (!SFX[name] && CALLS[name]) { CALLS[name](bus.sfx); return; } // 'roar' and 'whistle' are animal calls: a name with no effect plays the call of that name
  const on = samplesOn();
  const entry = on ? entryOf(name) : null;
  const file = entry ? pickFile(entry) : null;
  const buf = file ? bufs.get(file) : null;
  const mode = route(name, { enabled: on, loaded: !!buf, hasSynth: !!SFX[name] });
  if (mode === 'none') return;
  let dest = bus.sfx;
  if (arg && typeof arg.gain === 'number' && arg.gain < 1) {
    dest = ctx.createGain(); dest.gain.value = Math.max(0, arg.gain); dest.connect(bus.sfx);
  }
  if (mode === 'sample') { playBuffer(buf, dest, { gain: entry.gain, rate: rateOf(entry, arg) * pitchMul }); return; }
  if (mode === 'load') loadSample(file); // not decoded yet: the synth plays this once
  SFX[name](dest, arg || {});
}

let lastAnimalAt = 0;
let listenerFn = null; // () => {x, z} of the one who hears (the local player)
const loopBeds = new Map(); // Sound.bed loops by key
export const Sound = {
  /**
   * @param {keyof typeof SFX} name
   * @param {object} [arg]  the effect's own numbers (box_tick { k }…); `gain` plays it quieter (0..1: a box
   *   opened by someone near, design 6)
   */
  play(name, arg) {
    if (!ready() || silent()) return;
    const now = performance.now();
    if (!admit(name, now)) return;
    duck(name);
    pitched(pitchFor(name, arg, now), () => playNow(name, arg));
  },
  /** Who hears positional sounds (`Sound.at`): `fn()` returns { x, z } or null. */
  setListener(fn) { listenerFn = fn; },
  /**
   * A sound made by something in the world at (x, z): loud near, fading with distance, silent past ~30 m (audio/falloff.js).
   * `arg.gain` still scales it. Returns false when it was too far to be heard.
   */
  at(name, x, z, arg) {
    const g = gainAt(x, z, listenerFn ? listenerFn() : null) * (arg && typeof arg.gain === 'number' ? arg.gain : 1);
    if (g < 0.02) return false;
    Sound.play(name, { ...(arg || {}), gain: g });
    return true;
  },
  /** An animal call made at (x, z), the same falloff. */
  animalAt(id, x, z) {
    const g = gainAt(x, z, listenerFn ? listenerFn() : null);
    if (g < 0.05) return false;
    Sound.animalQuiet(id, g); return true;
  },
  /** The music bus and the audio clock, for a score that plays its own layers (audio/score.js); null / 0 until sound is unlocked. */
  musicDest() { return ready() ? zoneBus : null; },
  clock() { return ready() ? ctx.currentTime : 0; },
  /** The zone's own tune rests while a score plays. */
  hushZone(on) { music.hushed = !!on; },
  /** True when `name` plays something (an effect or an animal call). */
  can(name) { return !!(SFX[name] || CALLS[name]); },
  /** ms an effect's sound needs to reach its body (0 without a sample): start it this long before the impact frame. */
  atPeak(name) { return samplesOn() ? atPeak(name) : 0; },
  /** Dev (client/sound-lab.html): one file through the sfx bus whatever the setting; resolves false when it cannot play. */
  playFile(file, { gain = 1, rate = 1, delay = 0 } = {}) {
    if (!ensure()) return Promise.resolve(false);
    return loadSample(file).then(b => { if (!b || !ready()) return false; playBuffer(b, bus.sfx, { gain, rate, delay }); return true; });
  },
  /** Dev: the synth entry of a name even when a sample would play. */
  playSynth(name, arg) { if (ready() && SFX[name]) SFX[name](bus.sfx, arg || {}); },
  /**
   * A feature adds its own synth sounds (its package, not this file): `fn(dest, arg)` draws with `voice.tone` /
   * `voice.noise` (the same helpers as the entries above). A name already taken is refused (returns false).
   */
  define(name, fn) {
    if (SFX[name]) return false;
    SFX[name] = fn;
    return true;
  },
  /** The synth helpers for `define`: tone(dest, opts) and noise(dest, opts). */
  voice: { tone, noise },
  /**
   * A quiet noise loop on the sfx bus (master / sfx volume and mute apply), keyed by `key` (one per key per page):
   * its level and brightness follow `level` (0..1); calling again only retunes it; `level` null fades it out and drops it.
   * opts: { lo, hi } the band-pass centre at level 0 and 1 (Hz), { min, max } the gain at level 0 and 1.
   */
  bed(key, level, { lo = 500, hi = 2100, min = 0.015, max = 0.09 } = {}) {
    const cur = loopBeds.get(key);
    if (level == null) {
      if (!cur) return;
      loopBeds.delete(key);
      try { const t = ctx.currentTime; cur.g.gain.setTargetAtTime(0, t, 0.15); cur.s.stop(t + 0.8); } catch { /* already stopped */ }
      return;
    }
    if (!ready()) return;
    let b = cur;
    if (!b) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true;
      f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.value = lo;
      g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(bus.sfx);
      s.start();
      b = { s, f, g };
      loopBeds.set(key, b);
    }
    const t = ctx.currentTime, k = Math.max(0, Math.min(1, level));
    b.g.gain.setTargetAtTime(min + (max - min) * k, t, 0.3);
    b.f.frequency.setTargetAtTime(lo + (hi - lo) * k, t, 0.3);
  },
  /** A species' call quieter (`gain` 0..1), for an animal of someone else's opening near by. */
  animalQuiet(speciesId, gain) {
    if (!ready()) return;
    const g = ctx.createGain(); g.gain.value = Math.max(0, Math.min(1, gain)); g.connect(bus.sfx);
    CALLS[familyOf(speciesId)](g);
  },
  /** A species' call; at most one every 0.4 s so rapid clicks do not pile up. */
  animal(speciesId) {
    if (!ready()) return;
    const now = performance.now();
    if (now - lastAnimalAt < 400) return;
    lastAnimalAt = now;
    const F = feel();
    pitched(1 + (F ? (Math.random() * 2 - 1) * F.animalSpread : 0), () => CALLS[familyOf(speciesId)](bus.sfx));
  },
  /**
   * A species' call with its mood on top: 'happy' (higher, a chirp), 'angry' (lower, a huff), 'sad' (a squeak sliding down).
   * The same 0.4 s gap as `animal`.
   */
  bark(speciesId, mood = 'happy') {
    if (!ready() || silent()) return;
    const now = performance.now();
    if (now - lastAnimalAt < 400) return;
    lastAnimalAt = now;
    const F = feel();
    pitched((F && F.mood[mood] || 1) * (1 + (F ? (Math.random() * 2 - 1) * F.animalSpread : 0)), () => CALLS[familyOf(speciesId)](bus.sfx));
    if (SFX['bark_' + mood]) SFX['bark_' + mood](bus.sfx, {});
  },
  /**
   * Per frame.
   * @param {number} dt
   * @param {{ inGame: boolean, zone: string|null, night: number, weather: string, intensity: number, wind?: number, covered?: boolean }} s
   */
  update(dt, s) {
    if (!ready()) return;
    updateAmbient(dt, s);
    if (!s.inGame) return;
    const style = STYLES[s.zone] || STYLES.plaza;
    if (style !== music.style) { music.style = style; music.degree = 2; }
    scheduleMusic(s);
  },
};

// The sound of a tap on a <button>, by its kind (audio/ui-tap.js); a kit tile / card that is no <button> gets it from ui2/live.js
setTapPlayer(name => Sound.play(name));
document.addEventListener('click', e => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (b) Sound.play(kindOf(b));
}, { capture: true, passive: true });
