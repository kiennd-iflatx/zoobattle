/**
 * The merge show: a Linh Thú the player already has comes again (an egg hatched a copy of it) and the copy joins the old one, so the player sees
 * the copy count rise. Presentation only: the server has counted it (`hatched` { copies, gave, stars }).
 *
 *   playMerge(o) → { skip(), done: Promise }
 *     o.copy     the new animal (pen-world.js spawnCopy), standing where it landed         o.target() the old one of that species (polled; pen-world.js beastOf)
 *     o.element  its colour (swirl, orb)      o.drop(copy) takes the copy away (pen-world.js dropCopy)     o.species  its id (the spare's coins)
 *     o.before / o.after   shared/duel starProgress of the copies it had / has now: `up` when the star count rose, `max` + o.spare = { coins } at the last star
 *     o.focus    hold the camera on the old one      o.tapSkip   a tap ends it      o.onEnd()
 *
 * Timeline (merge-rules.js, jest): the copy hops over to the old one, the two leap into each other with a swirl in the element's colour, the copy
 * dissolves into a glowing orb that enters the old one (a squash). Then either the pips of the way to the next star over its head light one more and
 * say "3/4 → ★3" (~2 s, fading), or, when the copy completes a star, the pips fill one note each, burst into a star that flies up, the old one grows one
 * beat with a squash and jumps for joy, "★3!" and "Stronger!" show, and the peak has its own sound (Sound.atPeak). At the last star the spare turns to coins.
 * Graphics: fxTune() (Thấp: few pieces, no ring flash, no spiral; reduced motion: no jumps or squash beyond a hint). The 3D bits are the shared GPU
 * particles (fx.js) and one small burst (orb, swirl, star) disposed with the show; the words are DOM, driven by the same clock (nothing left behind).
 */
import './merge.css';
import * as THREE from 'three';
import { makeBurst, fxParent, fxTune } from './burst.js';
import { elementLook, particleCount, TAU, lerp, clamp01 } from './spirit-fx-rules.js';
import { mergeTimeline, meetPose, orbPose, absorbPose, growPose, litAt, MERGE } from './merge-rules.js';
import { Sound } from '../../audio/sound.js';
import { onFrame } from '../frame-hooks.js';
import { getEngine } from '../state.js';
import { app } from '../player.js';
import { fxPuffs, fxRing, fxSparks } from '../fx.js';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatGain } from '../../ui/big-number.js';
import { pipsRow, toward } from '../../ui/star-pips.js';
import { t as tr } from '../../i18n.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const GOLD = [0xffd23f, 0xfff3c4, 0xffb347, 0xffffff];
const _v = new THREE.Vector3(), _box = new THREE.Box3(), _size = new THREE.Vector3();

