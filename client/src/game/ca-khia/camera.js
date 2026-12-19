/**
 * My own Cà khịa fight on the screen (I am a side or a helper): the view eases a little toward the fight and a little closer
 * (app.viewFocus: half way between me and the fight, at most IN closer than my own zoom), and back once it is done or I walk
 * away (LET_GO_M). Never for other people's fights, never in the chase view, never over another moment holding the camera;
 * I can still walk (the focus follows me).
 *   cameraStep(dt, fight)   fight = show.mine() ({ x, z, done }) or null      cameraRelease()   (the room changed)
 */
import { app } from '../player.js';
import { ViewZoom } from '../view-zoom.js';

const IN = 0.18, TOWARD = 0.5, LET_GO_M = 14, EASE = 1.4;
let focus = null, k = 0, at = null;

export function cameraStep(dt, fight) {
  const me = app.player;
  const near = !!(fight && me && Math.hypot(fight.x - me.g.position.x, fight.z - me.g.position.z) < LET_GO_M);
  const want = near && !fight.done && !app.fpv ? 1 : 0;
  if (fight) at = { x: fight.x, z: fight.z };
  k += (want - k) * Math.min(1, Math.max(0, dt) * EASE);
  if (!want && k < 0.02) { cameraRelease(); return; }
  if (!me || !at || (app.viewFocus && app.viewFocus !== focus)) return; // (another moment holds the camera: it keeps it)
  const p = me.g.position;
  focus = focus || { x: 0, y: 0, z: 0, closer: 1 };
  focus.x = p.x + (at.x - p.x) * TOWARD * k; focus.y = p.y; focus.z = p.z + (at.z - p.z) * TOWARD * k;
  focus.closer = ViewZoom.factor * (1 + IN * k);
  app.viewFocus = focus;
}
export function cameraRelease() {
  if (focus && app.viewFocus === focus) app.viewFocus = null;
  focus = null; k = 0; at = null;
}
