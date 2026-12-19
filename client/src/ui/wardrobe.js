/**
 * The wardrobe: who to be and what to wear. One screen: the live 3D figure always in view (ui/wardrobe-stage.js, on the
 * game's own canvas showing through the hole of the view, `stage`), and beside or under it the tabs and one grid of tiles,
 * the only part that scrolls. The screen itself is the pure view in ui/wardrobe-view.js; this file is the glue: it keeps
 * the rules (who has what, the wish, the try, the buy), the stage, the tile painting queue and the fade, feeds the view
 * one data object and turns its callbacks into the same taps and network messages as before. A tap on a thing the player has puts it on, shown at once, the server confirming after
 * (ui/wardrobe-wish.js); a tap on one they do not have tries it on the figure, and the one button under the figure buys
 * it. Prices, gates and who has what are the old screens' rules (wardrobe-panel.js, flair-panel.js, the server's
 * flair.js / hair.js / profile). The button sits in the system bar next to the bag.
 *
 * A "place" is one thing worn: 'character', 'c:<slot>' clothes, 'h:<kind>' hair style / colour / face / shape,
 * 'f:<slot>' a Phong cách look. A tab holds one place or two (small chips over the grid then).
 */
import '../styles/features/wardrobe.css'; // (the fade and the hidden world: loads with the wardrobe, not with the first page)
import gameData from '@shared/game-data';
import { HAIR_COLOURS } from '@shared/config';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Profile } from '../game/profile-state.js';
import { Registry } from '../engine/registry.js';
import { app } from '../game/player.js';
import { outfitOf } from '../game/wear.js';
import { STREAKS } from '../game/hair-styles.js';
import { el } from './dom.js';
import { registerCloser, closeOthers } from './overlays.js';
import { pixelIcon } from './icons.js';
import { formatBig } from './big-number.js';
import { CoinCounter } from './coin-counter.js';
import { pieceState, buyPiece } from './wardrobe-panel.js';
import { unlockText, buyLook } from './flair-panel.js';
import { createWish } from './wardrobe-wish.js';
import { WardrobeStage } from './wardrobe-stage.js';
import { canAfford, missingOf } from './spend-rules.js';
import { createWardrobeView } from './wardrobe-view.js';
import { viewIcon } from './pack-icon.js';
import { dock } from '../ui2/panel.js';
import { panelRef } from '../ui2/ref.js';
import { loadFeature } from '../ui-packs/loader.js';
import { t, tn } from '../i18n.js';
import * as Hooks from '../game/feature-hooks.js';
import { nextFrame } from '../game/frame-hooks.js';

const EASE = 160; // ms: the cover comes and goes (wardrobe.css --wd-ease)
const FOOT_GAP = 6; // px: air between the figure's foot and the buy bar
const BUY_PATIENCE = 4000; // ms: a buy the server has not answered by then may be pressed again (as a tap: wardrobe-wish.js)
const CSS_WAIT = 1500; // ms: the screen's look may take this long to arrive before it shows anyway
const ITEMS = gameData.items, LOOKS = gameData.flair.items;
const HAIR = { style: gameData.hair.styles, colour: gameData.hair.colours, face: gameData.hair.faces, shape: gameData.hair.shapes };
const OWNED = { style: 'styles', colour: 'colours', face: 'faces', shape: 'shapes' };
const PLAIN = new Set(['plain', 'normal']); // the face and shape everyone has: the first tile

