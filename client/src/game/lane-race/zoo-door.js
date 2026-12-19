/**
 * Đua Mây at Sở Thú (FEATURES.zooRace; server: server/src/lane-race/zoo.js), the door the home game's bundle carries: in a room of
 * Sở Thú it downloads the old lane race (./index.js the race, ./panel.js its lobby card, HUD and result, and its block of the games
 * card, whose sign-up is ./zoo-signup.js), the games card itself (ui/games-card.js, opened by the 🎮 booth kept on the plaza, as for
 * Đua Thú) and the race's stylesheet, then asks the server for the race as it is (the room's messages came before the chunk did).
 * No gate, no button of its own. Imported by main.ts; the old zoo's booth race is ./plugin.js (client/src/plugins.js).
 */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';

{
  let loading = null;
  const load = () => loading || (loading = Promise.all([
    import('./index.js'), import('./panel.js'), import('../../ui/games-card.js'), import('./lane-race.css'),
  ]).catch(e => { loading = null; throw e; }));
  let meta = null;
  Network.on('onJoined', data => {
    meta = data && data.meta && data.meta.plaza ? data.meta : null;
    if (!meta) return;
    const here = meta;
    load().then(() => Network.whenJoined(() => {
      if (meta === here) Network.send(MSG.GAME, { game: 'cloud', type: 'sync', payload: {} });
    })).catch(e => console.error('[zoo cloud race]', e));
  });
}
