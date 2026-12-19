/**
 * Animal Race: pick a mount + race lobby (target 17, contract contracts/17-racelobby.md). Pure view: no game,
 * sound, storage or network. It is the BODY of the "Animal Race" screen of the games card (16): the card's shell
 * draws the header (‹, icon, title, ?, ✕). One block, two modes (DECIDED):
 *  - sign-up (not joined): mount label, own Linh Thú group, zoo group, the picked mount's skill line and need line;
 *    when a lobby is open (invite/countdown) the lobby line and its seats; then Open (or the why line) / Join.
 *  - lobby (joined): head line, secret-stops line, live status line, racers + empty seats, the mount chooser when
 *    open, then Leave + Swap.
 *
 * createRaceLobbyView({ t, tn, icon, formatBig, pickMount, open, join, leave, toggleSwap, close })
 *   -> { el, update(data), destroy() }
 * data: { online, phase, joined, organizer, racers: [{ id, name, mountId, mountName, picture: Node, mine }],
 *         maxRacers, minRacers, secondsLeft, fullLeft, why, swapOpen,
 *         mounts: { mine: [{ id, name, picture: Node, stars, tip }] | null, zoo: [{ id, name, picture: Node,
 *         cost: 'free'|'companion'|'rent', rent, rentText, tip }] }, pickedId,
 *         picked: { name, skillLine, desc, need: { text, lacking } | null } | null }
 * Callback names follow the contract; onPickMount / onOpen / onJoin / onLeave / onToggleSwap are accepted too.
 */
import { button } from '../ui2/button.js';
import { arm, listen, node, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { avatarEl } from '../ui2/widgets.js';
import { tileEl } from '../ui2/tiles.js';
import { stars as kitStars } from '../ui2/kit.js';

const LOBBY = ['invite', 'countdown'];
const RUNNING = ['locked', 'racing'];
const SENT_MS = 3000;
/* A leading emoji in a pack text (🏁 …) is drawn as the pixel icon beside the words, never as a graphic. */
const LEAD = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\u{FE0F}\u{200D}\p{Extended_Pictographic}]*\s*/u;

const str = (v) => (v == null ? '' : String(v));
const words = (v) => str(v).replace(LEAD, '');

