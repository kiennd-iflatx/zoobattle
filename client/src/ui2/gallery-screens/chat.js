/* Chat (11) demo: theirs, mine, phrase lines with icons, a very long word, empty. */
import { registerScreens } from './mount.js';
import { createChatView } from '../../ui/chat-view.js';
import { hold, icon, words } from './_fake.js';

const W = { 'friends.title': 'Friends', 'friends.back': 'Back', 'friends.close': 'Close', 'friends.send': 'Send', 'friends.sayFirst': 'Say hello to {name}!' };
const phrases = ['Nice outfit!', 'Fight?', 'Wait a sec!', 'Hello!', 'Good luck!', 'Thank you!', 'Come visit me', 'See you later', 'Great duel!', 'Oops', 'Bye'].map((text, i) => ({ id: 'p' + i, text, icon: i % 2 ? 'chat' : null }));

export const screens = {
  chat() {
    const messages = [
      { id: 1, text: 'Card battle?' },
      { id: 2, mine: true, text: 'Wait a sec, hunting Spirit Beasts for a very long time today and I will be right back!' },
      { id: 3, phrase: 'p1', phraseText: 'Fight?' },
      { id: 4, mine: true, phrase: 'p2', phraseText: 'Wait a sec!', ago: '2 min ago' },
      { id: 5, text: 'a_very_long_unbroken_word_that_must_wrap_inside_the_bubble_and_never_push_the_panel_wider' },
    ];
    const v = createChatView({ t: words(W), tn: (k) => k, icon, sayPhrase() {}, sendTyped() {} });
    v.update({ friendName: 'Mit', loaded: true, phrases, messages, placeholder: 'Type a message...', maxLength: 120 });
    return hold(v.el);
  },
  'chat-empty'() {
    const v = createChatView({ t: words(W), tn: (k) => k, icon, sayPhrase() {}, sendTyped() {} });
    v.update({ friendName: 'Mit', loaded: true, phrases, messages: [], placeholder: 'Type a message...' });
    return hold(v.el);
  },
};
registerScreens(screens);
