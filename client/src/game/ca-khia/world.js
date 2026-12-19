/**
 * Cà khịa in the world (downloaded by ./plugin.js the first time one is in Sở Thú, or bandaged at home): the fights acted out
 * (./show.js on game/brawl-fx and its fighters), the people round them (./crowd.js), the bandage look on every bandaged squad here (./bandage.js: in Sở Thú anyone's from the room's
 * marks, in a home its Linh Thú while the owner's bandage lasts (mine from op 'me', a visited owner's from op 'home'); a poof when it comes off), the titles under the names (./titles.js), the
 * "Giúp {tên}" buttons by a fight still open to helpers, the walk of a "Trả đũa". One frame hook, after the game's poses.
 *   start(where) · reset(where) · heard(what, data) · revenge(agent, go)
 */
import * as THREE from 'three';
import { MSG } from '@shared/protocol';
import gameData from '@shared/game-data';
import { Network } from '../../network.js';
import { Multiplayer } from '../../multiplayer.js';
import { onFrame } from '../frame-hooks.js';
import { getWorld, getEngine } from '../state.js';
import { app, Player } from '../player.js';
import { AutoWalk } from '../auto-walk.js';
import { Settings } from '../settings.js';
import { warmFx } from '../fx.js';
import { screenShake } from '../screen-shake.js';
import { UI } from '../../ui/hud.js';
import { Sound } from '../../audio/sound.js';
import { button } from '../../ui2/button.js';
import { el } from '../../ui2/dom.js';
import { listen } from '../../ui2/live.js';
import { t, shownName } from '../../i18n.js';
import { worldNow } from '../server-clock.js';
import { HELP_SHOW_M, homeBandOf } from './rules.js';
import { createShow } from './show.js';
import { createBandages } from './bandage.js';
import { createTitles } from './titles.js';
import { createCrowd } from './crowd.js';
import { warmSkillFx, ELEMENTS } from '../skill-fx/index.js';
import { preloadVfx } from '../skill-fx/vfx-play.js';
import { S } from './state.js';
import './sounds.js';

const LOOK_MS = 500, REVENGE_MS = 12000, REVENGE_M = 6;
let where = null, show = null, bands = null, titles = null, crowd = null, builtFor = null, stop = null, nextLook = 0, time = 0;
let banded = [], owners = new Map(); // the bandaged beasts now; owner key → { band, beasts } (to poof them when it ends)
let pending = null; // a "Trả đũa" walk: { agent, go, until }

const modelOf = agent => (agent === Multiplayer.localAgentId ? app.player : ((Multiplayer.remoteAgents.get(agent) || {}).model || null));
const me = () => Multiplayer.localAgentId;

/* ── The world's pieces (made again when the world changes) ── */
function build(w) {
  drop();
  builtFor = w;
  const quality = ['low', 'medium', 'high'].includes(Settings.get('quality')) ? Settings.get('quality') : 'medium';
  show = createShow({ root: w.dynamicRoot, quality, modelOf, me, onShake: k => screenShake.kick(k) });
  bands = createBandages(w.dynamicRoot);
  crowd = createCrowd({ modelOf, me });
  crowd.people(() => [Multiplayer.localAgentId, ...Multiplayer.remoteAgents.keys()]);
  if (where === 'zoo') {
    show.warm(); // (the words' pictures made now, off screen: not on the first blow)
    setTimeout(() => {
      if (builtFor !== w || getWorld() !== w) return;
      warmFx(); // (the new instanced pieces' shaders compiled before the first fight)
      if (quality !== 'low') preloadVfx().catch(() => {}); // (the code-named effects' films, loaded and baked ahead)
      warmSkillFx(ELEMENTS.map(element => ({ recipe: 'ring', element }))).catch(() => {}); // (the element bursts of the big blows, loaded and baked a slice at a time)
    }, 600);
  }
}
function drop() {
  if (show) { show.dispose(); show = null; }
  if (bands) { bands.dispose(); bands = null; }
  if (crowd) { crowd.clear(); crowd = null; }
  if (titles) titles.clear();
  banded = []; owners.clear(); builtFor = null;
  hideHelp();
}

/* ── The "Giúp" buttons by a fight open to helpers ───────── */
let help = null; // { root, btns: [b0, b1], id }
function helpBox() {
  if (help) return help;
  const root = el('div', 'kh-help');
  root.hidden = true;
  const mk = side => button({ kind: 'secondary', label: '-', className: 'kh-help-btn', onClick: () => askHelp(side) });
  const btns = [mk(0), mk(1)];
  root.append(btns[0].el, btns[1].el);
  root.addEventListener('pointerdown', e => e.stopPropagation()); // (a tap on it is not a walk)
  listen(root);
  document.body.append(root);
  help = { root, btns, id: null, tf: '' };
  return help;
}
function askHelp(side) {
  const f = help && S.fights.get(help.id);
  if (!f) return;
  f.helped = true;
  Sound.play('click');
  Network.send(MSG.KHIA, { op: 'help', id: f.id, side });
  hideHelp();
}
function hideHelp() { if (help && !help.root.hidden) { help.root.hidden = true; help.id = null; } }
function helpFrame(now) {
  const m = app.player, eng = getEngine();
  if (where !== 'zoo' || !m || !eng || (S.me && S.me.band > now)) { hideHelp(); return; }
  const p = m.g.position, mine = me();
  let best = null, bd = HELP_SHOW_M;
  for (const f of S.fights.values()) {
    if (f.over || f.helped || now >= f.lockAt - 300 || f.sides.some(s => s.a === mine) || f.helpers.some(h => h.includes(mine))) continue;
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (d < bd) { bd = d; best = f; }
  }
  if (!best) { hideHelp(); return; }
  const h = helpBox();
  if (h.id !== best.id) {
    h.id = best.id;
    best.sides.forEach((s, i) => h.btns[i].update({ kind: 'secondary', label: t('khia.help', { name: shownName(s.name || '') }), className: `kh-help-btn kh-side-${i}`, onClick: () => askHelp(i) }));
  }
  const at = eng.camera ? screenOf(best.x, 2.8, best.z, eng.camera) : null;
  if (!at) { hideHelp(); return; }
  const tf = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
  if (h.tf !== tf) { h.tf = tf; h.root.style.transform = tf; }
  if (h.root.hidden) h.root.hidden = false;
}
const _v = new THREE.Vector3();
/** A point of the world on the screen (CSS px), or null behind the camera. */
function screenOf(x, y, z, camera) {
  _v.set(x, y, z).project(camera);
  if (_v.z > 1 || _v.z < -1) return null;
  return { x: (_v.x + 1) / 2 * window.innerWidth, y: (1 - _v.y) / 2 * window.innerHeight };
}

