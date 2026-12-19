/**
 * The zoo animals' chosen voxel models (owner's pick, 2026-11-30): replaces only `model` of the listed species,
 * so speed, size, behaviour and the pose code stay the species' own. Every model returns the handles its old
 * model had (head, legs, tail, ears, trunk, wings, arms, fin, flippers…) at the same pivots, so the old
 * animation drives the new body. Imported once, after the species are defined (main.ts, gallery.js).
 *   voxel/v1-*.js  hand-built set 1   voxel/v2-*.js  hand-built set 2 (tapered blocks from voxel/vkit.js)
 *   voxel/wire.js  the sample/wireframe.html designs (wire-data.js is generated: never edit by hand)
 *   voxel/v3-big.js  redrawn after the wire ones, to read in the card duel's camera
 *   voxel/v4-redo.js the beasts redrawn against their card art, worst first
 *   voxel/v5-*.js    redrawn after the in-game audit (scripts/qa/creature-ingame.mjs: few colours seen from the sides, feet) (listed last: they win)
 * Species not listed keep the model in species.js / content.js.
 */
import { Registry } from '../engine/registry.js';
import './species-extra.js'; // (these define species before their models are swapped: v4 redraws some of theirs)
import './species-redbook.js';
import v1Big from './voxel/v1-big.js';
import v1Small from './voxel/v1-small.js';
import v1Birds from './voxel/v1-birds.js';
import v1Water from './voxel/v1-water.js';
import v2Small from './voxel/v2-small.js';
import v2Birds from './voxel/v2-birds.js';
import v2Water from './voxel/v2-water.js';
import wire from './voxel/wire.js';
import v3Big from './voxel/v3-big.js';
import v4Redo from './voxel/v4-redo.js';
import v5Water from './voxel/v5-water.js';
import v5Birds from './voxel/v5-birds.js';
import v5Land from './voxel/v5-land.js';

const MODELS = { ...v1Big, ...v1Small, ...v1Birds, ...v1Water, ...v2Small, ...v2Birds, ...v2Water, ...wire, ...v3Big, ...v4Redo, ...v5Water, ...v5Birds, ...v5Land };

for (const [id, model] of Object.entries(MODELS)) {
  const def = Registry.animals.get(id);
  if (def) def.model = model;
}
