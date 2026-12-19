/**
 * Multiplayer Integration: the start. Every load joins the player's own home by itself (no menu, no name or character
 * to pick, no login screen): the session check, a device account for a guest, one join. When anything fails (the server
 * does not answer, the join is refused or hangs, a kick) the small Retry card shows (ui/portal-retry.js).
 */
import { Network } from './network.js';
import { devLog } from './dev-log.js';
import { Multiplayer } from './multiplayer.js';
import { Auth } from './auth.js';
import { firstLoadRetry, startRoute, retryMessageKey } from './instant-play.js';
import { showPortalRetry } from './ui/portal-retry.js';
import { PortalRooms } from './game/portal-rooms.js';
import { app } from './game/player.js';
import { getEngine } from './game/state.js';
import { Registry } from './engine/registry.js';
import gameData from '@shared/game-data';
import { NAME_POOLS } from '@shared/config';
import { t, textOf, lang } from './i18n.js';
import { UI } from './ui/hud.js';

const GUEST_NAME_KEY = 'voxelZoo.playerName';
const pick = list => list[Math.floor(Math.random() * list.length)];

/** The name a guest plays under: the last one used on this device, else a short one in the page's language (the server
 *  makes it unique and marks it "[Khách]"). */
function guestName() {
  try { const n = localStorage.getItem(GUEST_NAME_KEY); if (n) return n; } catch { /* private mode */ }
  const name = lang() === 'vi' ? pick([...NAME_POOLS.female, ...NAME_POOLS.kid]) : UI.randomName();
  try { localStorage.setItem(GUEST_NAME_KEY, name); } catch { /* private mode */ }
  return name;
}

export function initHome() {
  Multiplayer.init();

  // Everyone starts as the first character of game-data (Nana); another one is worn from the wardrobe
  app.character = Registry.characters.get(gameData.characters[0]) ? gameData.characters[0] : [...Registry.characters.keys()][0];

  let server = 'loading'; // does /api/rooms answer: 'loading' | 'up' | 'down'
  let joining = false;    // a join is on its way: no second one
  let joinTimer = 0;
  let firstTries = 0;     // failed first requests (retried with a backoff)
  let missed = 0;         // failed polls in a row: one lost request is not "server down"
  let pendingJoin = null; // retried once the socket connects
  let trying = false, joinGuard = 0, watching = false; // the first join is on its way

  async function fetchRooms() {
    try {
      const res = await fetch('/api/rooms', AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {});
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await res.json();
      missed = 0;
      server = 'up';
    } catch {
      const wait = server === 'loading' ? firstLoadRetry(firstTries++) : null;
      if (wait !== null) { setTimeout(fetchRooms, wait); return; } // first load: a hiccup is not "server down"
      if (++missed >= 2 || server !== 'up') server = 'down';
    }
  }

  Network.on('onConnect', () => {
    if (!pendingJoin) return;
    const join = pendingJoin;
    pendingJoin = null;
    join();
  });
  Network.on('onJoined', () => { joining = false; clearTimeout(joinTimer); });

  async function requestJoin() {
    if (joining) return;
    // A guest's first load makes its device account, so a reload keeps the home and what is in it. (Refused or the
    // server busy: the server still gives the guest a home, one that is not saved.) The open socket reconnects to carry it.
    let madeDevice = false;
    if (!Auth.getUser()) madeDevice = await Auth.ensureDevice();
    const name = guestName();
    app.playerName = name;
    app.requestedName = name;
    const join = () => {
      PortalRooms.plan(); // portal build: an invite's place / instant multiplayer decides the first join (once)
      Multiplayer.joinRoom(name, app.character || 'hero', undefined, PortalRooms.takeStartRoom());
    };
    joining = true;
    clearTimeout(joinTimer);
    joinTimer = setTimeout(() => { pendingJoin = null; joining = false; }, 12000);
    if ((madeDevice || Auth.takePortalSwitch()) && Network.reauth()) { pendingJoin = join; return; }
    if (Network.connected) { join(); return; }
    pendingJoin = join;
    Network.reopen(); // the server closed this device's connection (the account played elsewhere): open it again
  }

  /** Trouble before or while joining: the small Retry card. */
  function trouble(kind, data) {
    const reason = (data && textOf(data)) || t('menu.errorNoConnect');
    showPortalRetry(t(retryMessageKey(kind), { reason }), retry);
  }
  /** The card's Retry: ask the server again and go. */
  function retry() {
    pendingJoin = null; joining = false;
    server = 'loading'; missed = 0; firstTries = 0;
    autoPlayDone = false;
    fetchRooms();
    autoPlayWhenReady();
  }

  let autoPlayDone = false;
  function autoPlay() {
    if (autoPlayDone) return;
    autoPlayDone = true;
    if (startRoute({ serverDown: server === 'down' }) !== 'join') { trouble('down'); return; }
    // A join that fails (or hangs) shows the Retry card
    clearTimeout(joinGuard);
    trying = true;
    joinGuard = setTimeout(() => { if (trying) trouble('slow'); }, 15000);
    if (!watching) {
      watching = true;
      Network.on('onJoined', () => { trying = false; clearTimeout(joinGuard); });
      Network.on('onError', (data) => { if (!trying) return; trying = false; clearTimeout(joinGuard); trouble('error', data); });
      Network.on('onKick', (data) => { trying = false; clearTimeout(joinGuard); trouble(data && data.replaced ? 'replaced' : 'kicked', data); });
    }
    requestJoin();
  }
  /** The gate known (open or closed), then go. */
  function autoPlayWhenReady() {
    if (autoPlayDone) return;
    if (server === 'loading') { setTimeout(autoPlayWhenReady, 150); return; }
    autoPlay();
  }

  fetchRooms();
  Auth.watchPortal(); // CrazyGames build: a login / logout in the portal while playing relinks and reloads
  // A slow session check never stops the start: after 3 s the guest goes in and an account links when the check ends
  let sessionSlow = false;
  const slowTimer = setTimeout(() => { sessionSlow = true; autoPlayWhenReady(); }, 3000);
  Auth.checkSession().then(() => {
    // The wait ran out first: the guest is playing. A portal account that linked meanwhile waits: its secret is kept and
    // the next join (or load) is on the account, never a reload here
    if (sessionSlow || autoPlayDone) return;
    clearTimeout(slowTimer);
    autoPlayWhenReady();
  });

  // Hook MP update into render
  const engine = getEngine();
  let _lastMpTime = performance.now();
  const origRender = engine.render;
  engine.render = function() {
    if (Multiplayer.enabled) {
      const now = performance.now();
      const dt = Math.min((now - _lastMpTime) / 1000, 0.1);
      _lastMpTime = now;
      Multiplayer.updateFrame(dt);
    }
    return origRender.call(this);
  };

  devLog('🦁 MadZoo Multiplayer ready');
}
