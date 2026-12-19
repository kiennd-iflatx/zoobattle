/**
 * Find an element by data-ui. Names are declared once in ref-names/*.js (one or many).
 * uiRef / uiRefAll are for elements other modules must reach. Inside a panel, use panel.ref.
 */
const mods = import.meta.glob('./ref-names/*.js', { eager: true });

export const REF = {};
for (const mod of Object.values(mods)) {
  const names = (mod && mod.names) || {};
  for (const [name, kind] of Object.entries(names)) {
    if (REF[name] && import.meta.env && import.meta.env.DEV) console.warn('[ui] data-ui declared twice:', name);
    REF[name] = kind === 'many' ? 'many' : 'one';
  }
}

function dev() {
  return !!(import.meta.env && import.meta.env.DEV);
}

function list(name, root) {
  const sel = '[data-ui="' + String(name).replace(/"/g, '') + '"]';
  const scope = root && root.querySelectorAll ? root : document;
  return [...scope.querySelectorAll(sel)];
}

function warn(name, found) {
  if (!dev()) return;
  const kind = REF[name];
  if (!kind) console.warn('[ui] data-ui not declared:', name);
  else if (kind === 'one' && found !== 1) console.warn('[ui] data-ui', name, 'expected 1, found', found);
}

export function uiRefAll(name) {
  const all = list(name);
  warn(name, all.length);
  return all;
}

export function uiRef(name) {
  const all = list(name);
  warn(name, all.length);
  return all[0] || null;
}

/** Lookup scoped to one panel. */
export function panelRef(root, name) {
  const all = list(name, root);
  if (dev() && REF[name] === 'one' && all.length > 1) console.warn('[ui] data-ui', name, 'expected 1 inside the panel, found', all.length);
  return all[0] || null;
}
