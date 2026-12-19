/**
 * Thẻ loài: the ONE card of every creature (zoo species, market-only species, precious Red List animals,
 * Linh Thú, wild rare species) and the one stats door every game mode reads. Data: game-data `creatures`
 * (creatures.json; its `_about` says how the values were set) and `creatureRules` (roles, ways, ranges,
 * growth by role).
 *
 *   creatures.<id> = { kinds: ['zoo'|'precious'|'spirit'|'wild'…], element: kim|moc|thuy|hoa|tho,
 *     role: tank|bruiser|hunter|skirmisher|control|support|pack, body: { len, way: walk|fly|swim|dragon|serpent },
 *     base: { hp, atk, arm, spd, accel, mass, grip, agi, rng, cd } (one scale for every creature: the arena's,
 *     accel and grip are factors with 1 = average), grow?: { star: { key: ×/star }, level: { key: +share/level } }
 *     (absent = creatureRules.grow[role]), kit: { passive: [arena passive], skills: [skill id], ult: id|null },
 *     sfx: animal call family, skillTags: hint for picking skills, arena?: the arena's own block }
 *
 * cardOf(id) → the card with `id` and `grow` filled in (nested objects are the data's: read, never write).
 * statsOf(card, { stars, level, mods }) → the base numbers grown: × star^(stars − 1), × (1 + level share ×
 *   (level − 1)), then `mods` ({ mult, add, cap } as shared/arena-card) with each kept within cap × the
 *   grown number. Stars 1 and level 1 with no mods = base.
 * arenaStatsOf(id, mods) → what the arena fights with: shared/arena-card fighterStats of arena.species.<id>
 *   (built from this card by creature-arena.js at load) + id + passiveText, as server arena/cards.js gives;
 *   null for a creature with no arena block (no measured body nor arena skill yet).
 * checkCreatures(data) → problems (startup check, run by rewards.js).
 *
 * `data` (last argument everywhere) defaults to the shared game-data object, read at call time, so a
 * balance script that changes game-data in memory is seen.
 */
import gameData from './game-data.ts';
import { buildLibrary } from './skill-lib.ts';
import { fighterStats, cardText, PASSIVES } from './arena-card.ts';
import type { Card as ArenaCard, Mods, Stats, ArenaData } from './arena-card.ts';

export const BASE = ['hp', 'atk', 'arm', 'spd', 'accel', 'mass', 'grip', 'agi', 'rng', 'cd'] as const;
export type BaseKey = typeof BASE[number];
export type Base = Record<BaseKey, number>;
export const ELEMENTS = ['kim', 'moc', 'thuy', 'hoa', 'tho'] as const;
export type Element = typeof ELEMENTS[number];
export type Kind = 'zoo' | 'precious' | 'spirit' | 'wild';
export type Role = 'tank' | 'bruiser' | 'hunter' | 'skirmisher' | 'control' | 'support' | 'pack';
export type Way = 'walk' | 'fly' | 'swim' | 'dragon' | 'serpent';
export interface Grow { star: Partial<Base>; level: Partial<Base> }
export interface CreatureCard {
  id?: string;
  kinds: Kind[];
  element: Element;
  role: Role;
  body: { len: number; way: Way };
  base: Base;
  grow?: Grow;
  kit: { passive: unknown[]; skills: string[]; ult: string | null };
  sfx: string;
  skillTags?: string[];
  arena?: Record<string, unknown>;
}
export interface StatsOpt { stars?: number; level?: number; mods?: { mult?: Partial<Base>; add?: Partial<Base>; cap?: number } | null }

interface Data {
  creatures?: Record<string, unknown>;
  creatureRules?: { grow?: Record<string, Grow>; maxStars?: number; maxLevel?: number };
  arena?: { species?: Record<string, ArenaCard>; cardText?: ArenaData['cardText'] };
}

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const gd = (): Data => gameData as unknown as Data;

/** Every creature id that has a card, in the cards' order. */
export function creatureIds(data: Data = gd()): string[] {
  return Object.keys(data.creatures || {}).filter(id => id[0] !== '_');
}

/** The card of a creature with `id` and `grow` filled in, or null. */
export function cardOf(id: string, data: Data = gd()): (CreatureCard & { id: string; grow: Grow }) | null {
  const c = id && id[0] !== '_' && data.creatures && (data.creatures[id] as CreatureCard | undefined);
  if (!c) return null;
  const R = data.creatureRules || {};
  return { id, ...c, grow: c.grow || (R.grow && R.grow[c.role]) || { star: {}, level: {} } };
}

