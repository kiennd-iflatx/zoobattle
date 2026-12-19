/**
 * Whether a person model is drawn as a person. Every reader checks `model.concealed` (name tags,
 * minimap dots, pushes, events); this is the one place that sets it, from its reasons:
 * - `disguise`: an object in hide and seek (hide-seek.js)
 * - `_outOfSight`: the hider while hiding (hide-seek.js)
 * - `_farOff`: out of this player's view in a crowded room (multiplayer.js, server snapshot-view.js)
 * - `_crowd`: too many players on my screen, this one among the farthest (crowd-lod.js)
 */
export function refreshConcealed(model) {
  const hidden = !!model.disguise || !!model._outOfSight || !!model._farOff || !!model._crowd;
  model.concealed = hidden;
  if (model.g) model.g.visible = !hidden && !model._crowdFar && !model._crowdInst; // a far one of a crowd is drawn as a picture (crowd-impostor.js), a batched one in the batch (crowd-instanced.js)
  if (model._pet) model._pet.g.visible = !hidden;
  for (const s of model._spirits || []) s.g.visible = !hidden; // Linh Thú team (spirit-pets.js)
}
