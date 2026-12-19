/**
 * What the screen knows of Cà khịa (one object, shared by the always-there part ./plugin.js and the downloaded parts):
 *   where      'zoo' (a room of Sở Thú) | 'home' (my own home) | null
 *   me         op 'me' (band, title, shown, titles, counts, left, targetLeft) of my account
 *   mySquad    species ids of my squad (my row of Sở Thú's 'pets', kept on the device: the duel's VS pictures ask at home)
 *   marks      agentId → { band (server ms), title } of the people and bots here (op 'marks', the lock's bands at the fight's end)
 *   fights     id → the server's view of a fight on now (+ script, helped, over)
 *   look       the last 'look' answer, for the agent `lookWho`
 */
export const S = {
  where: null,
  me: null,
  mySquad: [],
  marks: new Map(),
  fights: new Map(),
  look: null,
  lookWho: null,
};

const SQUAD_KEY = 'khia.squad';
try { const v = JSON.parse(localStorage.getItem(SQUAD_KEY) || '[]'); if (Array.isArray(v)) S.mySquad = v.filter(x => typeof x === 'string'); } catch (e) { /* (no storage: Sở Thú tells again) */ }
/** My squad as Sở Thú showed it (kept for the VS pictures at home). */
export function setMySquad(ids) {
  S.mySquad = ids.slice(0, 8);
  try { localStorage.setItem(SQUAD_KEY, JSON.stringify(S.mySquad)); } catch (e) { /* (private mode) */ }
}
