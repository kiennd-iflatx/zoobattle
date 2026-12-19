import { tx } from './text.ts';
import { formatNum } from './big-number.ts';
/**
 * Đấu trường thú: the standard stat card (game-data `arena.species.<id>`) and what the rules read.
 *
 * A card is { role, stats: the 10 core stats, r, body (measured on the model), attack (the plain
 * blow's animation), blurb? (a few words before the passive line), skill, passives }:
 *   - stats: hp, arm (share of damage taken off), dmg, cd (s between blows), w (wind-up s), rng (m),
 *     arc (degrees), spd (m/s), agi (0..1), mass;
 *   - skill: { id, name, sfx, desc, anim (animation + sound name), cd, w, shape, foe?, self?, dash?,
 *     summon?, backstab? }: shape { type: self | sector {r, arcRad, dir front|back} | circle {r} |
 *     line {len, wid} }; foe = what lands on each rival in the shape (damage, knock (number or
 *     { kb, dir: 'aim' }), stun s, weak s, slow s, bleed { dps, sec }); dash = after the wind-up it runs { v, sec, pad,
 *     hits first|all } and the foe effects land on whom it touches; self = on the user at once (move
 *     { v, sec }, iframes s, haste s, heal { hps, sec }, guard s, selfSlow s); summon = { count,
 *     spreadRad, distM, lifeSec, cdMult (the units swing this much slower than their cd), unit: a
 *     small card (stats, r, body, attack, scale) };
 *   - passives: [{ when, …its params, do: { <one effect>: magnitude } }] from the catalogue PASSIVES.
 * How strong a status is (weak, slow, haste, guard, selfSlow) is one number per game: game-data
 * `arena.status`.
 *
 * fighterStats(card, mods) turns a card into the runtime stats the rules use (brawl.js, bot.js, the
 * client): core stats flat, `arcRad`, `skill` with `area` / `warn` / `foe` / `dash` / `self` /
 * `summon`, `passive` (backstab, killHeal, regen, ambush, bleed, sweet, tenacity, staminaRegen,
 * resetOnPerfect). `mods` = a rider's power (shared/arena-power powerMods, game-data
 * arena.mountPower): { mult: { stat: × }, add: { stat: + } } on the core stats, each clamped to `cap`
 * × the card's own number; the dmg raise follows into the skill, the bleed and a summoned unit. powerOf(S, arena) scores runtime stats (power, 100 = the average of the first 12);
 * checkCards(arena) is the startup check: { errors (refuse to start), warnings (log), rows, assist }.
 * The Trợ thủ (game-data arena.assist: a companion's one move, a couple of times a match) is built from
 * the same parts: assistStats(arena) compiles its families, assistOf(AS, species) picks one,
 * assistValue prices it for the power report.
 *
 * Pure, no game-data import: both sides pass the data in.
 */

const DEG = Math.PI / 180;
export const CORE = ['hp', 'arm', 'dmg', 'cd', 'w', 'rng', 'arc', 'spd', 'agi', 'mass'] as const;
type CoreKey = typeof CORE[number];
type Core = Record<CoreKey, number>;
const VERBS = ['bite', 'paw', 'horn', 'kickF', 'tusk'];
const verbOf = (a: string): string => (VERBS.includes(a) ? tx('verb_' + a) : tx('verbHit'));

export interface Body { back: number; front: number; w: number }
interface ShapeCard { type: 'self' | 'sector' | 'circle' | 'line'; r?: number; arcRad?: number; dir?: 'front' | 'back'; len?: number; wid?: number }
interface FoeCard {
  damage?: number; knock?: number | { kb: number; dir: 'aim' }; stun?: number; weak?: number; slow?: number; bleed?: { dps: number; sec: number };
  freeze?: number; toss?: number; shock?: number; blind?: number; burn?: { dps: number; sec: number };
}
interface SelfCard {
  move?: { v: number; sec: number }; iframes?: number; haste?: number; heal?: { hps: number; sec: number }; guard?: number; selfSlow?: number;
  shield?: { hp: number; sec: number }; boost?: number;
}
export interface SkillCard {
  id: string; name: string; sfx?: string; desc?: string; anim: string; element?: string; look?: string; cd: number; w: number; shape: ShapeCard;
  foe?: FoeCard; self?: SelfCard; dash?: { v: number; sec: number; pad: number; hits: 'first' | 'all' };
  summon?: { count: number; spreadRad: number; distM: number; lifeSec: number; cdMult?: number; unit: Card }; backstab?: boolean;
}
interface PassiveCard { when: string; sec?: number; share?: number; do: Record<string, number | boolean | { dps: number; sec: number }> }
export interface Card {
  role?: string; blurb?: string; attack: string; stats: Core; r: number; body: Body; scale?: number;
  skill?: SkillCard; passives?: PassiveCard[];
}
export interface Mods { mult?: Partial<Core>; add?: Partial<Core>; cap?: number }

