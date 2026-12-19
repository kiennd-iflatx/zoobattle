/**
 * How the game writes Zoo Coin amounts (and any big count), the one way on both sides (the one source:
 * big-number.js only re-exports it for require). Vietnamese marks: dot groups thousands, comma is the decimal mark.
 *
 *   formatBig(n)   compact, 3 significant digits + K / M / B / T, cut (never rounded up, so a purse never
 *                  shows more than it holds): 950 · 1K · 1,25K · 12,3K · 123K · 3,45M · 7,8B · 9,99T
 *   formatFull(n)  every digit, dot groups: 5.000 · 1.250.000 (price tags, "còn thiếu", confirm cards)
 *   formatGain(n)  formatBig with a sign: +12,3K · −5K (reward pops, toasts)
 */

const UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

/** The marks of the language in use: Vietnamese by default (comma decimal, dot groups); the client sets its own with setNumberMarks. */
let MARKS: { decimal: string; group: string } = { decimal: ',', group: '.' };

export function setNumberMarks(m: { decimal?: string; group?: string } | null | undefined): void {
  MARKS = { decimal: (m && m.decimal) || ',', group: (m && m.group) || '.' };
}

function toNum(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

/** Whole number with the language's group mark (a dot in Vietnamese): 1250000 → "1.250.000", -5000 → "-5.000". */
export function formatFull(n: unknown): string {
  const v = Math.trunc(toNum(n));
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, MARKS.group);
  return v < 0 ? `-${s}` : s;
}

/** A decimal number with the language's decimal mark: formatDec(8.93, 1) → "8,9" (vi) / "8.9" (en). */
export function formatDec(n: unknown, digits = 1): string {
  return toNum(n).toFixed(digits).replace('.', MARKS.decimal);
}

/** Any number as written in the language: formatNum(1.5) → "1,5" (vi) / "1.5" (en). */
export function formatNum(n: unknown): string {
  return String(toNum(n)).replace('.', MARKS.decimal);
}

/** Compact: below 1.000 the whole number, else 3 significant digits (cut) and a unit. */
export function formatBig(n: unknown): string {
  const v = Math.trunc(toNum(n));
  const a = Math.abs(v);
  if (a < 1000) return String(v);
  const [base, unit] = UNITS.find(([b]) => a >= b) || UNITS[0];
  const x = a / base;
  // 3 significant digits, cut: 1,25 · 12,3 · 123 (a tiny epsilon keeps 1.2 from showing as 1,19)
  const dec = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  const f = 10 ** dec;
  const cut = Math.floor(x * f + 1e-9) / f;
  const body = x >= 1000 ? formatFull(Math.floor(x)) // past 999T: "1.234T"
    : cut.toFixed(dec).replace(/\.0+$|(\.\d*?)0+$/, '$1').replace('.', MARKS.decimal);
  return `${v < 0 ? '-' : ''}${body}${unit}`;
}

/** Compact with a sign: "+12,3K", "−5K" (a true minus sign), "0" for nothing. */
export function formatGain(n: unknown): string {
  const v = Math.trunc(toNum(n));
  if (v === 0) return '0';
  return v > 0 ? `+${formatBig(v)}` : `−${formatBig(-v)}`;
}

/**
 * Server texts carry money as raw numbers in their params: a param named `coins` / `xxxCoins` is written
 * with formatFull, `gain` / `xxxGain` with formatGain, in the language of whoever shows the text.
 */
export function moneyParams(params: Record<string, any> | undefined | null): Record<string, any> | undefined | null {
  if (!params) return params;
  const out: Record<string, any> = {};
  for (const k of Object.keys(params)) {
    const v = params[k];
    if (typeof v === 'number' && /^(coins|\w+Coins)$/.test(k)) out[k] = formatFull(v);
    else if (typeof v === 'number' && /^(gain|\w+Gain)$/.test(k)) out[k] = formatGain(v);
    else out[k] = v;
  }
  return out;
}
