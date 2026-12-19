/**
 * The cards' paintings: plain images fetched by address (client/public/duel), never modules: an ad blocker or a
 * lost picture must not stop a screen. A creature's or a trick's is <id>.webp: dropping a file there is enough; one that cannot be had
 * fires `onerror` and whoever shows it uses its own fallback. (duel.css names the ui/ ones it uses itself.)
 */
import { Settings } from '../settings.js';
import { assetUrl } from '../../ui/asset-url.js';
/** Every address carries the file's content hash (ui/asset-url.js): a repainted card is a new address, never the cached old one. */
/** The small copies of the big sheets (the table, the shapes) are for the Low profile and for a small screen (a phone: its table is never drawn wider than that). */
export const smallArt = () => Settings.get('quality') === 'low' || Math.min(window.innerWidth, window.innerHeight) < 500;
/** A map painting: `file` as the map's data names it ('<slug>.webp', '<slug>-thumb.webp'). */
export const mapUrl = file => assetUrl(`duel/map/${file}`);
export const pictureUrl = id => assetUrl(`duel/${id}.webp`);
/** The big copy (640 px) of a painting: only for the card's detail view, fetched when it opens, never on Low or with Save-Data. */
export const pictureLargeUrl = id => assetUrl(`duel/${id}-l.webp`);
export const bigArt = () => Settings.get('quality') !== 'low' && !(navigator.connection && navigator.connection.saveData);
export const uiUrl = name => assetUrl(`duel/ui/${name}.webp`);
export const stickerUrl = id => assetUrl(`duel/stickers/${id}.webp`);
/** A picture ready to draw: decode() where there is one, else its load (a browser without decode must not stop a screen). */
export const decoded = img => (img.decode ? img.decode() : new Promise((ok, no) => (img.complete && img.naturalWidth ? ok() : (img.onload = ok, img.onerror = no))));
