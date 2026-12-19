/**
 * The yard's trophies and the fence slippers (the client's side of server/src/trophy): everyone in a home sees what stands in its
 * yard (./world.js); a tap on one does a small thing (the mini boss roars, the horn blows, the thief says ouch, the yard cheers, the crown sparkles);
 * its owner has the Bag's Cúp tab (./panel.js: at home only) that puts a trophy down where they stand or takes it back. A tap on the slippers swings them and says how many.
 * Remove it: this folder and its line in main.ts (server/src/trophy/plugin.js lists the rest).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Network } from '../../network.js';
import { UI } from '../../ui/hud.js';
import { Bag } from '../../ui/bag.js';
import { Sound } from '../../audio/sound.js';
import { onScreenTap } from '../ground-tap.js';
import { getEngine } from '../state.js';
import { fxSparks } from '../fx.js';
import { t, textOf } from '../../i18n.js';
import './icons.js';
import { TrophyTab } from './panel.js';
import { showYard, trophyAtRay, wobble, spotOf } from './world.js';

/** The small show of a tap, by the trophy's `tap` in game-data: its sound, a burst of sparks (fxSparks only), its short word. */
const SHOWS = {
  roar: id => { Sound.play('roar'); sparks(id, [0xd8483c, 0xffd23f], 16); UI.toast(t('trophy.roar'), 1600); },
  horn: id => { Sound.play('horn'); setTimeout(() => Sound.play('fanfare'), 260); sparks(id, [0xffd23f, 0xe8a23a], 18); UI.toast(t('trophy.horn'), 1600); },
  ouch: id => { Sound.play('bonk'); sparks(id, [0xb08ae8, 0xfff3b0], 10); UI.toast(t('trophy.ouch'), 1600); },
  cheer: id => { Sound.play('cheer'); sparks(id, [0x6fd29a, 0xffffff], 16); UI.toast(t('trophy.cheer'), 1600); },
  crown: id => { Sound.play('fanfare'); setTimeout(() => Sound.play('coin'), 380); sparks(id, [0xffd23f, 0xfff0a8], 24); UI.toast(t('trophy.crown'), 1600); },
};
/** Two bursts in two colours, from the cup's top (the second a little later: a glint, then the shower). */
function sparks(id, [a, b], count) {
  const s = spotOf(id);
  if (!s) return;
  fxSparks(s.x, s.y, s.z, { count, color: a, speed: 3, up: 3, dur: 0.8, glow: 1 });
  setTimeout(() => { const n = spotOf(id); if (n) fxSparks(n.x, n.y - 0.2, n.z, { count: Math.ceil(count / 2), color: b, speed: 1.8, up: 4.2, dur: 1, size: 0.8, glow: 1 }); }, 140);
}

const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
/** A tap on the body of a trophy or the fence's slippers: the finger's ray against their boxes (not the ground point: it lies behind a tall one). */
onScreenTap((px, py) => {
  const eng = getEngine();
  if (!eng || !eng.camera) return false;
  _ndc.set(px / window.innerWidth * 2 - 1, -(py / window.innerHeight) * 2 + 1);
  eng.camera.updateMatrixWorld();
  _ray.setFromCamera(_ndc, eng.camera);
  const hit = trophyAtRay(_ray.ray.origin, _ray.ray.direction);
  if (!hit) return false;
  if (hit.id) { wobble(hit.id); (SHOWS[gameData.trophy.items[hit.id].tap] || (() => {}))(hit.id); return true; }
  wobble(null); Sound.play('bonk'); UI.toast(t('trophy.slippers', { n: hit.slippers }), 2200);
  return true;
});

// the owner's trophies are a tab of the Bag (placed and taken back there, at home only)
Bag.tab({
  id: 'trophy', icon: 'trophy', label: t('trophy.tab'), title: t('trophy.tabFull'),
  items: () => TrophyTab.items(), describe: id => TrophyTab.describe(id), action: id => TrophyTab.action(id),
  always: () => TrophyTab.shown, empty: () => t('trophy.none'),
});

Network.on('onHomeTrophy', d => {
  if (!d) return;
  if (d.op === 'look') { TrophyTab.heard(d); Bag.refresh(); showYard(d).catch(e => console.error(e)); }
  else if (d.op === 'no') UI.toast(textOf(d), 3200);
});
Network.on('onJoined', () => { TrophyTab.heard(null); Bag.refresh(); });
