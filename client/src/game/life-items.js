/**
 * What a person holds while doing the everyday acts (NANA-LIVE-DEV §2): small toon boxes held at the palm (the model's
 * `hand` group: world.js personModel and, for a data character such as Nana, characters/character-model.js). The
 * acts (life-acts.js) put the right one in the hand for as long as they play (`tempItem`, so what the player really
 * holds is never changed) and take it back after.
 *
 * Hand frame: the arm hangs along -y, +x is the person's front. An item marked `upright` in LIFE_ITEMS is turned back
 * each frame against the arm's swing, so it stays level in the world (a can, a book, a cup) and only tips as the act
 * wants; the others swing with the hand (a ladle dips into the pot ahead as the arm goes up).
 * Colours: the homestead's palette, as the same things standing in the home (furniture-kit.js).
 */
import { Registry } from '../engine/registry.js';
import { B, add, G, mergeParts } from '../engine/kit.js';
import { t as tt } from '../i18n.js';

// the homestead's palette (homestead/paint.js PAL; copied: paint.js pulls in the day's light and the page)
const PAL = { woodD: 0x6c4223, wood2: 0xc28a4a, brick: 0xa64e34, cream: 0xf3e6c9, iron: 0x555d66, ironL: 0x8c969f };
const CAN = 0x76a67e, STRAW = 0xe4c45a, HANDLE = 0xc89a5a, GRAIN = 0xe8c860; // CAN: furniture-kit's can (grey-blue mixed with the leaf green)

Registry.defineItem({ // bình tưới: held by its top handle, the body hanging below the hand, the spout forward
  id: 'watering_can', name: tt('home.itemWateringCan'),
  model(g) {
    B(0.22, 0.2, 0.14, CAN, 0, -0.27, 0, g);                       // the body
    B(0.15, 0.03, 0.03, PAL.ironL, 0, -0.06, 0, g);                // the handle in the hand
    B(0.03, 0.05, 0.03, PAL.ironL, -0.06, -0.08, 0, g); B(0.03, 0.05, 0.03, PAL.ironL, 0.06, -0.08, 0, g);
    const sp = B(0.2, 0.03, 0.03, CAN, 0.17, -0.2, 0, g); sp.rotation.z = 0.6; // the spout, up and out
    B(0.04, 0.06, 0.06, PAL.ironL, 0.26, -0.15, 0, g);             // the rose
    mergeParts(g, 'life|can');
  },
});
Registry.defineItem({ // chổi: the shaft through the hand, the straw head down at the ground ahead
  id: 'broom', name: tt('home.itemBroom'),
  model(g) {
    B(0.035, 1.02, 0.035, HANDLE, 0, -0.74, 0, g);                 // the shaft (a hand's width above the grip)
    B(0.06, 0.05, 0.2, PAL.woodD, 0, -0.78, 0, g);                 // the binding
    B(0.07, 0.12, 0.26, STRAW, 0, -0.9, 0, g); B(0.06, 0.06, 0.3, STRAW, 0, -0.96, 0, g); // the straw, flared
    mergeParts(g, 'life|broom');
  },
});
Registry.defineItem({ // muôi: a ladle held at the end of its handle, the bowl ahead of the hand
  id: 'pot_ladle', name: tt('home.itemLadle'),
  model(g) {
    B(0.025, 0.34, 0.025, PAL.ironL, 0, -0.36, 0, g);
    B(0.1, 0.05, 0.1, PAL.iron, 0.02, -0.42, 0, g);
    B(0.035, 0.06, 0.035, PAL.woodD, 0, -0.03, 0, g);              // the wooden end in the hand
    mergeParts(g, 'life|ladle');
  },
});
Registry.defineItem({ // quyển sách: held open in front, the pages toward the reader
  id: 'book', name: tt('home.itemBook'),
  model(g) {
    B(0.03, 0.24, 0.34, 0x4f7ea6, 0.06, -0.12, 0, g);              // the open cover
    B(0.025, 0.22, 0.155, PAL.cream, 0.04, -0.11, 0.083, g); B(0.025, 0.22, 0.155, PAL.cream, 0.04, -0.11, -0.083, g);
    B(0.03, 0.22, 0.012, PAL.woodD, 0.035, -0.11, 0, g);           // the fold between the pages
    mergeParts(g, 'life|book');
  },
});
Registry.defineItem({ // sổ và bút: the pen in the hand, the diary flat on the other palm just below its tip
  id: 'diary_pen', name: tt('home.itemDiaryPen'),
  model(g) {
    const pen = B(0.02, 0.15, 0.02, 0x2f3b52, 0.02, -0.15, 0, g); pen.rotation.z = 0.35;
    B(0.022, 0.03, 0.022, 0xd9a15c, -0.02, 0, 0, g);               // the cap end
    B(0.22, 0.03, 0.3, PAL.brick, 0.1, -0.24, 0.1, g);           // the diary, open
    B(0.2, 0.012, 0.27, PAL.cream, 0.1, -0.21, 0.1, g);
    mergeParts(g, 'life|diary');
  },
});
Registry.defineItem({ // gáo thóc: a wooden scoop of grain with a short handle
  id: 'feed_scoop', name: tt('home.itemFeedScoop'),
  model(g) {
    B(0.16, 0.08, 0.16, PAL.wood2, 0.1, -0.1, 0, g);
    B(0.13, 0.02, 0.13, GRAIN, 0.1, -0.025, 0, g);                 // the grain heaped in it
    B(0.1, 0.03, 0.03, PAL.woodD, 0, -0.06, 0, g);                 // the handle
    mergeParts(g, 'life|scoop');
  },
});
// the teacup is the home's own (homestead/rest.js): life_sit_porch reuses it

/**
 * act → what is held and how: `upright` keeps it level against the arm's swing, `tilt(t)` (rad, > 0 tips its bottom
 * forward / its top back) on top. Kept here with the models so a new item and its hold are one edit.
 */
export const LIFE_ITEMS = {
  life_water: { item: 'watering_can', upright: true, tilt: t => -0.55 - Math.sin(t * 1.6) * 0.15 }, // the spout tipped down
  life_sweep: { item: 'broom', upright: true, tilt: t => 0.45 + Math.sin(t * 3.2) * 0.25 },
  life_cook: { item: 'pot_ladle' },
  life_stir: { item: 'pot_ladle' },
  life_read: { item: 'book', upright: true, tilt: () => 0.3 },
  life_write: { item: 'diary_pen', upright: true, tilt: () => 0.1 },
  life_feed_hens: { item: 'feed_scoop', upright: true, tilt: t => -0.2 - Math.max(0, Math.sin(t * 7)) * 0.5 },
  life_sit_porch: { item: 'teacup', upright: true, tilt: () => 0 },
};
