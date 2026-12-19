/**
 * Which animals keep living while off camera (pure; app.js activeAnimals). Off camera an animal sits out
 * the AI and is not drawn: a pen nobody looks at costs nothing. Two kinds may not wait for the camera:
 *  - a room event's animal: the server's copy runs on, and a catch is judged where the server has it;
 *  - a follower (the companion, the Linh Thú team: `isPet` + `owner`) of me or of a person on camera:
 *    its place is next to its owner, not where the camera left it. Paused off camera, a team left
 *    behind by a teleport (a booth game's ring, the concert seat) never ran its catch-up (pet-train.js)
 *    and stayed where it was, unseen, until the camera passed that spot again.
 * A follower of a person off camera waits with them: it is stepped again when they come on camera,
 * and its catch-up brings it back to them.
 */
export function stepsOffCamera(a, me) {
  if (a._chaosEntity) return true;
  if (!a.isPet || !a.owner) return false;
  // (a player drawn by the crowd batch has no visible model of its own: on camera is app.js activePeople's `_onCam`)
  return a.owner === me || !!(a.owner.g && (a.owner.g.visible || (a.owner._crowdInst && a.owner._onCam && !a.owner.concealed)));
}
