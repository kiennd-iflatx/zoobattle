/**
 * Photo together, the shot (duo.js starts it when the server begins a 'photo' interaction, for both players):
 *   1. the camera frames the pair (and their companions) close, slightly low (app.viewFocus: `fit`, `tilt`),
 *      name tags and the HUD hidden (body.duo-photo, styles/features/duo-photo.css);
 *   2. "3 · 2 · 1 · Cười nào!", both characters hold the pose (the server's act);
 *   3. flash + shutter, the canvas is read right after a render, put on a polaroid (names, date, game stamp);
 *   4. it goes to my album through the usual PHOTO_SAVE (the server opened a save window for both), and a card
 *      shows it with "Khoe" (share sheet, else a download) and "Xong".
 * The rules (timeline, framing, crop, layout) are pure: duo-photo-rules.js.
 */
import * as THREE from 'three';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Profile } from './profile-state.js';
import { Settings } from './settings.js';
import { getEngine, getWorld } from './state.js';
import { app } from './player.js';
import { Sound } from '../audio/sound.js';
import { el } from '../ui/dom.js';
import { onEscape } from '../ui/overlays.js';
import { choiceButton } from '../ui/choice-button.js';
import {
  TIMELINE, countdownAt, focusFor, nearPets, cropRect, shotAngles, polaroidLayout, namesLine, dateLine, QUALITY_STEPS, WIDTH_STEPS,
} from './duo-photo-rules.js';
import { t } from '../i18n.js';
import * as Hooks from './feature-hooks.js';

const ALBUM_MAX_BYTES = 200 * 1024 - 8192; // a little under the server's cap
let run = null;   // the shot in progress
let card = null;  // the result card

const pos = m => (m && m.g ? { x: m.g.position.x, z: m.g.position.z, y: m.g.position.y } : null);

function bodies(models) {
  const people = models.map(pos).filter(Boolean);
  const pets = models.map(m => m && m._pet && pos(m._pet)).filter(Boolean);
  return [...people, ...nearPets(pets, people)];
}

function finish() {
  if (!run) return;
  for (const m of run.models || []) if (m) m._shotHeading = null; // the network playback may turn them again
  clearInterval(run.timer);
  run.timeouts.forEach(clearTimeout);
  if (run.count) run.count.remove();
  document.body.classList.remove('duo-photo');
  app.hideMarker = false;
  if (app.viewFocus === run.focusRef) app.viewFocus = null;
  const back = run.fpvWas;
  run = null;
  if (back && app.setFpv && app.screen === 'game') app.setFpv(true); // the third-person view stepped aside for the shot
}

function setCount(text) {
  if (!run) return;
  if (!run.count) { run.count = el('div', 'dp-count'); document.body.append(run.count); }
  const cheese = text === 'cheese';
  run.count.textContent = cheese ? t('play.cuoiNao') : text;
  run.count.classList.toggle('cheese', cheese);
  run.count.classList.remove('pop'); void run.count.offsetWidth; run.count.classList.add('pop');
  if (!cheese) Sound.play('photo_tick', { k: (3 - Number(text)) / 2 });
}

/** How much scenery stands between a camera at azimuth `yaw` and the pair (the arch, a tree, a wall). */
function blockage(mid, yaw) {
  const world = getWorld();
  if (!world || !world.staticRoot) return 0;
  const e = 0.4, dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e));
  const from = new THREE.Vector3(mid.x, (mid.y || 0) + 1, mid.z).addScaledVector(dir, 12);
  const ray = new THREE.Raycaster(from, dir.clone().negate(), 0, 10.5);
  let n = 0;
  try { n = ray.intersectObjects([world.staticRoot], true).filter(h => h.object.visible !== false).length; } catch (e2) { n = 0; }
  return n;
}

/** The side the camera is on, unless the other side has a clearer view of the pair. */
function pickSide(models, axis, camYaw) {
  const first = shotAngles(axis, camYaw);
  const ps = models.map(pos).filter(Boolean);
  if (!ps.length) return first;
  const mid = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps[0].y, z: ps.reduce((s, p) => s + p.z, 0) / ps.length };
  const other = shotAngles(axis, camYaw + Math.PI);
  return blockage(mid, other.yaw) < blockage(mid, first.yaw) ? other : first;
}

