/**
 * The old two-player actions, as the home game brings them in (game/home-social/plugin.js downloads this): the poses and the
 * link (game/duo.js, game/duo-photo.js), the invitation and "Buông tay" cards (ui/interact-popup.js) and the card over a nearby
 * player's head (ui/player-icons.js). All of them are the old files as they were; old-game.js useSocialPair hands them to the core.
 */
export { setDuoDeps, resetDuo } from '../duo.js';
export { showInvite, clearInvites, showLink, showPending, clearPending, clearPendingFor } from '../../ui/interact-popup.js';
export { updatePlayerIcons } from '../../ui/player-icons.js';
import { openPlayerIconMenu, setTapOpens } from '../../ui/player-icons.js';

/** What the plaza's card (plaza/zoo.js) reaches: open the actions card over this player; the plaza's own card takes the tap. */
export const SocialPair = { open: openPlayerIconMenu, tapOpens: setTapOpens };
