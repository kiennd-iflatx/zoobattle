/**
 * Resting in the cabin (game-data `homestead.actions.sleep` and `.tea`): lying on the bed and sitting at the table with a cup.
 * The two postures and the cup are plain registry entries, so everyone who sees the player (the posture, the act and the
 * held item ride the ordinary input / snapshot fields) sees her lie or sit; nothing new is sent. This file also runs, for
 * ANY person in the room who rests (mine or another's), the things that are not in the pose: the breathing blanket, the
 * snore and the floating "Z z z" of a sleeper, the sip, the steam and the "ahh" of a tea drinker.
 * Cost: nothing while no one rests (one pass over the people, a string compare each); the Z letters are a pool of
 * 9 sprites sharing one tiny texture; on Thấp (quality low) and with reduce motion the pose and the sounds stay, the
 * letters and the steam do not.
 */
import * as THREE from 'three';
import { B, grp, mergeParts } from '../../engine/kit.js';
import { Registry } from '../../engine/registry.js';
import { Sound } from '../../audio/sound.js';
import { onFrame } from '../frame-hooks.js';
import { Settings } from '../settings.js';
import { getWorld } from '../state.js';
import { fxPuffs } from '../fx.js';
import { t as tt } from '../../i18n.js';

// metres above the cabin floor (the baked bed and stool in interior.js)
const BED_TOP = 0.6, STOOL_TOP = 0.42;
const SNORE_EVERY = 3.8;   // s between snores
const SIP_CYCLE = 6.4;     // s between sips
const NEAR_M = 24;         // farther than this nobody sees the letters or the steam
const ease = k => k * k * (3 - 2 * k);

/** 0..1: how far the cup is raised, from the person's own clock (the arm pose and the steam agree on it). */
function sipLevel(a, now = performance.now() / 1000) {
  const p = (now + (a.ph || 0) * 1.3) % SIP_CYCLE;
  if (p < 3.4) return 0;
  if (p < 4.1) return ease((p - 3.4) / 0.7);
  if (p < 5.0) return 1;
  return p < 5.7 ? 1 - ease((p - 5.0) / 0.7) : 0;
}

/* ---- the bed: lying on the back, head on the pillow (west end), a slow breath, a blanket over her ---- */
Registry.definePosture('sleep', {
  blend: 3.5, arms: [0.12, 0.12],
  // the body lies along -x (head to the pillow); `lift` puts the back on the mattress; the chest rises and falls
  yOffset: (a, k, t) => k * (0.27 + BED_TOP + Math.sin(t * 1.5 + (a.ph || 0)) * 0.014),
  apply(a, k, t) {
    a.g.rotation.z += Math.PI / 2 * k;
    a.legs[0].rotation.z += 0.1 * k; a.legs[1].rotation.z -= 0.04 * k;
    blanketOf(a).visible = k > 0.55;
    a._blanket.scale.y = 1 + Math.sin(t * 1.5 + (a.ph || 0)) * 0.012 * k;
  },
});
Registry.defineArmPose('home_sleep', () => [0.12, 0.12]);
Registry.defineArmPose('home_stretch', t => { const w = Math.sin(t * 9) * 0.08; return [2.9 + w, 2.9 - w]; });
Registry.defineActBody('home_stretch', t => ({ y: 0.03 + Math.abs(Math.sin(t * 5)) * 0.03, rz: -0.12 }));

/** The blanket: one box in the body's own frame, drawn over the hips and legs while she sleeps (made on the first sleep). */
function blanketOf(a) {
  if (a._blanket) return a._blanket;
  const g = grp(0.13, 0.12, 0, 0, 1, a.g);
  B(0.1, 0.78, 0.64, 0x4f8f94, 0, 0, 0, g);
  B(0.12, 0.08, 0.66, 0xf3e6c9, 0, 0.7, 0, g); // the folded hem
  mergeParts(g, 'rest|blanket');
  g.visible = false;
  return (a._blanket = g);
}

/* ---- the table: sitting on a stool facing it, a cup in hand ---- */
Registry.definePosture('sit_chair', {
  blend: 6, arms: [0.5, 0.5],
  yOffset: (a, k) => k * (STOOL_TOP + (a.anchors ? a.anchors.sitDy * a.g.scale.y : 0) - 0.45),
  apply(a, k) { a.legs[0].rotation.z += 1.5 * k; a.legs[1].rotation.z += 1.5 * k; },
});
Registry.defineArmPose('home_tea', (t, a) => 1.25 + sipLevel(a) * 1.15);
Registry.defineItem({
  id: 'teacup', name: tt('home.itemTeacup'),
  model(g) {
    B(0.14, 0.12, 0.14, 0xf4efe2, 0.03, 0.0, 0, g);         // the cup
    B(0.115, 0.014, 0.115, 0x9a5b2e, 0.03, 0.115, 0, g);    // the tea
    B(0.04, 0.07, 0.022, 0xf4efe2, 0.03, 0.025, 0.085, g);  // the handle
    mergeParts(g, 'rest|cup');
  },
});

