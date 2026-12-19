/**
 * The 🎮 games card, two levels, built only from the games' definitions (this file never names a game). UI v2: this file is the
 * glue (state, rules, the games' sections, the overlay stack); ui/gamebooth-view.js draws the picker, the screen header and the
 * "Cách chơi" sheet, and hosts the game's own block (the `section()` node) as the body of a game's screen.
 *   - the picker (what 🎮, the booth and its host open): a grid of game tiles, each its pixel icon, name,
 *     one-line tagline and a status chip from the game's own rules ("Đang mở phòng · 3 người" + Tham gia,
 *     "Đang chơi", "Chỉ ban ngày", "Đêm nay 20:30"…); games with a lobby open or a round on first, the
 *     ones that cannot be played here now dimmed with the reason (games-card-rules.js tileOrder);
 *   - a game's screen (a tap on its tile): ← back, its icon and name, a round "?" and ✕ in the header, the
 *     game's own block under it (what you do: mounts, open / join…). Its "Cách chơi" steps live behind
 *     "?" in a sheet over the screen (✕, "Đã hiểu", Esc, a tap on its backdrop close it); it never comes up by itself.
 * The card opens straight on a game's screen when the player is in that game, or when asked for one
 * (Booth.open('race'), a lobby notice's "Tham gia"). Someone else's lobby never opens the card by itself;
 * it shows as a notice (ui/lobby-notice.js, with its Tham gia button) and the 🎮 dot.
 *
 * Each booth game's panel adds itself with `GamesCard.define({...})` (rules in games-card-rules.js, unit tested):
 *   id, order               → identity, the order of the tiles within one status tone
 *   name                    → lower-case name in the no-booth line ("Muốn tự mở trò (trốn tìm, đua thú)?")
 *   title, icon, tagline    → the tile and the screen header ('Trốn tìm', '🙈' = a pixel icon, one short line)
 *   status()                → { text, tone } the tile's chip (tones: games-card-rules.js TONE_RANK)
 *   howTo()                 → { steps: string[], foot? } "Cách chơi" behind "?"
 *   enabled()               → switched on (FEATURES)
 *   subscribe(fn)           → call fn when the game's state changes
 *   active()                → the game is not idle: the card refreshes 4 times a second
 *   joinable()              → an open lobby the player may join now (the 🎮 dot)
 *   key()                   → what decides the layout of the screen's block
 *   summary()               → one short line (the chip when a game gives no status())
 *   section(onLive, close)  → the screen's block (a `.gl-game` node): actions first, no rules text
 *   ownCard() / hidesCard() / closesCard() / barOn() → see games-card-rules.js
 * The player's own lobby card (waiting for the start) stays in the game's panel.

 */
import { dock } from '../ui2/panel.js';
import { HudBar } from './hud-registry.js';
import { createGameBoothView } from './gamebooth-view.js';
import { viewIcon } from './pack-icon.js';
import { Profile } from '../game/profile-state.js';
import { Booth } from '../game/booth.js';
import { Settings } from '../game/settings.js';
import { registerCloser, closeOthers } from './overlays.js';
import { cardView, tileOrder, landing, seenList } from './games-card-rules.js';
import { Network } from '../network.js';
import { t as tr, tn } from '../i18n.js';
import { setIcon } from './icons.js';

/** A node whose children are rebuilt when `key` changes; `live` runs on every refresh (the game's block lives in it). */
function section(node) {
  const s = { node, key: null, live: [] };
  s.show = (visible, key, build) => {
    node.hidden = !visible;
    if (!visible) { s.key = null; return; }
    if (key !== s.key) {
      s.key = key;
      s.live = [];
      node.replaceChildren(...build(fn => s.live.push(fn)));
    }
    for (const fn of s.live) fn();
  };
  return s;
}

const sections = [];
const on = (s, k) => !!(s[k] && s[k]());

