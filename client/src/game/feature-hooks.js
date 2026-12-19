/**
 * Feature hooks (client twin of server/src/feature-hooks.js): what core code asks of a plug-in feature without
 * importing it. A plug-in's manifest (client/src/plugins.js) defines its answers when it loads; core code asks by
 * name and gets the fallback when no plug-in answers (the feature removed).
 *   define(name, value)          one answer per name (a function, or an object of functions)
 *   get(name) → value | null
 *   call(name, fallback, ...a)   the hook's answer (a function), or `fallback` when nobody answers
 *   on(name, fn) / emit(name, …) a signal several may listen to (emit before anyone listens is dropped)
 * Names in use (Đột Nhập Bất Ổn, client/src/game/raid/plugin.js):
 *   raid.panel        { open, randomRaid, revenge(logId), seen, replay(logId) }  guide-chain, away card, species profile
 *   shrine            { altarSpot, gateSpot, penRect, setShrineHooks, eggHalo, altarRim, setNestChip }  spirit-nest
 *   shrine.altar      signal: the shrine's altar moved (a rebuild): spirit-nest moves the nest to it
 *   hatch.mult(bac)   the egg hatch time multiplier of a Bậc (spirit-nest; 1 without)
 *   hatch.fasterPct(bac)  the same as "% faster" (spirit-panel; 0 without)
 *   prank.stache(id)  my beast `id` wears a prank moustache now (home-friends; the duel's flat pictures draw it)
 *   friends.tabs      { list() → [{ id, label, dot }], draw(id, host) }  a plug-in's tabs in the Xã hội panel (ca-khia: Danh hiệu, Lịch sử)
 *   khia.fights()     the Cà khịa fights going on here [{ id, x, z }] (ca-khia; Sở Thú's map)
 * A leaf: it imports nothing.
 */
const slots = new Map();
const signals = new Map();

export function define(name, value) { slots.set(name, value); }
export function get(name) { return slots.has(name) ? slots.get(name) : null; }
export function call(name, fallback, ...args) { const f = slots.get(name); return typeof f === 'function' ? f(...args) : fallback; }
export function on(name, fn) { if (!signals.has(name)) signals.set(name, []); signals.get(name).push(fn); }
export function emit(name, ...args) { for (const fn of signals.get(name) || []) fn(...args); }