const TABS = [
  { id: 'me', icon: 'players', places: ['character', 'h:shape'] },
  { id: 'hair', icon: 'hair', places: ['h:style'] },
  { id: 'face', icon: 'face', places: ['h:face', 'c:face'] },
  { id: 'hat', icon: 'item:cap_red', places: ['c:hat', 'f:head'] },
  { id: 'body', icon: 'item:tee_red', places: ['c:body'] },
  { id: 'legs', icon: 'item:jeans', places: ['c:legs'] },
  { id: 'back', icon: 'item:bag_green', places: ['c:back', 'f:wing'] },
  { id: 'aura', icon: 'item:stars', places: ['f:aura', 'f:body'] },
  { id: 'feet', icon: 'item:pawPrints', places: ['f:feet'] },
];
/** A character built from data (Nana) has a head and a body of her own: no other hairstyle, face or shape; her hair takes a colour. */
const builtIn = character => !!Registry.characters.get(character).look.character;
const OWN = new Set(['h:style', 'h:face', 'h:shape']); // the places such a character cannot change: shown locked, with the reason
/** The chips of a tab: the same for everyone (but a locked hairstyle leaves the colour a chip of its own). */
const chipsOf = (tab, character) => (builtIn(character) && tab.id === 'hair' ? ['h:style', 'h:colour'] : tab.places);
/** The places of a tab this character can change. */
const placesOf = (tab, character) => chipsOf(tab, character).filter(p => !(builtIn(character) && OWN.has(p)));
const placeLabel = place => t(`wardrobe.place_${place.replace(':', '_')}`);

const split = place => place.split(':');
/** The catalog entry of a thing. */
function entry(place, id) {
  const [kind, part] = split(place);
  return kind === 'c' ? ITEMS[id] : kind === 'h' ? HAIR[part][id] : kind === 'f' ? LOOKS[id] : Registry.characters.get(id);
}
/** The things of a place, cheapest first, those not sold last. */
function idsOf(place, character) {
  const [kind, part] = split(place);
  if (kind === 'character') return [...Registry.characters.keys()];
  const ids = kind === 'c' ? Object.keys(ITEMS).filter(id => ITEMS[id].type === 'equipment' && ITEMS[id].slot === part)
    : kind === 'f' ? Object.keys(LOOKS).filter(id => LOOKS[id].slot === part)
      : Object.keys(HAIR[part]).filter(id => !PLAIN.has(id) && !(part === 'colour' && builtIn(character) && STREAKS[id]));
  const cost = id => { const it = entry(place, id); return it.price > 0 || it.free || kind === 'h' ? it.price : Infinity; };
  return ids.sort((a, b) => (cost(a) === cost(b) ? 0 : cost(a) - cost(b)));
}

