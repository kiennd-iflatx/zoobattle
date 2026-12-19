/**
 * Connection card: while the socket is down during play, a card stays at the top of the card column
 * (zone 5) so the player knows the game is not saving what they do. Socket.IO keeps trying on its own
 * (network.js); after a while the card offers a reload. Gone again once the room is joined.
 */
import { Network } from '../network.js';
import { Layers } from './layers.js';
import { t } from '../i18n.js';

const SHOW_AFTER_MS = 1500;  // a blip shorter than this only gets the "Đang kết nối lại..." toast
const RELOAD_AFTER_MS = 20000;

const card = document.createElement('div');
card.className = 'net-card';
card.hidden = true;
card.setAttribute('role', 'status');
const title = document.createElement('b');
const note = document.createElement('span');
const reload = document.createElement('button');
reload.type = 'button';
reload.className = 'gp-btn';
reload.textContent = t('net.reload');
reload.hidden = true;
reload.addEventListener('click', () => location.reload());
card.append(title, note, reload);
Layers.top.add(card, { priority: 5 });

let down = false, showTimer = 0, reloadTimer = 0;

function inGame() { return document.body.classList.contains('ingame'); }

function show() {
  if (!down || !inGame()) return;
  title.textContent = t('net.cardTitle');
  note.textContent = t('net.cardNote');
  card.hidden = false;
}

function offerReload() {
  if (!down) return;
  title.textContent = t('net.cardStillTitle');
  note.textContent = t('net.cardStillNote');
  reload.hidden = false;
  if (inGame()) card.hidden = false;
}

function clear() {
  down = false;
  clearTimeout(showTimer); clearTimeout(reloadTimer);
  card.hidden = true;
  reload.hidden = true;
}

Network.on('onDisconnect', (reason) => {
  // Left on purpose (menu, kicked to another device): nothing to wait for
  if (reason === 'io client disconnect' || reason === 'io server disconnect') return;
  if (down) return;
  down = true;
  showTimer = setTimeout(show, SHOW_AFTER_MS);
  reloadTimer = setTimeout(offerReload, RELOAD_AFTER_MS);
});
Network.on('onJoined', clear);
// Back at the menu: its own status line speaks there
Network.on('onConnect', () => { if (!inGame()) clear(); });
