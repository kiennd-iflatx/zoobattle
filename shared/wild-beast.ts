/**
 * Thú Hoang (FEATURES.wildBeast): the pure rules both sides read. When a wild Linh Thú comes to the Sân Khấu of Sở Thú (game-data
 * wildBeast.timesUtc, UTC hours of the UTC day) and which one, and the fight ("Đại Chiến Thú Hoang", an auto brawl: each player's
 * team of up to wildBeast.brawl.teamMax Linh Thú rides in and jousts by itself; the player has ONE button: taps strike, an energy ring
 * fills with taps and turns the same button into the next team beast's skill; Sơ Hở (gold flash, ×2) and the tug of war (kéo co)): its health and
 * size for the crowd, a skill's damage (combo chain, stun, the phase's weak element, auto), the shapes its swats knock beasts out
 * of, the phase of a health share, the tiers of who earned what, a player's team (strongest first). The server (server/src/wild-beast)
 * decides; the client (client/src/game/wild-beast) predicts my own press with the same numbers and counts down on the quest line.
 * Numbers: game-data wildBeast (+ rewards.wildBeast). Rules: docs/nana/thu-hoang.md.
 */

type G = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const MIN = 60000, DAY = 24 * 3600000;

/** How long a slot lasts (s): the fall onto the stage, the fight, the end. */
export const fightSecOf = (g: G): number => { const F = g.wildBeast.fight; return F.enterSec + F.sec + F.endSec; };

export interface Slot {
  /** when the beast comes (ms): it falls onto the stage */
  at: number;
  /** when its slot is over at the latest (ms) */
  endAt: number;
  /** the slot's name, the same on every machine ('YYYY-MM-DD HH:MM', UTC) */
  key: string;
  /** the Linh Thú that comes when nobody is there to choose for */
  species: string;
}

/** 'HH:MM' → minutes after the day's start, or NaN. */
export function minutesOf(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return NaN;
  const h = Number(m[1]), mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : NaN;
}

/** FNV-1a: one 32-bit number of a text (the same on both sides). */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The Linh Thú of a slot: its rank drawn by wildBeast.pick (weights), then one of that rank, both from the slot's name. */
export function speciesOf(key: string, W: G, spirits: G): string {
  const byRank: Record<string, string[]> = {};
  for (const id of Object.keys(spirits).sort()) (byRank[spirits[id].rarity] || (byRank[spirits[id].rarity] = [])).push(id);
  const ranks = Object.keys(W.pick).filter(r => (W.pick[r] || 0) > 0 && byRank[r] && byRank[r].length);
  const total = ranks.reduce((n, r) => n + W.pick[r], 0);
  let u = (hash(`${key}|rank`) % 100000) / 100000 * total, rank = ranks[ranks.length - 1];
  for (const r of ranks) { if (u < W.pick[r]) { rank = r; break; } u -= W.pick[r]; }
  const list = byRank[rank];
  return list[hash(`${key}|one`) % list.length];
}

/** One of the people present when the beast is chosen: how far along the hunting map they are, which Linh Thú they own. */
export interface Seer { region: number; owned: string[] }
/** The map region (duelMap.regions index) a Linh Thú is found in first, or -1. */
export function regionOf(id: string, g: G): number {
  return (g.duelMap.regions as G[]).findIndex(R => R.spirits.includes(id) || R.boss === id);
}
/**
 * The beast that comes to the people present (pure; the server asks it once a slot is announced): a Linh Thú of the map's regions
 * that most of them have reached already (never past where at least half of them are), its rank drawn by wildBeast.pick, and of
 * that rank the one most of them do not own yet (catching it is the thrill); ties and an empty stage by the slot's name.
 */
export function pickBeast(key: string, W: G, g: G, people: Seer[]): string {
  const SP = g.spirits.species;
  if (!people.length) return speciesOf(key, W, SP);
  const reach = people.map(p => Math.max(0, p.region)).sort((a, b) => b - a), cap = reach[Math.ceil(people.length / 2) - 1];
  const pool: string[] = [];
  (g.duelMap.regions as G[]).forEach((R, i) => { if (i <= cap) for (const id of [...R.spirits, R.boss]) if (SP[id] && !pool.includes(id)) pool.push(id); });
  if (!pool.length) return speciesOf(key, W, SP);
  const ranks = Object.keys(W.pick).filter(r => W.pick[r] > 0 && pool.some(id => SP[id].rarity === r));
  const total = ranks.reduce((n, r) => n + W.pick[r], 0);
  let u = (hash(`${key}|rank`) % 100000) / 100000 * total, rank = ranks[ranks.length - 1];
  for (const r of ranks) { if (u < W.pick[r]) { rank = r; break; } u -= W.pick[r]; }
  const lack = (id: string) => { const at = regionOf(id, g); return people.filter(p => p.region >= at && !p.owned.includes(id)).length; };
  const list = pool.filter(id => SP[id].rarity === rank).map(id => ({ id, n: lack(id), h: hash(`${key}|${id}`) }));
  list.sort((a, b) => (b.n - a.n) || (a.h - b.h));
  return list[0].id;
}

