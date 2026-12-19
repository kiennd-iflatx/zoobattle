/* Gallery demo of the Game booth card (16) and the incoming Challenge card (21): the real views with fake data (English texts from the real packs).
   Alone at /ui-gallery.html?screen=booth | booth-many | booth-long | booth-empty | booth-nobooth | booth-screen | booth-how | challenge | challenge-long | challenge-revenge | challenge-duel. Not in the game bundle. */
import { registerScreens } from './mount.js';
import games from '../../../../shared/i18n/en/games.json';
import play2 from '../../../../shared/i18n/en/play2.json';
import cloud from '../../../../shared/i18n/en/cloud.json';
import duel from '../../../../shared/i18n/en/duel.json';
import { createGameBoothView } from '../../ui/gamebooth-view.js';
import { createChallengeView } from '../../ui/challenge-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { faceNode } from './_fake.js';

const fill = (raw, p) => String(raw).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m));
const t = (k, p) => {
  const [ns, key] = [k.slice(0, k.indexOf('.')), k.slice(k.indexOf('.') + 1)];
  const pack = ns === 'games' ? games : ns === 'play2' ? play2 : ns === 'duel' ? duel : ns === 'cloud' ? cloud : {};
  return fill(pack[key] == null ? k : pack[key], p);
};
const tn = (k, n, p) => t(k + (n === 1 ? '.one' : '.other'), { n, ...(p || {}) });

const T = (id, icon, title, tagline, text, tone) => ({ id, icon, title, tagline, status: { text, tone } });
const FEW = [
  T('race', 'race', 'Beast Race', 'Fast beasts, one lap', 'Lobby open · 3/6 players', 'join'),
  T('lane', 'cloud_race', 'Cloud Race', 'Fly through the cloud floors', 'Open a lobby', 'open'),
  T('hide', 'games', 'Hide and Seek', 'Find every friend in the plaza', 'Log in to open', 'off'),
];
const MANY = [
  T('duel', 'games', 'Beast Duel', 'Card duels with the host', 'You are playing', 'mine'),
  ...FEW,
  T('wild', 'games', 'Wild Beast', 'A wild beast roams the plaza', 'In play', 'live'),
  T('show', 'games', 'Stage Show', 'Join the concert', 'After the concert', 'off'),
];
const LONG = [
  T('race', 'race', 'Extraordinary Beast Grand Prix Championship', 'A very long tagline that keeps going so that it needs more than two lines to say everything about this game', 'Lobby open · 12/12 players waiting for the start', 'join'),
  T('lane', 'cloud_race', 'Cloud Race', '', 'Open a lobby', 'open'),
];

const how = { title: t('games.howTitle', { name: 'Beast Race' }), steps: ['Open a lobby at the booth.', 'Friends join before the countdown.', 'Pick a beast and run the lap.', 'The first beast over the line wins coins.'], foot: 'Tip: a rented beast is free for one race.' };

function boothDemo(kind) {
  return () => {
    const v = createGameBoothView({ t, tn, icon: viewIcon, close() {}, openGame() {}, back() {}, openHow() {}, closeHow() {} });
    const base = { view: 'picker', tiles: FEW, hasBooth: true, gameNames: 'Beast Race, Cloud Race', screen: null, how: null };
    if (kind === 'many') base.tiles = MANY;
    if (kind === 'long') base.tiles = LONG;
    if (kind === 'empty') base.tiles = [];
    if (kind === 'nobooth') base.hasBooth = false;
    if (kind === 'screen' || kind === 'how') {
      const body = document.createElement('div');
      body.style.cssText = 'padding:12px;font:inherit';
      body.textContent = 'The game block of Beast Race (lobby, rules, players).';
      base.view = 'screen';
      base.screen = { id: 'race', icon: 'race', title: 'Beast Race', hasHowTo: true, body };
      if (kind === 'how') base.how = how;
    }
    v.update(base);
    const dock = document.createElement('div');
    dock.className = 'ui-dock';
    dock.append(v.el);
    return dock;
  };
}

function challengeDemo(kind) {
  return () => {
    const v = createChallengeView({ t, tn, icon: viewIcon, accept() {}, decline() {} });
    v.update({
      id: 1, fromName: kind === 'long' ? 'Extraordinarily-Long-Friend-Name' : 'Bo', face: faceNode('#c96'), revenge: kind === 'revenge',
      ms: 15000, msLeft: kind === 'duel' ? 8000 : 15000, inDuel: kind === 'duel',
    });
    const h = document.createElement('div');
    h.style.cssText = 'width:min(100%,420px);align-self:center;margin-bottom:auto';
    h.append(v.el);
    return h;
  };
}

registerScreens({
  booth: boothDemo(''), 'booth-many': boothDemo('many'), 'booth-long': boothDemo('long'), 'booth-empty': boothDemo('empty'),
  'booth-nobooth': boothDemo('nobooth'), 'booth-screen': boothDemo('screen'), 'booth-how': boothDemo('how'),
  challenge: challengeDemo(''), 'challenge-long': challengeDemo('long'), 'challenge-revenge': challengeDemo('revenge'), 'challenge-duel': challengeDemo('duel'),
}, 'edge');
