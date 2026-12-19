/**
 * Phong cách on the make-believe people (the Làng tourists, the offline zoo's visitors, the menu island):
 * about half of them wear a look or two — cheap looks often, dear ones rarely — and now and then a
 * "khách VIP" walks by fully dressed: two or three premium looks, a fancy name plate, a league badge
 * and a title, the way a player who earned them would. Seeing them is the advert for the looks.
 * Every few seconds one of the people near the camera changes looks (the entrance plays), so a crowd
 * keeps changing.
 *
 *   npcStyle(rng, tier?)  pure: what one person wears ({ worn, vip, outfit, title, badge })
 *   dressNpc(model, opt)  roll a style for a new person; it is put on once the model is in the world
 *   undressNpc(model)     the person left (tourists that walk off)
 *   updateNpcFlair(dt)    every frame (app.js): put on pending styles, change one now and then
 *
 * Cheap by design: the weighted tables are built once; looks go through the shared flair system
 * (one particle draw call per kind for everyone, off-screen people skipped); only a few people per
 * scene are VIP, and only they get a name tag where tourists normally have none (world.tagged, read
 * by ui/hud.js).
 */
import gameData from '@shared/game-data';
import { NAME_POOLS } from '../config.js';
import { getWorld, getEngine, worldSerial } from '../state.js';
import { Settings } from '../settings.js';
import { applyOutfit } from '../outfits.js';
import { Flair, wearFlair, dropFlair } from './flair.js';
import { t as tr } from '../../i18n.js';

const ITEMS = gameData.flair.items;
const TIERS = (gameData.league && gameData.league.tiers) || [];
/** Odds of each tier for a new person (the rest wear nothing); halved at low quality. */
const ODDS = { vip: 0.07, fancy: 0.25, light: 0.25 };
const RESTYLE_SEC = [5, 10]; // one person near the camera changes looks this often
const RESTYLE_RANGE = 24;    // m from the camera's target
const PENDING_SEC = 8;       // a style waits this long for its model to enter the world

/* ── The tables (built once, on first use: the effect classes register on import) ── */
let T = null;
function tables() {
  if (T) return T;
  // c = price in thousands of coins (1 = 1K): the weights below were tuned on those numbers; a look opened by playing counts as dear
  const cost = it => (it.price || (it.unlock ? 2500000 : 300000)) / 1000;
  // the Rủ bạn looks (source "invite") say a real player invited friends: make-believe visitors never wear them Xa Xỉ looks (`luxe`) are a status symbol of real players: never on visitors
  const all = Object.keys(ITEMS).filter(id => ITEMS[id].source !== 'invite' && ITEMS[id].source !== 'honor' && ITEMS[id].source !== 'collection' && !ITEMS[id].luxe).map(id => ({ id, slot: ITEMS[id].slot, c: cost(ITEMS[id]) }));
  const looks = all.filter(e => e.slot !== 'plate' && Flair.has(e.id)), plates = all.filter(e => e.slot === 'plate');
  const W = (list, f) => list.map(e => ({ ...e, w: f(e.c) }));
  const items = gameData.items || {};
  const acc = Object.keys(items).filter(id => !items[id].wear && ['hat', 'face', 'back'].includes(items[id].slot));
  const dear = id => (items[id].price || 0) >= 1000000 || !items[id].price;
  T = {
    common: W(looks, c => Math.pow(300 / c, 0.8)),          // dear looks are rare
    light: W(looks.filter(e => e.c <= 900), () => 1),       // the cheap ones only
    vip: W(looks, c => Math.pow(c / 1000, 1.5)),             // dear looks are likely (steeper: many mid-priced looks exist)
    plates: W(plates, c => Math.pow(300 / c, 0.6)),
    vipPlates: W(plates.filter(e => e.c >= 800), c => c / 1000),
    acc: acc.map(id => ({ id, slot: items[id].slot, w: dear(id) ? 0.4 : 1 })),
    vipAcc: acc.filter(dear).map(id => ({ id, slot: items[id].slot, w: 1 })),
    cape: items.cape_royal && !items.cape_royal.wear ? 'cape_royal' : null,
    species: Object.values(gameData.species).map(s => s.name).filter(Boolean),
    badges: TIERS.slice(3).map(t => t.badge), // the top four leagues
  };
  return T;
}

function pickW(list, rng, used) {
  const ok = used ? list.filter(e => !used.has(e.slot)) : list;
  let s = 0; for (const e of ok) s += e.w;
  if (!ok.length || s <= 0) return null;
  let r = rng() * s;
  for (const e of ok) if ((r -= e.w) <= 0) return e;
  return ok[ok.length - 1];
}
const pickOne = (arr, rng) => arr[Math.floor(rng() * arr.length)];

/** The tier of a new person: 'vip' | 'fancy' | 'light' | null. */
export function rollTier(rng = Math.random, low = false) {
  const k = low ? 0.5 : 1, r = rng();
  if (r < ODDS.vip * k) return 'vip';
  if (r < (ODDS.vip + ODDS.fancy) * k) return 'fancy';
  if (r < (ODDS.vip + ODDS.fancy + ODDS.light) * k) return 'light';
  return null;
}

