/**
 * Thú của tôi: one screen, three tabs. Sổ thú (dex.js knows which beasts there are) shows every beast there is, Sổ Bộ every combo.
 * Bộ bài: the decks a player lays (server/src/duel/deck.js keeps and checks them): on top the twelve places of the tab, under them
 * everything one owns. A tap takes a card or a place up, a second tap says where it goes; a long press shows a card big (so does
 * a tap on a trick still locked: how it is earned). Every change is sent a moment later; the tab open is the one hunted with.
 * Opened over the hunt's screen (hunt.js), or by itself from the bag (plugin.js).
 * The screen is the pure view ui/mybeasts-view.js (target 25); this file keeps what the game decides (the deck, the picks, the
 * saving, the answers of the server) and feeds the view one data object after every change.
 */
import './deck.css';
import { registerCloser, closeOthers } from '../../ui/overlays.js';
import { Profile } from '../profile-state.js';
import { dexRows, dexCard, dexOrder } from './dex.js';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { el } from '../../ui/dom.js';
import { dock } from '../../ui2/panel.js';
import { createMyBeastsView } from '../../ui/mybeasts-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import { UI } from '../../ui/hud.js';
import { nameOf, strengthOf, STONE, TRICK_ICON, picture, eggIcon } from './pics.js';
import { openCard, closeCard } from './info.js';
import { comboIcon, openCombo, closeCombo, deckCombos, allComboIds } from './combos.js';
import { MapState } from './map-entry.js';

const SAVE_MS = 350, ALL = 'all', TRICKS = 'tricks', SEEN = 'duel.seenCards';
const ELS = Object.keys(STONE);
/** The cards seen on this screen before (a device's own memory): a card not in it is new. Null: first time, nothing is new. */
const seenBefore = () => { try { const v = localStorage.getItem(SEEN); return v ? new Set(JSON.parse(v)) : null; } catch { return null; } };
/** The order of the grid of what one owns (the view orders it the same way): the browsing order of a card shown big. */
const sorted = (list, how, seen) => {
  const power = (a, b) => strengthOf(b) - strengthOf(a), fresh = c => (seen && !seen.has(c.id) ? 0 : 1);
  const by = { power, el: (a, b) => ELS.indexOf(a.el) - ELS.indexOf(b.el) || power(a, b), cost: (a, b) => a.eggs - b.eggs || power(a, b), new: (a, b) => fresh(a) - fresh(b) || power(a, b) }[how];
  return list.slice().sort((a, b) => (a.locked ? 1 : 0) - (b.locked ? 1 : 0) || by(a, b));
};
const send = msg => Network.send(MSG.DUEL, msg);

/** A beast of the server's answer with what the view writes under it: its name and its strength. */
const beastOf = c => ({ ...c, name: nameOf(c.id), strength: strengthOf(c) });
/** A trick: its kind (trap / spell), its pixel icon, how far its lock is. */
const trickOf = c => ({ ...c, name: nameOf(c.id), trick: (gameData.duel.tricks[c.id] || {}).kind, icon: TRICK_ICON[c.id], n: Math.min(c.n || 0, c.need || 0) });

/** The pictures and icons the view asks for. */
const icon = name => (name === 'egg' ? eggIcon() : viewIcon(name));
const pictureOfCard = c => (c.kind === 'trick' ? null : picture(c.id, 'mb-img', () => el('span', 'mb-letter', nameOf(c.id).charAt(0))));

let S = null; // the screen: { host, view, held, tab, d (the server's), own, tricks, cards: id → card, pick, filter, sort, dexFilter, dirty, timer, seen, from }

const deckOf = () => S.d.decks[S.d.at];
const kindOf = id => (S.cards.get(id).kind === 'trick' ? 'tricks' : 'beasts');

/* ── Saving ─────────────────────────────────────────────── */
function save() {
  clearTimeout(S.timer);
  S.dirty = true;
  S.timer = setTimeout(flush, SAVE_MS);
}
function flush() {
  if (!S || !S.dirty) return;
  clearTimeout(S.timer);
  S.dirty = false;
  send({ op: 'deck', at: S.d.at, deck: { beasts: deckOf().beasts, tricks: deckOf().tricks } });
}

