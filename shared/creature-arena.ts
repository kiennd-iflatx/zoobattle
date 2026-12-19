/**
 * The arena's view of a creature card (game-data `creatures.<id>`, shared/creature-card): the old arena
 * card shape that shared/arena-card, brawl.js, bot.js, the client and the balance script read as
 * `arena.species.<id>`. game-data.js / .ts build `arena.species` with arenaCardsOf at load, so the
 * arena keeps one source: the creature card (role, base, kit.passive) + its `arena` block (attack, r,
 * body, w, arc, blurb, scale, skill). base.atk is the arena's dmg; w and arc are the arena's own.
 * A block's `skill` is either the skill itself or the id of one in the shared table `skills` (the Kho Chiêu's
 * `skills.arenaSkills`: the Linh Thú's element skills, one per element, in the arena card's form). An id the
 * table does not have stays a string (the startup check refuses it).
 *
 * Pure, no imports (game-data imports it while it is being built). The one source: creature-arena.js only re-exports it for require.
 */

type Obj = Record<string, unknown>;
interface CardIn {
  role: string;
  base: { hp: number; atk: number; arm: number; spd: number; agi: number; mass: number; rng: number; cd: number };
  kit?: { passive?: unknown[] };
  arena?: { attack: string; r: number; body: Obj; w: number; arc: number; blurb?: string; scale?: number; skill: Obj | string };
}

/** A block's skill: the object itself, or the one the table holds under that id (the same object, shared). */
function skillOf(sk: Obj | string, skills: Record<string, Obj> | null): Obj | string {
  if (typeof sk !== 'string') return sk;
  const def = skills && skills[sk];
  return def || sk; // the table's own object (its `id` is its key): a language overlay on it reaches every card
}

/** The arena card of one creature card, or null when the creature has no arena block. */
export function arenaCardOf(c: CardIn | null | undefined, skills: Record<string, Obj> | null = null): Obj | null {
  const A = c && c.arena;
  if (!c || !A) return null;
  const b = c.base;
  const out: Obj = {
    role: c.role, attack: A.attack,
    stats: { hp: b.hp, arm: b.arm, dmg: b.atk, cd: b.cd, w: A.w, rng: b.rng, arc: A.arc, spd: b.spd, agi: b.agi, mass: b.mass },
    r: A.r, body: A.body,
  };
  if (A.blurb !== undefined) out.blurb = A.blurb;
  if (A.scale !== undefined) out.scale = A.scale;
  out.skill = skillOf(A.skill, skills);
  out.passives = (c.kit && c.kit.passive) || [];
  return out;
}

/** arena.species: every creature card with an arena block, in the cards' order (`_` keys are notes). */
export function arenaCardsOf(creatures: Record<string, unknown> | null | undefined, skills: Record<string, Obj> | null = null): Record<string, Obj> {
  const out: Record<string, Obj> = {};
  for (const [id, c] of Object.entries(creatures || {})) {
    if (id[0] === '_') continue;
    const a = arenaCardOf(c as CardIn, skills);
    if (a) out[id] = a;
  }
  return out;
}