/** What one person wears in a tier: { worn: { slot: id }, vip, outfit, title, badge }. Pure. */
export function npcStyle(rng = Math.random, tier = rollTier(rng)) {
  const t = tables(), worn = {}, used = new Set(), outfit = {};
  const put = (e) => { if (e) { worn[e.slot] = e.id; used.add(e.slot); } };
  const wearAcc = (list) => { const e = pickW(list, rng); if (e && !outfit[e.slot]) outfit[e.slot] = e.id; };
  if (tier === 'vip') {
    const n = rng() < 0.5 ? 2 : 3;
    while (used.size < n) { const e = pickW(t.vip, rng, used); if (!e) break; put(e); }
    const p = pickW(t.vipPlates, rng); if (p) worn.plate = p.id;
    wearAcc(t.vipAcc); if (rng() < 0.5) wearAcc(t.vipAcc);
    if (t.cape && rng() < 0.4) outfit.body = t.cape;
    return { worn, vip: true, outfit, title: tr('play-b-fx.npcBestFriend', { species: pickOne(t.species, rng) }), badge: pickOne(t.badges, rng) || '' };
  }
  if (tier === 'fancy') {
    put(pickW(t.common, rng, used));
    if (rng() < 0.35) put(pickW(t.common, rng, used));
    if (rng() < 0.3) { const p = pickW(t.plates, rng); if (p) worn.plate = p.id; }
    if (rng() < 0.4) wearAcc(t.acc);
  } else if (tier === 'light') {
    put(pickW(t.light, rng, used));
    if (rng() < 0.2) wearAcc(t.acc);
  } else if (rng() < 0.15) wearAcc(t.acc);
  return { worn, vip: false, outfit, title: '', badge: '' };
}

/* ── People in the scene ─────────────────────────────────────── */
const pending = [];   // { model, style, age }: waiting to be in the current world
let people = [];      // dressable people of the current world (plain ones too: they may dress up later)
let curWorldId = 0, restyleT = 0; // (the world's serial, never the world: a module variable would keep a left world alive)
const rand = (a, b) => a + Math.random() * (b - a);
const lowQ = () => Settings.get('quality') === 'low';

/**
 * A new make-believe person: roll what they wear. `tier` forces one ('vip' | 'fancy' | 'light' | null),
 * e.g. the menu island always shows a VIP.
 */
export function dressNpc(model, { tier } = {}) {
  if (!model || !model.g) return;
  const style = npcStyle(Math.random, tier !== undefined ? tier : rollTier(Math.random, lowQ()));
  pending.push({ model, style, age: 0 });
}

/** The person is gone (a tourist walked off): their looks and name tag go now. */
export function undressNpc(model) {
  const i = pending.findIndex(p => p.model === model); if (i >= 0) pending.splice(i, 1);
  people = people.filter(m => m !== model);
  const w = getWorld();
  if (w && w.tagged) { const j = w.tagged.indexOf(model); if (j >= 0) w.tagged.splice(j, 1); }
  dropFlair(model);
}

function nameFor(m) {
  const look = m.look || {};
  const pool = look.kid || (look.scale && look.scale < 0.9) ? NAME_POOLS.kid : look.longHair ? NAME_POOLS.female : NAME_POOLS.male;
  return pool[Math.floor(Math.random() * pool.length)];
}

function apply(w, m, st) {
  // accessories only on the game's person model (tourists come with their own hats, glasses and bags)
  if (!m.isTourist) applyOutfit(m, st.outfit);
  if (st.vip) {
    m.npcVip = true;
    if (!m.name) m.name = nameFor(m);
    m.title = st.title; m.leagueBadge = st.badge;
    if (!w.people.includes(m)) { w.tagged = w.tagged || []; if (!w.tagged.includes(m)) w.tagged.push(m); } // a tourist gets a name tag
  }
  wearFlair(m, st.worn);
}

/** Every frame: put on the styles of people who entered the world; one person changes looks now and then. */
export function updateNpcFlair(dt) {
  const w = getWorld();
  if (worldSerial(w) !== curWorldId) { curWorldId = worldSerial(w); people = []; restyleT = rand(...RESTYLE_SEC); }
  if (!w) return;
  for (let i = pending.length - 1; i >= 0; i--) {
    const p = pending[i];
    if (p.model.g.parent === w.dynamicRoot) { apply(w, p.model, p.style); people.push(p.model); pending.splice(i, 1); }
    else if ((p.age += dt) > PENDING_SEC) pending.splice(i, 1);
  }
  if ((restyleT -= dt) > 0 || !people.length) return;
  restyleT = rand(...RESTYLE_SEC);
  people = people.filter(m => m.g && m.g.parent);
  const engine = getEngine(), at = engine && engine.controls && engine.controls.target;
  const near = at ? people.filter(m => Math.hypot(m.g.position.x - at.x, m.g.position.z - at.z) < RESTYLE_RANGE && m.g.visible) : people;
  const m = near[Math.floor(Math.random() * near.length)];
  if (!m) return;
  // a VIP stays a VIP (new looks); the others mostly put something (else) on, sometimes take it off
  const tier = m.npcVip ? 'vip' : Math.random() < 0.25 ? null : Math.random() < 0.45 ? 'light' : 'fancy';
  const st = npcStyle(Math.random, tier);
  if (!m.npcVip) st.outfit = m._outfitData || {}; // clothes stay: only the looks change
  apply(w, m, st);
}
