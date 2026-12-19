/**
 * The home game's quests (FEATURES.homeQuests), the client's side of the plug-in: one line under the level chip (./line.js),
 * its panel (./panel.js), the way to a task (./go.js), the Linh Thú in the yard (./beast.js), and the
 * newcomer's scenario that comes before them (game/intro, downloaded for a newcomer only). The server decides everything:
 * server/src/homequest (its header documents MSG.HOME_QUEST). Remove it: this folder and its lines (listed there).
 */
import './homequest.css';
import { Network } from '../../network.js';
import { Profile } from '../profile-state.js';
import { initLine } from './line.js';
import { initBeast } from './beast.js';
import { Quest } from './state.js';
import { app } from '../player.js';
import { getWorld } from '../state.js';
import * as Hooks from '../feature-hooks.js';
import { fresh } from '../../fresh-import.js';

const loadIntro = fresh(() => import('../intro/index.js'));

Network.on('onHomeQuest', d => { if (!Hooks.call('live.resident', false)) Quest.heard(d); }); // (a resident of the live channel has no quest line nor scenario: game/live-view)
Network.on('onLeagueResult', d => Quest.lastWeek(d));
Profile.on(p => { if (!p) Quest.clear(); });
Quest.setZooCtx(() => { // what Sở Thú has now, for the tasks that wait on it (./pick.js)
  const w = getWorld();
  return { moment: !!Hooks.call('moment.now', null), people: w ? w.people.filter(p => p !== app.player && p.g && p.g.visible).length : 0 };
});
initLine();
initBeast();
Quest.on(what => {
  if (what !== 'state' || !Quest.intro) return;
  document.body.classList.add('intro-on'); // (its first moment: before the package is here)
  loadIntro().then(m => m.start()).catch(e => { console.error(e); document.body.classList.remove('intro-on'); });
});