/** Begin the shot. `names` = the two players' names (me first or not: the caption keeps this order). */
export function startDuoPhoto({ models, names, UI, axis = 0 }) {
  finish();
  closeCard();
  const t0 = performance.now();
  run = { timeouts: [], count: null, focusRef: null, timer: 0, last: '', models };
  // the third-person view sits behind me and would show my back: the shot is taken the usual way, then it comes back
  if (app.fpv && app.setFpv) { run.fpvWas = true; app.setFpv(false); }
  document.body.classList.add('duo-photo');
  app.hideMarker = true; // my arrow over the head
  const cam = getEngine() && getEngine().camera, ctl = getEngine() && getEngine().controls;
  const camYaw = cam && ctl ? Math.atan2(cam.position.x - ctl.target.x, cam.position.z - ctl.target.z) : 0;
  const angles = pickSide(models, axis, camYaw);
  const reframe = () => {
    // both stand side by side, faces to the camera
    models.forEach((m, i) => { if (m && m.g) { m._shotHeading = m.heading = angles.headings[i]; m.g.rotation.y = angles.headings[i]; } });
    const f = focusFor(bodies(models));
    if (!f || !run) return;
    f.yaw = angles.yaw;
    if (run.focusRef && app.viewFocus === run.focusRef) Object.assign(run.focusRef, f);
    else { run.focusRef = f; app.viewFocus = f; }
    if (Settings.get('reduceMotion')) f.tilt = 0;
  };
  reframe();
  run.timer = setInterval(() => {
    if (!run) return;
    reframe();
    const c = countdownAt(performance.now() - t0);
    if (c && c !== run.last) setCount(c);
    if (!c && run.count) { run.count.remove(); run.count = null; }
    run.last = c || '';
  }, 100);
  run.timeouts.push(setTimeout(() => shoot(models, names, UI), TIMELINE.shotAt));
  run.timeouts.push(setTimeout(() => { const shot = run && run.shot; finish(); if (shot) showCard(shot); }, TIMELINE.cardAt));
  void UI;
}

/** The screen right after a render, flash and shutter with it. */
function shoot(models, names, UI) {
  if (!run) return;
  if (run.focusRef) run.focusRef.snap = true; // the view settles on this frame whatever the frame rate
  if (UI && UI.flash) UI.flash();
  Sound.play('shutter');
  const engine = getEngine();
  if (!engine) return;
  engine.afterRender((canvas) => {
    let shot = null;
    try { shot = compose(canvas, names); } catch (e) { shot = null; }
    // The card comes when the moment is over (the cardAt timer), the camera and HUD back with it
    if (run) run.shot = shot; else if (shot) showCard(shot);
  });
}

/** The polaroid as { url, blob? } (the data URL under the album's size cap). */
function compose(canvas, names) {
  if (!canvas || !canvas.width || !canvas.height) return null;
  const crop = cropRect(canvas.width, canvas.height);
  for (const width of WIDTH_STEPS) {
    const lay = polaroidLayout(crop.aspect, width);
    const out = document.createElement('canvas');
    out.width = lay.w; out.height = lay.h;
    const g = out.getContext('2d');
    drawPolaroid(g, lay, canvas, crop, names);
    let last = null;
    for (const q of QUALITY_STEPS) {
      let url = out.toDataURL('image/webp', q);
      if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/jpeg', q);
      last = url;
      if (Math.ceil((url.length - url.indexOf(',') - 1) * 3 / 4) <= ALBUM_MAX_BYTES) return { url, bytes: url.length };
    }
    if (width === WIDTH_STEPS[WIDTH_STEPS.length - 1]) return { url: last, tooBig: true };
  }
  return null;
}

