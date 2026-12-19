/* Gallery demo of the real duel-end views with fake data: ?screen=duelend (&v=0 pick 4, 1 carried + buttons, 2 long English 6 beasts, 3 no painting + nudge)
   and ?screen=duellose (&v=0 lose, 1 draw, 2 long English, no pay). */
import { createDuelEndView } from '../../ui/duelend-view.js';
import { createDuelLoseView } from '../../ui/duellose-view.js';
import { faceNode, icon, words } from './_fake.js';
import { registerScreen, variant } from './mount.js';
import { dock } from '../panel.js';

const t = words({
  'duel.win': 'Win', 'duel.lose': 'Lose', 'duel.close': 'Close', 'duel.choose': 'Pick one to keep', 'duel.knowsYou': 'It knows you now',
  'duel.pickNewInline': 'New', 'duel.keepTitle': 'Keep your beasts safe: sign in', 'duel.keepLogin': 'Sign in', 'duel.keepLater': 'Later',
});
const RARES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const ELS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const COLORS = ['#e8a050', '#8ab8e0', '#90c070', '#c0c0d0', '#c8a878'];
const beasts = (n, long) => Array.from({ length: n }, (_, i) => ({
  id: 'b' + i, name: long ? 'Nine-Tailed Ember Fox Of The West ' + i : ['Fox', 'Bear', 'Deer', 'Bunny', 'Owl', 'Cat'][i % 6],
  pic: faceNode(COLORS[i % 5]), rarity: RARES[i % 5], el: ELS[i % 5], stars: 1 + (i % 4), one: i === 0,
  chip: i === 0 ? { kind: 'new', text: '' } : i === 1 ? { kind: 'copy', text: '+1 · 3/4' } : i === 2 ? { kind: 'up', text: '★2' } : { kind: '', text: '' },
}));
const face = (c) => ({ face: faceNode(c), name: 'Player' });
const base = { word: 'Win', me: face('#e0a0a0'), foe: face('#a0c080'), coins: 250, coinsText: '+250 xu', xp: 150, backdrop: null, reducedMotion: true,
  buttons: { main: { text: '', hidden: true }, homeText: 'Home', visible: false } };

function endDemo(v = variant()) {
  const view = createDuelEndView({ t, tn: t, icon, onPick() {}, onHome() {}, onMain() {}, onSignIn() {}, onSignInLater() {} });
  const long = v === 2;
  const one = beasts(long ? 6 : 4, long);
  const wide = (() => { const d = document.createElement('div'); d.style.cssText = 'background:linear-gradient(90deg,#7ec8f0,#f0d070,#90c070)'; return d; })();
  view.update([
    { ...base, phase: 'ask', beasts: one, say: '', backdrop: wide },
    { ...base, phase: 'done', beasts: one.map((b) => ({ ...b, one: false })), picked: 'b1', got: { stars: 3 }, keepsLine: true, backdrop: wide,
      buttons: { main: { text: 'Hunt again', hidden: false }, homeText: 'Home', visible: true } },
    { ...base, word: 'Nine-Tailed Ember Fox Wins The Whole Hunt', phase: 'ask', beasts: one, partsLine: 'Win 3,000 · Match jar 2,000 · Highlights 900', say: 'A very long cheerful line that goes on and on', why: 'The long English reason for the result goes here', backdrop: wide },
    { ...base, phase: 'ask', beasts: one, signInNudge: { show: true } },
  ][v] || base);
  const held = dock(view).el;
  held.style.height = '100vh';
  return held;
}
function loseDemo(v = variant()) {
  const view = createDuelLoseView({ t, tn: t, icon, onHome() {}, onMain() {} });
  const bt = { main: { text: 'Fight again', hidden: false }, homeText: 'Home', visible: true };
  view.update([
    { ...base, word: 'Lose', kind: 'lose', coins: 5, coinsText: '+5 xu', xp: 0, sub: 'Never mind, you will win next time!', buttons: bt },
    { ...base, word: 'Draw', kind: 'draw', sub: 'Nobody wins this time', buttons: bt },
    { ...base, word: 'You lost this very long match', kind: 'lose', coins: 0, xp: 0, partsLine: 'Lose 3,000 · Match jar 9,000', sub: 'A very long cheerful line that goes on and on and on', why: 'The long English reason for the result goes here', buttons: { ...bt, main: { text: 'Fight the same opponent again now', hidden: false } } },
  ][v] || base);
  const held = dock(view).el;
  held.style.height = '100vh';
  return held;
}
registerScreen('duelend', endDemo, 'edge');
registerScreen('duellose', loseDemo, 'edge');
