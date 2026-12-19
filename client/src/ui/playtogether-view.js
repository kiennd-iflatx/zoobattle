/**
 * Play together (target 19, contract 19). Pure view: no game, network, sound or storage.
 * Three small surfaces that live at different times (the target draws them together only to illustrate):
 *   A. the interact panel ("Tương tác" band + ✕; the other player's name and the reason line; "Chào nhau" 6 kinds,
 *      "Đi cùng" 3 kinds): a bottom sheet on a phone held upright, a right side panel everywhere else
 *   B. the invitation card at the top centre under the HUD (an invitation to me: Accept / Decline; my own waiting
 *      invitation: Cancel); it never covers the sheet (the sheet's scroll area shrinks by the card's height)
 *   C. the link bar while I am tied to someone (sentence, clock, hint, wide release button): the sheet's footer
 *      while the sheet is open on a phone upright, else a bar at the bottom centre
 * Texts come from `t`, data from `update(data)`, every action goes out through a callback.
 *
 * createPlayTogetherView({ t, tn, icon, invite, closeCard, accept, decline, cancel, release })
 *   -> { el, parts: { card, invite, link }, update(data), destroy() }
 *
 * `el` is a click-through layer that holds the three surfaces; each part keeps working on its own.
 *
 * update(data):
 *   card     null (closed) or { name, friend, why, kinds: [{ kind, name, icon, group, off }], extra?: [node] }
 *            `extra`: sections other plug-ins add at the end of the card (their own nodes, placed in this order)
 *            `why` is a reason key (piCloser, piBusy, piCarrying, piCarried, piTrainLead, piTrainIn, piHolding, with or
 *            without `social.`) or ready text; `icon` is a node, a pack icon name or the kind's emoji key.
 *   incoming [{ inviteId, fromName, kindName, kindIcon, kind, secondsTotal, secondsLeft }] oldest first
 *   outgoing [{ inviteId, toName, kindName, kindIcon, kind, secondsTotal, secondsLeft }]
 *   hasKeyboard  bool: key badges Y / N on Accept / Decline, the key hint on the link bar
 *   link     null or { kind: 'hold_hand' | 'piggyback' | 'train', role: 'lead' | 'follow', who, size, kindIcon, maxSecLeft }
 * The invitation bar runs by CSS from the data (no timer in the view).
 */
import { card } from '../ui2/card.js';
import { button } from '../ui2/button.js';
import { section, timebar } from '../ui2/widgets.js';
import { same, setAttr, setText, snap } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { rowEl } from '../ui2/list.js';

/* Pack icons (ui-packs/v1/icons) by kind id and by the kind's emoji key from game-data. */
const KIND_ICON = {
  handshake: 'handshake', highfive: 'highfive', hug: 'hug', dance: 'dance', photo: 'camera',
  animal_greet: 'pawprint', hold_hand: 'holdhands', piggyback: 'piggyback', train: 'train',
};
const EMOJI_ICON = {
  '\u{1F91D}': 'handshake', '\u270B': 'highfive', '\u{1F917}': 'hug', '\u{1F483}': 'dance', '\u{1F4F8}': 'camera',
  '\u{1F43E}': 'pawprint', '\u{1F6B6}': 'holdhands', '\u{1F392}': 'piggyback', '\u{1F682}': 'train',
};
const GROUPS = ['greet', 'together'];
const GROUP_TITLE = { greet: 'social.piGreet', together: 'social.piTogether' };
const REASONS = ['piCloser', 'piBusy', 'piCarrying', 'piCarried', 'piTrainLead', 'piTrainIn', 'piHolding'];

/** Show or hide a node by the hidden attribute (no write when it already matches). */
function show(n, on) {
  if (n.hidden !== !on) n.hidden = !on;
}

/** Put `kids` into `parent` in this order; touch the DOM only where the order differs. */
function place(parent, kids) {
  const want = kids.filter(Boolean);
  want.forEach((k, i) => {
    if (parent.childNodes[i] !== k) parent.insertBefore(k, parent.childNodes[i] || null);
  });
  while (parent.childNodes.length > want.length) parent.lastChild.remove();
}

/** One child slot that holds a picture node. */
function hold(slot, pic) {
  if (pic && pic.nodeType) {
    if (slot.firstChild !== pic || slot.childNodes.length !== 1) slot.replaceChildren(pic);
  } else if (slot.firstChild) slot.replaceChildren();
}

