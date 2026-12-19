/* Gallery registry: every screen demo registers here (registerScreen(name, build)); the gallery opens one alone at
   /ui-gallery.html?screen=<name> (a dock held full screen). Options stay in the URL (v=, view=, data=, sheet=). */
const REGISTRY = {};
const MARGIN = 'inset:calc(var(--ui-margin) + var(--ui-safe-top)) calc(var(--ui-margin) + var(--ui-safe-right)) calc(var(--ui-margin) + var(--ui-safe-bottom)) calc(var(--ui-margin) + var(--ui-safe-left))';

/** mode 'margin' keeps the safe margin around the demo; 'edge' fills the whole page. */
export function registerScreen(name, build, mode = 'margin') { REGISTRY[name] = { build, mode }; }
export function registerScreens(map, mode) { for (const [name, build] of Object.entries(map)) registerScreen(name, build, mode); }

/** Called by the gallery: the demo for ?screen=<name>, held in a full-screen box, or null when the name is unknown. */
export function openScreen(name) {
  const entry = REGISTRY[name];
  if (!entry) return null;
  const hold = document.createElement('div');
  hold.style.cssText = 'position:fixed;display:flex;flex-direction:column;justify-content:center;' + (entry.mode === 'edge' ? 'inset:0' : MARGIN);
  hold.append(entry.build());
  return hold;
}

/** The pick of demo variants: ?v=<n> (default 0). */
export const variant = () => Number(new URLSearchParams(location.search).get('v') || 0);
