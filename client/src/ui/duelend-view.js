/**
 * Duel end, WIN (target 27, contract 27-duelend). Pure view: no game, sound, storage or network.
 * A kit panel (header: the result word + ✕) over the stopped match: the game's celebration painting in a wood frame
 * (the two portraits when there is no painting), then the pay chips (+ the parts line), the "pick one" line and the
 * carried beasts (1..6, kit beast cards with a name plate, keyed by id); after the pick the chosen card grows,
 * struggles, its word opens beside it, coins fly to the pay chips; then the two buttons (main, home).
 * Landscape: the painting on the left, the rest on the right. Portrait: the painting on top.
 * Same structure and class suffixes as the lose screen (28, prefix dw-).
 *
 * createDuelEndView({ t, tn, icon, onPick, onOpenBeast, onHome, onMain, onSignIn, onSignInLater })
 *   -> { el, update(data), destroy() }
 * onPick(id): first tap on a beast (phase 'ask'); every other tap is ignored at once. onOpenBeast(id): a tap on the chosen card after the pick (phase carried / done) opens its detail card; the pick itself stays locked.
 * onHome(): "home" button or ✕ (✕ before a pick: the game takes the first beast).  onMain(): the main button.
 * onSignIn() / onSignInLater(): the sign-in nudge card.
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { card } from '../ui2/card.js';
import { beastCard } from '../ui2/beast.js';
import { hint, reward } from '../ui2/kit.js';
import { setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { avatarEl } from '../ui2/widgets.js';

const PHASES = ['ask', 'taking', 'carried', 'done'];
const TAGS = ['copy', 'up', 'spare'];
const FLY = 3;

/** Put one caller node in a slot; the same node = no write. */
function put(slot, n) {
  const want = n && n.nodeType ? n : null;
  if (want) { if (slot.firstChild !== want || slot.childNodes.length !== 1) slot.replaceChildren(want); }
  else if (slot.firstChild) slot.replaceChildren();
}

function hide(n, on) {
  const node = n && n.el ? n.el : n;
  if (node.hidden !== !!on) node.hidden = !!on;
}

