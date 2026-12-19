/**
 * Two players together in the home game (FEATURES.homeSocial; the server side is the old server/src/interactions.js, in every
 * room): greet, hug, dance, photo together, hold hands, piggyback, a train. No HUD button: the card opens over a player's head
 * when I tap them (in a friend's home), or from the "Chơi cùng" button of Sở Thú's card (plaza/zoo.js) — the old
 * ui/player-icons.js. The old files come down once the page is up (pair.js); until then a tap on a player does nothing.
 * Remove: delete this folder, its line in main.ts, its door in old-game.js (useSocialPair) and the button in plaza/zoo.js.
 */
import { useSocialPair } from '../../home-doors.js';
import { Network } from '../../network.js';

// once the first room is up (the start stays light); a few seconds later nobody is waiting for it
Network.on('onJoined', () => {
  if (started) return;
  started = true;
  setTimeout(() => import('./pair.js').then(useSocialPair).catch(e => { started = false; console.error(e); }), 2500);
});
let started = false;
