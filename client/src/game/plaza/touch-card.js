/**
 * The Sở Thú tap card on one person (the pure view ui/touchcard-view.js, target 20) in its box above the bottom controls
 * (plaza.css .pz-touch). zoo.js owns WHEN the card is up (the server's answer, 4.5 s, walking off, far away, any other press)
 * and what the acts do in the game; this file builds the view once, turns the server's answer into the view's data and
 * routes the three buttons to the game's handlers it is given.
 *
 * createTouchCard({ challenge(who), openPair(model) → bool, addFriend(agent), tooFar(), close() }) → { host, show(answer, who), hide() }
 */
import { el } from '../../ui/dom.js';
import { createTouchCardView } from '../../ui/touchcard-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { t, tn } from '../../i18n.js';

/**
 * The server's {op:'card'} answer as the view's data. `who` = the id the duel names them by (a bot's own id, or `p:<agent>`).
 * Old rules kept: a bot met today / a busy bot show a grey note in place of Thách đấu, a quiet person shows its note,
 * Thách đấu only for a bot or a person who takes challenges, the friend tag only for a person.
 */
export function touchCardData(d, { name, face, petName, who }) {
  let note = null, canChallenge = false;
  if (who && d.done) note = 'played'; // (a bot met today)
  else if (who && d.busy) note = 'busy'; // (it will say "not now": the card says so first)
  else if (who && (d.bot || d.canDuel)) canChallenge = true;
  if (!d.bot && d.quiet) { note = 'quiet'; canChallenge = false; }
  return {
    name, face, vs: d.vs || null,
    pet: d.pet ? { name: petName, stars: Math.max(1, Math.min(5, d.pet.s || 1)) } : null,
    canChallenge, challengeNote: note, canFriend: !!d.canFriend, friend: !d.bot && !!d.friend, canPlay: true,
  };
}

export function createTouchCard({ challenge, openPair, addFriend, tooFar, close }) {
  const host = el('div', 'pz-touch');
  host.hidden = true;
  const ctx = { who: null, model: null, agent: null };
  const view = createTouchCardView({
    t, tn, icon: viewIcon,
    close() { close(); },
    challenge() { if (ctx.who) challenge(ctx.who); },
    playTogether() { if (ctx.model && openPair(ctx.model)) close(); else tooFar(); }, // too far: a toast, the card stays
    addFriend() { if (ctx.agent != null) { addFriend(ctx.agent); close(); } },
  });
  host.append(view.el);
  document.body.append(host);
  return {
    host,
    /** Show the card for `answer`; `info` = { agent, model, who, name, face, petName }. */
    show(answer, info) {
      Object.assign(ctx, { who: info.who, model: info.model, agent: info.agent });
      host.hidden = false;
      view.update(touchCardData(answer, info));
    },
    hide() { view.update(null); host.hidden = true; ctx.who = ctx.model = ctx.agent = null; },
  };
}