// The booth games this room runs (ROOM_JOINED.games, the server's Game Registry): the zoo runs them
// all, a player's own world only those allowed there. null (an older server): all.
let roomGames = null;
/** A game is offered here: switched on and run by this room. */
const here = s => on(s, 'enabled') && (!roomGames || roomGames.has(s.id));
Network.on('onJoined', (d) => {
  roomGames = d && Array.isArray(d.games) ? new Set(d.games) : null;
  HudBar.refresh();
  render();
});

/* ── "Cách chơi" seen on this device ──────────────────────────── */
const SEEN_KEY = 'zoo.howToSeen';
let seen = (() => { try { return seenList(localStorage.getItem(SEEN_KEY)); } catch { return []; } })();
function markSeen(id) {
  if (seen.includes(id)) return;
  seen = [...seen, id];
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* private window: this session only */ }
}

/* ── State ────────────────────────────────────────────────────── */
let lobbyOpen = false;   // the card is open
let visible = false;     // ... and on screen (not hidden by a round, an own lobby card, offline)
let screenId = null;     // the game screen shown, null = the picker
let howId = null;        // the game whose "Cách chơi" sheet is up
let keyNav = false;      // the last view change came from the keyboard: move the focus with it
let viaKey = false;      // the last input was a key (a click by Enter / Space), not a pointer
window.addEventListener('keydown', () => { viaKey = true; }, true);
window.addEventListener('pointerdown', () => { viaKey = false; }, true);

const statusOf = s => (s.status ? s.status() : null) || { text: s.summary ? s.summary() : '', tone: on(s, 'joinable') ? 'join' : 'open' };
const tilesOf = live => live.map(s => ({ id: s.id, order: s.order, status: statusOf(s), s }));
const stepsOf = s => {
  const h = s && s.howTo ? s.howTo() : null;
  if (!h) return null;
  return Array.isArray(h) ? { steps: h } : (h.steps && h.steps.length ? h : null);
};

// One overlay at a time: the games card closes the Hub, shop… and the other way round
const closeCard = registerCloser(() => { if (lobbyOpen) { lobbyOpen = false; howId = null; render(); } }, () => lobbyOpen && visible);
/** Open the card on the game asked for (or the one the player is in), else on the picker. */
function openCard(asked) {
  screenId = landing({ tiles: tilesOf(sections.filter(here)), asked });
  howId = null;
  lobbyOpen = true;
  closeOthers(closeCard);
  render();
}
function showScreen(id, fromKey) {
  screenId = id;
  howId = null;
  keyNav = !!fromKey;
  render();
}
const anyEnabled = () => sections.some(here);
const barBtn = HudBar.define({ id: 'games', order: 60, icon: '🎮', label: tr('games.title'), visible: () => Profile.online && anyEnabled(), onClick: () => { if (lobbyOpen && visible) closeCard(); else openCard(null); } });
setIcon(barBtn.el, '🎮'); // (a phone has no room for it in the bar: the ⚙️ panel's footer carries it, ui/system-panel.js; never a button of its own mid-screen)
Booth.onOpen((game) => {
  if (!anyEnabled()) return;
  openCard(game || null);
});

/* ── "Cách chơi" sheet ────────────────────────────────────────── */
function openHow(id) {
  howId = id;
  markSeen(id);
  render();
}
function closeHow() {
  if (!howId) return;
  howId = null;
  render();
}

/*
 * The card is a side panel (ui2 dock): the view draws the header and the picker / the "Cách chơi" sheet; the node `host` is a game
 * screen's body (the game's block, rebuilt here when its key changes). `hideLobby` keeps the old block styling of the games' blocks.
 */
const view = createGameBoothView({
  t: tr, tn, icon: viewIcon,
  close: () => closeCard(),
  openGame: id => showScreen(id, viaKey),
  back: () => showScreen(null, viaKey),
  openHow,
  closeHow,
});
const held = dock(view);
const root = held.el;
root.classList.add('gamesPanel'); // (other screens' "hide while a panel is up" rules leave this one out: `:not(.gamesPanel)`)
root.hidden = true;
root.style.display = 'none';
document.body.append(root);
const host = document.createElement('div');
host.className = 'gb-host hideLobby';
const hostBody = section(host);