/* ── What the player has ────────────────────────────────── */
/** The player has it: a tap wears it. */
function has(place, id) {
  if (id === null) return true;
  const [kind, part] = split(place), p = Profile.state;
  if (kind === 'character') return true;
  if (kind === 'c') return ['worn', 'bag'].includes(pieceState(p, id));
  if (kind === 'h') return HAIR[part][id].price === 0 || (p.hair.owned[OWNED[part]] || []).includes(id);
  return !!LOOKS[id].free || p.flair.owned.includes(id) || p.flair.unlocked.includes(id);
}
const onSale = (place, id) => (split(place)[0] === 'c' ? pieceState(Profile.state, id) === 'shop' : entry(place, id).price > 0);
/** The mark on a tile the player does not have: its price, or a lock. */
function tagOf(place, id) {
  if (has(place, id)) return '';
  return onSale(place, id) ? `🪙 ${formatBig(entry(place, id).price)}` : '🔒';
}
/** How a thing nobody sells is earned (null: it is sold, or unknown): derived from game-data gifts, never a second list. */
function earnedBy(kind, id, it) {
  if (kind === 'f') {
    if (it.source === 'collection') {
      for (const [n, g] of Object.entries(gameData.rewards.collect.species)) if (g.plate === id || g.flair === id) return t('wardrobe.earn_collect', { n });
      return t('wardrobe.earn_collect', { n: '…' });
    }
    if (it.source === 'wild') return t('wardrobe.earn_wild');
    if (it.source === 'honor') return t('wardrobe.earn_honor', { n: it.honor });
    return null;
  }
  if (kind !== 'c') return null;
  for (const [k, a] of Object.entries(gameData.achievements)) if (a.gift && (a.gift.items || []).includes(id)) return t('wardrobe.earn_ach', { name: a.name });
  const R = gameData.rewards;
  for (const [n, g] of Object.entries(R.levelGift || {})) if (g.outfit === id) return t('wardrobe.earn_level', { n });
  for (const [n, g] of Object.entries(R.collect.species)) if (g.outfit === id) return t('wardrobe.earn_collect', { n });
  for (const [n, g] of Object.entries((R.league || {}).tiers || {})) if (g.outfit === id) return t('wardrobe.earn_league', { name: (gameData.league.tiers[n - 1] || {}).name || n });
  return t('wardrobe.earn_unknown');
}
/** What the one button under the figure does for a thing not had (null: no way to buy it now). */
function buyOf(place, id) {
  const [kind, part] = split(place), p = Profile.state, it = entry(place, id);
  if (kind === 'c') return pieceState(p, id) === 'shop' ? { price: it.price, send: () => buyPiece(id) } : null;
  if (kind === 'f') return it.price > 0 ? { price: it.price, send: () => buyLook(id) } : null;
  return { price: it.price, send: () => Network.send(MSG.HAIR_BUY, { kind: part, id }) };
}
/** The buy bar for the view: the one button (dimmed, with its "Thiếu n" text, when the purse is short) and the line under it. */
function offerData(where, id) {
  const [kind] = split(where), p = Profile.state, it = entry(where, id), buy = buyOf(where, id);
  const line = [
    kind === 'c' && it.league ? t('bag.flULeague', { name: gameData.league.tiers[it.league - 1].name }) : '',
    onSale(where, id) && p.coins < it.price ? t('bag.missing', { n: formatBig(it.price - p.coins) }) : '',
    kind === 'f' && it.unlock ? t(it.price > 0 ? 'bag.flOrUnlock' : 'bag.flUnlock', { how: unlockText(it.unlock) }) : '',
    !onSale(where, id) ? earnedBy(kind, id, it) || '' : '',
  ].filter(Boolean).join(' · ');
  const short = !!buy && !canAfford(buy.price, p.coins);
  const button = buy && { label: t('bag.buy', { n: formatBig(buy.price) }), state: short ? 'short' : 'ready', ...(short ? { missText: t('spend.missing', { n: formatBig(missingOf(buy.price, p.coins)) }) } : {}) };
  return { button: button || null, note: refusal || line };
}

/* ── What is worn ───────────────────────────────────────── */
const OPS = { character: 'character_set', c: 'equip', h: 'hair_set', f: 'flair_wear' };
const wish = createWish({
  actual: place => {
    const [kind, part] = split(place), p = Profile.state;
    if (kind === 'character') return app.character;
    if (!p) return null;
    return (kind === 'c' ? p.equipped[part] : kind === 'h' ? p.hair.worn[part] : p.flair.worn[part]) || null;
  },
  send: (place, v) => {
    const [kind, part] = split(place);
    if (kind === 'character') Network.send(MSG.CHARACTER_SET, { characterId: v });
    else if (kind === 'c') Network.send(MSG.INV_EQUIP, v ? { item: v } : { wear: part });
    else if (kind === 'h') Network.send(MSG.HAIR_SET, { [part]: v });
    else Network.send(MSG.FLAIR_WEAR, { slot: part, id: v });
  },
  changed: () => refresh(),
});
/** The thing being tried on ({ place, id }), not had yet. */
let trying = null, refusal = '';

