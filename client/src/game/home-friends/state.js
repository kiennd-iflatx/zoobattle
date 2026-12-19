/** Friends in the home game, what this page knows of them (MSG.HOME_FRIENDS, server/src/home-friends/index.js). */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';

/** news: what the button's dot says; data: the friends' screen (op 'state'); said: the open chat { userId, list }; host: whose home this is ({ id, name }) when it is not mine; teases: what the home at hand has left by friends (op 'teases'), myStache: { species, until } while one of my beasts wears a moustache (it goes with me to Sở Thú), teasesOff: the "no pranks" switch; going: the friend ({ id, name }) whose home was asked for; isOpen: the panel is on screen, entering: who hears the answer of a code typed on the invite screen. */
export const F = { news: { known: false, requests: 0, unread: 0, fights: { n: 0, held: 0, coins: 0 } }, data: null, said: null, host: null, going: null, teases: null, teasesOff: false, myStache: null, isOpen: () => false, entering: null };
export const send = msg => Network.send(MSG.HOME_FRIENDS, msg);

const subs = new Set();
/** Told after any change. */
export const onFriends = fn => { subs.add(fn); };
export const changed = () => { for (const fn of subs) fn(); };
