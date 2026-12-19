/* Gallery demo of the real Start card view with fake data (?screen=startcard; &v=1 signed in, v=2 invite + several worlds + long English). */
import { createStartcardView } from '../../ui/startcard-view.js';
import { icon, words } from './_fake.js';
import { registerScreen, variant } from './mount.js';

const t = words({
  'game.name': 'MadZoo', 'game.sub': 'Spirit Beast Duel', 'menu.welcome': 'Welcome', 'menu.play': 'Play now', 'menu.login': 'Log in', 'menu.register': 'Create account',
  'menu.googleLogin': 'Log in with Google', 'menu.nameLabel': 'Name in game', 'menu.randomName': 'Random name', 'menu.logout': 'Log out', 'menu.loading': 'Loading…',
  'menu.about': 'About the game', 'menu.aboutHref': '#', 'menu.join': 'Join', 'menu.inviteRegister': 'Sign up for the gift', 'menu.inviteTry': 'Try first', 'menu.featured': '★ ', 'hud.close': 'Close',
});
const noop = () => {};
function logo() {
  const box = document.createElement('div');
  box.className = 'logo game-title';
  [['gt-1', 'MadZoo'], ['gt-2', 'Spirit Beast Duel']].forEach(([cls, text]) => {
    const word = document.createElement('span');
    word.className = 'gt ' + cls;
    word.dataset.text = text;
    const fill = document.createElement('span');
    fill.className = 'gf';
    fill.textContent = text;
    word.append(fill);
    box.append(word);
  });
  return box;
}
function startcardDemo(v = variant()) {
  const view = createStartcardView({ t, tn: t, icon, play: noop, openLogin: noop, openRegister: noop, google: noop, logout: noop, name: noop, dice: noop, joinRoom: noop, haveCode: noop, inviteRegister: noop, inviteTry: noop });
  const nameField = { prefix: '[Guest]', value: 'Sonny', maxLength: 16, diceTitle: 'Random name', hint: { text: '' } };
  const base = {
    phase: 'card', logo: logo(), play: { label: 'Play now', state: 'ready' }, status: { text: 'Join first, invite friends later!' },
    guestHint: 'Sign in to **keep your progress** and your Spirit Beast collection', aboutLink: { label: 'About the game', href: '#' }, nameField,
  };
  view.update({ ...base, ...([
    {},
    { account: { state: 'signed', name: 'Sir Fluffington the Third of the Nine-Tailed Meadow' }, nameField: null, guestHint: '' },
    {
      invite: { who: 'Sir Fluffington the Third invites you', gift: 'A free Ember Fox egg is waiting', registerLabel: 'Sign up for the gift', tryLabel: 'Try first' },
      nameField: { ...nameField, hint: { kind: 'error', text: 'This name is already taken, try another one' } },
      status: { kind: 'error', text: 'The gate is closed right now, please try again in a moment' },
      rooms: [{ id: 'a', name: 'Meadow Home', sub: '12 players', featured: true }, { id: 'b', name: 'A very long world name that goes on and on', sub: '3 players' }, { id: 'c', name: 'Pond', disabled: true }],
    },
  ][v] || {}) });
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.dataset.kind = 'full';
  dock.style.height = '100vh';
  dock.append(view.el);
  return dock;
}
registerScreen('startcard', startcardDemo, 'edge');