Network.on('onGameResult', r => {
  if (!r) return;
  const place = wish.waitingFor;
  if (place && r.op === OPS[split(place)[0]]) wish.answer(r.ok);
  if (!opened || !trying) return;
  if (!r.ok && ['buy', 'flair_buy', 'hair_buy'].includes(r.op)) { refusal = r.reason || ''; refresh(); reopenBuy(); }
  if (r.ok && r.op === 'hair_buy') wish.tap(`h:${r.kind}`, r.id); // (wardrobe-panel.js and flair-panel.js put on what they sold)
});
Profile.on(() => wish.settle());
window.addEventListener('zoo:identity', () => wish.settle()); // told once my own character has changed (multiplayer.js)

/** What the figure wears: what is on (taps included) and what is being tried. */
function wearNow() {
  const at = place => (trying && trying.place === place ? trying.id : wish.value(place));
  const outfit = outfitOf(null), hair = {}, flair = {};
  for (const slot of Object.keys(outfit)) outfit[slot] = at(`c:${slot}`);
  for (const kind of Object.keys(HAIR)) hair[kind] = at(`h:${kind}`);
  for (const slot of Object.keys(gameData.flair.slots)) { const id = slot !== 'plate' && at(`f:${slot}`); if (id) flair[slot] = id; }
  return { outfit, hair: Object.values(hair).some(Boolean) ? hair : null, flair };
}


/* ── The screen ─────────────────────────────────────────── */
let tab = TABS[0], place = 'character', filledFor = '';
let nudge = null;   // the tile the quest line points at, until a tile is tapped or the screen closes
let opened = false, timer = 0, openId = 0, staged = false;
let lastData = null; // what the view was last given (the buy bar is armed again from it)

const view = createWardrobeView({
  t, tn, icon: viewIcon,
  close: () => close(),
  tab: id => pickTab(id),
  chip: id => pickChip(id),
  tile: (where, id) => { nudge = null; tap(where, id); },
  dot: id => tap('h:colour', id),
  buy: () => buy(),
});
const root = el('section', 'wardrobe');
root.hidden = true;
root.setAttribute('role', 'dialog');
root.setAttribute('aria-label', t('wardrobe.title'));
const held = dock(view);
root.append(held.el);
document.body.append(root);
const stage = view.stage, grid = panelRef(view.el, 'wardrobe-grid'), bar = panelRef(view.el, 'wardrobe-buy');
const cover = el('div', 'wd-cover'); // (cream over the hole while the canvas changes hands)
stage.append(cover);
const ready = loadFeature('wardrobe').catch(() => {});

/** The coins as the shared counter rolls them: it writes into a node of ours, which only says when to read it again. */
const purse = el('span');
CoinCounter.bind(purse);
/** Lv and the XP bar of the header (the HUD card shows only Lv + coins). */
const levelData = () => {
  const p = Profile.state;
  if (!p) return null;
  const span = Math.max(1, p.xpNextLevel - p.xpLevelStart);
  return {
    text: t('hud.levelShort', { level: p.level }),
    frac: p.xpNextLevel === null ? 1 : (p.xp - p.xpLevelStart) / span,
    title: p.xpNextLevel === null ? t('hud.pcXpMax', { xp: p.xp }) : t('hud.pcXp', { xp: p.xp, next: p.xpNextLevel, level: p.level + 1 }),
  };
};
const purseText = () => formatBig(CoinCounter.shown() ?? (Profile.state ? Profile.state.coins : 0));
const purseWatch = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
  if (!lastData) return;
  const coinsText = purseText();
  if (coinsText !== lastData.coinsText) { lastData = { ...lastData, coinsText }; view.update(lastData); }
}) : null;

/** Open a tab on its first open part; the try is dropped, the figure turns to the back for what hangs there. */
function pickTab(id) {
  const one = TABS.find(x => x.id === id);
  if (!one || one === tab || !opened) return;
  tab = one;
  go(placesOf(tab, wish.value('character'))[0]);
}
function pickChip(id) {
  if (!opened || id === place || !placesOf(tab, wish.value('character')).includes(id)) return; // (a locked chip only flashes its reason, in the view)
  go(id);
}
function go(next) {
  place = next;
  trying = null; refusal = '';
  clearTimeout(buyTimer); buyTimer = 0;
  WardrobeStage.face(place === 'c:back' || place === 'f:wing');
  refresh();
}