function int(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function createDuelEndView({ t, tn, icon, onPick, onOpenBeast, onHome, onMain, onSignIn, onSignInLater }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const made = new Map(); // a picture node lives in one place: the ones a kit part keeps are made once
  const kept = (name) => {
    if (!made.has(name)) made.set(name, pic(name));
    return made.get(name);
  };
  const starIcon = () => pic('star');

  let last = {};
  let mine = null; // the id tapped here, kept until the beasts change
  let homeSent = false;
  let mainSent = false;
  let mainKey = '';
  let mapSig = '';

  /* The painting in its frame; without one, the two portraits */
  const root = el('div', 'dw');
  const art = el('div', 'dw-art');
  const picture = el('div', 'dw-pic');
  picture.setAttribute('aria-hidden', 'true');
  const duo = el('div', 'dw-duo');
  const me = avatarEl('span', 'dw-face dw-me');
  const foe = avatarEl('span', 'dw-face dw-foe');
  me.setAttribute('role', 'img');
  foe.setAttribute('role', 'img');
  const sideL = el('div', 'dw-side');
  const sideR = el('div', 'dw-side');
  duo.append(sideL, me, foe, sideR);
  let sideKey = '';
  art.append(picture, duo);

  const col = el('div', 'dw-col');

  /* What was paid */
  const pay = el('div', 'dw-pay');
  const chips = el('div', 'dw-chips');
  const coinChip = reward({ tone: 'coin', icon: kept('coin'), text: '' });
  const xpChip = reward({ tone: 'xp', icon: kept('star'), text: '' });
  coinChip.el.classList.add('dw-chip');
  xpChip.el.classList.add('dw-chip');
  chips.append(coinChip.el, xpChip.el);
  const parts = hint({ text: '' });
  parts.el.classList.add('dw-hint');
  pay.append(chips, parts.el);

  const say = hint({ text: '' });
  const why = hint({ text: '' });
  say.el.classList.add('dw-hint');
  why.el.classList.add('dw-hint');
  const choose = el('p', 'dw-choose', t('duel.choose'));

  /* The carried beasts (keyed by id); under the chosen one (after the pick) the word block: the carried word, its stars, "it knows you", the hunting map's stars of the match */
  const tray = el('div', 'dw-tray');
  const got = el('div', 'dw-got');
  const gotWord = el('span', 'dw-gotword');
  const stars = el('span', 'dw-stars');
  const knows = el('span', 'dw-knows', t('duel.knowsYou'));
  const mapBox = el('div', 'dw-ms');
  const mapHead = el('b', 'dw-mshead');
  const mapRows = el('div', 'dw-msrows');
  mapBox.append(mapHead, mapRows);
  got.append(gotWord, stars, knows, mapBox);
  const cells = new Map();
  const starPool = [];

  function makeCell(id) {
    const api = beastCard({ size: 'sm', plate: true, starIcon });
    const fly = el('span', 'dw-fly');
    fly.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < FLY; i++) {
      const c = el('span', 'dw-flycoin');
      put(c, pic('coin'));
      fly.append(c);
    }
    api.el.classList.add('dw-bc');
    api.el.append(fly);
    return { id, api };
  }

  function tapped(id) {
    const after = phaseOf(last) === 'carried' || phaseOf(last) === 'done';
    if (after && id === chosen(last)) { fire(onOpenBeast, id); return; } /* the chosen card opens its detail; nothing else is tappable */
    if (mine != null || (last.picked != null && last.picked !== '')) return;
    if ((last.phase || 'ask') !== 'ask') return;
    mine = id;
    paintCells(last);
    fire(onPick, id);
  }

  /* Buttons (only once the HUD shows its end buttons) */
  const btns = el('div', 'dw-btns');
  const main = button({ label: ' ', kind: 'primary', className: 'dw-btn dw-main', ui: 'duelend-main', onClick: () => {
    if (mainSent) return;
    mainSent = true;
    fire(onMain);
  } });
  const home = button({ label: ' ', kind: 'secondary', className: 'dw-btn dw-home', ui: 'duelend-home', onClick: () => goHome() });
  btns.append(main.el, home.el);

  function goHome() {
    if (homeSent) return;
    homeSent = true;
    fire(onHome);
  }

  /* Sign-in nudge: a small card under the buttons, never over the beast cards */
  const nudgeText = el('p', 'dw-nudgetext', t('duel.keepTitle'));
  const nudgeBtns = el('div', 'dw-nudgebtns');
  const signIn = button(t('duel.keepLogin'), { kind: 'primary', ui: 'duelend-signin', onClick: () => fire(onSignIn) });
  const later = button(t('duel.keepLater'), { kind: 'secondary', ui: 'duelend-later', onClick: () => fire(onSignInLater) });
  nudgeBtns.append(signIn.el, later.el);
  const nudge = card({ section: true, className: 'dw-nudge', content: [nudgeText, nudgeBtns] });
  nudge.el.hidden = true;

  col.append(pay, say.el, why.el, choose, tray, got, btns, nudge.el);
  root.append(art, col);

  const shell = (title) => ({
    kind: 'full', fit: 'content', ui: 'duelend', title, closeUi: 'duelend-close', closeLabel: t('duel.close'),
    onClose: () => goHome(), body: [root],
  });
  const frame = panel(shell(t('duel.win')));

  /* the pack's rules for this screen arrive after the first draw: until they are here the beast pictures are unstyled and fill the panel (a flash before the panel opens), so the content waits hidden */
  root.style.visibility = 'hidden';
  loadFeature('duelend').catch(() => {}).then(() => { root.style.visibility = ''; });

  function phaseOf(d) {
    return PHASES.includes(d.phase) ? d.phase : 'ask';
  }

  function chosen(d) {
    return d.picked != null && d.picked !== '' ? String(d.picked) : mine;
  }

  function paintCells(d) {
    const phase = phaseOf(d);
    const pick = chosen(d);
    for (const rec of cells.values()) {
      const on = pick != null && rec.id === pick;
      rec.on = on;
      rec.off = pick != null && !on;
      setClass(rec.api.el, 'dw-off', rec.off);
      const opens = on && (phase === 'carried' || phase === 'done'); /* the chosen card, once carried, is a button again: its detail card */
      rec.api.update({ ...rec.data, state: on ? 'selected' : '', disabled: !opens && (pick != null || phase !== 'ask') });
    }
  }

  function paintBeasts(list) {
    const ids = list.map((b) => String(b.id));
    const seen = new Set(ids);
    if (mine != null && !seen.has(mine)) mine = null;
    for (const [id, rec] of cells) if (!seen.has(id)) { rec.api.el.remove(); cells.delete(id); }
    list.forEach((b, i) => {
      const id = String(b.id);
      let rec = cells.get(id);
      if (!rec) { rec = makeCell(id); cells.set(id, rec); }
      const chip = b.chip && typeof b.chip === 'object' ? b.chip : {};
      const kind = chip.kind === 'new' ? 'new' : TAGS.includes(chip.kind) ? chip.kind : '';
      const tag = kind === 'new' ? t('duel.pickNewInline') : kind && chip.text ? chip.text : '';
      rec.data = {
        ui: 'duelend-beast', act: 'pick', size: 'sm', plate: true, id, name: b.name || '', pic: b.pic, rarity: b.rarity, element: b.el,
        stars: b.stars, starIcon, tag, onClick: tapped,
      };
      setClass(rec.api.el, 'dz-one', !!b.one);
      const pos = String(i);
      if (rec.api.el.style.getPropertyValue('--dw-i') !== pos) rec.api.el.style.setProperty('--dw-i', pos);
    });
    /* order: the cells in list order, the word block last */
    const want = ids.map((id) => cells.get(id).api.el);
    const have = [...tray.children];
    if (want.length !== have.length || want.some((n, i) => have[i] !== n)) {
      tray.replaceChildren(...want);
    }
    const n = Math.max(1, Math.min(6, list.length));
    for (let k = 1; k <= 6; k++) setClass(tray, 'dw-n' + k, k === n);
  }

  function paintStars(n) {
    while (starPool.length < n) {
      const s = el('span', 'dw-star');
      put(s, pic('star'));
      starPool.push(s);
    }
    const want = starPool.slice(0, n);
    const have = [...stars.childNodes];
    if (want.length !== have.length || want.some((s, i) => have[i] !== s)) stars.replaceChildren(...want);
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    const phase = phaseOf(d);
    for (const p of PHASES) setClass(root, 'dw-' + p, p === phase);
    setClass(root, 'dw-still', !!d.reducedMotion);
    setClass(root, 'dw-watch', !!d.watch);

    frame.update(shell(d.word || t('duel.win')));

    /* painting: the game's node; else the two portraits */
    const hasArt = !!(d.backdrop && d.backdrop.nodeType);
    put(picture, d.backdrop);
    setClass(root, 'dw-bare', !hasArt);
    const meD = d.me && typeof d.me === 'object' ? d.me : {};
    const foeD = d.foe && typeof d.foe === 'object' ? d.foe : {};
    put(me, meD.face);
    put(foe, foeD.face);
    setAttr(me, 'aria-label', meD.name || null);
    setAttr(foe, 'aria-label', foeD.name || null);
    hide(me, !(meD.face && meD.face.nodeType));
    hide(foe, !(foeD.face && foeD.face.nodeType));

    const coins = int(d.coins);
    const xp = int(d.xp);
    hide(coinChip, coins <= 0);
    coinChip.update({ tone: 'coin', icon: kept('coin'), text: coins > 0 ? d.coinsText || '' : '' });
    hide(xpChip, xp <= 0);
    /* "+N XP" is built in the game's code with a literal XP (contract 27 Texts: no key) */
    xpChip.update({ tone: 'xp', icon: kept('star'), text: xp > 0 ? '+' + xp + ' XP' : '' });
    hide(chips, coins <= 0 && xp <= 0);
    parts.update({ text: d.partsLine || '' });
    hide(parts, !d.partsLine);
    hide(pay, coins <= 0 && xp <= 0 && !d.partsLine);

    say.update({ text: d.say || '' });
    hide(say, !d.say);
    why.update({ text: d.why || '' });
    hide(why, !d.why);

    const list = Array.isArray(d.beasts) ? d.beasts.filter((b) => b && b.id != null).slice(0, 6) : [];
    /* the beasts on offer stand on the painting at both sides of my portrait (their art, small copies) */
    const ofSide = list.slice(0, 4).map((b) => b.id).join('|');
    if (ofSide !== sideKey) {
      sideKey = ofSide;
      const thumb = (b) => { const s = el('span', 'dw-thumb'); if (b.pic && b.pic.cloneNode) s.append(b.pic.cloneNode(true)); return s; };
      const four = list.slice(0, 4);
      sideL.replaceChildren(...four.filter((_, i) => i % 2 === 0).map(thumb));
      sideR.replaceChildren(...four.filter((_, i) => i % 2 === 1).map(thumb));
    }
    const none = list.length === 0;
    setClass(root, 'dw-none', none);
    hide(choose, none);
    hide(tray, none);
    paintBeasts(list);
    paintCells(d);

    /* the word beside the chosen card, the star row and "it knows you" (got = null: none of them) */
    const cw = d.carriedWord && typeof d.carriedWord === 'object' ? d.carriedWord : null;
    const g = d.got && typeof d.got === 'object' ? d.got : null;
    setText(gotWord, cw ? cw.text || '' : '');
    hide(gotWord, !cw || !cw.text);
    for (const k of ['new', 'star', 'copy', 'set']) setClass(gotWord, 'dw-gw-' + k, !!cw && cw.kind === k);
    const n = g ? Math.max(0, Math.min(5, int(g.stars))) : 0;
    paintStars(n > 1 ? n : 0);
    hide(stars, n <= 1);
    hide(knows, !(g && d.keepsLine));
    setAttr(stars, 'aria-label', n > 1 ? '★' + n : null);

    /* the hunting map's stars of this match: the head line and one row per goal (star, what, why) */
    const ms = d.mapStars && typeof d.mapStars === 'object' && Array.isArray(d.mapStars.rows) ? d.mapStars : null;
    hide(mapBox, !ms);
    if (ms) {
      setText(mapHead, ms.head || '');
      const sig = ms.rows.map((r) => (r.on ? 1 : 0) + (r.fresh ? 'f' : '') + '|' + r.text + '|' + r.why).join('\n');
      if (sig !== mapSig) {
        mapSig = sig;
        mapRows.replaceChildren(...ms.rows.map((r, i) => {
          const row = el('span', 'dw-msrow ' + (r.on ? 'on' : 'off') + (r.fresh ? ' fresh' : ''));
          const star = el('span', 'dw-msstar');
          put(star, pic('star'));
          if (r.fresh) star.style.animationDelay = (0.25 + i * 0.3).toFixed(2) + 's';
          const what = el('span', 'dw-mswhat');
          what.append(el('b', '', r.text || ''), el('small', '', r.why || ''));
          row.append(star, what);
          return row;
        }));
      }
    }
    /* the word block takes room only when it has something to say */
    hide(got, !((cw && cw.text) || n > 1 || (g && d.keepsLine) || ms));

    /* buttons */
    const b = d.buttons && typeof d.buttons === 'object' ? d.buttons : {};
    const m = b.main && typeof b.main === 'object' ? b.main : {};
    hide(btns, !b.visible);
    const mainHidden = !m.text || !!m.hidden;
    const key = (m.text || '') + '|' + (m.disabled ? 1 : 0);
    if (key !== mainKey) { mainKey = key; mainSent = false; }
    main.update({
      label: m.text || ' ', kind: 'primary', className: 'dw-btn dw-main', ui: 'duelend-main',
      disabled: !!m.disabled, onClick: main.bag.data.onClick,
    });
    hide(main, mainHidden);
    /* home alone (lesson, newcomer): it is the one big button (target 27) */
    home.update({
      label: b.homeText || ' ', kind: mainHidden ? 'primary' : 'secondary', className: 'dw-btn dw-home', ui: 'duelend-home',
      icon: kept('menu'), onClick: home.bag.data.onClick,
    });
    hide(home, !b.homeText);

    const nd = d.signInNudge && typeof d.signInNudge === 'object' ? d.signInNudge : {};
    hide(nudge, !nd.show);
  }

  function destroy() {
    nudge.destroy();
    frame.destroy();
    cells.clear();
  }

  return { el: frame.el, update, destroy };
}