/* ── Changing ───────────────────────────────────────────── */
/** `id` goes to place `i` of its kind; already in the deck, the two change places. */
function put(id, i) {
  const list = deckOf()[kindOf(id)], was = list.indexOf(id), card = S.cards.get(id), max = gameData.duel.deck.perElement;
  S.pick = null;
  if (was < 0 && card.kind === 'beast' && list.filter((x, k) => k !== i && S.cards.has(x) && S.cards.get(x).el === card.el).length >= max) { UI.toast(t('duel.deckElement', { n: max })); Sound.play('click'); render(); return; } // (at most duel.deck.perElement of one element)
  if (was !== i) {
    if (was >= 0) list[was] = list[i];
    list[i] = id;
    S.d.set[S.d.at] = true;
    save();
    Sound.play('success');
  } else Sound.play('click');
  render();
}
function tapPlace(kind, i) {
  const p = S.pick, id = deckOf()[kind][i];
  if (p && kindOf(p.id) === kind && p.id !== id) { put(p.id, id ? i : deckOf()[kind].length); return; } // (an empty place: the card goes after the last one, no hole)
  if (!id) { Sound.play('click'); return; } // (an empty place with nothing picked: nothing, as before)
  S.pick = p && p.id === id ? null : { id, i, kind };
  if (S.pick) S.filter = kind === TRICKS ? TRICKS : S.filter === TRICKS ? ALL : S.filter; // (what may go there is shown)
  Sound.play('click');
  render();
}
function tapOwn(id) {
  const p = S.pick, kind = kindOf(id);
  if (p && p.i !== undefined && p.kind === kind && p.id !== id) { put(id, p.i); return; }
  const list = deckOf()[kind], free = list.length < gameData.duel.deck[kind];
  if (free && !list.includes(id)) { put(id, list.length); return; }
  S.pick = p && p.id === id ? null : { id };
  Sound.play('click');
  render();
}
function tab(i) {
  if (i === S.d.at) return;
  flush();
  S.d.at = i; S.pick = null;
  send({ op: 'deck', at: i });
  Sound.play('click');
  render();
}
function auto() {
  clearTimeout(S.timer); S.dirty = false; S.pick = null;
  send({ op: 'deck', at: S.d.at, deck: null }); // (the answer brings the strongest)
  Sound.play('success');
}

/* ── What the view is told ──────────────────────────────── */
const cardOf = id => S.cards.get(id);
/** The cards on the places of the open deck, those the player still owns. */
const deckCards = () => { const deck = deckOf(); return deck.beasts.concat(deck.tricks).map(cardOf).filter(Boolean); };
/** What the grid of what one owns lists now, in the order it is shown. */
const gridNow = () => {
  const deck = deckOf(), used = new Set(deck.beasts.concat(deck.tricks)); // (a card in the open deck is not listed under it)
  return sorted((S.filter === TRICKS ? S.tricks : S.filter === ALL ? S.own : S.own.filter(c => c.el === S.filter)).filter(c => !used.has(c.id)), S.sort, S.seen);
};

function data() {
  const base = { tab: S.tab, sort: S.sort, filter: S.filter, dexFilter: S.dexFilter, seenBefore: S.seen, perElement: gameData.duel.deck.perElement, elementNames: Object.fromEntries(ELS.map(e => [e, gameData.spirits.elements[e].name])) };
  if (!S.d) return { ...base, at: 0, set: [true, true, true], decks: [], own: [], tricks: [], pick: null }; // (loading: the places are empty until the answer)
  const { d } = S, deck = deckOf(), beasts = deck.beasts.map(cardOf).filter(Boolean), p = S.pick;
  const out = { ...base, at: d.at, set: d.set, decks: d.decks, own: S.own, tricks: S.tricks, pick: p ? { id: p.id, kind: p.kind || kindOf(p.id), i: p.i } : null };
  const rows = dexRows(S.own), sets = MapState.sets, found = d.found || [], ids = allComboIds();
  out.tabCounts = { dex: [rows.filter(r => r.own).length, rows.length], book: [ids.filter(id => found.includes(id) || sets.includes(id)).length, ids.length] }; // (the numbers on the page tabs)
  if (S.tab === 'deck') {
    out.deckSum = beasts.reduce((n, c) => n + strengthOf(c), 0);
    out.elementCount = Object.fromEntries(ELS.map(e => [e, beasts.filter(c => c.el === e).length]));
    out.combosOfDeck = deckCombos(beasts, deck.tricks).map(x => x.id);
  } else if (S.tab === 'dex') out.dex = dexRows(S.own);
  else Object.assign(out, { combos: allComboIds(), found: d.found || [], sets: MapState.sets });
  return out;
}
function render() { if (S) S.view.update(data()); }

