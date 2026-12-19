/**
 * Notice lines (target 06, contract contracts/06-notices.md). Pure view: no game, sound, storage or network.
 * The game raises the lines (toast) and drops them after their time; this view only draws what update() gives:
 * at most two small cream pills, oldest on top, under the HUD quest line (top-left), above panels and cards.
 * Each line: the pixel icon in its box on the left (when the line has one), the words (already translated by the
 * raising feature, may hold inline pixel icons as nodes), what a player typed (`raw`, plain text), and a "×N" badge
 * when the same message came N times. `leaving` fades the line out; the game removes it after the fade.
 * Never a button, never a ✕: the column takes no tap (taps fall through to the world); a polite live region.
 *
 * createNoticesView({ t, tn, icon }) -> { el, update(data), destroy() }
 */
import { notice, noticeStack } from '../ui2/widgets.js';

const MAX = 2;

/* Picture nodes (the icon box, inline icons in the words) need the framework patch (PATCH-06 §1); without it the
   line has no icon box and only the words of a rich text. */
const NODE_ICON = (() => {
  try {
    const pic = document.createElement('i');
    const probe = notice({ icon: pic, text: 'a' });
    return probe.el.contains(pic);
  } catch (e) {
    return false;
  }
})();

function str(v) {
  return v == null ? '' : String(v);
}

export function createNoticesView({ t, tn, icon }) {
  void t;
  void tn;
  const pics = new Map(); /* line id -> { name, node }: one picture per line, kept while its icon stays */
  const stack = noticeStack({ items: [], ui: 'notices', under: 'line' });

  function picFor(id, name) {
    if (!name || !NODE_ICON || typeof icon !== 'function') return null;
    const have = pics.get(id);
    if (have && have.name === name) return have.node;
    const node = icon(name) || null;
    pics.set(id, { name, node });
    return node;
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const limit = Math.min(MAX, Math.max(1, Math.floor(Number(d.limit)) || MAX));
    const lines = (Array.isArray(d.lines) ? d.lines : []).filter((l) => l && typeof l === 'object').slice(-limit);
    const seen = new Set();
    const items = lines.map((l, i) => {
      const id = l.id != null ? str(l.id) : '#' + i;
      seen.add(id);
      const count = Math.floor(Number(l.count)) || 1;
      return {
        id,
        icon: picFor(id, l.icon ? str(l.icon) : ''),
        text: Array.isArray(l.text) ? (NODE_ICON ? l.text : l.text.filter((x) => typeof x === 'string' || typeof x === 'number').join('')) : str(l.text),
        raw: str(l.raw),
        badge: count >= 2 ? '\u00d7' + count : '',
        leaving: !!l.leaving,
      };
    });
    for (const id of [...pics.keys()]) if (!seen.has(id)) pics.delete(id);
    stack.update({ items, ui: 'notices', under: 'line' });
  }

  function destroy() {
    pics.clear();
  }

  return { el: stack.el, update, destroy };
}
