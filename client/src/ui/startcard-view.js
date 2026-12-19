/**
 * Start card (target 29, web build only). Pure view: no game, network, storage or sound.
 * A centred kit panel (fit content, header "Chào mừng", no ✕: the card cannot be closed): the game's logo, the name
 * field (first visit), the big gold Chơi ngay with the status line as its small second line (or the list of worlds when
 * the game lists more than one), the account row (guest: Đăng nhập · Tạo tài khoản · Google side by side; signed: name +
 * Đăng xuất), then the guest hint and the small links. Before `phase: 'card'` only a loading strip shows (the panel goes
 * `plain`: no frame, no paper).
 *
 * createStartcardView({ t, tn, icon, play, openLogin, openRegister, google, haveCode, logout, inviteRegister,
 *   inviteTry, name, dice, about, joinRoom }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { field } from '../ui2/controls.js';
import { avatarEl, bar } from '../ui2/widgets.js';
import { arm, node, setAttr, setClass, setDisabled, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

/* A second tap on Chơi ngay this soon after the first is ignored (contract: double tap). */
const AGAIN_MS = 800;

function show(n, on) {
  if (n.hidden === !!on) n.hidden = !on;
}

/** One holder that shows exactly the given node (or nothing). */
function hold(box, child) {
  const n = node(child);
  if (n && n.nodeType) {
    if (box.firstChild !== n || box.childNodes.length !== 1) box.replaceChildren(n);
  } else if (box.firstChild) box.replaceChildren();
}

/** A sentence with **bold** parts (menu.guestHint): returns a writer that touches the box only when the words change. */
function rich(box) {
  let shown = null;
  return (text) => {
    const s = text == null ? '' : String(text);
    if (shown === s) return;
    shown = s;
    const parts = s.split('**');
    box.replaceChildren(...parts.map((p, i) => (i % 2 ? el('b', '', p) : document.createTextNode(p))));
  };
}

