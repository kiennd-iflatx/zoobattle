/**
 * Friends in the home game: one small panel at the side (named "Xã hội"). Friends (a tap opens what can be done: visit, challenge, chat), requests,
 * who came to hunt at my home, "Mời bạn"; and, in the same panel, the talk with one friend and the photo album.
 * The screens are pure views (ui/friends-view.js, ui/invitefriend-view.js via ./invite-screen.js, ui/chat-view.js via ./chat-page.js);
 * this file is the glue: the open/close shell (ui/side-shell.js), which page is on screen, and what each button does.
 * A plug-in adds its own tabs to the list through the hook 'friends.tabs' (game/feature-hooks.js): { list() → [{ id, label, dot }],
 * draw(id, host) } fills `host` (a box this file keeps per tab) when its tab is chosen; this file never knows what is in it.
 */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Portal } from '../../portal/index.js';
import { sideShell } from '../../ui/side-shell.js';
import { panel as uiPanel } from '../../ui2/panel.js';
import { createFriendsView } from '../../ui/friends-view.js';
import { pixelIcon } from '../../ui/icons.js';
import { UI } from '../../ui/hud.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import * as Hooks from '../feature-hooks.js';
import { Profile } from '../profile-state.js';
import { F, send, changed, onFriends } from './state.js';
import { listData } from './friends-data.js';
import { createChatPage } from './chat-page.js';
import { challenge } from './challenge.js';
import { openLaunch } from './tease-card.js';

let tab = 'friends', openRow = 0, moreRow = 0, talkTo = null, button = null; // talkTo: the friend the chat is open with
let chat = null, invite = null, albumPage = null, shown = null; // the pages: the talk, the invite screen (loaded on first use), the album's; the one on screen

const hasAlbum = () => !!Hooks.get('album.draw') && !Profile.guest; // (the plug-in is there, and this is an account)
/** A plug-in's tabs (the hook 'friends.tabs'), each with the box its page is drawn into. */
const pages = new Map(); // tab id → its box
let drawn = null; // the plug-in tab last drawn while the panel is open (drawn again only when it is chosen anew)
function extraTabs() {
  const h = Hooks.get('friends.tabs');
  try { return h && typeof h.list === 'function' ? (h.list() || []).filter(x => x && x.id) : []; } catch (e) { console.error(e); return []; }
}
function pageOf(id) {
  let box = pages.get(id);
  if (!box) { box = document.createElement('div'); box.className = 'fr-page'; pages.set(id, box); }
  const h = Hooks.get('friends.tabs');
  if (drawn !== id && h && typeof h.draw === 'function') { drawn = id; try { h.draw(id, box); } catch (e) { console.error(e); } }
  return box;
}
const list = createFriendsView({
  t, tn, icon: pixelIcon,
  close: () => panel.close(),
  openAlbum: () => { tab = 'album'; talkTo = null; render(); },
  setTab: id => { tab = id; drawn = null; panel.refresh(); },
  toggleRow: id => { openRow = openRow === id ? 0 : id; moreRow = 0; panel.refresh(); },
  toggleMore: id => { moreRow = moreRow === id ? 0 : id; panel.refresh(); },
  challenge: id => { panel.close(); challenge(id); },
  fightBack: (id, fightId) => { panel.close(); challenge(id, fightId); },
  visit: (id, name) => { panel.close(); F.going = { id, name }; Network.send(MSG.ZOO_ENTER_WORLD, { ownerId: id }); },
  openPrank: () => { panel.close(); openLaunch(); },
  chat: friend => talk(F.data && F.data.friends.find(x => x.userId === friend.userId)),
  remove: id => gone(id, () => Network.send(MSG.FRIEND_REMOVE, { userId: id })),
  block: id => gone(id, () => send({ op: 'block', userId: id })),
  report: id => gone(id, () => { send({ op: 'block', userId: id, report: true }); UI.toast(t('friends.reported')); }),
  accept: id => answer(id, true),
  decline: id => answer(id, false),
  befriendHost: () => { send({ op: 'ask', here: true }); if (F.data) F.data.host = null; panel.refresh(); },
  openInvite: () => { tab = 'invite'; talkTo = null; render(); },
  setPranksAllowed: on => { Sound.play('click'); F.teasesOff = !on; send({ op: 'off', on: !on }); changed(); },
});
const panel = sideShell({ view: list, render, onOpen: () => send({ op: 'open' }), onClose: shut, button: () => button });
F.isOpen = () => panel.isOpen;
onFriends(() => { if (tab === 'album' && !talkTo) return; panel.refresh(); }); // (the album open: a friend list change never redraws the photos; going back ‹ draws the list fresh)
Network.on('onJoined', () => panel.close());