/** The card's runtime numbers at a star count and level, with a rider's mods (see creature-card.js). */
export function statsOf(card: CreatureCard | null, opt: StatsOpt = {}, data: Data = gd()): Base | null {
  if (!card || !card.base) return null;
  const R = data.creatureRules || {};
  const stars = Math.max(1, Math.min(R.maxStars || 5, Math.floor(opt.stars || 1)));
  const level = Math.max(1, Math.min(R.maxLevel || 100, Math.floor(opt.level || 1)));
  const grow: Partial<Grow> = card.grow || (R.grow && R.grow[card.role]) || {};
  const star = grow.star || {}, lv = grow.level || {}, mods = opt.mods || null;
  const out = {} as Base;
  for (const k of BASE) {
    let v = card.base[k];
    const s = star[k], l = lv[k];
    if (finite(s) && stars > 1) v *= Math.pow(s, stars - 1);
    if (finite(l) && level > 1) v *= 1 + l * (level - 1);
    if (mods) {
      const grown = v, m = mods.mult && mods.mult[k], a = mods.add && mods.add[k];
      if (finite(m)) v *= m;
      if (finite(a)) v += a;
      if (finite(mods.cap) && grown > 0) v = Math.min(v, grown * mods.cap);
    }
    out[k] = v;
  }
  return out;
}

/** The arena's runtime stats of a creature (fighterStats + id + passiveText), or null with no arena block. */
export function arenaStatsOf(id: string, mods: Mods | null = null, data: Data = gd()): Stats | null {
  const A = data.arena, card = A && A.species && A.species[id];
  if (!A || !card) return null;
  return { ...fighterStats(card, mods), id, passiveText: cardText(card, A) };
}

/* ── Startup check (server only) ─────────────────────────── */

const BASE_KEYS: readonly string[] = BASE;

/**
 * Problems with the creature cards (an empty list = fine): every species, Linh Thú and wild species has a
 * card and no card names anything else; kinds, element, role and way are known and agree with the
 * creature's own section (a Linh Thú's element, way and len are its spirits.species ones); every base
 * number is there and inside creatureRules.ranges; growth and kit are well formed, every kit skill is in the
 * skill library (game-data skills); an arena block's skill is the kit's first skill and its passives are ones
 * the arena runs.
 */
