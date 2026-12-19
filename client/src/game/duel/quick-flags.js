/**
 * The QA switches of a hunt (`?duelquick` in a dev or QA build): the extra fields of `openDuel` that make a match short.
 * Kept apart so the screens that start a match (hunt.js, map.js) carry no `import.meta`.
 * @param {boolean} hunt the free hunt (QA builds too, and the win / 2 s turn flags scripts/qa/smoke.mjs sets); the map: dev builds, `quick` only
 */
export function quickFlags(hunt) {
  const on = (import.meta.env.DEV || (hunt && import.meta.env.VITE_QA === '1')) && new URLSearchParams(location.search).has('duelquick');
  if (!on) return {};
  return { quick: true, ...(hunt && window.__duelWin === true ? { win: true } : {}), ...(hunt && window.__duelClock === true ? { clock: true } : {}) };
}
