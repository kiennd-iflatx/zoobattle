/**
 * The talk with one friend, a page of the Friends panel: the glue of ui/chat-view.js. Feeds the view from F.said (the messages the
 * server sent for this friend) and turns its callbacks into the same server ops as before (op 'say': a ready phrase or typed text).
 * One page per open talk (what is typed is not kept from one friend to another).
 */
import gameData from '@shared/game-data';
import { CHAT_MAX } from '@shared/config';
import { createChatView } from '../../ui/chat-view.js';
import { pixelIcon } from '../../ui/icons.js';
import { t, tn, shownName } from '../../i18n.js';
import { F, send } from './state.js';
import { ago } from './friends-data.js';

const PHRASES = gameData.homeFriends.chat.phrases;

/** What chat-view.js draws for `friend` ({ userId, name }). */
export function chatData(friend) {
  const mine = F.said && F.said.userId === friend.userId;
  const name = shownName(friend.name);
  return {
    friendName: name,
    friendId: friend.userId,
    loaded: !!mine,
    messages: mine ? F.said.list.map(m => {
      const p = PHRASES.find(x => x.id === m.phrase);
      return { mine: !!m.mine, phrase: m.phrase, text: m.text, at: m.at, ago: ago(m.at), phraseIcon: p ? p.icon : undefined, phraseText: p ? t(`friends.phrase_${p.id}`) : undefined };
    }) : [],
    phrases: PHRASES.map(p => ({ id: p.id, icon: p.icon, text: t(`friends.phrase_${p.id}`) })),
    placeholder: t('friends.typeHere', { name }),
    maxLength: CHAT_MAX,
  };
}

/** @returns { el, update(), destroy() } for the talk with `friend`; `back` / `close` are the header's ‹ and ✕. */
export function createChatPage(friend, { back, close }) {
  const to = friend.userId;
  const view = createChatView({
    t, tn, icon: pixelIcon, back, close,
    sayPhrase: id => send({ op: 'say', userId: to, phrase: id }),
    sendTyped: raw => { const text = String(raw || '').trim(); if (text) send({ op: 'say', userId: to, text }); },
  });
  const update = () => view.update(chatData(friend));
  update();
  return { el: view.el, update, destroy: () => view.destroy() };
}
