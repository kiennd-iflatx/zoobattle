/**
 * The Sở Thú map (downloaded the first time the 🗺 button is pressed; the button is ./plugin.js's): a top-down picture of the
 * walled piece drawn once on a canvas (ground of the zones, paths, water, pens, the stage), with the places on it (./map-spots.js reads
 * them from the room's layout): a tap walks there (AutoWalk) and the panel closes. While it is open the red dot of me follows, my
 * friends in the room follow as green dots with their names (a tap walks to them), the Thú Hoang's word sits under the stage, the
 * moment that is on pulses and each Cà khịa fight going on is a spot (hook khia.fights). The panel itself is ui/plazamap-view.js (pure view, UI v2): this file draws the picture and feeds it.
 */
import gameData from '@shared/game-data';
import { nextSlot } from '@shared/wild-beast';
import { zooMap } from '../map-model.js';
import { app, Player } from '../player.js';
import { AutoWalk } from '../auto-walk.js';
import { Social } from '../social.js';
import { Network } from '../../network.js';
import { MSG } from '@shared/protocol';
import { Multiplayer } from '../../multiplayer.js';
import * as Hooks from '../feature-hooks.js';
import { UI } from '../../ui/hud.js';
import { HudBar } from '../../ui/hud-registry.js';
import { createPlazaMapView } from '../../ui/plazamap-view.js';
import { sideShell } from '../../ui/side-shell.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { t, tn } from '../../i18n.js';
import { spotsOf, go, percentOf, wildWord } from './map-spots.js';

const PX = 4; // canvas pixels per cell
const WATER = new Set(['river', 'pond', 'aq_tank', 'ice_pool']);
const PATH = '#e2d3ac';
const TICK_MS = 500; // me, friends, the stage clock, the moment and the race marks: twice a second while open
let canvas = null, view = null, shell = null, timer = 0, spots = [], meta = null, drawnFor = null;
let friendModels = new Map(); // String(id) -> the friend's model (its position is read at the tap)
let armed = false; // a press began outside the card (closes when it ends)

const hex = n => '#' + (typeof n === 'string' ? n.replace('0x', '') : n.toString(16)).padStart(6, '0');
const cut = () => gameData.plaza.cut;
const at = (x, z) => percentOf(cut(), x, z);
const toast = e => UI.toast(e);

/** The picture, once per map: zone ground, paths, water, pens, the stage. */
function draw() {
  const [ex, ez, ew, eh] = gameData.plaza.cut;
  canvas.width = ew * PX; canvas.height = eh * PX;
  const g = canvas.getContext('2d');
  g.fillStyle = '#9cbf6a'; g.fillRect(0, 0, canvas.width, canvas.height);
  const cell = (gx, gz, w, h, color) => { g.fillStyle = color; g.fillRect((gx - ex) * PX, (gz - ez) * PX, w * PX, h * PX); };
  for (const z of gameData.zones) { g.globalAlpha = 0.55; for (const [x, y, w, h] of z.rects) cell(x, y, w, h, hex(z.ground)); }
  g.globalAlpha = 1;
  zooMap.paths.forEach((row, gz) => row.forEach((k, gx) => { if (k && gx >= ex && gz >= ez && gx < ex + ew && gz < ez + eh) cell(gx, gz, 1, 1, PATH); }));
  for (const o of zooMap.stamps) {
    if (WATER.has(o.tool)) cell(o.gx, o.gz, o.w, o.h, '#7fb8d9');
    else if (o.tool === 'pen_l') { cell(o.gx, o.gz, o.w, o.h, 'rgba(255,248,231,.35)'); g.strokeStyle = '#8f5d30'; g.lineWidth = 1.5; g.strokeRect((o.gx - ex) * PX + 0.75, (o.gz - ez) * PX + 0.75, o.w * PX - 1.5, o.h * PX - 1.5); }
    else if (o.tool === 'show_stage') { const m = Math.round(o.w * 0.62); cell(o.gx + (o.w - m) / 2, o.gz + (o.h - m) / 2, m, m, '#b98a54'); }
    else if (o.tool === 'bench_round' || o.tool === 'fountain') cell(o.gx, o.gz, o.w, o.h, '#8f5d30');
  }
  g.strokeStyle = '#4a3320'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, canvas.width - 3, canvas.height - 3);
}

/** The places of this map (from the room's layout), once per map: the view's rows are made from them at every feed. */
function fill() {
  spots = spotsOf({ objects: zooMap.stamps, meta }, gameData.zones);
}

/** Walk like a tap on the map of the game (off a seat first, then the route); returns the refusal, or nothing when it set off. */
function walkTo(x, z) {
  const me = app.player;
  if (!me) return 'no player';
  const r = AutoWalk.pick(x, z);
  if (r && r.error) return r.error;
  if (me.busy || me.state === 'sit') Player.endBusyOf(me);
  AutoWalk.pending.tapped = true;
  AutoWalk.go({ quiet: true });
  return null;
}

