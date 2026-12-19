/**
 * The sample layer's table (pure, no WebAudio: audio/sound.js plays it, __tests__/sfx-manifest.test.js checks it).
 *
 * An entry `{ files, gain, startMs }` says "play this recorded file for `Sound.play(name)` instead of the synth":
 *   files    mp3 files in client/public/sfx (mp3 only: old iPad Safari 16 cannot play ogg); several = one picked at random
 *   gain     level against the synth (1 = as prepared by scripts/sfx-prep.js)
 *   startMs  ms from the file start to the body of the effect, measured by sfx-prep. A caller that has an impact frame
 *            (a ring that appears, a blow that lands) starts the sound `atPeak(name)` ms BEFORE it, so they land together.
 *   rateArg / rate   optional: `Sound.play(name, { k })` maps k (0..1) to a playback rate in [lo, hi] (a pitch that follows a count)
 *
 * The game uses the candidate named in CHOSEN (audio/sfx-candidates.js, generated; client/sound-lab.html plays all three);
 * a name left out of CHOSEN, or the setting `sfxRecorded` off, plays the synth entry exactly as before.
 */
import { CANDIDATES } from './sfx-candidates.js';

/**
 * The picked candidate per name (2026-12-05: scored with an audio-text model, checked on spectrograms and by the source file's name:
 * short clean attack for UI sounds, real coins for coins, a falling sweep for slip). Left out on purpose, the synth stays:
 * egg_crack and egg_hatch (no candidate sounds like a shell; the hatch ceremony is timed on the synth), chest (its sparkle fits better).
 */
export const CHOSEN = {
  pop: 'c', success: 'b', whoosh: 'a', fanfare: 'b', coin: 'a', coin_burst: 'a', coin_tick: 'b', alarm: 'a', click: 'a',
  thud: 'a', heavy_thud: 'c', tick: 'b', error: 'b', firework: 'b', box_stamp: 'b', box_pop: 'c', splash: 'b', slip: 'c',
  bonk: 'b', cheer: 'a', shutter: 'b', poof: 'b',
  // Đua Mây kart hits (2026-12-06): a wet splat for the egg bomb, a two-tone zap for the thunder cloud, a punch thump
  kart_egg: 'a', kart_zap: 'b', kart_hit: 'a',
  // The storm's thunder (sky-life.js): a real crack and rumble with body from 200 Hz to 3 kHz (tablet and phone speakers cannot play the old 80-300 Hz synth)
  kart_thunder: 'a',
  // Skill impacts (2026-12-06, picked by measurement: peak inside the first 80 ms, under 1.2 s): bang_07 for fire, bang_03 (83% low band)
  // for rock, splash_03 for water. Left on the synth on purpose: the casts and hit_toss (the only CC0 swishes are 0.1 s, shorter than the
  // synth), skill_kim_impact / hit_freeze / hit_shock / hit_burn (no clang, ice or crackle in the packs we could fetch). Their candidates are in the lab.
  skill_hoa_impact: 'a', skill_tho_impact: 'a', skill_thuy_impact: 'a',
};

/** Per-name extras on top of the candidate's numbers. */
const EXTRA = {
  coin_tick: { rateArg: 'k', rate: [0.9, 1.4] },
  egg_crack: { rateArg: 'k', rate: [0.9, 1.25] },
};

export const MANIFEST = Object.fromEntries(Object.entries(CHOSEN).map(([name, id]) => {
  const c = CANDIDATES[name].find(x => x.id === id);
  return [name, { files: [c.file], gain: c.gain, startMs: c.startMs, ...(EXTRA[name] || {}) }];
}));

/** The most played effects: their files are fetched and decoded after the first user gesture. */
export const WARM = ['pop', 'success', 'whoosh', 'fanfare', 'coin', 'alarm', 'click', 'thud', 'tick', 'error',
  'coin_burst', 'poof', 'firework', 'shutter', 'heavy_thud'];

export const entryOf = (name, manifest = MANIFEST) => (manifest && Object.prototype.hasOwnProperty.call(manifest, name) ? manifest[name] : null);

/** Lead in ms: start the sound this long before the impact frame it belongs to (0 for a name with no sample). */
export function atPeak(name, manifest = MANIFEST) {
  const e = entryOf(name, manifest);
  return e ? e.startMs : 0;
}

export function pickFile(entry, rand = Math.random) {
  const f = entry.files;
  return f[Math.min(f.length - 1, Math.floor(rand() * f.length))];
}

/** Playback rate for `arg` (1 when the entry has no pitch rule or the arg is missing). */
export function rateOf(entry, arg) {
  if (!entry.rateArg || !arg || typeof arg[entry.rateArg] !== 'number') return 1;
  const [lo, hi] = entry.rate;
  return lo + (hi - lo) * Math.max(0, Math.min(1, arg[entry.rateArg]));
}

/**
 * What Sound.play does with a name: 'sample' (the picked file's buffer is decoded), 'load' (a sample exists but is not decoded yet: the
 * synth plays this once, the file is fetched for next time), 'synth', or 'none' (neither exists).
 */
export function route(name, { enabled, loaded, hasSynth }, manifest = MANIFEST) {
  const e = enabled ? entryOf(name, manifest) : null;
  if (e) {
    if (loaded) return 'sample';
    return hasSynth ? 'load' : 'none';
  }
  return hasSynth ? 'synth' : 'none';
}
