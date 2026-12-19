/* Fake data helpers for the screen demos (gallery only). */
import { iconUrl } from '../../ui-packs/loader.js';

export const words = (map) => (k, p) => {
  let s = map[k] || k;
  if (p) for (const [a, b] of Object.entries(p)) s = s.replace('{' + a + '}', b);
  return s;
};
export const icon = (name) => { const img = document.createElement('img'); img.className = 'pix'; img.alt = ''; img.src = iconUrl(['bag', 'wardrobe', 'friends', 'settings', 'map', 'hunt', 'interact', 'home', 'exitview', 'games', 'quests', 'throw'].includes(name) ? name : 'friends'); return img; };
export const faceNode = (color) => {
  const img = document.createElement('img');
  img.alt = '';
  img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="${color}"/><rect x="12" y="18" width="8" height="8" fill="#3a2a1a"/><rect x="28" y="18" width="8" height="8" fill="#3a2a1a"/></svg>`);
  return img;
};
/** Full-screen holder like ?screen=settings. */
export const hold = (view) => { const h = document.createElement('div'); h.style.cssText = 'height:min(86vh,640px);display:flex;flex-direction:column;justify-content:center'; h.append(view); return h; };
