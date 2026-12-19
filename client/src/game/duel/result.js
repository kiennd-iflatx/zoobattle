/**
 * The end of every match is a flat screen over the table, not a scene: the result word, the two portraits (the winner hops, the loser
 * sobs, a draw shrugs), what the match paid, and under it what is left to do (a beast to pick: prize.js; a line of cheer after a loss).
 * The screen itself is the agent's pure view (ui/duelend-view.js for a win or a watched match, ui/duellose-view.js for a loss and a draw);
 * this file is its glue: it builds the data from the match (names, portraits, pay, the parts line), keeps the view's buttons in step with
 * the HUD's own end buttons (hud.end(), the rematch wait: they stay the one place the game says what the main button is) and sends the
 * view's taps to the same handlers as before (✕ and "Về nhà" = the HUD's ✕, the main button = the HUD's main button).
 * A hunt, a friend's or a stranger's match, a watched one and a draw all end here.
 */
import { dock } from '../../ui2/panel.js';
import { createDuelEndView } from '../../ui/duelend-view.js';
import { createDuelLoseView } from '../../ui/duellose-view.js';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatGain, formatBig } from '../../ui/big-number.js';
import { assetUrl } from '../../ui/asset-url.js';
import { Settings } from '../settings.js';
import { bigArt } from './art.js';
import { loadInfo } from './parts.js';
import gameData from '@shared/game-data';
import { beastCard } from '@shared/duel/cards';
import { snd } from './sounds.js';
import { t, tn } from '../../i18n.js';
import './result.css';

const HAND_MS = 240;
const calm = () => Settings.get('reduceMotion') || Settings.get('quality') === 'low' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The screen that is up on a match's root (keep-card.js asks for it), or null. */
const live = new WeakMap();
export const resultOf = root => live.get(root) || null;

/** One short line under the total: what it is made of (the server's parts: the end pay, the match jar, the highlights), only the parts paid. */
export function partsLine(parts, won) {
  if (!parts || !(parts.match > 0 || (parts.hl && parts.hl.length))) return '';
  const hl = (parts.hl || []).reduce((n, h) => n + h.coins, 0), out = [];
  if (parts.end > 0) out.push(t(won ? 'duel.partWin' : 'duel.partLose', { n: formatBig(parts.end) }));
  if (parts.match > 0) out.push(t('duel.partJar', { n: formatBig(parts.match) }));
  if (hl > 0) out.push(t('duel.partHl', { n: formatBig(hl) }));
  return out.join(' · ');
}

/** The painted backdrop (the wide picture, framed in the panel in both orientations): none on Low or with Save-Data, the gradient stays. `gone` is told when the picture could not be had. */
function backdrop(gone) {
  if (!bigArt()) return null;
  const p = el('picture', 'rs-art'), img = el('img');
  img.alt = ''; img.draggable = false; img.decoding = 'async'; img.src = assetUrl('duel/result-ngang.webp');
  img.onerror = gone;
  p.append(img);
  return p;
}

/** One of the two: its face (the plate's own picture, kept fresh when the real one lands: hud.pictured paints into `hud.vs`) and name. */
function who(hud, side) {
  const face = el('canvas', 'rs-face'), plate = hud.plates[side];
  hud.paintFace(face, plate.face);
  face.classList.toggle('snap', plate.face.classList.contains('snap'));
  hud.vs[side] = face;
  return { name: plate.name.textContent, face };
}

/**
 * Put the result screen up.
 * @param {{ won: boolean, draw?: boolean, coins: number, xp: number, parts?: object, pick?: boolean, sub?: string, why?: string, say?: string, watch?: boolean }} o `watch`: a match of two machines the viewer only watches (the word names the winner, the loser is neither sad nor cheered), `draw`: a tie (neutral word, nobody wins), `pick`: beasts to choose from follow (prize.js), `sub`: a line under the word (a loss, a draw), `why`: why it was lost (or why a win kept no beast), `say`: what the loser cries
 * @returns {{ set: (patch: object) => void, data: object, stage: string, onPick: Function | null, go: Function | null, free: () => void }} `set` merges into what the view shows; prize.js drives `stage` ('ask' | 'taking' | 'carried') and `data`
 */