export function checkCreatures(data: any): string[] {
  const out: string[] = [];
  const C = data.creatures, R = data.creatureRules;
  if (!C || !R) return ['game-data creatures / creatureRules missing (creatures.json)'];
  const roles = R.roles || [], ways = R.ways || [], kinds = R.kinds || [], ranges = R.ranges || {};
  const lib = data.skills ? buildLibrary(data.skills, data.arena) : null;
  const species = data.species || {}, spirits = (data.spirits && data.spirits.species) || {}, wild = (data.wildlife && data.wildlife.species) || {};
  const precious = new Set([...((data.speciesSets && data.speciesSets.precious) || []), ...Object.keys((data.raid && data.raid.species) || {}).filter(k => k[0] !== '_')]);
  const preciousOnly = new Set((data.speciesSets && data.speciesSets.precious) || []);
  const want = new Set([...Object.keys(species), ...Object.keys(spirits), ...Object.keys(wild)]);
  for (const id of want) if (!C[id]) out.push(`creatures.${id} is missing (every species, spirit and wild species needs a card)`);
  for (const role of roles) if (!R.grow || !R.grow[role]) out.push(`creatureRules.grow.${role} is missing`);
  for (const k of BASE) {
    const r = ranges[k];
    if (!Array.isArray(r) || r.length !== 2 || !finite(r[0]) || !finite(r[1]) || r[0] > r[1]) out.push(`creatureRules.ranges.${k} must be [low, high]`);
  }
  const checkGrow = (where: string, g: any) => {
    if (!g || typeof g !== 'object') { out.push(`${where}: expected { star, level }`); return; }
    for (const [part, lo, hi] of [['star', 0.8, 1.3], ['level', -0.02, 0.05]] as [string, number, number][]) {
      const G = g[part] || {};
      for (const [k, v] of Object.entries<any>(G)) {
        if (!BASE_KEYS.includes(k)) out.push(`${where}.${part}: unknown stat ${k}`);
        else if (!finite(v) || v < lo || v > hi) out.push(`${where}.${part}.${k}: ${v} outside ${lo}..${hi}`);
      }
    }
  };
  if (R.grow) for (const [role, g] of Object.entries<any>(R.grow)) checkGrow(`creatureRules.grow.${role}`, g);
  for (const [id, c] of Object.entries<any>(C)) {
    if (id[0] === '_') continue;
    const w = `creatures.${id}`;
    if (!want.has(id)) { out.push(`${w}: no species, spirit or wild species of that id`); continue; }
    if (!c || typeof c !== 'object') { out.push(`${w}: not a card`); continue; }
    // kinds: what the creature is, from the sections that own it
    const should: string[] = [];
    if (species[id] && !preciousOnly.has(id)) should.push('zoo');
    if (species[id] && precious.has(id)) should.push('precious');
    if (spirits[id]) should.push('spirit');
    if (wild[id]) should.push('wild');
    if (!Array.isArray(c.kinds) || c.kinds.some((k: string) => !kinds.includes(k))) out.push(`${w}.kinds: expected a list of ${kinds.join(' / ')}`);
    else if ([...c.kinds].sort().join() !== [...should].sort().join()) out.push(`${w}.kinds: ${c.kinds.join('+')} but the data makes it ${should.join('+')}`);
    if (!ELEMENTS.includes(c.element)) out.push(`${w}.element: ${c.element} is not one of ${ELEMENTS.join(' / ')}`);
    if (!roles.includes(c.role)) out.push(`${w}.role: ${c.role} is not one of ${roles.join(' / ')}`);
    const B = c.body || {};
    if (!finite(B.len) || B.len <= 0) out.push(`${w}.body.len: expected metres > 0`);
    if (!ways.includes(B.way)) out.push(`${w}.body.way: ${B.way} is not one of ${ways.join(' / ')}`);
    const S = spirits[id];
    if (S) {
      if (S.element !== c.element) out.push(`${w}.element: ${c.element} but spirits.species.${id}.element is ${S.element}`);
      if (S.way !== B.way) out.push(`${w}.body.way: ${B.way} but spirits.species.${id}.way is ${S.way}`);
      if (S.len !== B.len) out.push(`${w}.body.len: ${B.len} but spirits.species.${id}.len is ${S.len}`);
    }
    const base = c.base || {};
    for (const k of BASE) {
      const v = base[k], r = ranges[k];
      if (!finite(v)) out.push(`${w}.base.${k} missing`);
      else if (Array.isArray(r) && (v < r[0] || v > r[1])) out.push(`${w}.base.${k}: ${v} outside ${r[0]}–${r[1]}`);
    }
    for (const k of Object.keys(base)) if (!BASE_KEYS.includes(k)) out.push(`${w}.base: unknown stat ${k}`);
    if (c.grow !== undefined) checkGrow(`${w}.grow`, c.grow);
    const K = c.kit;
    if (!K || !Array.isArray(K.passive) || !Array.isArray(K.skills) || !(K.ult === null || typeof K.ult === 'string')) {
      out.push(`${w}.kit: expected { passive: [], skills: [], ult: id | null }`);
    } else {
      if (K.skills.some((s: unknown) => typeof s !== 'string' || !s)) out.push(`${w}.kit.skills: expected skill ids`);
      // Every kit skill is a skill of the one library (shared/skill-lib, game-data skills)
      for (const s of [...K.skills, ...(K.ult ? [K.ult] : [])]) if (typeof s === 'string' && lib && !lib.byId[s]) out.push(`${w}.kit: no skill ${s} in the skill library (game-data skills)`);
      for (const p of K.passive) {
        const key = p && `${p.when}:${Object.keys(p.do || {})[0]}`;
        if (!p || !PASSIVES[key]) out.push(`${w}.kit.passive: unknown passive ${key}`);
      }
    }
    if (typeof c.sfx !== 'string' || !c.sfx) out.push(`${w}.sfx: expected an animal call family`);
    if (c.skillTags !== undefined && (!Array.isArray(c.skillTags) || c.skillTags.some((t: unknown) => typeof t !== 'string'))) out.push(`${w}.skillTags: expected words`);
    const A = c.arena;
    if (A !== undefined) {
      for (const k of ['attack', 'r', 'body', 'w', 'arc', 'skill']) if (A[k] === undefined) out.push(`${w}.arena.${k} missing`);
      const skId = typeof A.skill === 'string' ? A.skill : A.skill && A.skill.id;
      // a string names a skill of the Kho Chiêu: a signature skill (a Linh Thú fights with its own kit.ult) or an arena element skill
      const SKD = data.skills || {}, isSig = typeof A.skill === 'string' && !!(SKD.signature && SKD.signature[A.skill]);
      if (typeof A.skill === 'string' && !isSig && !(SKD.arenaSkills && SKD.arenaSkills[A.skill])) out.push(`${w}.arena.skill: ${A.skill} is not a signature skill nor a skill of skills.arenaSkills`);
      if (isSig && K && K.ult !== skId) out.push(`${w}.arena.skill ${skId} must be its kit.ult ${K.ult}`);
      else if (!isSig && skId && K && Array.isArray(K.skills) && K.skills[0] !== skId) out.push(`${w}.kit.skills[0] must be its arena skill ${skId}`);
      if (A.scale !== undefined && !(finite(A.scale) && A.scale > 0 && A.scale <= 1)) out.push(`${w}.arena.scale: ${A.scale} must be in 0..1 (a mount only shrinks in the ring)`);
      const fit = data.arena && data.arena.spiritFit, Bd = A.body || {};
      if (S && fit && finite(Bd.front) && finite(Bd.back) && Bd.front + Bd.back > fit.maxLen + 0.3) out.push(`${w}.arena.body: ${Math.round((Bd.front + Bd.back) * 100) / 100} m long, past arena.spiritFit.maxLen ${fit.maxLen} (measure again: npm run arena-bodies)`);
      if (data.arena && data.arena.roles && !data.arena.roles[c.role]) out.push(`${w}.role: ${c.role} is not an arena role (arena.roles)`);
    }
  }
  checkKits(data, C, lib, out);
  return out;
}