/* ── What the view asks ─────────────────────────────────── */
/** A card (or a dex tile) is held: shown big, browsed among the cards of the part it was held on. */
function look(card, held = false) {
  if (card.dex) { openCard(S.host, dexCard(card), dexOrder(dexRows(S.own), S.dexFilter), held); return; }
  openCard(S.host, card, S.from === 'place' ? deckCards() : gridNow(), held);
}
const asked = {
  close: () => closeDeck(),
  showTab: id => { if (S.tab !== id) { Sound.play('click'); S.tab = id; render(); } },
  selectDeck: i => { if (S.d) tab(i); },
  autoDeck: () => { if (S.d) auto(); },
  tapPlace: (kind, i) => { if (S.d) tapPlace(kind, i); },
  tapOwn: c => { if (!S.d) return; if (c.locked) openCard(S.host, c, gridNow()); else tapOwn(c.id); },
  cancelPick: () => { if (S.d && S.pick) { S.pick = null; Sound.play('click'); render(); } },
  longPress: (card, held, from) => { if (from) S.from = from; look(card, held === true); },
  setSort: key => { Sound.play('click'); S.sort = key; render(); },
  setFilter: f => { Sound.play('click'); S.filter = f; render(); },
  dexFilter: f => { Sound.play('click'); S.dexFilter = f; render(); },
  openCombo: id => {
    if (S.tab === 'book') { const sets = MapState.sets; openCombo(S.host, id, { found: (S.d.found || []).includes(id) || sets.includes(id) }); return; }
    const x = deckCombos(deckOf().beasts.map(cardOf).filter(Boolean), deckOf().tricks).find(c => c.id === id);
    openCombo(S.host, id, { have: x ? x.have : [] });
  },
};

/** @param {HTMLElement | null} parent the screen it covers (null: it is one by itself) @param {'deck' | 'dex' | 'book'} which the tab */
export function openDeck(parent, which = 'deck') {
  if (S && !S.host.isConnected) closeDeck(); // (the screen under it is gone)
  if (S || !Profile.online) return;
  if (!parent) closeOthers(closer);
  const host = el('section', `dk${parent ? '' : ' alone'}`);
  host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', t('duel.myBeasts'));
  // a tap on the dim area closes it (a long press let go with a mouse over the card shown big clicks the screen under it, not the card: it stays)
  host.addEventListener('click', e => { e.stopPropagation(); if (e.target === host && !host.querySelector('.di')) closeDeck(); });
  host.addEventListener('pointerdown', e => { const a = e.target.closest && e.target.closest('[data-act]'); if (S) S.from = a ? a.getAttribute('data-act') : ''; }, true); // (which part a long press is on: the places or the grid)
  const guard = name => (...a) => { if (S) asked[name](...a); };
  const view = createMyBeastsView({ t, tn, icon, picture: pictureOfCard, comboIcon, close: guard('close'), showTab: guard('showTab'), selectDeck: guard('selectDeck'), autoDeck: guard('autoDeck'), tapPlace: guard('tapPlace'), tapOwn: guard('tapOwn'), longPress: guard('longPress'), cancelPick: guard('cancelPick'), setSort: guard('setSort'), setFilter: guard('setFilter'), openCombo: guard('openCombo'), dexFilter: guard('dexFilter') });
  const held = dock(view);
  host.append(held.el);
  (parent || document.body).append(host);
  S = { host, view, held, d: null, tab: which, own: [], tricks: [], cards: new Map(), pick: null, filter: ALL, sort: 'power', dexFilter: ALL, dirty: false, timer: 0, seen: seenBefore(), from: '' };
  render();
  Sound.play('pop');
  send({ op: 'decks' });
}
export function closeDeck() {
  if (!S) return;
  flush();
  closeCard(); closeCombo();
  if (S.d) try { localStorage.setItem(SEEN, JSON.stringify(S.d.own.map(c => c.id))); } catch { /* private mode: nothing is new then */ }
  const { view, held, host } = S;
  S = null;
  view.destroy(); held.destroy();
  host.remove();
}
const closer = registerCloser(closeDeck, () => !!S && S.host.classList.contains('alone'));
Profile.on(p => { if (!p) closeDeck(); });

Network.on('onDuel', d => {
  if (!S || !d) return;
  if (d.op === 'decks') {
    if (!S.d && !d.own) return;
    if (d.own) {
      S.own = d.own.map(beastOf); S.tricks = d.tricks.map(trickOf);
      S.cards = new Map([...S.own, ...S.tricks].map(c => [c.id, c])); S.d = d;
    } else if (!S.dirty && d.at === S.d.at) Object.assign(S.d, { set: d.set, decks: d.decks }); // (an answer older than what the finger did since is let go)
    render();
  } else if (d.op === 'refused' && (d.code === 'duel.badDeck' || d.code === 'duel.deckElement')) { S.dirty = false; S.pick = null; send({ op: 'decks' }); render(); }
});
