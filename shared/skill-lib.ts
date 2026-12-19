/**
 * Kho Chiêu — the ONE skill library every creature and every game mode reads (game-data `skills`, skills.json).
 *
 * A skill = { id, kind (gen | signature | arena), name (vi; other languages through the game-data
 * overlay), element, tier 1..3, anim, shape: { type, …dims }, foe?, self?, cd, w, vfx (a client skill-fx recipe),
 * sfx (sound family `skill_<element>`; worker sounds add `_cast` / `_travel` / `_impact` / `_loop`), word (the
 * written sound over a head), power (what one use is worth, arena damage points), race? (how it runs on the Đua Mây road) }:
 *   shape.type  projectile { len, wid, speed } · strike { range, r } (from the sky at a spot ahead) · sector { r, arcRad }
 *               · circle { r } (round the user) · zone { r, sec } (a patch that stays) · dash { len, wid, v } · orbit
 *               { r, n } (things circling the user) · self · summon (the wolf's pack, from the arena only)
 *   foe         dmg, knock, stun, slow, weak, freeze, toss, shock, blind (s); burn / bleed { dps, sec }
 *   self        heal { hps, sec }, shield { hp, sec }, haste / boost / guard (s); move { v, sec }, iframes, selfSlow (arena)
 * The catalogue is generated from parts (elements × shapes × effect bundles × tiers: `grid` says which bundles a
 * shape of an element carries, `names` its base names, `tierNames` how a tier is called, `dimMult` how a tier
 * grows), plus hand-made `signature` skills, the Linh Thú's arena element skills (`arenaSkills`,
 * in the arena card's form, tagged by `arenaSkillTags`) and the 12 arena species' skills (`arenaTags`:
 * their numbers stay exactly the arena card's, under the skill's own id).
 * Adapters, never a copy of a skill: arenaSkill(sk) = the arena card skill brawl.js runs (shared/arena-card);
 * the lane race reads a skill through shared/lane-race skillUse. Prices: arena-card skillValue (arena.power.cost).
 * Pure, no game-data import: callers pass `skills` (and `arena` for the arena entries and prices).
 */
import { skillOf, skillValue, checkSkill, type SkillCard } from './arena-card.ts';

export const ELEMENTS = ['fire', 'ice', 'water', 'bolt', 'wind', 'rock', 'wood', 'metal', 'flash'];
export const SHAPES = ['projectile', 'strike', 'sector', 'circle', 'zone', 'dash', 'orbit', 'self', 'summon'];
export const FOE = ['dmg', 'knock', 'stun', 'slow', 'weak', 'freeze', 'toss', 'shock', 'blind', 'burn', 'bleed'];
export const SELF = ['heal', 'shield', 'haste', 'boost', 'guard', 'move', 'iframes', 'selfSlow'];
export const VFX = ['projectile', 'strike', 'cone', 'ring', 'zone', 'orbit', 'dash', 'wall', 'snare', 'surf', 'flash', 'tornado', 'summon', 'slash', 'cast'];
const GROW = ['len', 'wid', 'range', 'r'];

type Num = number | number[];
type Dot = { dps: number; sec: number };
export interface LibShape { type: string; [k: string]: number | string | undefined }
export interface LibFoe { dmg?: number; knock?: number; stun?: number; slow?: number; weak?: number; freeze?: number; toss?: number; shock?: number; blind?: number; burn?: Dot; bleed?: Dot }
export interface LibSelf { heal?: { hps: number; sec: number }; shield?: { hp: number; sec: number }; haste?: number; boost?: number; guard?: number; move?: { v: number; sec: number }; iframes?: number; selfSlow?: number }
export interface LibSkill {
  id: string; kind: 'gen' | 'signature' | 'arena'; name: string; element: string; tier: number; anim: string;
  shape: LibShape; foe?: LibFoe; self?: LibSelf; cd: number; w: number; vfx: string; sfx: string; word: string;
  power?: number; race?: Record<string, unknown>; species?: string; arena?: SkillCard;
}
export interface Library { list: LibSkill[]; byId: Record<string, LibSkill>; ids: string[] }
/* eslint-disable @typescript-eslint/no-explicit-any */
type SkillsData = any;
type ArenaData = any;

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const round = (v: number, k = 100) => Math.round(v * k) / k;
const at = (v: Num, t: number) => (Array.isArray(v) ? v[t - 1] : v);

