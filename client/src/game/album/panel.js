/**
 * The photo album, a page of the friends menu (what the server keeps: MSG.PHOTO_ALBUM / PHOTO_DELETE, player-actions.js): my saved photos, a page at a time,
 * newest first; a tap opens one (Quay lại, Xoá ảnh with a second tap). Only mine: the server reads my account from the socket.
 * Nothing stays while it is shut: the pages and the pictures go (the browser frees the images with their nodes).
 * Drawn by game/album/plugin.js's hook 'album.draw' (home-friends/panel.js, tab Ảnh).
 */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Portal } from '../../portal/index.js';
import { Profile } from '../profile-state.js';
import { el } from '../../ui/dom.js';
import { button as kitButton } from '../../ui2/button.js';
import { pixelIcon } from '../../ui/icons.js';
import { confirmTap } from '../../ui/dom.js';
import { t, tn } from '../../i18n.js';

const WAIT_MS = 9000; // a page that has not come by then: the line says so and a button asks again

let photos = [];      // the pages loaded so far, newest first
let total = 0;        // how many the server has
let want = null;      // the offset asked for and not yet answered
let failed = false;
let viewing = null;   // the photo shown big
let timer = 0;

let body = null;      // the page of the friends menu the album is drawn into
let redraw = () => {};
let active = false;

/** The album as a page of the friends menu (home-friends/panel.js asks through the hook 'album.draw'): `host` is the page, `again` draws it anew. */
export function drawAlbum(host, again) {
  body = host; redraw = again;
  if (!active) { active = true; photos = []; total = 0; viewing = null; failed = false; ask(0); }
  render();
}
/** The page was left (another tab, the menu shut, the connection changed): nothing stays, the pictures go with their nodes. */
export function leaveAlbum() { active = false; clearTimeout(timer); want = null; photos = []; total = 0; viewing = null; failed = false; body = null; }
Network.on('onJoined', leaveAlbum);
Network.on('onDisconnect', leaveAlbum);

function ask(offset) {
  if (Profile.guest) return;
  want = offset; failed = false;
  clearTimeout(timer);
  timer = setTimeout(() => { if (want === offset) { want = null; failed = true; if (active) redraw(); } }, WAIT_MS);
  Network.send(MSG.PHOTO_ALBUM, { offset });
}

function note(text, extra) {
  const p = el('p', 'al-note', text);
  body.append(p);
  if (extra) body.append(extra);
}

function render() {
  if (!body) return;
  body.replaceChildren();
  if (Profile.guest) { note(t('album.login')); return; }
  if (viewing) { drawView(viewing); return; }
  if (!photos.length) {
    if (failed) { note(t('album.failed'), kitButton({ kind: 'secondary', label: t('album.retry'), className: 'al-more', onClick: () => { ask(0); redraw(); } }).el); return; }
    note(want !== null ? t('album.loading') : t('album.empty'));
    return;
  }
  body.append(el('div', 'al-count', tn('album.count', total, { n: total })));
  const grid = el('div', 'al-grid');
  for (const p of photos) grid.append(card(p));
  body.append(grid);
  if (photos.length < total) {
    const busy = want !== null;
    const more = kitButton({ kind: 'secondary', label: busy ? t('album.loadingMore') : failed ? t('album.retry') : t('album.more', { n: total - photos.length }), className: 'al-more', onClick: () => { ask(photos.length); redraw(); } }).el;
    more.disabled = busy;
    body.append(more);
  }
}

/** A picture that will not load (the file is gone) leaves no broken icon: its tile goes. */
function picture(p, cls, onGone) {
  const img = document.createElement('img');
  img.className = cls; img.alt = t('album.photoAlt'); img.decoding = 'async'; img.loading = 'lazy'; img.draggable = false;
  img.addEventListener('error', onGone, { once: true });
  img.src = Portal.url(p.url);
  return img;
}

function card(p) {
  const b = el('button', 'al-card');
  b.type = 'button';
  b.append(picture(p, 'al-img', () => b.remove()));
  b.addEventListener('click', () => { viewing = p; render(); });
  return b;
}

/** ‹ in the header: a photo shown big goes back to the grid (true); the grid itself leaves the page (false). */
export function backFromPhoto() {
  if (!body || !viewing) return false;
  viewing = null; render();
  return true;
}

function drawView(p) {
  const img = picture(p, 'al-full', () => { viewing = null; photos = photos.filter(x => x.id !== p.id); render(); });
  /* the date is on the polaroid itself (drawn into the picture): never a second line under it */
  const del = kitButton({ kind: 'secondary', label: t('album.delete'), icon: pixelIcon('trash'), className: 'al-del' }).el;
  const label = () => del.querySelector('.ui-btn-label');
  confirmTap(del, {
    label: t('album.delete'), armedLabel: t('album.deleteSure'),
    setText: (n, txt) => { const l = label(); if (l && l.textContent !== txt) l.textContent = txt; },
    onConfirm: () => {
      Network.send(MSG.PHOTO_DELETE, { photoId: p.id });
      photos = photos.filter(x => x.id !== p.id);
      total = Math.max(0, total - 1);
      viewing = null;
      render();
    },
  });
  const bar = el('div', 'al-bar'); // (under the photo, small)
  bar.append(del);
  body.append(img, bar);
}

/** A page from the server: the first replaces the album, later ones extend it; one nobody asked for (the panel shut, an old answer) is dropped. */
Network.on('onPhotoAlbum', (data) => {
  if (!active || !data) return;
  const offset = data.offset | 0;
  if (offset !== 0 && offset !== want) return;
  clearTimeout(timer);
  if (offset === want) want = null;
  failed = false;
  const page = Array.isArray(data.photos) ? data.photos : [];
  total = Number.isFinite(data.total) ? data.total : page.length;
  if (offset === 0) { photos = page; if (viewing && !photos.some(p => p.id === viewing.id)) viewing = null; } else {
    const known = new Set(photos.map(p => p.id));
    photos = photos.concat(page.filter(p => !known.has(p.id)));
  }
  redraw();
});
