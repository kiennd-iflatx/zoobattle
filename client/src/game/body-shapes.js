/**
 * Dáng người — the body shapes a person can have (game-data `hair.shapes` names the same ids; all free).
 * A shape only stretches the standard person (world.js personModel) part by part: the torso wider / deeper /
 * taller, the legs and arms longer or shorter, thicker or thinner. The head keeps its size and rides up or
 * down on the neck. Hit tests and the collision radius never change.
 *
 * Everything that hangs on a person reads where it goes from `shapeAnchors()` (one table, pure): the head
 * offset for hats, glasses and head looks, the torso frame for shirts, capes, backpacks and wings, the hip
 * for sitting, the seat / hip / shoulder / reach for riding, the name tag lift. Never fix an item for a shape.
 *
 * Knobs (1 = the standard person): `w` torso width (z), `d` torso depth (x), `h` torso height, `leg` leg
 * length, `legW` leg thickness, `arm` arm length, `armW` arm thickness; optional `neck` (metres of neck shown
 * between torso and head), `sh` (shoulder width when wider than the waist: a chest block, arms further out),
 * `belly` (0..1: a belly block out in front and a little at the sides). Exaggerated on purpose: the game
 * camera is far, a body has to read as fat or thin from there.
 */

export const BODY_SHAPES = {
  normal: { w: 1, d: 1, h: 1, leg: 1, legW: 1, arm: 1, armW: 1 },
  round: { w: 1.45, d: 1.8, h: 0.95, leg: 0.82, legW: 1.5, arm: 0.9, armW: 1.5, belly: 1 },          // béo tròn: a barrel with a belly
  thin: { w: 0.6, d: 0.62, h: 1.12, leg: 1.16, legW: 0.58, arm: 1.12, armW: 0.58, neck: 0.04 },      // gầy nhom: a stick
  lanky: { w: 0.8, d: 0.82, h: 1.12, leg: 1.45, legW: 0.72, arm: 1.28, armW: 0.72, neck: 0.12 },     // cao lêu nghêu: legs and neck
  stout: { w: 1.35, d: 1.55, h: 0.8, leg: 0.6, legW: 1.4, arm: 0.8, armW: 1.35, belly: 0.7 },       // lùn mập: short and round
  buff: { w: 0.95, sh: 1.55, d: 1.15, h: 1.06, leg: 1, legW: 1.2, arm: 1.06, armW: 1.8 },             // vai u thịt bắp: shoulders, arms, a narrow waist
  sumo: { w: 1.7, sh: 1.8, d: 1.95, h: 0.92, leg: 0.68, legW: 1.75, arm: 0.95, armW: 1.75, belly: 1 }, // đô vật sumo: the widest body there is
  beer: { w: 0.8, d: 0.85, h: 1, leg: 1.05, legW: 0.68, arm: 1, armW: 0.68, belly: 1 },              // bụng bia: thin limbs round a belly
  model: { w: 0.85, d: 0.85, h: 1, leg: 1.7, legW: 0.8, arm: 1.15, armW: 0.8 },                       // chân dài miên man: all legs
  ape: { w: 1.05, sh: 1.25, d: 1.1, h: 0.95, leg: 0.82, legW: 1.1, arm: 1.65, armW: 1.15 },           // tay dài như vượn: arms down to the knees
  neck: { w: 0.85, d: 0.85, h: 1.05, leg: 1.1, legW: 0.8, arm: 1.05, armW: 0.8, neck: 0.32 },         // cổ cao ngồng: a giraffe's neck
  tiny: { w: 0.8, d: 0.8, h: 0.78, leg: 0.6, legW: 0.85, arm: 0.72, armW: 0.85 },                     // nhí nhắt: small all over, same head
  giant: { w: 1.2, sh: 1.9, d: 1.35, h: 1.15, leg: 1.15, legW: 1.5, arm: 1.2, armW: 1.9 },            // lực sĩ khổng lồ: the buff body, bigger
};
export const SHAPE_IDS = Object.keys(BODY_SHAPES);

/** The shape a look has: its own choice, else the standard one. */
export const shapeOf = look => (look && look.shape && BODY_SHAPES[look.shape] ? look.shape : 'normal');

