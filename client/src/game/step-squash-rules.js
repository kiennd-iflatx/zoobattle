/**
 * The soft step of a walking animal (ai.js AnimalAI.pose): when the feet come together the body presses down and wide, then springs up
 * between steps. Pure: `stepSquash` writes into a reused object, nothing is made per frame. Numbers live here (feel, not balance).
 */
export const STEP = {
  /** How much shorter the body is at a footfall, at a full walk (fraction). */
  sy: 0.07,
  /** How much wider (and deeper) at the same moment. */
  sx: 0.045,
  /** The body's rise between steps, × the animal's size (m). */
  bob: 0.09,
  /** The leg swing of a full walk; a run (larger) is held to 1. */
  walkAmp: 0.45,
  /** Under this swing the animal stands: nothing is touched. */
  minAmp: 0.04,
};

/**
 * @param {number} stride the stride phase (rad)
 * @param {number} amp the leg swing now
 * @param {{ sx: number, sy: number }} out written: the multipliers of the body's scale (1 = untouched)
 * @returns {boolean} true when the body is pressed at all
 */
export function stepSquash(stride, amp, out) {
  out.sx = 1; out.sy = 1;
  if (!(amp > STEP.minAmp)) return false;
  const n = Math.min(1, amp / STEP.walkAmp), foot = 1 - Math.abs(Math.sin(stride)), k = n * foot * foot; // a pulse at the footfall
  out.sy = 1 - STEP.sy * k;
  out.sx = 1 + STEP.sx * k;
  return true;
}

const _press = { sx: 1, sy: 1 };
/**
 * Press (or release) the body scale `sc` of animal `a` for this frame. What it wrote last frame is undone first; whoever else changed
 * the scale meanwhile is the new base. Its memory is ONE record `a._step` of its own: other code keeps its own fields on the animal
 * (nav.js owns `_px`/`_pz`), and sharing a name made the undo fail and the squash compound every frame (a giant flat animal).
 * @param {{ _step?: object }} a
 * @param {{ x: number, y: number, z: number, set: Function }} sc
 * @param {boolean} skip true when this body must stay untouched (a calm body, a seat, a pet, lying, asleep)
 */
export function pressStep(a, sc, stride, amp, skip) {
  const m = a._step || (a._step = { on: false, px: 0, py: 0, pz: 0, bx: 1, by: 1, bz: 1 });
  if (m.on && sc.x === m.px && sc.y === m.py && sc.z === m.pz) sc.set(m.bx, m.by, m.bz);
  m.on = false;
  if (skip || !stepSquash(stride, amp, _press)) return;
  m.bx = sc.x; m.by = sc.y; m.bz = sc.z;
  sc.set(m.bx * _press.sx, m.by * _press.sy, m.bz * _press.sx);
  m.px = sc.x; m.py = sc.y; m.pz = sc.z; m.on = true;
}
