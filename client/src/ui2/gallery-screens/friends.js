/* Friends (09) demo: the real view with fake data, long English names, an open friend, requests, fights. */
import { registerScreens } from './mount.js';
import { createFriendsView } from '../../ui/friends-view.js';
import { faceNode, hold, icon, words } from './_fake.js';

const W = {
  'friends.title': 'Friends', 'friends.close': 'Close', 'album.title': 'Album', 'friends.none': 'No friends yet', 'friends.noFights': 'No fights yet',
  'friends.tabFriends': 'Friends', 'friends.tabFights': 'Fights', 'friends.accept': 'Accept', 'friends.decline': 'Decline', 'friends.wants': 'wants to be your friend',
  'friends.fight': 'Fight', 'friends.visit': 'Visit', 'friends.chat': 'Chat', 'friends.more': 'More', 'friends.remove': 'Remove', 'friends.block': 'Block', 'friends.report': 'Report',
  'friends.removeSure': 'Really remove?', 'friends.blockSure': 'Really block?', 'friends.reportSure': 'Really report?', 'friends.online': 'Online', 'friends.offline': 'Offline',
  'friends.best': 'Best beast: {name}', 'friends.nemesis': '{name} is your nemesis', 'friends.fightBack': 'Fight back', 'friends.avenged': 'Avenged', 'friends.theyWon': 'They won', 'friends.heldOff': 'You held them off',
  'friends.invite': 'Invite a friend', 'friends.inviteGift': 'Every friend you invite brings a gift', 'teases.offLabel': 'Allow pranks', 'teases.swOn': 'On', 'teases.swOff': 'Off', 'teases.swTip': 'Friends may prank your home',
  'duel.me': 'Me', 'friends.befriendHost': 'Add {name}', 'teases.openBtn': 'Prank this home',
};

export const screens = {
  friends() {
    const state = { ready: true, tab: 'friends', openRow: 2, moreRow: 0, hasAlbum: true, atHomeOf: 0, teasesOff: false, host: { name: 'Pixel' }, news: {}, fights: [], incoming: [
      { userId: 9, name: 'Wandering-Cloud-Herder-Of-The-North', face: faceNode('#d88') },
    ], friends: [
      { userId: 1, name: 'Mit', online: true, face: faceNode('#8c8'), unread: 3, best: { name: 'Cube Bear', pic: icon('hunt') }, score: { me: 'Me', text: '5 – 3', them: 'Mit' }, nemesis: 1 },
      { userId: 2, name: 'Extraordinarily-Long-Friend-Name-That-Must-Clip', online: false, face: faceNode('#88c'), score: { text: '2 – 4' }, nemesis: -1 },
      { userId: 3, name: 'Bi', online: true, face: faceNode('#cc8') },
    ] };
    const v = createFriendsView({
      t: words(W), tn: (k, n) => k + n, icon,
      toggleRow: (id) => { state.openRow = state.openRow === id ? 0 : id; state.moreRow = 0; v.update(state); },
      toggleMore: (id) => { state.moreRow = state.moreRow === id ? 0 : id; v.update(state); },
      setTab: (tab) => { state.tab = tab; v.update(state); },
    });
    v.update(state);
    return hold(v.el);
  },
  'friends-fights'() {
    const g = (id, won, avenged) => ({ id, userId: id, name: id === 1 ? 'Mit' : 'Very-Long-Name-Of-A-Rival', face: faceNode('#c88'), won, avenged, coins: 120, coinsText: '120', agoText: '2h ago' });
    const v = createFriendsView({ t: words(W), tn: (k) => k, icon });
    v.update({ ready: true, tab: 'fights', hasAlbum: false, news: {}, friends: [], incoming: [], fights: [g(1, true, false), g(2, false, true)] });
    return hold(v.el);
  },
};
registerScreens(screens);