/** An effect bundle's numbers at tier t (every [t1, t2, t3] list picked). */
export function bundleAt(b: unknown, t: number): any {
  if (!isObj(b)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) out[k] = isObj(v) ? bundleAt(v, t) : at(v as Num, t);
  return out;
}

/** A tier's name: the template of the shape (or default) with {n} = the base name. */
export function tierName(SK: SkillsData, shape: string, t: number, n: string): string {
  const T = (SK.tierNames && (SK.tierNames[shape] || SK.tierNames.default)) || {};
  return String(T[t] || '{n}').replace('{n}', n);
}

function common(SK: SkillsData, el: string) {
  const E = (SK.elements && SK.elements[el]) || {};
  return { word: E.word || '', sfx: E.sfx || `skill_${E.hanh || el}` };
}

function generated(SK: SkillsData): LibSkill[] {
  const out: LibSkill[] = [], mult = SK.dimMult || [1, 1, 1];
  for (const el of ELEMENTS) {
    const G = (SK.grid && SK.grid[el]) || {};
    for (const [shape, bundles] of Object.entries(G) as [string, string[]][]) {
      const S = SK.shapes[shape];
      if (!S) continue;
      bundles.forEach((bid, i) => {
        const B = SK.effects[bid];
        const base = SK.names && SK.names[el] && SK.names[el][shape] ? SK.names[el][shape][i] : `${el} ${shape}`;
        for (let t = 1; t <= 3; t++) {
          const dims: Record<string, number> = {};
          for (const [k, v] of Object.entries(S.dims || {}) as [string, number][]) dims[k] = GROW.includes(k) ? round(v * mult[t - 1], 10) : v;
          const sk: LibSkill = {
            id: `${el}_${shape}_${bid}_${t}`, kind: 'gen', name: tierName(SK, shape, t, base), element: el, tier: t,
            anim: S.anim, shape: { type: shape, ...dims }, cd: S.cd, w: S.w,
            vfx: (SK.vfxOf && SK.vfxOf[`${el}.${shape}`]) || S.vfx, ...common(SK, el),
          };
          const foe = bundleAt(B && B.foe, t), self = bundleAt(B && B.self, t);
          if (foe) sk.foe = foe;
          if (self) sk.self = self;
          out.push(sk);
        }
      });
    }
  }
  return out;
}

function hand(SK: SkillsData, group: string, kind: LibSkill['kind']): LibSkill[] {
  return Object.entries(SK[group] || {}).filter(([id]) => id[0] !== '_').map(([id, s]: [string, any]) => ({
    id, kind, ...common(SK, s.element), ...JSON.parse(JSON.stringify(s)),
  }));
}

function fromArenaSkill(sk: any) {
  const sh = sk.shape || { type: 'self' };
  let shape: LibShape;
  if (sk.summon) shape = { type: 'summon', count: sk.summon.count, lifeSec: sk.summon.lifeSec };
  else if (sh.type === 'line') shape = { type: 'dash', len: sh.len, wid: sh.wid, v: sk.dash ? sk.dash.v : 20 };
  else if (sh.type === 'sector') shape = { type: 'sector', r: sh.r, arcRad: sh.arcRad, ...(sh.dir === 'back' ? { dir: 'back' } : {}) };
  else if (sh.type === 'circle') shape = { type: 'circle', r: sh.r };
  else shape = { type: 'self' };
  let foe: any;
  if (sk.foe) {
    const F = sk.foe;
    foe = {};
    if (F.damage) foe.dmg = F.damage;
    if (F.knock) foe.knock = typeof F.knock === 'object' ? F.knock.kb : F.knock;
    for (const k of ['stun', 'slow', 'weak', 'freeze', 'toss', 'shock', 'blind']) if (F[k]) foe[k] = F[k];
    for (const k of ['bleed', 'burn']) if (F[k]) foe[k] = { dps: F[k].dps, sec: F[k].sec };
  }
  const self = sk.self ? JSON.parse(JSON.stringify(sk.self)) : undefined;
  return { shape, ...(foe ? { foe } : {}), ...(self ? { self } : {}) };
}

