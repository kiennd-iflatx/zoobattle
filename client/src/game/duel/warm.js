/**
 * Warms the duel while the player looks at the home, so Hunt -> the map or the match starts at once: the hunt screen, what the map
 * says (its answer is kept: the map opens drawn) and its modules, the painting of the region the player is in and the faces of its
 * homes, the card frame and back, the deck's paintings, the stickers, the match modules and effects, last the two big sheets (the
 * painted table of this screen's shape, the effect shapes) come into the browser's cache one after another, each in an idle moment,
 * after the home has been shown for a few seconds. A step waits while one of these screens is open (the player's own taps first:
 * a 600 KB sheet in flight would slow the screen they asked for). Nothing of the match
 * runs (a module is only downloaded and read); a slow or saving link, or a hidden page, warms nothing. A lost file costs nothing:
 * the screens that need it ask for it again.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { mapNodes } from '@shared/duel/map';
import { Settings } from '../settings.js';
import { Network } from '../../network.js';
import { pictureUrl, uiUrl, stickerUrl, mapUrl, smallArt } from './art.js';
import { bitmapOf } from './decoded.js';
import { MapState } from './map-entry.js';
import { loadHunt, loadGame, loadMap } from './parts.js';

const WAIT_MS = 2500, BUSY_MS = 1500;
const idle = fn => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 400)); // (Safari 16 has none)
let started = false;

/** Whether this link is worth spending bytes on that nobody asked for yet. */
function roomy() {
  const c = navigator.connection;
  return !(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')));
}

/** One picture into the cache, politely (low priority); resolves when it is there or not to be had. */
const fetchImage = url => new Promise(done => {
  const i = new Image();
  if ('fetchPriority' in i) i.fetchPriority = 'low';
  i.onload = i.onerror = () => done();
  i.src = url;
});

/** One of the duel's screens is open or opening: what the player asked for has the line. */
const inUse = () => document.body.classList.contains('duel-on') || !!document.querySelector('.dh, .dm');

/** Start warming (once): call when the home is on the screen. */
export function warmDuel() {
  if (started) return;
  started = true;
  const small = Settings.get('quality') === 'low';
  const kind = window.innerWidth > window.innerHeight ? 'wide' : 'tall';
  const mine = gameData.duel.mine;
  const regions = gameData.duelMap.regions || [];
  /** The region the player is in (the map opens there): its painting and the faces of its homes. */
  const here = () => (MapState.next && MapState.next.region >= 0 ? MapState.next.region : 0);
  const steps = [
    () => loadHunt(),
    () => loadGame().then(() => import('../skill-fx/index.js')).then(m => m.preloadSkillFx()), // the match and its effects' modules (nothing runs): second, so the first tap on a hunt finds the match's code in
    () => fetchImage(uiUrl(kind === 'wide' ? 'table-wide-s' : 'table-tall-s')), // (the small painted table: the ground of the wait for a match, hud.js waiting)
    () => { if (!MapState.marks) Network.send(MSG.DUEL, { op: 'map' }); }, // (the answer is kept in MapState: the map draws at once)
    () => loadMap(), // the hunting map (its way in is on the hunt's screen)
    () => { const R = regions[here()]; return R && R.bg ? fetchImage(mapUrl(R.bg)) : null; },
    () => { const r = here(); return Promise.all(mapNodes(gameData).filter(n => n.region === r).map(n => fetchImage(pictureUrl(n.target)))); },
    () => Promise.all([...['card-frame', 'card-back'].map(n => fetchImage(uiUrl(n))), ...[...mine.beasts, ...mine.tricks].map(id => fetchImage(pictureUrl(id)))]),
    () => small ? null : Promise.all([...gameData.duel.stickers.start, ...gameData.duel.stickers.more].map(id => fetchImage(stickerUrl(id)))),
    () => Promise.all([`table-${kind}${smallArt() ? '-s' : ''}`, `shapes${smallArt() ? '-s' : ''}`].map(n => bitmapOf(uiUrl(n), true).then(bm => bm || fetchImage(uiUrl(n))))), // (the two big ones decoded for good: decoded.js)
    () => small ? null : Promise.all(regions.slice(0, 2).filter((r, i) => r.bg && i !== here()).map(r => fetchImage(mapUrl(r.bg)))),
  ];
  const next = () => {
    const step = steps.shift();
    if (!step) return;
    if (document.hidden || inUse()) { steps.unshift(step); setTimeout(() => idle(next), document.hidden ? 2000 : BUSY_MS); return; }
    Promise.resolve().then(step).catch(() => {}).then(() => idle(next));
  };
  setTimeout(() => { if (roomy()) idle(next); }, WAIT_MS);
}
