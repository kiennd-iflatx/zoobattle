/**
 * The small panel by a face-up foe card, shown while a hunter of mine is picked: what hunting it would come to ("Thắng, còn 40%",
 * "Thua", "Sát nút"), "Có thể nổ dây chuyền ×N", "Có thể gắng gượng"; a face-down card says "?". It shows only what the hunter can see.
 * Placed by the card's top edge on the screen (under it where there is no room), never over the middle of the table.
 */
import { el } from '../../../ui/dom.js';
import { t, localeOf } from '../../../i18n.js';
import gameData from '@shared/game-data';
import { previewWords, multText } from './rules.js';
import './v3.css';

/** The engine's own previewHunt, loaded the first time a hunter may be picked (its chunk holds the engine). */
let real = null;
const loadPreview = () => real || import('@shared/duel/preview').then(m => { real = m.previewHunt; return real; });
/** The counters table of the elements: kim beats moc, ... (as the engine's `rules.counters`). */
const counters = () => Object.fromEntries(Object.entries(gameData.spirits.elements).map(([k, v]) => [k, v.beats]));
/** @returns {object | null} previewHunt's answer for the hunter at `att` against the card at `tgt` (null: not loaded yet) */
function previewOf(view, att, tgt, fed) {
  if (!real) return null;
  const A = view.players[att.side].slots[att.slot], B = view.players[tgt.side].slots[tgt.slot];
  return A ? real(view, A, B || null, { data: gameData.duel, counters: counters(), mercy: fed ? c => fed.includes(c.id) : undefined }, att.side) : null;
}

export class Preview {
  /** @param {HTMLElement} layer where the panels go @param {(side: number, slot: number) => number[][]} corners a card's four corners on the screen */
  constructor(layer, corners) { loadPreview(); this.box = el('div', 'v3-pvs'); layer.append(this.box); this.corners = corners; this.at = new Map(); this.fed = null; }
  /** The species of my Linh Thú that are fed (the server's `fed`): only a hunter of mine among them may be said to stand on its grit. */
  setFed(fed) { if (Array.isArray(fed)) this.fed = fed; }
  /** Panels for `targets` [{ side, slot }] of the hunter `from` ({ side, slot }) in `view`. */
  draw(view, from, targets, top = 0) {
    this.box.replaceChildren(); this.at.clear();
    if (!view || !from) return;
    const c0 = this.corners(1, 0), c1 = this.corners(1, 1), pitch = Math.abs((c1[0][0] + c1[1][0]) / 2 - (c0[0][0] + c0[1][0]) / 2); // (the cards stand this far apart: a panel is no wider)
    for (const g of targets) {
      const p = previewOf(view, from, { side: g.side, slot: g.slot }, this.fed), w = previewWords(p), pts = this.corners(g.side, g.slot), e = el('div', `v3-pv ${w.head.tone}`);
      const head = el('b', '', t(w.head.key, w.head.params));
      e.append(head);
      for (const l of w.lines) e.append(el('i', '', t(l.key, l.params && l.params.mult !== undefined ? { ...l.params, mult: multText(l.params.mult, localeOf()).slice(1) } : l.params)));
      const wide = Math.max(64, pitch - 4), x = (pts[0][0] + pts[1][0]) / 2, y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
      e.style.maxWidth = `${Math.round(wide)}px`; e.style.left = `${Math.round(x)}px`;
      this.box.append(e);
      const h = e.offsetHeight, above = y0 - h - 6 > top;
      e.style.top = `${Math.round(above ? y0 - 6 : y1 + 6)}px`; e.style.transform = `translate(-50%,${above ? '-100%' : '0'})`;
      this.at.set(`${g.side}:${g.slot}`, e);
    }
  }
  /** The panel of the target the finger is over stands out. */
  hot(g) { for (const [k, e] of this.at) e.classList.toggle('hot', !!g && k === `${g.side}:${g.slot}`); }
  clear() { this.box.replaceChildren(); this.at.clear(); }
  free() { this.box.remove(); }
}
