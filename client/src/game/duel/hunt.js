/**
 * Đi săn: the screen where a home to hunt in is chosen. UI v2: the screen is drawn by the pure view (ui/hunt-view.js); this file is
 * the glue: it asks the server for the three homes (server/src/duel/hunt.js), makes the pictures (beast paintings, hosts' faces,
 * the map icon), feeds the view and turns its callbacks into the old actions. The game (./index.js) is downloaded when "Đánh" is
 * pressed. The hunting map's strip (the next target and its hints) is part of the view, fed from MapState (map-entry.js).
 */
import './hunt.css';
import gameData from '@shared/game-data';
import { loadGame, loadHome, loadDeck, loadHelp, loadInfo, loadMap } from './parts.js';
import { pictureOf, picture, nameOf } from './pics.js';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Registry } from '../../engine/registry.js';
import { drawAvatar } from '../../ui/avatar.js';
import { registerCloser, closeOthers } from '../../ui/overlays.js';
import { UI } from '../../ui/hud.js';
import { Profile } from '../profile-state.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { createHuntView } from '../../ui/hunt-view.js';
import { coverUp } from './cover.js';
import { mountScreen } from './screen-shell.js';
import { quickFlags } from './quick-flags.js';
import { MapState, onMap, nodeOf, beastName, mapIcon } from './map-entry.js';

const SLOW_MS = 9000;

let S = null; // while open: { view, shell, over, homes (data for the view), raw (the server's), deck, at, gift, lesson, pending, picOf, stop }
let waiting = 0;
const closing = []; // what else is to be put away with this screen

/** The view's icons: the game's painted scroll for the map, else the pack's or the pixel icon. */
const icon = name => (name === 'map' ? mapIcon() : viewIcon(name));

/** One of the package's small screens, over this one. */
async function over(load, show) {
  Sound.play('click');
  try { const m = await load(); if (S) show(m); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); }
}
/** A card shown big (the view's cards carry the server's own card as `orig`). */
const big = (c, list) => over(loadInfo, m => { m.openCard(S.shell.root, c.orig || c, list ? list.map(x => x.orig || x) : undefined); closing.push(m.closeCard); });

/** The hunting map, over this screen (it stays below; its "Săn tự do" comes back to it). */
function openMapFrom() {
  loadMap().then(m => m.openMap(true)).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
}

/** A card as the view draws it: the server's card, its picture, a trick's kind (trap / spell), its name for aria. */
function cardData(c) {
  const trick = c.kind === 'trick' ? (((gameData.duel.tricks[c.id] || {}).kind) === 'bait' ? 'spell' : 'trap') : undefined;
  return { ...c, picture: pictureOf(c, 'hu-img'), trick, name: nameOf(c.id), orig: c };
}
/** One home as the view draws it: the host's face on a canvas, the beast to win. */
function homeData(h) {
  const who = Registry.characters.get(h.character) || [...Registry.characters.values()][0], face = document.createElement('canvas');
  try { drawAvatar(face, who.look, 3); } catch (e) { console.error(e); }
  return { name: h.name, key: h.key, face, best: h.best ? cardData(h.best) : null, bestName: h.best ? nameOf(h.best.id) : '', orig: h };
}

/** The strip's data from what the map has told (map-entry.js). */
function stripData() {
  const next = MapState.next, R = gameData.duelMap.regions;
  let info, picNode = null, tint = '';
  if (next === undefined) info = undefined;
  else if (next === null) info = null;
  else {
    info = { regionId: R[next.region].id, done: next.done, of: next.of, bossName: beastName(next.boss) };
    tint = R[next.region].tint;
    if (!S.pic || S.pic.id !== next.target) S.pic = { id: next.target, node: picture(next.target, 'hu-img') };
    picNode = S.pic.node;
  }
  const hints = MapState.hints.slice(0, gameData.duelMap.hints).map(h => {
    const n = nodeOf(h.node);
    return { comboId: h.combo, beastName: beastName(h.beast), regionId: n ? R[n.region].id : '', n: n ? n.i + 1 : 0, boss: !!(n && n.boss) };
  });
  return { next: info, hints, tint, picture: picNode };
}
function feed() {
  if (!S) return;
  S.view.update({ homes: S.homes, deck: S.deck, at: S.at, gift: S.gift, lesson: S.lesson, pending: S.pending, map: stripData() });
}

