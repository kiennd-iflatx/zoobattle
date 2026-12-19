/**
 * Play together, the glue between the game and the pure view (ui/playtogether-view.js, target 19): one view holds the
 * three small surfaces, each fed by its own game module through `PlayTogether.set(...)`:
 *   card (A)               ui/player-icons.js: the action card over a nearby player's head
 *   incoming / outgoing (B) ui/interact-popup.js: the invitation cards at the top
 *   link (C)               ui/interact-popup.js: the bar while holding hands / carrying / in a train
 * The game modules register what each callback does with `PlayTogether.on({ invite, closeCard, accept, decline, cancel, release })`.
 * The view is built the first time something is shown (a player who never plays together pays nothing) and kept after.
 * Every `set` feeds the view at once; the view writes only what changed.
 */
import { createPlayTogetherView } from './playtogether-view.js';
import { viewIcon } from './pack-icon.js';
import { t, tn } from '../i18n.js';

const state = { card: null, incoming: [], outgoing: [], hasKeyboard: false, link: null };
const handlers = {};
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
    Object.assign(state, patch);
    if (!view) { if (idle()) return; build(); }
    view.update(state);
  },
  /** True while the action card (A) is shown. */
  get cardOpen() { return !!state.card; },
};