// Esc closes the sheet first, the card only on a second press (overlays.js skips a handled Esc)
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !howId || !visible) return;
  e.preventDefault();
  e.stopPropagation();
  closeHow();
}, true);

/** What the view is given. */
function dataOf(live, tiles, def) {
  if (def) {
    const how = howId === def.id ? stepsOf(def) : null;
    return {
      view: 'screen', tiles: [], hasBooth: Booth.here(), gameNames: '',
      screen: { id: def.id, icon: def.icon || '🎮', title: def.title || def.name, hasHowTo: !!stepsOf(def), body: host },
      how: how ? { title: tr('games.howTitle', { name: def.title || def.name }), steps: how.steps, foot: how.foot || '' } : null,
    };
  }
  return {
    view: 'picker', hasBooth: Booth.here(), gameNames: live.map(s => s.name || s.title || s.id).filter(Boolean).join(', '), screen: null, how: null,
    tiles: tiles.map(({ id, s, status }) => ({ id, icon: s.icon || '🎮', title: s.title || s.name || id, tagline: s.tagline || '', status })),
  };
}

/* ── Render ───────────────────────────────────────────────────── */
let shownView; // the view the card last showed (the focus follows a keyboard change)
function render() {
  // Only the games this room runs (a player's own world runs some of them)
  const live = sections.filter(here);
  const rule = cardView({ sections: live, lobbyOpen, online: Profile.online, invitesOn: Settings.get('gameInvites') !== 'off' });
  lobbyOpen = rule.lobbyOpen;
  // The 🎮 badge counts the games the player can join right now (an open lobby)
  barBtn.setBadge(rule.badge);
  barBtn.el.classList.toggle('on', rule.barOn);
  if (rule.visible !== visible) {
    visible = rule.visible;
    root.hidden = !visible;
    root.style.display = visible ? '' : 'none'; // (the dock's own display rule outranks the hidden attribute)
  }
  if (!visible) {
    howId = null;
    hostBody.show(false);
    shownView = undefined;
    return;
  }
  if (screenId && !live.some(s => s.id === screenId)) screenId = null;
  const def = screenId ? live.find(s => s.id === screenId) : null;
  const tiles = tileOrder(tilesOf(live));
  const close = () => { lobbyOpen = false; render(); };
  if (def) hostBody.show(true, `screen|${def.id}|${Booth.here()}|${Profile.guest}|${def.key ? def.key() : ''}`, onLive => [def.section(onLive, close)]);
  else hostBody.show(false);
  if (howId && !(def && def.id === howId && stepsOf(def))) howId = null; // (its game is gone, or has no steps now)
  view.update(dataOf(live, tiles, def));
  const viewId = def ? def.id : '';
  if (viewId !== shownView) {
    shownView = viewId;
    if (keyNav) { keyNav = false; view.focusFirst(); }
  }
}

// Countdowns in the blocks change between server messages (no section, no timer: the home-only start has no booth games)
let ticking = false;
function startTicking() {
  if (ticking) return;
  ticking = true;
  setInterval(() => {
    if (visible || sections.some(s => on(s, 'active'))) render();
  }, 250);
}

export const GamesCard = {
  define(def) {
    if (!def || !def.id) throw new Error('GamesCard.define: missing id');
    sections.push(def);
    startTicking();
    sections.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    if (def.subscribe) def.subscribe(render);
    return def;
  },
  /** Draw the card again now (a choice inside a block changed, e.g. a mount chip). */
  render,
  /** Open the card on a game's screen ('race'), or on the picker without one. */
  open(id) { if (anyEnabled()) openCard(id || null); },
};