/* ── Who wears a bandage here ───────────────────────────── */
function look(now) {
  const list = [], next = new Map(), w = getWorld();
  if (where === 'zoo') {
    for (const [agent, mk] of S.marks) {
      const m = modelOf(agent), squad = (m && m._plazaSquad) || [];
      next.set(`a:${agent}`, { band: mk.band || 0, beasts: squad, mine: agent === me() });
      if (mk.band > now) for (const a of squad) if (!show || !show.busy(a)) list.push(a);
    }
  } else {
    const hb = homeBandOf(where, S.me, S.home, now); // a home: its Linh Thú (the yard, the pen) wear the owner's bandage
    if (hb) {
      const beasts = w ? (w.animals || []).filter(a => a.isSpirit && a.g) : [];
      next.set(hb.key, { band: hb.band, beasts, mine: hb.mine });
      if (hb.on) list.push(...beasts);
    }
  }
  // a bandage that came off since: a poof on each of its beasts
  for (const [key, was] of owners) {
    const is = next.get(key);
    if (was.band > now - 5000 && was.band <= now && (!is || is.band <= now) && was.on) {
      for (const a of was.beasts) if (a && a.g && a.g.parent) { bands.poof(a); Sound.at('khia_unwrap', a.g.position.x, a.g.position.z); }
      if (was.mine) UI.toast(t('khia.bandageEnd'));
    }
  }
  for (const v of next.values()) v.on = v.band > now;
  owners = next;
  banded = list;
}

/* ── One frame ─────────────────────────────────────────── */
function frame(dt) {
  const w = getWorld();
  if (!w || !where) return;
  if (builtFor !== w) build(w);
  time += Math.min(0.1, dt);
  const now = worldNow();
  if (performance.now() >= nextLook) { nextLook = performance.now() + LOOK_MS; look(now); }
  if (show) show.frame(dt);
  if (show && crowd && where === 'zoo') crowd.frame(dt, show.runs(), now);
  if (bands) bands.update(banded, dt, time);
  const eng = getEngine();
  if (where === 'zoo' && eng && eng.camera) {
    if (!titles) titles = createTitles();
    const list = [];
    for (const [agent, mk] of S.marks) if (mk.title) { const m = modelOf(agent); if (m) list.push({ model: m, title: mk.title, me: m === app.player }); }
    titles.frame(list, eng.camera);
  }
  helpFrame(now);
  if (pending) revengeStep();
}

/* ── Trả đũa: walk to them, then pick on them ──────────── */
function revengeStep() {
  const m = modelOf(pending.agent), p = app.player;
  if (!m || !p || performance.now() > pending.until) { pending = null; return; }
  if (Math.hypot(m.g.position.x - p.g.position.x, m.g.position.z - p.g.position.z) <= REVENGE_M) { const go = pending.go; pending = null; AutoWalk.cancel(); go(); }
}
export function revenge(agent, go) {
  const m = modelOf(agent), p = app.player;
  if (!m || !p) { UI.toast(t('server-khia.gone')); return; }
  const d = Math.hypot(m.g.position.x - p.g.position.x, m.g.position.z - p.g.position.z);
  if (d <= REVENGE_M) { go(); return; }
  const plan = AutoWalk.pick(m.g.position.x, m.g.position.z);
  if (plan.error) { UI.toast(plan.error); return; }
  if (p.busy || p.state === 'sit') Player.endBusyOf(p);
  AutoWalk.go({ quiet: true });
  pending = { agent, go, until: performance.now() + REVENGE_MS };
}

/* ── From ./plugin.js ──────────────────────────────────── */
export function start(w) {
  where = w;
  if (!stop) stop = onFrame('khia', frame);
}
export function reset(w) {
  where = w; pending = null;
  if (show) show.release();
  if (titles) titles.clear();
  if (crowd) crowd.clear();
  hideHelp();
  nextLook = 0;
}
export function heard(what, d) {
  if (!show && getWorld()) build(getWorld());
  if (!show) return;
  if (what === 'start') show.add(d);
  else if (what === 'join') show.join(d.f, d.side);
  else if (what === 'lock') show.lock(d);
  else if (what === 'marks' || what === 'me') nextLook = 0;
}
/** (dev / tests) what is on now. */
export const stats = () => ({ where, banded: banded.length, show: show ? show.stats() : null, khia: gameData.caKhia ? 1 : 0 });
