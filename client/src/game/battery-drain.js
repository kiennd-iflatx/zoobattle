/**
 * Battery drain (pure, unit tested; the browser part is battery.js): turns the battery level (0..1) and the charging
 * flag, sampled over time, into a rate in %/hour. The window restarts when charging starts or stops, when the level
 * goes UP while discharging (a charger or a reading jump) and when the readings stall for long (a tab asleep).
 * A rate needs at least MIN_MS of time and MIN_PCT of level change, else it is still "measuring".
 */
export const MIN_MS = 2 * 60 * 1000;
export const MIN_PCT = 1;
export const MAX_GAP_MS = 10 * 60 * 1000; // no sample for this long: the time between is not trustworthy

export function createDrainMeter({ minMs = MIN_MS, minPct = MIN_PCT, maxGapMs = MAX_GAP_MS } = {}) {
  let from = null; // { level, t }: the start of the window
  let prev = null; // the last sample { level, t, charging }
  return {
    /** @param {number} level 0..1  @param {boolean} charging  @param {number} t ms. Returns { state, perHour? }. */
    update(level, charging, t) {
      if (!Number.isFinite(level) || !Number.isFinite(t)) return this.reading();
      if (prev && (!!charging !== prev.charging || level > prev.level || t - prev.t > maxGapMs)) from = null;
      prev = { level, t, charging: !!charging };
      if (!charging && !from) from = { level, t };
      return this.reading();
    },
    /** The latest reading without a new sample. */
    reading() {
      if (!prev) return { state: 'none' };
      if (prev.charging) return { state: 'charging' };
      const dMs = prev.t - from.t, dPct = (from.level - prev.level) * 100;
      if (dMs < minMs || dPct < minPct) return { state: 'measuring' };
      return { state: 'rate', perHour: dPct / (dMs / 3600000) };
    },
  };
}
