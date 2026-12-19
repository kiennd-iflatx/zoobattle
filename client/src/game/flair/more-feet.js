/**
 * Phong cách "Dưới chân" looks of the third wave (game-data flair.items, slot feet), one class each, all
 * answering the wearer's steps (look-kit.js StepEffect); what they leave lies on the ground in shared pools.
 *
 *   leafSteps    Bước lá xanh   a green leaf settles at every footfall, a few swirl up       shared: 1
 *   starSteps    Bước chân sao  a gold star stamped at every step, a twinkle                  shared: 2
 *   fireSteps    Bước lửa       cheeky flame footprints that burn out, embers                  shared: 2
 *   rainbowTrail Vệt cầu vồng   every step paints a short rainbow stripe across the path      shared: 2
 */
import { kit, B } from '../../engine/kit.js';
import { Flair } from './flair.js';
import { TAU, GOLD, starGeo } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { POOL2 } from './back-looks.js';
import { toyGeo, toyMat, leafGeo, leafMat, StepEffect } from './look-kit.js';

const pick = list => list[Math.floor(Math.random() * list.length)];

/** A small leaf: tapered at both ends, a little fuller before the tip (8 outline points, 8 triangles at most). */
const LEAF = () => leafGeo('step2', [[0.19, 0, 0.012], [0.12, 0.035, 0.004], [0.03, 0.05, 0], [-0.07, 0.03, 0], [-0.15, 0, 0], [-0.07, -0.03, 0], [0.03, -0.05, 0], [0.12, -0.035, 0.004]], [0.02, 0]);
const STAR_FLAT = () => starGeo(0.17, 0.075, 0.03).rotateX(-Math.PI / 2);
const PRINT = () => toyGeo('step-fire', g => { // a footprint made of flames: sole + four toes, each with a flame tip
  B(0.13, 0.03, 0.14, 0xe8501e, -0.02, 0, 0, g); B(0.07, 0.034, 0.08, 0xffc93a, -0.02, 0, 0, g);
  for (const [x, z] of [[0.09, -0.06], [0.12, -0.02], [0.12, 0.02], [0.09, 0.06]]) { B(0.05, 0.03, 0.04, 0xe8501e, x, 0, z, g); B(0.025, 0.034, 0.025, 0xffc93a, x + 0.01, 0, z, g); }
});
const RAINBOW = ['d8483c', 'f08a2c', 'f2c335', '58b05a', '4fa9df', '9a6bd6'].map(h => parseInt(h, 16));
const BAND = () => toyGeo('step-rainbow', g => RAINBOW.forEach((c, i) => B(0.045, 0.02, 0.5, c, (i - 2.5) * 0.045, 0, 0, g)));

const FEET3_POOLS = {
  leaf: () => ({ geo: LEAF(), mat: leafMat('leafStep', 0x0c1806), n: 220, opts: { colors: true } }),
  star: () => ({ geo: STAR_FLAT(), mat: kit.toonMat({ color: 0xffffff, emissive: 0x5a4200 }), n: 200, opts: { colors: true } }),
  fire: () => ({ geo: PRINT(), mat: toyMat('fireStep', 0x401404), n: 200 }),
  band: () => ({ geo: BAND(), mat: toyMat('rainbowStep', 0x20202a), n: 140 }),
};
const LEAF_COLS = [0x5fa836, 0x7cc243, 0xa8c93a, 0xe0a82e, 0xd9582a];
const STAR_COLS = [GOLD, 0xffb43a, 0xfff0a0];

// Bước lá xanh: a leaf settles where each foot lands; now and then it flutters up first
class LeafStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.leaves = this.shared('leafStep', FEET3_POOLS.leaf); this.n = 0; }
  step(x, y, z, dir, s, moving) {
    this.leaves.emit(x, y, z, { size: s * (0.8 + Math.random() * 0.25), life: 2.8, shape: 'bloom', flat: true, ry: Math.random() * TAU, color: pick(LEAF_COLS) });
    if (moving && !this.low && ++this.n % 3 === 0) this.leaves.emit(x, y + 0.1, z, { vy: 1.1, vx: (Math.random() - 0.5) * 0.8, grav: 1.6, size: s * 0.75, life: 1.1, shape: 'hold', spin: 5, color: pick(LEAF_COLS) });
  }
}
Flair.define('leafSteps', LeafStepsEffect);

// Bước chân sao: a gold star stamped under each foot, a twinkle over it
class StarStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.stars = this.shared('starStep', FEET3_POOLS.star); this.tw = this.shared('sparkGold', POOLS.sparkGold); }
  step(x, y, z, dir, s) {
    this.stars.emit(x, y, z, { size: s * 1.1, life: 3, shape: 'bloom', flat: true, ry: -dir + (Math.random() - 0.5) * 0.6, color: pick(STAR_COLS) });
    if (!this.low || Math.random() < 0.5) this.tw.emit(x, y + 0.12, z, { size: 0.3 * s, life: 0.5, shape: 'twinkle', spin: 1 });
  }
}
Flair.define('starSteps', StarStepsEffect);

// Bước lửa: flame footprints that glow, then fade like embers; a cheeky puff of sparks
class FireStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.prints = this.shared('fireStep', FEET3_POOLS.fire); this.embers = this.shared('ember', POOL2.ember); }
  step(x, y, z, dir, s, moving) {
    this.prints.emit(x, y, z, { size: s * 2.1, life: 2.2, shape: 'bloom', flat: true, ry: -dir });
    for (let i = 0; i < (this.low ? 1 : 3); i++) this.embers.emit(x, y + 0.05, z, { vx: (Math.random() - 0.5) * 0.5, vy: 0.7 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.5, size: 0.07 * s + 0.02, life: 0.5, color: pick([0xff8a2a, 0xffb43a, 0xffd23f]), upright: true });
  }
}
Flair.define('fireSteps', FireStepsEffect);

// Vệt cầu vồng: each step paints a short rainbow stripe across the path
class RainbowTrailEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.bands = this.shared('rainbowStep', FEET3_POOLS.band); this.tw = this.shared('pinkSpark', POOLS.pinkSpark); }
  step(x, y, z, dir, s, moving) {
    this.bands.emit(x, y, z, { size: s * 2, life: 3.4, shape: 'bloom', flat: true, ry: -dir });
    if (moving && !this.low) this.tw.emit(x, y + 0.1, z, { size: 0.04, vy: 0.5, life: 0.6, spin: 4 });
  }
}
Flair.define('rainbowTrail', RainbowTrailEffect);