export function board(show, o) {
  const { hud } = show, root = hud.root, win = !o.draw && (o.won || !!o.watch), room = show.endRoom || 0, coins = Number(o.coins) > 0 ? Number(o.coins) : 0, xp = Number(o.xp) > 0 ? Number(o.xp) : 0;
  hud.hideBars();
  // both hands go off the table (a hand left peeking at the bottom edge by a fight stays too: it lay under the panel's foot); the table stops being drawn only once they are gone
  show.peek = null; if (show.handShow) show.hands(false, null, HAND_MS); else if (show.layHands) show.layHands(HAND_MS);
  root.classList.add('ended', 'rs-on');
  const res = { win, dead: false, ended: false, stage: o.pick ? 'ask' : 'carried', onPick: null, go: null, data: null, set: null, free: null };
  const data = res.data = {
    word: win ? (o.watch ? t('duel.watchWins', { name: hud.plates[o.won ? 0 : 1].name.textContent }) : t('duel.win')) : t(o.draw ? 'duel.drawWord' : 'duel.lose'),
    me: who(hud, 0), foe: who(hud, 1),
    coins, coinsText: coins > 0 ? formatGain(coins) : '', xp, partsLine: coins > 0 ? partsLine(o.parts, o.won) : '',
    why: o.why || '', reducedMotion: calm(), backdrop: null,
    buttons: { main: { text: '', hidden: true, disabled: false }, homeText: '', visible: false },
  };
  if (win) Object.assign(data, { phase: res.stage === 'ask' ? 'ask' : 'carried', say: o.say || '', beasts: [], picked: null, got: null, carriedWord: null, keepsLine: false, signInNudge: { show: false }, watch: !!o.watch, mapStars: show.mapStars || null });
  else Object.assign(data, { kind: o.draw ? 'draw' : 'lose', sub: o.sub || '' });
  if (win && !o.draw) data.backdrop = backdrop(() => res.set({ backdrop: null }));

  const home = () => hud.shut.click(); // (✕ and "Về nhà": the match's own way out, which also gives the first beast when none was chosen)
  const main = () => hud.over.firstChild.click();
  const nudgeOff = () => res.set({ signInNudge: { show: false } });
  const common = { t, tn, icon: pixelIcon, onHome: home, onMain: main };
  const view = win ? createDuelEndView({ ...common, onPick: id => { if (res.onPick) res.onPick(id); }, onOpenBeast: id => openBeast(root, id, res), onSignIn: () => { nudgeOff(); if (res.go) res.go(); }, onSignInLater: nudgeOff }) : createDuelLoseView(common);
  const held = dock(view), host = el('div', `rs-host${win ? ' win' : ' lose'}${room ? ' fr' : ''}`);
  if (room) host.style.setProperty('--rs-room', `${room + 12}px`);
  host.append(held.el);
  root.append(host);

  const push = () => {
    if (res.dead) return;
    const d = res.data, phase = res.stage === 'carried' && res.ended ? 'done' : res.stage;
    view.update(win ? { ...d, phase, buttons: { ...d.buttons, visible: d.buttons.visible && res.stage === 'carried' } } : d);
  };
  res.set = patch => { Object.assign(res.data, patch); push(); };
  // the end buttons: hud.end() writes their words and shows them, index.js disables the main one while a rematch is asked
  const over = hud.over, first = over.firstChild, last = over.lastChild;
  const sync = () => {
    res.ended = !over.hidden;
    res.data.buttons = { main: { text: first.textContent, hidden: first.hidden || !first.textContent, disabled: first.disabled }, homeText: last.textContent, visible: res.ended };
    push();
  };
  const watcher = new MutationObserver(sync);
  watcher.observe(over, { attributes: true, childList: true, characterData: true, subtree: true });
  sync();
  snd(o.draw ? 'duel_tie' : o.won ? 'fanfare' : 'lose_funny');
  res.free = () => {
    if (res.dead) return;
    res.dead = true;
    watcher.disconnect();
    if (res.closeInfo) res.closeInfo();
    held.destroy(); view.destroy();
    host.remove();
    root.classList.remove('rs-on');
    clearTimeout(cover);
    show.stage.hold = false; show.result = null;
    live.delete(root);
  };
  const cover = setTimeout(() => { if (!res.dead) show.stage.hold = true; }, HAND_MS + 60); // (the 3D table is covered: it is not drawn any more)
  live.set(root, res);
  show.result = res;
  return res;
}

/** The chosen beast's detail card (the same one as the deck and the collection), over the win panel; the result's `free` puts it away. */
function openBeast(root, id, res) {
  loadInfo().then(m => {
    if (res.dead) return;
    m.openCard(root, beastCard(gameData, id) || { id, kind: 'beast' });
    res.closeInfo = m.closeCard;
  }).catch(e => console.error(e));
}

/** A match over with nothing to pick (lost, drawn, a friend's, a watched one, or a hunt won with no beast to keep): the screen, then the way out. @param {string} [again] what the main button says ('' = none) */
export async function settle(show, o, again) {
  board(show, o);
  await show.clock.wait(o.won || o.draw ? 500 : 1100);
  if (o.won && !o.draw) snd('cheer');
  show.hud.end(again);
}
