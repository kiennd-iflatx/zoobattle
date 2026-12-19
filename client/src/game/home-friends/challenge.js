/** Going to duel at somebody's home. */
import { UI } from '../../ui/hud.js';
import { loadGame } from '../duel/parts.js';
import { t } from '../../i18n.js';

/** A match at their home; `fight`: the row of my record it pays back. */
export async function challenge(userId, fight) {
  const quick = import.meta.env.DEV && new URLSearchParams(location.search).has('duelquick') ? { quick: true } : {};
  try { (await loadGame()).openDuel({ home: 0, who: userId, ...(fight ? { fight } : {}), ...quick }); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); }
}
