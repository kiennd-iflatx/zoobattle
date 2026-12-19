/**
 * Graphics level picked once, on a first run, from what the device reports (game-data `graphicsPick`, rules.json).
 * One pure function; client/src/game/graphics-pick.js reads the browser and applies the result only when the player has
 * no stored level of their own. frame-budget.js still lowers the resolution while playing: it corrects a wrong guess.
 *
 * Order (the first that applies wins):
 *  0. an iPhone with a screen only the A16-or-newer models have (data iphoneHigh.screens, 3x) → high
 *  1. iOS / iPadOS (an iPad that calls itself a Mac: maxTouchPoints > 1) and Safari on a Mac report nothing useful → medium
 *  2. software GPU, memory <= lowMemory GB, or 1..lowCores cores → low
 *  3. Android or any other touch device: a top phone GPU (strongMobileGpu) with >= highCores cores and memory not
 *     reported or > midMemory → high; otherwise → medium
 *  4. PC: weak integrated GPU or memory <= midMemory → medium; memory >= highMemory AND cores >= highCores AND a
 *     discrete / strong GPU (Nvidia, Radeon RX, Arc, Apple M-series: a Mac with Apple Silicon in Chrome reports 8 GB,
 *     8+ cores and "ANGLE (Apple, ANGLE Metal Renderer: Apple M1…" so it counts as strong) → high
 *  5. anything else (unknown GPU, memory not reported: Firefox) → medium
 */
export interface GraphicsPickData {
  lowMemory: number; lowCores: number; midMemory: number; highMemory: number; highCores: number;
  softGpu: string; weakGpu: string; strongGpu: string; strongMobileGpu?: string; iosUa: string; androidUa: string; safariMacUa: string;
  iphoneHigh?: { screens: string[]; minDpr: number };
}
export interface GraphicsFacts {
  memory?: number | null; cores?: number | null; gpuName?: string | null; touch?: boolean;
  ua?: string | null; maxTouchPoints?: number | null; data: GraphicsPickData;
  screenW?: number | null; screenH?: number | null; dpr?: number | null;
}
export type GraphicsLevel = 'low' | 'medium' | 'high';

const rx = (src: string): RegExp => { // a missing or empty pattern matches nothing (new RegExp('') would match everything)
  if (typeof src !== 'string' || !src) return /$^/;
  try { return new RegExp(src, 'i'); } catch (_) { return /$^/; }
};

export function pickGraphics(f: GraphicsFacts): { level: GraphicsLevel; why: string } {
  const d = f.data;
  const ua = String(f.ua || ''), gpu = String(f.gpuName || '');
  const mem = typeof f.memory === 'number' && f.memory > 0 ? f.memory : 0;     // 0 = not reported
  const cores = typeof f.cores === 'number' && f.cores > 0 ? f.cores : 0;
  const mac = /macintosh/i.test(ua);
  // An iPhone names no model and no GPU, but its screen does: the screens listed in data (points, 3x) are only made by
  // the iPhone 14 Pro / 15 / 16 / 17 line (A16 chip or newer); every other size is shared with an older chip. An iPad's screen sizes do not tell its
  // age (a 2015 iPad Pro has the same as a new one): medium.
  const ih = d.iphoneHigh, sw = Math.min(f.screenW || 0, f.screenH || 0), sh = Math.max(f.screenW || 0, f.screenH || 0);
  if (ih && Array.isArray(ih.screens) && /iphone/i.test(ua) && (f.dpr || 0) >= ih.minDpr && ih.screens.includes(`${sw}x${sh}`)) return { level: 'high', why: 'new-iphone' };
  if (rx(d.iosUa).test(ua) || (mac && (f.maxTouchPoints || 0) > 1)) return { level: 'medium', why: 'ios' };
  if (rx(d.safariMacUa).test(ua)) return { level: 'medium', why: 'safari-mac' };
  if (gpu && rx(d.softGpu).test(gpu)) return { level: 'low', why: 'soft-gpu' };
  if (mem && mem <= d.lowMemory) return { level: 'low', why: 'low-memory' };
  if (cores && cores <= d.lowCores) return { level: 'low', why: 'low-cores' };
  const phone = rx(d.androidUa).test(ua) || !!f.touch;
  // a top phone GPU (measured: Adreno 840 holds ~59 fps on high, an Adreno 640 only ~30 on medium) draws high
  if (phone && gpu && rx(d.strongMobileGpu || '').test(gpu) && cores >= d.highCores && (!mem || mem > d.midMemory)) return { level: 'high', why: 'strong-phone' };
  if (rx(d.androidUa).test(ua)) return { level: 'medium', why: 'android' };
  if (f.touch) return { level: 'medium', why: 'touch' };
  if (gpu && rx(d.weakGpu).test(gpu)) return { level: 'medium', why: 'weak-gpu' };
  if (mem && mem <= d.midMemory) return { level: 'medium', why: 'mid-memory' };
  if (mem >= d.highMemory && cores >= d.highCores && gpu && rx(d.strongGpu).test(gpu)) return { level: 'high', why: 'strong' };
  return { level: 'medium', why: mem && cores && gpu ? 'default' : 'no-data' };
}
