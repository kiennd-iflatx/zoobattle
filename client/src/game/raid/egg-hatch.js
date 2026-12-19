/**
 * Đột Nhập Bất Ổn — a precious animal hatching from its egg (the client sequence the egg feature calls):
 *
 *   await EggHatch.play({ species, stars, variant, name, at: { x, z } })   // at: default = in front of me
 *
 * ≤ 4 s, tier-scaled (raid.looks.tiers.<tier>.drama 1..3: a bigger egg, more shaking, more cracks and beams):
 *   drop  the egg falls in with a bounce and a ring;
 *   shake it rocks harder and harder, cracks appear one by one (egg_crack), its halo brightens;
 *   beams flat blocks of light push out through the cracks (never cylinders), turning slowly;
 *   burst shell pieces fly, sparks, rings, egg_hatch, and the animal pops out in its full look
 *         (precious-look dressPrecious + its own PreciousStage), hops and faces the camera;
 *   card  a banner with its rarity, name, stars and variant.
 * The camera frames it through app.viewFocus (as a box opening does). Skippable: a tap, Esc or "Bỏ qua" ends it
 * at once (the promise resolves either way). Reduced motion: no shake or beams, a short fade. play() while one
 * runs resolves the old one first. The caller decides what happens to the animal after (the pen shows it).
 * Another caller (the Chuồng Linh Thú: game/linh-pen) may lay its own look over the precious one: `look` = { drama, glow,
 * shell: [base, spot], color } and the banner's own words `label` (top line) and `sub` (the line under the stars); `burst`: a big
 * stamp over the banner ("MỚI!": a Linh Thú the player did not have).
 */
import '../linh-pen/hatch.css'; // (the rarity banner and the skip button)
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { setIconText } from '../../ui/icons.js';
import { kit, B, G, mergeParts } from '../../engine/kit.js';
import { getWorld, getEngine } from '../state.js';
import { app } from '../player.js';
import { Settings } from '../settings.js';
import { Sound } from '../../audio/sound.js';
import { fxRing, fxSparks, fxPuffs } from '../fx.js';
import { onEscape } from '../../ui/overlays.js';
import { haloMat } from '../flair/look-kit.js';
import { headingTo } from '../util.js';
import { lookOf, sigName } from './precious-rules.js';
import { t } from '../../i18n.js';
import { PreciousStage, pulseHalos, PRECIOUS_U, preciousModel } from './precious-look.js';

const RAID = gameData.raid;
const TAU = Math.PI * 2;
const EGG = { // per drama: size, shake seconds, cracks, beams, shell pieces, camera closer
  1: { size: 1.0, shake: 1.0, cracks: 3, beams: 4, pieces: 8, closer: 1.35 },
  2: { size: 1.18, shake: 1.35, cracks: 5, beams: 7, pieces: 12, closer: 1.45 },
  3: { size: 1.4, shake: 1.7, cracks: 7, beams: 12, pieces: 18, closer: 1.6 },
};
const SHELL = { quy: [0xf6f1e4, 0x8fe05a], hiem: [0xeaf6ff, 0x4fb0e6], huyen: [0xffe27a, 0xd8483c] };
const RAINBOW = [0xff6a6a, 0xffb347, 0xffe066, 0x8fe05a, 0x5fc8ff, 0xb08cff];

let run = null;

/** The egg: stacked boxes rounded like an egg, spots of the tier colour (rainbow bands for Cầu Vồng). */
function eggModel(L, size, kind) {
  const g = new THREE.Group();
  const [base, spot] = L.shell || (kind === 'gold' ? [0xffd23f, 0xfff2b0] : kind === 'glow' ? [0xdffff3, 0x7dffcf] : (SHELL[L.tier] || SHELL.quy));
  const rows = [[0.34, 0.1], [0.5, 0.12], [0.58, 0.14], [0.58, 0.14], [0.52, 0.12], [0.42, 0.1], [0.26, 0.08]];
  let y = 0;
  rows.forEach(([w, h], i) => { B(w * size, h * size, w * size, kind === 'rainbow' ? RAINBOW[i % 6] : base, 0, y, 0, g); y += h * size; });
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + 0.4, r = 0.28 * size, yy = (0.18 + (i % 3) * 0.2) * size;
    const m = B(0.1 * size, 0.1 * size, 0.04 * size, kind === 'rainbow' ? 0xffffff : spot, Math.sin(a) * r, yy, Math.cos(a) * r, g);
    m.rotation.y = a;
  }
  mergeParts(g, `raidEgg|${L.tier}|${kind}|${size}|${L.shell ? L.shell.join(',') : ''}`);
  return { g, height: y };
}

