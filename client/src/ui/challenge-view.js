/**
 * Incoming challenge card (target 21, contract 21). Pure view: no game, network or timers.
 * A bare card (no title, no ✕: "Để sau" is the decline): framed face · sentence · [Để sau] [Đấu] · time bar.
 * The bar shows msLeft / ms and runs down to 0 by itself over msLeft (the timebar's CSS animation, no timer here);
 * a new challenge (new id or new times) restarts it. The host places the card (top centre, or on the duel screen
 * when inDuel) and removes it; update(null) hides it. Each challenge is answered once: a second tap does nothing.
 *
 * createChallengeView({ t, tn, icon, accept, decline }) -> { el, update(data), destroy() }
 */
import { card } from '../ui2/card.js';
import { button } from '../ui2/button.js';
import { avatarEl, timebar } from '../ui2/widgets.js';
import { setAttr, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

export function createChallengeView({ t, tn, icon, accept, decline }) {
  void tn;
  let last = null;
  let answered = null;

  /* One answer per challenge id; nothing while hidden. */
  const answer = (fn) => () => {
    if (!last || answered === last.id) return;
    answered = last.id;
    if (typeof fn === 'function') fn();
  };

  const face = avatarEl('span', 'ch-face');
  const say = el('p', 'ch-say');
  const notBtn = button({ label: t('duel.inviteNot'), kind: 'secondary', ui: 'challenge-decline', className: 'ch-act', onClick: answer(decline) });
  const sword = typeof icon === 'function' ? icon('sword') : null;
  const yesBtn = button({ label: t('duel.inviteYes'), kind: 'primary', icon: sword && sword.nodeType ? sword : undefined, ui: 'challenge-accept', className: 'ch-act', onClick: answer(accept) });
  const acts = el('div', 'ch-acts');
  acts.append(notBtn.el, yesBtn.el);
  const bar = timebar({ value: 1 });
  const time = el('div', 'ch-time');
  time.append(bar.el);
  const box = el('div', 'ch-in');
  box.append(face, say, acts, time);

  const frameData = (inDuel) => ({ ui: 'challenge-card', className: inDuel ? 'ch-card ch-duel' : 'ch-card', title: t('duel.inviteTitle'), section: true, content: [box] });
  const frame = card(frameData(false));
  setAttr(frame.el, 'role', 'dialog');
  frame.el.hidden = true;

  loadFeature('challenge').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : null;
    last = d;
    if (frame.el.hidden !== !d) frame.el.hidden = !d;
    if (!d) return;
    frame.update(frameData(!!d.inDuel));

    const pic = d.face && d.face.nodeType === 1 ? d.face : null;
    if (pic) { if (face.firstChild !== pic || face.childNodes.length !== 1) face.replaceChildren(pic); }
    else if (face.firstChild) face.replaceChildren();

    const line = t(d.revenge ? 'duel.inviteRevenge' : 'duel.inviteFrom', { name: d.fromName || '' });
    setText(say, line);
    setAttr(frame.el, 'aria-label', line);

    const ms = Math.max(0, Number(d.ms) || 0);
    const left = Math.max(0, Math.min(ms, Number(d.msLeft) || 0));
    bar.update({ value: ms ? left / ms : 0, drain: left });
  }

  function destroy() {
    if (bar.destroy) bar.destroy();
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
