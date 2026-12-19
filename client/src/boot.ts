/// <reference types="vite/client" />
/**
 * boot.ts — the page's real entry. The language is chosen and its packs loaded first, because many
 * modules write text into the DOM the moment they are imported; only then does main.ts run.
 * A plain promise chain (no top-level await) so it runs on Safari 16. If loading fails the game still
 * starts, in Vietnamese.
 */
import './chunk-guard.js'; // a chunk that fails after a deploy shows "new version" and reloads (never in a match)
import { loadStep } from './load-bar.js'; // the first screen's loading bar (public/load-bar.js) is told how far the start is
import { initLang, earlySync } from './i18n-load.js';

// Portal build (CrazyGames): the SDK is started first (a short wait at most) so its language can pick the game's.
// import.meta.env.VITE_PORTAL is replaced at build time: the normal bundle drops this branch and the portal code with it.
// The game-data / text-pack request leaves now, in parallel with the portal SDK and everything else below
earlySync();

const portalReady: Promise<unknown> = import.meta.env.VITE_PORTAL === 'crazygames'
  ? import('./portal/crazygames.js').then(m => m.start(import.meta.env.VITE_SERVER_URL || '')).catch(() => false)
  : Promise.resolve(false);

portalReady
  .then(() => initLang())
  .then((lang) => { loadStep('lang'); return lang; })
  .catch((e: unknown) => {
    console.warn('[i18n] language failed to load, using Vietnamese', e);
    return import('./ui-packs/loader.js').then((m) => m.loadPack());
  })
  .then(() => import('./main.ts'));
