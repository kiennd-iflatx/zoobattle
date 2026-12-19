/**
 * The pure half of animal-batch.js (no three, no DOM; unit tested): how many animals a quality draws in the batch,
 * the size of its pools, the layout of its data texture (one slot of 3 texels per bone, plus a header slot per
 * animal), which animals may be batched at all and which are copied first.
 * The vertex / index pools are cut in chunks as the people batch's (crowd-instanced-rules.js ChunkPool).
 */
export { ChunkPool, chunksFor, poolIndex, VCHUNK, ICHUNK } from './crowd-instanced-rules.js';

/**
 * Per quality: `max` animals in the batch at once, `verts` / `idx` in the pools, `slots` bone slots (an animal takes whole
 * chunks of 1 + its parts). Every animal on screen is drawn near (an animal is ~300-1 000 vertices, a Linh Thú up to ~2 500);
 * the far level (far-lod.js: a box a part, ~100-250 vertices) is only for one under FAR_PX pixels high. Measured in Sở Thú
 * with ~180 walkers, ~280 animals (phone and PC viewport, widest zoom-out): 100-185 batched, 155-260k vertices, ~1 800 slots
 * (medium pool 550k / 28 672: 47 % at most). A full 1 000-beast squad crowd would overflow it near; what does not fit
 * stays its skins, which are also detailed. Memory (24 bytes a vertex + ~6 of index): low 450k vertices = 13.5 MB,
 * medium 550k = 16.5 MB, high 650k = 19.5 MB; the bone texture 48 bytes a slot (low 24 576 = 1.2 MB; only its used rows go
 * up each frame). When they fill, the nearest animals are in and the rest stay skins. The zoo has ~170 animals in pens,
 * but only those on camera are drawn (app.js activeAnimals).
 */
export const ANIMAL_INST = {
  low:    { max: 1000, verts: 450000, idx: 675000, slots: 24576 },
  medium: { max: 1100, verts: 550000, idx: 825000, slots: 28672 },
  high:   { max: 1200, verts: 650000, idx: 975000, slots: 32768 },
};
/**
 * The far level (boxes) is only for an animal so small on screen that a screenshot could not tell box from detail:
 * it goes far when its projected height is at most FAR_PX CSS pixels, and back near once it is over FAR_PX + FAR_PX_HYST
 * (no flicker while the player zooms). The same rule for every world: a home's close camera never gets there.
 */
export const FAR_PX = 8, FAR_PX_HYST = 2;
/** Pixels per metre at one metre from a perspective camera (`fov` degrees, vertical) on a screen `screenH` CSS px high. */
export const focalPx = (screenH, fov) => screenH / (2 * Math.tan(fov * Math.PI / 360));
/**
 * Pixels per metre at one metre from the camera, either kind (pure): perspective `focalPx(h, fov)` x zoom (three divides the
 * frustum by `camera.zoom`: the game's perspective camera runs at zoom ~1.85, fpv sets its own), orthographic
 * `h / (view height / zoom)` (`top`, `bottom` = the frustum at zoom 1; distance does not matter there: pass 1).
 */
export const cameraFocal = (c, h) => c.ortho ? h / ((c.top - c.bottom) / (c.zoom || 1)) : focalPx(h, c.fov) * (c.zoom || 1);
/** Projected height in CSS px of a thing `size` m tall, `dist` m from the camera (`focal` from focalPx; orthographic: dist 1, focal = screenH / view height). */
export const projectedPx = (size, dist, focal) => dist > 1e-3 ? size * focal / dist : Infinity;
/**
 * The savings that keep every beast detailed, all in the same pixels as FAR_PX (`projectedPx` of the animal's radius x 2 x its scale:
 * its bounding diameter, about twice its drawn height, so these are about 15 / 22 / 12 px of a beast you can see) (render tuning, not balance: code, not
 * game-data): an animal under SHADOW_PX high does not cast into the shadow map (back over SHADOW_PX + SHADOW_PX_HYST: a
 * shadow never pops at the line; it still receives), and one under POSE_PX high is posed every 2nd frame, under
 * POSE_PX_3 every 3rd (staggered per animal, with the time of the frames skipped: ai.js `_lodFar` does the same by metres).
 */
export const SHADOW_PX = 30, SHADOW_PX_HYST = 5, POSE_PX = 45, POSE_PX_3 = 25;
/** The weak devices' level (low) poses slower for bigger beasts: every 2nd frame under POSE_PX_LOW, every 3rd under POSE_PX_3_LOW. */
export const POSE_PX_LOW = 62, POSE_PX_3_LOW = 33;
/** Does an animal drawn `px` CSS px high cast a shadow, given whether it does now (pure; hysteresis). */
export const castWanted = (casting, px) => casting ? px > SHADOW_PX : px > SHADOW_PX + SHADOW_PX_HYST;
/** Every how many frames an animal `px` high is posed on this `quality`: 1 (every frame), 2 or 3. */
export const poseStride = (px, quality = 'medium') => {
  const two = quality === 'low' ? POSE_PX_LOW : POSE_PX, three = quality === 'low' ? POSE_PX_3_LOW : POSE_PX_3;
  return px < three ? 3 : px < two ? 2 : 1;
};
/**
 * Is it this animal's turn to be posed (pure)? `n` counts the frames it was asked about, `key` is its own number (handed out
 * once, so a crowd's turns spread over the frames): every `stride`-th frame, each on its own phase; stride 1 is always.
 * A hidden animal is never asked (app.js poseAll skips it first: the Settings hideOthersBeasts switch wins over any stride).
 */