/** A tap on a thing (null = take off). */
function tap(where, id) {
  if (!opened) return;
  refusal = '';
  clearTimeout(buyTimer); buyTimer = 0;
  if (has(where, id)) { trying = null; wish.tap(where, id); }
  else trying = trying && trying.place === where && trying.id === id ? null : { place: where, id };
  refresh();
}

/** The buy button (the view lets one press through per offer and none when the purse is short; the rule is checked again here). */
function buy() {
  if (!opened || !trying || !Profile.state) return;
  const one = buyOf(trying.place, trying.id);
  if (!one || !canAfford(one.price, Profile.state.coins)) return;
  one.send();
  clearTimeout(buyTimer);
  buyTimer = setTimeout(reopenBuy, BUY_PATIENCE); // (no answer: the button works again)
}
let buyTimer = 0;
/** The view holds the buy button after a press until its offer changes; an answer that changes nothing it shows (a refusal without a reason, no answer at all) lets it go by showing the bar anew. */
function reopenBuy() {
  buyTimer = 0;
  if (!opened || !lastData || !lastData.offer) return;
  view.update({ ...lastData, offer: null });
  view.update(lastData);
}

/* The tiles' pictures: asked for when they come on screen (a screen ahead: the next rows are usually painted before they scroll in) */
let watching = [];
const onScreen = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) { onScreen.unobserve(e.target); WardrobeStage.ask(e.target); }
}, { root: grid, rootMargin: '100% 0px' }) : null;
grid.addEventListener('scroll', () => WardrobeStage.scrolling(), { passive: true });
function watch(list) {
  if (!onScreen) return;
  for (const c of watching) onScreen.unobserve(c);
  watching = list.map(x => x.pic).filter(p => p.tagName === 'CANVAS');
  for (const c of watching) onScreen.observe(c);
}

/** The hair of the pictures: what is worn, but for the kind being chosen. */
function pictureHair(where) {
  const hair = {}, part = where.startsWith('h:') ? where.slice(2) : '';
  for (const kind of Object.keys(HAIR)) { const v = wish.value(`h:${kind}`); if (v && kind !== part) hair[kind] = v; }
  return Object.keys(hair).length ? hair : null;
}
/** The tiles of the open part with their pictures (made again only when the part, the character or the hair changes: a picture is painted once). */
let tilesOf = [];
function fill(character, hair) {
  const kind = split(place)[0], pic = id => WardrobeStage.picture({ place, id, character: kind === 'character' ? id : character, hair });
  const row = (id, name, node) => ({ id, name, pic: node });
  tilesOf = idsOf(place, character).map(id => row(id, entry(place, id).name, pic(id)));
  if (kind === 'h') tilesOf.unshift(row(null, t('wardrobe.own'), pic(null)));
  else if (kind !== 'character') tilesOf.unshift(row(null, t('wardrobe.none'), pixelIcon('none')));
  watch(tilesOf);
}
/** What a tile (or a dot) is to the player. */
function stateOf(where, id) {
  if (has(where, id)) return 'owned';
  if (!onSale(where, id)) return 'locked';
  return Profile.state.coins < entry(where, id).price ? 'short' : 'sale';
}
const tileRows = (where, rows, glow) => {
  const worn = wish.value(where) || '', tried = trying && trying.place === where ? trying.id : null;
  return rows.map(r => {
    const id = r.id, st = stateOf(where, id);
    return { id, name: r.name, pic: r.pic, state: st, worn: !tried && (id || '') === worn, tried: !!tried && id === tried, tag: id ? tagOf(where, id) : '', glow: glow && !!id && id === nudge };
  });
};

