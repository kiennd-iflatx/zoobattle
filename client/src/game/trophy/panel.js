/**
 * The yard's trophies in the Bag (the "Cúp" tab, ui/bag.js Bag.tab): each trophy given so far as a tile; the picked one says what it is
 * and has one button at the foot, Đặt ở chỗ mình đứng / Cất vào túi. The server decides everything (server/src/trophy, MSG.HOME_TROPHY).
 * Only at one's own home (away, the tab is gone: a visitor's look has no bag).
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { app } from '../player.js';
import { yardPoint } from './world.js';

let look = null;
const send = (op, extra = {}) => Network.send(MSG.HOME_TROPHY, { op, ...extra });
const known = id => !!gameData.trophy.items[id]; // (a decoration the game no longer has is skipped, never an error)
const stands = id => !!(look && look.placed.some(p => p.id === id));

export const TrophyTab = {
  heard(l) { look = l; },
  /** The tab is there at one's own home (empty too: it says how to earn one). */
  get shown() { return !!(look && look.mine); },
  items() { return look && look.mine ? look.owned.filter(known).map(id => [id, stands(id) ? '✓' : '']) : []; },
  describe(id) {
    const it = gameData.trophy.items[id];
    return it ? `${it.name} · ${stands(id) ? t('trophy.inYard') : t('trophy.inBag')}` : '';
  },
  action(id) {
    if (!known(id) || !look || !look.mine) return null;
    return stands(id)
      ? { label: t('trophy.pick'), run: () => { Sound.play('click'); send('pick', { id }); } }
      : { label: t('trophy.place'), run: () => {
        Sound.play('click');
        const p = app.player && yardPoint(app.player.g.position.x, app.player.g.position.z);
        if (p) send('place', { id, x: p.x, z: p.z, yaw: app.player.g.rotation.y });
      } };
  },
  /** What the picked trophy does when tapped (its own line), for the foot's tooltip. */
  desc(id) { const it = gameData.trophy.items[id]; return it ? it.desc : ''; },
};
