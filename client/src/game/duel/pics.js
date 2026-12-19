/**
 * The cards as plain page elements, for the screens round the match (hunt.js, deck.js, info.js, help.js): a picture, a
 * small card, the stars, the names, the few words of a trick, a long press. No three.js here: it must open on any phone.
 */
import './pics.css';
import { pictureUrl, pictureLargeUrl, bigArt } from './art.js';
import { stacheImage } from './stache.js';
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { t } from '../../i18n.js';
import { formatNum } from '../../ui/big-number.js';

/** What stands for a trick whose painting cannot be had. */
export const TRICK_ICON = { banana: 'banana', bees: 'item:bees', bell: 'bell', carrot: 'item:carrot', spyglass: 'item:binoculars', drum: 'item:drum', slipper: 'hand', plush: 'bear', eggthief: 'fox', ricecooker: 'shield', mirror: 'sparkle', magichat: 'party' };
export const STONE = { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' };

const beastName = id => (gameData.spirits.species[id] || gameData.species[id] || ((gameData.wildlife || {}).species || {})[id] || {}).name;
export const nameOf = id => beastName(id) || (gameData.duel.tricks[id] ? t(`duel.trick_${id}`) : id);
/** A card's picture: its painting, else `instead` (a beast's first letter). */
export function picture(id, cls, instead = () => el('span', `${cls} letter`, nameOf(id).charAt(0)), big = false) {
  const img = el('img', cls);
  img.onerror = () => img.replaceWith(instead());
  img.alt = nameOf(id); img.draggable = false; img.decoding = 'async';
  stacheImage(img, id);
  img.src = pictureUrl(id);
  if (big && bigArt()) { // the detail view: the small one shows at once, the 640 px one replaces it when it has come (never asked for otherwise)
    const l = new Image();
    l.onload = () => (l.decode ? l.decode().catch(() => {}) : Promise.resolve()).then(() => { if (img.isConnected) img.src = l.src; });
    l.src = pictureLargeUrl(id);
  }
  return img;
}
/** A beast's or a trick's picture, whichever the card is. */
export const pictureOf = (c, cls, big = false) => picture(c.id, cls, c.kind === 'trick' ? () => pixelIcon(TRICK_ICON[c.id]) || pixelIcon('question') : undefined, big);
export function stars(n) { const s = el('span', 'dh-stars'); for (let i = 0; i < n; i++) s.append(pixelIcon('star')); return s; }
/**
 * Pictures fetched only when they come on the screen of the scrolling box `box` (a long list on a weak phone):
 * `put(holder, make)` calls `make()` for the picture once the holder is near; `clear()` before the list is made again.
 */
export function onScreen(box) {
  const made = new Map();
  const see = new IntersectionObserver(list => {
    for (const x of list) if (x.isIntersecting && made.has(x.target)) { x.target.prepend(made.get(x.target)()); made.delete(x.target); see.unobserve(x.target); }
  }, { root: box, rootMargin: '60px 0px' });
  return { put(holder, make) { made.set(holder, make); see.observe(holder); }, clear() { made.clear(); see.disconnect(); } };
}
/** A Linh Thú (a beast with a skill of its own), not an ordinary beast. */
export const isSpirit = id => !!gameData.spirits.species[id];
/** The class of a card's colour: its element's, or a trick's. A Linh Thú also says `sp`. */
export const tone = c => (c.kind === 'trick' ? `trick ${gameData.duel.tricks[c.id].kind}` : `el-${c.el}${isSpirit(c.id) ? ' sp' : ''}`);
/** What a trick's corner badge shows: a net for a trap, a spark for a spell. */
const TRICK_BADGE = { trap: 'net', bait: 'sparkle' };
/**
 * The marks every small card face carries (one look in the deck, the collection, the hunt, the rewards): the element's badge
 * in the top-right corner (a round one on a beast, a square one on a trap or a spell) and, from uncommon up, the rarity's gem
 * under it. The frame's colour and a Linh Thú's gold ring come from the classes of `tone` / `rankOf` (pics.css).
 * @returns {HTMLElement[]}
 */
export function faceMarks(c) {
  if (!c || !c.id) return [];
  const out = [], badge = el('span', 'cf-badge');
  if (c.kind === 'trick') { const k = (gameData.duel.tricks[c.id] || {}).kind; badge.append(pixelIcon(TRICK_BADGE[k] || 'sparkle')); }
  else if (c.el && STONE[c.el]) badge.append(pixelIcon(STONE[c.el]));
  else return out;
  out.push(badge);
  if (c.kind !== 'trick' && c.rarity && c.rarity !== 'common') out.push(el('i', `cf-gem ${c.rarity}`));
  return out;
}

/** The class of a card's frame: how rare it is. */
export const rankOf = c => (c.kind === 'trick' || !c.rarity ? '' : `rk rk-${c.rarity}${starTier(c)}`);
/** The class of the glow its stars give (★2 silver … ★5 a rainbow: pics.css), '' under ★2. */
const starTier = c => (c.stars >= 2 ? ` st st${Math.min(5, c.stars)}` : '');
/** How strong a beast's card is, in one number. */
export const strengthOf = c => (c.hp || 0) * (c.atk || 0);

const SVG = 'http://www.w3.org/2000/svg';
function drawn(box, cls, parts) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', box); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  for (const [tag, a] of parts) { const e = document.createElementNS(SVG, tag); for (const k of Object.keys(a)) e.setAttribute(k, a[k]); s.append(e); }
  return s;
}
/** The egg and the hunt claw of the cards' faces (the attack stat is the pixel icon 'card_atk'). */
export const eggIcon = () => drawn('0 0 24 30', 'dq-egg', [['path', { d: 'M12 2C18 2 22.5 11 22.5 18A10.5 10 0 0 1 1.5 18C1.5 11 6 2 12 2Z', fill: '#fff6dd', stroke: '#5a3a18', 'stroke-width': 3 }]]);
export const clawIcon = () => drawn('0 0 30 30', 'dq-claw', [0, 9, 18].flatMap(x => [['path', { d: `M${x + 11} 2Q${x + 11} 16 ${x + 1} 28Q${x - 1} 14 ${x + 11} 2Z`, fill: '#ff6a2b', stroke: '#5a1c08', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }]]));

