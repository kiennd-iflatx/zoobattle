/**
 * Bản đồ săn (docs/nana/luat-choi.md "Bản đồ săn"): one tall page that scrolls upward, region after region (game-data duelMap.regions),
 * each a painting (client/public/duel/map/<bg>, handed to the view only for the regions near the screen; none yet: a tint ground)
 * with its homes as pins on it, its boss and its chests; the player's own little figure stands at the next home and walks on after
 * a win. UI v2: the screen is drawn by the pure view (ui/huntmap-view.js); this file is the glue: it keeps what the player did on it
 * (the home picked, the card, a chest's pop, a win to walk), builds the view's data from MapState (map-entry.js), makes the
 * pictures and turns the view's callbacks into the old actions. The server: server/src/duel/map-play.js.
 */
import './map.css';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { mapNodes, playable, chestsOf, starCount } from '@shared/duel/map';
import { Network } from '../../network.js';
import { mapUrl } from './art.js';
import { Registry } from '../../engine/registry.js';
import { drawAvatar } from '../../ui/avatar.js';
import { registerCloser, closeOthers } from '../../ui/overlays.js';
import { UI } from '../../ui/hud.js';
import { formatGain } from '../../ui/big-number.js';
import { Profile } from '../profile-state.js';
import { app } from '../player.js';
import { dressLook, outfitOf } from '../wear.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { createHuntMapView } from '../../ui/huntmap-view.js';
import { picture } from './pics.js';
import { loadGame, loadHunt } from './parts.js';
import { coverUp } from './cover.js';
import { mountScreen } from './screen-shell.js';
import { quickFlags } from './quick-flags.js';
import { MapState, onMap, beastName, goalText, goalTip, mapIcon } from './map-entry.js';

const M = () => gameData.duelMap;
const SLOW_MS = 9000, BEAT_MS = 30, OPENING_MS = 3000, WON_MS = 350;
let S = null; // while open: { view, shell, over, focus, told, selected, card, going, look, pop, won, figure, host, painted, revealed, waiting, beat, stop, ... }