function fromArena(SK: SkillsData, arena: ArenaData): LibSkill[] {
  const out: LibSkill[] = [];
  const entry = (sk: any, tag: any, species: string | null) => ({
    id: sk.id, kind: 'arena', name: sk.name, element: tag.element, tier: tag.tier, anim: sk.anim,
    ...fromArenaSkill(sk), cd: sk.cd, w: sk.w || 0, vfx: tag.vfx, sfx: common(SK, tag.element).sfx, word: sk.sfx || '',
    ...(species ? { species } : {}), arena: sk,
  } as LibSkill);
  if (arena && isObj(arena.species)) {
    for (const [sp, tag] of Object.entries(SK.arenaTags || {}) as [string, any][]) {
      const card = arena.species[sp];
      if (sp[0] === '_' || !card || !card.skill) continue;
      out.push(entry(card.skill, tag, sp));
    }
  }
  // The Linh Thú's element skills (skills.arenaSkills: arena card form, shared by every card naming the id)
  for (const [id, sk] of Object.entries(SK.arenaSkills || {}) as [string, any][]) {
    const tag = (SK.arenaSkillTags || {})[id];
    if (id[0] === '_' || !isObj(sk) || !tag) continue;
    out.push(entry(sk, tag, null));
  }
  return out;
}

/** The arena card skill a library skill fights as (brawl.js through arena-card skillOf). */
export function arenaSkill(sk: LibSkill | null): SkillCard | null {
  if (!sk) return null;
  if (sk.arena) return sk.arena;
  const sh: any = sk.shape || { type: 'self' }, type = sh.type;
  let shape: any, w = sk.w || 0, dash: any;
  if (type === 'projectile') shape = { type: 'sector', r: sh.len, arcRad: round(2 * Math.atan(sh.wid / 2 / sh.len), 1000), dir: 'front' };
  else if (type === 'strike') shape = { type: 'sector', r: round(sh.range + sh.r, 10), arcRad: round(2 * Math.atan(sh.r / sh.range), 1000), dir: 'front' };
  else if (type === 'sector') shape = { type: 'sector', r: sh.r, arcRad: sh.arcRad, dir: sh.dir === 'back' ? 'back' : 'front' };
  else if (type === 'circle' || type === 'zone') shape = { type: 'circle', r: sh.r };
  else if (type === 'dash') { shape = { type: 'line', len: sh.len, wid: sh.wid }; dash = { v: sh.v, sec: round(sh.len / sh.v, 1000), pad: 0.3, hits: 'all' }; }
  else { shape = { type: 'self' }; w = 0; }
  const out: any = { id: sk.id, name: sk.name, sfx: sk.word || '', desc: (sk as any).desc || '', anim: sk.anim, cd: sk.cd, w, shape, backstab: false };
  if (dash) out.dash = dash;
  if (sk.foe && shape.type !== 'self') {
    const F: any = sk.foe, foe: any = {};
    if (F.dmg) foe.damage = F.dmg;
    if (F.knock) foe.knock = F.knock;
    for (const k of ['stun', 'slow', 'weak', 'freeze', 'toss', 'shock', 'blind']) if (F[k]) foe[k] = F[k];
    for (const k of ['bleed', 'burn']) if (F[k]) foe[k] = { dps: F[k].dps, sec: F[k].sec };
    out.foe = foe;
  }
  if (sk.self) {
    const M: any = {};
    for (const [k, v] of Object.entries(sk.self)) if (shape.type === 'self' || !['move', 'iframes'].includes(k)) M[k] = isObj(v) ? { ...v } : v;
    if (Object.keys(M).length) out.self = M;
  }
  return out as SkillCard;
}

/**
 * The hand-made signature skills as the arena fights them, by id: a Linh Thú's own skill (its creature card's
 * `arena.skill` = the id of its kit.ult). The arena form of arenaSkill plus `element` (the hành: sounds and the
 * cast), `look` (how the client draws it: the skill's own recipe `vfx`, the skill-fx element `fx` (wind keeps its
 * own look), `tier`, `at` = where a strike lands, m ahead) and the description. name / desc are read through
 * getters from the library entry, so a language overlay laid on game-data later reaches the arena card too.
 */
