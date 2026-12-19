/**
 * Friends in the home game (shared/config HOME_FRIENDS), the client's side of the plug-in: the button in the top row, there
 * once the newcomer's quests are over (or a friend or a request is there), with a red dot for what waits; the invite link a page
 * was opened with; "Về nhà" in another's home; on joining, one small strip when the home was fought over or a flag stands on its roof (./flags.js). The panel
 * (./panel.js) is downloaded when first opened. Server and how to remove it: server/src/home-friends/plugin.js.
 */
import './home-friends.css';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { fresh } from '../../fresh-import.js';
import { Network } from '../../network.js';
import { Auth } from '../../auth.js';
import { Profile } from '../profile-state.js';
import { Social } from '../social.js';
import { takeLinkCode, pendingCode, forgetCode } from '../invite-link.js';
import { HudBar } from '../../ui/hud-registry.js';
import { UI } from '../../ui/hud.js';
import { btn, el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatBig } from '../../ui/big-number.js';
import { t, tn, textOf, shownName } from '../../i18n.js';
import * as Hooks from '../feature-hooks.js';
import { F, send, changed, onFriends } from './state.js';

const STRIP_MS = 14000;
const loadPanel = fresh(() => import('./panel.js')), loadFlags = fresh(() => import('./flags.js')), loadList = fresh(() => import('./flag-list.js'));
const loadTeases = fresh(() => import('./teases.js')), loadCard = fresh(() => import('./tease-card.js'));

