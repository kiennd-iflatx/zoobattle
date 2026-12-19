/**
 * Battle demo: every number of the match in one place (client/battle.html, ./main.js).
 * Lengths in metres, times in seconds. The house stands at the origin; +x is the cabin's porch side.
 */

/** The field: the cabin in the middle, 4 guard posts round it, open ground outside their rings for the drops. */
export const LAYOUT = {
  houseScale: 1.0,             // the homestead cabin (homestead/cabin.js) × this: ridge 5.45 m
  field: 27,                   // radius of the grass (m)
  dropMax: 24,                 // a drop must land inside this radius
  dropFromHouse: 9.0,          // ...and at least this far from the house's middle
  ringPad: 1.2,                // ...and this far outside every guard ring
  postR: 3.0,                  // a guard post's ring (its guards wander inside, rush out at whoever enters)
  posts: [[8, 8], [-8, 8], [-8, -8], [8, -8]],
  chase: 3.6, houseGuard: 2.6,                  // a guard chases at most this far past its ring, then goes home
};

export const MATCH = {
  time: 90,                    // s
  stars: [50, 100],            // paint % that earns a star
  unlockAt: [0, 14, 28],      // when each wave can be dropped (s)
  waveAt: [4, 20, 36],       // when the machine drops each wave by itself (s) unless the viewer dropped it already
  waveSpread: 2.4,             // the machine's sweep over one wave (s)
  streamEvery: 0.13,           // a held finger drops one every so often (s)
  dragEvery: 1.25,             // a dragged finger drops one every so far (m)
};

/**
 * The attacking army: 3 waves of 9. A beast's role, weight, speed and way of moving come from its creature card
 * (shared/creature-card.ts): tank = big (rams posts), skirmisher = small fast (runs to the house), fly = bird (roof),
 * pack = 3 together on one guard, support = heals the thickest crowd, control = spits from afar, hunter / bruiser = brawler.
 */
export const WAVES = [
  ['rhino', 'wolf', 'wolf', 'wolf', 'tiger', 'lion', 'camel', 'antelope', 'capybara'],   // the brawlers first: the guards push them back
  ['bison', 'wolf', 'wolf', 'wolf', 'cheetah', 'arctic_fox', 'eagle', 'deer', 'koala'],
  ['hippo', 'wolf', 'wolf', 'wolf', 'zebra', 'owl', 'toucan', 'alpaca', 'sheep'],          // the painters last
];

/** The guards: 3 to a post. */
export const GUARDS = [
  ['gorilla', 'crocodile', 'peacock'],
  ['sun_bear', 'warthog', 'raccoon'],
  ['gorilla', 'kangaroo', 'hedgehog'],
  ['panda', 'crocodile', 'chameleon'],
];

/**
 * On screen every beast is sized from its card's weight into this band (its longest side, m): the biggest is never
 * more than 2× the smallest, and the house (5.45 m to the ridge) is over 3× the tallest (`tall`, m).
 */
export const SIZE = { min: 1.5, max: 2.9, massLo: 0.5, massHi: 2.4, tall: 1.78 };

/** Card numbers → this match. */
export const TUNE = {
  speed: 0.62,                 // card spd → m/s
  hp: 0.5,                     // card hp × (a duel is over in 1.5–2 s)
  atk: 1,                      // card atk ×
  guardHp: 1.55,               // guards are tougher than their cards (they fight at home): wave 1 alone is pushed back
  guardAtk: 1.25,
  heal: 9,                     // a support's heal per pulse (hp)
  healEvery: 1.6,
  healR: 3.4,
  postHp: 260,                 // a post takes so many hp of ramming before it is taken
  brawlAfter: 0.8,             // two beasts trading blows this long merge into a brawl cloud
  brawlTick: 0.18,
  dizzy: 0.7,                  // a beaten beast sits stunned this long, then puffs into smoke
  cdK: 0.45,                   // card cd × (blows come thick and fast)
  chainEvery: 0.08,            // the light blows of a chain follow this close (s); the 3rd is the big one
  postGuards: 3,               // a post keeps this many guards out...
  reinforce: 3.2,              // ...a new one jumps out of its tower every so often while it stands (s)
  reinforceMax: 5,             // at most so many new ones a post
};

/** The viewer's taps: quick taps build a combo; a full bar sends the army into a frenzy. */
export const TAP = {
  window: 0.75,                // a drop or bolt within this of the last one keeps the combo (s)
  frenzyAt: [7, 16, 26],       // combo counts that set off a frenzy (the attackers faster and harder for frenzySec)
  frenzySec: 4.5,
  smiteR: 3.2,                 // a bolt strikes every guard this near the tap
  smite: 16,                   // its strength (× the blow's damage)
  boltEvery: 5,                // a bolt charges this often (3 at most; a post taken gives one more)
};

/** Paint: the house shell is cut into cells (m); a blow on the house paints a few of them. */
export const PAINT = {
  wallCell: 1.05, roofCell: 1.2,
  cells: { bite: 1.2, ram: 3, spit: 1.6, dive: 1.8, stomp: 2.5, charge: 2.4 },   // cells per blow by kind
};

/** Per graphics level (Settings.quality): how much is drawn and how often far beasts are posed. */
export const LEVELS = {
  low:    { clouds: 1, words: 2, shake: 0.6, poseFar: 3, sparks: 0.5, limbs: 2, tier: 1, skill: 0.5 },
  medium: { clouds: 2, words: 3, shake: 0.85, poseFar: 2, sparks: 0.8, limbs: 3, tier: 2, skill: 0.8 },
  high:   { clouds: 3, words: 4, shake: 1, poseFar: 2, sparks: 1, limbs: 4, tier: 3, skill: 1 },
};
