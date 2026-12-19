/** Đấu Linh Thú: the shapes the duel engine, the machine players, the server and the screen share. */
export type Side = 0 | 1;

/**
 * One declarative effect of a trick or a combo (game-data duel.tricks.<id>.do, duel.combos.<id>.fx): what happens and how
 * much. `who` (a combo's): the beasts it works on: all of mine, the ones that made it (`set`), the first of those, the foe's
 * (all, the strongest, any one). `turn`: gone when the turn ends; `hp` / `atk` (grow): the share it gains for the match.
 */
export interface Effect {
  op: 'stop' | 'tire' | 'hurt' | 'guard' | 'heal' | 'boost' | 'peek' | 'egg' | 'draw' | 'hunts' | 'safe' | 'save' | 'reveal' | 'steal' | 'grow' | 'shield' | 'reflect' | 'recall';
  who?: 'own' | 'set' | 'first' | 'foes' | 'foeBest' | 'foeAny'; hp?: number; atk?: number; turns?: number; share?: number; mult?: number; n?: number; turn?: boolean; /** (save) nothing to bring back: nothing happens (else the next beast caught comes back) */ only?: boolean;
}
/**
 * Cards that belong together fire something big (combos.ts). By `kind`, what makes it: element (`need` of the element `of`) |
 * group (`need` of the beasts `of`) | pair (one of each list of `of`) | trick (a bait used on / with one of the beasts `of` face up; a trap lying by it: the trap is spent) |
 * ring (`need` beasts left to right in the order of the elements `of`). `pic`: the pictures of its icon; `show`: its film.
 */
export interface Combo { kind: 'element' | 'group' | 'pair' | 'trick' | 'ring'; of: string | string[] | string[][]; need?: number; trick?: string; pic: string[]; show: { style: string }; fx: Effect[] }
/** `target` (a bait's): a beast of mine | a face-down card of the foe's | a face-up beast of the foe's | the foe itself. */
export interface Trick { kind: 'trap' | 'bait'; eggs: number; target?: 'own' | 'foeDown' | 'foeUp' | 'foe'; do: Effect[] }
/** How a trick is earned: so many (`need`) of what an account counts (homes.ts EARNS). */
export interface Earn { count: string; need: number }
/** `sets`: how much it thinks of the combos (0 = not at all); `lazy`: how often it does not feel like hunting; `dare`: how often a face-down card is too tempting. */
export interface Machine { blunder: number; bluff: number; nerve: number; sets: number; lazy: number; dare: number; /** a way of playing the same skill: aggro (hunts, lays face up) | guard (keeps beasts face down to defend, keeps traps) */ style?: 'aggro' | 'guard'; /** how much it likes laying a beast face down (an ambush, a blocker) while fewer than `holds` lie so */ hide?: number; holds?: number; /** how much a foe beast that would beat it makes it want to lie face down */ fear?: number; /** the chance it turns a beast face up for nothing (a combo may still) */ flip?: number; /** how much it likes laying traps */ traps?: number }
export type DeckBeast = string | { id: string; stars?: number };
export interface DeckList { beasts: DeckBeast[]; tricks: string[] }