export interface Passive {
  backstab?: number; killHeal?: number; regen?: { hps: number; afterSec: number }; ambush?: { sec: number; mult: number };
  bleed?: { dps: number; sec: number }; sweet?: { share: number; mult: number }; tenacity?: number; staminaRegen?: number; resetOnPerfect?: boolean;
}
export interface Warn { shape: 'line' | 'sec' | 'circ'; r?: number; arc?: number; len?: number; wid?: number }
export interface Skill {
  id: string; name: string; sfx?: string; desc: string; anim: string; element: string | null; look: string | null; cd: number; w: number;
  area: { type: ShapeCard['type']; r: number; arcRad: number; back: boolean; len: number; wid: number };
  warn: Warn | null; rear: boolean;
  foe: {
    dmg: number; kb: number; knockAim: boolean; stun: number; weakSec: number; slowSec: number; bleed: { dps: number; sec: number } | null;
    freezeSec: number; tossSec: number; shockSec: number; blindSec: number; burn: { dps: number; sec: number } | null; harm: boolean;
  } | null;
  self: {
    move: { v: number; sec: number } | null; iframes: number; hasteSec: number; heal: { hps: number; sec: number } | null; guardSec: number; selfSlowSec: number;
    shield: { hp: number; sec: number } | null;
  } | null;
  dash: { v: number; sec: number; pad: number; first: boolean } | null;
  summon: { count: number; spreadRad: number; distM: number; lifeSec: number; cdMult: number; unit: Stats } | null;
  backstab: boolean;
}
export interface Stats extends Core {
  arcRad: number; role: string | null; r: number; body: Body; attack: string; scale: number; skill: Skill | null; passive: Passive;
  id?: string; passiveText?: string;
}
export interface ArenaData {
  species: Record<string, Card>;
  cardText?: { agiTop?: number; massTop?: number };
  status: { weak: number; guard: number; blind?: number };
  combo: { hits: number; mult: number };
  backstab: { mult: number };
  perfect: { mult: number };
  power: {
    ref: number; enemyDps: number; agiFloor: number; agiExp: number;
    cost: Record<'damage' | 'stun' | 'knock' | 'slow' | 'heal' | 'selfSlow' | 'iframes' | 'move' | 'haste' | 'summonDps' | 'summonHp' | 'bleed', number>
      & Partial<Record<'freeze' | 'toss' | 'shock' | 'burn' | 'shield', number>>;
    shape: {
      telegraph: number; sectorFreeRad: number; sectorPerRad: number; sectorHit: number; circleFreeM: number; circlePerM: number;
      circleMaxN: number; circleHit: number; circleHitSoft: number; lineFirst: { n: number; hit: number }; lineAll: { n: number; hit: number }; dashApproach: number;
      assistHit: number;
    };
    assistFightSec: number;
    passive: Record<'backstabShare' | 'killHeal' | 'regenSec' | 'ambushEverySec' | 'bleedHitShare' | 'sweetShare' | 'tenacity' | 'staminaRegen' | 'resetShare', number>;
  };
  assist?: AssistCard;
}
/** game-data arena.assist (see arena-card.js assistStats). */
interface AssistFamilyCard { name: string; sfx: string; desc: string; icon: string; shape: ShapeCard; foe?: FoeCard; self?: SelfCard; species: string[] }
export interface AssistCard {
  uses: number; cd: number; reach: number; aimArc: number; runV: number; maxRunSec: number; fallback: string;
  families: Record<string, AssistFamilyCard>; species?: Record<string, { name?: string; sfx?: string }>;
}
export type AssistFamily = Skill & { icon: string };
export interface AssistStats {
  uses: number; cd: number; reach: number; aimArc: number; runV: number; maxRunSec: number; fallback: string;
  families: Record<string, AssistFamily>; bySpecies: Record<string, string>; flavour: Record<string, { name?: string; sfx?: string }>;
}
export type Assist = AssistFamily & { fam: string; sp: string };

const num = (x: number) => formatNum(Math.round(x * 100) / 100);
const pct = (x: number) => Math.round(x * 100);
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const n = (v: unknown) => v as number;
const dot = (v: unknown) => v as { dps: number; sec: number };

/**
 * The passive catalogue: `when:do` → which params it needs, how it lands in S.passive, its line.
 * A pair the rules do not run is not here, so a card cannot promise what the fight ignores.
 */
export const PASSIVES: Record<string, { need: string[]; obj?: string[]; set: (P: Passive, p: PassiveCard) => void; text: (p: PassiveCard, c: Card) => string }> = {
  'fromBehind:dmgMult': { need: [], set: (P, p) => { P.backstab = n(p.do.dmgMult); }, text: p => tx('passBackstab', { pct: pct(n(p.do.dmgMult) - 1) }) },
  'kill:healPct': { need: [], set: (P, p) => { P.killHeal = n(p.do.healPct); }, text: p => tx('passKillHeal', { pct: pct(n(p.do.healPct)) }) },
  'unhurt:regen': { need: ['sec'], set: (P, p) => { P.regen = { hps: n(p.do.regen), afterSec: n(p.sec) }; }, text: p => tx('passRegen', { hps: num(n(p.do.regen)), sec: num(n(p.sec)) }) },
  'idle:dmgMult': { need: ['sec'], set: (P, p) => { P.ambush = { sec: n(p.sec), mult: n(p.do.dmgMult) }; }, text: p => tx('passAmbush', { pct: pct(n(p.do.dmgMult) - 1), sec: num(n(p.sec)) }) },
  'hit:dot': { need: [], obj: ['dps', 'sec'], set: (P, p) => { const d = dot(p.do.dot); P.bleed = { dps: d.dps, sec: d.sec }; }, text: (p, c) => tx('passBleed', { verb: verbOf(c.attack), n: num(dot(p.do.dot).dps * dot(p.do.dot).sec) }) },
  'rangeEdge:dmgMult': { need: ['share'], set: (P, p) => { P.sweet = { share: n(p.share), mult: n(p.do.dmgMult) }; }, text: (p, c) => tx('passSweet', { verb: verbOf(c.attack), pct: pct(n(p.do.dmgMult) - 1) }) },
  'always:tenacity': { need: [], set: (P, p) => { P.tenacity = n(p.do.tenacity); }, text: p => tx('passTenacity', { pct: pct(1 - n(p.do.tenacity)) }) },
  'always:staminaRegen': { need: [], set: (P, p) => { P.staminaRegen = n(p.do.staminaRegen); }, text: p => (p.do.staminaRegen === 2 ? tx('passStaminaDouble') : tx('passStamina', { n: num(n(p.do.staminaRegen)) })) },
  'perfectDodge:resetSkill': { need: [], set: P => { P.resetOnPerfect = true; }, text: (p, c) => tx('passResetSkill', { skill: c.skill ? c.skill.name : tx('passSkillDefault') }) },
};
const passiveKey = (p: PassiveCard) => `${p.when}:${Object.keys(p.do || {})[0]}`;

