/**
 * A short, capped camera shake on this screen only (leaf module). A game asks for a kick
 * (`screenShake.kick(m)`: my blow landing hard, a blow taken); app.js frame() moves the camera by
 * the offset just for the render and puts it back after (`shakeCamera` / `unshakeCamera`), so no
 * camera code, aim or projection ever sees it. Off with Settings "Rung màn hình" (screenShake) and
 * with Giảm chuyển động (reduceMotion). The caps are juice.js Shake's.
 */
import * as THREE from 'three';
import { Shake } from './juice.js';
import { Settings } from './settings.js';

const shake = new Shake();
const on = () => !!Settings.get('screenShake') && !Settings.get('reduceMotion');
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _off = new THREE.Vector3();
let moved = false;

export const screenShake = {
  /** Ask for a kick of `amp` metres; → what was granted (0 when off or out of the per-second budget). */
  kick(amp) { shake.enabled = on(); return shake.kick(amp, performance.now()); },
  get busy() { return shake.current(performance.now()) > 0; },
  reset() { shake.amp = 0; shake.log = []; },
};

/** Before the render: nudge the camera along its own right / up by the shake now. */
export function shakeCamera(camera) {
  moved = false;
  if (!camera || !(shake.amp > 0)) return;
  const now = performance.now();
  shake.enabled = on();
  const o = shake.offset(now);
  if (!o.x && !o.y) { shake.amp = 0; return; }
  camera.updateMatrixWorld();
  _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1);
  _off.copy(_r).multiplyScalar(o.x).addScaledVector(_u, o.y);
  camera.position.add(_off);
  camera.updateMatrixWorld();
  moved = true;
}
/** After the render: the camera back where the game put it. */
export function unshakeCamera(camera) {
  if (!moved || !camera) return;
  camera.position.sub(_off);
  camera.updateMatrixWorld();
  moved = false;
}
