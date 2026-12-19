/* Gallery demo of Play together (19), the Touch card (20) and Notice lines (06): the real views with fake data (English texts
   from the real packs). Alone at /ui-gallery.html?screen=playtogether | playtogether-invite | playtogether-link | playtogether-long
   | touchcard | touchcard-long | touchcard-note | touchcard-friend | notices | notices-long. Not in the game bundle. */
import { registerScreens } from './mount.js';
import social from '../../../../shared/i18n/en/social.json';
import plaza from '../../../../shared/i18n/en/plaza.json';
import { createPlayTogetherView } from '../../ui/playtogether-view.js';
import { createTouchCardView } from '../../ui/touchcard-view.js';
import { createNoticesView } from '../../ui/notices-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { faceNode } from './_fake.js';

const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m));
const t = (k, p) => {
  const [file, ...rest] = k.split('.');
  const raw = file === 'social' ? social[rest.join('.')] : file === 'plaza' ? plaza[rest.join('.')] : null;
  return fill(raw == null ? k : raw, p);
};
const tn = (k, n, p) => t(k + (n === 1 ? '.one' : '.other'), { n, ...(p || {}) });

const NAMES = {
  handshake: 'Handshake', highfive: 'High five', hug: 'Hug', dance: 'Dance together', photo: 'Group photo',
  animal_greet: 'Beast greeting', hold_hand: 'Hold hands', piggyback: 'Piggyback', train: 'Train',
};
const kinds = (off, long) => Object.keys(NAMES).map((kind) => ({
  kind, name: long && kind === 'animal_greet' ? 'Extraordinarily long greeting' : NAMES[kind], icon: '', group: ['hold_hand', 'piggyback', 'train'].includes(kind) ? 'together' : 'greet',
  off: !!off && kind !== 'train',
}));
const anchor = () => ({ x: Math.round(innerWidth / 2), y: Math.round(innerHeight * 0.55) });

const ptDemo = (kind) => () => {
  const v = createPlayTogetherView({
    t, tn, icon: viewIcon, invite() {}, closeCard() {}, accept() {}, decline() {}, cancel() {}, release() {},
  });
  const long = kind === 'long';
  const data = { card: null, incoming: [], outgoing: [], hasKeyboard: matchMedia('(pointer:fine)').matches, link: null };
  if (kind === 'card' || long) data.card = { name: long ? 'Extraordinarily-Long-Player-Name-From-The-North' : 'Nana', friend: long, why: long ? 'piCloser' : null, kinds: kinds(long, long), anchor: anchor() };
  if (kind === 'card' || kind === 'invite' || long) {
    data.incoming = [{ inviteId: 1, fromName: 'Om', kindName: 'Hug', kind: 'hug', kindIcon: '', secondsTotal: 30, secondsLeft: 20 }];
    if (long) data.incoming.push({ inviteId: 2, fromName: 'Bi', kindName: 'Group photo', kind: 'photo', kindIcon: '', secondsTotal: 30, secondsLeft: 25 });
  }
  if (kind === 'invite') data.outgoing = [{ inviteId: 3, toName: 'Minh', kindName: 'Piggyback', kind: 'piggyback', kindIcon: '', secondsTotal: 30, secondsLeft: 24 }];
  if (kind === 'card' || kind === 'link') data.link = { kind: 'hold_hand', role: 'follow', who: 'Nana', size: 2, kindIcon: '', maxSecLeft: kind === 'link' ? 95 : null };
  if (kind === 'train') data.link = { kind: 'train', role: 'lead', who: '', size: 3, kindIcon: '', maxSecLeft: 95 };
  v.update(data);
  return v.el;
};

const tcData = (kind) => ({
  name: kind === 'long' ? 'Extraordinarily-Long-Player-Name-From-The-North' : 'Minh',
  face: faceNode('#8cb'), vs: kind === 'friend' ? 'weaker' : 'even',
  pet: { name: kind === 'long' ? 'Extraordinarily Long Beast Name Of The Mountain' : 'Cube Bear', stars: 3 },
  canChallenge: kind !== 'note', challengeNote: kind === 'note' ? 'played' : null, canFriend: kind !== 'friend', friend: kind === 'friend', canPlay: true,
});
const tcDemo = (kind) => () => {
  const v = createTouchCardView({ t, tn, icon: viewIcon, challenge() {}, playTogether() {}, addFriend() {} });
  v.update(tcData(kind));
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:50%;bottom:calc(var(--ui-cluster-h) + var(--ui-margin) + var(--ui-safe-bottom));display:flex;justify-content:center;width:calc(100% - 2*var(--ui-margin));transform:translateX(-50%)';
  host.append(v.el);
  return host;
};

const noticeLines = (long) => [
  { id: 1, icon: 'flag', text: long ? 'Bi just planted a flag on your home and it will not come down for a long while!' : 'Bi planted a flag on your home!', raw: '', count: long ? 3 : 1, leaving: false },
  { id: 2, icon: 'coin', text: '+150 coins', raw: '', count: 1, leaving: false },
];
const noticeDemo = (long) => () => {
  const v = createNoticesView({ t, tn, icon: viewIcon });
  v.update({ lines: noticeLines(long), limit: 2 });
  return v.el;
};

registerScreens({
  playtogether: ptDemo('card'), 'playtogether-invite': ptDemo('invite'), 'playtogether-link': ptDemo('link'), 'playtogether-long': ptDemo('long'),
  touchcard: tcDemo('normal'), 'touchcard-long': tcDemo('long'), 'touchcard-note': tcDemo('note'), 'touchcard-friend': tcDemo('friend'),
  notices: noticeDemo(false), 'notices-long': noticeDemo(true),
}, 'edge');