function coreOf(stats: Core, mods: Mods | null): Core {
  const out = {} as Core;
  for (const k of CORE) {
    let v = stats[k];
    if (mods) {
      const base = v, m = mods.mult && mods.mult[k], a = mods.add && mods.add[k];
      if (finite(m)) v *= m;
      if (finite(a)) v += a;
      if (finite(mods.cap) && base > 0) v = Math.min(v, base * mods.cap);
    }
    out[k] = v;
  }
  return out;
}

/** game-data arena.warn: the least ground warning (s) before a skill lands, by size: `big` for a skill of tier >= bigTier, `small` for the rest. */
export interface WarnTable { big: number; small: number; bigTier: number }
let WARN: WarnTable | null = null;
/** Set once by game-data at load (server and client read the same table, so both sides wait the same warning). */
export function useWarn(t: WarnTable | null | undefined): void { WARN = t && t.big > 0 && t.small > 0 ? t : null; }
/** A skill's wind-up: its own `w`, never under the warning of its size; a self skill has nothing to warn. */
export function warnSec(sk: SkillCard): number {
  const w = sk.w || 0;
  if (!WARN || !sk.shape || sk.shape.type === 'self' || !sk.look) return w; // the 12 zoo skills (no look) keep their own w
  const tier = (sk.look && (sk.look as unknown as { tier?: number }).tier) || 0;
  return Math.max(w, tier >= WARN.bigTier ? WARN.big : WARN.small);
}

export function skillOf(sk: SkillCard | undefined, mods: Mods | null = null, dmgMult = 1, hpMult = 1): Skill | null {
  if (!sk) return null;
  const sh: ShapeCard = sk.shape || { type: 'self' };
  const wind = warnSec(sk);
  const area = { type: sh.type, r: sh.r || 0, arcRad: sh.arcRad || 0, back: sh.dir === 'back', len: sh.len || 0, wid: sh.wid || 0 };
  let warn: Warn | null = null;
  if (wind > 0 && sh.type !== 'self') {
    warn = sh.type === 'line' ? { shape: 'line', len: sh.len, wid: sh.wid }
      : sh.type === 'sector' ? { shape: 'sec', r: sh.r, arc: sh.arcRad } : { shape: 'circ', r: sh.r };
  }
  let foe: Skill['foe'] = null;
  if (sk.foe) {
    const F = sk.foe, kn = F.knock;
    const dmg = (F.damage || 0) * dmgMult, kb = (kn && typeof kn === 'object' ? kn.kb : kn) || 0, stun = F.stun || 0;
    const bleed = F.bleed ? { dps: F.bleed.dps * dmgMult, sec: F.bleed.sec } : null;
    const freezeSec = F.freeze || 0, tossSec = F.toss || 0, shockSec = F.shock || 0;
    const burn = F.burn ? { dps: F.burn.dps * dmgMult, sec: F.burn.sec } : null;
    foe = {
      dmg, kb, knockAim: !!(kn && typeof kn === 'object' && kn.dir === 'aim'),
      stun, weakSec: F.weak || 0, slowSec: F.slow || 0, bleed,
      freezeSec, tossSec, shockSec, blindSec: F.blind || 0, burn,
      harm: dmg > 0 || kb > 0 || stun > 0 || !!bleed || freezeSec > 0 || tossSec > 0 || shockSec > 0 || !!burn,
    };
  }
  let self: Skill['self'] = null;
  if (sk.self) {
    const M = sk.self;
    self = {
      move: M.move ? { v: M.move.v, sec: M.move.sec } : null, iframes: M.iframes || 0, hasteSec: M.haste || M.boost || 0,
      heal: M.heal ? { hps: M.heal.hps * hpMult, sec: M.heal.sec } : null, guardSec: M.guard || 0, selfSlowSec: M.selfSlow || 0,
      shield: M.shield ? { hp: M.shield.hp * hpMult, sec: M.shield.sec } : null,
    };
  }
  const dash = sk.dash ? { v: sk.dash.v, sec: sk.dash.sec, pad: sk.dash.pad, first: sk.dash.hits === 'first' } : null;
  const summon = sk.summon ? { count: sk.summon.count, spreadRad: sk.summon.spreadRad, distM: sk.summon.distM, lifeSec: sk.summon.lifeSec, cdMult: sk.summon.cdMult || 1, unit: fighterStats(sk.summon.unit, mods && mods.mult ? { mult: mods.mult, cap: mods.cap } : null) } : null;
  return {
    id: sk.id, name: sk.name, sfx: sk.sfx, desc: sk.desc || '', anim: sk.anim, element: sk.element || null, look: sk.look || null, cd: sk.cd, w: wind,
    area, warn, rear: area.back, foe, self, dash, summon, backstab: sk.backstab !== false,
  };
}

/**
 * The runtime stats of a card (`mods`: a rider's power, shared/arena-power powerMods). The plain
 * blow's raise (core dmg after its cap) also raises the skill's damage, the bleed and a summoned
 * unit's dmg; the hp raise the regen, the skill's heal and the unit's hp: the whole mount grows.
 */
export function fighterStats(card: Card, mods: Mods | null = null): Stats {
  const core = coreOf(card.stats, mods);
  const passive: Passive = {};
  for (const p of card.passives || []) { const P = PASSIVES[passiveKey(p)]; if (P) P.set(passive, p); }
  const dm = mods && card.stats.dmg > 0 ? core.dmg / card.stats.dmg : 1, hm = mods && card.stats.hp > 0 ? core.hp / card.stats.hp : 1;
  if (passive.bleed) passive.bleed.dps *= dm;
  if (passive.regen) passive.regen.hps *= hm;
  return {
    ...core, arcRad: core.arc * DEG, role: card.role || null, r: card.r, body: card.body, attack: card.attack,
    scale: card.scale || 1, skill: skillOf(card.skill, mods, dm, hm), passive,
  };
}