/* ---- the Z letters: one tiny texture, a pool of sprites ---- */
let zTex = null, pool = null;
function zTexture() {
  if (zTex) return zTex;
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  const glyph = (ox, oy, col) => { g.fillStyle = col; g.fillRect(3 + ox, 3 + oy, 10, 2); g.fillRect(3 + ox, 11 + oy, 10, 2); for (let i = 0; i < 6; i++) g.fillRect(10 - i * 1.4 + ox, 5 + i + oy, 2, 1.2); };
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) glyph(dx, dy, '#5a3a21'); // the outline
  glyph(0, 0, '#fff6d8');
  zTex = new THREE.CanvasTexture(c); zTex.magFilter = zTex.minFilter = THREE.NearestFilter; zTex.generateMipmaps = false;
  return zTex;
}
function zPool(root) {
  if (pool) return pool;
  pool = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.SpriteMaterial({ map: zTexture(), transparent: true, depthTest: false, depthWrite: false, fog: false });
    const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 40; s.frustumCulled = false; s.userData = { t: 0, life: 0 };
    root.add(s); pool.push(s);
  }
  return pool;
}
const _v = new THREE.Vector3();

/**
 * Per frame while the yard is up. `app.player` is only used to know who is near; any person in the world who sleeps or
 * drinks is looked after, mine and the ones other players send.
 * @returns {() => void} stop
 */
export function startRest({ app }) {
  const states = new Map(); // person → { snore, steam, lastSip }
  const off = onFrame('homesteadRest', (dt, now) => {
    const world = getWorld();
    if (!world) return;
    const sec = now / 1000, me = app && app.player, q = Settings.get('quality'), fancy = q !== 'low' && !Settings.get('reduceMotion');
    for (const a of world.people) {
      const sleeping = a.posture === 'sleep', sipping = a.posture === 'sit_chair' && a.act === 'home_tea';
      if (!sleeping && !sipping) { if (states.size && states.has(a)) states.delete(a); continue; }
      if (!a.g || !a.g.visible) continue;
      const p = a.g.position;
      if (me && me.g && Math.hypot(p.x - me.g.position.x, p.z - me.g.position.z) > NEAR_M) continue;
      let s = states.get(a);
      if (!s) states.set(a, s = { snore: sec + 0.8, steam: sec + 1.5, sip: 0 });
      if (sleeping) {
        if (a.pw && a.pw.sleep > 0.8 && sec >= s.snore) {
          s.snore = sec + SNORE_EVERY + Math.random() * 0.6;
          Sound.at('snore', p.x, p.z, { gain: 0.8 });
          if (fancy && world.dynamicRoot) {
            const z = zPool(world.dynamicRoot).find(x => !x.visible);
            if (z) { a.g.localToWorld(_v.set(0, 1.55, 0)); Object.assign(z.userData, { t: 0, life: 2.6, x: _v.x, y: _v.y + 0.25, z: _v.z, dx: (Math.random() - 0.3) * 0.12 }); z.visible = true; }
          }
        }
      } else if (a.pw && a.pw.sit_chair > 0.8) {
        const lvl = sipLevel(a, sec);
        if (a.held && a.heldId === 'teacup') a.held.rotation.z = -a.arms[0].rotation.z + 0.35 * lvl; // (the arm swings up, the cup stays upright and tips a little at the lips)
        if (lvl > 0.9 && !s.sip) { // the sip: a slurp, a puff, then the "ahh"
          s.sip = 1; Sound.at('tea_sip', p.x, p.z, { gain: 0.7 });
          setTimeout(() => { if (a.posture === 'sit_chair' && a.g.visible) Sound.at('tea_ahh', p.x, p.z, { gain: 0.7 }); }, 1100);
          if (fancy && a.hand) { a.hand.getWorldPosition(_v); fxPuffs(_v.x, _v.z, { count: 3, y: 0.1, base: _v.y + 0.1, spread: 0.4, color: 0xffffff, dur: 1.1, rise: 0.7, drift: 0.15 }); }
        } else if (lvl < 0.1) s.sip = 0;
        if (fancy && lvl < 0.1 && a.hand && sec >= s.steam) { // the cup at rest breathes a thin wisp now and then
          s.steam = sec + 1.7; a.hand.getWorldPosition(_v);
          fxPuffs(_v.x, _v.z, { count: 2, y: 0.05, base: _v.y + 0.12, spread: 0.25, color: 0xffffff, dur: 1.3, rise: 0.45, drift: 0.1 });
        }
      }
    }
    if (pool) for (const z of pool) { // the letters rise, sway, grow a little and fade
      if (!z.visible) continue;
      const u = z.userData, k = (u.t += dt) / u.life;
      if (k >= 1) { z.visible = false; continue; }
      z.position.set(u.x + Math.sin(u.t * 2.2) * 0.12 + u.dx * u.t, u.y + u.t * 0.42, u.z);
      const sc = 0.2 + 0.26 * Math.min(1, k * 1.6);
      z.scale.set(sc, sc, 1);
      z.material.opacity = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.55) / 0.45);
    }
  });
  return () => {
    off();
    if (pool) { for (const z of pool) { z.visible = false; if (z.parent) z.parent.remove(z); z.material.dispose(); } pool = null; }
    if (zTex) { zTex.dispose(); zTex = null; }
  };
}