/* ── Words ──────────────────────────────────────────────── */
/** What a Linh Thú's skill is called: its show's own name, else its skill's in the game. */
export function skillNameOf(id) {
  const score = gameData.duelActs[id], { ult } = (gameData.creatures[id] || {}).kit || {}, skill = gameData.skills.signature[ult];
  if (score && score.name) return t(score.name);
  return (skill && skill.name) || '';
}
/** What a Linh Thú's skill does besides the blow (game-data duel.perks), in one line; '' for an ordinary beast. */
export function perkAbout(id) {
  const P = gameData.duel.perks, kind = P && P.of[id];
  if (!kind) return '';
  const d = P.kinds[kind].do[0], pct = v => Math.round((v || 0) * 100);
  return t(`duel.perkAbout_${kind}`, { n: d.n, turns: d.turns, pct: pct(d.share !== undefined ? d.share : d.hp), every: gameData.duel.fight.skillEvery });
}
/** The numbers a trick's words ask for: {n} a share as a percentage, a strength as times; {eggs}; {cards}. */
function trickNumbers(id) {
  const all = gameData.duel.tricks[id].do, d = all.find(x => x.share !== undefined || x.mult !== undefined), many = op => (all.find(x => x.op === op) || {}).n;
  return { n: !d ? '' : d.share !== undefined ? Math.round(d.share * 100) : formatNum(d.mult), eggs: many('steal'), cards: many('draw') };
}
/** What a trick does: in a few words (its card's face), in one sentence. */
export const trickFace = id => t(`duel.trick_${id}_does`, trickNumbers(id));
export const trickAbout = id => t(`duel.trick_${id}_about`, trickNumbers(id));
/** How a trick is earned. */
export const trickEarn = id => { const e = gameData.duel.mine.earn[id]; return e ? t(`duel.earn_${e.count}`, { n: e.need }) : ''; };
/** The same, short, for a line that says how far it is: "Thắng 5 trận săn". */
export const trickHow = id => { const e = gameData.duel.mine.earn[id]; return e ? t(`duel.earnHow_${e.count}`, { n: e.need }) : ''; };
/** What a beast is like, from its own numbers: it lasts, it hits hard, or both alike. */
export function beastAbout(c) {
  const R = gameData.duel.card, hp = c.hp / R.hp, atk = c.atk / R.atk;
  return t(hp > atk * 1.15 ? 'duel.beastLasts' : atk > hp * 1.15 ? 'duel.beastHits' : 'duel.beastEven');
}