/**
 * The kit rules every creature obeys, so a new creature can never leave a hole (run by checkCreatures): every card has a
 * kit (a skill, or a spirit's ult); no two spirits share an ult or a whole kit; a spirit's ult is of its own element group
 * and has its lane race act and hit written (`race.act`, `race.hit`), and no more spirits read the same on the lane race
 * lobby line (act + hit) than there are too few lines for. The skill library's own check (skill-lib checkSkills) covers names, elements, effects, vfx and the
 * status table.
 */
/** The lobby line of a skill in the lane race, "act/hit" (its race block; same folding as lane-race laneUse, checked equal by a test). */
const LANE_ACT: Record<string, string> = { shot: 'throw', orbit: 'throw', strike: 'strike', flash: 'strike', zone: 'trap', cone: 'wave', ring: 'wave', dash: 'dash', boost: 'dash' };
export function laneLineOf(sk: any): string {
  const R = (sk && sk.race) || {};
  return `${LANE_ACT[R.act] || 'throw'}/${R.hit || (R.act === 'flash' ? 'blind' : '?')}`;
}

function checkKits(data: any, C: any, lib: any, out: string[]) {
  const SK = data.skills, spirits = (data.spirits && data.spirits.species) || {};
  const ults = new Map<string, string>(), kits = new Map<string, string>(), lines = new Map<string, string[]>();
  const acts = new Set(Object.values(LANE_ACT)).size, hits = Object.keys((data.cloudRace && data.cloudRace.hits) || {}).filter(h => h[0] !== '_').length;
  const share = Math.max(1, Math.ceil(Object.keys(spirits).length / Math.max(1, acts * hits))); // how many may read the same: more spirits than lines
  for (const [id, c] of Object.entries<any>(C)) {
    if (id[0] === '_' || !c || !c.kit) continue;
    const K = c.kit, w = `creatures.${id}.kit`;
    if (!(Array.isArray(K.skills) && K.skills.length) && !K.ult) out.push(`${w}: no skill and no ult (every creature that enters a game needs a kit; npm run suggest-kit ${id})`);
    if (!spirits[id]) continue;
    if (!K.ult) { out.push(`${w}.ult: a spirit needs its own ult`); continue; }
    if (ults.has(K.ult)) out.push(`${w}.ult: ${K.ult} is also the ult of ${ults.get(K.ult)} (one ult per spirit)`);
    else ults.set(K.ult, id);
    const key = [...K.skills].sort().join('+') + '|' + K.ult;
    if (kits.has(key)) out.push(`${w}: the same kit as ${kits.get(key)}`);
    else kits.set(key, id);
    const sk = lib && lib.byId[K.ult];
    if (!sk) continue;
    const E = SK.elements && SK.elements[sk.element];
    if (E && E.hanh !== c.element) out.push(`${w}.ult: ${K.ult} is ${sk.element} (element group ${E.hanh}) but ${id} is ${c.element}`);
    const R = sk.race || {};
    if (!R.act || !R.hit) out.push(`skills.signature.${K.ult}.race: a spirit's ult needs race.act and race.hit (its lane race act and hit)`);
    const line = laneLineOf(sk);
    const like = lines.get(line) || [];
    if (like.length >= share) out.push(`${w}.ult: ${K.ult} reads "${line}" on the lane race lobby line, like ${like.join(', ')}`);
    lines.set(line, [...like, id]);
  }
}