/** game-data `duel`. */
export interface DuelData {
  turns: number; turnSeconds: number; keepSeconds: number; pendingHours: number; revealTurns: number; hand: number; handMax: number; slots: number; carry: number;
  deck: { beasts: number; tricks: number; /** how many decks a player keeps */ tabs: number; /** most beasts of one element in a deck */ perElement: number };
  eggs: { perTurn: number; perBeast: number; layMax: number; hold: number; lost: number; second: number };
  /** `bare`: a hunt at a foe with no card on the board: 'steal' = a raid, a beast of its hand (else the top beast of its deck) is carried off; 'eggs' = only `empty` eggs. `empty`: the eggs taken when there is no beast to steal (or 'eggs') */
  hunt: { perTurn: number; rest: number; wait: number; empty: number; bare: 'steal' | 'eggs'; /** a bare board may be raided from this turn on (a slow, costly hand is not punished at once) */ bareFrom: number };
  fight: { counter: number; /** the ambusher's first blow x this (1 = as any) */ ambushBlow: number; /** a face-down card is an ambush only if it was laid this many turns ago */ ambushAge: number; skillEvery: number; skillPower: number; maxBlows: number };
  /** the opening hand holds at least so many beasts */ handBeasts: number;
  /** by act (0 Dạo đầu, 1 Giao tranh, 2 Giờ Định Đoạt): most captures a side makes in one turn (all sources), most extra captures one chain makes, what the blast multiplier gains */
  acts: { carryMax: number[]; chainExtra: number[]; multPlus: number[] };
  /** the blast multiplier of a chain: `start`, `step` more for each source (a combo fired, a Thần Thú called, a drum on the hunter), at most `max` */
  chain: { start: number; step: number; max: number; /** a surplus hits a card only if it is at least minFlat and minShare of that card's health */ minFlat: number; minShare: number };
  /** a tied match: each side plays `turns` more, `eggs` more each turn */
  overtime: { turns: number; eggs: number };
  /** rush hatch: `eggs` eggs for one card, `perTurn` times a turn */
  hatch: { eggs: number; perTurn: number };
  /** the hunt preview calls a result close when the health left is under this share */
  preview: { close: number };
  /** A Linh Thú's skill blow does one small thing: `kinds` (a list of effects each), `of` (Linh Thú id → kind). */
  perks: { /** at most so many skills do their small thing for one side in a match */ most: number; kinds: Record<string, { do: Effect[] }>; of: Record<string, string> };
  /** skill grades by won rank hunts (progress.ts): only up; the last one gains a star every `star` wins. `insure.wins`: wins with no new Linh Thú after which the next win surely brings one (0: off) */
  grades: { list: { id: string; wins: number }[]; star: number };
  insure: { wins: number };
  /** first-time wow moments, the beast carried home (signing), the end screen's replay (progress.ts, client duel/wow.js carry.js replay.js) */
  wow: { list: string[]; ms: Record<string, number>; skipAfter: number };
  signing: { beats: number; beatMs: number; open: number; shoulder: { x: number; y: number; size: number }; scale: number[]; chordAt: number; chord: number[]; runMs: number; coins: number; coinMs: number };
  replay: { behind: number; showdown: boolean; rush: number; slow: number; ms: number; wordMs: number };
  /** A fed Linh Thú knocked out stays at `hp` (once) */
  grit: { hp: number };
  /** (cards.ts beastCard) */
  card: {
    hp: number; atk: number; mid: { hp: number; atk: number }; own: number; build: number; starShare: number;
    power: Record<string, number>; role: Record<string, number>; /** worth = hp x atk^atkWorth (measured: bots, scripts/duel-sim.js worth) */ atkWorth: number; /** what an element's beasts are scaled by (both numbers), so no element is stronger as a whole */ element: Record<string, number>; eggs: Record<string, number>; limits: { hp: [number, number]; atk: [number, number] }; rank: Record<string, number>;
  };
  tricks: Record<string, Trick>;
  /** in the order they are looked for */
  combos: Record<string, Combo>;
  /**
   * on: are there any; big / small: how many a side may fire in a match; charge: a big one waits for its side's next turn and
   * is called by hand (false: it fires at once); breaks: how many of its beasts gone break a charge; films: the screen's.
   */
  comboRules: { on: boolean; big: number; small: number; charge: boolean; breaks: number; films: { bigPerTurn: number; again: 'short' | 'whole' } };
  decks: Record<string, DeckList>;
  machines: Record<string, Machine>;
  watch: { machine: string };
  stickers: Stickers;
  show: Record<string, number>;
  /** copies of a beast for ★2, ★3…: each on top of the ones before */
  stars: number[];
  /** what everybody has; `tricks`: the automatic deck's, `open`: the ones anybody may put in a deck, `earn`: the others, how each is earned */
  mine: { beasts: string[]; tricks: string[]; open: string[]; earn: Record<string, Earn>; gift: string };
  /** the scores of the tricks' shows (act.js), by trick */
  trickActs: Record<string, unknown>;
  lesson: Lesson;
  homes: { pool: number; list: Record<string, MachineHome> };
  back: { yard: number; roam: { nearChance: number; nearMax: number; seconds: [number, number]; nightAt: number }; hurtSeconds: number; hensSeconds: number; speed: number };
}
/** The taunts of a match (server duel/stickers.js, client game/duel/stickers.js). `moments`: when the machine throws one, how likely, which. */
/** `calm`: shown with less motion too; `lock`: only to those who have it. */
export interface Stickers {
  start: string[]; more: string[]; cooldown: number; show: { fly: number; stay: number; fan: number };
  machine: { often: number; gap: number; idle: number; reply: [number, number]; moments: Record<string, { chance: number; of: string[] }>; tempers: Record<string, { often: number; likes: string[] }> };
}
/** The first match of a player (lesson.ts). `rules`: what differs from `duel`, one level deep. */
export interface Lesson { home: string; seed: number; rules: Record<string, unknown>; mine: DeckList; foe: DeckList; machine: Script; linh?: { slot: number; eggs: number; hp: number; perk: string }; table: LessonTable }
/** The lesson's made table (server/src/duel/scenes.js lesson). */
export interface LessonTable { turn: number; eggs: number; foeEggs: number; fallback: string; hunter: { hp: number; atk: number }; mate: { hp: number; atk: number }; ambush: { hp: number; atk: number; age: number }; hand: string[]; foeHand: { id: string; hp: number; atk: number }[] }
/** A machine that does as it is told: it hunts a card of that kind when there is one, keeps so many animals on its board, ends its turn. */
export interface Script { keep: number; hunts: 'trap' }
/** A home of the first hunts, nobody's. `beasts`: at least a deck's worth, some of them are drawn. */
export interface MachineHome extends DeckList { character: string }

