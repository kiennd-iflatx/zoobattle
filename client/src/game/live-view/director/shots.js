/**
 * The live view's film director: its shots and its numbers, as data (docs/nana-live/camera-film-research.md §7).
 * Pure: no THREE, no DOM. The rules that use them are ./core.js, the camera maths ./frame.js.
 *
 * A shot is described in screen terms around its subject (Nana, or the guest she talks to), never in world places:
 *   dist    camera distance from the subject's focus point, in person heights (1 = her height, ~1.9 m × her scale; Nana
 *           is a big-headed figure: her head alone is ~0.8 m, so a head-and-shoulders close-up stands ~1.65 heights off)
 *   focusH  the height of the focus point on her body, as a share of her height (0.76 = her eyes, 0.42 = her hands)
 *   pitch   degrees the camera sits above the focus point (0 = eye level, + = looking down)
 *   yaw     camera azimuths to choose from, degrees round her FROM HER FACING (0 = in front of her, 180 = behind her);
 *           a sign is a side: the director keeps the 180° line and the 30° rule by picking among them (both signs tried)
 *   fov     vertical lens in degrees (three.js PerspectiveCamera.fov, zoom 1): long lens for close, wide for establishing
 *   hold    [min, max] seconds on screen. min is a floor (never cut before it, events and place / day changes aside);
 *           a cut point is taken once the shot has held its own target, a seeded pick between min and max
 *   third   where the focus point sits on screen, in normalised device coordinates (-1..1): [x, y]; x is mirrored to
 *           give lead room (space on the side she faces or walks to), y = 1/3 is the upper third line
 *   size    a step on the size ladder (0 establishing … 3 close / insert): two cuts in a row on the same subject change
 *           it by at least one step or by at least 30°, and never by more than two steps (no EST straight to CLOSE)
 *   ahead   (INSERT) the focus point this many metres in front of her: what her hands hold
 *   back, shoulder  (OTS) the camera this far behind the near one and this far to the side of the line, metres
 *   move    'static' | 'pan' (camera still, the aim eases to keep her composed) | 'push' (a slow push-in by `push`
 *           of the distance over the shot) | 'track' (follows her at her pace, `lag` seconds behind)
 */

const DEG = Math.PI / 180;

/** Every shot of the live view, by id. */
export const SHOTS = Object.freeze({
  EST: Object.freeze({ id: 'EST', size: 0, dist: 11, focusH: 0.5, pitch: 24, yaw: [40, 70, 110], fov: 46, hold: [12, 25], third: [0.33, -0.3], move: 'pan',
    use: 'start of a scene, a new place or time of day: the whole yard, Nana small' }),
  WIDE: Object.freeze({ id: 'WIDE', size: 1, dist: 4.6, focusH: 0.5, pitch: 12, yaw: [30, 60, 100, 140], fov: 38, hold: [15, 35], third: [0.33, -0.12], move: 'pan',
    use: 'the master: full body and the room round her' }),
  MED: Object.freeze({ id: 'MED', size: 2, dist: 1.6, focusH: 0.72, pitch: 5, yaw: [35, 50, 70], fov: 31, hold: [10, 25], third: [0.33, 0.33], move: 'push', push: 0.05,
    use: 'waist up, 3/4 from the front: a task (cooking, reading, tending)' }),
  CLOSE: Object.freeze({ id: 'CLOSE', size: 3, dist: 1.65, focusH: 0.76, pitch: 3, yaw: [20, 35, 50], fov: 21, hold: [5, 12], third: [0.28, 0.33], move: 'push', push: 0.03,
    use: 'head and shoulders: a feeling, a line, a reaction' }),
  INSERT: Object.freeze({ id: 'INSERT', size: 3, dist: 1.05, focusH: 0.4, pitch: 45, yaw: [25, 45, 65], fov: 22, hold: [4, 5], third: [0, 0.1], move: 'static', ahead: 0.45,
    use: 'a detail: her hands, the pot, the can, the page (also a cutaway that covers a cut)' }),
  OTS: Object.freeze({ id: 'OTS', size: 2, dist: 1.6, focusH: 0.76, pitch: 4, yaw: [], fov: 27, hold: [4, 7], third: [0.3, 0.3], move: 'static', back: 1.6, shoulder: 1.35,
    use: 'over the shoulder of the one she talks to, alternating (shot / reverse shot), always on one side of the line' }),
  FOLLOW: Object.freeze({ id: 'FOLLOW', size: 1, dist: 2.9, focusH: 0.55, pitch: 13, yaw: [150, 125], fov: 34, hold: [6, 30], third: [0, -0.1], move: 'track', lag: 0.5,
    use: 'walking from A to B: behind her, 3/4, at her pace' }),
});
export const SHOT_IDS = Object.freeze(Object.keys(SHOTS));

