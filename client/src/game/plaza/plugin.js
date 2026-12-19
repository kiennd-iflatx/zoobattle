/**
 * Sở Thú (FEATURES.plaza), the part that is always there and small: the home's gate becomes a portal (a swirl fills its
 * opening, its board says "SỞ THÚ" / "ZOO": ./portal.js); a tap on it, walking into it, or the action button by it
 * ("Ra Sở Thú") goes. No button of its own. What was picked up there is a tab of the bag. The rest (./zoo.js) is downloaded
 * only when one goes, behind the trip's swirl. Nothing of the home or the duel imports this folder. Server: server/src/plaza
 * (MSG.PLAZA). The gate stays as it is (no swirl, its own board, the hunt's "Đi săn") while the server's switch is off
 * (game-data plaza.open, MSG.PLAZA 'state') or on a device under the budget (./budget.js).
 */
import './portal.css';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Registry } from '../../engine/registry.js';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { Profile } from '../profile-state.js';
import { homesteadState } from '../homestead/index.js';
import { onGroundTap } from '../ground-tap.js';
import { onFrame } from '../frame-hooks.js';
import { Bag } from '../../ui/bag.js';
import { HudBar } from '../../ui/hud-registry.js';
import { Settings } from '../settings.js';
import { UI } from '../../ui/hud.js';
import * as Hooks from '../feature-hooks.js';
import { fresh } from '../../fresh-import.js';
import { t } from '../../i18n.js';
import { assetUrl } from '../../ui/asset-url.js';
import { makePortal, signOver, coverUp, coverDown } from './portal.js';

const GATE = { w: 2.7, h: 2.05, side: 2.4, near: 1.2, tall: 5, walk: 0.25, band: 1.2, stand: 0.7 }; // m: the opening; a tap on the gate (as the duel's); walking into it

export const loadZoo = fresh(() => import('./zoo.js'));
const loadMap = fresh(() => import('./map-panel.js')); // (the 🗺 map of Sở Thú: only when it is pressed)