export function openFriends(from, at) {
  button = from;
  if (panel.isOpen && !at) { panel.close(); return; }
  tab = at === 'album' && !hasAlbum() ? 'friends' : at || 'friends'; openRow = moreRow = 0; F.said = null; drawn = null; dropChat();
  panel.open();
}

/** However the panel is shut: the album's pages go, the talk is dropped. */
function shut() { Hooks.call('album.leave', null); dropChat(); shown = null; drawn = null; }
function dropChat() { talkTo = null; if (chat) { chat.destroy(); chat = null; } if (shown === 'chat') shown = null; }

/* ── What the buttons of the list do ────────────────────── */
function talk(f) {
  if (!f) return;
  dropChat();
  talkTo = f; F.said = null; F.news.unread = Math.max(0, F.news.unread - f.unread); f.unread = 0; send({ op: 'chat', userId: f.userId }); changed();
}
/** The 2-step buttons (remove / block / report) after their second tap: both rows fold. */
function gone(id, run) { openRow = moreRow = 0; run(); panel.refresh(); }
function answer(userId, accept) {
  Network.send(MSG.FRIEND_RESPOND, { userId, accept });
  F.data.incoming = F.data.incoming.filter(x => x.userId !== userId); F.news.requests = F.data.incoming.length; changed();
}

/* ── The pages ──────────────────────────────────────────── */
/** Puts a page's element in the panel's slot. @returns true when it was not there already */
function put(page, el) {
  const slot = panel.root;
  if (slot.firstElementChild !== el) slot.replaceChildren(el);
  const fresh = shown !== page;
  shown = page;
  return fresh;
}

function paintList(shownTab) {
  put('list', list.el);
  const extra = extraTabs(), own = extra.some(x => x.id === shownTab);
  list.update({ ...listData({ tab: shownTab, openRow, moreRow, hasAlbum: hasAlbum(), noChat: Portal.chatDisabled() }), ...(own ? { tab: shownTab, page: pageOf(shownTab) } : {}), extra });
}
function showList() {
  if (tab === 'fights' && F.data && F.news.fights.n) { F.news.fights = { n: 0, held: 0, coins: 0 }; send({ op: 'seen' }); Promise.resolve().then(changed); } // (the dot clears in this very redraw)
  paintList(tab);
}

let loadingInvite = false;
function showInvite() {
  if (!invite) {
    paintList('friends'); // (the list stays on screen while the page loads)
    if (loadingInvite) return;
    loadingInvite = true;
    import('./invite-screen.js').then((m) => {
      loadingInvite = false;
      invite = m.createInvitePage({ back: leaveInvite, close: () => panel.close() });
      if (tab === 'invite' && !talkTo && panel.isOpen) render();
    }).catch((e) => { loadingInvite = false; console.error(e); UI.toast(t('duel.noLoad')); tab = 'friends'; render(); });
    return;
  }
  if (put('invite', invite.el)) invite.show(); else invite.update();
}
function leaveInvite() { tab = 'friends'; if (invite) invite.leave(); render(); }

/** The album, a page of this panel (‹ goes back to the list; game/album, the hook 'album.draw'). */
function showAlbum() {
  if (!albumPage) {
    const host = document.createElement('div');
    const view = uiPanel({ kind: 'side', title: t('album.title'), backLabel: t('friends.back'), closeLabel: t('friends.close'), center: true, onBack: leaveAlbum, onClose: () => panel.close(), body: [host] });
    albumPage = { el: view.el, host };
  }
  put('album', albumPage.el);
  Hooks.call('album.draw', null, albumPage.host, render);
}
function leaveAlbum() { if (Hooks.call('album.back', false)) return; Hooks.call('album.leave', null); tab = 'friends'; render(); }

function showTalk() {
  if (!chat) chat = createChatPage(talkTo, { back: () => { dropChat(); F.said = null; render(); }, close: () => panel.close() });
  put('chat', chat.el);
  chat.update();
}

function render() {
  const inviting = tab === 'invite' && !talkTo, albuming = tab === 'album' && !talkTo && hasAlbum();
  if (tab === 'album' && !albuming && !talkTo) tab = 'friends';
  if (talkTo) showTalk(); else if (albuming) showAlbum(); else if (inviting) showInvite(); else showList();
}
