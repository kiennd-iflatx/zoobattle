/**
 * What `GET /api/game-data` serves: the game data exactly as the client bundles it (shared/game-data, with whatever
 * this process laid over it at startup, e.g. the ZOO_SCHEDULE profile) plus, for a language, its game-data overlay files
 * (shared/game-data/i18n/<lang>/*.json, the names and descriptions the client lays over the Vietnamese source) and its text packs (shared/i18n/<vi|lang>/*.json), so a text is corrected by a server deploy too.
 * The hash covers both, so a build and a server agree on "the same data" by comparing one short string.
 * Game data is public (it is in the client bundle): nothing else is ever added here.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const OVERLAY_DIR = path.join(__dirname, '../../shared/game-data/i18n');
const PACK_DIR = path.join(__dirname, '../../shared/i18n');
const TREE = require('../../shared/client-data-tree.json');
const LANG_RE = /^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?$/;

/** Languages that have overlay files; 'vi' (the source) has none. */
function overlayLangs() {
  try { return fs.readdirSync(OVERLAY_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return []; }
}

/** Only what the client reads (shared/client-data-tree.json, `npm run data:tree`): the server keeps the whole game-data, the wire and the bundle carry this. */
function clientPart(obj) {
  const out = {};
  for (const [k, v] of Object.entries(TREE)) {
    if (!(k in obj)) continue;
    const cur = obj[k];
    if (v === true || cur === null || typeof cur !== 'object' || Array.isArray(cur)) out[k] = cur;
    else { const o = {}; for (const sub of v) if (sub in cur) o[sub] = cur[sub]; out[k] = o; }
  }
  return out;
}

/** The overlay files of a language, in the order the client lays them (by file name). Unknown language = none. */
function overlaysOf(lang) {
  if (!LANG_RE.test(lang) || !overlayLangs().includes(lang)) return [];
  const dir = path.join(OVERLAY_DIR, lang);
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => clientPart(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
}

/** Languages that have a folder of text packs (shared/i18n/<lang>). */
function packLangs() {
  try { return fs.readdirSync(PACK_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return []; }
}

/** Languages the route knows: overlays or packs. */
function knownLangs() { return [...new Set([...overlayLangs(), ...packLangs()])]; }

/** The text packs of a language: { <lang>: { area: {key: text} } } (only the player's own: the bundled source language stays the fallback for a key the language lacks, and a full body stays smaller; `_meta` files stay in the bundle). */
function packsOf(lang) {
  const out = {};
  for (const l of [lang]) {
    if (!LANG_RE.test(l) || !packLangs().includes(l)) continue;
    const dir = path.join(PACK_DIR, l);
    const areas = {};
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort()) areas[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    out[l] = areas;
  }
  return out;
}

// The data as the client bundles it, taken BEFORE the schedule profile (ZOO_SCHEDULE) is laid over game-data at startup: the
// profile is not part of the served data or its hash (a build made from the same commit then always matches the server's hash,
// whichever profile this server runs); the answer names the profile and the client lays it over its own data (applyScheduleProfile).
let base = null, profile = 'vn';
/** Call once at startup, before applyScheduleProfile. */
function captureBase(gd = require('../../shared/game-data')) { base = JSON.stringify(clientPart(gd)); }
/** The profile this process runs (what applyScheduleProfile returned). */
function setProfile(name) { profile = name || 'vn'; }
const activeProfile = () => profile;

/** { hash, json }: the response body of a language. */
function build(lang, gameData) {
  const live = !gameData;
  if (live) gameData = require('../../shared/game-data');
  const inner = `"data":${live && base ? base : JSON.stringify(clientPart(gameData))},"overlays":${JSON.stringify(overlaysOf(lang))},"packs":${JSON.stringify(packsOf(lang))}`;
  const hash = crypto.createHash('sha1').update(inner).digest('hex').slice(0, 16);
  return { hash, json: `{"hash":"${hash}","profile":${JSON.stringify(profile)},${inner}}`, text: `{${inner}}` };
}

/** Keep the current version of every language in the snapshot store (server start, client build): old clients are then answered with a patch. */
function snapshotAll() {
  const snaps = require('./game-data-snapshots');
  const out = {};
  for (const lang of ['vi', ...knownLangs().filter(l => l !== 'vi')]) { const b = build(lang); snaps.save(lang, b.hash, b.text); out[lang] = b.hash; }
  return out;
}

module.exports = { clientPart, captureBase, setProfile, activeProfile, snapshotAll, build, overlaysOf, overlayLangs, knownLangs, packsOf, LANG_RE };
