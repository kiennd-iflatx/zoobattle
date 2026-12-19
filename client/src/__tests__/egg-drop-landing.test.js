/** The egg's landing is told by the phase of its fall, not by a 34 ms window: a slow frame (an old iPad) must still land it (the newcomer's scenario waited for this forever). */
import * as THREE from 'three';

jest.mock('../game/state.js', () => ({ getWorld: () => ({ dynamicRoot: new (require('three').Group)() }) }));
jest.mock('../game/settings.js', () => ({ Settings: { qualityProfile: () => ({ particles: 100 }), get: () => false } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: () => {} } }));
jest.mock('../ui/sfx-text.js', () => ({ sfxText: () => null }));
jest.mock('../engine/kit.js', () => ({ kit: { toonMat: () => new (require('three').MeshBasicMaterial)(), customMat: () => new (require('three').MeshBasicMaterial)() }, B: () => new (require('three').Object3D)(), G: {}, add: () => new (require('three').Object3D)(), grp: () => new (require('three').Group)() }));
jest.mock('../game/spirit-egg.js', () => ({ spiritEgg: () => ({ g: new (require('three').Group)(), look: { scale: 1 }, top: 1 }) }));

import { eggDrop } from '../game/spirit-fx/egg.js';

test.each([0.016, 0.033, 0.041, 0.047, 0.0495, 0.05, 0.1, 0.25])('lands once with frames of %s s', dt => {
  let landed = 0;
  const fx = eggDrop({ x: 0, y: 0, z: 0 }, { sky: 11, fall: 0.75, onLand: () => landed++ });
  for (let i = 0; i < 400 && !fx.done; i++) fx.update(dt);
  expect(landed).toBe(1);
  expect(fx.done).toBe(true);
  fx.dispose();
  expect(THREE).toBeTruthy();
});

// A strong phone has fast frames and one long one: the first draw of the egg and its dust compiles shaders, or the tab was
// hidden and shown (rAF paused, the first frame back is the clamped 50 ms). Wherever that one frame falls, the egg still lands.
test('lands once when one long frame falls anywhere in a run of 8 ms frames (a hitch, a hidden tab)', () => {
  const fails = [];
  for (const long of [0.05, 0.1, 0.5]) {
    for (let at = 0; at < 1.2; at += 0.003) {
      let landed = 0, t = 0, hit = false;
      const fx = eggDrop({ x: 0, y: 0, z: 0 }, { sky: 11, fall: 0.75, onLand: () => landed++ });
      for (let i = 0; i < 2000 && !fx.done; i++) {
        const dt = !hit && t >= at ? (hit = true, long) : 0.008;
        t += dt; fx.update(dt);
      }
      if (landed !== 1) fails.push(`${long}@${at.toFixed(3)}:${landed}`);
      fx.dispose();
    }
  }
  expect(fails).toEqual([]);
});
