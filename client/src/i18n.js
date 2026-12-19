/**
 * The client's language layer: t() / tn() / textOf() over the packs that i18n-load.js put in before the
 * game started (the rules are shared/i18n-core). Vietnamese is the source: a key a language lacks reads
 * in Vietnamese, a key nobody has reads as the key (a warning once in a dev build).
 *
 *   t('menu.play')                       → "Chơi ngay" / "Play now"
 *   t('menu.nameOk', { name })           → `{name}` filled in
 *   tn('menu.online', n, { n })          → menu.online.one / .other by the language's own plural rule
 *   textOf(msg)                          → a server message { code, params, reason }: the code's text, else its plain sentence
 *
 * This file knows no browser API, so tests can import it: they load a pack with registerPack().
 */
import { createI18n, flattenAreas, interpolate } from '@shared/i18n-core';
import { moneyParams } from '@shared/big-number';
import { setTx } from '@shared/text';
import gameData from '@shared/game-data';
import { localClock } from './local-time.js';
import { textNumber } from '@shared/text-numbers';
import { clientText } from './text-ambient.js';

/** Money params in this language's marks, and species ids (`species` / `xxxSpecies`) as their name in this language (game-data overlay). */
function readable(params) {
  const out = moneyParams(params);
  if (!out) return out;
  for (const k of Object.keys(out)) {
    // `<name>Path` = a game-data path: the text there (overlaid for this language) laid in as `<name>`
    const pm = /^(\w+?)Path$/.exec(k);
    if (pm && typeof out[k] === 'string') { out[pm[1]] = cased(pm[1], dataText(out[k])); delete out[k]; continue; }
    // `<name>ClockMs` = an instant (ms): its time in the player's own time zone is laid in as `<name>` (the server wrote its own zone's clock there)
    const cm = /^(\w+?)ClockMs$/.exec(k);
    if (cm && Number.isFinite(out[k])) { out[cm[1]] = localClock(out[k], localeOf()); delete out[k]; continue; }
    // a param may itself be a server message (or a list of them): its text in this language is laid in
    const v = out[k];
    if (v && typeof v === 'object') out[k] = (Array.isArray(v) ? v : [v]).map(x => (x && x.code ? textOf(x) : '')).join('');
    if (/name$/i.test(k)) out[k] = shownName(out[k]); // (a guest's prefix)
    if (/^(species|\w+Species)(Lower|LowerFirst)?$/.test(k) && typeof out[k] === 'string') {
      const g = gameData;
      const sp = (g.species && g.species[out[k]]) || (g.spirits && g.spirits.species && g.spirits.species[out[k]]) || (g.wildlife && g.wildlife.species && g.wildlife.species[out[k]]);
      if (sp && sp.name) out[k] = /LowerFirst$/.test(k) ? sp.name.charAt(0).toLowerCase() + sp.name.slice(1) : /Lower$/.test(k) ? sp.name.toLowerCase() : sp.name;
    }
  }
  return out;
}

/** `Lower` / `LowerFirst` at the end of a param name (as for species names). */
function cased(name, text) { return /LowerFirst$/.test(name) ? text.charAt(0).toLowerCase() + text.slice(1) : /Lower$/.test(name) ? text.toLowerCase() : text; }

/** The text at a game-data path in this language (the overlay is laid over gameData), '' when it is not text. */
export function dataText(path) {
  let v = gameData;
  for (const k of String(path).split('.')) { if (v == null) return ''; v = v[k]; }
  return typeof v === 'string' ? v : '';
}

// `{name}` a caller did not pass: a number read from game-data when the text is shown (shared/text-numbers), or the client's own (text-ambient.js)
const ambient = name => { const v = textNumber(name, gameData); return v !== undefined ? v : clientText(name, gameData, localeOf()); };
const opts = { packs: {}, lang: 'vi', ambient };
const core = createI18n(opts);
const metas = {};

export const t = (key, params) => core.t(key, params);
export const tn = (key, n, params) => core.tn(key, n, params);
export const textOf = msg => core.textOf(msg && msg.params ? Object.assign({}, msg, { params: readable(msg.params) }) : msg);

/**
 * Every server message that carries a `code` is shown in this language: its `reason` / `error` / `text` is
 * replaced by the code's text (network.js runs it over what the socket brings, a level or two deep), so no
 * UI module has to ask. A message without a code, or a code this language lacks, keeps the sentence.
 */
