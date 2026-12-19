/**
 * The timeline of the Chuồng Linh Thú level-up moment (pen-rise.js draws it, brought back from the old Chuồng Quý's shrine-rise.js), pure: seconds from its start.
 * The old pen sinks from `sink[0]` to `sink[1]` (three crumbles of blocks on the way), then the new one
 * rises in `floors.length` storeys (each eased in with a small overshoot), the fireworks, the name, the end.
 */
export const RISE = {
  sink: [0.25, 1.05],
  crumble: [0.35, 0.65, 0.95],
  floors: [1.1, 1.45, 1.8, 2.15],
  step: 0.28,
  fireworks: 2.45,
  name: 2.9,
  end: 3.6,
};

const clamp01 = v => Math.max(0, Math.min(1, v));
/** Back-eased 0 → 1 with a small overshoot. */
const backOut = u => { const c = 1.6; const x = u - 1; return 1 + (c + 1) * x * x * x + c * x * x; };

/**
 * The heights (× the shrine's own scale) at time t: `old` 1 → 0 (sinking, faster at the end), `house` 0 → 1
 * in steps of a storey (each storey eased in over RISE.step), held at 1 after the last.
 */
export function riseAt(t) {
  const [a, b] = RISE.sink, u = clamp01((t - a) / (b - a));
  const old = 1 - u * u;
  const n = RISE.floors.length;
  let house = 0;
  RISE.floors.forEach((at, i) => {
    if (t < at) return;
    const k = backOut(clamp01((t - at) / RISE.step));
    house = (i + k) / n;
  });
  return { old, house: t >= RISE.end ? 1 : Math.max(0, house) };
}

/** Does a look with `now` after one with `was` play the level-up? Only a real step up in a pen already standing (a first draw never does). */
export const levelsUp = (was, now) => was >= 0 && now > was;
/** Only a step into another family (a new nest and fence look) plays the whole show in the world; a plain step inside a family is a short cue (sparks, in the panel a flash). */
export const showsRise = (was, now, formOf) => levelsUp(was, now) && formOf(was) !== formOf(now);
