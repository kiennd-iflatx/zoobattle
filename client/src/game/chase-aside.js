/**
 * The chase (third-person) view steps aside while the local player is in a race round (Đua Mây has its own camera, Đua Thú
 * gets the usual booth view with its look-ahead) and comes back by itself when the round ends, whatever ended it
 * (finish, give-up, kick, disconnect, a restart): one rule for every game, driven from app.js each frame.
 * `st.was` = the player's chosen view is the chase one and is only set aside now.
 */
export const makeAside = () => ({ was: false });

/**
 * One frame's decision. `aside` = a game wants its own view now; `fpv` = the chase view is on; `inGame` = in the world; `hold` = a focus moment is on (app.viewFocus).
 * @returns 'off' (switch the chase view off), 'on' (switch it back on) or null.
 */
export function asideStep(st, { aside, fpv, inGame, hold }) {
  if (!inGame) { st.was = false; return null; } // left the world: reset cleanly, nothing to restore
  if (aside) { if (fpv) { st.was = true; return 'off'; } return null; }
  if (st.was) {
    if (hold) return null; // a focus moment (a hatch, a pen rise) holds the frame: the view returns once it ends
    st.was = false; return fpv ? null : 'on';
  }
  return null;
}