/** What the scene is (from her state): which shots fit it, as weights (0 = never). The idiom of each scene type. */
export const IDIOMS = Object.freeze({
  idle: { EST: 0.5, WIDE: 3, MED: 2, CLOSE: 0.8, INSERT: 0.2, OTS: 0, FOLLOW: 0 },
  task: { EST: 0.35, WIDE: 2, MED: 3, CLOSE: 1, INSERT: 1.8, OTS: 0, FOLLOW: 0 },
  walk: { EST: 0.6, WIDE: 1.6, MED: 0, CLOSE: 0, INSERT: 0, OTS: 0, FOLLOW: 3.5 },
  talk: { EST: 0, WIDE: 0.8, MED: 1.4, CLOSE: 1.1, INSERT: 0.15, OTS: 4.5, FOLLOW: 0 },
});

/** The brain's mood (director.hint): a bias on the shots, a scale on the holds. */
export const MOODS = Object.freeze({
  calm: { w: { EST: 1.2, WIDE: 1.35, MED: 1.1, CLOSE: 0.7, INSERT: 0.8, OTS: 1, FOLLOW: 1 }, hold: 1.0, fade: 2.4 },
  happy: { w: { EST: 1, WIDE: 1.2, MED: 1, CLOSE: 0.9, INSERT: 1.15, OTS: 1.1, FOLLOW: 1.3 }, hold: 0.85, fade: 1.8 },
  emotional: { w: { EST: 0.6, WIDE: 0.75, MED: 1.25, CLOSE: 2.1, INSERT: 0.8, OTS: 1.2, FOLLOW: 0.9 }, hold: 1.1, fade: 2.5 },
});

/** The cut rules' numbers (seconds and metres). */
export const RULES = Object.freeze({
  minGap: 4,            // never two cuts closer than this
  cutDelay: 0.3,        // cut on action: the new shot starts this far into the move that made the cut point
  pointLife: 0.8,       // a cut point stays usable this long (the shot may reach its hold a moment later)
  pastMax: 5,           // no cut point by hold max + this: cut anyway (never while she talks)
  speechGuard: 1.5,     // no cut this long after a line starts
  exitSec: 1,           // the subject out of frame this long: a cut point that may come before the min hold
  hiddenSec: 1.5,       // … and hidden (more than hiddenShare of her) this long, the same
  hiddenShare: 0.6,
  fadeGap: 8,           // a place change this soon after a fade is a cut point, a time-of-day change nothing (no fade after a fade)
  talkHold: [4, 8],     // a talk: the singles and over-the-shoulders hold this (shot / reverse shot at the pace of the lines)
  angleMin: 30,         // the 30° rule (degrees), when the size step does not change
  maxStep: 2,           // the size ladder: at most two steps per cut
  eventWait: 8,         // a surprise waits for a cut point at most this long, then a short shot goes in
  eventEvery: 10,       // at most one event-driven cut per this many seconds (events in between merge)
  shortHold: [4, 5],    // the short shot an event puts in
  fade: [1.5, 2.5],     // place or time-of-day change: dip through dark, this long in all (the cut at the middle)
  black: { out: 1.1, hold: 0.9, in: 1.2 }, // a new day: to black, held, back
  talkM: 3.6,           // a person this near (and talking, or the brain's focus, or facing her) makes a talk scene
  guestM: 5.5,          // the guest of a talk scene; kept while within guestKeepM
  guestKeepM: 7.5,
  arriveM: 12,          // a person this near who was not here for arriveForget s: a guest arriving (a surprise)
  arriveForget: 60,
  lineMinM: 0.35,       // a camera this near the line between the two (either side) is on it: not allowed
  blockMax: 0.25,       // a candidate that hides more of her than this is refused (frame.js blockedShare: one face ray, or two body rays, may be)
  blockMaxNear: 0.2,    // … for the near shots (MED, OTS, CLOSE, INSERT): her face all clear (a body ray may be hidden)
  openSec: 1,           // the dollhouse opens in 0.9 s (building-view.js): a plain cut to a new place waits this long
  fgReach: 10,          // the near-edge test: rays this long (at most half the way to her)
  fgMax: 0.6,           // … a candidate with this much of its near edge filled is refused (less only scores lower)
  retry: 1,             // no clean angle for any shot: keep the shot, look again after this
  camFloor: 0.72,       // the camera never goes lower than this over her feet
  indoorPitch: { EST: 40, WIDE: 26, other: 10 }, // inside (the dollhouse: roof lifted, near walls sunk) the camera looks down at least this much
  openSpan: 55,         // … and stands within this many degrees of the side the house opens to, or inside the room
  roomInset: 0.35,
});

export const deg = d => d * DEG;