function drawPolaroid(g, lay, canvas, crop, names) {
  g.fillStyle = '#fbf3df'; g.fillRect(0, 0, lay.w, lay.h);
  g.drawImage(canvas, crop.sx, crop.sy, crop.sw, crop.sh, lay.photo.x, lay.photo.y, lay.photo.w, lay.photo.h);
  /* the paper frame only: no dark line round the card or round the picture (the picture fills its window edge to edge) */
  g.fillStyle = '#3b2a1e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${lay.names.size}px Nunito, system-ui, sans-serif`;
  g.fillText(namesLine(names[0], names[1]), lay.names.x, lay.names.y, lay.w - lay.photo.x * 2);
  g.textAlign = 'left'; g.fillStyle = '#7a6650';
  g.font = `800 ${lay.date.size}px Nunito, system-ui, sans-serif`;
  g.fillText(dateLine(), lay.date.x, lay.date.y);
  // the game's stamp: a leaf-green block with a little paw of boxes and the name
  const s = lay.stamp;
  g.fillStyle = '#5ea03c'; g.fillRect(s.x, s.y, s.w, s.h);
  g.strokeStyle = '#3b2a1e'; g.lineWidth = Math.max(2, Math.round(lay.w * 0.003)); g.strokeRect(s.x, s.y, s.w, s.h);
  const u = Math.round(s.h / 7), px = s.x + u * 1.2, py = s.y + u * 1.6;
  g.fillStyle = '#fbf3df';
  for (const [dx, dy] of [[1, 0], [3, 0], [0, 2], [4, 2], [1.5, 3], [2.5, 3], [1.5, 4], [2.5, 4]]) g.fillRect(px + dx * u * 0.8, py + dy * u * 0.7, u * 0.8, u * 0.7);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = `900 ${Math.round(s.h * 0.46)}px Nunito, system-ui, sans-serif`;
  g.fillText(t('game.full'), s.x + u * 6.2, s.y + s.h / 2 + 1, s.w - u * 6.8);
}

/* ── The result card ───────────────────────────────────────── */

function closeCard() {
  if (!card) return;
  card.root.remove();
  card = null;
}
onEscape(closeCard);
// The server's answer to my PHOTO_SAVE of the polaroid
Network.on('onGameResult', (r) => {
  if (!card || !r || r.op !== 'photo_save' || r.species !== '_duo') return;
  card.save(r.ok ? t('play.luuVaoAlbum') : (r.reason || t('play.chuaLuuDuocAnh')), !!r.ok);
  if (r.ok) card.openAlbum(); // (the saved line opens the album when tapped)
});

async function share(shot) {
  const blob = await (await fetch(shot.url)).blob();
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const file = new File([blob], `anh-ky-niem.${ext}`, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: t('game.full'), text: t('game.photoShare') }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `anh-ky-niem.${ext}`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function showCard(shot) {
  closeCard();
  const root = el('div', 'dp-card');
  const img = el('img', 'dp-img'); img.src = shot.url; img.alt = t('play.anhKyNiem');
  const status = el('div', 'dp-status');
  const save = (text, ok) => { status.textContent = text; status.classList.toggle('ok', !!ok); status.classList.toggle('bad', ok === false); };
  const buttons = el('div', 'dp-btns');
  buttons.append(
    choiceButton({ kind: 'main', icon: '📸', line: 'Khoe', onClick: () => { share(shot); } }),
    choiceButton({ kind: 'alt', icon: '✓', line: t('play2.done'), onClick: closeCard }),
  );
  root.append(img, status, buttons);
  document.body.append(root);
  const openAlbum = () => {
    status.classList.add('link'); status.tabIndex = 0; status.setAttribute('role', 'button');
    status.onclick = () => { if (Hooks.call('album.open', false, { mine: true })) closeCard(); };
  };
  card = { root, save, openAlbum };
  if (Profile.guest) save(t('play.dangNhapDeLuu'), null);
  else if (shot.tooBig) save(t('play.anhQuaLonDe'), false);
  else {
    save(t('play.dangLuuVaoAlbum'), null);
    Network.send(MSG.PHOTO_SAVE, { species: '_duo', imageData: shot.url });
  }
}

/** Leaving the room drops the shot and its card. */
export function resetDuoPhoto() { finish(); closeCard(); }