/** The passive line the menu shows, written from the card. */
export function cardText(card: Card, arena?: { cardText?: ArenaData['cardText'] }): string {
  const T = (arena && arena.cardText) || {}, s = card.stats, parts: string[] = [];
  if (s.arm > 0) parts.push(tx('cardArmor', { pct: pct(s.arm) }));
  if (finite(T.agiTop) && s.agi >= T.agiTop) parts.push(tx('cardFarDash'));
  if (finite(T.massTop) && s.mass >= T.massTop) parts.push(tx('cardHeavy'));
  for (const p of card.passives || []) { const P = PASSIVES[passiveKey(p)]; if (P) parts.push(P.text(p, card)); }
  const line = parts.join(', ');
  if (card.blurb) return line ? `${card.blurb}: ${line}` : card.blurb;
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * What foe effects are worth on one rival hit (onFoe) and self effects on the user (self), in damage
 * points (arena.power.cost; a status by how much damage it takes off, arena.status).
 */
export function fxValue(F: Skill['foe'], M: Skill['self'], arena: ArenaData): { onFoe: number; self: number } {
  const P = arena.power, C = P.cost, St = arena.status;
  let onFoe = 0, self = 0;
  if (F) {
    onFoe = F.dmg * C.damage + F.stun * C.stun + F.kb * C.knock + (1 - St.weak) * P.enemyDps * F.weakSec + C.slow * F.slowSec;
    if (F.bleed) onFoe += F.bleed.dps * F.bleed.sec * C.bleed;
    if (F.freezeSec) onFoe += F.freezeSec * n(C.freeze);
    if (F.tossSec) onFoe += F.tossSec * n(C.toss);
    if (F.shockSec) onFoe += F.shockSec * n(C.shock);
    if (F.blindSec) onFoe += (1 - n(St.blind)) * P.enemyDps * F.blindSec;
    if (F.burn) onFoe += F.burn.dps * F.burn.sec * n(C.burn);
  }
  if (M) {
    if (M.heal) self += M.heal.hps * M.heal.sec * C.heal;
    self += (1 - St.guard) * P.enemyDps * M.guardSec + C.selfSlow * M.selfSlowSec + M.iframes * C.iframes + M.hasteSec * C.haste;
    if (M.move) self += M.move.v * M.move.sec * C.move;
    if (M.shield) self += M.shield.hp * n(C.shield);
  }
  return { onFoe, self };
}

/** What one use of the skill is worth (damage points on one rival) and per second. */
export function skillValue(sk: Skill | null, arena: ArenaData): { per: number; perSec: number } {
  const P = arena.power, C = P.cost, H = P.shape;
  if (!sk) return { per: 0, perSec: 0 };
  const tele = 1 - H.telegraph * (sk.w || 0), a = sk.area;
  let nn = 1, hit = 1;
  if (sk.dash) { const L = sk.dash.first ? H.lineFirst : H.lineAll; nn = L.n; hit = L.hit * tele; }
  else if (a.type === 'sector') { nn = 1 + Math.max(0, a.arcRad - H.sectorFreeRad) * H.sectorPerRad; hit = H.sectorHit * tele; }
  else if (a.type === 'circle') { nn = Math.min(H.circleMaxN, 1 + Math.max(0, a.r - H.circleFreeM) * H.circlePerM); hit = (sk.foe && !sk.foe.harm ? H.circleHitSoft : H.circleHit) * tele; }
  const v = fxValue(sk.foe, sk.self, arena), onFoe = v.onFoe;
  let self = v.self;
  if (sk.dash) self += a.len * H.dashApproach * C.move;
  if (sk.summon) {
    const u = sk.summon.unit;
    self += sk.summon.count * (u.dmg / (u.cd * sk.summon.cdMult) * sk.summon.lifeSec * C.summonDps + u.hp * C.summonHp);
  }
  const per = onFoe * nn * hit + self;
  return { per, perSec: per / sk.cd };
}

export interface Power { power: number; score: number; survive: number; hurt: number; skillShare: number; blow: number; skillBlow: number; stun: number }

/** ĐSM of runtime stats (100 = arena.power.ref), the worst blows and the skill's share (see arena-card.js). */
export function powerOf(S: Stats, arena: ArenaData, extraHurt = 0): Power {
  const P = arena.power, W = P.passive, C = arena.combo, pas = S.passive || {};
  const comboAvg = (C.hits - 1 + C.mult) / C.hits;
  const base = S.dmg * comboAvg / S.cd;
  const sv = skillValue(S.skill, arena);
  let dps = 0, surv = 1;
  const backM = pas.backstab || arena.backstab.mult;
  if (pas.backstab) dps += W.backstabShare * S.dmg / S.cd * (pas.backstab - arena.backstab.mult);
  if (pas.killHeal) surv *= 1 + pas.killHeal * W.killHeal;
  if (pas.regen) surv *= 1 + pas.regen.hps * W.regenSec / S.hp;
  if (pas.ambush) dps += (pas.ambush.mult - 1) * S.dmg / W.ambushEverySec;
  if (pas.bleed) dps += pas.bleed.dps * pas.bleed.sec * W.bleedHitShare / S.cd;
  if (pas.sweet) dps += W.sweetShare * (pas.sweet.mult - 1) * S.dmg / S.cd;
  if (pas.tenacity) surv *= 1 + (1 - pas.tenacity) * W.tenacity;
  if (pas.staminaRegen) surv *= 1 + (pas.staminaRegen - 1) * W.staminaRegen;
  if (pas.resetOnPerfect) dps += W.resetShare * sv.perSec;
  const survive = S.hp / (1 - S.arm) * surv;
  const hurt = base + sv.perSec + dps + extraHurt;
  const dodge = Math.pow(S.agi + P.agiFloor, P.agiExp);
  const score = Math.sqrt(survive) * Math.sqrt(hurt) * dodge;
  let blow = S.dmg * C.mult * arena.perfect.mult * backM * (pas.sweet ? pas.sweet.mult : 1);
  if (pas.ambush) blow = Math.max(blow, S.dmg * pas.ambush.mult * arena.perfect.mult * backM);
  const sk = S.skill;
  const skillBlow = sk && sk.foe ? sk.foe.dmg * (sk.backstab ? backM : 1) : 0;
  return {
    power: 100 * score / P.ref, score, survive, hurt, skillShare: hurt > 0 ? sv.perSec / hurt : 0,
    blow, skillBlow, stun: sk && sk.foe ? sk.foe.stun : 0,
  };
}

/* ── Trợ thủ (game-data arena.assist; see arena-card.js) ───── */

/** The companion's assist as the rules read it (families built from the skill parts), or null without data. */
export function assistStats(arena: { assist?: AssistCard }): AssistStats | null {
  const X = arena && arena.assist;
  if (!X || typeof X !== 'object' || !X.families || typeof X.families !== 'object') return null;
  const families: Record<string, AssistFamily> = {}, bySpecies: Record<string, string> = {};
  for (const [id, f] of Object.entries(X.families)) {
    const sk = skillOf({ id, name: f.name, sfx: f.sfx, desc: f.desc, anim: id, cd: X.cd, w: 0, shape: f.shape, foe: f.foe, self: f.self, backstab: false }) as Skill;
    families[id] = { ...sk, icon: f.icon || 'pet' };
    for (const sp of f.species || []) bySpecies[sp] = id;
  }
  return {
    uses: X.uses, cd: X.cd, reach: X.reach, aimArc: X.aimArc, runV: X.runV, maxRunSec: X.maxRunSec, fallback: X.fallback,
    families, bySpecies, flavour: X.species && typeof X.species === 'object' ? X.species : {},
  };
}

/** The assist a companion of `species` gives (its family, its own name / word), or null. */
export function assistOf(AS: AssistStats | null, species: unknown): Assist | null {
  if (!AS || typeof species !== 'string' || !species) return null;
  const fam = AS.families[AS.bySpecies[species] || AS.fallback];
  if (!fam) return null;
  const fl = AS.flavour[species] || {};
  return { ...fam, fam: fam.id, sp: species, name: fl.name || fam.name, sfx: fl.sfx || fam.sfx };
}

/** One assist's worth (damage points), a match's and per second of a usual fight (powerOf extraHurt). */
export function assistValue(fam: AssistFamily, arena: ArenaData & { assist: AssistCard }): { per: number; perMatch: number; perSec: number } {
  const P = arena.power, H = P.shape, X = arena.assist, a = fam.area;
  const nn = a.type === 'circle' ? Math.min(H.circleMaxN, 1 + Math.max(0, a.r - H.circleFreeM) * H.circlePerM) : 1;
  const v = fxValue(fam.foe, fam.self, arena);
  const per = v.onFoe * nn * H.assistHit + v.self;
  return { per, perMatch: per * X.uses, perSec: per * X.uses / P.assistFightSec };
}

export const SHAPES = ['self', 'sector', 'circle', 'line'];
/* The library's effects (shared/skill-lib) land in the arena too: freeze (held, then slowed as it thaws), toss (held up
 * in the air), shock (a wind-up lost, no skill nor dodge), blind (the plain blow reaches less), burn { dps, sec } (a dot);
 * self shield { hp, sec } (soaks that much damage) and boost (= haste). */
export const FOE_FX = ['damage', 'knock', 'stun', 'weak', 'slow', 'bleed', 'freeze', 'toss', 'shock', 'blind', 'burn'];
export const SELF_FX = ['move', 'iframes', 'haste', 'heal', 'guard', 'selfSlow', 'shield', 'boost'];
/** Self effects that only a self skill may carry (they move or hide the user at the press); the rest ride on any skill. */
export const SELF_ONLY = ['move', 'iframes'];
const SKILL_KEYS = ['id', 'name', 'sfx', 'desc', 'anim', 'element', 'look', 'cd', 'w', 'shape', 'foe', 'self', 'dash', 'summon', 'backstab'];
const CARD_KEYS = ['role', 'stats', 'r', 'body', 'attack', 'blurb', 'skill', 'passives', 'scale'];
/** Trợ thủ (arena.assist): a family's fields, its shapes and self effects (a companion's moment, not a mount's skill). */
const ASSIST_KEYS = ['name', 'sfx', 'desc', 'icon', 'shape', 'foe', 'self', 'species'];
const ASSIST_SHAPES = ['self', 'circle'];
const ASSIST_SELF = ['guard', 'heal', 'haste'];
const CORE_KEYS: readonly string[] = CORE;
/** checkCards' answer: errors refuse the start, warnings are logged, rows / assist feed the power report. */
export interface CardCheck { errors: string[]; warnings: string[]; rows: Array<{ id: string; role: string; own: number } & Power>; assist?: Array<{ id: string; per: number; perMatch: number; perSec: number; gain: number }> }

/* ── Startup check ────────────────────────────────────────── */

const isObj = (x: unknown): x is any => !!x && typeof x === 'object' && !Array.isArray(x);

/** Schema problems of a card's stats, body and the rest (`unit`: a summoned unit's small card). */
function checkBody(id: string, c: any, bad: string[], unit: boolean): void {
  if (!isObj(c.stats)) { bad.push(`${id}: no stats`); return; }
  for (const k of CORE) if (!finite(c.stats[k])) bad.push(`${id}: stats.${k} missing`);
  for (const k of Object.keys(c.stats)) if (!CORE_KEYS.includes(k)) bad.push(`${id}: unknown stat ${k}`);
  if (!finite(c.r) || c.r <= 0) bad.push(`${id}: r missing`);
  if (!isObj(c.body) || !['back', 'front', 'w'].every(k => finite(c.body[k]))) bad.push(`${id}: body { back, front, w } missing`);
  else if (finite(c.stats.rng) && c.stats.rng <= c.body.front) bad.push(`${id}: rng ${c.stats.rng} does not reach past its own nose (body.front ${c.body.front})`);
  if (typeof c.attack !== 'string' || !c.attack) bad.push(`${id}: attack (animation) missing`);
  if (finite(c.stats.cd) && c.stats.cd <= 0) bad.push(`${id}: stats.cd must be > 0`);
  if (unit && (c.skill || c.passives)) bad.push(`${id}: a summoned unit has no skill or passives`);
}

export function checkSkill(id: string, sk: any, bad: string[]): void {
  if (!isObj(sk)) { bad.push(`${id}: no skill`); return; }
  for (const k of Object.keys(sk)) if (!SKILL_KEYS.includes(k)) bad.push(`${id}: unknown skill field ${k}`);
  for (const k of ['id', 'name', 'anim']) if (typeof sk[k] !== 'string' || !sk[k]) bad.push(`${id}: skill.${k} missing`);
  if (!finite(sk.cd) || sk.cd <= 0) bad.push(`${id}: skill.cd missing`);
  if (!finite(sk.w) || sk.w < 0) bad.push(`${id}: skill.w missing`);
  const sh = sk.shape;
  if (!isObj(sh) || !SHAPES.includes(sh.type)) { bad.push(`${id}: skill.shape.type must be one of ${SHAPES.join('/')}`); return; }
  if (sh.type === 'sector' && !(finite(sh.r) && finite(sh.arcRad) && ['front', 'back'].includes(sh.dir))) bad.push(`${id}: a sector needs r, arcRad, dir front|back`);
  if (sh.type === 'circle' && !finite(sh.r)) bad.push(`${id}: a circle needs r`);
  if (sh.type === 'line' && !(finite(sh.len) && finite(sh.wid))) bad.push(`${id}: a line needs len, wid`);
  if (sh.type === 'line' && !sk.dash) bad.push(`${id}: a line shape runs a dash (the rules strike lines only on the way)`);
  if (sk.dash && sh.type !== 'line') bad.push(`${id}: a dash needs a line shape (its warning)`);
  if (sh.type === 'self' && sk.w > 0) bad.push(`${id}: a self skill has no wind-up (nothing to warn)`);
  if (sh.type !== 'self' && !(sk.w > 0)) bad.push(`${id}: a skill with an area needs a wind-up w > 0`);
  if (sk.foe !== undefined) {
    if (!isObj(sk.foe)) bad.push(`${id}: skill.foe must be an object`);
    else {
      for (const k of Object.keys(sk.foe)) if (!FOE_FX.includes(k)) bad.push(`${id}: unknown foe effect ${k}`);
      const kn = sk.foe.knock;
      if (kn !== undefined && !(finite(kn) || (isObj(kn) && finite(kn.kb) && kn.dir === 'aim'))) bad.push(`${id}: knock is a number or { kb, dir: "aim" }`);
      for (const k of ['damage', 'stun', 'weak', 'slow', 'freeze', 'toss', 'shock', 'blind']) if (sk.foe[k] !== undefined && !(finite(sk.foe[k]) && sk.foe[k] > 0)) bad.push(`${id}: foe.${k} must be > 0`);
      for (const k of ['bleed', 'burn']) {
        const bl = sk.foe[k];
        if (bl !== undefined && !(isObj(bl) && finite(bl.dps) && bl.dps > 0 && finite(bl.sec) && bl.sec > 0)) bad.push(`${id}: foe.${k} needs dps, sec > 0`);
      }
      if (sh.type === 'self') bad.push(`${id}: foe effects need an area or a dash`);
    }
  } else if (sh.type !== 'self') bad.push(`${id}: a skill with an area needs foe effects`);
  if (sk.self !== undefined) {
    if (!isObj(sk.self)) bad.push(`${id}: skill.self must be an object`);
    else {
      for (const k of Object.keys(sk.self)) if (!SELF_FX.includes(k)) bad.push(`${id}: unknown self effect ${k}`);
      const M = sk.self;
      if (M.move !== undefined && !(isObj(M.move) && finite(M.move.v) && finite(M.move.sec))) bad.push(`${id}: self.move needs v, sec`);
      if (M.heal !== undefined && !(isObj(M.heal) && finite(M.heal.hps) && finite(M.heal.sec))) bad.push(`${id}: self.heal needs hps, sec`);
      for (const k of ['iframes', 'haste', 'guard', 'selfSlow', 'boost']) if (M[k] !== undefined && !(finite(M[k]) && M[k] > 0)) bad.push(`${id}: self.${k} must be > 0 s`);
      if (M.shield !== undefined && !(isObj(M.shield) && finite(M.shield.hp) && M.shield.hp > 0 && finite(M.shield.sec) && M.shield.sec > 0)) bad.push(`${id}: self.shield needs hp, sec > 0`);
      if (sh.type !== 'self') for (const k of SELF_ONLY) if (M[k] !== undefined) bad.push(`${id}: self.${k} belongs to a self skill`);
    }
  }
  if (sk.dash !== undefined && !(isObj(sk.dash) && finite(sk.dash.v) && finite(sk.dash.sec) && finite(sk.dash.pad) && ['first', 'all'].includes(sk.dash.hits))) bad.push(`${id}: dash needs v, sec, pad, hits first|all`);
  if (sk.summon !== undefined) {
    const sm = sk.summon;
    if (!isObj(sm) || !['count', 'spreadRad', 'distM', 'lifeSec', 'cdMult'].every(k => finite(sm[k])) || !isObj(sm.unit)) bad.push(`${id}: summon needs count, spreadRad, distM, lifeSec, unit`);
    else checkBody(`${id}.summon.unit`, sm.unit, bad, true);
    if (sh.type !== 'self') bad.push(`${id}: a summon is a self skill`);
  }
  if (sh.type === 'self' && !sk.self && !sk.summon) bad.push(`${id}: a self skill needs self effects or a summon`);
}

function checkPassives(id: string, list: any, bad: string[]): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) { bad.push(`${id}: passives must be a list`); return; }
  for (const p of list) {
    const P = isObj(p) && isObj(p.do) && Object.keys(p.do).length === 1 ? PASSIVES[passiveKey(p)] : null;
    if (!P) { bad.push(`${id}: unknown passive ${JSON.stringify(p)} (catalogue: ${Object.keys(PASSIVES).join(', ')})`); continue; }
    for (const k of P.need) if (!finite(p[k])) bad.push(`${id}: passive ${passiveKey(p)} needs ${k}`);
    const v = Object.values(p.do)[0];
    if (P.obj ? !(isObj(v) && P.obj.every(k => finite(v[k]))) : !(finite(v) || v === true)) bad.push(`${id}: passive ${passiveKey(p)} has a bad magnitude`);
  }
}

