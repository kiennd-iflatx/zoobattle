/**
 * The posture a remote player's snapshot leaves on their model (pure). A model on a mount keeps
 * 'ride' when the snapshot names none: placeRider (mounts.js) seats it every frame, and a rider
 * the server moves itself (an arena bot 🤖) never reports a posture. Clearing it on every snapshot
 * pulled the ride posture's weight down for a frame ten times a second, so the rider, its name
 * tag and its health bar sank and sprang back (blend 10: ~15% of the seat height at 60 fps).
 * @param {string|null|undefined} reported the snapshot's posture
 * @param {boolean} ridden the model sits on a mount now (model._mount)
 */
export function remotePosture(reported, ridden) {
  return reported || (ridden ? 'ride' : null);
}