/** The chips of a tab of several places (what this character cannot change is locked, with the reason in `why`); a tab of one place names it as a lone chip. */
function chipsData(character) {
  const chips = chipsOf(tab, character), open = placesOf(tab, character);
  if (chips.length < 2) return { chips: [{ id: place, label: t(`wardrobe.tab_${tab.id === 'face' && builtIn(character) ? 'glasses' : tab.id}`), on: true, locked: false }], why: '' };
  const locked = chips.find(p => !open.includes(p));
  return {
    chips: chips.map(p => ({ id: p, label: placeLabel(p), on: p === place, locked: !open.includes(p) })),
    why: locked ? t(`wardrobe.why_${locked.replace(':', '_')}`, { name: Registry.characters.get(character).name }) : '',
  };
}
/** The hair colours over the hairstyles: a row of dots (null: not on this part). */
function dotsData(character) {
  if (place !== 'h:style') return null;
  const hx = c => '#' + (c || 0).toString(16).padStart(6, '0');
  const worn = wish.value('h:colour') || '', tried = trying && trying.place === 'h:colour' ? trying.id : null;
  return [null, ...idsOf('h:colour', character)].map(id => {
    const st = id && STREAKS[id];
    // striped colours: hard bands, as the hair is painted
    const colour = st ? `linear-gradient(${st.by === 'col' ? 90 : 180}deg, ${st.colours.map((c, i, a) => `${hx(c)} ${i * 100 / a.length}% ${(i + 1) * 100 / a.length}%`).join(', ')})`
      : hx(id ? HAIR_COLOURS[id] : Registry.characters.get(character).look.hair);
    return { id, title: id ? HAIR.colour[id].name : t('wardrobe.own'), colour, on: tried ? id === tried : (id || '') === worn, state: stateOf('h:colour', id) };
  });
}

/** Everything as it is now: the figure, the tab, the worn tile. The tiles themselves stay (and the place scrolled to). */
function refresh() {
  if (root.hidden || !Profile.state) return;
  const character = wish.value('character');
  if (trying && has(trying.place, trying.id) && wish.value(trying.place) === trying.id) trying = null; // bought and put on
  if (!trying && buyTimer) { clearTimeout(buyTimer); buyTimer = 0; }
  const wear = wearNow();
  WardrobeStage.show(character, wear);
  if (!placesOf(tab, character).includes(place)) place = placesOf(tab, character)[0];
  const hair = pictureHair(place), of = JSON.stringify([place, place === 'character' ? '' : character, hair]);
  if (filledFor !== of) { filledFor = of; fill(character, hair); }
  const { chips, why } = chipsData(character);
  lastData = {
    title: t('wardrobe.title'),
    coinsText: purseText(),
    level: levelData(),
    tabs: TABS.map(one => ({ id: one.id, icon: one.icon, label: t(`wardrobe.tab_${one.id === 'face' && builtIn(character) ? 'glasses' : one.id}`), on: one === tab })),
    chips, why,
    dots: dotsData(character),
    dusk: place.startsWith('f:'),
    scrollKey: place,
    tiles: tileRows(place, tilesOf, true),
    offer: trying ? offerData(trying.place, trying.id) : null,
  };
  view.update(lastData);
  WardrobeStage.room({ dark: place.startsWith('f:') || Object.keys(wear.flair).length > 0, foot: trying ? bar.offsetHeight + FOOT_GAP : 0 });
}

/** The tile the quest line points at is scrolled to (it glows by its data until the player taps a tile). */
function showNudge() {
  if (!nudge) return;
  const b = [...grid.children].find(x => x.dataset.id === nudge);
  if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' });
}
/** The quest line's "Mặc 1 món": open on the tab with a piece to put on (true), or false when there is none. */
Hooks.define('wardrobe.openWear', () => { const at = wearable(); if (!at || !Profile.online) return false; open(at); return true; });

