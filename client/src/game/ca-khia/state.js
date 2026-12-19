/**
 * What the screen knows of Cà khịa (one object, shared by the always-there part ./plugin.js and the downloaded parts):
 *   where      'zoo' (a room of Sở Thú) | 'home' (my own home) | 'visit' (someone else's home) | null
 *   me         op 'me' (band, title, shown, titles, counts, left, targetLeft) of my account
 *   home       op 'home' { owner, band }: the visited home owner's bandage (their Linh Thú there wear it)
 *   marks      agentId → { band (server ms), title } of the people and bots here (op 'marks', the lock's bands at the fight's end)
 *   fights     id → the server's view of a fight on now (+ script, helped, over)
 *   look       the last 'look' answer, for the agent `lookWho`
 */
export const S = {
  where: null,
  me: null,
  home: null,
  marks: new Map(),
  fights: new Map(),
  look: null,
  lookWho: null,
};

