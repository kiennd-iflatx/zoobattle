/**
 * The pen's panel and its Gom Xèng show, downloaded when first needed (the home itself only needs the pen in the world:
 * pen-world.js). `PenPanel` and `GomXu` here answer like the real ones (./pen-panel.js, ./gom-xu.js); a call before the module
 * is there waits for it and runs in order. The module is also fetched in an idle moment a few seconds after the home shows
 * (never on a saving or 2G link), so a first tap on the pen finds it already in.
 */
import { fresh } from '../../fresh-import.js';

const load = fresh(() => import('./pen-panel.js'));
let mod = null, held = null; // held: the newest 'pen' view heard before the module came (it is given to the panel first)
const ready = () => load().then(m => {
  if (!mod) { mod = m; if (held) { m.PenPanel.heard(held); held = null; } }
  return m;
});
const later = fn => ready().then(fn).catch(e => console.error(e));

export const PenPanel = {
  open: opts => later(m => m.PenPanel.open(opts)),
  openSheet: id => later(m => m.PenPanel.openSheet(id)),
  close: () => { if (mod) mod.PenPanel.close(); },
  addEgg: e => { if (mod) mod.PenPanel.addEgg(e); },
  heard: v => { if (mod) mod.PenPanel.heard(v); else held = v; },
};

export const GomXu = {
  pending: () => !!mod && mod.GomXu.pending(),
  settle: d => { if (mod) mod.GomXu.settle(d); },
  release: () => { if (mod) mod.GomXu.release(); },
  cancel: () => { if (mod) mod.GomXu.cancel(); },
};

export { eggLook } from './egg-look.js';

let warmed = false;
/** Fetch the panel in an idle moment (once), unless the link is saving data or slow. */
export function warmPenPanel() {
  if (warmed) return;
  warmed = true;
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
  setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(() => ready().catch(() => {}), { timeout: 4000 }) : ready().catch(() => {})), 5000);
}
