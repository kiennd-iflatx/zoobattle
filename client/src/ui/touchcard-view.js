/**
 * Touch card on one player in Sở Thú (target 20, contract 20). Pure view: no game, network or timers.
 * A card with a head band (title "Thẻ Người Chơi" + ✕, target 20): face · name · vs chip · lead-beast line, then the actions
 * [Thách đấu | tag] [Chơi cùng] [Kết bạn | tag]. Always who on top, the three small buttons (icon inline before the word)
 * in one row under it. A busy bot greys the Thách đấu button with a short "Bận" (no big note).
 * Position and width are the host's (it docks the card above the bottom controls); the view only fills it.
 * update(null) hides the card (the host stopped feeding it); it has no timer of its own.
 *
 * createTouchCardView({ t, tn, icon, close, challenge, playTogether, addFriend }) -> { el, update(data), destroy() }
 */
import { card } from '../ui2/card.js';
import { button } from '../ui2/button.js';
import { setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { avatarEl } from '../ui2/widgets.js';

const VS = { stronger: 'plaza.vs_stronger', even: 'plaza.vs_even', weaker: 'plaza.vs_weaker' };
const NOTE = { played: 'plaza.played' };
const STAR = '\u2605';

export function createTouchCardView({ t, tn, icon, close, challenge, playTogether, addFriend }) {
  void tn;
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  let last = null;

  /* While hidden (null) no tap reaches the host. */
  const fire = (fn) => () => { if (last && typeof fn === 'function') fn(); };

  /* Who: face · name + vs chip · beast line */
  const face = avatarEl('span', 'tc-face');
  const name = el('span', 'tc-name');
  const vs = el('span', 'tc-vs');
  const head = el('div', 'tc-head');
  head.append(name, vs);
  const petName = el('span', 'tc-pet-name');
  const stars = el('span', 'tc-stars');
  const pet = el('div', 'tc-pet');
  pet.append(petName, stars);
  const text = el('div', 'tc-text');
  text.append(head, pet);
  const who = el('div', 'tc-who');
  who.append(face, text);

  /* Actions, in the contract's order; a tag stands in the slot of an absent button */
  const btnData = (label, ico, ui, kind, fn) => () => ({
    label, icon: ico, ui, kind, className: 'tc-act', onClick: fire(fn),
  });
  const duelData = btnData(t('plaza.challenge'), pic('paw'), 'touchcard-challenge', 'primary', challenge);
  const playData = btnData(t('plaza.playTogether'), pic('handshake'), 'touchcard-play', 'secondary', playTogether);
  const friendData = btnData(t('plaza.addFriend'), pic('add_friend'), 'touchcard-friend', 'secondary', addFriend);
  const duelBtn = button(duelData());
  const playBtn = button(playData());
  const friendBtn = button(friendData());
  const noteTag = el('span', 'tc-tag');
  const friendTag = el('span', 'tc-tag tc-tag-friend');
  setText(friendTag, t('plaza.friend'));
  const acts = el('div', 'tc-acts');

  const box = el('div', 'tc-in');
  box.append(who, acts);
  const closeBtn = button({
    kind: 'icon', glyph: '\u2715', className: 'ui-x', label: t('social.close'),
    act: 'close', ui: 'touchcard-close', onClick: fire(close),
  });
  const frame = card({ ui: 'touchcard', className: 'tc-card', section: true, title: t('plaza.cardTitle'), band: true, action: closeBtn.el, content: [box] });
  setAttr(frame.el, 'role', 'dialog');
  frame.el.hidden = true;

  loadFeature('touchcard').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : null;
    last = d;
    if (frame.el.hidden !== !d) frame.el.hidden = !d;
    if (!d) return;

    const who0 = d.face && d.face.nodeType === 1 ? d.face : null;
    if (who0) { if (face.firstChild !== who0 || face.childNodes.length !== 1) face.replaceChildren(who0); }
    else if (face.firstChild) face.replaceChildren();
    setText(name, d.name || '');
    setAttr(frame.el, 'aria-label', d.name || null);

    const band = VS[d.vs] ? d.vs : null;
    setText(vs, band ? t(VS[band]) : '');
    for (const k of Object.keys(VS)) setClass(vs, 'tc-vs-' + k, band === k);
    if (vs.hidden !== !band) vs.hidden = !band;

    const p = d.pet && d.pet.name ? d.pet : null;
    const n = p ? Math.max(0, Math.min(5, Math.round(Number(p.stars) || 0))) : 0;
    setText(petName, p ? p.name : '');
    setText(stars, n ? STAR.repeat(n) : '');
    if (pet.hidden !== !p) pet.hidden = !p;

    /* Slot 1: Thách đấu, or a grey tag (played / busy replace it; quiet stands where it would be) */
    const note = NOTE[d.challengeNote] ? d.challengeNote : null;
    const quiet = d.challengeNote === 'quiet';
    const busy = d.challengeNote === 'busy';
    duelBtn.update({ ...duelData(), label: busy ? t('plaza.botBusy') : t('plaza.challenge'), disabled: busy });
    const slot1 = note || quiet ? noteTag : (d.canChallenge || busy) ? duelBtn.el : null;
    setText(noteTag, note ? t(NOTE[note]) : quiet ? t('plaza.quietTag') : '');
    /* Slot 3: Kết bạn, or the Bạn bè tag for a friend */
    const slot3 = d.friend ? friendTag : d.canFriend ? friendBtn.el : null;
    const want = [slot1, playBtn.el, slot3].filter(Boolean);
    const sameKids = acts.childNodes.length === want.length && want.every((x, i) => acts.childNodes[i] === x);
    if (!sameKids) acts.replaceChildren(...want);
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