export function createRaceLobbyView(opts = {}) {
  const { t, tn, icon, formatBig } = opts;
  void tn;
  const cb = {
    pickMount: opts.pickMount || opts.onPickMount,
    open: opts.open || opts.onOpen,
    join: opts.join || opts.onJoin,
    leave: opts.leave || opts.onLeave,
    toggleSwap: opts.toggleSwap || opts.onToggleSwap,
  };
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const say = (key, vars) => (typeof t === 'function' ? t(key, vars) : '');
  const pic = (name) => {
    const n = typeof icon === 'function' ? node(icon(name)) : null;
    return n && n.nodeType ? n : null;
  };
  const coins = (n) => (typeof formatBig === 'function' ? str(formatBig(n)) : str(n));

  const root = el('div', 'rl');
  setAttr(root, 'data-ui', 'racelobby');
  setAttr(root, 'aria-label', say('racep.lobbyAria') || null);
  const unlisten = listen(root);
  let last = {};

  /* ---------- the "why" line (offline / cannot open): icon + text ---------- */
  const why = el('p', 'ui-hint rl-why');
  const whyIco = el('span', 'rl-ico');
  whyIco.setAttribute('aria-hidden', 'true');
  const lock = pic('lock');
  if (lock) whyIco.append(lock);
  const whyText = el('span', 'rl-why-text');
  why.append(whyIco, whyText);

  /* ---------- mounts: label, own group, zoo group, skill + need lines ---------- */
  const mounts = el('section', 'rl-mounts');
  const mountLabel = el('h3', 'ui-section-title');
  const mineSub = el('p', 'ui-hint rl-sub-mine');
  const mineRow = el('div', 'rl-chips rl-chips-mine');
  const zooSub = el('p', 'ui-hint rl-sub-zoo');
  const zooRow = el('div', 'rl-chips rl-chips-zoo');
  mineRow.setAttribute('role', 'radiogroup');
  zooRow.setAttribute('role', 'radiogroup');
  const skill = el('p', 'ui-hint rl-skill');
  const skillName = el('b', 'rl-skill-name');
  const skillText = el('span', 'rl-skill-text');
  skill.append(skillName, skillText);
  const need = el('p', 'ui-hint rl-need');
  const chips = new Map();
  const coin = () => pic('coin');

  function makeChip(id, own) {
    const b = tileEl('button', own ? 'rl-chip rl-chip-own' : 'rl-chip');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    const frame = avatarEl('span', 'rl-pic');
    frame.setAttribute('aria-hidden', 'true');
    const text = el('span', 'rl-chip-text');
    const name = el('span', 'ui-tile-name rl-name');
    const tag = el('span', 'ui-tile-sub rl-tag');
    const tagText = el('span', 'rl-tag-text');
    tag.append(tagText);
    text.append(name, tag);
    b.append(frame, text);
    const chip = { id, own, el: b, frame, name, tag, tagText, art: undefined, coin: null };
    arm(b, { act: 'mount', id, ui: 'racelobby-mount' }, () => fire(cb.pickMount, id));
    return chip;
  }

  function drawChip(chip, m, on) {
    if (m.picture !== chip.art) {
      chip.art = m.picture;
      const n = node(m.picture);
      if (n && n.nodeType) chip.frame.replaceChildren(n);
      else chip.frame.replaceChildren();
    }
    const name = str(m.name);
    setText(chip.name, name);
    let tag = '';
    let rent = false;
    let starNode = false;
    if (chip.own) {
      const stars = Math.max(0, Math.min(5, Math.round(Number(m.stars) || 0)));
      /* the beast's stars are the kit stars (one look everywhere), the words only when it has none */
      if (stars) {
        const sd = { value: stars, max: stars, size: 'sm', label: '\u2605' + stars };
        if (!chip.starsV) chip.starsV = kitStars(sd); else chip.starsV.update(sd);
        if (chip.tagText.firstChild !== chip.starsV.el || chip.tagText.childNodes.length !== 1) chip.tagText.replaceChildren(chip.starsV.el);
        tag = '\u2605' + stars;
        starNode = true;
      } else tag = say('racep.tagMine');
    } else if (m.cost === 'rent') {
      rent = true;
      tag = m.rentText != null ? str(m.rentText) : coins(m.rent);
    } else if (m.cost === 'companion') tag = say('racep.tagCompanion');
    else tag = say('racep.tagFree');
    if (!starNode) { if (chip.starsV && chip.tagText.firstChild === chip.starsV.el) chip.tagText.replaceChildren(); setText(chip.tagText, tag); }
    /* Rent: the price and a coin, on the chip (never dimmed: the server takes it at join). */
    if (rent && !chip.coin) chip.coin = coin();
    if (chip.coin) {
      const want = rent ? chip.tag : null;
      if (chip.coin.parentNode !== want) {
        if (want) want.append(chip.coin);
        else chip.coin.remove();
      }
    }
    setClass(chip.el, 'rl-rent', rent);
    setClass(chip.el, 'rl-free', !chip.own && !rent);
    setClass(chip.el, 'is-on', on);
    setClass(chip.el, 'is-fav', on);
    setAttr(chip.el, 'aria-checked', on ? 'true' : 'false');
    setAttr(chip.el, 'title', str(m.tip) || name || null);
    setAttr(chip.el, 'aria-label', [name, tag].filter(Boolean).join(' · ') || null);
  }

  function drawChips(row, list, own, picked, seen) {
    list.forEach((m, i) => {
      const id = m && m.id != null ? String(m.id) : '#' + i;
      const key = (own ? 'm:' : 'z:') + id;
      seen.add(key);
      let chip = chips.get(key);
      if (!chip) { chip = makeChip(id, own); chips.set(key, chip); }
      drawChip(chip, m || {}, id === picked);
      if (row.children[i] !== chip.el) row.insertBefore(chip.el, row.children[i] || null);
    });
  }

  /* ---------- lobby: head + secret (joined), status line, racers + empty seats ---------- */
  const lobby = el('section', 'rl-lobby');
  const head = el('h3', 'ui-section-title rl-head');
  const headIco = el('span', 'rl-ico');
  headIco.setAttribute('aria-hidden', 'true');
  const flag = pic('race');
  if (flag) headIco.append(flag);
  const headText = el('span', 'rl-head-text');
  head.append(headIco, headText);
  const secret = el('p', 'ui-hint');
  const status = el('p', 'ui-section-title rl-status');
  status.setAttribute('role', 'status');
  const seats = el('div', 'rl-seats');
  seats.setAttribute('role', 'list');
  const racers = new Map();
  const ghosts = [];

  function makeRacer(id) {
    const r = tileEl('div', 'rl-seat');
    r.setAttribute('role', 'listitem');
    const frame = avatarEl('span', 'rl-pic');
    frame.setAttribute('aria-hidden', 'true');
    const name = el('span', 'ui-tile-name rl-seat-name');
    r.append(frame, name);
    return { id, el: r, frame, name, art: undefined };
  }

  function drawRacer(r, it) {
    if (it.picture !== r.art) {
      r.art = it.picture;
      const n = node(it.picture);
      if (n && n.nodeType) r.frame.replaceChildren(n);
      else r.frame.replaceChildren();
    }
    const name = str(it.name);
    setText(r.name, name);
    setClass(r.el, 'rl-me', !!it.mine);
    setClass(r.el, 'is-fav', !!it.mine);
    const tip = [name, str(it.mountName)].filter(Boolean).join(' \u00b7 ');
    setAttr(r.el, 'title', tip || null);
    setAttr(r.el, 'aria-label', tip || null);
  }

  function drawSeats(list, max) {
    const seen = new Set();
    list.forEach((it, i) => {
      const id = it && it.id != null ? String(it.id) : '#' + i;
      seen.add(id);
      let r = racers.get(id);
      if (!r) { r = makeRacer(id); racers.set(id, r); }
      drawRacer(r, it || {});
      if (seats.children[i] !== r.el) seats.insertBefore(r.el, seats.children[i] || null);
    });
    for (const [id, r] of racers) {
      if (!seen.has(id)) { r.el.remove(); racers.delete(id); }
    }
    /* Empty seats (maxRacers − racers): faint dashed tiles, no text (README, DECIDED). */
    const free = Math.max(0, (Number(max) || 0) - list.length);
    while (ghosts.length < free) {
      const g = tileEl('div', 'rl-seat rl-ghost');
      g.setAttribute('aria-hidden', 'true');
      g.textContent = '+';
      ghosts.push(g);
    }
    for (let i = 0; i < ghosts.length; i++) {
      const g = ghosts[i];
      if (i < free) {
        const at = list.length + i;
        if (seats.children[at] !== g) seats.insertBefore(g, seats.children[at] || null);
      } else if (g.parentNode) g.remove();
    }
  }

  /* ---------- actions ---------- */
  const acts = el('div', 'rl-acts');
  const openIco = pic('race');
  const joinIco = pic('race');
  const openBtn = button({ kind: 'leaf', label: words(say('racep.btnOpen')), icon: openIco, className: 'rl-go', ui: 'racelobby-open', onClick: () => fire(cb.open) });
  const joinBtn = button({ kind: 'leaf', label: words(say('racep.btnJoin')), icon: joinIco, className: 'rl-go', ui: 'racelobby-join', onClick: () => fire(cb.join) });
  const leaveBtn = button({ kind: 'ghost', label: say('racep.btnLeaveLobby'), title: say('racep.leaveLobbyTitle'), className: 'rl-leave', ui: 'racelobby-leave', onClick: () => fire(cb.leave) });
  const swapBtn = button({ kind: 'secondary', label: say('racep.btnSwapLong'), className: 'rl-swap', ui: 'racelobby-swap', onClick: () => fire(cb.toggleSwap) });
  /* Double tap: once pressed, Open / Join stay off until the host feeds another mode, or for 3 s
     if nothing changes (the server said no), then they come back. */
  let sent = '';
  let sentAt = 0;
  let sentTimer = 0;
  const press = (what, fn) => {
    sent = what;
    sentAt = Date.now();
    clearTimeout(sentTimer);
    sentTimer = setTimeout(() => update(last), SENT_MS + 50);
    update(last);
    fire(fn);
  };

  const fill = (parent, kids) => {
    const same = parent.childNodes.length === kids.length && kids.every((n, i) => parent.childNodes[i] === n);
    if (!same) parent.replaceChildren(...kids);
  };

  /* The screen's own CSS, loaded on first open. A failed load is retried by the next call. */
  loadFeature('racelobby').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    const phase = str(d.phase);
    const joined = !!d.joined;
    const lobbyOn = LOBBY.includes(phase);
    const running = RUNNING.includes(phase);
    const max = Number(d.maxRacers) || 0;
    const list = Array.isArray(d.racers) ? d.racers : [];
    const s = Math.max(0, Math.ceil(Number(d.secondsLeft) || 0));
    const mode = d.online === false ? 'off' : joined ? 'in' : lobbyOn || running ? 'look' : 'sign';
    if (sent && (mode !== sent.split(':')[0] || Date.now() - sentAt > SENT_MS)) sent = '';

    if (mode === 'off') {
      const text = str(d.why);
      setText(whyText, text);
      fill(root, text ? [why] : []);
      return;
    }

    /* Mount chooser: sign-up modes always, in the lobby only while "Swap" is open. */
    const chooser = mode !== 'in' || !!d.swapOpen;
    const parts = [];
    let mountPart = null;
    if (chooser) {
      const m = d.mounts && typeof d.mounts === 'object' ? d.mounts : {};
      const mine = Array.isArray(m.mine) ? m.mine : [];
      const zoo = Array.isArray(m.zoo) ? m.zoo : [];
      const picked = d.pickedId != null ? String(d.pickedId) : '';
      const seen = new Set();
      drawChips(mineRow, mine, true, picked, seen);
      drawChips(zooRow, zoo, false, picked, seen);
      for (const [key, chip] of chips) {
        if (!seen.has(key)) { chip.el.remove(); chips.delete(key); }
      }
      setText(mountLabel, say(mode === 'in' ? 'racep.labelSwap' : 'racep.labelMount'));
      setText(mineSub, say('racep.labelMine'));
      setText(zooSub, say('racep.labelZoo'));
      const kids = [mountLabel];
      if (mine.length) kids.push(mineSub, mineRow);
      /* The zoo label only when there are own beasts too (contract); with none the zoo row stands alone. */
      if (zoo.length) { if (mine.length) kids.push(zooSub); kids.push(zooRow); }
      const p = d.picked && typeof d.picked === 'object' ? d.picked : null;
      const line = p ? str(p.skillLine || p.desc) : '';
      if (p && (line || p.name)) {
        setText(skillName, p.name ? str(p.name) + ':' : '');
        setText(skillText, line ? ' ' + line : '');
        setAttr(skill, 'title', str(p.skillTip) || null);
        kids.push(skill);
      }
      const n = p && p.need && typeof p.need === 'object' ? p.need : null;
      if (n && n.text) {
        setText(need, str(n.text));
        setClass(need, 'is-short', !!n.lacking);
        kids.push(need);
      }
      fill(mounts, kids);
      setClass(mounts, 'rl-has-mine', mine.length > 0);
      mountPart = mounts;
    }
    /* Sign-up: mounts above the lobby. In the lobby: the chooser between the seats and the buttons. */
    if (mountPart && mode !== 'in') parts.push(mountPart);

    /* Lobby block: an open lobby (looking at it, or in it). */
    if (mode === 'in' || ((lobbyOn || running) && list.length)) {
      const kids = [];
      const n = list.length;
      const min = Number(d.minRacers) || 0;
      if (mode === 'in') {
        setText(headText, words(say('racep.headTitle')));
        setText(secret, say('racep.secret'));
        kids.push(head, secret);
        setText(status, phase === 'countdown'
          ? say('racep.statusCount', { s })
          : say('racep.statusWait', { n, min, s }));
      } else {
        const wait = phase === 'countdown' || n >= min ? say('racep.startsIn', { s }) : say('racep.needMore', { min, s });
        setText(status, say('racep.lobbyDesc', { who: str(d.organizer) || say('racep.someone'), n, max, wait }));
      }
      kids.push(status);
      drawSeats(list, max);
      kids.push(seats);
      fill(lobby, kids);
      setClass(lobby, 'rl-lobby-in', mode === 'in');
      parts.push(lobby);
    }
    if (mountPart && mode === 'in') parts.push(mountPart);

    /* Actions: only ONE of Open / Join (README); Leave + Swap while in the lobby. */
    const btns = [];
    if (mode === 'sign') {
      if (d.why) {
        setText(whyText, str(d.why));
        btns.push(why);
      } else {
        openBtn.update({ kind: 'leaf', label: words(say('racep.btnOpen')), icon: openIco, className: 'rl-go', ui: 'racelobby-open', disabled: sent === 'sign:open', onClick: () => press('sign:open', cb.open) });
        btns.push(openBtn.el);
      }
    } else if (mode === 'look' && lobbyOn) {
      const full = max > 0 && list.length >= max;
      joinBtn.update({ kind: 'leaf', label: words(say('racep.btnJoin')), icon: joinIco, className: 'rl-go', ui: 'racelobby-join', disabled: full || sent === 'look:join', onClick: () => press('look:join', cb.join) });
      btns.push(joinBtn.el);
    } else if (mode === 'in') {
      /* The mount I race on now: my racer's mount, else the picked chip. */
      const pickedName = (() => {
        const id = d.pickedId != null ? String(d.pickedId) : '';
        const m = d.mounts && typeof d.mounts === 'object' ? d.mounts : {};
        const all = [...(Array.isArray(m.mine) ? m.mine : []), ...(Array.isArray(m.zoo) ? m.zoo : [])];
        const hit = all.find((x) => x && String(x.id) === id);
        const me = list.find((r) => r && r.mine);
        return str((me && me.mountName) || (hit && hit.name));
      })();
      const can = lobbyOn;
      leaveBtn.update({ kind: 'ghost', label: say('racep.btnLeaveLobby'), title: say('racep.leaveLobbyTitle'), className: 'rl-leave', ui: 'racelobby-leave', disabled: !can, onClick: () => fire(cb.leave) });
      swapBtn.update({
        kind: 'secondary',
        label: d.swapOpen ? say('racep.btnDone') : pickedName ? say('racep.btnSwapNamed', { name: pickedName }) : say('racep.btnSwapLong'),
        pressed: !!d.swapOpen,
        className: 'rl-swap',
        ui: 'racelobby-swap',
        disabled: !can,
        onClick: () => fire(cb.toggleSwap),
      });
      btns.push(leaveBtn.el, swapBtn.el);
    }
    fill(acts, btns);
    setClass(acts, 'rl-acts-two', btns.length > 1);
    if (btns.length) parts.push(acts);
    fill(root, parts);
  }

  function destroy() {
    clearTimeout(sentTimer);
    unlisten();
    chips.clear();
    racers.clear();
  }

  return { el: root, update, destroy };
}