/** Schema problems of game-data arena.assist (`speciesIds`: the zoo's species, when known). */
function checkAssist(arena: any, bad: string[], speciesIds: string[] | null): void {
  const X = arena.assist;
  if (X === undefined) return;
  if (!isObj(X)) { bad.push('arena.assist must be an object'); return; }
  if (!(Number.isInteger(X.uses) && X.uses >= 1)) bad.push('assist.uses: a whole number ≥ 1');
  for (const k of ['cd', 'reach', 'aimArc', 'runV', 'maxRunSec']) if (!(finite(X[k]) && X[k] > 0)) bad.push(`assist.${k} must be > 0`);
  if (!isObj(X.families) || !Object.keys(X.families).length) { bad.push('assist.families missing'); return; }
  if (!X.families[X.fallback]) bad.push(`assist.fallback ${X.fallback} is not a family`);
  const P = arena.power || {};
  if (!finite(P.assistFightSec) || !(P.shape && finite(P.shape.assistHit)) || !(P.cost && finite(P.cost.bleed))) bad.push('arena.power: assistFightSec, shape.assistHit, cost.bleed missing');
  const seen: Record<string, string> = {};
  for (const [id, f] of Object.entries(X.families)) {
    const where = `assist.${id}`;
    if (!isObj(f)) { bad.push(`${where}: not a family`); continue; }
    for (const k of Object.keys(f)) if (!ASSIST_KEYS.includes(k)) bad.push(`${where}: unknown field ${k}`);
    for (const k of ['name', 'sfx', 'desc', 'icon']) if (typeof f[k] !== 'string' || !f[k]) bad.push(`${where}.${k} missing`);
    if (!isObj(f.shape) || !ASSIST_SHAPES.includes(f.shape.type)) { bad.push(`${where}: shape.type must be one of ${ASSIST_SHAPES.join('/')}`); continue; }
    if (isObj(f.self)) for (const k of Object.keys(f.self)) if (!ASSIST_SELF.includes(k)) bad.push(`${where}: self effect ${k} is not for an assist (${ASSIST_SELF.join(', ')})`);
    // The same parts as a mount's skill: a circle strikes after the run (a wind-up), a self one at once
    checkSkill(where, { id, name: f.name, anim: id, cd: X.cd, w: f.shape.type === 'self' ? 0 : 0.1, shape: f.shape, ...(f.foe ? { foe: f.foe } : {}), ...(f.self ? { self: f.self } : {}) }, bad);
    if (!Array.isArray(f.species)) { bad.push(`${where}.species: a list of species`); continue; }
    for (const sp of f.species) {
      if (speciesIds && !speciesIds.includes(sp)) bad.push(`${where}: unknown species ${sp}`);
      if (seen[sp]) bad.push(`${where}: ${sp} is already in ${seen[sp]}`);
      seen[sp] = id;
    }
  }
  if (X.species !== undefined) {
    if (!isObj(X.species)) bad.push('assist.species: { species: { name?, sfx? } }');
    else for (const [sp, fl] of Object.entries(X.species)) {
      if (speciesIds && !speciesIds.includes(sp)) bad.push(`assist.species.${sp}: unknown species`);
      if (!isObj(fl) || Object.keys(fl).some(k => !['name', 'sfx'].includes(k)) || Object.values(fl).some(v => typeof v !== 'string' || !v)) bad.push(`assist.species.${sp}: only name, sfx (words)`);
    }
  }
}

