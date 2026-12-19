/**
 * The live view (the AI live channel "Nana", step 1), the client's side of the plug-in. A resident account (the server's
 * users.is_resident, told by /auth/me `resident`; scripts/set-resident.js) opens it on every page load; any account
 * opens it with `?live=1` in a dev or QA build only. The view itself (./view.js: the 16:9 stage, the side column, the
 * LIVE badge, the calm camera ./camera.js, the placeholder body ./body.js, `window.__live`) is a chunk downloaded only
 * then: a normal player never loads it. `?live=1&body=0` (or a resident's `?body=0`): no placeholder body (the brain).
 * Hooks it answers (game/feature-hooks.js):
 *   live.resident() → bool   this page's account is a resident (mp-integration: no start card; homequest: no quest line)
 *   live.on() → bool         the live view is up on this page
 * No server part of its own: the resident's skips are server/src/homequest and league.js. Remove it: this folder, its
 * line in main.ts, ui-packs/v1/features/live.css and shared/i18n/<lang>/live.json.
 */
import { Network } from '../../network.js';
import { Auth } from '../../auth.js';
import * as Hooks from '../feature-hooks.js';
import { fresh } from '../../fresh-import.js';
import { liveMode } from './rules.js';

const loadView = fresh(() => import('./view.js'));
const DEV_BUILD = !!(import.meta.env.DEV || import.meta.env.VITE_QA === '1');

const resident = () => { const u = Auth.getUser(); return !!(u && u.resident); };
let view = null, starting = false;

Hooks.define('live.resident', resident);
Hooks.define('live.on', () => !!view);

/** Whether the home just joined is this account's own (a guest's unsaved home has no owner id of an account). */
function ownHome(data) {
  const meta = (data && data.meta) || {}, me = Auth.getUser();
  if (meta.plaza || !meta.isWorld) return false;
  const owner = meta.worldOwnerId;
  return !owner || owner < 0 || !!(me && me.id === owner);
}

Network.on('onJoined', (data) => {
  const mode = liveMode({ resident: resident(), search: location.search, devBuild: DEV_BUILD });
  if (!mode.on) return;
  const home = ownHome(data);
  if (view) { view.joined(home); return; }
  if (starting) return;
  starting = true;
  loadView().then((m) => { view = m.startLive({ body: mode.body }); view.joined(home); })
    .catch((e) => { starting = false; console.error('[live] view:', e); });
});