/* A finger (or the mouse) on the figure turns it (a press that starts on the buy bar does not) */
let dragX = null;
stage.addEventListener('pointerdown', e => { if (e.target.closest('[data-role="buy"]')) return; dragX = e.clientX; if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => { if (dragX === null) return; WardrobeStage.drag(e.clientX - dragX); dragX = e.clientX; });
for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, () => { dragX = null; });

/* Open and close: a cream cover fades in, the canvas changes hands under it, the cover fades out */
/** The first thing the player has and does not wear (clothes or a Phong cách look: what the quest "Mặc 1 món" counts), or null. */
function wearable() {
  const character = wish.value('character');
  for (const one of TABS) for (const where of placesOf(one, character)) {
    if (where.startsWith('h:') || where === 'character') continue; // (hair, face shape and the character do not count)
    const id = idsOf(where, character).find(x => has(where, x) && wish.value(where) !== x);
    if (id) return { tab: one, place: where, id };
  }
  return null;
}
function open(at = null) {
  if (opened && at) { // (already open: show the piece)
    tab = at.tab; place = at.place; nudge = at.id; trying = null; filledFor = ''; refresh(); showNudge();
    return;
  }
  if (opened || !Profile.online) return;
  opened = true;
  const mine = ++openId;
  closeOthers(closer);
  clearTimeout(timer);
  root.hidden = false;
  tab = at ? at.tab : TABS[0]; place = at ? at.place : 'character'; nudge = at ? at.id : null; trying = null; refusal = ''; filledFor = '';
  refresh();
  showNudge();
  if (purseWatch) purseWatch.observe(purse, { childList: true, subtree: true, characterData: true });
  // (its look has come by now but for the very first time: then the screen waits a moment for it, never long)
  Promise.race([ready, new Promise(r => setTimeout(r, CSS_WAIT))]).then(() => {
    if (!opened || mine !== openId) return;
    refresh(); // (the sizes the buy bar's height is read from are the real ones now)
    void root.offsetWidth; // the transition starts from the hidden look
    root.classList.add('in');
    timer = setTimeout(() => {
      document.body.classList.add('wd-open');
      if (!staged) { staged = true; WardrobeStage.start(stage); }
      root.classList.add('live');
    }, EASE);
  });
}
function close() {
  if (!opened) return;
  opened = false;
  openId++;
  clearTimeout(timer); clearTimeout(buyTimer); buyTimer = 0;
  if (purseWatch) purseWatch.disconnect();
  if (root.contains(document.activeElement)) document.activeElement.blur(); // the keys go back to the game
  root.classList.remove('live');
  timer = setTimeout(() => {
    if (staged) { staged = false; WardrobeStage.stop(); }
    document.body.classList.remove('wd-open');
    root.classList.remove('in');
    timer = setTimeout(() => {
      root.hidden = true;
      if (onScreen) onScreen.disconnect();
      watching = []; tilesOf = []; lastData = null; trying = null; filledFor = '';
      view.update({ tabs: [], chips: [], why: '', dots: null, tiles: [], scrollKey: '', offer: null }); // (the next opening starts clean: nothing painted is kept in the grid)
    }, EASE);
  }, EASE);
}
const closer = registerCloser(close, () => opened);
let floorFrame = 0;
window.addEventListener('resize', () => { // (the buy bar may wrap differently: only the figure's floor follows; the buttons are never rebuilt)
  if (!opened || floorFrame) return;
  floorFrame = nextFrame(() => {
    floorFrame = 0;
    if (opened && !root.hidden && Profile.state) WardrobeStage.room({ dark: place.startsWith('f:') || Object.keys(wearNow().flair).length > 0, foot: trying ? bar.offsetHeight + FOOT_GAP : 0 });
  });
});
Profile.on(p => { if (!p) close(); });
/** The button's press (ui/wardrobe-door.js owns the button and downloads this file at the first press). */
export const toggleWardrobe = () => (opened ? close() : open());
