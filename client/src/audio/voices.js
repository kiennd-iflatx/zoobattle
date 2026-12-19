/**
 * The layered voices (the game's cheerful key is C major): the UI set by interaction kind, the big moments (body + sparkle +
 * a short sting in one key) and the funny ones (boing, squeak, wobble), and the mood accents of a beast's bark.
 * `h` = { tone, noise, lite } from sound.js; `lite()` is true on a weak device (the sparkle layer is left out).
 * Lengths: a UI sound <= 0.15 s, a moment <= 1.2 s. Nodes: a tone = 2, a noise = 3.
 */
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const C = 72; // C5

function build(h) {
  const { tone, noise, lite } = h;
  const note = (d, n, o) => tone(d, { freq: midi(n), ...o });
  return {
    /* UI by kind: short, soft, one family */
    ui_tab: d => { tone(d, { freq: 740, dur: 0.05, vol: 0.075, type: 'triangle' }); noise(d, { dur: 0.02, vol: 0.03, type: 'highpass', freq: 3000 }); },
    ui_open: d => { note(d, C, { dur: 0.07, vol: 0.08, type: 'triangle' }); note(d, C + 7, { at: 0.055, dur: 0.09, vol: 0.08, type: 'triangle' }); },
    ui_close: d => tone(d, { freq: midi(C + 7), to: midi(C), glide: 0.08, dur: 0.1, vol: 0.08, type: 'triangle' }),
    ui_buy: d => { note(d, C + 16, { dur: 0.05, vol: 0.075, type: 'square' }); note(d, C + 24, { at: 0.05, dur: 0.1, vol: 0.075, type: 'square' }); },
    ui_poor: d => { tone(d, { freq: 196, to: 165, dur: 0.1, vol: 0.09, type: 'triangle' }); tone(d, { freq: 98, dur: 0.1, vol: 0.06, type: 'sine' }); },
    ui_on: d => { note(d, C + 4, { dur: 0.06, vol: 0.08, type: 'triangle' }); note(d, C + 9, { at: 0.055, dur: 0.07, vol: 0.08, type: 'triangle' }); },
    ui_off: d => { note(d, C + 9, { dur: 0.06, vol: 0.08, type: 'triangle' }); note(d, C + 4, { at: 0.055, dur: 0.07, vol: 0.08, type: 'triangle' }); },
    ui_reward: d => [0, 4, 7].forEach((s, i) => note(d, C + 12 + s, { at: i * 0.045, dur: i === 2 ? 0.09 : 0.055, vol: 0.075, type: 'triangle' })),

    /* A win: the C-major run, a warm bass, a sparkle on top and a held chord (the sting) */
    fanfare: d => {
      [0, 4, 7, 12].forEach((s, i) => note(d, C + s, { at: i * 0.1, dur: i === 3 ? 0.5 : 0.18, vol: 0.2, type: 'triangle' }));
      note(d, C - 24, { at: 0.2, dur: 0.8, vol: 0.18, type: 'sine' });
      if (!lite()) {
        noise(d, { at: 0.3, dur: 0.3, vol: 0.05, type: 'highpass', freq: 5200 });
        [0, 2, 4, 7].forEach((s, i) => note(d, C + 24 + s, { at: 0.42 + i * 0.07, dur: 0.14, vol: 0.05, type: 'sine' }));
      }
      [0, 4, 7].forEach(s => note(d, C + 12 + s, { at: 0.34, dur: 0.7, vol: 0.06, type: 'square' }));
    },
    /* A loss that makes you smile: wah-wah-wah, a wobbly womp, then a boing and a squeak (no sad ending) */
    lose_funny: d => {
      [67, 66, 65].forEach((n, i) => note(d, n, { to: midi(n) * 0.96, glide: 0.14, at: i * 0.17, dur: 0.16, vol: 0.13, type: 'triangle' }));
      tone(d, { freq: midi(60), to: midi(55), glide: 0.4, at: 0.52, dur: 0.42, vol: 0.14, type: 'sawtooth' });
      [0.58, 0.66, 0.74, 0.82].forEach((at, i) => tone(d, { freq: 330 - (i % 2) * 40, dur: 0.07, at, vol: 0.05, type: 'square' })); // the wobble
      tone(d, { freq: 200, to: 640, glide: 0.14, at: 0.98, dur: 0.18, vol: 0.12, type: 'sine' }); // boing
      if (!lite()) tone(d, { freq: 1500, to: 2100, at: 1.1, dur: 0.07, vol: 0.06, type: 'triangle' }); // squeak
    },
    /* An egg hatches: the shell cracks, the sparkle climbs the scale (longer for a rarer egg), a held chord, and a boing */
    egg_hatch: (d, a = {}) => {
      const n = Math.max(1, Math.min(3, a.tier || 1)), at0 = 0.1;
      noise(d, { dur: 0.12, vol: 0.14, type: 'bandpass', freq: 2400, q: 1.4 });
      tone(d, { freq: 160, to: 60, dur: 0.2, vol: 0.2, type: 'sine' });
      [0, 4, 7, 12, 16].slice(0, 2 + n).forEach((s, i) => note(d, C + s, { at: at0 + i * 0.08, dur: 0.16, vol: 0.13, type: 'triangle' }));
      const end = at0 + (1 + n) * 0.08 + 0.1;
      [0, 4, 7].forEach(s => note(d, C + 12 + s, { at: end, dur: 0.55, vol: 0.055, type: 'square' }));
      if (!lite()) { tone(d, { freq: 260, to: 740, glide: 0.1, at: end + 0.05, dur: 0.16, vol: 0.09, type: 'sine' }); noise(d, { at: end, dur: 0.3, vol: 0.04, type: 'highpass', freq: 5500 }); }
    },
    /* Level up: a quick climb up the key, a bass thump and the held top chord */
    level_up: d => {
      [0, 4, 7, 12, 16].forEach((s, i) => note(d, C + s, { at: i * 0.065, dur: 0.14, vol: 0.14, type: 'triangle' }));
      tone(d, { freq: 120, to: 60, dur: 0.22, vol: 0.2, type: 'sine' });
      [12, 16, 19].forEach(s => note(d, C + 12 + s, { at: 0.34, dur: 0.6, vol: 0.06, type: 'square' }));
      if (!lite()) [0, 2, 4, 7, 9].forEach((s, i) => note(d, C + 24 + s, { at: 0.4 + i * 0.06, dur: 0.12, vol: 0.045, type: 'sine' }));
    },
    /* A beast joins you: a soft pop, a boing, a happy two-note chirp and a bright sting */
    beast_caught: d => {
      noise(d, { dur: 0.08, vol: 0.14, type: 'bandpass', freq: 1800, q: 1.2 });
      tone(d, { freq: 220, to: 700, glide: 0.12, at: 0.02, dur: 0.18, vol: 0.14, type: 'triangle' });
      tone(d, { freq: 1568, to: 1800, at: 0.24, dur: 0.07, vol: 0.09, type: 'triangle' });
      tone(d, { freq: 1976, to: 2400, at: 0.32, dur: 0.09, vol: 0.09, type: 'triangle' });
      [0, 4, 7].forEach(s => note(d, C + 12 + s, { at: 0.42, dur: 0.45, vol: 0.06, type: 'square' }));
      if (!lite()) noise(d, { at: 0.42, dur: 0.25, vol: 0.04, type: 'highpass', freq: 5000 });
    },
    /* A rare drop: a rising shimmer, a bell ladder over the pentatonic scale, a long chord */
    rare_drop: d => {
      tone(d, { freq: 400, to: 2000, glide: 0.4, dur: 0.45, vol: 0.07, type: 'sine' });
      [0, 2, 4, 7, 9, 12].forEach((s, i) => note(d, C + 12 + s, { at: 0.25 + i * 0.07, dur: 0.2, vol: 0.1, type: 'triangle' }));
      [0, 4, 7].forEach(s => note(d, C + 12 + s, { at: 0.7, dur: 0.45, vol: 0.06, type: 'square' }));
      if (!lite()) noise(d, { at: 0.3, dur: 0.5, vol: 0.04, type: 'highpass', freq: 6000 });
    },
    /* A combo bursts: a pop and a quick sprinkle up the scale */
    combo_burst: d => {
      noise(d, { dur: 0.1, vol: 0.14, type: 'bandpass', freq: 2200, q: 1 });
      [0, 2, 4, 7, 9, 12].forEach((s, i) => note(d, C + 12 + s, { at: 0.03 + i * 0.05, dur: 0.1, vol: 0.09, type: 'square' }));
      tone(d, { freq: 300, to: 100, dur: 0.12, vol: 0.14, type: 'sine' });
    },
    /* A coin chest: a creak, the lid, a spill of coins and a chime */
    chest: d => {
      tone(d, { freq: 150, to: 240, glide: 0.2, dur: 0.24, vol: 0.07, type: 'sawtooth' });
      noise(d, { at: 0.25, dur: 0.1, vol: 0.12, type: 'lowpass', freq: 900 });
      for (let i = 0; i < (lite() ? 4 : 7); i++) tone(d, { freq: 1500 + ((i * 337) % 900), at: 0.3 + i * 0.05, dur: 0.07, vol: 0.07, type: 'square' });
      [0, 4, 7].forEach(s => note(d, C + 12 + s, { at: 0.62, dur: 0.5, vol: 0.06, type: 'triangle' }));
    },
    /* A beast's mood on top of its own call: happy chirp, angry huff, sad squeak (Sound.bark) */
    bark_happy: d => { tone(d, { freq: 1400, to: 2100, dur: 0.07, vol: 0.08, type: 'triangle' }); tone(d, { freq: 1800, to: 2600, at: 0.09, dur: 0.08, vol: 0.08, type: 'triangle' }); },
    bark_angry: d => { noise(d, { dur: 0.16, vol: 0.12, type: 'lowpass', freq: 700, to: 250, q: 1.2 }); tone(d, { freq: 110, to: 80, dur: 0.15, vol: 0.12, type: 'sawtooth' }); },
    bark_sad: d => { tone(d, { freq: 1000, to: 560, dur: 0.22, vol: 0.08, type: 'triangle' }); tone(d, { freq: 560, to: 500, at: 0.22, dur: 0.12, vol: 0.05, type: 'sine' }); },
  };
}

/** Each voice's level against its class (measured offline by __tests__/sound-juice.test.js: a class stays within 3 dB of its mean). */
const LEVEL = {
  ui_tab: 1, ui_open: 1.06, ui_close: 1, ui_buy: 0.7, ui_poor: 0.65, ui_on: 1.15, ui_off: 1.15, ui_reward: 1.25,
  fanfare: 0.66, lose_funny: 1.5, egg_hatch: 1, level_up: 1, beast_caught: 1.25, rare_drop: 1.25, combo_burst: 1, chest: 1.7,
  bark_happy: 1.3, bark_angry: 0.65, bark_sad: 1.35,
};

/** name -> (dest, arg) => void, each voice built with its own level. */
export function makeVoices(h) {
  const out = {};
  for (const [name, k] of Object.entries(LEVEL)) {
    out[name] = build({ ...h, tone: (d, o) => h.tone(d, { ...o, vol: o.vol * k }), noise: (d, o) => h.noise(d, { ...o, vol: o.vol * k }) })[name];
  }
  return out;
}
