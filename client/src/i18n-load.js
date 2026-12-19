/**
 * Picks the language and loads it BEFORE the game runs (boot.ts awaits initLang, then imports main.ts):
 * many modules build DOM with text the moment they are imported, so the packs must be in by then.
 *
 *   ?lang=en on the address wins; else the Settings key `lang` ('vi' | 'en' | … | 'auto'); 'auto' = a
 *   browser that lists Vietnamese gets Vietnamese, else the first browser language we have a pack for, else English.
 *   The CrazyGames build has no 'auto': it starts in English until the player picks a language in Settings.
 *
 * Packs are shared/i18n/<lang>/<area>.json. Vietnamese is bundled; every other language is a chunk of
 * its own, fetched only for a player who uses it. A new language = a new folder of files there (with
 * `_meta.json`) and shared/game-data/i18n/<lang>/*.json for names: no code changes.
 */
import gameData from '@shared/game-data';
import { mergeOverlay } from '@shared/i18n-core';
import { syncGameData, applyGameData, applyGameDataPatch, applyPacks, applyPacksPatch } from '@shared/game-data-sync';
import { setNumberMarks } from '@shared/big-number';
import { applyScheduleProfile } from '@shared/schedule-profile';
import { Settings } from './game/settings.js';
import { Portal } from './portal/index.js';
import langModules from 'virtual:i18n-langs';
import { iconizeTree } from './ui/icons.js';
import { chooseLang, registerPack, setLang, noteLanguage, onMissingKey, applyDom, marksOf, t } from './i18n.js';

const bundled = import.meta.glob('../../shared/i18n/vi/*.json', { eager: true, import: 'default' });
const metas = import.meta.glob('../../shared/i18n/*/_meta.json', { eager: true, import: 'default' }); // a few bytes each: the picker names every language
// Every other language: one module of its packs and one of its name overlays (vite.config.ts i18nLangs): [[file, data], ...]

const dirOf = path => path.split('/').slice(-2)[0];
const areaOf = path => path.split('/').pop().replace(/\.json$/, '');

function packFrom(entries) {
  const areas = {};
  for (const [path, value] of entries) areas[areaOf(path)] = value;
  return areas;
}

/** Every language that has a folder of packs: ['vi', 'en', …]. */
function knownLangs() {
  const set = new Set(['vi']);
  for (const p of Object.keys(metas)) set.add(dirOf(p));
  return [...set];
}

/** Hash of the game data bundled in this build for a language (vite.config.ts); {} in tests / unknown = always ask the server. */
const bundledHash = lang => (typeof __GAME_DATA_HASHES__ === 'object' && __GAME_DATA_HASHES__[lang]) || '';

/** The address of the route: the portal build asks the game's own server from the start (the SDK has not told the page yet). */
const syncUrl = () => (import.meta.env.VITE_PORTAL === 'crazygames' ? (import.meta.env.VITE_SERVER_URL || '') + '/api/game-data' : Portal.url('/api/game-data'));

/**
 * The live game data and text packs from the server (ONE request, GET /api/game-data): what the bundle holds is current
 * (`{ same }`, a few bytes), changed a little (a merge-patch from the bundle's version) or unknown (the whole body). Laid over
 * the bundled data in place: a balance change or a corrected text is a server deploy only. Waits at most ~2.5 s; any
 * failure leaves the bundle. Resolves { body, patch, overlays } (what to lay over the bundled packs, and whether the
 * language's overlays came with it) or null = use the bundle.
 */
async function syncFromServer(code) {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('offline')) return null;
  let storage = null;
  try { storage = window.localStorage; } catch { /* storage blocked */ }
  const r = await syncGameData({ url: syncUrl(), lang: code, bundledHash: bundledHash(code), fetchFn: (u, init) => fetch(u, init), storage });
  let out = null;
  if (r.body) { applyGameData(gameData, r.body); out = { body: r.body, patch: null, overlays: true }; }
  else if (r.patch) out = { body: null, patch: r.patch, overlays: applyGameDataPatch(gameData, r.patch) };
  else if (r.kind === 'bundled' || r.kind === 'cache') out = { body: null, patch: null, overlays: false };
  // the data is served without the server's schedule profile (ZOO_SCHEDULE): laid over it here, from the data's own scheduleProfiles
  if (out && r.profile) { try { applyScheduleProfile(gameData, r.profile); } catch { /* unknown profile: the schedule message of the room corrects it */ } }
  return out;
}

/** The server's text packs over the bundled ones: a text is corrected by a server deploy, no client build. */
function layPacks(live) {
  if (!live) return;
  if (live.body) applyPacks(live.body, registerPack);
  else if (live.patch) applyPacksPatch(live.patch, registerPack);
}

/** The first request is started by boot.ts at once (parallel to the portal SDK and the packs): the language it asked for, and its answer. */
let early = null;
const savedLang = () => { const s = Settings.get('lang'); return import.meta.env.VITE_PORTAL === 'crazygames' && (!s || s === 'auto') ? 'en' : s; };
function guessLang(known) {
  return chooseLang(known, {
    query: new URLSearchParams(location.search).get('lang') || '',
    saved: savedLang(),
    browser: navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language || ''],
  });
}
export function earlySync() {
  try { const code = guessLang(knownLangs()); early = { code, live: syncFromServer(code).catch(() => null) }; } catch { early = null; }
}

async function loadLang(code, live) {
  // The language's packs come as one download (its game-data overlays as another, only when the server does not carry them)
  const lang = langModules[code];
  if (!lang) throw new Error('no pack for ' + code);
  registerPack(code, packFrom((await lang.packs()).default));
  const res = await live;
  layPacks(res);
  // the server's data carries the overlays (or says they did not change); the bundled ones are downloaded only when it did not carry them
  const over = res && res.overlays ? [] : (await lang.overlays()).default;
  for (const [p, data] of over) {
    const unknown = mergeOverlay(gameData, data);
    if (unknown.length && import.meta.env.DEV) console.warn('[i18n] overlay paths not in game-data:', p, unknown.slice(0, 5));
  }
}

/** Loads the language and applies it to the page. Resolves even when a pack fails (Vietnamese stays). */
export async function initLang() {
  registerPack('vi', packFrom(Object.entries(bundled)));
  const known = knownLangs();
  for (const [p, meta] of Object.entries(metas)) noteLanguage(dirOf(p), meta);
  const code = chooseLang(known, {
    query: new URLSearchParams(location.search).get('lang') || '',
    saved: savedLang(),
    browser: [Portal.locale(), ...(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''])].filter(Boolean), // the portal's language of the player first (portal build)
  });
  if (import.meta.env.DEV) onMissingKey((key, l) => console.warn('[i18n] missing text:', key, '(' + l + ')'));
  // The server's game data (and this language's overlays) is fetched while the language packs download
  const live = early && early.code === code ? early.live : syncFromServer(code).catch(() => null);
  if (code !== 'vi') {
    try { await loadLang(code, live); } catch (e) { console.warn('[i18n] could not load', code, e); return finish('vi'); }
  } else layPacks(await live);
  return finish(code);
}

function finish(code) {
  setLang(code);
  const m = marksOf();
  setNumberMarks({ decimal: m.decimal, group: m.group });
  document.documentElement.lang = code;
  document.title = t('game.title');
  applyDom(document);
  document.querySelectorAll('[data-i18n]').forEach(iconizeTree); // (an emoji in a page text, e.g. the coin in the invite tip, is the game's pixel icon)
  return import('./ui-packs/loader.js').then((m) => m.loadPack(gameData)).then(() => code);
}
