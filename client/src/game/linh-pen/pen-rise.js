/**
 * Chuồng Linh Thú — the moment the pen goes up a level, in the world (pen-world.js starts it from the new look; ≈ 3,6 s),
 * brought back from the old Chuồng Quý (shrine-rise.js): the Linh Thú let loose run to the pen, the old wooden pen sinks into
 * blocks and dust, the new one rises storey by storey with a thud each, then blocky fireworks and "BẬC N!".
 * The owner (`mine`) also gets the camera (app.viewFocus), a MomentHold (no news over it) and a skip: a tap,
 * Esc or "Bỏ qua ›" jump to the end. Anyone else in the world sees only the 3D. Reduced motion: no jitter,
 * fewer sparks. The timings are pure (`riseAt`, unit tested).
 */
import './hatch.css'; // (the skip button)
import * as THREE from 'three';
import { app } from '../player.js';
import { Settings } from '../settings.js';
import { Sound } from '../../audio/sound.js';
import { fxRing, fxPuffs, fxSparks } from '../fx.js';
import { sfxText } from '../../ui/sfx-text.js';
import { MomentHold } from '../../ui/moment-hold.js';
import { onEscape } from '../../ui/overlays.js';
import { disposeDesign } from '../raid/pen-kit.js';
import { riseAt, RISE } from './pen-rise-rules.js';
import { t } from '../../i18n.js';

let run = null;

function finish(r) {
  if (!r || r.done) return;
  r.done = true;
  if (r.old) { if (r.old.parent) r.old.parent.remove(r.old); disposeDesign(r.old); r.old = null; }
  if (r.house) r.house.scale.setScalar(r.base);
  if (r.fences) { if (r.fences.old) { r.fences.dropOld(); r.fences.old = null; } r.fences.now.scale.y = 1; }
  if (r.hooks.release) r.hooks.release();
  if (r.mine) {
    if (app.viewFocus === r.focus) app.viewFocus = null;
    MomentHold.set('penRise', false);
    if (r.skipBtn) r.skipBtn.remove();
    window.removeEventListener('pointerdown', r.onTap, true);
  }
  if (run === r) run = null;
}

