/**
 * HUD button registry (UI v2): modules declare their top-right button once (HudBar.define: order, icon, label, onClick,
 * visible) and the registry keeps what the HUD view (ui/hud-view.js, fed by ui/hud-glue.js) needs: the buttons sorted by
 * order, a badge count, an "on" look. It draws nothing: the view draws what this lists.
 *
 * Besides the row buttons it holds what the HUD view shows next to them, fed by game code:
 *   - place buttons (Về nhà in Sở Thú / in a friend's home): HudBar.setPlace(id, spec | null)
 *   - the quest line (game/homequest/line.js): HudBar.setQuest(data | null)
 * Every change calls the subscribers (the glue draws once a frame). No imports, so any module can define at module scope.
 *
 * `handle.el`: the real button on screen once the view drew it, before that a detached model button that keeps the
 * onClick (so `handle.el.click()` presses it) and the class "on" (the view reads it as the pressed look).
 */

const defs = [];           // sorted by order
const places = new Map();  // id -> { id, icon, label, onClick }
const subs = new Set();
let quest = null;
let cardTap = null;
let mounted = false;

const ping = () => { for (const f of subs) f(); };

export const HudBar = {
  /**
   * @param {{ id: string, order: number,
   *           icon?: string, label?: string, onClick?: () => void,
   *           visible?: () => boolean }} def                  // re-evaluated by refresh(); absent = setVisible() decides
   * @returns {{ el: HTMLElement, setBadge(n: number): void, setVisible(v: boolean): void }}
   */
  define(def) {
    const model = document.createElement('button');
    model.type = 'button';
    if (def.onClick) model.addEventListener('click', def.onClick);
    const entry = { id: def.id, order: def.order, icon: def.icon || '', label: def.label || '', visible: def.visible || null, shown: true, badge: 0, model };
    entry.handle = {
      get el() { return document.querySelector(`[data-ui="hud-btn-${String(def.id).toLowerCase().replace(/[^a-z0-9-]/g, '')}"]`) || model; },
      setBadge(n) { const v = Math.max(0, Math.floor(Number(n)) || 0); if (entry.badge !== v) { entry.badge = v; ping(); } },
      setVisible(v) { if (entry.shown !== !!v) { entry.shown = !!v; ping(); } },
    };
    defs.push(entry);
    defs.sort((a, b) => a.order - b.order);
    ping();
    return entry.handle;
  },

  /**
   * Called once from main.ts after every module has had the chance to define its button (main.ts still passes #topbar, which is gone:
   * the argument is not needed any more).
   * @param {unknown} [_bar]
   */
  mount(_bar) { mounted = true; ping(); },
  get mounted() { return mounted; },

  /** Re-run every `visible` predicate (profile changed, screen changed). */
  refresh() { ping(); },

  get(id) { const d = defs.find(x => x.id === id); return d ? d.handle : null; },

  /** The buttons now, in order: { id, icon, label, visible, badge, on, press }. Read by the HUD glue. */
  list() {
    return defs.map(d => ({
      id: d.id, icon: d.icon, label: d.label, order: d.order,
      visible: d.visible ? !!d.visible() : d.shown,
      badge: d.badge, on: d.model.classList.contains('on'),
      press: () => d.model.click(),
    }));
  },

  /** A button of the place (id 'home' | 'visitHome'): spec { icon, label, onClick }, or null to take it away. */
  setPlace(id, spec) {
    const had = places.get(id);
    if (!spec) { if (had) { places.delete(id); ping(); } return; }
    if (had && had.icon === spec.icon && had.label === spec.label && had.onClick === spec.onClick) return;
    places.set(id, { id, icon: spec.icon, label: spec.label, onClick: spec.onClick });
    ping();
  },
  places() { return [...places.values()]; },

  /** The quest line's data (see ui/hud-view.js `quest`) with its callbacks: { ...data, onTap, onPanel, onStart, onChip }; null = no line. */
  setQuest(q) { quest = q || null; ping(); },
  quest() { return quest; },

  /** What a tap on the player card does (the wardrobe's door sets it): fn() | null. */
  setCardTap(fn) { cardTap = typeof fn === 'function' ? fn : null; ping(); },
  cardTap() { return cardTap; },

  /** fn() on every change; returns a function that stops it. */
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};