const outside = (v: number, band: any): boolean => Array.isArray(band) && ((finite(band[0]) && v < band[0]) || (finite(band[1]) && v > band[1]));

/**
 * The sand storm's numbers (arena.storm): the ramp's steps go up in time from 0 and up in bite, the heal kept
 * out there is a share 0..1, and the last step must outbite every heal a card can stack out there
 * (regen + its self heal + the Trợ thủ's honey, each × healOut), or a healer could wait out the storm.
 */
function checkStorm(arena: any, bad: string[]): void {
  const B = arena.storm;
  if (!isObj(B)) { bad.push('arena.storm missing'); return; }
  for (const k of ['startSec', 'overSec', 'fromR', 'toR', 'pad']) if (!finite(B[k]) || B[k] < 0) bad.push(`arena.storm.${k} must be a number ≥ 0`);
  if (!(finite(B.coolPerSec) && B.coolPerSec >= 1)) bad.push('arena.storm.coolPerSec must be a number ≥ 1');
  if (!(finite(B.healOut) && B.healOut >= 0 && B.healOut <= 1)) bad.push('arena.storm.healOut must be 0..1');
  const R = B.ramp;
  if (!Array.isArray(R) || !R.length || !R.every(s => Array.isArray(s) && s.length === 2 && s.every(finite))) { bad.push('arena.storm.ramp must be [[sec, dps], …]'); return; }
  if (R[0][0] !== 0) bad.push('arena.storm.ramp must start at 0 s');
  for (let i = 0; i < R.length; i++) {
    if (!(R[i][1] > 0)) bad.push(`arena.storm.ramp[${i}] dps must be > 0`);
    if (i && !(R[i][0] > R[i - 1][0] && R[i][1] > R[i - 1][1])) bad.push(`arena.storm.ramp[${i}] must come later and bite harder than the step before`);
  }
  if (!isObj(arena.species)) return;
  const honey = Math.max(0, ...Object.values<any>((arena.assist && arena.assist.families) || {})
    .map(f => (f && f.self && f.self.heal && f.self.heal.hps) || 0));
  const top = R[R.length - 1][1];
  for (const [id, c] of Object.entries<any>(arena.species)) {
    if (!isObj(c) || !isObj(c.stats)) continue;
    let S;
    try { S = fighterStats(c); } catch { continue; }
    const sh = S.skill && S.skill.self && S.skill.self.heal;
    const hps = ((S.passive.regen && S.passive.regen.hps) || 0) + ((sh && sh.hps) || 0) + honey;
    if (hps * B.healOut >= top) bad.push(`${id}: ${hps} heal a second × healOut ${B.healOut} outlasts the storm's last step (${top})`);
  }
}