function banner(info, L) {
  const R = RAID.rarities[L.tier] || {};
  const el = document.createElement('div');
  el.className = `hatchBanner tier-${L.tier}`;
  el.style.setProperty('--rar', L.color || R.color || '#ffd23f');
  const v = RAID.variants[info.variant];
  const lv = RAID.looks.variants[info.variant];
  const variant = info.variant === 'thuong' ? '' : (v && v.name) || (lv && lv.name) || '';
  el.innerHTML = '<small class="hb-tier"></small><b class="hb-name"></b><span class="hb-stars"></span><em class="hb-var"></em>';
  el.querySelector('.hb-tier').textContent = info.label || (R.name || '').toUpperCase() + '!';
  el.querySelector('.hb-name').textContent = info.name || (gameData.species[info.species] || {}).name || info.species;
  setIconText(el.querySelector('.hb-stars'), '★'.repeat(Math.max(1, info.stars | 0)));
  const extra = info.sub || [variant, L.sig ? t('play-b-raid.eggSig', { name: sigName(L.sig) }) : ''].filter(Boolean).join(' · ');
  el.querySelector('.hb-var').textContent = extra;
  el.querySelector('.hb-var').hidden = !extra;
  if (info.burst) { const b = document.createElement('i'); b.className = 'hb-new'; b.textContent = info.burst; el.append(b); el.classList.add('fresh'); } // (a Linh Thú new to the player: "MỚI!")
  document.body.append(el);
  return el;
}

/** The banner alone (rarity, name, stars, the line under them), for a hatch that plays elsewhere (the pen's own: game/spirit-fx/hatch-show.js). @returns the element; the caller removes it */
export function hatchCard(info) {
  const a = { species: info.species, stars: info.stars || 1, variant: info.variant || 'thuong', name: info.name || '', label: info.label || '', sub: info.sub || '' };
  return banner(a, info.look ? { ...lookOf(a), ...info.look } : lookOf(a));
}

function finish(r) {
  if (!r || r.done) return;
  r.done = true;
  for (const o of [r.egg && r.egg.g, r.beams, r.halo, r.animal && r.animal.g]) if (o && o.parent) o.parent.remove(o);
  if (r.beamMat) r.beamMat.dispose();
  if (r.haloM) r.haloM.dispose();
  for (const p of r.pieces) { if (p.parent) p.parent.remove(p); }
  if (r.stage) r.stage.dispose();
  if (r.banner) r.banner.remove();
  if (r.skipBtn) r.skipBtn.remove();
  window.removeEventListener('pointerdown', r.onTap, true);
  if (app.viewFocus === r.focus) app.viewFocus = null;
  document.body.classList.remove('egg-hatching');
  if (run === r) run = null;
  r.resolve();
}

