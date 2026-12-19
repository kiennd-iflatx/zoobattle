import { getEngine } from './state.js';
import { app, input } from './player.js';
import { t } from '../i18n.js';

const DRAG = 0.0042, TURN = 1.3, PITCH_MIN = -1.0, PITCH_MAX = 0.6; // rad per px of drag at 1× · rad/s at full stick · look limits
const WHEEL = 0.0016;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let eye = null, aim = null, cfg = null, fov = 34, base = null, onLeave = null;
let wired = false, root = null, exit = null;
const pointers = new Map(); // pointerId → { x, y } on the canvas
let pinch = null;           // { d, fov } while two fingers are down

function build() {
  if (root) return;
  root = document.createElement('div'); root.id = 'scope'; root.hidden = true;
  const lens = document.createElement('div'); lens.className = 'scope-lens';
  exit = document.createElement('button'); exit.type = 'button'; exit.className = 'scope-exit';
  exit.textContent = '✕'; exit.title = t('home.scopeExit'); exit.setAttribute('aria-label', t('home.scopeExit'));
  exit.addEventListener('click', () => onLeave && onLeave());
  root.append(lens, exit);
  document.body.append(root);
}

function wire(canvas) {
  if (wired) return;
  wired = true;
  const span = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (app.scope && pointers.size === 2) pinch = { d: span() || 1, fov };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* a pointer that is already gone */ }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!app.scope) return;
    if (pointers.size === 2 && pinch) { fov = clamp(pinch.fov * pinch.d / (span() || 1), cfg.fovMin, cfg.fovMax); return; }
    if (pointers.size > 1) return;
    const k = DRAG * fov / cfg.fov; // a narrow view turns slowly: the same drag moves the same part of the picture
    app.scope.yaw += dx * k; app.scope.pitch = clamp(app.scope.pitch + dy * k, PITCH_MIN, PITCH_MAX);
  });
  const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    if (!app.scope) return;
    e.preventDefault();
    fov = clamp(fov * Math.exp(e.deltaY * WHEEL * (e.deltaMode === 1 ? 16 : 1)), cfg.fovMin, cfg.fovMax);
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (!app.scope) return;
    if (e.code === 'Escape') { e.preventDefault(); if (onLeave) onLeave(); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') fov = clamp(fov / 1.2, cfg.fovMin, cfg.fovMax);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') fov = clamp(fov * 1.2, cfg.fovMin, cfg.fovMax);
  });
}

export const Scope = {
  get active() { return !!app.scope; },
  /**
   * Look from `at` {x, y, z} (the eyepiece) towards `target` {x, z}, with `spec` = the action's `scope`; `leave()` is
   * what the ✕ and Esc do (ends the hold).
   */
  enter(at, target, spec, leave) {
    const engine = getEngine(), me = app.player;
    if (!engine || !me || app.scope) return;
    build(); wire(engine.renderer.domElement);
    cfg = spec; fov = spec.fov; eye = at; aim = target; onLeave = leave;
    const c = engine.camera, tg = engine.controls.target;
    base = { kind: engine.cameraKind, yaw: Math.atan2(c.position.x - tg.x, c.position.z - tg.z) };
    engine.controls.enabled = false;
    engine.setCameraType('perspective');
    app.scope = { yaw: Math.atan2(-(target.z - at.z), target.x - at.x), pitch: spec.pitch };
    me.g.visible = false;
    root.hidden = false; document.body.classList.add('scope-on');
  },
  leave() {
    const engine = getEngine(), me = app.player;
    if (!app.scope) return;
    app.scope = null; pointers.clear(); pinch = null;
    root.hidden = true; document.body.classList.remove('scope-on');
    if (!engine) return;
    engine.controls.enabled = true;
    if (me && me.g) {
      me.g.visible = true;
      const p = me.g.position;
      engine.controls.target.set(p.x, p.y + 0.6, p.z);
      engine.camera.position.set(p.x + Math.sin(base.yaw) * 10, p.y + 10, p.z + Math.cos(base.yaw) * 10);
    }
    if (engine.cameraKind !== base.kind) engine.setCameraType(base.kind);
    engine.resetOrbit(); // the usual distance, tilt and zoom round the player, keeping the angle
  },
  /** Every frame while looking (app.js): steer from the keys and the stick, then put the camera at the eyepiece. */
  place(dt) {
    const s = app.scope, { camera, controls } = getEngine(), k = input.keys, rate = TURN * dt * fov / cfg.fov;
    const ix = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - input.jx;
    const iy = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - input.jy;
    s.yaw += ix * rate; s.pitch = clamp(s.pitch + iy * rate, PITCH_MIN, PITCH_MAX);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const cp = Math.cos(s.pitch);
    camera.position.set(eye.x, eye.y, eye.z);
    controls.target.set(eye.x + Math.cos(s.yaw) * cp * 10, eye.y + Math.sin(s.pitch) * 10, eye.z - Math.sin(s.yaw) * cp * 10);
    camera.lookAt(controls.target);
  },
};