export const PenRise = {
  busy: () => !!run,
  skip() { if (run) finish(run); },
  /**
   * @param {{ pen: { x, z, hw, hd } (world metres), old: THREE.Object3D|null, house: THREE.Object3D,
   *   level: number, name: string, mine: boolean, height: number, hooks: { gather?(x, z, r, sec), release?() } }} o
   */
  play(o) {
    if (run) finish(run);
    const calm = !!Settings.get('reduceMotion');
    const r = { ...o, t: 0, done: false, calm, beat: new Set(), base: o.house.userData.scale || o.house.scale.x, oldBase: o.old ? o.old.scale.x : 1, hooks: o.hooks || {} };
    run = r;
    r.house.scale.set(r.base, 0.001, r.base);
    if (r.fences) r.fences.now.scale.y = 0.001; // (the new fence rises from the ground with the new nest, the old one sinks)
    if (r.hooks.gather) r.hooks.gather(o.pen.x, o.pen.z, Math.max(o.pen.hw, o.pen.hd) + 1.6, RISE.end);
    Sound.play('box_rise', { dur: 0.8 });
    if (r.mine) {
      if (app.setFpv) app.setFpv(false);
      const R = Math.max(o.pen.hw, o.pen.hd);
      r.focus = { x: o.pen.x, y: Math.min(3, o.height * 0.4), z: o.pen.z, closer: 1.1, fit: { r: R + 1, below: 0, above: o.height } };
      app.viewFocus = r.focus;
      MomentHold.set('penRise', true);
      r.onTap = (e) => { if (r.t > 0.3 && !(e.target && e.target.closest && e.target.closest('.panel, .hatchSkip'))) finish(r); };
      window.addEventListener('pointerdown', r.onTap, true);
      onEscape(() => { if (run === r) finish(r); });
      const btn = document.createElement('button');
      btn.className = 'gp-btn hatchSkip'; btn.textContent = t('pen.skip');
      btn.addEventListener('click', () => finish(r));
      document.body.append(btn); r.skipBtn = btn;
    }
  },
  /** Every frame (raid-pen.js update). */
  update(dt) {
    const r = run;
    if (!r) return;
    r.t += dt;
    const s = riseAt(r.t), { pen } = r, R = Math.max(pen.hw, pen.hd);
    const once = (k, fn) => { if (!r.beat.has(k)) { r.beat.add(k); fn(); } };
    // the old shrine sinks, shaking, and breaks into blocks
    if (r.old) {
      const j = r.calm ? 0 : (1 - s.old) * 0.06;
      r.old.scale.set(r.oldBase * (1 + (Math.random() - 0.5) * j), r.oldBase * Math.max(0.001, s.old), r.oldBase * (1 + (Math.random() - 0.5) * j));
      for (const [i, at] of RISE.crumble.entries()) if (r.t >= at) once('c' + i, () => {
        fxPuffs(pen.x, pen.z, { count: 10, spread: R * 0.7, color: 0xd9c3a0, rise: 1 });
        fxSparks(pen.x, 0.6 + i * 0.5, pen.z, { count: r.calm ? 6 : 16, color: [0x8a5530, 0x938c7c, 0xd9a85a][i % 3], speed: 3.4, up: 3, size: 1.6, dur: 0.8 });
        Sound.play('thud');
      });
      if (s.old <= 0.001) { if (r.old.parent) r.old.parent.remove(r.old); disposeDesign(r.old); r.old = null; }
    }
    // the new one rises storey by storey
    r.house.scale.set(r.base, r.base * Math.max(0.001, s.house), r.base);
    if (r.fences) { if (r.fences.old) r.fences.old.scale.y = Math.max(0.001, s.old); r.fences.now.scale.y = Math.max(0.001, s.house); }
    for (const [i, at] of RISE.floors.entries()) if (r.t >= at) once('f' + i, () => {
      fxRing(pen.x, pen.z, { color: 0xffe9a8, from: R * 0.3, to: R * 0.9, dur: 0.45 });
      fxPuffs(pen.x, pen.z, { count: 6, spread: R * 0.5, color: 0xe2c79a });
      Sound.play('thud');
    });
    // fireworks, the level, its name
    if (r.t >= RISE.fireworks) once('fw', () => {
      const cols = [0xffd23f, 0xd8483c, 0x4fb0e6, 0x6cb33a, 0xe86e8f, 0x9a6bd6];
      fxRing(pen.x, pen.z, { color: 0xffd23f, from: 0.5, to: R * 1.6, dur: 0.9 });
      sfxText({ g: { position: new THREE.Vector3(pen.x, 0, pen.z) } }, t('pen.riseLevel', { level: r.level }), 'sun', Math.min(r.height + 1, 9));
      Sound.play('level_up');
      const n = r.calm ? 2 : 5;
      for (let i = 0; i < n; i++) setTimeout(() => {
        if (r.done && i > 1) return;
        const x = pen.x + (Math.random() - 0.5) * pen.hw * 1.4, z = pen.z + (Math.random() - 0.5) * pen.hd * 1.4, y = r.height + 1.5 + Math.random() * 2;
        fxSparks(x, y, z, { count: 18, color: cols[i % cols.length], speed: 4.2, up: 1.5, dur: 0.9, size: 1.4 });
        fxSparks(x, y, z, { count: 8, color: 0xffffff, speed: 2.4, up: 1, dur: 0.6 });
        Sound.play('firework');
      }, i * 260);
    });
    if (r.t >= RISE.name && r.name) once('nm', () => sfxText({ g: { position: new THREE.Vector3(pen.x, 0, pen.z) } }, r.name.toUpperCase(), 'gold', Math.min(r.height + 2, 10)));
    if (r.t >= RISE.end) finish(r);
  },
  reset() { if (run) finish(run); },
};