/** The deck row: my deck, the tab it is. */
function drawDeck(d) {
  S.deck = d.deck.map(cardData);
  S.at = d.at;
}
function draw(d) {
  clearTimeout(waiting);
  if (S.homes) S.view.update({ homes: null, deck: S.deck, at: S.at, pending: false, map: stripData() }); // (the homes come again: the choice starts from the first)
  S.homes = d.homes.map(homeData);
  S.raw = d.homes;
  S.lesson = !!d.lesson; // (a first hunt: one home, its deck is dealt)
  S.gift = d.gift || null;
  drawDeck(d);
  S.pending = false;
  if (d.gift) loadHome().then(m => m.yard([d.gift])).catch(e => console.error(e)); // a newcomer's first: it lives in the yard from now
  feed();
}

/** Đánh: the match against the home chosen (the view says which). */
async function fight(at) {
  if (!S || S.pending || !S.raw || !S.raw[at]) return;
  S.pending = true;
  feed();
  const home = S.raw[at], uncover = coverUp({ character: home.character, name: home.key ? t(home.key) : home.name }); // (VS at once; it stays until the match's own VS lifts)
  try {
    const game = await loadGame();
    if (!S) { uncover(); return; } // closed meanwhile: lift the VS cover too
    closeHunt();
    game.openDuel({ home: at, ...quickFlags(true) });
  } catch (e) { console.error(e); uncover(); if (S) { S.pending = false; feed(); } UI.toast(t('duel.noLoad')); }
}

/** @param {boolean} [behind] over the end of a match (index.js): it stays there behind */
export function openHunt(behind = false) {
  if (S || !Profile.online) return;
  if (!behind) closeOthers(closer);
  const view = createHuntView({
    t, tn, icon,
    close: () => closeHunt(),
    help: () => over(loadHelp, m => { m.openHelp(S.shell.root); closing.push(m.closeHelp); }),
    choose: () => Sound.play('click'),
    bigCard: (c, list) => big(c, list),
    editDeck: () => over(loadDeck, m => { m.openDeck(S.shell.root); closing.push(m.closeDeck); }),
    openMap: openMapFrom,
    fight,
  });
  const shell = mountScreen(view, behind ? ['dh', 'over'] : ['dh'], () => { if (!S.shell.root.querySelector('.di')) closeHunt(); }); // (a card shown big by a long press, let go over it with a mouse: the click lands here)
  S = { view, shell, over: behind, homes: null, raw: null, deck: [], at: 0, gift: null, lesson: false, pending: false, pic: null, stop: null };
  S.stop = onMap(feed);
  closing.push(S.stop);
  feed();
  if (MapState.next === undefined) Network.send(MSG.DUEL, { op: 'map' }); // (not told yet: asked)
  Sound.play('pop');
  Network.send(MSG.DUEL, { op: 'homes' });
  waiting = setTimeout(() => { closeHunt(); UI.toast(t('duel.noAnswer')); }, SLOW_MS);
}
export function closeHunt() {
  if (!S) return;
  clearTimeout(waiting);
  for (const close of closing.splice(0)) close();
  const shell = S.shell;
  S = null;
  shell.destroy();
}
/** It lies over the end of a match (which closes it: index.js). */
export const isOver = () => !!S && S.over;
const closer = registerCloser(() => { if (!isOver()) closeHunt(); }, () => !!S);
Network.on('onDuel', d => { if (!S || !d) return; if (d.op === 'homes') draw(d); else if (d.op === 'decks') { drawDeck(d); feed(); } });
Profile.on(p => { if (!p) closeHunt(); });
