/* Gallery demo of the real How-to-play view with fake pictures (?screen=duelhelp, &v=1 three elements + no goal cells, &v=2 long English). */
import { createDuelHelpView } from '../../ui/duelhelp-view.js';
import { dock } from '../panel.js';
import { registerScreen, variant } from './mount.js';

const EN = {
  'duel.howTo': 'How to play', 'duel.close': 'Close', 'duel.help1': 'Each turn you draw {n} egg and a card.', 'duel.help2': 'Face up it lays eggs, face down it hides.',
  'duel.help3': 'Hunt up to {n} times: hit their beast, then cage it.', 'duel.help4': 'Tap End turn when done.',
  'duel.endTurn': 'End turn', 'duel.helpCombo': 'Three that belong together do something big.', 'duel.comboSee': 'See the book',
  'duel.helpBeats': 'Follow the arrow: hits {n}% harder', 'duel.helpSecTurn': 'Your turn', 'duel.helpSecRing': 'Elements', 'duel.helpSecGoal': 'Goal', 'duel.helpSecCombo': 'Sets', 'duel.helpChip1': 'Draw', 'duel.helpChip2': 'Play', 'duel.helpChip3': 'Hunt', 'duel.helpGoal': 'Carry {n} beasts home to win.',
};
const LONG = { 'duel.help3': 'Hunt up to {n} times each turn: hit their beast with yours, then carry it off to your cage before the turn ends.', 'duel.helpGoal': 'Carry {n} captured beasts all the way back home to win the match.', 'duel.comboSee': 'See every combo in the Book of Sets' };
const pic = (text, bg) => Object.assign(document.createElement('span'), { textContent: text, style: 'display:grid;place-items:center;width:100%;height:100%;background:' + (bg || '#d8c39a') + ';font-size:18px' });
const NAMES = ['Metal', 'Wood', 'Earth', 'Water', 'Fire'];
const GLYPH = ['⚔', '\u{1F33F}', '⛰', '\u{1F4A7}', '\u{1F525}'];

function demo(v = variant()) {
  const words = v === 2 ? { ...EN, ...LONG } : EN;
  const t = (k, p) => { let s = words[k] || k; if (p) for (const [a, b] of Object.entries(p)) s = s.replace('{' + a + '}', b); return s; };
  const view = createDuelHelpView({ t, onClose() {}, onSeeBook() {} });
  const n = v === 1 ? 3 : 5;
  view.update({
    eggsPerTurn: 1, huntPerTurn: 2, counterPct: 50, carryGoal: v === 1 ? 0 : 3,
    elements: NAMES.slice(0, n).map((name, i) => ({ id: ['kim', 'moc', 'tho', 'thuy', 'hoa'][i], name, icon: pic(GLYPH[i], 'none') })),
    art: { steps: [pic('\u{1F0CF}', '#8a6a3a'), pic('\u{1F414}'), pic('\u2694', 'none'), pic('\u231B', 'none')], goal: [pic('\u{1F437}'), pic('\u{1F945}', 'none'), pic('\u{1FA99}', 'none')] },
    combo: { cards: [pic('\u{1F404}'), pic('\u{1F414}'), pic('\u{1F437}')], burst: pic('\u{1F4A5}', 'none') },
  });
  const d = dock(view).el;
  d.style.height = '100vh';
  return d;
}
registerScreen('duelhelp', demo, 'edge');
