/**
 * Duel end, LOSE and DRAW (target 28, contract 28-duellose). Pure view: no game, sound, storage or network.
 * The pair of the win screen (27, prefix dw-): a kit panel (header: the word + ✕) over the stopped match, the same
 * order and class suffixes (dl-). Left: a picture frame (the optional comedy painting `backdrop`, else a calm dusk
 * sky with a few drifting leaves, a draw a morning sky) holding the two portraits (mine sobs, theirs hops).
 * Right: the big word, the pay chips (none when nothing was paid) + the parts line, the encouragement line, the
 * optional reason, then the two buttons (main, home) once `buttons.visible`.
 *
 * createDuelLoseView({ t, tn, icon, onHome, onMain }) -> { el, update(data), destroy() }
 * onHome(): "home" button or ✕ (fired once).  onMain(): the main button (once per button state).
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { hint, reward } from '../ui2/kit.js';
import { setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

const KINDS = ['lose', 'draw', 'lose-lesson'];
const LEAVES = 7;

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

export function createDuelLoseView({ t, tn, icon, onHome, onMain }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const made = new Map(); // a picture node lives in one place: the ones a kit part keeps are made once
  const kept = (name) => {
    if (!made.has(name)) made.set(name, pic(name));
    return made.get(name);
  };

  let homeSent = false;
  let mainSent = false;
  let mainKey = '';

  /* Picture frame: painting (or sky + leaves) with the two portraits over it */
  const root = el('div', 'dl');
  const art = el('div', 'dl-art');
  const pictureSlot = el('div', 'dl-pic');
  pictureSlot.setAttribute('aria-hidden', 'true');
  const leaves = el('div', 'dl-leaves');
  leaves.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < LEAVES; i++) leaves.append(el('span', 'dl-leaf'));
  const duo = el('div', 'dl-duo');
  const face = (cls) => {
    const f = el('span', 'dl-face ' + cls);
    f.setAttribute('role', 'img');
    const inner = el('span', 'dl-facein');
    f.append(inner, el('span', 'dl-tear'));
    return { el: f, inner };
  };
  const me = face('dl-me');
  const foe = face('dl-foe');
  duo.append(me.el, foe.el);
  art.append(pictureSlot, leaves, duo);

  const col = el('div', 'dl-col');
  const word = el('div', 'dl-word');
  word.setAttribute('role', 'heading');
  word.setAttribute('aria-level', '1');

  /* What was paid: coin chip, XP chip, the parts line */
  const pay = el('div', 'dl-pay');
  const chips = el('div', 'dl-chips');
  const coinChip = reward({ tone: 'coin', icon: kept('coin'), text: '' });
  const xpChip = reward({ tone: 'xp', icon: kept('star'), text: '' });
  coinChip.el.classList.add('dl-chip');
  xpChip.el.classList.add('dl-chip');
  chips.append(coinChip.el, xpChip.el);
  const parts = hint({ text: '' });
  parts.el.classList.add('dl-hint');
  pay.append(chips, parts.el);

  const sub = hint({ text: '' });
  sub.el.classList.add('dl-hint');
  const why = hint({ text: '' });
  why.el.classList.add('dl-hint');

  /* Buttons: main first, home second, side by side */
  const btns = el('div', 'dl-btns');
  const main = button({ label: ' ', kind: 'secondary', className: 'dl-btn dl-main', ui: 'duellose-main', onClick: () => {
    if (mainSent) return;
    mainSent = true;
    fire(onMain);
  } });
  const home = button({ label: ' ', kind: 'secondary', className: 'dl-btn dl-home', ui: 'duellose-home', onClick: () => goHome() });
  btns.append(home.el, main.el);

  function goHome() {
    if (homeSent) return;
    homeSent = true;
    fire(onHome);
  }

  col.append(word, pay, sub.el, why.el, btns);
  root.append(art, col);

  const shell = (title) => ({
    kind: 'full', fit: 'content', ui: 'duellose', title, closeUi: 'duellose-close', closeLabel: t('duel.close'),
    onClose: () => goHome(), body: [root],
  });
  const frame = panel(shell(t('duel.lose')));

  loadFeature('duellose').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const kind = KINDS.includes(d.kind) ? d.kind : 'lose';
    const draw = kind === 'draw';
    setClass(root, 'dl-lose', !draw);
    setClass(root, 'dl-draw', draw);
    setClass(root, 'dl-still', !!d.reducedMotion);

    const hasArt = !!(d.backdrop && d.backdrop.nodeType);
    put(pictureSlot, d.backdrop);
    setClass(root, 'dl-bare', !hasArt);

    setText(word, d.word || '');
    frame.update(shell(d.word || t('duel.lose')));

    const meD = d.me && typeof d.me === 'object' ? d.me : {};
    const foeD = d.foe && typeof d.foe === 'object' ? d.foe : {};
    put(me.inner, meD.face);
    put(foe.inner, foeD.face);
    setAttr(me.el, 'aria-label', meD.name || null);
    setAttr(foe.el, 'aria-label', foeD.name || null);
    hide(me.el, !(meD.face && meD.face.nodeType));
    hide(foe.el, !(foeD.face && foeD.face.nodeType));

    const coins = int(d.coins);
    const xp = int(d.xp);
    hide(coinChip, coins <= 0);
    coinChip.update({ tone: 'coin', icon: kept('coin'), text: coins > 0 ? d.coinsText || '' : '' });
    hide(xpChip, xp <= 0);
    /* "+N XP" is built in the game's code with a literal XP (contract 28 Texts: no key) */
    xpChip.update({ tone: 'xp', icon: kept('star'), text: xp > 0 ? '+' + xp + ' XP' : '' });
    hide(chips, coins <= 0 && xp <= 0);
    parts.update({ text: d.partsLine || '' });
    hide(parts, !d.partsLine);
    hide(pay, coins <= 0 && xp <= 0 && !d.partsLine);

    sub.update({ text: d.sub || '' });
    hide(sub, !d.sub);
    why.update({ text: d.why || '' });
    hide(why, !d.why);

    /* buttons: none at all until visible (no empty slots) */
    const b = d.buttons && typeof d.buttons === 'object' ? d.buttons : {};
    const m = b.main && typeof b.main === 'object' ? b.main : {};
    hide(btns, !b.visible);
    const mainHidden = !m.text || !!m.hidden;
    const key = (m.text || '') + '|' + (m.disabled ? 1 : 0);
    if (key !== mainKey) { mainKey = key; mainSent = false; }
    main.update({
      label: m.text || ' ', kind: 'secondary', className: 'dl-btn dl-main', ui: 'duellose-main',
      icon: kept('arena'), disabled: !!m.disabled, onClick: main.bag.data.onClick,
    });
    hide(main, mainHidden);
    /* home alone (newcomer scenario): it is the one big button */
    home.update({
      label: b.homeText || ' ', kind: mainHidden ? 'primary' : 'secondary', className: 'dl-btn dl-home', ui: 'duellose-home',
      icon: kept('menu'), onClick: home.bag.data.onClick,
    });
    hide(home, !b.homeText);
    setClass(btns, 'dl-one', mainHidden || !b.homeText);
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