/** The slots of the UTC day that holds `ms` (and the days round it), in order. */
function slotsNear(ms: number, g: G): Slot[] {
  const W = g.wildBeast, sec = fightSecOf(g), out: Slot[] = [];
  const start = Math.floor(ms / DAY) * DAY;
  for (const d of [start - DAY, start, start + DAY]) {
    const day = new Date(d).toISOString().slice(0, 10);
    const extra = W.weekend && (W.weekend.days as number[]).includes(new Date(d + W.weekend.utcOffsetH * 3600000 + 12 * 3600000).getUTCDay()) ? (W.weekend.timesUtc as string[]) : []; // (the day of the place's own clock: Sat, Sun)
    for (const t of [...(W.timesUtc as string[]), ...extra]) {
      const min = minutesOf(t);
      if (!Number.isFinite(min)) continue;
      const at = d + min * MIN, key = `${day} ${t}`;
      out.push({ at, endAt: at + sec * 1000, key, species: speciesOf(key, W, g.spirits.species) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The slot whose fight holds `now` (at ≤ now < endAt), or null. */
export function slotNow(now: number, g: G): Slot | null {
  return slotsNear(now, g).find(s => s.at <= now && now < s.endAt) || null;
}
/** The slot on now, else the next one to come. */
export function nextSlot(now: number, g: G): Slot | null {
  return slotsNear(now, g).find(s => now < s.endAt) || null;
}

/** What the quest line says now: 'soon' (within announceMin before), 'on' (its hour has come), or null (nothing to say). */
export function phaseOf(now: number, slot: Slot | null, W: G): 'soon' | 'on' | null {
  if (!slot) return null;
  if (now >= slot.at && now < slot.endAt) return 'on';
  if (now < slot.at && slot.at - now <= W.announceMin * MIN) return 'soon';
  return null;
}

/** 'm:ss' of a span in ms (never negative). */
export function clockOf(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** How many of the zoo's duel bots fight beside `people` people (wildBeast.helpers): up to fill on that side, at most max. */
export const helpersFor = (people: number, H: G): number => Math.max(0, Math.min(H.max, H.fill - Math.max(0, people)));

/* ── The fight ─────────────────────────────────────────── */

/** Who it counts as for its size: people who have pressed, and each helping bot as hpShare of one (capped). */
export const crowdOf = (people: number, helpers: number, W: G): number => Math.min(W.fight.hpMaxPlayers, Math.max(0, people) + helpers * W.helpers.hpShare);
/** Its health for so many beasts in the room's teams (a bot's beast counts hpShare of one): more beasts, more health (never weaker for a crowd). */
export const hpOf = (units: number, W: G): number => Math.round(W.fight.hpBase + W.fight.hpPerBeast * Math.max(0, units));

/** How many times its own model's size the beast stands for a crowd: wildBeast.size (+ grow a person, 20 at most), under maxLen m long. */
export function sizeOf(species: string, crowd: number, W: G, g: G): number {
  const sp = g.spirits.species[species], len = (sp && sp.len) || 2, up = 1 + W.grow * Math.min(19, Math.max(0, crowd - 1));
  return Math.max(1, Math.min(W.size * up, W.maxLen * up / len));
}
/** Its body's radius (m) on the ground at that size: blows land from its edge. */
export function bodyROf(species: string, size: number, g: G): number {
  const sp = g.spirits.species[species], len = (sp && sp.len) || 2;
  return Math.max(1.2, len * size * 0.42);
}

/** The element (Ngũ Hành) a Linh Thú is of. */
export const elementOf = (id: string, g: G): string | null => (g.creatures[id] && g.creatures[id].element) || (g.spirits.species[id] && g.spirits.species[id].element) || null;
/** The element that beats `el` (spirits.elements[x].beats === el). */
export function beaterOf(el: string, g: G): string {
  const E = g.spirits.elements;
  return Object.keys(E).find(k => E[k].beats === el) || el;
}
/** The weak element of the beast in phase `ph`: phase 0 the one that beats its own, each later phase the one that beats the last. */
export function weakOf(species: string, ph: number, g: G): string {
  let el = beaterOf(elementOf(species, g) || 'tho', g);
  for (let i = 0; i < ph; i++) el = beaterOf(el, g);
  return el;
}

/** The phase (wildBeast.fight.phases index) of a health share 0..1. */
export function phaseAt(frac: number, F: G): number {
  let ph = 0;
  F.phases.forEach((p: G, i: number) => { if (frac <= p.at) ph = i; });
  return ph;
}

/** How hard one hits for their level (1..100): a newcomer ~70% of a veteran. */
export const powerOf = (level: number, F: G): number => 1 - F.skill.levelBoost + F.skill.levelBoost * Math.sqrt(Math.min(100, Math.max(1, level || 1)) / 100);

/** The multiplier of the `n`th skill of a chain (skills of anyone within combo.windowMs of the one before; 1 = a lone skill). */
export const comboMult = (n: number, F: G): number => F.combo.mult[Math.max(0, Math.min(F.combo.mult.length - 1, n - 1))];

export interface Blow { slot?: number; rarity?: string; chain?: number; stun?: boolean; so?: boolean; weak?: boolean; auto?: boolean; power?: number; share?: number }
/** One skill's damage: the base of the beast's rank (the lead a little more), the chain, the ×2 windows (stun / Sơ Hở, never both), the weak element, an auto one weaker. */
export function skillDmg(b: Blow, F: G): { dmg: number; mult: number } {
  const S = F.skill, mult = comboMult(b.chain || 1, F);
  let d = S.base * (S.rarity[b.rarity || 'rare'] || 1) * (b.slot ? 1 : S.lead) * (b.power || 1) * (b.share == null ? 1 : b.share) * mult;
  if (b.stun || b.so) d *= Math.max(b.stun ? F.stun.mult : 1, b.so ? F.so.mult : 1);
  if (b.weak) d *= F.weakMult;
  if (b.auto) d *= F.auto.mult;
  return { dmg: Math.max(1, Math.round(d)), mult };
}

/** One tap's damage (a strike of my mount): the level, a bot's share, the ×2 windows (Sơ Hở / stun, never both). */
export function tapDmg(b: { power?: number; share?: number; stun?: boolean; so?: boolean }, F: G): number {
  let d = F.tap.dmg * (b.power || 1) * (b.share == null ? 1 : b.share);
  if (b.stun || b.so) d *= Math.max(b.stun ? F.stun.mult : 1, b.so ? F.so.mult : 1);
  return Math.max(1, Math.round(d));
}
/** The team slot whose skill is next (the lead first, then the others round and round: all of them get their moment). */
export const slotOf = (rot: number, n: number): number => (n > 0 ? ((rot % n) + n) % n : 0);
/** How many of `n` taps a player may land after `sec` seconds since their last batch: a bucket of at most max(tap.burst, tap.maxPerSec) taps refilled at tap.maxPerSec. */
export function tapAllow(tokens: number, sec: number, n: number, F: G): { n: number; tokens: number } {
  const t = Math.min(Math.max(F.tap.burst, F.tap.maxPerSec) + 0.5, Math.max(0, tokens) + F.tap.maxPerSec * Math.max(0, sec)), k = Math.max(0, Math.min(Math.floor(t), Math.floor(n)));
  return { n: k, tokens: t - k };
}
/** The taps the room must land to win the tug of war: tug.needPerPerson per active person and tug.botShare of it per bot (at least one person's). */
export const tugNeed = (people: number, bots: number, F: G): number => Math.round(F.tug.needPerPerson * Math.max(1, people + bots * F.tug.botShare));
/** The catch ring's sweet spot (a share of the ring's width, the more of the fight was mine the wider): `share` = my share of the damage 0..1. */
export function sweetOf(share: number, C: G): number {
  const k = Math.min(1, Math.max(0, share) / C.ring.fullShare);
  return C.ring.sweetMin + (C.ring.sweetMax - C.ring.sweetMin) * k;
}
/** The ring's result q (0 missed, 1 in the ring, 2 in the middle of the sweet spot) → the catch odds multiplier (a cheat can only ever get the top one). */
export const ringMult = (q: number, C: G): number => C.ring.mult[Math.max(0, Math.min(C.ring.mult.length - 1, Math.floor(Number(q) || 0)))];
/** The ring's size 1 → 0 at `ms` after it began (it shrinks), and the result for a tap then: 2 in the middle third of the sweet spot, 1 inside it, 0 outside. Sweet spot = target radius `at` ± sweet/2. */
export function ringAt(ms: number, C: G): number { return Math.max(0, 1 - ms / (C.ring.sec * 1000)); }
export function ringQ(size: number, sweet: number, at = 0.3): number {
  const d = Math.abs(size - at);
  return d <= sweet * 0.22 ? 2 : d <= sweet * 0.5 ? 1 : 0;
}

/** A telegraphed shape on the ground: a circle, a fan from the beast (`a` its heading, radians, atan2(dz, dx)), a ring round it. */
export interface Shape { k: 'circ' | 'fan' | 'ring'; x: number; z: number; r: number; r0?: number; a?: number; arc?: number }
/** The shape of attack `kind` (wildBeast.fight.attacks) the beast at (bx, bz) of body radius `br` aims at a spot (tx, tz). */
export function shapeOf(kind: string, F: G, bx: number, bz: number, br: number, tx: number, tz: number): Shape {
  const A = F.attacks[kind], a = Math.atan2(tz - bz, tx - bx);
  if (A.shape === 'fan') return { k: 'fan', x: bx, z: bz, r: br + A.r, a, arc: A.arc };
  if (A.shape === 'ring') return { k: 'ring', x: bx, z: bz, r0: br + A.r0, r: br + A.r1 };
  if (A.on === 'target') return { k: 'circ', x: tx, z: tz, r: A.r };
  return { k: 'circ', x: bx, z: bz, r: br + A.r };
}
/** Whether a spot is inside a shape. */
export function inShape(s: Shape, x: number, z: number): boolean {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  if (s.k === 'ring') return d >= (s.r0 || 0) && d <= s.r;
  if (d > s.r) return false;
  if (s.k === 'circ') return true;
  let da = Math.atan2(dz, dx) - (s.a || 0);
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  return Math.abs(da) <= (s.arc || 0) / 2;
}
/** A row at the end: one person's score; who of them is a person (bots never take a tier from people). */
export interface Row { key: unknown; score: number; active: number; human: boolean }
/**
 * Who earned what (pure): of the people, those active ≥ minActiveSec with a score ≥ minShare of the people's average earn 'join';
 * the beast beaten: ≥ the average 'bronze', ≥ twice it 'silver', the first R.topGold 'gold'. Ranks among people only.
 * @returns Map key → { tier, rank }
 */
export function tiersOf(rows: Row[], won: boolean, W: G, R: G): Map<unknown, { tier: string; rank: number }> {
  const S = W.fight.score, people = rows.filter(r => r.human && r.score > 0).sort((a, b) => b.score - a.score);
  const avg = people.length ? people.reduce((n, r) => n + r.score, 0) / people.length : 0, out = new Map();
  people.forEach((r, i) => {
    if (r.active < S.minActiveSec || r.score < S.minShare * avg) return;
    let tier = 'join';
    if (won) tier = i < R.topGold ? 'gold' : r.score >= 2 * avg ? 'silver' : r.score >= avg ? 'bronze' : 'join';
    out.set(r.key, { tier, rank: i + 1 });
  });
  return out;
}

/** The startup check of game-data wildBeast (a list of what is wrong). */
export function checkWild(W: G, g: G): string[] {
  const bad: string[] = [];
  const num = (k: string, v: unknown, lo: number, hi: number) => { if (typeof v !== 'number' || !(v >= lo && v <= hi)) bad.push(`wildBeast.${k}: ${lo}..${hi}`); };
  if (!W) return ['wildBeast: missing'];
  if (typeof W.open !== 'boolean') bad.push('wildBeast.open: true | false');
  const F = W.fight || {};
  if (!Array.isArray(W.timesUtc) || !W.timesUtc.length || W.timesUtc.length > 4 || W.timesUtc.some((t: string) => !Number.isFinite(minutesOf(t)))) bad.push('wildBeast.timesUtc: ["HH:MM", …] (1..4)');
  else if (F.sec) {
    const all = [...W.timesUtc, ...(W.weekend ? W.weekend.timesUtc || [] : [])] as string[];
    const m = all.map(minutesOf).sort((a: number, b: number) => a - b), sec = fightSecOf({ ...g, wildBeast: W });
    for (let i = 1; i < m.length; i++) if ((m[i] - m[i - 1]) * 60 < sec) bad.push(`wildBeast.timesUtc: ${all[i]} comes before the fight of the one before is over`);
  }
  if (W.weekend !== undefined) {
    const K = W.weekend;
    if (!K || !Array.isArray(K.timesUtc) || !K.timesUtc.length || K.timesUtc.length > 2 || K.timesUtc.some((t: string) => !Number.isFinite(minutesOf(t)))) bad.push('wildBeast.weekend.timesUtc: ["HH:MM"] (1..2)');
    if (!K || !Array.isArray(K.days) || !K.days.length || K.days.some((d: number) => !Number.isInteger(d) || d < 0 || d > 6)) bad.push('wildBeast.weekend.days: [0..6, …] (0 = Sunday)');
    if (!K || !Number.isInteger(K.utcOffsetH) || K.utcOffsetH < -12 || K.utcOffsetH > 14) bad.push('wildBeast.weekend.utcOffsetH: -12..14');
  }
  num('announceMin', W.announceMin, 1, 180);
  const ranks = Object.keys((g.spirits && g.spirits.rarities) || {});
  if (!W.pick || !Object.keys(W.pick).length || Object.keys(W.pick).some(r => !ranks.includes(r) || !(W.pick[r] >= 0)) || !Object.values(W.pick).some(v => (v as number) > 0)) bad.push(`wildBeast.pick: { rank: weight } of ${ranks.join(' ')}`);
  num('size', W.size, 1, 6); num('maxLen', W.maxLen, 2, 30); num('grow', W.grow, 0, 0.1);
  const H = W.helpers || {};
  num('helpers.fill', H.fill, 0, 20); num('helpers.max', H.max, 0, 20); num('helpers.hpShare', H.hpShare, 0, 2); num('helpers.dmgShare', H.dmgShare, 0, 2);
  const K = W.catch || {};
  for (const r of ranks) num(`catch.${r}`, K[r], 0, 1);
  num('catch.perDay', K.perDay, 0, 10);
  const Br = W.brawl || {};
  num('brawl.teamMax', Br.teamMax, 1, 8);
  if (!Array.isArray(Br.botTeam) || Br.botTeam.length !== 2 || !(Br.botTeam[0] >= 1 && Br.botTeam[1] >= Br.botTeam[0] && Br.botTeam[1] <= Br.teamMax)) bad.push('wildBeast.brawl.botTeam: [min, max] of 1..teamMax');
  if (!Array.isArray(K.rankBonus) || K.rankBonus.some((v: number) => !(v >= 0 && v <= 1))) bad.push('wildBeast.catch.rankBonus: [0..1, …]');
  num('fight.sec', F.sec, 30, 600); num('fight.enterSec', F.enterSec, 0, 20); num('fight.endSec', F.endSec, 0, 10); num('fight.windSec', F.windSec, 0.3, 4);
  num('fight.hpBase', F.hpBase, 1, 1e7); num('fight.hpPerBeast', F.hpPerBeast, 0, 1e6); num('fight.hpMaxBeasts', F.hpMaxBeasts, 1, 5000); num('fight.hpMaxPlayers', F.hpMaxPlayers, 1, 500);
  num('fight.weakMult', F.weakMult, 1, 5); num('fight.lastHitAt', F.lastHitAt, 0, 0.5);
  const Sk = F.skill || {};
  num('fight.skill.base', Sk.base, 1, 1e4); num('fight.skill.lead', Sk.lead, 1, 5); num('fight.skill.levelBoost', Sk.levelBoost, 0, 1);
  for (const r of ranks) num(`fight.skill.rarity.${r}`, Sk.rarity && Sk.rarity[r], 0.1, 10);
  num('fight.combo.windowMs', F.combo && F.combo.windowMs, 200, 5000);
  if (!F.combo || !Array.isArray(F.combo.mult) || !F.combo.mult.length || F.combo.mult.some((v: number, i: number) => !(v >= 1) || (i && v < F.combo.mult[i - 1]))) bad.push('wildBeast.fight.combo.mult: [1, rising, …]');
  num('fight.auto.afterSec', F.auto && F.auto.afterSec, 1, 60); num('fight.auto.mult', F.auto && F.auto.mult, 0, 1);
  const St = F.stun || {};
  num('fight.stun.sec', St.sec, 1, 20); num('fight.stun.mult', St.mult, 1, 10); num('fight.stun.lastAt', St.lastAt, 0, 0.5); num('fight.stun.lastSec', St.lastSec, 1, 20);
  const T = F.tap || {};
  num('fight.tap.dmg', T.dmg, 1, 1e4); num('fight.tap.maxPerSec', T.maxPerSec, 3, 20); num('fight.tap.burst', T.burst, 1, 20); num('fight.tap.batchMs', T.batchMs, 100, 1000);
  num('fight.tap.energy', T.energy, 4, 100); num('fight.tap.slack', T.slack, 0, 10); num('fight.tap.active', T.active, 0, 5); num('fight.tap.botRate', T.botRate, 0, 10); num('fight.tap.leadMult', T.leadMult, 1, 5);
  const So = F.so || {};
  num('fight.so.sec', So.sec, 0.5, 6); num('fight.so.mult', So.mult, 1, 10); num('fight.so.firstSec', So.firstSec, 1, 60);
  if (!Array.isArray(So.everySec) || !(So.everySec[0] > So.sec && So.everySec[1] >= So.everySec[0])) bad.push('wildBeast.fight.so.everySec: [s, s] longer than so.sec');
  const Tg = F.tug || {};
  num('fight.tug.sec', Tg.sec, 2, 10); num('fight.tug.needPerPerson', Tg.needPerPerson, 1, 200); num('fight.tug.botShare', Tg.botShare, 0, 2); num('fight.tug.botRate', Tg.botRate, 0, 10);
  num('fight.tug.activeSec', Tg.activeSec, 1, 60); num('fight.tug.minTaps', Tg.minTaps, 0, 100); num('fight.tug.rageSecMult', Tg.rageSecMult, 0.3, 1);
  const Bg = F.big || {};
  num('fight.big.firstSec', Bg.firstSec, 1, 120); num('fight.big.rageEveryMult', Bg.rageEveryMult, 0.3, 1);
  if (!Array.isArray(Bg.everySec) || !(Bg.everySec[0] > 0 && Bg.everySec[1] >= Bg.everySec[0])) bad.push('wildBeast.fight.big.everySec: [s, s]');
  const Rg = K.ring || {};
  num('catch.ring.sec', Rg.sec, 1, 6); num('catch.ring.sweetMin', Rg.sweetMin, 0.04, 0.6); num('catch.ring.sweetMax', Rg.sweetMax, Rg.sweetMin || 0.04, 0.8); num('catch.ring.fullShare', Rg.fullShare, 0.05, 1); num('catch.ring.waitSec', Rg.waitSec, 3, 60);
  if (!Array.isArray(Rg.mult) || Rg.mult.length !== 3 || Rg.mult.some((v: number) => !(v >= 0 && v <= 2)) || !(Rg.mult[0] <= Rg.mult[1] && Rg.mult[1] <= Rg.mult[2])) bad.push('wildBeast.catch.ring.mult: [missed, in the ring, in the middle] rising, 0..2');
  const S = F.score || {};
  num('fight.score.minActiveSec', S.minActiveSec, 0, 120); num('fight.score.minShare', S.minShare, 0, 1); num('fight.score.capShare', S.capShare, 0.01, 1); num('fight.score.save', S.save, 0, 50); num('fight.score.perPress', S.perPress, 0, 30);
  const A = F.attacks || {};
  for (const [k, a] of Object.entries(A) as [string, G][]) {
    if (!['circ', 'fan', 'ring'].includes(a.shape)) bad.push(`wildBeast.fight.attacks.${k}.shape: circ | fan | ring`);
    if (a.shape === 'ring' ? !(a.r1 > a.r0 && a.r0 >= 0) : !(a.r > 0)) bad.push(`wildBeast.fight.attacks.${k}: its size`);
    if (a.shape === 'fan' && !(a.arc > 0 && a.arc < 6.3)) bad.push(`wildBeast.fight.attacks.${k}.arc: 0..2π`);
  }
  if (!A.skill) bad.push('wildBeast.fight.attacks.skill: its own skill');
  const P = F.phases || [];
  if (!P.length || P[0].at !== 1) bad.push('wildBeast.fight.phases: the first at 1');
  P.forEach((p: G, i: number) => {
    if (i && !(p.at < P[i - 1].at && p.at > 0)) bad.push(`wildBeast.fight.phases[${i}].at: falling, > 0`);
    if (!Array.isArray(p.attacks) || !p.attacks.length || p.attacks.some((k: string) => !A[k])) bad.push(`wildBeast.fight.phases[${i}].attacks: of fight.attacks`);
    if (!Array.isArray(p.every) || !(p.every[0] > 0 && p.every[1] >= p.every[0])) bad.push(`wildBeast.fight.phases[${i}].every: [s, s]`);
  });
  return bad;
}
