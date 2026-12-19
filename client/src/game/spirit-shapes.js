/** Every Linh Thú's shape (spirit-shape.js shapeOf's input): the design page's thirty and the ones built by hand. Pure. */
import { VOXELS } from './spirit-voxels.js';
import { MYTH_A } from './species-myth-a.js';
import { MYTH_B } from './species-myth-b.js';
import { MYTH_C } from './species-myth-c.js';

export const SHAPES = { ...VOXELS, ...MYTH_A, ...MYTH_B, ...MYTH_C }; // (myth-c: redrawn against the card art, wins)
