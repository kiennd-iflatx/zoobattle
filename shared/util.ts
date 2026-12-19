/**
 * Shared Util — Pure math/random functions, no DOM or Three.js.
 */

export const TAU = Math.PI * 2;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const randInt = (n: number): number => Math.floor(Math.random() * n);
export const pick = <T>(arr: readonly T[]): T => arr[randInt(arr.length)];
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const dist = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
export const wrapAngle = (a: number): number => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const headingTo = (dx: number, dz: number): number => Math.atan2(-dz, dx);
export const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));

export function hash01(x: number, z: number, k: number = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(k | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const pickBy = <T>(arr: readonly T[], r: number): T => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
export const jitter = (max: number): number => clamp(Math.floor((Math.random() - 0.5) * (max * 2 + 1)), -max, max);
export const roll = (v: number | [number, number]): number => Array.isArray(v) ? rand(v[0], v[1]) : v;
export const resolve = <T>(v: T | ((...args: unknown[]) => T), ...args: unknown[]): T =>
  typeof v === 'function' ? (v as (...a: unknown[]) => T)(...args) : v;
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');

export function weighted<T>(list: readonly (readonly [T, number])[]): T {
  let total = 0;
  for (const [, w] of list) total += w;
  let r = Math.random() * total;
  for (const [v, w] of list) { r -= w; if (r <= 0) return v; }
  return list[0][0];
}

export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) { const j = randInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

export function toWorld(x: number, z: number, yaw: number, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

export function rotatedRect(x: number, z: number, yaw: number, x1: number, z1: number, x2: number, z2: number): [number, number, number, number] {
  const pts = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([lx, lz]) => toWorld(x, z, yaw, lx, lz));
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

export interface Positioned {
  x: number;
  z: number;
}

export function nearest<T extends Positioned>(list: Iterable<T>, x: number, z: number, maxD: number, filter?: (item: T) => boolean): T | null {
  let best: T | null = null, bd = maxD;
  for (const item of list) {
    if (filter && !filter(item)) continue;
    const d = dist(item.x, item.z, x, z);
    if (d < bd) { bd = d; best = item; }
  }
  return best;
}

/** Where a linked follower stands next to the one ahead (heading h): beside, on the back or behind. */
export function linkSpot(kind: string, x: number, z: number, h: number): { x: number; z: number } {
  const fx = Math.cos(h), fz = -Math.sin(h); // forward
  // Hand in hand: half a step behind and to the leader's right, so the two inner hands meet
  if (kind === 'hold_hand') return { x: x - fx * 0.9 + fz * 0.82, z: z - fz * 0.9 - fx * 0.82 };
  if (kind === 'piggyback') return { x: x - fx * 0.22, z: z - fz * 0.22 };
  return { x: x - fx * 0.95, z: z - fz * 0.95 };
}
