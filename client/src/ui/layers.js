/**
 * Layer stacks — fixed flex columns for the transient HUD layers (the zones of ui/hud-frame.js):
 *
 *   header  zone 2: the room's event banner, in the header row or a row of its own under it
 *   top     zone 5: invitations, lobbies, a booth game's bar, results — centred under the header
 *   bottom  zone 7: the hint lane on the bottom edge — my own event line, "Buông tay", toasts above
 *   news    the news column on the left edge under zone 1 (ui/notifications.js), away from the player,
 *           the hands and the cards; screens without room beside (phones upright) put the news in `top`
 *
 * A layer keeps its own `hidden` and never sets top/bottom itself: the stack lays the visible ones out
 * in priority order (CSS `order`, lower = nearer the screen edge), so they never overlap and need no
 * measuring. Where each stack sits per screen is in styles/hud (event.css, cards.css, hint-lane.css, news.css).
 */
import { DESKTOP } from './screen.js';

function makeStack(id) {
  const root = document.createElement('div');
  root.className = 'layers';
  root.id = id;
  document.body.append(root);
  return {
    root,
    /**
     * @param {HTMLElement} element
     * @param {{ priority?: number }} [opts] lower = nearer the edge; default 50
     */
    add(element, { priority = 50 } = {}) {
      element.style.order = String(priority);
      element.classList.add('layer');
      root.append(element);
      return element;
    },
    remove(element) { element.remove(); },
  };
}

export const Layers = {
  top: makeStack('layersTop'),
  bottom: makeStack('layersBottom'),
  header: makeStack('layersHeader'),
  news: makeStack('layersNews'),
};

/** True on a desktop screen (ui/screen.js, the one place for breakpoints); kept here for older imports. */
export { DESKTOP };