export function signatureArena(SK: SkillsData): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [id, src] of Object.entries(((SK && (SK as any).signature) || {}) as Record<string, any>)) {
    if (id[0] === '_' || !isObj(src)) continue;
    const sk = { id, kind: 'signature', ...common(SK as any, src.element), ...src };
    const a: any = arenaSkill(sk as any), E: any = ((SK as any).elements && (SK as any).elements[src.element]) || {};
    delete a.name; delete a.desc;
    Object.defineProperty(a, 'name', { get: () => src.name, enumerable: true });
    Object.defineProperty(a, 'desc', { get: () => src.desc || '', enumerable: true });
    a.element = E.hanh || null;
    a.look = { vfx: src.vfx, fx: src.element === 'wind' ? 'wind' : (E.hanh || 'tho'), tier: src.tier || 3, ...(src.shape && src.shape.type === 'strike' ? { at: src.shape.range } : {}) };
    out[id] = a;
  }
  return out;
}

/** What one use is worth (arena damage points) and per second of cooldown. */
export function priceOf(sk: LibSkill, arena: ArenaData): { per: number; perSec: number } {
  if (!arena || !arena.power) return { per: 0, perSec: 0 };
  return skillValue(skillOf(arenaSkill(sk) as SkillCard), arena);
}

/**
 * The whole library: { list, byId, ids }. `arena` (game-data arena) brings in the arena species' skills and the
 * prices (`power` = one use, rounded).
 */
export function buildLibrary(SK: SkillsData, arena: ArenaData = null): Library {
  const list = [...generated(SK), ...hand(SK, 'signature', 'signature'), ...fromArena(SK, arena)];
  const byId: Record<string, LibSkill> = {};
  for (const sk of list) {
    if (arena && arena.power) sk.power = round(priceOf(sk, arena).per, 10);
    byId[sk.id] = sk;
  }
  return { list, byId, ids: list.map(s => s.id) };
}

/* ── Startup check (server only) ────────────────────────────── */

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * The startup check of game-data `skills`: errors = a skill the rules cannot run (unknown element, shape,
 * effect or recipe, a missing number, an arena form brawl.js refuses);
 * warnings = a price outside its tier's budget, a name used twice. rows: { id, tier, power } per skill.
 */
