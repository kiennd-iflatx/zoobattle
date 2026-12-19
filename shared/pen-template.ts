
export interface Stamp { tool: string; gx: number; gz: number; w: number; h: number; yaw: number; opt?: boolean }

const QUARTER = Math.PI / 2;
const turnsOf = (yaw: number): number => ((Math.round((yaw || 0) / QUARTER) % 4) + 4) % 4;
/** The cells w×h covers once turned by `yaw` (odd quarter turns swap them). */
export function effDims(w: number, h: number, yaw: number): [number, number] { return turnsOf(yaw) % 2 ? [h, w] : [w, h]; }