/**
 * The startup check of game-data `arena`: errors = a card the rules cannot run (unknown role,
 * shape, effect or passive, a missing stat); warnings = a card off its budget (a stat outside
 * statRange or its role's ranges, power outside the role's band, a blow or a stun past arena.power.caps,
 * the skill's share of the damage outside skillShare; a Trợ thủ family worth more than
 * arena.power.caps.assist power points on the average card). rows: { id, role, power, … } per species;
 * assist: { id, per, perMatch, gain (power points it adds, averaged over the species) } per family.
 * `speciesIds`: the zoo's species (the assist's lists are checked against them).
 */
export function checkCards(arena: any, speciesIds: string[] | null = null, own: Record<string, number> | null = null): CardCheck {
  const errors: string[] = [], warnings: string[] = [], rows: CardCheck['rows'] = [];
  if (!isObj(arena.species)) return { errors: ['arena.species missing'], warnings, rows };
  checkStorm(arena, errors);
  for (const k of ['weak', 'slow', 'haste', 'guard', 'selfSlow', 'blind']) if (!finite(arena.status && arena.status[k])) errors.push(`arena.status.${k} missing`);
  for (const k of ['freeze', 'toss', 'shock', 'burn', 'shield']) if (!finite(arena.power && arena.power.cost && arena.power.cost[k])) errors.push(`arena.power.cost.${k} missing`);
  if (!isObj(arena.power) || !finite(arena.power.ref)) errors.push('arena.power.ref missing');
  for (const [id, c] of Object.entries<any>(arena.species)) {
    const bad: string[] = [];
    if (!isObj(c)) { errors.push(`${id}: not a card`); continue; }
    for (const k of Object.keys(c)) if (!CARD_KEYS.includes(k)) bad.push(`${id}: unknown card field ${k}`);
    if (!isObj(arena.roles) || !isObj(arena.roles[c.role])) bad.push(`${id}: unknown role ${c.role}`);
    checkBody(id, c, bad, false);
    checkSkill(id, c.skill, bad);
    checkPassives(id, c.passives, bad);
    errors.push(...bad);
  }
  checkAssist(arena, errors, speciesIds);
  if (errors.length) return { errors, warnings, rows, assist: [] };
  // A card that scores more by itself (`own`: a Linh Thú's rank, shared/arena-power ownPct) is held to its role's
  // budget raised by the same share: hp, dmg and the power band × own / 100, its blows against the weakest that much bigger
  const ownOf = (id: string) => (own && finite(own[id]) ? own[id] : 100) / 100;
  const minHp = Math.min(...Object.entries<any>(arena.species).map(([id, c]) => c.stats.hp / ownOf(id)));
  const caps = arena.power.caps || {};
  const lift = (r: any, k: string, f: number): any => (r && (k === 'hp' || k === 'dmg') && f !== 1 ? r.map((x: number | null) => (x === null ? null : Math.round(x * f))) : r);
  for (const [id, c] of Object.entries<any>(arena.species)) {
    const S = fighterStats(c), R = arena.roles[c.role], pw = powerOf(S, arena), f = ownOf(id);
    rows.push({ id, role: c.role, own: Math.round(f * 100), ...pw });
    for (const k of CORE) {
      const all = lift(arena.statRange && arena.statRange[k], k, f), role = lift(R.stats && R.stats[k], k, f);
      if (outside(c.stats[k], all)) warnings.push(`${id}: ${k} ${c.stats[k]} outside ${all.join('–')}`);
      if (outside(c.stats[k], role)) warnings.push(`${id}: ${k} ${c.stats[k]} outside its role ${c.role} (${role.map((x: number | null) => (x === null ? '…' : x)).join('–')})`);
    }
    const band = R.power.map((x: number) => x * f);
    if (outside(pw.power, band)) warnings.push(`${id}: power ${pw.power.toFixed(0)} outside its role band ${band.map(Math.round).join('–')}`);
    if (finite(caps.blow) && pw.blow / f > caps.blow * minHp) warnings.push(`${id}: strongest blow ${Math.round(pw.blow)} = ${pct(pw.blow / f / minHp)}% of the weakest's health at its power (cap ${pct(caps.blow)}%)`);
    if (finite(caps.skillBlow) && pw.skillBlow / f > caps.skillBlow * minHp) warnings.push(`${id}: skill blow ${Math.round(pw.skillBlow)} = ${pct(pw.skillBlow / f / minHp)}% of the weakest's health at its power (cap ${pct(caps.skillBlow)}%)`);
    if (finite(caps.stunSec) && pw.stun > caps.stunSec) warnings.push(`${id}: stun ${pw.stun} s over ${caps.stunSec} s`);
    if (outside(pw.skillShare, caps.skillShare)) warnings.push(`${id}: skill ${pct(pw.skillShare)}% of its damage (want ${caps.skillShare.map(pct).join('–')}%)`);
  }
  const assist: NonNullable<CardCheck['assist']> = [], AS = assistStats(arena);
  if (AS) {
    const all = Object.values<any>(arena.species).map(c => fighterStats(c));
    for (const [id, fam] of Object.entries(AS.families)) {
      const v = assistValue(fam, arena);
      const gain = all.reduce((s, S) => s + powerOf(S, arena, v.perSec).power - powerOf(S, arena).power, 0) / all.length;
      assist.push({ id, ...v, gain });
      if (finite(caps.assist) && gain > caps.assist) warnings.push(`assist ${id}: +${gain.toFixed(1)} power on the average card (cap ${caps.assist})`);
    }
  }
  return { errors, warnings, rows, assist };
}