export function createStartcardView({
  t,
  tn,
  icon,
  play,
  openLogin,
  openRegister,
  google,
  haveCode,
  logout,
  inviteRegister,
  inviteTry,
  name,
  dice,
  about,
  joinRoom,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (n) => (typeof icon === 'function' ? icon(n) : null);
  let last = {};
  let lastPlay = 0;

  /* ---- loading strip ---- */
  const load = el('div', 'sk-load');
  load.setAttribute('role', 'status');
  const loadText = el('span', 'sk-load-text', t('menu.loading'));
  const loadPct = el('span', 'sk-load-pct');
  const loadBar = bar({ value: 0, max: 100, label: t('menu.loading') });
  loadBar.el.classList.add('sk-load-bar');
  const loadLine = el('div', 'sk-load-line');
  loadLine.append(loadText, loadPct);
  load.append(loadLine, loadBar.el);

  /* ---- the card ---- */
  const card = el('div', 'sk');
  const logo = el('div', 'sk-logo');

  /* Invite note: who invites, the gift, then Tạo tài khoản nhận quà (primary) · Chơi thử trước */
  const invite = el('div', 'sk-invite');
  const inviteWho = el('p', 'sk-invite-who');
  const inviteGift = el('p', 'sk-invite-gift');
  const inviteBtns = el('div', 'sk-pair');
  const invReg = button({ kind: 'gold', label: t('menu.inviteRegister'), className: 'sk-btn', ui: 'startcard-invite-register', onClick: () => fire(inviteRegister) });
  const invTry = button({ kind: 'secondary', label: t('menu.inviteTry'), className: 'sk-btn', ui: 'startcard-invite-try', onClick: () => fire(inviteTry) });
  inviteBtns.append(invReg.el, invTry.el);
  invite.append(inviteWho, inviteGift, inviteBtns);

  /* Name field (first visit): [Khách] · the name · dice; the check line under it. Enter = Chơi ngay. */
  const nameBox = el('div', 'sk-name');
  const nameRow = el('div', 'sk-name-row');
  const namePrefix = el('span', 'sk-name-pre');
  const nameData = (nf) => ({
    ui: 'startcard-name',
    label: t('menu.nameLabel'),
    placeholder: t('menu.nameLabel'),
    value: nf && nf.value != null ? nf.value : '',
    maxLength: nf && nf.maxLength > 0 ? nf.maxLength : 0,
    autocapitalize: 'off',
    enterHint: 'go',
    disabled: busy(last),
    onInput: (v) => { fire(name, v); },
    onEnter: () => tapPlay(),
  });
  const nameIn = field(nameData(null));
  nameIn.el.classList.add('sk-name-in');
  const diceBtn = button({ kind: 'secondary', iconOnly: true, icon: pic('dice'), label: t('menu.randomName'), className: 'sk-btn sk-dice', ui: 'startcard-dice', onClick: () => fire(dice) });
  nameRow.append(namePrefix, nameIn.el, diceBtn.el);
  const nameHint = el('p', 'sk-name-hint');
  nameHint.setAttribute('aria-live', 'polite');
  nameBox.append(nameRow, nameHint);

  const lock = el('p', 'sk-lock');

  /* Chơi ngay: the biggest, gold; its icon is the game's node; the status line is its small second line */
  const status = el('span', 'sk-status');
  status.setAttribute('aria-live', 'polite');
  /* the paw sits inline before the words on the title line; the status is the small centred line under it */
  const playIco = el('span', 'sk-play-ico');
  playIco.setAttribute('aria-hidden', 'true');
  const playLabel = (text, ico) => { hold(playIco, ico); return [playIco, text, status]; };
  const playBtn = button({ kind: 'gold', label: playLabel(t('menu.play')), className: 'sk-btn sk-play', ui: 'startcard-play', onClick: () => tapPlay() });
  const go = el('div', 'sk-go');
  go.append(playBtn.el);

  /* Worlds (more than one listed): rows keyed by id, each with Tham gia */
  const roomsBox = el('div', 'sk-rooms');
  roomsBox.setAttribute('role', 'list');
  const rooms = new Map();

  /* Guest: Đăng nhập · Tạo tài khoản · Google, side by side (Google is icon-only when the card is narrow: CSS) */
  const acc = el('div', 'sk-accrow');
  let narrow = false;
  const loginBtn = button({ kind: 'secondary', label: t('menu.login'), className: 'sk-btn', ui: 'startcard-login', onClick: () => fire(openLogin) });
  const regBtn = button({ kind: 'secondary', label: t('menu.register'), className: 'sk-btn', ui: 'startcard-register', onClick: () => fire(openRegister) });
  const gData = (d) => ({
    kind: 'secondary',
    label: narrow ? t('menu.googleLogin') : 'Google',
    iconOnly: narrow,
    icon: pic('google'),
    className: 'sk-btn sk-google',
    ui: 'startcard-google',
    disabled: busy(d),
    onClick: () => fire(google),
  });
  const gBtn = typeof google === 'function' ? button(gData({})) : null;
  acc.append(loginBtn.el, regBtn.el, ...(gBtn ? [gBtn.el] : []));

  /* Signed in: face · name · Đăng xuất */
  const me = el('div', 'sk-me');
  const meFace = avatarEl('span', 'sk-face');
  const meName = el('span', 'sk-me-name');
  const outBtn = button({ kind: 'secondary', label: t('menu.logout'), className: 'sk-btn sk-out', ui: 'startcard-logout', onClick: () => fire(logout) });
  me.append(meFace, meName, outBtn.el);

  const hint = el('p', 'sk-hint');
  const writeHint = rich(hint);

  /* Small links: Có mã mời? (guest) · Giới thiệu game */
  const links = el('div', 'sk-links');
  const codeLink = el('button', 'sk-link', t('menu.haveCode'));
  codeLink.type = 'button';
  arm(codeLink, { act: 'code', ui: 'startcard-code' }, () => fire(haveCode));
  const aboutLink = el('a', 'sk-link');
  aboutLink.rel = 'noopener';
  arm(aboutLink, { act: 'about', ui: 'startcard-about' }, (e) => {
    if (typeof about === 'function') {
      if (e && e.preventDefault) e.preventDefault();
      about(aboutLink.getAttribute('href') || '');
    }
  });
  links.append(codeLink, aboutLink);

  /* Three groups: the logo, what the player does, and the footnote. One column (portrait, desk); on a short landscape
     screen the logo and footnote sit left, the player's part right, so the card fits 390 px without scrolling. */
  const say = el('div', 'sk-a');
  say.append(logo);
  const act = el('div', 'sk-b');
  act.append(invite, nameBox, lock, go, roomsBox, acc, me);
  const foot = el('div', 'sk-c');
  foot.append(hint, links);
  card.append(say, act, foot);

  /* ---- the shell ---- */
  const shell = (loading) => ({
    kind: 'full',
    fit: true,
    narrow: true,
    plain: loading,
    head: !loading,
    closable: false,
    ui: 'startcard',
    title: loading ? t('game.name') : t('menu.welcome'),
    body: [loading ? load : card],
  });
  let loadingNow = true;
  const frame = panel(shell(true));

  /* Google keeps its word on a wide account row and is the mark alone on a narrow one; a short landscape screen
     (phone on its side, CrazyGames) puts the logo left and the player's part right */
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const next = acc.clientWidth > 0 && acc.clientWidth < 360;
      if (next !== narrow) { narrow = next; if (gBtn) gBtn.update(gData(last)); }
    }).observe(acc);
  }
  const short = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(orientation: landscape) and (max-height: 600px)') : null;
  const placeCard = () => card.classList.toggle('sk-short', !!(short && short.matches));
  placeCard();
  if (short) short.addEventListener('change', placeCard);

  loadFeature('startcard').catch(() => {});

  function playState(d) {
    const p = d && d.play && typeof d.play === 'object' ? d.play : {};
    return p.state || 'ready';
  }
  function busy(d) { return playState(d) === 'joining'; }

  function tapPlay() {
    const st = playState(last);
    if (st === 'disabled' || st === 'joining') return;
    const now = Date.now();
    if (now - lastPlay < AGAIN_MS) return;
    lastPlay = now;
    fire(play);
  }

  function accountOf(d) {
    const a = d.account;
    if (a && typeof a === 'object') return { state: a.state || 'guest', name: a.name || '', avatar: a.avatar || null };
    return { state: a === 'signed' ? 'signed' : 'guest', name: d.accountName || '', avatar: d.accountAvatar || null };
  }

  function updateRooms(list, d) {
    const seen = new Set();
    const order = [];
    for (const r of list) {
      if (!r || r.id == null) continue;
      const id = String(r.id);
      seen.add(id);
      let it = rooms.get(id);
      if (!it) {
        const join = button({ kind: 'leaf', label: t('menu.join'), className: 'sk-btn sk-join', act: 'join', id, onClick: () => fire(joinRoom, id) });
        const line = el('div', 'sk-room');
        line.setAttribute('role', 'listitem');
        line.dataset.id = id;
        const words = el('div', 'sk-room-words');
        const title = el('span', 'sk-room-name');
        const sub = el('span', 'sk-room-sub');
        words.append(title, sub);
        line.append(words, join.el);
        it = { line: { el: line }, join, title, sub };
        rooms.set(id, it);
      }
      setText(it.title, (r.featured ? t('menu.featured') : '') + (r.name || ''));
      setText(it.sub, r.sub || '');
      show(it.sub, !!r.sub);
      it.join.update({ kind: 'leaf', label: t('menu.join'), className: 'sk-btn sk-join', act: 'join', id, disabled: busy(d) || !!r.disabled, onClick: () => fire(joinRoom, id) });
      order.push(it.line.el);
    }
    for (const [id, it] of rooms) if (!seen.has(id)) { it.line.el.remove(); rooms.delete(id); }
    const same = roomsBox.childNodes.length === order.length && order.every((n, i) => roomsBox.childNodes[i] === n);
    if (!same) roomsBox.replaceChildren(...order);
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    const loading = d.phase !== 'card';
    if (loading !== loadingNow) {
      loadingNow = loading;
      frame.update(shell(loading));
    }

    /* loading strip */
    const pct = d.loading && Number.isFinite(Number(d.loading.pct)) && d.loading.pct != null
      ? Math.max(0, Math.min(100, Math.round(Number(d.loading.pct)))) : null;
    setText(loadPct, pct == null ? '' : pct + '%');
    show(loadPct, pct != null);
    loadBar.update({ value: pct == null ? 0 : pct, max: 100, label: t('menu.loading') });
    if (loading) return;

    hold(logo, d.logo);
    setAttr(logo, 'aria-label', t('game.name'));
    setAttr(logo, 'role', 'img');

    const isBusy = busy(d);

    /* invite */
    const inv = d.invite && typeof d.invite === 'object' ? d.invite : null;
    show(invite, !!inv);
    if (inv) {
      setText(inviteWho, inv.who || '');
      setText(inviteGift, inv.gift || '');
      show(inviteGift, !!inv.gift);
      invReg.update({ kind: 'gold', label: inv.registerLabel || t('menu.inviteRegister'), className: 'sk-btn', ui: 'startcard-invite-register', disabled: isBusy, onClick: () => fire(inviteRegister) });
      invTry.update({ kind: 'secondary', label: inv.tryLabel || t('menu.inviteTry'), className: 'sk-btn', ui: 'startcard-invite-try', onClick: () => fire(inviteTry) });
    }

    /* name field */
    const nf = d.nameField && typeof d.nameField === 'object' ? d.nameField : null;
    show(nameBox, !!nf);
    if (nf) {
      setText(namePrefix, nf.prefix || '');
      show(namePrefix, !!nf.prefix);
      nameIn.update(nameData(nf));
      diceBtn.update({ kind: 'secondary', iconOnly: true, icon: diceBtn.bag.data.icon, label: nf.diceTitle || t('menu.randomName'), className: 'sk-btn sk-dice', ui: 'startcard-dice', disabled: isBusy, onClick: () => fire(dice) });
      const h = nf.hint && typeof nf.hint === 'object' ? nf.hint : { text: nf.hint || '' };
      setText(nameHint, h.text || '');
      show(nameHint, !!h.text);
      setClass(nameHint, 'sk-ok', h.kind === 'ok');
      setClass(nameHint, 'sk-err', h.kind === 'error');
    }

    setText(lock, d.lock || '');
    show(lock, !!d.lock);

    /* Chơi ngay, or the worlds */
    const list = Array.isArray(d.rooms) ? d.rooms : [];
    const many = list.length > 1;
    setClass(card, 'sk-tight', !!nf || !!inv || many);
    show(go, !many);
    show(roomsBox, many);
    if (many) updateRooms(list, d);
    const p = d.play && typeof d.play === 'object' ? d.play : {};
    const st = playState(d);
    playBtn.update({
      kind: 'gold',
      label: playLabel(p.label || t('menu.play'), p.icon || null),
      className: 'sk-btn sk-play' + (st === 'retry' ? ' sk-retry' : ''),
      ui: 'startcard-play',
      disabled: st === 'disabled',
      busy: st === 'joining',
      onClick: () => tapPlay(),
    });

    /* status line */
    const s = d.status && typeof d.status === 'object' ? d.status : { text: d.status || '' };
    setText(status, s.text || '');
    setClass(status, 'sk-err', s.kind === 'error');
    setClass(status, 'sk-empty', !s.text);

    /* account */
    const a = accountOf(d);
    const signed = a.state === 'signed';
    show(acc, !signed);
    show(me, signed);
    loginBtn.update({ kind: 'secondary', label: t('menu.login'), className: 'sk-btn', ui: 'startcard-login', disabled: isBusy, onClick: () => fire(openLogin) });
    regBtn.update({ kind: 'secondary', label: t('menu.register'), className: 'sk-btn', ui: 'startcard-register', disabled: isBusy, onClick: () => fire(openRegister) });
    if (gBtn) gBtn.update(gData(d));
    if (signed) {
      hold(meFace, a.avatar);
      show(meFace, !!node(a.avatar));
      setText(meName, a.name);
      outBtn.update({ kind: 'secondary', label: t('menu.logout'), className: 'sk-btn sk-out', ui: 'startcard-logout', disabled: isBusy, onClick: () => fire(logout) });
    }

    writeHint(d.guestHint || '');
    show(hint, !!d.guestHint);

    show(codeLink, !signed && typeof haveCode === 'function');
    setDisabled(codeLink, isBusy);
    const ab = d.aboutLink && typeof d.aboutLink === 'object' ? d.aboutLink : null;
    show(aboutLink, !!ab);
    if (ab) {
      setText(aboutLink, ab.label || t('menu.about'));
      setAttr(aboutLink, 'href', ab.href || t('menu.aboutHref'));
    }
    show(links, (!signed && typeof haveCode === 'function') || !!ab);
  }

  function destroy() {
    if (short) short.removeEventListener('change', placeCard);
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
