/**
 * Whose flags stand on this roof: the glue between the game and the pure view (ui/flags-view.js, UI v2). A small panel, a line a
 * friend ("Bi × 7", what their last one says); at my own home a way to have each down: beat them, or coins once it has stood long
 * enough (game-data homeFriends.flags). The view draws; this file asks the server (`flags`, `pull`), keeps "a pull is on its way",
 * makes each friend's face once and starts the challenge. Exports as before: openFlags, flagsChanged, closeFlags.
 */
import gameData from '@shared/game-data';
import { sideShell } from '../../ui/side-shell.js';
import { createFlagsView } from '../../ui/flags-view.js';
import { drawAvatar } from '../../ui/avatar.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatBig } from '../../ui/big-number.js';
import { Sound } from '../../audio/sound.js';
import { t, tn, shownName } from '../../i18n.js';
import { Profile } from '../profile-state.js';
import { send } from './state.js';
import { dressed } from './pieces.js';
import { challenge } from './challenge.js';
import { roofFlags } from './flags.js';

const F = gameData.homeFriends.flags;
const corner = () => [...document.querySelectorAll('[data-ui^="hud-btn-"]')].filter(b => b.offsetParent).pop() || document.body.firstElementChild;
let asked = false; // a pull is on its way (lifted by the server's answer: new data or a refusal)
let queued = 0;

const coinsNow = () => (Profile.state ? Profile.state.coins : 0);

/** A friend's face, drawn once (the view keeps the node; it is made again only when the friend's look changes). */
const faces = new Map();
function faceOf(f) {
  const key = String(f.who != null ? f.who : f.name), sig = JSON.stringify(f.look || null), kept = faces.get(key);
  if (kept && kept.sig === sig) return kept.node;
  const node = document.createElement('canvas');
  node.style.cssText = 'object-fit:cover;object-position:50% 0;image-rendering:pixelated'; // (the head, as the old face showed it)
  try { drawAvatar(node, dressed(f.look), 2); } catch (e) { console.error(e); }
  faces.set(key, { sig, node });
  return node;
}

/** The view's pixel icons (arena, trophy, coin), a fresh node each call, one text line tall. */
function icon(name) {
  const n = pixelIcon(name);
  if (!n) return null;
  n.style.width = '1.15em'; n.style.height = '1.15em';
  return n;
}

/** What the view is given: the roof's data as the game holds it, plus the coins and "a pull is on its way". */
function dataOf() {
  const d = roofFlags();
  if (!d || !d.n) return { n: 0, mine: !!(d && d.mine), by: [], coins: coinsNow(), pullPrice: F.pullPrice, pulling: asked };
  const by = d.by.map(f => ({
    name: shownName(f.name), face: faceOf(f), n: f.n, line: f.line, nemesis: !!f.nemesis,
    ...(d.mine ? { who: f.who, old: f.old, wait: f.wait } : {}),
  }));
  const seen = new Set(d.by.map(f => String(f.who != null ? f.who : f.name)));
  for (const k of [...faces.keys()]) if (!seen.has(k)) faces.delete(k);
  return { mine: !!d.mine, owner: d.owner, n: d.n, coins: coinsNow(), pullPrice: F.pullPrice, pulling: asked, by };
}
const oldTotal = () => { const d = roofFlags(); return d && d.mine ? d.by.reduce((n, f) => n + (f.old || 0), 0) : 0; };

function refresh() { if (host.isOpen) flags.update(dataOf()); }
function schedule() {
  if (queued || !host.isOpen) return;
  if (typeof requestAnimationFrame !== 'function') { refresh(); return; }
  queued = requestAnimationFrame(() => { queued = 0; refresh(); });
}

/** A pull goes to the server once: the buttons ignore taps until its answer lifts `asked`. */
function pull(msg, price) {
  if (asked || coinsNow() < price) return;
  asked = true;
  Sound.play('click');
  send(msg);
  refresh();
}

const flags = createFlagsView({
  t, tn, icon, formatBig,
  close: () => closeFlags(),
  beat: who => { host.close(); challenge(who); },
  pullOne: who => pull({ op: 'pull', who }, F.pullPrice),
  pullAll: n => { if (n >= 2 && n <= oldTotal()) pull({ op: 'pull', n }, n * F.pullPrice); },
});
const host = sideShell({
  view: flags,
  button: corner, // (a tap anywhere else outside closes it; the world stays under the finger)
  render: () => { asked = false; send({ op: 'flags' }); refresh(); },
});
Profile.on(schedule); // (coins move the dimmed price buttons live)

export function openFlags() { Sound.play('pop'); if (!host.isOpen) host.open(); }
/** The roof's flags changed, or a pull was refused. */
export function flagsChanged() { asked = false; refresh(); }
export function closeFlags() { host.close(); }
