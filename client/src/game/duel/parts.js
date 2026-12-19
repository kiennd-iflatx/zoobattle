/** The package's big parts, downloaded when first used. */
import { fresh } from '../../fresh-import.js';

export const loadHunt = fresh(() => import('./hunt.js'));  // the screen where a home is chosen
export const loadGame = fresh(() => import('./index.js')); // the match
export const loadHome = fresh(() => import('./home.js'));  // back home, the yard
export const loadDeck = fresh(() => import('./deck.js')); // the decks
export const loadHelp = fresh(() => import('./help.js')); // how a match goes
export const loadInfo = fresh(() => import('./info.js')); // one card, big
export const loadLesson = fresh(() => import('./lesson.js')); // the first match
export const loadInvite = fresh(() => import('./invite.js')); // a friend asks for a duel now
export const loadMap = fresh(() => import('./map.js')); // the hunting map
export const loadReplay = fresh(() => import('./replay.js')); // the end screen replays the deciding moment
export const loadWow = fresh(() => import('./wow.js')); // a first-time wow moment
