/* Gallery demo of the Quests panel: the real view with fake data (alone at /ui-gallery.html?screen=quests[&view=today|week|rank|empty]). */
import { registerScreen } from './mount.js';
import { pixelIcon } from '../../ui/icons.js';
import { createQuestsView } from '../../ui/quests-view.js';

const WORDS = { 'homequest.title': 'Quests', 'homequest.close': 'Close', 'homequest.claim': 'Claim', 'homequest.open': 'Open', 'homequest.loading': 'Loading the board...' };
const icon = (name) => pixelIcon(name) || pixelIcon('star');
const tabs = (on) => [['today', 'Today'], ['week', 'Week'], ['rank', 'Rank']].map(([id, label]) => ({ id, label, on: id === on, dot: id === 'week' }));
const task = (id, text, state, n, need, reward, extra = {}) => ({ id, icon: 'star', text, state, n, need, reward, ...extra });

const gift = { state: 'ready', text: 'Daily check-in gift', note: 'Day 3 streak', claimText: '300', tooltip: '',
  days: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ number: 'Day ' + n, coins: String(n * 100), past: n < 3, now: n === 3 })) };

const VIEWS = {
  today: { tabs: tabs('today'), view: 'today', gift, rows: [
    task('win', 'Win 1 hunt', 'ready', 1, 1, '50'),
    task('pen', 'Collect coins in the pen three times, then ride the Ancient Cloud-Walking Qilin', 'todo', 1, 3, '30', { tappable: true }),
    task('ride', 'Finish a Cloud Race', 'claimed', 1, 1, '40'),
    task('chest', 'Open the treasure', 'ready', 1, 1, '', { box: true }),
    task('later', 'Come back tomorrow', 'wait', 0, 1, '20', { when: 'Opens in 3 hours' }),
    task('bonus', 'All done today', 'todo', 2, 5, '100'),
  ] },
  week: { tabs: tabs('week'), view: 'week', rows: [
    task('w1', 'Win 5 hunts', 'todo', 3, 5, '200'), task('w2', 'Collect coins in the pen 3 times', 'todo', 1, 3, '150'),
    task('w3', 'Duel 3 different friends', 'ready', 3, 3, '250'),
  ], leftNote: '3 days left' },
  rank: { tabs: tabs('rank'), view: 'rank', rank: { lastWeek: 'Last week: 4th', grade: 'Grade: Silver', gradeNext: '3 more wins to Gold', rows: [
    { rank: '1', name: 'Nana', points: '12 wins' }, { rank: '2', name: 'A_very_long_player_name_that_must_be_cut_with_dots', points: '9 wins' },
    { rank: '3', name: 'Me', points: '7 wins', me: true }, { rank: '4', name: 'Mimi', points: '5 wins' } ] } },
  empty: { tabs: tabs('rank'), view: 'rank', rank: { empty: 'Nobody on the board yet', rows: [] } },
};

/** The real Quests view with fake data. */
function questsDemo(name = 'today') {
  const v = createQuestsView({ t: (k) => WORDS[k] || k, tn: (k) => k, icon, onTab: () => {}, onClaim: () => {}, onRow: () => {}, onClose: () => {} });
  v.update(VIEWS[name] || VIEWS.today);
  return v.el;
}

registerScreen('quests', () => questsDemo(new URLSearchParams(location.search).get('view') || 'today'), 'edge');