/** My friends in this room (matched by name: the room's player data carries no account id): one green dot + name each, tap walks there. */
function friendRows() {
  const rows = [];
  const models = new Map();
  for (const [id, r] of Multiplayer.remoteAgents) {
    const m = r.model, pos = m && m.g && m.g.position;
    if (!pos || !m.name || m.isBot || !Social.isFriendName(m.name)) continue;
    const key = String(id);
    models.set(key, m);
    rows.push({ id: key, name: m.name, ...at(pos.x, pos.z) });
  }
  friendModels = models;
  return rows;
}

/** The round that runs in this room (hook race.map of the Đua Thú plug-in; nothing without it): its rings with their order numbers (the
 *  next one of mine gold, the finish with the flag) and a dot per racer still running: everyone alike (a bot looks like anyone), me gold. */
function raceData() {
  const r = Hooks.call('race.map', null);
  if (!r || !r.rings) return null;
  const d = r.dots, racers = [];
  if (d) for (let i = 0; i < d.n; i++) racers.push({ ...at(d.x[i], d.z[i]), rank: d.rank[i], me: d.id[i] === r.me });
  return { rings: r.rings.map(q => ({ ...at(q.x, q.z), finish: !!q.finish })), next: r.next, racers };
}

/** The Cà khịa fights going on (hook khia.fights of that plug-in; none without it): a spot each, the turning star over the dust (khia.css), a tap walks there. */
const FIGHT = 'khia:';
function fightRows() {
  const list = Hooks.call('khia.fights', null) || [];
  return list.map(f => ({ id: FIGHT + f.id, icon: 'star', label: t('khia.mapFight'), ...at(f.x, f.z), sub: '', subOn: false }));
}

/** The moving parts and the places, as the view's data (the view writes only what changed). */
function data() {
  const word = gameData.wildBeast && gameData.wildBeast.open ? wildWord(nextSlot(Date.now(), gameData), Date.now()) : null;
  const stage = word ? { sub: t(word.key, word), subOn: word.key === 'plaza.map.wildOn' } : { sub: '', subOn: false };
  const p = app.player && app.player.g && app.player.g.position;
  const m = Hooks.call('moment.now', null);
  return {
    picture: canvas,
    spots: spots.map(s => ({ id: s.id, icon: s.icon || 'pin', label: s.key ? t(s.key) : s.text, ...at(s.x, s.z), ...(s.id === 'stage' ? stage : { sub: '', subOn: false }) }))
      .concat(fightRows()),
    you: p ? at(p.x, p.z) : null,
    friends: friendRows(),
    moment: m ? { label: t(`moment.name_${m.kind}`), ...at(m.x, m.z) } : null,
    race: raceData(),
  };
}

function feed() { if (view) view.update(data()); }
function tick() { if (shell && shell.isOpen) feed(); }
Hooks.on('race.map', tick); // (a round started or ended: the race marks change at once)

function hide() { if (shell) shell.close(); }
const goSpot = (id) => {
  if (String(id).startsWith(FIGHT)) { const f = (Hooks.call('khia.fights', null) || []).find(q => FIGHT + q.id === id); if (f) go({ to: { x: f.x + 2, z: f.z } }, walkTo, hide, toast); return; }
  const s = spots.find(q => q.id === id); if (s) go(s, walkTo, hide, toast);
};
const goFriend = (id) => { const m = friendModels.get(String(id)), q = m && m.g && m.g.position; if (q) go({ to: { x: q.x, z: q.z } }, walkTo, hide, toast); };
const goMoment = () => { const q = Hooks.call('moment.now', null); if (q) go({ to: { x: q.x, z: q.z } }, walkTo, hide, toast); };

/* A tap on the game outside the card closes the map and nothing else (the old dim backdrop took the tap): the press only arms, the close comes
   after the world has seen the tap end and found the map still open (overlays.js blocksWorld). The 🗺 button's own press toggles, it is not "outside". */
const mapButton = () => { const b = HudBar.get('zoomap'); return b && b.el; };
function onDown(e) {
  if (!shell || !shell.isOpen || shell.root.contains(e.target)) { armed = false; return; }
  const b = mapButton();
  armed = !(b && b.contains && b.contains(e.target));
}
function onUp() {
  if (!armed) return;
  armed = false;
  setTimeout(() => { if (shell && shell.isOpen) shell.close(); }, 0);
}

function build() {
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.imageRendering = 'pixelated'; // (the picture is 4 px a cell, scaled up crisp)
  view = createPlazaMapView({ t, tn, icon: (name) => viewIcon(name) || viewIcon('pin'), close: hide, goSpot, goFriend, goMoment });
  shell = sideShell({
    view, render: feed, outsideClose: false, button: mapButton,
    onOpen: () => {
      Network.send(MSG.FRIEND_LIST, {}); // fresh names of my friends (answered once; the list is also pushed on every change)
      timer = setInterval(tick, TICK_MS);
    },
    onClose: () => { clearInterval(timer); timer = 0; armed = false; },
  });
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', onUp, true);
}

/** Open (or, open already, close) the map of the room whose join meta is `joinMeta`. */
export function toggle(joinMeta) {
  if (shell && shell.isOpen) { shell.close(); return; }
  meta = joinMeta;
  if (!shell) build();
  if (drawnFor !== joinMeta) { draw(); fill(); drawnFor = joinMeta; }
  shell.open();
}

/** Leaving Sở Thú: the picture is of that map; drop it, close. */
export function reset() { hide(); drawnFor = null; }