export function playMerge(o) {
  const parent = fxParent(), eng = getEngine(), copy = o.copy, tune = fxTune(), calm = tune.reduceMotion, low = tune.quality === 'low';
  let tg = o.target ? o.target() : null;
  if (!parent || !eng || !copy || !tg) { if (o.drop && copy) o.drop(copy); if (o.onEnd) o.onEnd(); return { skip() {}, done: Promise.resolve() }; }
  const look = elementLook(o.element), up = !!(o.before && o.after && o.after.stars > o.before.stars), spare = o.spare || null;
  const pr = up ? o.before : o.after, lit0 = up ? pr.filled : Math.max(0, pr.filled - 1); // (a plain copy: the last lit pip is the new one)
  const n = c => particleCount(Math.round(c), tune.quality, calm);
  const burst = makeBurst(parent, { cap: 64 });
  let resolve; const done = new Promise(r => { resolve = r; });
  let fin = false, t = 0, ownT = 0;
  const start = { x: copy.g.position.x, z: copy.g.position.z };
  copy.g.visible = true;
  const baseCopy = copy.g.scale.clone();
  let base = tg.g.scale.clone(), baseOf = tg; // (the old one's own size: pen-world fits it; the show only multiplies it)
  _box.setFromObject(tg.g).getSize(_size);
  const high = Math.min(3, Math.max(0.6, _size.y)); // (how tall the old one stands: the words and the orb's end are set by it)
  // they meet right beside where the copy landed (the open floor in front of the nest: in view, never at the fence or behind the gate's chest, and no solid pushes the old one back)
  const tg0 = { x: tg.g.position.x, z: tg.g.position.z }, far = Math.hypot(tg0.x - start.x, tg0.z - start.z) || 1, k0 = Math.min(1, 1.2 / far), M = { x: lerp(start.x, tg0.x, k0), z: lerp(start.z, tg0.z, k0) };
  const TL = mergeTimeline({ dist: Math.hypot(M.x - start.x, M.z - start.z), lit: lit0, pips: pr.pips, up, calm });
  let rT = tg.r; const rC = copy.r; // (the two overlap in the leap: they stop pushing each other apart while the show lasts)
  tg.r = copy.r = 0.05;
  const focus = o.focus ? { x: tg.g.position.x, y: 0.6, z: tg.g.position.z, closer: 2.6, fit: { r: 2.6, below: 0, above: 2 } } : null;
  if (focus) app.viewFocus = focus;

  // the words over the old one's head (DOM: placed every frame from the 3D point)
  const box = el('div', 'mg'), chip = el('div', 'mg-chip'), row = pipsRow(pr, 'big', lit0), big = el('div', 'mg-up'), small = el('div', 'mg-small'), starEl = el('span', 'mg-star');
  box.hidden = true;
  big.append(el('b', '', tr('pen.mergeUp', { stars: o.after ? o.after.stars : 0 })));
  small.textContent = tr('pen.mergeStronger');
  starEl.append(pixelIcon('star'));
  const last = !!(o.after && o.after.max); // (the last star: the spare turns to coins, no pips)
  if (last && spare) { chip.append(pixelIcon('coin'), el('b', '', formatGain(spare.coins || 0)), el('span', '', tr('pen.mergeSpare'))); chip.classList.add('coins'); }
  else chip.textContent = last ? tr('pen.mergeSpare') : toward(o.after);
  box.append(big, small, starEl, chip, last && !up ? el('span') : row);
  document.body.append(box);
  const place = (dy = 0) => {
    _v.set(cen.x, cen.top + 0.35 + dy, cen.z).project(eng.camera);
    const off = _v.z > 1 || Math.abs(_v.x) > 1.3 || Math.abs(_v.y) > 1.3;
    box.style.visibility = off ? 'hidden' : '';
    const W = window.innerWidth, half = Math.min(110, W * 0.3);
    box.style.left = `${Math.max(half, Math.min(W - half, (_v.x + 1) / 2 * W)).toFixed(1)}px`;
    box.style.top = `${Math.max(90, (1 - _v.y) / 2 * window.innerHeight).toFixed(1)}px`;
  };

  const freeze = a => { a.state = 'idle'; a.timer = 5; a.stuck = 0; };
  const face = (a, tx, tz) => { a.heading = a.g.rotation.y = Math.atan2(-(tz - a.g.position.z), tx - a.g.position.x); };
  // the old one's body centre (its pivot is not in the middle of a long body: the rings, the swirl and the orb go to the middle of it)
  const cen = { x: tg.g.position.x, y: tg.g.position.y + high * 0.5, z: tg.g.position.z, top: tg.g.position.y + high };
  const midOf = () => { _box.setFromObject(tg.g); cen.x = (_box.min.x + _box.max.x) / 2; cen.z = (_box.min.z + _box.max.z) / 2; cen.y = (_box.min.y + _box.max.y) / 2; cen.top = _box.max.y; };
  midOf();
  const centre = () => cen;

  // the swirl at the touch: pieces circling in to the centre in the element's colour
  function swirl() {
    const c = centre(), cnt = calm ? 4 : n(low ? 6 : 14);
    for (let i = 0; i < cnt; i++) {
      const a0 = (i / cnt) * TAU, r0 = rnd(0.7, 1.1), w = (i % 2 ? 1 : -1) * rnd(7, 10), y0 = c.y + rnd(-0.25, 0.4);
      burst.spawn(i % 3 === 0 ? 'gem' : 'box', {
        x: c.x, y: y0, z: c.z, s: rnd(0.07, 0.13), life: 0.55, grav: 0, additive: true, color: i % 3 === 0 ? look.hot : look.color,
        script: (p, dt) => { const u = p.age / p.life, a = a0 + w * p.age, r = r0 * (1 - u); p.x = cen.x + Math.cos(a) * r; p.z = cen.z + Math.sin(a) * r; p.y = y0 + 0.5 * u; p.rx += 6 * dt; p.ry += 5 * dt; const s = 0.12 * (1 - u * 0.7); p.sx = p.sy = p.sz = s; },
      });
    }
    if (!low) fxRing(c.x, c.z, { color: look.color, from: 0.3, to: 1.7, dur: 0.5, y: tg.g.position.y + 0.15 });
    fxSparks(c.x, c.y, c.z, { count: n(8), color: look.hot, speed: 1.6, up: 1.4, dur: 0.5, glow: low ? 0 : 1 });
  }
  // the orb: from where the copy dissolved to the old one's chest
  let orb = null, orbFrom = null;
  function makeOrb() {
    const c = copy.g.position;
    orbFrom = { x: c.x, y: c.y + copy.hopLift + 0.5, z: c.z };
    orb = burst.spawn('gem', { x: orbFrom.x, y: orbFrom.y, z: orbFrom.z, s: 0.3, life: 5, grav: 0, additive: true, color: look.hot, script: () => {} });
    fxPuffs(c.x, c.z, { count: 5, y: 0.3, base: c.y, spread: 0.5, color: look.color, dur: 0.5, rise: 0.8 });
  }
  function flyOrb(u, dt) {
    if (!orb) return;
    const q = orbPose(u, calm), c = centre(), to = { x: c.x, y: c.y + high * 0.15, z: c.z };
    orb.x = lerp(orbFrom.x, to.x, q.go); orb.z = lerp(orbFrom.z, to.z, q.go); orb.y = lerp(orbFrom.y, to.y, q.go) + q.arc;
    orb.sx = orb.sy = orb.sz = 0.3 * q.size; orb.rx += 8 * dt; orb.ry += 6 * dt; orb.age = 0;
    if (!calm && Math.random() < 0.7) burst.spawn('box', { x: orb.x, y: orb.y, z: orb.z, vx: rnd(-0.3, 0.3), vy: rnd(0, 0.5), vz: rnd(-0.3, 0.3), s: 0.06, life: 0.3, grav: 0, additive: true, color: look.hot });
  }
  function endOrb() { if (orb) { orb.age = orb.life; orb = null; } }

  // the star: gold pieces and a star over the head
  function starBurst() {
    const c = centre(), top = { x: c.x, y: c.y + high * 0.7, z: c.z };
    fxSparks(top.x, top.y, top.z, { count: n(18), color: 0xffd23f, speed: 2.6, up: 3.2, dur: 0.9, size: 1.3, glow: low ? 0 : 1 });
    fxSparks(top.x, top.y, top.z, { count: n(10), color: 0xffffff, speed: 1.8, up: 2.4, dur: 0.7 });
    const cnt = calm ? 3 : n(low ? 5 : 12);
    for (let i = 0; i < cnt; i++) {
      const a = rnd(0, TAU), sp = rnd(1, 2.6);
      burst.spawn(i % 2 ? 'gem' : 'box', { x: top.x, y: top.y, z: top.z, vx: Math.cos(a) * sp, vy: rnd(2.5, 5), vz: Math.sin(a) * sp, s: rnd(0.08, 0.16), life: rnd(0.8, 1.2), grav: 6, spin: rnd(-9, 9), additive: true, color: GOLD[i % GOLD.length] });
    }
    if (!low) { fxRing(c.x, c.z, { color: 0xffd23f, from: 0.4, to: 2.4, dur: 0.7, y: tg.g.position.y + 0.15 }); fxRing(c.x, c.z, { color: 0xffffff, from: 0.2, to: 1.5, dur: 0.5, y: tg.g.position.y + 0.2 }); }
  }

  const set = (a, gx, gy) => { if (a === tg) a.g.scale.set(base.x * gx, base.y * gy, base.z * gx); };
  let swirled = false, absorbed = 0, lastLit = lit0, burstDone = false, soundStar = false, leapSnd = false, copyGone = false;
  const lead = up ? Math.max(0, Sound.atPeak('star_up')) / 1000 : 0;
  const hopping = !calm;

  function update(dt) {
    dt = Math.min(0.05, Math.max(0, dt));
    t += dt; ownT += dt;
    const cur = o.target ? o.target() : tg;
    if (cur && cur !== tg) { tg.hopLift = 0; tg.r = rT; tg = cur; rT = tg.r; tg.r = 0.05; if (baseOf !== tg) { base = tg.g.scale.clone(); baseOf = tg; } }
    freeze(tg);
    midOf();
    if (focus) { focus.x = cen.x; focus.z = cen.z; }
    const c = copy.g.position, T = tg.g.position;
    const dx = T.x - start.x, dz = T.z - start.z, d = Math.hypot(dx, dz) || 1, stop = Math.min(d, (rC + rT) * 0.9 + 0.2);
    const sx = T.x - (dx / d) * stop, sz = T.z - (dz / d) * stop; // (where it halts, facing the old one)
    if (t < TL.run) {
      const u = clamp01(t / TL.run), e = u * u * (3 - 2 * u);
      c.x = lerp(start.x, sx, e); c.z = lerp(start.z, sz, e);
      T.x = lerp(tg0.x, M.x, e); T.z = lerp(tg0.z, M.z, e); tg.hopLift = hopping ? Math.abs(Math.sin(u * Math.PI * Math.max(2, Math.round(TL.run * 2.6)) + 1)) * 0.1 : 0;
      copy.hopLift = hopping ? Math.abs(Math.sin(u * Math.PI * Math.max(2, Math.round(TL.run * 3.2)))) * 0.16 * (1 - 0.3 * u) : 0;
      face(copy, T.x, T.z); copy.timer = 5; copy.state = 'idle';
      tg.g.rotation.y = tg.heading = Math.atan2(-(c.z - T.z), c.x - T.x);
    } else if (t < TL.orbAt) {
      const u = clamp01((t - TL.meetAt) / (TL.orbAt - TL.meetAt)), q = meetPose(u, calm);
      if (!leapSnd) { leapSnd = true; Sound.play('merge_leap'); }
      c.x = lerp(sx, T.x, q.come); c.z = lerp(sz, T.z, q.come);
      copy.hopLift = q.lift; tg.hopLift = q.lift2; copy.timer = 5;
      copy.g.scale.set(baseCopy.x * q.k, baseCopy.y * q.k, baseCopy.z * q.k);
      set(tg, 1 + q.sq, 1 - q.sq);
      if (u >= 0.55 && !swirled) { swirled = true; swirl(); }
    } else if (!copyGone) {
      copyGone = true; makeOrb();
      copy.g.visible = false; if (o.drop) { o.drop(copy); }
      tg.hopLift = 0; set(tg, 1, 1);
    }
    if (t >= TL.orbAt && t < TL.resultAt && orb) flyOrb(clamp01((t - TL.orbAt) / (TL.resultAt - TL.orbAt)), dt);
    if (t >= TL.resultAt && !absorbed) { // the orb goes in
      absorbed = 1; endOrb();
      Sound.play('merge_in');
      const c2 = centre();
      fxPuffs(c2.x, c2.z, { count: 6, y: 0.4, base: tg.g.position.y + high * 0.3, spread: 0.6, color: look.hot, dur: 0.5, rise: 0.9 });
      if (!low) fxRing(c2.x, c2.z, { color: look.hot, from: 0.3, to: 1.3, dur: 0.45, y: tg.g.position.y + 0.15 });
      box.hidden = false;
      box.classList.toggle('up', up);
      if (!up && !last) Sound.play('pip_on', { k: Math.max(0, pr.filled - 1) });
      else if (last && !up) Sound.play('pip_on', { k: 7 });
    }
    if (absorbed) {
      const r = t - TL.resultAt;
      if (!up) {
        const q = absorbPose(r, calm);
        if (r < 0.3 && !burstDone) set(tg, q.gx, q.gy); else if (!burstDone) { burstDone = true; set(tg, 1, 1); }
        // the new pip pops, the label rises, then all fades
        const fade = r < 0.3 + MERGE.pipsHold ? 1 : Math.max(0, 1 - (r - 0.3 - MERGE.pipsHold) / MERGE.fade);
        box.style.opacity = String(fade);
        const pop = clamp01(r / 0.25), newest = last ? null : row.children[Math.max(0, pr.filled - 1)];
        if (newest) { newest.classList.add('on'); newest.style.transform = pop >= 1 ? '' : `scale(${(0.2 + 1.3 * Math.sin(pop * Math.PI * 0.8)).toFixed(2)})`; } // (the new pip pops: small, over its size, home)
        chip.style.translate = `0 ${((1 - clamp01(r / 0.2)) * 8).toFixed(1)}px`; chip.style.opacity = String(clamp01(r / 0.2));
        place(0);
      } else {
        const q0 = absorbPose(r, calm);
        if (r < 0.3) set(tg, q0.gx, q0.gy);
        const lit = litAt(r, lit0, pr.pips);
        while (lastLit < lit) { Sound.play('pip_on', { k: lastLit }); if (row.children[lastLit]) row.children[lastLit].classList.add('on', 'pop'); lastLit++; }
        const bt = TL.burstAt - TL.resultAt;
        chip.style.opacity = '0'; chip.hidden = true;
        if (r >= bt - lead && !soundStar) { soundStar = true; Sound.play('star_up'); }
        if (r >= bt) {
          if (!burstDone) { burstDone = true; starBurst(); row.style.opacity = '0'; box.classList.add('burst'); }
          const k = r - bt, g = growPose(k, calm);
          set(tg, g.gx, g.gy); tg.hopLift = g.lift;
          const s = clamp01(k / 0.9);
          starEl.style.opacity = String(Math.min(1, k / 0.1) * (1 - clamp01((k - 0.4) / 0.35))); // (the flying star dissolves into the "★3!" that takes its place)
          starEl.style.transform = `translate(-50%, ${(-(s * 70)).toFixed(1)}px) scale(${(0.6 + 1.1 * Math.sin(Math.min(1, s) * Math.PI * 0.5)).toFixed(2)}) rotate(${(k * 200).toFixed(0)}deg)`;
          const w = clamp01((k - 0.25) / 0.2), out = k > MERGE.grow + 0.2 + MERGE.upHold - 0.4 ? Math.max(0, 1 - (k - (MERGE.grow + 0.2 + MERGE.upHold - 0.4)) / 0.4) : 1;
          big.style.opacity = String(w * out); big.style.transform = `translate(-50%, ${((1 - w) * 14 - 78).toFixed(1)}px) scale(${(0.5 + 0.5 * Math.min(1, w * 1.4) + 0.12 * Math.sin(w * Math.PI)).toFixed(2)})`;
          const w2 = clamp01((k - 0.5) / 0.2);
          small.style.opacity = String(w2 * out); small.style.transform = `translate(-50%, ${(-52 + (1 - w2) * 8).toFixed(1)}px)`;
        }
        place(0);
      }
    } else if (t >= TL.orbAt - 0.01) place(0);
    burst.update(dt);
    if (t >= TL.end) finish();
  }

  function finish() {
    if (fin) return;
    fin = true;
    off();
    if (!copyGone && o.drop) o.drop(copy);
    if (tg) { tg.hopLift = 0; tg.g.scale.copy(base); tg.r = rT; }
    burst.dispose();
    box.remove();
    window.removeEventListener('pointerdown', onTap, true);
    if (focus && app.viewFocus === focus) app.viewFocus = null;
    if (o.onEnd) o.onEnd();
    resolve();
  }
  const onTap = e => { if (ownT > 0.25 && !(e.target && e.target.closest && e.target.closest('.panel'))) finish(); };
  if (o.tapSkip) window.addEventListener('pointerdown', onTap, true);
  const off = onFrame('mergeShow', update);
  return { skip: finish, done };
}
