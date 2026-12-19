/**
 * The soft daily rule of the booth games (race, Đua Mây, arena, hide and seek, Đêm Nhạc, the boss): no hard cap, no "XP only".
 * A player's first `full` plays of the day (the game's `rewards.<game>.dailyLimit`, shown as "Thưởng đầu ngày") pay in full; every
 * play after that pays a share that decays (`rewards.softDaily.decay`, then `floor`) but never reaches zero, so a heavy player
 * still earns while a grinder cannot out-earn the main activities. Machine racers (Thú máy) alone still pay a small podium
 * share (`machineShare`). The server counts the plays and pays; the client only reads these numbers for its texts. Pure.
 */

export interface SoftRule { decay: number[]; floor: number; machineShare: number }
export interface SoftView {
  /** share of the coins this play pays (1 = in full) */
  mult: number;
  /** this play is one of the day's full-pay ones ("Thưởng đầu ngày") */
  first: boolean;
  /** full-pay plays left after this one */
  left: number;
  /** share the next play will pay */
  next: number;
}

/** The share of the coins the play after `done` plays today pays (done = plays already counted today, 0-based index of this play). */
export function playMult(done: number, full: number, rule: SoftRule): number {
  if (done < full) return 1;
  const k = done - full;
  return Math.max(rule.floor, k < rule.decay.length ? rule.decay[k] : rule.floor);
}

/** What one play looks like to the player: its share, whether it is a first-of-the-day one, how many such are left. */
export function softView(done: number, full: number, rule: SoftRule): SoftView {
  return { mult: playMult(done, full, rule), first: done < full, left: Math.max(0, full - done - 1), next: playMult(done + 1, full, rule) };
}

/** Coins of a play after the share (a whole number, never 0 for a positive base: the floor keeps it above zero). */
export const softCoins = (base: number, view: SoftView): number => (base > 0 ? Math.max(1, Math.round(base * view.mult)) : 0);

/** Whether a softDaily block is sound: decay falling below 1 and not below the floor, floor in (0, 1), machineShare in (0, 1]. Problems as strings. */
export function checkSoftRule(rule: SoftRule | undefined): string[] {
  const out: string[] = [];
  if (!rule || !Array.isArray(rule.decay)) return ['rewards.softDaily: missing (decay, floor, machineShare)'];
  const ok = (v: unknown) => typeof v === 'number' && v > 0 && v < 1;
  if (!rule.decay.length || !rule.decay.every(ok)) out.push('rewards.softDaily.decay: expected shares between 0 and 1');
  else if (rule.decay.some((v, i) => i && v > rule.decay[i - 1])) out.push('rewards.softDaily.decay: must fall');
  if (!ok(rule.floor)) out.push('rewards.softDaily.floor: expected a share above 0 and below 1 (a play never pays nothing)');
  else if (rule.decay.some(v => v < rule.floor)) out.push('rewards.softDaily.floor: must not be above a share of decay');
  if (!(typeof rule.machineShare === 'number' && rule.machineShare > 0 && rule.machineShare <= 1)) out.push('rewards.softDaily.machineShare: expected a share above 0 and up to 1');
  return out;
}
