/**
 * Earlier versions of what GET /api/game-data serves, kept by hash in a small store (default data/gd-snapshots,
 * ZOO_GD_SNAP_DIR moves it): the server writes the current version of every language at startup, and a client build
 * writes the version it bundles (client/vite.config.ts), so a client holding an old bundle (or a portal zip re-uploaded
 * weeks ago) is answered with a small merge-patch from ITS version instead of the whole 250 KB (game-data-route.js).
 * One gzip file per language and hash (`<lang>-<hash>.json.gz`); the newest KEEP per language stay.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const KEEP = 40;
const HASH_RE = /^[0-9a-f]{16}$/;
const dir = () => (process.env.ZOO_GD_SNAP_DIR ? path.resolve(process.env.ZOO_GD_SNAP_DIR) : path.join(__dirname, '../../data/gd-snapshots'));
const fileOf = (lang, hash) => path.join(dir(), `${lang}-${hash}.json.gz`);

/** Keep one version (`text` = the body JSON without its hash). Never throws: a missing store only costs a full download. */
function save(lang, hash, text) {
  try {
    if (!HASH_RE.test(hash) || !/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?$/.test(lang)) return false;
    const f = fileOf(lang, hash);
    if (fs.existsSync(f)) { const now = new Date(); fs.utimesSync(f, now, now); return true; }
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(f + '.tmp', zlib.gzipSync(Buffer.from(text), { level: 9 }));
    fs.renameSync(f + '.tmp', f);
    prune(lang);
    return true;
  } catch { return false; }
}

/** The body object of a kept version, or null (unknown hash, unreadable file). */
function load(lang, hash) {
  try {
    if (!HASH_RE.test(hash) || !/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?$/.test(lang)) return null;
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(fileOf(lang, hash))).toString('utf8'));
  } catch { return null; }
}

function prune(lang) {
  try {
    const files = fs.readdirSync(dir()).filter(f => f.startsWith(lang + '-') && f.endsWith('.json.gz')).map(f => ({ f, t: fs.statSync(path.join(dir(), f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const x of files.slice(KEEP)) fs.rmSync(path.join(dir(), x.f), { force: true });
  } catch { /* the store is a convenience */ }
}

module.exports = { save, load, dir, KEEP };