/** The view's icons: the game's painted scroll for the map, else the pack's or the pixel icon. */
const icon = name => (name === 'map' ? mapIcon() : viewIcon(name));
/** A beast's picture for a pin, a card, a prize: fetched when it comes near (a long list on a weak phone). */
const pictureOf = id => { const img = picture(id, 'hm-img'); img.loading = 'lazy'; return img; };
const land = () => !!(window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
const desk = () => document.body.classList.contains('scr-desk');

/** A region's spots: its painting's own, else the shared path (mirrored every other region). */
function spotsOf(r) {
  const R = M().regions[r], own = R.spots && R.chestAt, P = M().path, flip = ([x, y]) => [own || r % 2 === 0 ? x : 100 - x, y];
  return { spots: (own ? R.spots : P.spots).map(flip), chests: (own ? R.chestAt : P.chestAt).map(flip) };
}
const marksOf = () => MapState.marks || {};
const mOf = id => marksOf()[id] || 0;
/** The marks as shared/duel/map.ts takes them. */
const wrapped = () => Object.fromEntries(Object.entries(marksOf()).map(([id, m]) => [id, { m, row: MapState.rows[id] || 0 }]));
const nodeById = id => mapNodes(gameData).find(x => x.id === id) || null;
/** The node "Đi săn!" plays: the next one, else the first with stars left. */
function nextNode() {
  const all = mapNodes(gameData);
  return (MapState.next && all.find(x => x.id === MapState.next.node)) || all.find(x => starCount(mOf(x.id)) < 3) || all[all.length - 1];
}
/** The region the player is in (the board opens at it). */
const focusAt = () => {
  if (S.focus) { const n = S.focus.node ? nodeById(S.focus.node) : null; return n ? n.region : S.focus.region || 0; }
  return MapState.marks ? nextNode().region : (MapState.next && MapState.next.region) || 0;
};

/** The player's own figure, a little canvas. */
function figure() {
  const c = Registry.characters.get(app.character) || [...Registry.characters.values()][0], p = Profile.state, cv = document.createElement('canvas');
  try { drawAvatar(cv, dressLook(c.look, outfitOf(p && p.equipped), p && p.hair && p.hair.worn), 2); } catch (e) { console.error(e); }
  return cv;
}
/** The face of the home's host on a wide screen's side panel. */
function hostFace(node) {
  if (S.host && S.host.id === node.id) return S.host.node;
  const list = Object.values(gameData.duel.homes.list), who = Registry.characters.get(list[node.n % list.length].character) || [...Registry.characters.values()][0], cv = document.createElement('canvas');
  try { drawAvatar(cv, who.look, 3); } catch (e) { console.error(e); }
  S.host = { id: node.id, node: cv };
  return cv;
}

/* ── What the view draws ────────────────────────────────── */
function nodeData(node, marks) {
  const m = mOf(node.id), open = playable(gameData, marks, node);
  return {
    id: node.id, i: node.i, boss: node.boss, target: node.target, targetName: beastName(node.target), m, open, row: MapState.rows[node.id] || 0,
    state: m & 1 ? 'done' : open ? 'now' : 'locked',
    goals: ['win', ...node.goals].map((g, k) => ({ kind: g, text: goalText(g, node), tip: goalTip(g), got: !!((m >> k) & 1) })),
  };
}
function dataOf() {
  const R = M().regions, all = mapNodes(gameData), told = !!MapState.marks, marks = wrapped();
  const regions = R.map((rg, r) => {
    const nodes = all.filter(x => x.region === r), c = chestsOf(gameData, marks, MapState.chests, r), done = nodes.every(x => mOf(x.id) & 1), here = playable(gameData, marks, nodes[0]) && !done;
    const { spots, chests } = spotsOf(r), shown = told && S.revealed.has(r);
    return {
      id: rg.id, tint: rg.tint, bg: rg.bg && S.painted.has(r) ? mapUrl(rg.bg) : '', bgThumb: rg.bg ? mapUrl(rg.bg.replace(/\.webp$/, '-thumb.webp')) : '',
      stars: c.stars, of: c.of, state: done ? 'done' : here ? 'here' : 'locked', spots, chestAt: chests,
      nodes: shown ? nodes.map(n => nodeData(n, marks)) : [], chests: shown ? c.chests : [],
    };
  });
  const have = all.reduce((s, x) => s + starCount(mOf(x.id)), 0);
  const hints = MapState.hints.slice(0, M().hints).map(h => {
    const n = nodeById(h.node);
    return { comboId: h.combo, beastName: beastName(h.beast), node: h.node, regionId: n ? R[n.region].id : '', n: n ? n.i + 1 : 0, boss: !!(n && n.boss) };
  });
  const sel = S.selected ? nodeById(S.selected) : told ? nextNode() : null;
  return {
    told, regions, totalStars: { have, of: all.length * 3 }, next: MapState.next, hints, have: MapState.have, figure: S.figure,
    hostFace: sel ? hostFace(sel) : null, selected: S.selected, card: S.card, pending: S.going, look: S.look, pop: S.pop, won: S.won,
  };
}
function feed() {
  if (!S) return;
  S.view.update(dataOf());
}

/** The painting of the regions round the focus are handed over first. */
function paintFocus() {
  const f = focusAt();
  M().regions.forEach((_, r) => { if (Math.abs(r - f) <= 1) S.painted.add(r); });
}
/** Every region's homes, the ones round the focus now, the rest two a beat (121 homes at once cost a weak phone 400 ms before the first frame). */
function revealAll() {
  const f = focusAt(), order = M().regions.map((_, r) => r).sort((a, b) => Math.abs(a - f) - Math.abs(b - f));
  const near = order.filter(r => Math.abs(r - f) <= 1), rest = order.slice(near.length);
  clearTimeout(S.beat);
  S.beat = 0;
  paintFocus();
  near.forEach(r => S.revealed.add(r));
  feed();
  const step = () => {
    if (!S) return;
    S.beat = 0;
    for (let k = 0; k < 2 && rest.length; k++) S.revealed.add(rest.shift());
    feed();
    if (rest.length) S.beat = setTimeout(step, BEAT_MS);
  };
  if (rest.length) S.beat = setTimeout(step, BEAT_MS);
}
/** The paintings of the regions near the middle of the view are handed over (the others stay a tint). */
function paintNear() {
  if (!S) return;
  S.frame = 0;
  const sc = S.scroll;
  if (!sc || !sc.scrollHeight) return;
  const N = M().regions.length, H = sc.scrollHeight / N, mid = Math.max(0, Math.min(N - 1, N - 1 - Math.floor((sc.scrollTop + sc.clientHeight / 2) / H)));
  let more = false;
  for (let r = Math.max(0, mid - 1); r <= Math.min(N - 1, mid + 1); r++) if (!S.painted.has(r)) { S.painted.add(r); more = true; }
  if (more) feed();
}

/** The server's answer is in (or the first one the map has): the board, the figure at the next home (after a win: from the one before, walking). */
function told() {
  clearTimeout(S.waiting);
  S.told = true;
  const last = S.last; S.last = null; MapState.last = null;
  revealAll();
  const next = nextNode(), from = last && last.node !== next.id && last.m & 1 && !(last.was & 1) ? last.node : null;
  if (from) {
    S.wonTimer = setTimeout(() => { if (!S) return; S.won = { from, stars: last.stars || [] }; feed(); }, WON_MS);
    S.popTimer = setTimeout(() => { if (S) Sound.play('pop'); }, 900);
  }
  if (S.focus && S.focus.node) { const n = nodeById(S.focus.node); S.focus = null; if (n) { S.selected = n.id; S.card = n.id; feed(); } } // (the quest line's "hunt it": its home's card is open)
  else if (S.focus) { const R = M().regions[S.focus.region]; if (R) S.look = `${R.id}#${S.focus.k + 1}`; S.focus = null; feed(); }
}
/** Something of the map changed (an answer, a win, a chest, a set). */
function changed() {
  if (!S) return;
  if (MapState.marks && !S.told) told(); else feed();
}

/* ── The view's callbacks ───────────────────────────────── */
/** A node's card (the foot's, or the wide screen's side panel). */
function pick(id) {
  if (!S || !nodeById(id)) return;
  Sound.play('click');
  S.selected = id; S.card = id;
  feed();
}
function closeCard() {
  if (!S || !S.card) return;
  S.card = null;
  feed();
}
/** A region's name tab or journey row tapped: its next home, else its boss; the wide screen also shows it in the side panel. */
function toRegion(r) {
  if (!S) return;
  Sound.play('click');
  const all = mapNodes(gameData), n = all.find(x => x.region === r && !(mOf(x.id) & 1)) || all.find(x => x.region === r && x.boss);
  if (!n || !MapState.marks) return;
  S.view.show(n.id);
  if (desk()) { S.selected = n.id; S.card = n.id; feed(); }
}
/** A chest: opened when its stars are there; else what it needs is told. */
function openChest(id) {
  if (!S) return;
  const R = M().regions, r = R.findIndex(x => id.startsWith(x.id + '#'));
  if (r < 0) return;
  const c = chestsOf(gameData, wrapped(), MapState.chests, r).chests.find(x => x.id === id);
  if (!c) return;
  if (c.got) { UI.toast(t('duelmap.chestGot')); return; }
  if (!c.open) { UI.toast(t('duelmap.chestNeed', { n: c.need })); return; }
  if (S.opening === id) return; // (the answer is on its way: one ask only)
  Sound.play('click');
  S.opening = id;
  clearTimeout(S.openingTimer);
  S.openingTimer = setTimeout(() => { if (S) S.opening = null; }, OPENING_MS);
  Network.send(MSG.DUEL, { op: 'chest', id });
}
function gotChest(d) {
  if (!S) return;
  S.opening = null;
  S.pop = { coins: formatGain(d.coins), xp: d.xp, beast: d.beast ? { id: d.beast.beast, name: beastName(d.beast.beast) } : null };
  Sound.play('chest');
  feed();
}

async function play(id) {
  const node = nodeById(id);
  if (!S || S.going || !node) return;
  S.going = true;
  feed();
  Sound.play('click');
  const uncover = coverUp(); // (VS at once, the foe's face to come; it stays until the match's own VS lifts)
  try {
    const game = await loadGame();
    if (!S) { uncover(); return; } // closed meanwhile: lift the VS cover too
    closeMap();
    loadHunt().then(h => h.closeHunt()).catch(() => {});
    game.openDuel({ map: node.id, ...quickFlags(false) });
  } catch (e) { console.error(e); uncover(); if (S) { S.going = false; feed(); } UI.toast(t('duel.noLoad')); }
}
/** The free hunt: three homes, as before (hunt.js), under this. */
function freeHunt() {
  Sound.play('click');
  const over = isOver();
  closeMap();
  loadHunt().then(h => h.openHunt(over)).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
}

/* ── Open, close ────────────────────────────────────────── */
/** @param {boolean} [over] over the end of a match (index.js), or over the hunt's screen (its strip)
 *  @param {{ region: number, k: number } | { node: string }} [focus] a chest to scroll to (the chip under the hunt button), or a home whose card opens (the quest line) */
export function openMap(over = false, focus = null) {
  if (S || !Profile.online) return;
  if (!over) closeOthers(closer);
  const view = createHuntMapView({
    t, tn, icon, pictureOf,
    close: () => closeMap(),
    pickNode: pick,
    closeCard,
    fight: play,
    hunt: () => pick(nextNode().id),
    freeHunt,
    openChest,
    hintTap: id => { if (S) { S.view.show(id); pick(id); } },
    regionTap: toRegion,
    popClose: () => { if (S && S.pop) { S.pop = null; feed(); } },
  });
  const shell = mountScreen(view, over ? ['dm', 'over'] : ['dm']);
  S = {
    view, shell, over, focus, told: false, selected: null, card: null, going: false, look: null, pop: null, won: null, opening: null, last: MapState.last, // (a win not shown on the map yet: the figure walks on from it)
    figure: figure(), host: null, painted: new Set(), revealed: new Set(), scroll: shell.root.querySelector('[data-act="board"]'), frame: 0,
    waiting: 0, beat: 0, wonTimer: 0, popTimer: 0, openingTimer: 0, stop: null,
  };
  S.stop = onMap(changed);
  if (S.scroll) S.scroll.addEventListener('scroll', S.onScroll = () => { if (S && !S.frame && typeof requestAnimationFrame === 'function') S.frame = requestAnimationFrame(paintNear); }, { passive: true }); // (once a frame at most)
  Sound.play('pop');
  if (MapState.marks) told(); // (told before, by the warm-up or the last visit: drawn at once, the answer only corrects it)
  else {
    S.waiting = setTimeout(() => { closeMap(); UI.toast(t('duel.noAnswer')); }, SLOW_MS);
    paintFocus(); feed(); // (the bare regions, the player's own painted first; the homes come with the answer)
  }
  Network.send(MSG.DUEL, { op: 'map' });
}
export function closeMap() {
  if (!S) return;
  for (const k of ['waiting', 'beat', 'wonTimer', 'popTimer', 'openingTimer']) clearTimeout(S[k]);
  if (S.stop) S.stop();
  if (S.frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(S.frame);
  if (S.scroll && S.onScroll) S.scroll.removeEventListener('scroll', S.onScroll);
  const shell = S.shell;
  S = null;
  shell.destroy();
}
/** It lies over the end of a match (index.js closes it with the match). */
export const isOver = () => !!S && S.over;
export const closeHunt = closeMap; // (index.js treats whatever lies over a match's end alike)
const closer = registerCloser(() => { if (S && S.card && !land()) closeCard(); else if (S && !isOver()) closeMap(); }, () => !!S);
Network.on('onDuel', d => { if (S && d && d.op === 'chest') gotChest(d); });
Profile.on(p => { if (!p) { closeMap(); MapState.marks = null; } });