export const EggHatch = {
  /** Whether a hatch is playing. */
  busy: () => !!run,
  /** End the one playing now (its promise resolves). */
  skip() { if (run) finish(run); },
  /**
   * Play a hatch (default spot: between the player and the camera). @param {{ species, stars?, variant?, name?, at?: { x, z } }} info
   * @returns {Promise<void>} resolves when it ends (or is skipped)
   */
  play(info) {
    if (run) finish(run);
    const w = getWorld(), me = app && app.player;
    if (!w || !info || !info.species) return Promise.resolve();
    const a = { species: info.species, stars: info.stars || 1, variant: info.variant || 'thuong', name: info.name || '', label: info.label || '', sub: info.sub || '' };
    const L = info.look ? { ...lookOf(a), ...info.look } : lookOf(a), E = EGG[L.drama] || EGG[1], calm = !!Settings.get('reduceMotion');
    let at = info.at;
    if (!at) {
      // between the player and the camera, a little aside: in front of the player on screen, never behind them
      const p = me ? me.g.position : new THREE.Vector3(), eng = getEngine(), c = eng && eng.camera ? eng.camera.position : null;
      let dx = c ? c.x - p.x : 0, dz = c ? c.z - p.z : 1;
      const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      at = { x: p.x + dx * 1.9 - dz * 0.9, z: p.z + dz * 1.9 + dx * 0.9 };
    }
    const r = { info: a, L, E, at, t: 0, calm, done: false, pieces: [], cracks: 0, burst: false };
    const promise = new Promise(res => { r.resolve = res; });
    run = r;
    if (app.setFpv) app.setFpv(false);
    r.focus = { x: at.x, y: 0.6, z: at.z, closer: E.closer };
    app.viewFocus = r.focus;
    document.body.classList.add('egg-hatching');
    // the egg, its halo, its beams
    r.egg = eggModel(L, E.size, L.kind);
    r.egg.g.position.set(at.x, 3, at.z);
    w.dynamicRoot.add(r.egg.g);
    r.haloM = haloMat(L.glow, 0);
    r.halo = new THREE.Mesh(r.egg.g.children[0].geometry, r.haloM);
    r.halo.scale.setScalar(1.14); r.halo.position.y = -r.egg.height * 0.07; r.halo.renderOrder = 2;
    r.egg.g.add(r.halo);
    r.beamMat = new THREE.MeshBasicMaterial({ color: L.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    r.beams = new THREE.Group();
    r.beams.position.set(at.x, r.egg.height * 0.55, at.z);
    if (!calm) for (let i = 0; i < E.beams; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.set((Math.random() - 0.5) * 1.2, i / E.beams * TAU, (Math.random() - 0.3) * 0.8);
      const slab = new THREE.Mesh(G.box(1, 0.1 + 0.05 * L.drama, 0.03), r.beamMat);
      slab.position.x = 0.5; slab.userData.base = 0.9 + Math.random() * 0.8;
      pivot.add(slab); r.beams.add(pivot);
    }
    w.dynamicRoot.add(r.beams);
    // skip: a tap anywhere, Esc, the button
    r.onTap = (e) => { if (r.t > 0.25 && !(e.target && e.target.closest && e.target.closest('.panel, .hatchSkip'))) finish(r); };
    window.addEventListener('pointerdown', r.onTap, true);
    onEscape(() => { if (run === r) finish(r); });
    const btn = document.createElement('button');
    btn.className = 'gp-btn hatchSkip'; btn.textContent = t('play-b-raid.skipArrow');
    btn.addEventListener('click', () => finish(r));
    document.body.append(btn); r.skipBtn = btn;
    Sound.play('box_rise');
    return promise;
  },
  /** Every frame (raid-pen.js update calls it). */
  update(dt) {
    const r = run;
    if (!r) return;
    const w = getWorld();
    if (!w) { finish(r); return; }
    r.t += dt;
    const { E, L, at } = r, egg = r.egg.g, drop = 0.4, shakeEnd = drop + (r.calm ? 0.4 : E.shake);
    // drop with a bounce
    if (r.t < drop) { const u = r.t / drop; egg.position.y = 3 * (1 - u * u); }
    else if (!r.landed) { r.landed = true; egg.position.y = 0; fxRing(at.x, at.z, { color: L.glow, from: 0.3, to: 1.4 * E.size, dur: 0.5 }); fxPuffs(at.x, at.z, { count: 6, spread: 0.7 }); Sound.play('box_thud'); }
    // shake, cracks, halo, beams
    if (r.t >= drop && r.t < shakeEnd) {
      const u = (r.t - drop) / (shakeEnd - drop);
      if (!r.calm) {
        const amp = (0.05 + 0.22 * u * u) * (0.8 + 0.2 * L.drama), f = 14 + 16 * u;
        egg.rotation.z = Math.sin(r.t * f) * amp; egg.rotation.x = Math.cos(r.t * f * 0.8) * amp * 0.5;
        egg.position.y = Math.abs(Math.sin(r.t * f * 0.5)) * 0.05 * u;
      }
      const want = Math.floor(u * E.cracks + 0.5);
      while (r.cracks < want) {
        r.cracks++;
        const a = Math.random() * TAU, y = (0.25 + Math.random() * 0.4) * r.egg.height, rr = 0.28 * E.size;
        const c = B(0.04 * E.size, 0.18 * E.size, 0.03, 0x33261a, Math.sin(a) * rr * 1.02, y, Math.cos(a) * rr * 1.02, egg);
        c.rotation.y = a; c.rotation.z = (Math.random() - 0.5) * 1.4;
        Sound.play('egg_crack', { k: r.cracks / E.cracks });
      }
      r.haloM.opacity = 0.15 + 0.5 * u;
      r.beamMat.opacity = Math.max(0, (u - 0.35) / 0.65) * 0.7;
      r.beams.rotation.y += dt * (0.6 + u * 2);
      for (const p of r.beams.children) { const s = p.children[0], len = s.userData.base * (0.2 + 1.6 * u) * E.size; s.scale.x = len; s.position.x = len / 2; }
    }
    // burst: the shell flies, the animal pops out
    if (r.t >= shakeEnd && !r.burst) {
      r.burst = true;
      const h = r.egg.height;
      egg.visible = false; r.beams.visible = false;
      fxRing(at.x, at.z, { color: 0xffffff, from: 0.3, to: 2.4 * E.size, dur: 0.5 });
      fxRing(at.x, at.z, { color: L.glow, from: 0.3, to: 3.4 * E.size, dur: 0.8, delay: 0.1 });
      fxSparks(at.x, h * 0.6, at.z, { count: 10 + 6 * L.drama, color: L.glow, speed: 3.5, up: 3 });
      if (L.drama >= 3) fxSparks(at.x, h * 0.8, at.z, { count: 14, color: 0xffffff, speed: 4.5, up: 4, size: 1.2 });
      Sound.play('egg_hatch', { tier: L.drama });
      const shell = L.shell || (L.kind === 'gold' ? [0xffd23f, 0xfff2b0] : (SHELL[L.tier] || SHELL.quy));
      for (let i = 0; i < E.pieces; i++) {
        const m = new THREE.Mesh(G.box(0.14 * E.size, 0.1 * E.size, 0.04), kit.mat(L.kind === 'rainbow' ? RAINBOW[i % 6] : shell[i % 3 ? 0 : 1]));
        const a = Math.random() * TAU, s = 1.5 + Math.random() * 2;
        m.position.set(at.x, h * (0.3 + Math.random() * 0.5), at.z);
        m.userData.v = new THREE.Vector3(Math.cos(a) * s, 2.5 + Math.random() * 2.5, Math.sin(a) * s);
        m.userData.spin = new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0);
        w.dynamicRoot.add(m); r.pieces.push(m);
      }
      const m = preciousModel(r.info);
      if (m) {
        r.animal = m;
        w.dynamicRoot.add(m.g);
        m.g.position.set(at.x, 0, at.z);
        r.stage = new PreciousStage(w.dynamicRoot, 1);
        r.stage.add({ L: m.precious.L, dress: m.precious.dress, pos: () => m.g.position, head: () => m.precious.dress.height });
        const eng = getEngine(), c = eng && eng.camera ? eng.camera.position : null;
        m.g.rotation.y = c ? headingTo(c.x - at.x, c.z - at.z) : 0; // faces the camera (animal models look along +x: the zoo's headingTo)
        r.base = m.g.scale.x;
      }
      r.banner = banner(r.info, L);
      r.burstT = r.t;
    }
    if (r.burst) {
      const k = r.t - r.burstT;
      for (const p of r.pieces) {
        const v = p.userData.v; v.y -= 9 * dt; p.position.addScaledVector(v, dt);
        p.rotation.x += p.userData.spin.x * dt; p.rotation.y += p.userData.spin.y * dt;
        if (p.position.y < 0.03) { p.position.y = 0.03; v.set(v.x * 0.5, -v.y * 0.25, v.z * 0.5); }
        p.scale.setScalar(Math.max(0.01, 1 - Math.max(0, k - 0.9) / 0.6));
      }
      if (r.animal) {
        const a = r.animal.g, u = Math.min(1, k / 0.45), back = 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2);
        a.scale.setScalar(r.base * Math.max(0.01, back));
        a.position.y = Math.abs(Math.sin(Math.min(1, k / 1.2) * Math.PI * 2)) * 0.35 * (k < 1.2 ? 1 : 0);
        PRECIOUS_U.uTime.value += dt; pulseHalos(r.t, r.calm);
        r.stage.update(dt, r.t, r.calm);
      }
      if (k > 1.9) finish(r);
    }
  },
};