export const poseTurn = (stride, n, key) => stride <= 1 || n % stride === key % stride;
/** Swaps between the levels per look (4 a second): a crowd crossing the line comes over in a second or two. */
export const LOD_SWAPS = 24;
/** The level an animal drawn `px` CSS px high should draw, given the one it draws now (pure; hysteresis, never flickers). */
export const lodWanted = (far, px) => far ? px <= FAR_PX + FAR_PX_HYST : px <= FAR_PX;
/** Bone slots per pool chunk: an animal takes whole chunks of slots, anywhere. */
export const SCHUNK = 8;
/** A slot is 3 RGBA float texels (the rows of an affine matrix); a texture row holds SLOTS_ROW slots. */
export const SLOT_TEXELS = 3, SLOTS_ROW = 512;
export const TEX_W = SLOT_TEXELS * SLOTS_ROW;
/** Texture rows for `slots` slots. */
export const texRows = slots => Math.ceil(slots / SLOTS_ROW);
/** Where slot `s` starts: [x, y] in texels. */
export const slotTexel = s => [(s % SLOTS_ROW) * SLOT_TEXELS, Math.floor(s / SLOTS_ROW)];
/** Index of the first float of slot `s` in the data array (RGBA). */
export const slotFloat = s => (Math.floor(s / SLOTS_ROW) * TEX_W + (s % SLOTS_ROW) * SLOT_TEXELS) * 4;

/** `?instAnimals=0` off, `?instAnimals=tint` on with every batched animal tinted (a debug shot), else on. */
export function instAnimalsMode(search) {
  const m = /[?&]instAnimals=([^&#]*)/.exec(search || '');
  if (!m) return 'on';
  return m[1] === '0' || m[1] === 'off' ? 'off' : m[1] === 'tint' ? 'tint' : 'on';
}

/**
 * May this animal be drawn by the batch at all (pure; flags read off the animal)? Not: a room event's animal
 * (`_chaosEntity`: events animate and recolour their own), my own companion and Linh Thú team (always my real
 * models), anything in a disguise or held by a game as a prop (`_noBatch`), a mount under a rider (mounts.js animalModel: the only maker of `gaitAmp`; mounts are not in `world.animals` anyway).
 */
export function batchable(a, me) {
  if (!a || !a.g) return false;
  if (a._chaosEntity || a.disguise || a._noBatch || a.gaitAmp) return false;
  if (a.isPet && a.owner && a.owner === me) return false;
  return true;
}

/**
 * Is this material one the batch can stand in for (pure; plain fields of the skin's own material, before any
 * night copy)? The batch is one toon material with vertex colours, no texture, opaque, front side, the kit's
 * toon ramp and no shader hooks of its own; anything else stays drawn by its skin.
 */
export function batchableMat(m, { baseHook, ramp }) {
  if (!m || !m.isMeshToonMaterial || !m.vertexColors) return false;
  if (m.map || m.emissiveMap || m.alphaMap || m.lightMap || m.aoMap || m.normalMap || m.bumpMap) return false;
  if (m.transparent || m.visible === false || m.side !== 0 || m.alphaTest > 0 || m.colorWrite === false || m.wireframe) return false;
  if (m.emissive && (m.emissive.r || m.emissive.g || m.emissive.b)) return false;
  if (m.onBeforeCompile !== baseHook || m.gradientMap !== ramp) return false;
  return true;
}

/** Slots an animal with `bones` parts takes (its header + one a part). */
export const slotsFor = bones => 1 + bones;

/**
 * Which waiting animals to copy now (pure): the nearest first, at most `n`. cands: [{ d, … }] (d: metres from
 * the camera's target). Returns the chosen entries.
 */
export function pickCopies(cands, n) {
  if (n <= 0 || !cands.length) return [];
  return cands.slice().sort((a, b) => a.d - b.d).slice(0, n);
}

/**
 * An animal handed between its skin and the batch: 'wait' (copied, its skin still drawn this frame), 'on' (drawn
 * by the batch, its skin culled). One frame in 'wait' so the copy's buffers are up before the skin goes (no frame
 * without it, no frame with both).
 */
export function nextState(state, ready) {
  if (state === 'wait') return ready ? 'on' : 'wait';
  return state;
}

/** `?pxsave=0` turns the two savings off, `pose` / `shadow` keeps just that one (measuring), else both. */
export function pxSaveMode(search) {
  const m = /[?&]pxsave=([^&#]*)/.exec(search || '');
  return !m ? 'both' : m[1] === '0' || m[1] === 'off' ? 'off' : m[1] === 'pose' ? 'pose' : m[1] === 'shadow' ? 'shadow' : 'both';
}

/**
 * Settings hideOthersBeasts (the player's own switch, the only way a beast is hidden): is this animal one the switch hides
 * (pure)? A Linh Thú or companion following another player (not me, not a Thú Hoang's); `hide` is the setting's value.
 * app.js activeAnimals makes such an animal invisible every frame, which the batch (a hidden model is not drawn), the pose
 * (a hidden animal is not posed, whatever its stride) and the shadow all follow; off again, it is drawn and posed as before.
 */
export const othersBeastOff = (a, me, hide) => !!(hide && a.isPet && a.owner && a.owner.isRemotePlayer && a.owner !== me && !a._wild);

/**
 * May this batched animal be posed on a stride (pure)? Not a mount (`gaitAmp`), one a game holds (`held`) or a room event's, nor one
 * running fast (> 4 m/s: a skipped pose frame would show): they are posed every frame. Riders and race mounts are mounts.js
 * models that are not in `world.animals`; a ridden Linh Thú leaves the world meanwhile (spirit-ride.js).
 */
export const slowPoseOk = a => !(a.gaitAmp || a.held || a._chaosEntity || a.vel > 4);
