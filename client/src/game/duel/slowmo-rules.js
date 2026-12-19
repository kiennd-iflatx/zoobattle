/** Pure rules of the finisher's slow beat (slowmo.js). */
/** @returns {{ slow: number, cap: number, bars: boolean }} how this device plays the beat */
export function slowPlan(F, quality, reduce) {
  const plain = quality === 'low' || reduce;
  return { slow: plain ? F.lowSlow : F.slow, cap: plain ? F.lowCapMs : F.capMs, bars: !plain };
}