// The standard person (world.js personModel, person-designs.js): where each part sits, metres above the feet
export const STD = {
  hipY: 0.6, neckY: 1.26, torsoH: 0.66, shoulderUp: 0.62, torsoHalfW: 0.32, torsoHalfD: 0.18,
  legZ: 0.15, legHalfW: 0.13, legLen: 0.65, armZ: 0.41, armHalf: 0.09, reach: 0.6,
  seatY: 0.24, torsoBottom: 0.58, wingY: 1.2, headFront: [0.26, 1.78],
};

const cache = new Map();
/**
 * Where everything goes on a person of shape `id` (pure; same object for the same id).
 * Frames map a point given at standard standing height (x forward, y up, z side) to the shaped person:
 *   head:  p + (0, headDy, 0)                         hats, glasses, head looks, hair, face
 *   torso: (x·d, hipY + (y − 0.6)·h, z·w)             shirts, capes, backpacks (scale as well as move)
 *   back:  p + back.{x, y}                            things that move on the back (wings): no scaling
 */
export function shapeAnchors(id) {
  const key = BODY_SHAPES[id] ? id : 'normal';
  let a = cache.get(key);
  if (a) return a;
  const s = { neck: 0, belly: 0, ...BODY_SHAPES[key] };
  s.sh = Math.max(s.w, s.sh || 0);
  const hipY = STD.hipY * s.leg, torsoTop = hipY + STD.torsoH * s.h, neckY = torsoTop + s.neck;
  const torsoY = y => hipY + (y - STD.hipY) * s.h;
  a = Object.freeze({
    id: key, ...s,
    hipY, torsoTop, neckY, headDy: neckY - STD.neckY,
    shoulderY: hipY + STD.shoulderUp * s.h,
    legZ: Math.max(STD.legZ * s.w, STD.legHalfW * s.legW + 0.02),
    legHalfW: STD.legHalfW * s.legW, legLen: STD.legLen * s.leg,
    armZ: STD.torsoHalfW * s.sh + STD.armZ - STD.torsoHalfW + (s.armW - 1) * STD.armHalf,
    armHalf: STD.armHalf * s.armW, reach: STD.reach * s.arm,
    // On a mount the torso's bottom keeps the same height over the back whatever the legs
    seatY: STD.seatY + (torsoY(STD.torsoBottom) - STD.torsoBottom),
    headFront: [STD.headFront[0], STD.headFront[1] + (neckY - STD.neckY)],
    torso: { y: hipY - STD.hipY * s.h, sx: s.d, sy: s.h, sz: s.w },
    back: { x: -STD.torsoHalfD * (s.d - 1), y: torsoY(STD.wingY) - STD.wingY },
    sitDy: STD.hipY - hipY, // a seated person goes this much lower (short legs) or higher, at scale 1
    // How much further out the body reaches than the standard one (arms at the sides, belly in front):
    // looks that orbit round a person (aura) widen their circle by this
    wide: Math.max(1, (STD.torsoHalfW * s.sh + STD.armZ - STD.torsoHalfW + (s.armW - 1) * STD.armHalf + 0.11 * s.armW) / 0.52,
      (STD.torsoHalfD + 0.14 * s.belly) * s.d / 0.52),
  });
  cache.set(key, a);
  return a;
}

/** How often a random visitor gets each shape (a crowd of mostly ordinary people with plenty of odd ones). */
export const SHAPE_WEIGHTS = { normal: 4, round: 1.4, thin: 1.2, lanky: 1, stout: 1.2, buff: 0.9, sumo: 0.5, beer: 0.9, model: 0.6, ape: 0.4, neck: 0.4, tiny: 0.7, giant: 0.5 };
/** A random shape by SHAPE_WEIGHTS; `rnd` returns 0..1 (pass a seeded one where the caller is deterministic). */
export function randomShape(rnd = Math.random) {
  const total = SHAPE_IDS.reduce((n, id) => n + (SHAPE_WEIGHTS[id] || 0), 0);
  let r = rnd() * total;
  for (const id of SHAPE_IDS) { r -= SHAPE_WEIGHTS[id] || 0; if (r < 0) return id; }
  return 'normal';
}