function clock(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

export function createPlayTogetherView({ t, tn, icon, invite, closeCard, accept, decline, cancel, release }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };

  /* Pictures: one node per name, made once (a node can only stand in one place, so each slot asks its own). */
  const pics = new Map();
  const pic = (slot, v, kind) => {
    if (v && v.nodeType) return v;
    const name = (kind && KIND_ICON[kind]) || EMOJI_ICON[v] || (typeof v === 'string' && v ? v : null);
    if (!name || typeof icon !== 'function') return null;
    const key = slot + ':' + name;
    if (!pics.has(key)) pics.set(key, icon(name));
    return pics.get(key);
  };

  const root = el('div', 'pt-layer');
  root.setAttribute('data-ui', 'playtogether');
  /* ---------- A. the action card over the other player's head ---------- */
  const nameEl = el('span', 'pt-name');
  const whyEl = el('span', 'pt-why');
  const who = el('p', 'pt-who');
  who.append(nameEl, whyEl);
  const closeBtn = button({
    kind: 'icon', glyph: '\u2715', className: 'ui-x', label: t('social.close'),
    act: 'close', ui: 'play-close', onClick: () => fire(closeCard),
  });
  const kindsBox = {};
  const groups = {};
  for (const g of GROUPS) {
    kindsBox[g] = el('div', 'pt-kinds');
    groups[g] = section({ title: t(GROUP_TITLE[g]), body: [kindsBox[g]] });
    groups[g].el.classList.add('pt-group');
  }
  const groupsEl = el('div', 'pt-groups');
  const extraEl = el('div', 'pt-extra'); // the sections other plug-ins put at the end of the card (`card.extra`: nodes they own), pinned under the scroll: always seen
  const scroll = el('div', 'pt-scroll');
  scroll.append(who, groupsEl);
  const sheetFoot = el('div', 'pt-sheet-foot');
  const actCard = card({ section: true, ui: 'play-card', title: t('social.piTitle'), band: true, action: closeBtn.el, content: [scroll, extraEl, sheetFoot] });
  actCard.el.classList.add('pt-card', 'pt-act');
  const kindBtns = new Map();

  const kindData = (k) => ({
    kind: 'tile',
    label: k.name || '',
    title: k.name || '',
    icon: pic('kind', k.icon, k.kind),
    className: 'pt-kind' + (k.off ? ' pt-off' : ''),
    act: 'kind',
    id: k.kind,
    ui: 'play-kind',
    onClick: () => fire(invite, k.kind),
  });

  let lastA = null;

  function why(v) {
    if (v == null || v === '') return '';
    const key = String(v).replace(/^social\./, '');
    return REASONS.includes(key) ? t('social.' + key) : String(v);
  }

  function renderA(a) {
    setText(nameEl, a.friend ? t('social.piNameFriend', { name: a.name || '' }) : (a.name || ''));
    const reason = why(a.why);
    setText(whyEl, reason);
    show(whyEl, !!reason);
    const kinds = Array.isArray(a.kinds) ? a.kinds : [];
    const seen = new Set();
    const per = { greet: [], together: [] };
    for (const k of kinds) {
      if (!k || k.kind == null || seen.has(k.kind)) continue;
      seen.add(k.kind);
      let b = kindBtns.get(k.kind);
      if (!b) { b = button(kindData(k)); kindBtns.set(k.kind, b); }
      else b.update(kindData(k));
      setAttr(b.el, 'aria-disabled', k.off ? 'true' : null);
      (per[k.group === 'together' ? 'together' : 'greet']).push(b.el);
    }
    for (const [id, b] of kindBtns) if (!seen.has(id)) { b.el.remove(); kindBtns.delete(id); }
    for (const g of GROUPS) place(kindsBox[g], per[g]);
    place(groupsEl, GROUPS.filter((g) => per[g].length).map((g) => groups[g].el));
  }

  function updateA(a) {
    const open = !!(a && typeof a === 'object');
    show(actCard.el, open);
    place(extraEl, open && Array.isArray(a.extra) ? a.extra.filter((n) => n && n.nodeType) : []);
    if (!open) { lastA = null; return; }
    const shape = { name: a.name, friend: !!a.friend, why: a.why == null ? null : a.why, kinds: a.kinds };
    if (!lastA || !same(lastA, snap(shape))) {
      renderA(a);
      lastA = snap(shape);
    }
  }

  /* ---------- B. invitation cards at the top centre ---------- */
  function block(sideName) {
    const ico = el('span', 'pt-ico');
    const text = el('span', 'pt-text');
    const kindEl = el('b', 'pt-kindname');
    const line = el('p', 'pt-line');
    line.append(ico, text, kindEl);
    const bar = timebar({ value: 1 });
    bar.el.classList.add('pt-bar');
    const more = el('span', 'pt-more');
    const row = rowEl('wrap', 'div', 'pt-row');
    const wrap = el('div', 'pt-block pt-block-' + sideName);
    wrap.append(line, bar.el, row);
    return { wrap, ico, text, kindEl, bar, more, row, key: '', tick: '' };
  }
  const inB = block('in');
  const outB = block('out');
  const keyY = el('kbd', 'pt-key', 'Y');
  const keyN = el('kbd', 'pt-key', 'N');
  keyY.setAttribute('aria-hidden', 'true');
  keyN.setAttribute('aria-hidden', 'true');
  let firstIn = null;
  let firstOut = null;
  const acceptData = (kb) => ({
    kind: 'secondary', label: kb ? [t('social.accept'), keyY] : t('social.accept'), ariaLabel: t('social.accept'),
    className: 'pt-answer', act: 'accept', ui: 'play-accept',
    onClick: () => { if (firstIn) fire(accept, firstIn.inviteId); },
  });
  const declineData = (kb) => ({
    kind: 'secondary', label: kb ? [t('social.decline'), keyN] : t('social.decline'), ariaLabel: t('social.decline'),
    className: 'pt-answer', act: 'decline', ui: 'play-decline',
    onClick: () => { if (firstIn) fire(decline, firstIn.inviteId); },
  });
  const acceptBtn = button(acceptData(false));
  const declineBtn = button(declineData(false));
  const cancelBtn = button({
    kind: 'secondary', label: t('social.icCancel'), className: 'pt-answer', act: 'cancel', ui: 'play-cancel',
    onClick: () => { if (firstOut) fire(cancel, firstOut.inviteId); },
  });
  const waitEl = el('span', 'pt-wait', t('social.icWaiting'));
  /* "+N more" stands left of the answers when the card has room, above them when it has not */
  const answers = el('div', 'pt-btns');
  answers.append(acceptBtn.el, declineBtn.el);
  inB.row.append(inB.more, answers);
  const waitBox = el('div', 'pt-waitbox');
  waitBox.append(waitEl, outB.more);
  outB.row.append(waitBox, cancelBtn.el);
  const invCard = card({ dock: 'top', section: true, ui: 'play-invite', content: [inB.wrap, outB.wrap] });
  invCard.el.classList.add('pt-card', 'pt-inv');
  let kbd = null;

  function fillBlock(b, c, count, textKey, nameField, moreKey) {
    show(b.wrap, !!c);
    if (!c) { b.key = ''; b.tick = ''; return; }
    hold(b.ico, pic(b === inB ? 'in' : 'out', c.kindIcon, c.kind));
    setText(b.text, t(textKey, { name: c[nameField] || '' }));
    setText(b.kindEl, c.kindName || '');
    const n = count - 1;
    setText(b.more, n > 0 ? t(moreKey, { n }) : '');
    show(b.more, n > 0);
    /* The bar empties by CSS over the time left; it is restarted once per whole second at most, so a game
       that feeds secondsLeft every frame does not write every frame. */
    const total = Number(c.secondsTotal) > 0 ? Number(c.secondsTotal) : 0;
    const left = Math.max(0, Math.min(total, Number(c.secondsLeft) || 0));
    const key = String(c.inviteId);
    const tick = key + ':' + Math.ceil(left);
    if (tick !== b.tick) {
      b.bar.update({ value: total ? left / total : 0, seconds: left });
      b.key = key;
      b.tick = tick;
    }
  }

  function updateB(d) {
    const ins = Array.isArray(d.incoming) ? d.incoming : [];
    const outs = Array.isArray(d.outgoing) ? d.outgoing : [];
    firstIn = ins[0] || null;
    firstOut = outs[0] || null;
    const kb = !!d.hasKeyboard;
    if (kb !== kbd) { acceptBtn.update(acceptData(kb)); declineBtn.update(declineData(kb)); kbd = kb; }
    fillBlock(inB, firstIn, ins.length, 'social.icInvitesYou', 'fromName', 'social.icMoreIn');
    fillBlock(outB, firstOut, outs.length, 'social.icYouInvite', 'toName', 'social.icMoreOut');
    show(invCard.el, !!(firstIn || firstOut));
  }

  /* ---------- C. the link bar at the bottom centre ---------- */
  const linkIco = el('span', 'pt-ico');
  const linkText = el('span', 'pt-text');
  const linkClock = el('span', 'pt-clock');
  const linkLine = el('p', 'pt-line');
  linkLine.append(linkIco, linkText, linkClock);
  const hint = el('p', 'pt-hint');
  let linkNow = null;
  const releaseData = (label) => ({
    kind: 'secondary', label, icon: pic('release', 'hand'), className: 'pt-release', act: 'release', ui: 'play-release',
    onClick: () => { if (linkNow) fire(release); },
  });
  const releaseBtn = button(releaseData(t('social.icLetGo')));
  /* the sentence and clock, then the wide release button (target 19), then the follower's hint */
  const linkCard = card({ dock: 'bottom', section: true, ui: 'play-link', content: [linkLine, releaseBtn.el, hint] });
  linkCard.el.classList.add('pt-card', 'pt-link');

  function sentence(l) {
    const whoName = l.who ? String(l.who) : t('social.icYouWord');
    const lead = l.role !== 'follow';
    if (l.kind === 'train') {
      return lead ? t('social.icTrainLead', { n: l.size }) : t('social.icTrainIn', { n: l.size, who: whoName });
    }
    if (l.kind === 'piggyback') return t(lead ? 'social.icCarrying' : 'social.icCarriedBy', { who: whoName });
    return t(lead ? 'social.icHolding' : 'social.icHeldBy', { who: whoName });
  }
  function releaseKey(l) {
    const lead = l.role !== 'follow';
    if (l.kind === 'piggyback') return lead ? 'social.icPutDown' : 'social.icGetDown';
    if (l.kind === 'train') return lead ? 'social.icDisband' : 'social.icLetGo';
    return 'social.icLetGo';
  }

  function updateC(d) {
    const l = d.link && typeof d.link === 'object' ? d.link : null;
    linkNow = l;
    show(linkCard.el, !!l);
    if (!l) return;
    hold(linkIco, pic('link', l.kindIcon, l.kind));
    setText(linkText, sentence(l));
    const timed = l.maxSecLeft != null && Number.isFinite(Number(l.maxSecLeft));
    setText(linkClock, timed ? clock(l.maxSecLeft) : '');
    show(linkClock, timed);
    releaseBtn.update(releaseData(t(releaseKey(l))));
    const follow = l.role === 'follow';
    setText(hint, follow ? t(d.hasKeyboard ? 'social.icHintKey' : 'social.icHintTouch') : '');
    show(hint, follow);
  }

  root.append(actCard.el, invCard.el, linkCard.el);
  show(actCard.el, false);
  show(invCard.el, false);
  show(linkCard.el, false);

  /* The link bar is the sheet's footer while the sheet is open on a phone held upright (target 19), else its own bar.
     The heights of the invitation card, of the footer and of the pinned sections go to CSS: the scroll area shrinks by them. */
  let seated = null;
  let hInv = '';
  let hLink = '';
  let hExtra = '';
  function seat() {
    const phone = typeof document !== 'undefined' && document.documentElement.classList.contains('scr-phone');
    const inSheet = phone && !actCard.el.hidden && !linkCard.el.hidden;
    if (inSheet !== seated) {
      seated = inSheet;
      if (inSheet) sheetFoot.append(linkCard.el); else root.append(linkCard.el);
      linkCard.el.classList.toggle('pt-in-sheet', inSheet);
    }
    const inv = invCard.el.hidden ? '0px' : invCard.el.offsetHeight + 'px';
    if (inv !== hInv) { hInv = inv; root.style.setProperty('--pt-inv-h', inv); }
    const lk = inSheet ? linkCard.el.offsetHeight + 'px' : '0px';
    if (lk !== hLink) { hLink = lk; root.style.setProperty('--pt-link-h', lk); }
    const ex = actCard.el.hidden || !extraEl.firstChild ? '0px' : extraEl.offsetHeight + 'px';
    if (ex !== hExtra) { hExtra = ex; root.style.setProperty('--pt-extra-h', ex); }
  }

  const onResize = () => seat();
  if (typeof window !== 'undefined') window.addEventListener('resize', onResize);
  const extraObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => seat()) : null; // (a section's own line changed its height)
  if (extraObs) extraObs.observe(extraEl);
  const css = loadFeature('playtogether');
  if (css && typeof css.then === 'function') css.then(seat);

  let lastB = null;
  let lastC = null;
  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    updateA(d.card);
    const b = { incoming: d.incoming, outgoing: d.outgoing, hasKeyboard: !!d.hasKeyboard };
    if (!lastB || !same(lastB, snap(b))) { updateB(d); lastB = snap(b); }
    const c = { link: d.link, hasKeyboard: !!d.hasKeyboard };
    if (!lastC || !same(lastC, snap(c))) { updateC(d); lastC = snap(c); }
    root.classList.toggle('pt-open', !actCard.el.hidden);
    seat();
  }

  function destroy() {
    if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
    if (extraObs) extraObs.disconnect();
    actCard.destroy();
    invCard.destroy();
    linkCard.destroy();
  }

  return { el: root, parts: { card: actCard.el, invite: invCard.el, link: linkCard.el }, update, destroy };
}
