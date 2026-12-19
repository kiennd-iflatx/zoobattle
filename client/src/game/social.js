/**
 * Social state on the client — the friend list, and the preference the server needs to
 * know (who may send invites).
 */
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Settings } from './settings.js';
import { nameKey } from '@shared/validation';

// Player muting was removed: drop the list older versions saved
try { localStorage.removeItem('zoo.muted'); } catch (_) { /* private mode */ }

let friendList = { friends: [], incoming: [], outgoing: [], max: 50 };
const listeners = new Set();

function changed() {
  for (const fn of listeners) fn();
}

export const Social = {
  /** @param {() => void} fn told when friends change */
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  get friends() { return friendList; },
  setFriends(list) {
    friendList = list || { friends: [], incoming: [], outgoing: [], max: 50 };
    changed();
  },
  isFriendName(name) { const k = nameKey(name); return !!k && friendList.friends.some(f => nameKey(f.name) === k); },

  /** Tell the server our preference; called on join and whenever it changes. */
  sendSettings() {
    return; // nobody invites anybody in the home-only start
    Network.send(MSG.SOCIAL_SETTINGS, {
      invites: Settings.get('invites'),
    });
  },
};

Settings.on(key => { if (key === 'invites') Social.sendSettings(); });
