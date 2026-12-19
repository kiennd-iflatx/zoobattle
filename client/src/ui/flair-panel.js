/**
 * Phong cách in the wardrobe (ui/wardrobe.js): the text of what opens a look for free, and buying one. The server decides
 * (MSG.FLAIR_BUY / FLAIR_WEAR, server/src/flair.js); a look just bought is put on at once.
 * A Hộp quà look (game-data `source: 'box'`) has no price: until a box gives it, it can still be tried on; once had it is worn like any other.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Profile } from '../game/profile-state.js';
import { t } from '../i18n.js';

const ITEMS = gameData.flair.items;
const LEAGUE = (gameData.league && gameData.league.tiers) || [];

/** "Lên cấp 5" … — what opens a look for free. */
export function unlockText(u) {
  if (!u) return '';
  return Object.entries(u).map(([k, v]) => {
    // "tối đa 5 loài" read as "at most 5": say the friendship it takes, and where the player is now
    const st = Profile.state;
    if (k === 'level') return st && st.level < v ? t('bag.flULevelNow', { n: v, now: st.level }) : t('bag.flULevel', { n: v });
    if (k === 'bestFriends') return t('bag.flUBest', { max: gameData.friendship.max, n: v });
    if (k === 'streak') return t('bag.flUStreak', { n: v });
    if (k === 'league') return t('bag.flULeague', { name: (LEAGUE[v - 1] && LEAGUE[v - 1].name) || t('bag.flULeagueN', { n: v }) });
    if (k === 'achievement') return t('bag.flUAch', { name: (gameData.achievements[v] || {}).name || v });
    if (k === 'invites') return t('bag.flUInvites', { n: v });
    return '';
  }).filter(Boolean).join(' · ');
}

/** Buy a look (worn once bought). */
export const buyLook = id => Network.send(MSG.FLAIR_BUY, { id });

// A look just bought goes on at once; refusals say why
Network.on('onGameResult', (r) => {
  if (!r || (r.op !== 'flair_buy' && r.op !== 'flair_wear')) return;
  if (r.op === 'flair_buy' && r.ok && ITEMS[r.id]) {
    Network.send(MSG.FLAIR_WEAR, { slot: ITEMS[r.id].slot, id: r.id });
  }
});