export function localizeServerText(msg, depth = 2) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return msg;
  if (msg.code === 'data' && msg.params && typeof msg.params.path === 'string') {
    const text = dataText(msg.params.path);
    if (text) { const txt = interpolate(text, readable(msg.params)); for (const f of ['reason', 'error', 'text']) if (typeof msg[f] === 'string') msg[f] = txt; }
  }
  else if (typeof msg.code === 'string' && /^server(-[a-z0-9]+)?\./.test(msg.code) && core.has(msg.code)) {
    const txt = textOf(msg);
    for (const f of ['reason', 'error', 'text']) if (typeof msg[f] === 'string') msg[f] = txt;
  }
  if (depth > 0) for (const k of Object.keys(msg)) { const v = msg[k]; if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'params') localizeServerText(v, depth - 1); }
  return msg;
}
const STORED = ['world.showcaseSafariOwner', 'world.showcaseSafariWorld', 'world.showcaseOceanOwner', 'world.showcaseOceanWorld', 'world.fallbackThief', 'world.fallbackSomeone',
  'world.signLion', 'world.signGiraffe', 'world.signHippo', 'world.signHorse', 'world.signElephant', 'world.signSnack', 'world.signEntrance', 'world.signZoo'];
/** A player's shown name (an old "[Khách] Nam" shows as "Nam": nobody is marked as a guest) and the name of a showcase house owner; stored names never change. */
export function shownName(name) {
  if (typeof name !== 'string') return name;
  const vi = core.packs().vi || {};
  const key = STORED.find(k => vi[k] === name);
  if (key) return core.has(key) ? t(key) : name;
  const src = vi['menu.guestPrefix'];
  if (!src || !name.startsWith(src + ' ')) return name;
  return name.slice(src.length + 1); // (a name that still carries the old guest mark, from an old save: shown plain, as everyone's)
}
/** A world's shown name: the default one a new world is saved with, "<world of> <owner>" and a showcase world read in this language; a name its owner typed stays. */
/** A painted sign or a stand title written in the source language (a map sign's text), shown in this language. */
export const shownLabel = shownName;
export const hasText = key => core.has(key);
export const lang = () => core.lang();

/** Called with each missing key once (dev builds only: i18n-load.js). */
export function onMissingKey(fn) { opts.onMissing = fn; }

/** @param {string} code @param {Record<string, Record<string, any>>} areas the files of a language by area, `_meta` included */
export function registerPack(code, areas) {
  const flat = flattenAreas(areas);
  core.setPack(code, Object.assign(core.packs()[code] || {}, flat));
  if (areas._meta) metas[code] = areas._meta;
}

/** Which language this page runs in (i18n-load.js has the rules in its header). */
export function chooseLang(known, { query = '', saved = 'auto', browser = [] } = {}) {
  if (query && known.includes(query)) return query;
  if (saved && saved !== 'auto' && known.includes(saved)) return saved;
  const prim = browser.map(l => String(l).toLowerCase().split('-')[0]);
  if (prim.includes('vi')) return 'vi';
  return prim.find(l => known.includes(l)) || (known.includes('en') ? 'en' : 'vi');
}

export function setLang(code) { core.setLang(code); }

/** The languages with a pack loaded or known, the source first: [{ code, name }]. */
export function languages() {
  return Object.keys(metas).sort((a, b) => (a === 'vi' ? -1 : b === 'vi' ? 1 : a.localeCompare(b)))
    .map(code => ({ code, name: metas[code].name || code }));
}

/** Languages known only by name (their pack loads on demand): the picker lists them too. */
export function noteLanguage(code, meta) { if (!metas[code]) metas[code] = meta; }

/** BCP 47 locale of the language in use ("vi-VN", "en-US") for toLocaleString and Date. */
export function localeOf() { return (metas[core.lang()] || {}).locale || core.lang(); }

/** The decimal and group marks of the language in use. */
export function marksOf() { const m = metas[core.lang()] || {}; return { decimal: m.decimal || ',', group: m.group || '.' }; }

/** Writes the texts of every `data-i18n*` element under root; `**bold**` in a data-i18n-rich text becomes <b>. */
export function applyDom(root) {
  const each = (attr, fn) => root.querySelectorAll('[' + attr + ']').forEach(n => fn(n, t(n.getAttribute(attr))));
  each('data-i18n', (n, s) => { n.textContent = s; });
  each('data-i18n-title', (n, s) => { n.title = s; });
  each('data-i18n-aria', (n, s) => { n.setAttribute('aria-label', s); });
  each('data-i18n-label', (n, s) => { n.dataset.label = s; });
  each('data-i18n-href', (n, s) => { n.setAttribute('href', s); });
  each('data-i18n-placeholder', (n, s) => { n.placeholder = s; });
  each('data-i18n-rich', (n, s) => { setRich(n, s); });
}

/** A text with `**bold**` parts written as nodes, never as HTML. */
function setRich(node, text) {
  node.textContent = '';
  text.split('**').forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 1) { const b = document.createElement('b'); b.textContent = part; node.append(b); }
    else node.append(part);
  });
}

// shared modules (ladder, key chest, arena card…) read their lines through the same translator
setTx((k, p) => t(k, p));
