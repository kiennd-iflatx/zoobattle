/**
 * The photo album (game/album): no button of its own. The answer to the hook 'album.open' ({ mine, url }): the photo on the wall of
 * my home opens my album (home-friends/teases.js asks) and so does the duo card's "Lưu vào Album" line: both open the friends menu at its Album page; a photo on
 * somebody else's wall shows that one photo alone, never the album. The page (./panel.js) is downloaded when its page is first drawn.
 * Server: the album's handlers stay in server/src/player-actions.js (MSG.PHOTO_ALBUM, PHOTO_DELETE). Remove it: this folder and its line in main.ts.
 */
import './album.css';
import { fresh } from '../../fresh-import.js';
import { UI } from '../../ui/hud.js';
import { Portal } from '../../portal/index.js';
import { Profile } from '../profile-state.js';
import { t } from '../../i18n.js';
import * as Hooks from '../feature-hooks.js';

const loadPanel = fresh(() => import('./panel.js'));

/** One photo, alone, in the middle (a friend's wall: only that picture). */
function lone(url) {
  if (document.querySelector('.al-lone')) return;
  const box = document.createElement('div'), img = document.createElement('img');
  box.className = 'al-lone';
  img.alt = t('album.photoAlt'); img.decoding = 'async'; img.draggable = false;
  const shut = () => { box.remove(); img.removeAttribute('src'); };
  img.addEventListener('error', shut, { once: true }); // (the file is gone: nothing broken stays)
  img.src = Portal.url(url);
  box.append(img);
  box.addEventListener('click', shut);
  document.body.append(box);
}

let mod = null;
/** The album's page of the friends menu (home-friends/panel.js, tab Ảnh): drawn into `body`; `again` draws the page anew. */
Hooks.define('album.draw', (body, again) => {
  if (mod) { mod.drawAlbum(body, again); return; }
  const wait = document.createElement('p');
  wait.className = 'al-note'; wait.textContent = '…';
  body.replaceChildren(wait);
  loadPanel().then(m => { mod = m; again(); }).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
});
Hooks.define('album.leave', () => { if (mod) mod.leaveAlbum(); });
/** ‹ of the album page: a photo shown big goes back to the grid first (true = handled). */
Hooks.define('album.back', () => !!(mod && mod.backFromPhoto()));

/** @returns true when something opened */
Hooks.define('album.open', (at = {}) => {
  if (at.mine) { if (Profile.guest) return false; return !!Hooks.call('friends.open', false, 'album'); } // (the friends menu, its Album page)
  if (typeof at.url === 'string') { lone(at.url); return true; }
  return false;
});
