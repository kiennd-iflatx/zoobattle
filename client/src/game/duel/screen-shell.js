/**
 * The frame round a duel screen drawn by a ui2 view (Đi săn: hunt.js, Bản đồ săn: map.js). The view brings its own panel; this puts it
 * in a dock on the page, marks the dock with the class the match's CSS knows (`dh` / `dm`, `over` when it lies over a match's end) and
 * gives back what the old screens did round them: a tap on the bare dock (outside the panel) is `onOutside`, the little screens the
 * hunt opens over itself (help, the deck, a card shown big) are put in the dock (`root`), and `destroy()` takes everything away.
 * Built when the screen opens, destroyed when it closes (as the old screens were): the next open starts from nothing.
 */
import { dock } from '../../ui2/panel.js';

/**
 * @param {{ el: HTMLElement, destroy(): void }} view a create…View() result
 * @param {string[]} classes marker classes of the dock
 * @param {() => void} [onOutside] a tap on the dock itself, round the panel
 * @returns {{ root: HTMLElement, destroy(): void }}
 */
export function mountScreen(view, classes, onOutside) {
  const held = dock(view);
  const root = held.el;
  root.classList.add(...classes);
  if (onOutside) root.addEventListener('click', (e) => { if (e.target === root) onOutside(); });
  document.body.append(root);
  let dead = false;
  return {
    root,
    destroy() {
      if (dead) return;
      dead = true;
      held.destroy();
      view.destroy();
      root.remove();
    },
  };
}
