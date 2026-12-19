// The game's camera orbit: three r128 OrbitControls reduced to what the game uses (a fixed tilt, a turn by a
// mouse drag or a finger drag, damping; zoom, pan and keys are done by the engine, not here). One fix over the
// stock file: touch handlers read event.targetTouches (fingers that started on the canvas) instead of
// event.touches (every finger on the screen), so a thumb holding the joystick is not a second canvas finger.
// Lifting one of two canvas fingers keeps turning with the other, and touchcancel ends a drag.
import { Spherical, Vector2, Vector3, Quaternion } from 'three';

class OrbitControls {
  constructor(object, domElement) {
    this.object = object;
    this.domElement = domElement;
    this.enabled = true;
    this.target = new Vector3();
    this.minPolarAngle = 0; // radians
    this.maxPolarAngle = Math.PI;
    this.enableDamping = false;
    this.dampingFactor = 0.05;
    this.enableRotate = true;
    this.rotateSpeed = 1.0;

    const scope = this;
    const spherical = new Spherical(), sphericalDelta = new Spherical();
    const rotateStart = new Vector2(), rotateEnd = new Vector2(), rotateDelta = new Vector2();
    const offset = new Vector3();
    const quat = new Quaternion().setFromUnitVectors(object.up, new Vector3(0, 1, 0)); // camera.up is the orbit axis
    const quatInverse = quat.clone().invert();
    let rotating = false;

    this.update = function () {
      const position = scope.object.position;
      offset.copy(position).sub(scope.target).applyQuaternion(quat); // into "y-axis-is-up" space
      spherical.setFromVector3(offset);
      const k = scope.enableDamping ? scope.dampingFactor : 1;
      spherical.theta += sphericalDelta.theta * k;
      spherical.phi += sphericalDelta.phi * k;
      spherical.phi = Math.max(scope.minPolarAngle, Math.min(scope.maxPolarAngle, spherical.phi));
      spherical.makeSafe();
      offset.setFromSpherical(spherical).applyQuaternion(quatInverse);
      position.copy(scope.target).add(offset);
      scope.object.lookAt(scope.target);
      if (scope.enableDamping) { sphericalDelta.theta *= 1 - k; sphericalDelta.phi *= 1 - k; } else sphericalDelta.set(0, 0, 0);
    };

    function rotateBy(x, y) {
      rotateEnd.set(x, y);
      rotateDelta.subVectors(rotateEnd, rotateStart).multiplyScalar(scope.rotateSpeed);
      const h = scope.domElement.clientHeight; // yes, height
      sphericalDelta.theta -= 2 * Math.PI * rotateDelta.x / h;
      sphericalDelta.phi -= 2 * Math.PI * rotateDelta.y / h;
      rotateStart.copy(rotateEnd);
    }
    // A touch point: the finger, or the middle of two
    const touchAt = (t) => (t.length === 1 ? [t[0].pageX, t[0].pageY] : [0.5 * (t[0].pageX + t[1].pageX), 0.5 * (t[0].pageY + t[1].pageY)]);
    const isMouse = (e) => e.pointerType === 'mouse' || e.pointerType === 'pen';

    const onPointerMove = (e) => {
      if (scope.enabled === false || !isMouse(e)) return;
      e.preventDefault();
      if (rotating && scope.enableRotate) { rotateBy(e.clientX, e.clientY); scope.update(); }
    };
    const onPointerUp = (e) => {
      if (!isMouse(e)) return;
      const doc = scope.domElement.ownerDocument;
      doc.removeEventListener('pointermove', onPointerMove);
      doc.removeEventListener('pointerup', onPointerUp);
      if (scope.enabled !== false) rotating = false;
    };
    const onPointerDown = (e) => {
      if (scope.enabled === false || !isMouse(e)) return;
      e.preventDefault(); // no scrolling; focus by hand, as preventDefault stops the browser doing it
      scope.domElement.focus ? scope.domElement.focus() : window.focus();
      const modifier = e.ctrlKey || e.metaKey || e.shiftKey;
      // left turns; right turns with a modifier key; middle and the rest do nothing
      if (!(e.button === 0 ? !modifier : e.button === 2 && modifier) || scope.enableRotate === false) return;
      rotateStart.set(e.clientX, e.clientY);
      rotating = true;
      const doc = scope.domElement.ownerDocument;
      doc.addEventListener('pointermove', onPointerMove);
      doc.addEventListener('pointerup', onPointerUp);
    };
    const onTouchStart = (e) => {
      if (scope.enabled === false) return;
      if (e.cancelable) e.preventDefault(); // prevent scrolling
      const n = e.targetTouches.length;
      if (n === 1) {
        if (scope.enableRotate === false) return;
        rotateStart.set(...touchAt(e.targetTouches));
        rotating = true;
      } else if (n !== 2) rotating = false; // two fingers: a turn that is on goes on, nothing else to do
    };
    const onTouchMove = (e) => {
      if (scope.enabled === false) return;
      if (e.cancelable) e.preventDefault();
      if (rotating && scope.enableRotate) { rotateBy(...touchAt(e.targetTouches)); scope.update(); }
    };
    const onTouchEnd = (e) => {
      if (scope.enabled === false) return;
      rotating = false;
      // Fingers still on the canvas take over from where they are (no jump, no dead finger)
      if (e.targetTouches.length > 0) onTouchStart(e);
    };

    const el = scope.domElement;
    el.addEventListener('contextmenu', (e) => { if (scope.enabled !== false) e.preventDefault(); });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    this.update(); // force an update at start
  }
}

export { OrbitControls };
