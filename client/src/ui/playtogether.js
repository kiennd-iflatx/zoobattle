/**
 * Play together, the glue between the game and the pure view (ui/playtogether-view.js, target 19): one view holds the
 * three small surfaces, each fed by its own game module through `PlayTogether.set(...)`:
 *   card (A)               ui/player-icons.js: the action card over a nearby player's head
 *   incoming / outgoing (B) ui/interact-popup.js: the invitation cards at the top
 *   link (C)               ui/interact-popup.js: the bar while holding hands / carrying / in a train
 * The game modules register what each callback does with `PlayTogether.on({ invite, closeCard, accept, decline, cancel, release })`;
 * another plug-in may add its own section at the end of the card with `PlayTogether.section(fn)` (Cà khịa).
 * The view is built the first time something is shown (a player who never plays together pays nothing) and kept after.
 * Every `set` feeds the view at once; the view writes only what changed.
 */
import { createPlayTogetherView } from './playtogether-view.js';
import { viewIcon } from './pack-icon.js';
import { t, tn } from '../i18n.js';

const state = { card: null, incoming: [], outgoing: [], hasKeyboard: false, link: null };
const handlers = {};
const sections = []; // fn(card | null) → node | null: a plug-in's section at the end of the card (PlayTogether.section)
let view = null;

const idle = () => !state.card && !state.incoming.length && !state.outgoing.length && !state.link;
const call = name => (...args) => { if (handlers[name]) handlers[name](...args); };

function build() {
  view = createPlayTogetherView({
    t, tn, icon: viewIcon,
    invite: call('invite'), closeCard: call('closeCard'), accept: call('accept'), decline: call('decline'),
    cancel: call('cancel'), release: call('release'),
  });
  document.body.append(view.el);
  // a tap on the card is the card's: it never reaches what listens on the world behind it (the old menu did the same)
  view.parts.card.addEventListener('pointerdown', e => e.stopPropagation());
}

export const PlayTogether = {
  /** Register what the callbacks do (each module its own: invite / closeCard, accept / decline / cancel / release). */
  on(map) { Object.assign(handlers, map); },
  /** Change some of the three parts: { card, incoming, outgoing, hasKeyboard, link }. */
  set(patch) {
    if (patch && 'card' in patch && sections.length) {
      const c = patch.card, extra = [];
      for (const fn of sections) { try { const n = fn(c || null); if (c && n) extra.push(n); } catch (e) { console.error('[playtogether section]', e); } }
      patch = { ...patch, card: c ? { ...c, extra } : null };
    }
    Object.assign(state, patch);
    if (!view) { if (idle()) return; build(); }
    view.update(state);
  },
  /** A section at the end of the action card, from another plug-in: `fn(card)` → its node (or null) at every feed of the card
   *  (card = the card's data, `who` = the agent it is for); `fn(null)` when the card closes. It must be cheap (called often). */
  section(fn) { if (typeof fn === 'function') sections.push(fn); },
  /** Close the action card (what its ✕ does): a section's own act that is done with it. */
  closeCard() { call('closeCard')(); },
  /** True while the action card (A) is shown. */
  get cardOpen() { return !!state.card; },
};