{
  let open = !!(gameData.plaza && gameData.plaza.open), going = false, zoo = null, gate = null; // gate: { x, z, world, parts, point, stop }
  let mapMeta = null, mapMod = null; // the join meta of the Sở Thú room I am in (null at home); the map panel once loaded
  // 🗺 in the top button row, only while in Sở Thú (hidden at home): the map panel, downloaded the first time
  const mapBtn = HudBar.define({ id: 'zoomap', order: 56, icon: '🗺️', label: t('plaza.mapOpen'), visible: () => !!mapMeta,
    onClick: () => { loadMap().then(m => { mapMod = m; if (mapMeta) m.toggle(mapMeta); }).catch(e => { console.error(e); UI.toast(t('plaza.noLoad')); }); } });
  const pic = document.createElement('img'); // the painted map picture of the Bản đồ săn (one map, one picture)
  pic.className = 'pix map-pic'; pic.src = assetUrl('duel/ui/map-icon.webp'); pic.alt = ''; pic.draggable = false;
  mapBtn.el.replaceChildren(pic);
  const may = () => open && !!Profile.online && !document.body.classList.contains('intro-on'); // (a newcomer's scenario plays at home)

  /** Through the portal: the swirl closes, the rest comes down behind it (nothing changes when it cannot), the server moves us. */
  async function go() {
    if (going || !may()) return;
    going = true;
    const closed = coverUp(t('plaza.opening'), 12000, t('plaza.sign'));
    try { zoo = await loadZoo(); await closed; } catch (e) { console.error(e); coverDown(); UI.toast(t('plaza.noLoad')); going = false; return; } // (the swirl closes first: the zoo is built behind it)
    Network.send(MSG.PLAZA, { op: 'go' });
    setTimeout(() => { going = false; }, 1500);
  }

  /* ── The gate of the home ───────────────────────────────── */
  Registry.defineInteraction({ id: 'plaza_gate', act: null, npc: false, mounted: true, range: 2.6, duration: 0.05, canUse: () => may() && !!gate, label: () => t('plaza.go'), onDone: () => { go(); } });
  function dropGate() {
    if (!gate) return;
    gate.stop();
    for (const p of gate.parts) { if (p.userData.dispose) p.userData.dispose(); else if (p.parent) p.parent.remove(p); }
    const w = gate.world, i = w && w.points ? w.points.indexOf(gate.point) : -1;
    if (i >= 0) w.points.splice(i, 1);
    gate = null;
  }
  function placeGate(h) {
    const g = h.data.spots.gate, x = h.origin.x + g.x, z = h.origin.z + g.z, y = h.data.slab.height, world = getWorld();
    const swirl = makePortal({ w: GATE.w, h: GATE.h });
    swirl.position.set(x, y, z); swirl.rotation.y = Math.PI / 2; // (the gate's board faces +x, towards the camera)
    const board = signOver(t('plaza.sign'));
    board.position.set(x + 0.05, y + 2.45, z); board.rotation.y = Math.PI / 2;
    world.dynamicRoot.add(swirl, board);
    const point = { kind: 'plaza_gate', x: x - GATE.stand, z, face: 0, occ: null }; // (in front of the swirl: the gate bell beside it keeps its own spot)
    world.points.push(point); h.mine.points.push(point);
    let lastX = null;
    // walking into it (from the yard side: the road runs out through the gate, east)
    const stop = onFrame('plazaGate', () => {
      if (!gate || getWorld() !== world || !app.player) { dropGate(); return; }
      const p = app.player.g.position, inBand = Math.abs(p.z - z) < GATE.band;
      if (inBand && lastX !== null && lastX < x - GATE.walk && p.x >= x - GATE.walk) go();
      lastX = p.x;
    });
    gate = { x, z, world, parts: [swirl, board], point, stop };
    (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { loadZoo().catch(() => {}); }, { timeout: 4000 }); // (the zoo's code comes down while she is at home: the first trip has nothing to fetch)
  }
  let placing = 0;
  /** At home with the gate open: the portal once the yard stands; else the gate as it was. */
  async function syncGate() {
    const mine = ++placing;
    if (!open) { dropGate(); return; }
    for (let i = 0; i < 40 && mine === placing; i++) {
      const h = homesteadState();
      if (h && h.data.spots.gate && h.world === getWorld()) { if (!gate || gate.world !== h.world) { dropGate(); placeGate(h); } return; }
      await new Promise(r => setTimeout(r, 250));
    }
  }
  // a tap on the gate (asked before the duel's own taker there: the portal is what the gate is now)
  onGroundTap((x, z) => {
    if (!gate || getWorld() !== gate.world || !may()) return false;
    if (Math.abs(z - gate.z) > GATE.side || x > gate.x + GATE.near || x < gate.x - GATE.tall) return false;
    go();
    return true;
  }, { first: true });

  Network.on('onPlaza', d => {
    if (!d) return;
    if (d.op === 'state') { open = !!d.open; syncGate(); if (Settings.get('noChallenges')) Network.send(MSG.PLAZA, { op: 'quiet', on: true }); } // (the server forgets it with the room)
    else if (d.op === 'no') { coverDown(); going = false; if (d.code) UI.toast(t(d.code)); }
    else if (d.op === 'home') coverUp(t('plaza.goingHome'), 12000, t('plaza.placeHome'));
  });
  // before the world of a room is built: Sở Thú's props (lamps, tanks, the stage) are in the zoo's chunk, so its map is not read without it (multiplayer.js)
  Hooks.define('join.prepare', data => (data && data.meta && data.meta.plaza ? loadZoo() : null));
  // into a room: Sở Thú (its map says so) → the rest takes over once the world stands; anywhere else → it lets go
  Network.on('onJoined', data => {
    const here = !!(data && data.meta && data.meta.plaza);
    mapMeta = here ? data.meta : null; mapBtn.setVisible(here);
    if (mapMod) mapMod.reset();
    if (!here) {
      if (zoo) zoo.leave();
      Network.whenJoined(() => setTimeout(() => { coverDown(); syncGate(); }, 250)); // (after multiplayer.js has built the home)
      return;
    }
    dropGate();
    loadZoo().then(m => { zoo = m; Network.whenJoined(() => { m.enter(data); coverDown(); }); }) // (after multiplayer.js has built the world)
      .catch(e => { console.error(e); coverDown(); UI.toast(t('plaza.noLoad')); Network.send(MSG.PLAZA, { op: 'home' }); });
  });
  Network.on('onError', () => { if (going) { coverDown(); going = false; } });
  Settings.on(k => { if (k === 'noChallenges') Network.send(MSG.PLAZA, { op: 'quiet', on: !!Settings.get('noChallenges') }); });

  // what was picked up in Sở Thú: a tab of the bag while there is any (the finds of the profile)
  const finds = () => {
    const f = (Profile.state && Profile.state.finds) || {};
    return Object.entries(f).filter(([id, n]) => n > 0 && gameData.items[id]).sort((a, b) => b[1] - a[1]);
  };
  Bag.tab({
    id: 'plaza', icon: 'leaf', label: t('plaza.finds'), title: t('plaza.findsFull'), items: finds,
    describe: id => t('plaza.findOne', { name: (gameData.items[id] || {}).name || id }),
  });
  Profile.on(() => Bag.refresh());
}