function start() {
  // the duel's flat pictures ask (game/duel/stache.js): my beast that wears a prank moustache
  Hooks.define('prank.stache', id => !!(F.myStache && F.myStache.species === id && F.myStache.until > Date.now()));
  /* ── The button ── */
  const open = async tab => {
    hideStrip();
    try { (await loadPanel()).openFriends(button.el, tab); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); }
  };
  Hooks.define('friends.open', tab => { open(tab); return true; }); // (the photo album's ways in: the wall photo, the duo card)
  const button = HudBar.define({ id: 'friends', order: 55, icon: '👥', label: t('friends.title'), onClick: () => open(), visible: () => Profile.online && F.news.known });
  const dot = el('i', 'hf-dot');
  dot.hidden = true;
  button.el.append(dot);
  const refresh = () => {
    const n = F.news;
    dot.hidden = !(n.requests || n.unread || n.fights.n);
    button.setVisible(Profile.online && n.known);
  };
  onFriends(refresh);
  let asked = false; // the friend list (who my friends are by name: the plaza map's dots, the tap card) is asked once when the profile arrives
  Profile.on(() => { refresh(); if (!asked && Profile.online) { asked = true; Network.send(MSG.FRIEND_LIST, {}); } });

  Network.on('onHomeFriends', d => {
    if (!d) return;
    const n = F.news;
    if (d.op === 'news') { F.news = { known: n.known || d.known, requests: d.requests, unread: d.unread, fights: d.fights }; if (arrived && d.flags) showFlag(d.flags); else if (arrived && d.fights.n) showStrip(d.fights); arrived = false; }
    else if (d.op === 'state') { F.data = d; F.teasesOff = !!d.teasesOff; n.requests = d.incoming.length; n.unread = d.friends.reduce((a, f) => a + f.unread, 0); }
    else if (d.op === 'chat') F.said = { userId: d.userId, list: d.list };
    else if (d.op === 'said') said(d);
    else if (d.op === 'no') { UI.toast(textOf(d)); if (list) list.flagsChanged(); loadedCard(c => c.minesChanged()); }
    else if (d.op === 'planted') showFlag({ n: 1, name: d.name });
    else if (d.op === 'teases') teases(d);
    else if (d.op === 'statue-fell') loadTeases().then(m => m.fell()).catch(e => console.error(e));
    else if (d.op === 'teased') putStrip('mask', t('teases.teasedLive', { name: d.name }));
    else if (d.op === 'patted') { putStrip('heart', t('teases.patted', { name: d.name })); loadTeases().then(m => m.hearts([d.species])).catch(e => console.error(e)); }
    else if (d.op === 'flags') roof(d);
    changed();
  });
  function said(d) {
    if (F.said && F.said.userId === d.userId) { F.said.list.push(d); if (!d.mine) send({ op: 'chat', userId: d.userId }); return; } // (looked at: read)
    if (d.mine) return;
    F.news.unread++;
    const f = F.data && F.data.friends.find(x => x.userId === d.userId);
    if (f) f.unread++;
  }
  Network.on('onFriendList', list => {
    if (!list || !list.friends) return;
    Social.setFriends(list); // (the one place the client keeps the friend names: Social.isFriendName)
    const ids = new Map(list.friends.map(f => [f.userId, f.online])), was = F.data;
    F.news.requests = list.incoming.length;
    if (ids.size || list.incoming.length) F.news.known = true;
    if (was) {
      const same = was.friends.length === ids.size && was.friends.every(f => ids.has(f.userId)) && was.incoming.length === Math.min(list.incoming.length, 20);
      for (const f of was.friends) f.online = !!ids.get(f.userId);
      if (!same && F.isOpen()) send({ op: 'open' });
    }
    changed();
  });
  Network.on('onHomeQuest', d => { if (d && d.op === 'state' && !d.intro && !F.news.known && !Profile.guest) { F.news.known = true; changed(); } }); // the newcomer's scenario is over

  /* ── Answers to what I asked ── */
  Network.on('onGameResult', r => {
    if (!r || r.op !== 'referral') return; // ('friend': multiplayer.js says it)
    if (F.entering) { if (r.ok) forgetCode(); F.entering(r); return; } // a code typed on the invite screen answers there
    const code = pendingCode();
    if (r.ok) { forgetCode(); UI.toast(t('friends.welcome', { name: shownName(r.inviter.name), coins: formatBig(gameData.rewards.referral.welcome.coins) })); }
    else if (r.final) { forgetCode(); if (code) send({ op: 'ask', code }); } // no newcomer any more: a plain request to the one who sent the link
  });
  takeLinkCode();

  /* ── The flags on the roof ── */
  let flags = null, list = null, told = null; // the two modules, once there is a flag; the last that was told of this home's
  async function roof(d) {
    told = d;
    if (!d.n && !flags) return;
    try {
      const first = !flags;
      flags = await loadFlags();
      if (first) flags.onRoofTap(async () => { try { list = await loadList(); list.openFlags(); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); } });
      if (told !== d) return; // (another home meanwhile, or newer ones)
      flags.setFlags(d);
      if (list) list.flagsChanged();
    } catch (e) { console.error(e); }
  }
  Network.on('onJoined', () => { told = null; if (flags) flags.setFlags(null); if (list) list.closeFlags(); F.teases = null; teasesOn = false; chip.hidden = true; loadedTeases(m => m.setTeases(null)); loadedCard(c => { c.closeMine(); c.closeLaunch(); }); });

  /* ── What friends left at the home: the statue, pranks, the picture on the wall, pats (./teases.js, ./tease-card.js) ── */
  let teasesOn = false; // the world side was loaded (it is only for a home that has something)
  const loadedTeases = fn => { if (teasesOn) loadTeases().then(fn).catch(e => console.error(e)); };
  const loadedCard = fn => { if (cardOn) loadCard().then(fn).catch(e => console.error(e)); };
  let cardOn = false;
  const chip = btn('', () => { cardOn = true; loadCard().then(c => c.openMine(chip)).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); }); }, 'hf-strip hf-prank');
  chip.hidden = true;
  document.body.append(chip);
  Network.on('onJoined', data => { // my moustached beast walks beside me in Sở Thú too
    const m = F.myStache;
    if (m && !(data.meta && data.meta.isWorld) && m.until > Date.now()) loadTeases().then(x => Network.whenJoined(() => x.stachePets(m.species))).catch(e => console.error(e));
  });
  function teases(d) {
    F.teases = d;
    if (d.mine) { F.teasesOff = !!d.off; F.myStache = d.prank && d.prank.kind === 'stache' ? { species: d.prank.species, until: Date.now() + d.prank.left } : null; }
    const any = d.statue || d.prank || d.photo;
    if (any || teasesOn) { teasesOn = true; loadTeases().then(m => { m.onOpenCard(() => { cardOn = true; loadCard().then(c => c.openMine(chip)); }); m.setTeases(d); }).catch(e => console.error(e)); }
    const own = d.mine && (d.statue || d.prank);
    chip.hidden = !own;
    if (own) {
      const inner = el('span', 'hf-in');
      inner.append(pixelIcon(d.prank ? 'mask' : 'taunt'), el('span', '', d.prank ? t('teases.chipPrank', { what: t(`teases.kind_${d.prank.kind}`) }) : t('teases.chipStatue', { name: d.statue.name })), el('b', 'hf-fix', t('teases.chipFix')));
      chip.replaceChildren(inner);
    }
    loadedCard(c => c.minesChanged());
    for (const f of d.fresh || []) {
      if (f.kind === 'statue') putStrip('taunt', t('teases.freshStatue', { name: f.name }));
      else if (f.kind === 'prank') putStrip('mask', t('teases.freshPrank', { name: f.name, what: t(`teases.hit_${f.prank}_${f.name.length % 3}`) }));
      else if (f.kind === 'pet') { putStrip('heart', tn('teases.freshPet', f.n, { name: f.name })); setTimeout(() => loadedTeases(m => m.hearts(d.fresh.filter(x => x.kind === 'pet').map(x => x.species))), 4000); }
    }
  }


  /* ── In another's home ── */
  let arrived = true; // the page's first join: what happened meanwhile is told once
  const goBack = () => { if (Profile.guest) location.assign(location.pathname); else Network.send(MSG.ZOO_ENTER_WORLD, { mine: true }); };
  const backSpec = { icon: 'house', label: t('friends.goHome'), onClick: goBack }; // (Về nhà: the HUD row's, only in another's home)
  Network.on('onJoined', data => {
    const me = Auth.getUser(), owner = data.meta && data.meta.isWorld ? data.meta.worldOwnerId : null, there = owner > 0 && !(me && me.id === owner);
    const name = !there ? '' : F.going && F.going.id === owner ? F.going.name : shownName(data.meta.worldOwnerName) || '', new_ = there && !(F.host && F.host.id === owner);
    F.host = there ? { id: owner, name } : null;
    F.said = F.data = null;
    HudBar.setPlace('visitHome', there ? backSpec : null);
    document.body.classList.toggle('visiting', there);
    if (new_ && name) UI.toast(t('friends.atHome', { name }));
    const code = pendingCode();
    if (code && !(data.profile && data.profile.guest)) Network.send(MSG.REFERRAL_CLAIM, { code });
    changed();
  });

  /* ── "2 người tới đánh…" ── */
  let strip = null, stripTimer = 0;
  function hideStrip() { clearTimeout(stripTimer); if (strip) strip.remove(); strip = null; }
  function showStrip({ n, held, coins }) {
    const paid = coins ? [el('b', '', `+${formatBig(coins)}`), pixelIcon('coin')] : [];
    putStrip('shield', t(held ? 'friends.strip' : 'friends.stripNone', { n, held }), paid);
  }
  /** "Bi vừa cắm cờ nhà bạn!" */
  const showFlag = ({ n, name }) => putStrip('arena', n > 1 ? tn('friends.flagStripMore', n) : t('friends.flagStrip', { name }));
  function putStrip(icon, text, more = []) {
    hideStrip();
    strip = btn('', () => open('fights'), 'hf-strip');
    const inner = el('span', 'hf-in');
    inner.append(pixelIcon(icon), el('span', '', text), ...more);
    strip.append(inner);
    document.body.append(strip);
    stripTimer = setTimeout(hideStrip, STRIP_MS);
  }
}

start();