export interface SkillCheck { errors: string[]; warnings: string[]; rows: Array<{ id: string; kind: string; element: string; tier: number; power?: number }>; count?: number }
export function checkSkills(SK: SkillsData, arena: ArenaData): SkillCheck {
  const errors: string[] = [], warnings: string[] = [], rows: SkillCheck['rows'] = [];
  if (!isObj(SK)) return { errors: ['skills missing'], warnings, rows };
  for (const k of ['elements', 'shapes', 'effects', 'grid', 'names', 'signature', 'budget', 'fromHanh']) if (!isObj(SK[k])) errors.push(`skills.${k} missing`);
  if (errors.length) return { errors, warnings, rows };
  for (const el of ELEMENTS) if (!isObj(SK.elements[el]) || !SK.elements[el].word) errors.push(`skills.elements.${el}: word missing`);
  for (const [el, G] of Object.entries<any>(SK.grid)) {
    if (!ELEMENTS.includes(el)) { errors.push(`skills.grid.${el}: unknown element`); continue; }
    for (const [shape, list] of Object.entries<any>(G)) {
      if (!SK.shapes[shape]) errors.push(`skills.grid.${el}.${shape}: unknown shape`);
      for (const b of list) if (!SK.effects[b]) errors.push(`skills.grid.${el}.${shape}: unknown effect bundle ${b}`);
      const names = SK.names[el] && SK.names[el][shape];
      if (!Array.isArray(names) || names.length !== list.length || names.some((n: unknown) => typeof n !== 'string' || !n)) errors.push(`skills.names.${el}.${shape}: one name per bundle`);
    }
  }
  // One status list for every game: each foe effect has its word and its lane race hit (null = counted as damage)
  const ST = (SK as any).status;
  if (!isObj(ST)) errors.push('skills.status missing');
  else {
    for (const k of FOE) {
      const e = ST[k];
      if (!isObj(e) || typeof e.word !== 'string' || !e.word) errors.push(`skills.status.${k}: word missing (every foe effect needs its player-facing word)`);
      else if (e.lane !== null && (typeof e.lane !== 'string' || !e.lane)) errors.push(`skills.status.${k}.lane: a lane race hit or null`);
    }
    for (const k of Object.keys(ST)) if (k[0] !== '_' && !FOE.includes(k)) errors.push(`skills.status.${k}: not a foe effect`);
  }
  const L = buildLibrary(SK, arena), seen = new Map<string, boolean>(), names = new Map<string, string>();
  for (const sk of L.list) {
    const id = sk.id, bad = (m: string) => errors.push(`skill ${id}: ${m}`);
    if (seen.has(id)) bad('id used twice');
    seen.set(id, true);
    if (typeof sk.name !== 'string' || !sk.name) bad('name missing');
    else if (names.has(sk.name) && sk.kind !== 'arena') warnings.push(`skill ${id}: name "${sk.name}" also on ${names.get(sk.name)}`);
    else names.set(sk.name, id);
    if (!ELEMENTS.includes(sk.element)) bad(`unknown element ${sk.element}`);
    if (![1, 2, 3].includes(sk.tier)) bad('tier must be 1..3');
    if (!VFX.includes(sk.vfx)) bad(`unknown vfx ${sk.vfx}`);
    if (!finite(sk.cd) || sk.cd <= 0) bad('cd missing');
    if (!isObj(sk.shape) || !SHAPES.includes(sk.shape.type)) bad(`unknown shape ${sk.shape && sk.shape.type}`);
    if (sk.foe !== undefined) for (const k of Object.keys(sk.foe)) if (!FOE.includes(k)) bad(`unknown foe effect ${k}`);
    if (sk.self !== undefined) for (const k of Object.keys(sk.self)) if (!SELF.includes(k)) bad(`unknown self effect ${k}`);
    if (!sk.foe && !sk.self && sk.shape && sk.shape.type !== 'summon') bad('no effect');
    // The arena form must be one brawl.js runs
    if (sk.kind !== 'arena') checkSkill(`skill ${id} (arena)`, arenaSkill(sk), errors);
    const B = SK.budget[sk.tier];
    if (arena && Array.isArray(B) && sk.kind !== 'arena' && ((sk.power as number) < B[0] || (sk.power as number) > B[1])) warnings.push(`skill ${id}: worth ${sk.power} outside tier ${sk.tier}'s ${B.join('–')}`);
    rows.push({ id, kind: sk.kind, element: sk.element, tier: sk.tier, power: sk.power });
  }
  for (const [h, el] of Object.entries<any>(SK.fromHanh)) if (h[0] !== '_' && !ELEMENTS.includes(el)) errors.push(`skills.fromHanh.${h}: unknown element ${el}`);
  if (arena && isObj(arena.species)) {
    for (const sp of Object.keys(SK.arenaTags || {})) if (sp[0] !== '_' && !arena.species[sp]) errors.push(`skills.arenaTags.${sp}: not an arena species`);
  }
  for (const [id, sk] of Object.entries<any>(SK.arenaSkills || {})) {
    if (id[0] === '_') continue;
    if (!isObj(sk) || sk.id !== id) errors.push(`skills.arenaSkills.${id}: expected an arena card skill with id ${id}`);
    else checkSkill(`skills.arenaSkills.${id}`, sk, errors);
    if (!(SK.arenaSkillTags || {})[id]) errors.push(`skills.arenaSkills.${id}: no skills.arenaSkillTags entry`);
  }
  for (const id of Object.keys(SK.arenaSkillTags || {})) if (id[0] !== '_' && !(SK.arenaSkills || {})[id]) errors.push(`skills.arenaSkillTags.${id}: not a skill of skills.arenaSkills`);
  return { errors, warnings, rows, count: L.list.length };
}

