/**
 * Friends (target 09, contract 09): the list page of the Friends side panel. Pure view: no game, network or storage.
 * Texts come from `t`, data from `update(data)`, every action goes out through a callback. The view keeps no state
 * of its own except the 3-second "Really …?" arming of the remove / block / report buttons (a transient look).
 *
 * createFriendsView({ t, tn, icon, close, openAlbum, setTab, toggleRow, challenge, visit, openPrank, chat, toggleMore,
 *   remove, block, report, accept, decline, befriendHost, fightBack, openInvite, setPranksAllowed })
 *   -> { el, update(data), destroy() }
 *
 * Built only from the kit (panel, tabs, row, avatar, hint, empty, reward, line, switch, button, count). The foot
 * (Invite + gift line + prank switch line) is pinned under the scrolling list.
 * The panel is "Xã hội": besides its own tabs (Bạn bè, Ai tới đánh) it shows tabs a plug-in fills (data `extra`: [{ id, label,
 * dot }], the chosen one's content node in `page`; the view only places that node under the tab row).
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { switchCtl } from '../ui2/controls.js';
import { tabs } from '../ui2/tabs.js';
import { avatarEl, count, line, row as kitRow } from '../ui2/widgets.js';
import { btnGroup, facePin } from '../ui2/parts.js';
import { empty as emptyMark, hint, reward } from '../ui2/kit.js';
import { arm, node, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { pillEl, rowEl } from '../ui2/list.js';

const ARM_MS = 3000;
const MORE = ['remove', 'block', 'report'];
const SURE = { remove: 'friends.removeSure', block: 'friends.blockSure', report: 'friends.reportSure' };

/** Put `kids` into `parent` in this order; touch the DOM only where the order differs. */
function place(parent, kids) {
  const want = kids.filter(Boolean);
  want.forEach((k, i) => {
    if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] || null);
  });
  while (parent.children.length > want.length) parent.lastElementChild.remove();
}

/** One child slot that holds a node passed in by the game (face, beast picture, QR …). */
function hold(slot, pic) {
  const n = node(pic);
  if (n) { if (slot.firstChild !== n || slot.childNodes.length !== 1) slot.replaceChildren(n); }
  else if (slot.firstChild) slot.replaceChildren();
}

/** A kit face with the game's picture inside. */
function face() {
  return avatarEl('span');
}

/** A kit row inside a card; the row is no list item of its own (the card is). */
function cardRow() {
  const r = kitRow({});
  r.el.removeAttribute('role');
  r.el.classList.add('fr-line');
  return r;
}

