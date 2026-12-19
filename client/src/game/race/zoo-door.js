/**
 * Đua Thú at Sở Thú (FEATURES.zooAnimalRace; server: server/src/race/zoo.js), the door the home game's bundle carries: in a room of
 * Sở Thú it downloads the old animal race (./index.js the race, ./panel.js its lobby / bar / result cards and its block of the games card),
 * the games card itself (ui/games-card.js, opened by the 🎮 booth kept on the plaza: Booth.open) and the two stylesheets the race
 * HUD needs, then asks the server for the race as it is (the room's messages came before the chunk did). No button of its own.
 * Imported by main.ts; the old zoo's booth race is the same plug-in through client/src/plugins.js. Đua Mây at Sở Thú is ../lane-race/zoo-door.js.
 */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';

{
  let loading = null;
  const load = () => loading || (loading = Promise.all([
    import('./index.js'), import('./panel.js'), import('../../ui/games-card.js'), import('./race.css'),
    import('../hide-seek/hide-seek.css'), // (the race bar and lobby card share its .hideBar / .hb-* rules)
  ]).catch(e => { loading = null; throw e; }));
  let meta = null;
  Network.on('onJoined', data => {
    meta = data && data.meta && data.meta.plaza ? data.meta : null;
    if (!meta) return;
    const here = meta;
    load().then(() => Network.whenJoined(() => {
      if (meta === here) Network.send(MSG.GAME, { game: 'race', type: 'sync', payload: {} });
    })).catch(e => console.error('[zoo animal race]', e));
  });
}