/** A card. `fx` = the creature's own skill as the skill-effect library draws it (recipe, tier). */
export interface Card {
  uid: number; kind: 'beast' | 'trick'; id: string; eggs: number;
  hp?: number; atk?: number; stars?: number; el?: string; rarity?: string; way?: string; fx?: { recipe: string; tier: number };
  /** stronger than its own for this match (help.ts) */ helped?: boolean; /** how much more (0.2 = +20%): the help's `up`, for the card view */ helpUp?: number;
}
/** A card on the board. `rest`: own turns it lays no egg; `dazed`: own turns it may not hunt; `since`: the turn it came. */
export interface Unit extends Card { up: boolean; hpNow: number; rest: number; dazed: number; since: number; boost: number; seen: boolean; /** the boost goes with the turn */ brief?: boolean; /** blows it will swallow */ shield?: number; /** it has found its last strength once */ gritted?: boolean; /** what boosted it (a trick's or a combo's id) */ boostBy?: string; /** its skill has done its small thing this match */ perked?: boolean; /** what made it dizzy (a trick's or a combo's id) */ stun?: string }
/** What a side sees of a card it may not know. */
export interface Hidden { uid: number; hid: true; up?: false; shield?: number }

/**
 * `called`: its combos already fired; `charge`: the big one it holds (the beasts of it, by uid; `ready`: it may be called);
 * `fresh`: a beast of its turned face up since pairs were last looked for; `safe`: turns of the foe in which none may hunt it; `spare`: beasts of its that come back when they are caught.
 */
export interface Player { deck: Card[]; hand: Card[]; slots: (Unit | null)[]; eggs: number; carried: Card[]; called: string[]; charge: Charge | null; fresh: boolean; safe: number; /** what gave it (a combo's id) */ safeBy: string; spare: number; /** beasts laid in the whole match (the last tie-break) */ placed: number; /** its Linh Thú skills that did their small thing */ perks: number; /** turn eggs thrown away at the hold limit (a measure, no rule) */ waste: number }
export interface Charge { id: string; uids: number[]; ready: boolean }
export interface State {
  rnd: number; half: number; turn: number; side: Side; hunts: number; over: boolean; winner: Side | null;
  /** the side that moved first in the match */ start: Side; /** a big set called this turn (a swing moment) */ summoned: Side | null; /** turns of overtime added to each side (duel.overtime) */ extra: number; /** the act the match is in (1 Dạo đầu, 2 Giao tranh, 3 Giờ Định Đoạt) */ act: number; /** captures made by each side in this turn (the per-turn cap) */ gained: [number, number]; /** hatches this turn */ hatched: number; /** a combo fired in this turn (the blast multiplier) */ fired: boolean; /** the multiplier last announced this turn */ mult: number;
  rules: { counters: Record<string, string> }; data: DuelData; players: [Player, Player];
  /** the server's: does this side's card, knocked out, get up at 1 HP (it has a meal to spend)? Not part of the rules, never saved. */
  mercy?: (side: Side, card: Card) => boolean;
}

export type Action =
  | { do: 'play'; uid: number; slot: number; up: boolean }
  | { do: 'use'; uid: number; side: Side; slot: number } // slot -1: no card, the foe itself
  | { do: 'turnup'; slot: number }
  | { do: 'call'; combo: string }
  | { do: 'hunt'; from: number; to: number } // to -1: the foe's board is bare: a raid (hunt.bare)
  | { do: 'hatch' } // rush hatch: duel.hatch.eggs eggs for one card
  | { do: 'end' };

/** One blow of a fight: `by` 0 = the hunter, 1 = the hunted. `over`: on the blow that knocks out, the damage beyond the health that was left. */
export interface Blow { by: 0 | 1; dmg: number; hp: number; skill: boolean; counter: boolean; over?: number; /** swallowed whole */ shield?: boolean }
/** Everything that happens, in order. `secret`: only that side may see `card`; `only`: only that side hears of it. */
export interface Event { e: string; side: Side | null; secret?: Side; card?: Card | Unit | Hidden; [key: string]: unknown }