export function createFriendsView({
  t,
  tn,
  icon,
  close,
  openAlbum,
  setTab,
  toggleRow,
  challenge,
  visit,
  openPrank,
  chat,
  toggleMore,
  remove,
  block,
  report,
  accept,
  decline,
  befriendHost,
  fightBack,
  openInvite,
  setPranksAllowed,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const run = { remove, block, report };

  /* ---------- header: album button, close ---------- */
  const album = button({
    kind: 'icon', glyph: '', icon: pic('photo'), ui: 'friends-album',
    label: t('album.title'), act: 'album', onClick: () => fire(openAlbum),
  });

  /* ---------- body parts ---------- */
  const list = el('div', 'ui-list');
  list.setAttribute('role', 'list');
  const wait = emptyMark({ text: '…' }).el;
  const none = emptyMark({ text: t('friends.none') }).el;
  const noFights = emptyMark({ text: t('friends.noFights') }).el;

  /* Add the home owner (only when visiting a non-friend's home) */
  const hostIcon = pic('add_friend');
  const hostData = (h) => ({
    kind: 'primary', ui: 'friends-befriend-host', icon: hostIcon,
    label: t('friends.befriendHost', { name: h ? h.name : '' }), act: 'befriend',
    onClick: () => fire(befriendHost),
  });
  const hostBtn = button(hostData(null));
  const hostBox = btnGroup({ items: [hostBtn.el] });

  /* Tabs: equal tabs, a red dot on the inactive tab that has news. "Ai tới đánh" only once someone came (or it is chosen);
     a plug-in's tabs (`extra`) after them. */
  const extraOf = (d) => (Array.isArray(d.extra) ? d.extra.filter((x) => x && x.id) : []);
  const tabOf = (d) => (d.tab === 'fights' || extraOf(d).some((x) => x.id === d.tab) ? d.tab : 'friends');
  const tabsData = (d) => {
    const tab = tabOf(d);
    const reqs = Array.isArray(d.incoming) ? d.incoming.length : 0;
    const news = Number(d.news && d.news.fights && d.news.fights.n) || 0;
    const fightsOn = (Array.isArray(d.fights) && d.fights.length > 0) || tab === 'fights';
    return {
      ui: 'friends-tabs',
      even: true,
      items: [
        { id: 'friends', label: t('friends.tabFriends'), selected: tab === 'friends', dot: tab !== 'friends' && reqs > 0 },
        fightsOn ? { id: 'fights', label: t('friends.tabFights'), title: t('friends.tabFights'), selected: tab === 'fights', dot: tab !== 'fights' && news > 0 } : null,
        ...extraOf(d).map((x) => ({ id: x.id, label: x.label || '', title: x.label || '', selected: tab === x.id, dot: tab !== x.id && !!x.dot })),
      ].filter(Boolean),
      onPick: (id) => fire(setTab, id),
    };
  };
  const tabBar = tabs(tabsData({}));

  /* ---------- request rows (keyed by userId) ---------- */
  const reqs = new Map();
  function reqRow(q) {
    let it = reqs.get(q.userId);
    if (!it) {
      const card = rowEl('card', 'div', 'fr-card');
      card.setAttribute('role', 'listitem');
      const r = cardRow();
      const f = face();
      card.append(r.el);
      it = {
        card, r, f,
        ok: button({ kind: 'primary', label: t('friends.accept'), act: 'accept', id: q.userId, onClick: () => fire(accept, q.userId) }),
        no: button({ kind: 'secondary', label: t('friends.decline'), act: 'decline', id: q.userId, onClick: () => fire(decline, q.userId) }),
      };
      reqs.set(q.userId, it);
    }
    hold(it.f, q.face);
    it.r.update({ id: q.userId, avatar: it.f, title: q.name || '', sub: t('friends.wants'), actions: [it.ok.el, it.no.el] });
    setAttr(it.r.el.querySelector('.ui-row-name'), 'title', q.name || '');
    return it.card;
  }

  /* ---------- friend cards (keyed by userId) ---------- */
  const cards = new Map();
  const armed = { id: 0, act: '', timer: 0 };

  function moreData(f, act) {
    const sure = armed.id === f.userId && armed.act === act;
    return {
      kind: sure ? 'primary' : 'ghost', className: 'fr-quiet',
      label: t(sure ? SURE[act] : 'friends.' + act), act, id: f.userId,
      onClick: () => tapMore(f.userId, act),
    };
  }

  function disarm() {
    if (armed.timer) clearTimeout(armed.timer);
    const was = cards.get(armed.id);
    armed.id = 0; armed.act = ''; armed.timer = 0;
    if (was && was.more) for (const a of MORE) was.more[a].update(moreData(was.f, a));
  }

  function tapMore(id, act) {
    if (armed.id === id && armed.act === act) {
      disarm();
      fire(run[act], id);
      return;
    }
    disarm();
    const c = cards.get(id);
    if (!c) return;
    armed.id = id; armed.act = act;
    armed.timer = setTimeout(disarm, ARM_MS);
    c.more[act].update(moreData(c.f, act));
  }

  function actsData(c, f, d) {
    const homeHere = !!d.atHomeOf && d.atHomeOf === f.userId;
    const out = [];
    c.fight.update({
      kind: 'primary', className: 'fr-main', label: t('friends.fight'),
      act: 'challenge', id: f.userId, onClick: () => fire(challenge, f.userId),
    });
    out.push(c.fight);
    if (homeHere) {
      c.go.update({
        kind: 'secondary', className: 'fr-side', label: t('teases.openBtn'),
        act: 'prank', id: f.userId, onClick: () => fire(openPrank),
      });
    } else {
      c.go.update({
        kind: 'secondary', className: 'fr-side', label: t('friends.visit'),
        act: 'visit', id: f.userId, onClick: () => fire(visit, f.userId, f.name),
      });
    }
    out.push(c.go);
    if (!d.noChat) {
      c.talk.update({
        kind: 'secondary', className: 'fr-side', label: t('friends.chat'),
        act: 'chat', id: f.userId, onClick: () => fire(chat, c.f),
      });
      out.push(c.talk);
    }
    c.dots.update({
      kind: 'icon', glyph: '⋯', className: 'fr-dots', label: t('friends.more'),
      act: 'more', id: f.userId, onClick: () => fire(toggleMore, f.userId),
    });
    setAttr(c.dots.el, 'aria-expanded', d.moreRow === f.userId ? 'true' : 'false');
    out.push(c.dots);
    return out;
  }

  function friendCard(f, d) {
    let c = cards.get(f.userId);
    if (!c) {
      const card = rowEl('card', 'div', 'fr-card');
      card.setAttribute('role', 'listitem');
      const head = cardRow();
      const pin = facePin({});
      const unread = count({ text: '' });
      const nem = hint({});
      const textBox = head.el.querySelector('.ui-row-text');
      head.el.setAttribute('role', 'button');
      head.el.tabIndex = 0;
      head.el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); head.el.click(); }
      });
      card.append(head.el);
      c = { card, head, pin, textBox, nem, unread, acts: null, more: null, f };
      cards.set(f.userId, c);
    }
    c.f = f;
    const open = d.openRow === f.userId;
    const moreOpen = open && d.moreRow === f.userId;
    const best = f.best && node(f.best.pic);
    const sc = f.score;
    const scoreText = sc && sc.text ? [sc.me || t('duel.me'), sc.text, sc.them || f.name || ''].join(' ') : '';
    const n = Number(f.unread) || 0;
    if (c.pinOn !== !!f.online || c.pinBadge !== (best || null)) {
      c.pinOn = !!f.online; c.pinBadge = best || null;
      c.pin.update({ online: c.pinOn, badge: c.pinBadge });
    }
    hold(c.pin.el.firstChild, f.face);
    setAttr(c.pin.el, 'title', t(f.online ? 'friends.online' : 'friends.offline'));
    const bd = c.pin.el.querySelector('.ui-facepin-badge');
    if (bd) setAttr(bd, 'title', best ? t('friends.best', { name: f.best.name || '' }) : null);
    c.unread.update({ text: String(n) });
    c.head.update({ id: f.userId, avatar: c.pin.el, title: f.name || '', sub: scoreText, actions: n > 0 ? [c.unread.el] : [] });
    arm(c.head.el, { act: 'row', id: f.userId }, () => fire(toggleRow, c.f.userId));
    setAttr(c.head.el, 'aria-expanded', open ? 'true' : 'false');
    setAttr(c.head.el.querySelector('.ui-row-name'), 'title', f.name || '');

    /* nemesis: 1 = mine (title shows their name), -1 = theirs (title shows my name): green / red */
    if (f.nemesis === 1 || f.nemesis === -1) {
      const who = f.nemesis === 1 ? (f.name || '') : (sc && sc.me) || t('duel.me');
      c.nem.update({ text: t('friends.nemesis', { name: who }), icon: c.nemIco || (c.nemIco = pic('trophy')), tone: f.nemesis === 1 ? 'ok' : 'bad' });
      if (c.nem.el.parentNode !== c.textBox || c.textBox.lastChild !== c.nem.el) c.textBox.append(c.nem.el);
    } else if (c.nem.el.parentNode) c.nem.el.remove();

    /* expanded: the action row (built on first open), then the "⋯" row */
    if (open && !c.acts) {
      c.fight = button({ label: '-' });
      c.go = button({ label: '-' });
      c.talk = button({ label: '-' });
      c.dots = button({ kind: 'icon', glyph: '⋯', label: '-' });
      c.acts = btnGroup({});
      c.acts.el.classList.add('fr-acts');
    }
    if (c.acts) {
      if (open) c.acts.update({ items: actsData(c, f, d).map((b) => b.el) });
      if (open && c.acts.el.parentNode !== c.card) c.card.append(c.acts.el);
      else if (!open && c.acts.el.parentNode) c.acts.el.remove();
    }
    if (moreOpen && !c.more) {
      c.more = {};
      for (const a of MORE) c.more[a] = button(moreData(f, a));
      c.moreBox = btnGroup({ items: MORE.map((a) => c.more[a].el) });
      c.moreBox.el.classList.add('fr-more');
    }
    if (c.more) {
      if (moreOpen) for (const a of MORE) c.more[a].update(moreData(f, a));
      if (moreOpen && c.moreBox.el.parentNode !== c.card) c.card.append(c.moreBox.el);
      else if (!moreOpen && c.moreBox.el.parentNode) c.moreBox.el.remove();
    }
    if (!moreOpen && armed.id === f.userId) disarm();
    return c.card;
  }

  /* ---------- fight rows (keyed by fight id), all in one card ---------- */
  const fightBox = rowEl('card', 'div', 'fr-card');
  fightBox.setAttribute('role', 'list');
  const fights = new Map();
  function fightRow(g) {
    let it = fights.get(g.id);
    if (!it) {
      const r = cardRow();
      r.el.setAttribute('role', 'listitem');
      it = {
        r, f: face(),
        coinIco: pic('coin'),
        coins: reward({ tone: 'coin' }),
        back: button({ label: '-' }),
        done: pillEl('span', '', t('friends.avenged')),
      };
      fights.set(g.id, it);
    }
    hold(it.f, g.face);
    it.coins.update({ tone: 'coin', icon: it.coinIco, text: g.coinsText || '' });
    it.back.update({
      kind: 'primary', label: t('friends.fightBack'), act: 'fightback', id: g.id,
      onClick: () => fire(fightBack, g.userId, g.id),
    });
    const acts = [];
    if (g.coins > 0 && g.coinsText) acts.push(it.coins.el);
    acts.push(g.avenged ? it.done : it.back.el);
    const sub = [t(g.won ? 'friends.theyWon' : 'friends.heldOff'), g.agoText || ''].filter(Boolean).join(' · ');
    it.r.update({ id: g.id, avatar: it.f, title: g.name || '', sub, actions: acts });
    return it.r.el;
  }

  /* ---------- foot: Invite (wide main) + gift line, prank switch ---------- */
  const invite = button({
    kind: 'primary', ui: 'friends-invite', icon: pic('add_friend'),
    label: t('friends.invite'), act: 'invite', onClick: () => fire(openInvite),
  });
  const gift = hint({ text: t('friends.inviteGift') }).el;
  const swData = (d) => ({
    ui: 'friends-prank-switch', label: t('teases.offLabel'), checked: !d.teasesOff,
    onChange: (on) => { setText(swWord, t(on ? 'teases.swOn' : 'teases.swOff')); fire(setPranksAllowed, on); },
  });
  const sw = switchCtl(swData({}));
  const swWord = el('span', 'ui-hint', '');
  const swBox = el('span', 'ui-hrow');
  swBox.append(swWord, sw.el);
  const prank = line({ label: t('teases.offLabel'), control: swBox });
  prank.setAttribute('title', t('teases.swTip'));

  const footBox = el('div', 'ui-stack');

  /* ---------- the panel ---------- */
  const shell = {
    kind: 'side',
    ui: 'friends',
    closeUi: 'friends-close',
    title: t('friends.title'),
    closeLabel: t('friends.close'),
    center: true,
    onClose: () => fire(close),
  };
  const frame = panel({ ...shell, actions: [], body: [list] });
  let shown = '';

  /** The foot holds Invite + gift line + the prank switch, only on the Friends tab once data arrived. */
  function frameData(d) {
    const tab = tabOf(d);
    const footOn = !!d.ready && tab === 'friends';
    const friendsN = Array.isArray(d.friends) ? d.friends.length : 0;
    const key = (footOn ? 'F' : '-') + (d.hasAlbum ? 'A' : '-') + (friendsN >= 1 ? 'P' : '-');
    if (key === shown) return;
    shown = key;
    place(footBox, [invite.el, gift, friendsN >= 1 ? prank : null]);
    frame.update({ ...shell, actions: d.hasAlbum ? [album] : [], body: [list], foot: footOn ? [footBox] : [] });
  }

  function render(d) {
    frameData(d);
    const tab = tabOf(d);
    if (tab !== 'friends' && tab !== 'fights') { // a plug-in's tab: its own page, whether the friends have come or not (a guest too)
      tabBar.update(tabsData(d));
      place(list, [tabBar.el, node(d.page) || wait]);
      return;
    }
    const tabsOn = (Array.isArray(d.fights) && d.fights.length > 0) || tab === 'fights' || extraOf(d).length > 0;
    if (tabsOn) tabBar.update(tabsData(d));
    if (!d.ready) { place(list, tabsOn ? [tabBar.el, wait] : [wait]); return; }
    const friends = Array.isArray(d.friends) ? d.friends : [];
    const fightList = Array.isArray(d.fights) ? d.fights : [];
    const incoming = Array.isArray(d.incoming) ? d.incoming.slice(0, 20) : [];
    const kids = [];
    if (tabsOn) kids.push(tabBar.el);
    if (tab === 'friends' && d.host) { hostBtn.update(hostData(d.host)); kids.push(hostBox.el); }
    if (tab === 'friends') {
      const seenR = new Set();
      for (const r of incoming) { seenR.add(r.userId); kids.push(reqRow(r)); }
      for (const [id] of reqs) if (!seenR.has(id)) reqs.delete(id);
      const seenF = new Set();
      for (const f of friends) { seenF.add(f.userId); kids.push(friendCard(f, d)); }
      for (const [id] of cards) {
        if (!seenF.has(id)) { if (armed.id === id) disarm(); cards.delete(id); }
      }
      if (!incoming.length && !friends.length) kids.push(none);
    } else {
      const seen = new Set();
      const rowsEl = [];
      for (const g of fightList) { seen.add(g.id); rowsEl.push(fightRow(g)); }
      for (const [id] of fights) if (!seen.has(id)) fights.delete(id);
      place(fightBox, rowsEl);
      kids.push(fightList.length ? fightBox : noFights);
    }
    place(list, kids);
    sw.update(swData(d));
    setText(swWord, t(d.teasesOff ? 'teases.swOff' : 'teases.swOn'));
  }

  loadFeature('friends').catch(() => {});

  function update(data) {
    render(data && typeof data === 'object' ? data : {});
  }

  function destroy() {
    if (armed.timer) clearTimeout(armed.timer);
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
