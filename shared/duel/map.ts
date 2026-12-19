/**
 * Đấu Linh Thú, the hunting map (game-data `duelMap`, docs/nana/luat-choi.md "Bản đồ săn"): a path of regions, each a
 * chain of homes and a boss. What both sides need: the nodes (whose beast each shows, the two things that earn its 2nd and
 * 3rd star), the stars of a match, where a player is, the chests, and the combos whose beasts a player owns all of (Sổ Bộ).
 * The homes' decks: server/src/duel/map.js. Pure.
 */
import { beastCard, rarityOf, type GameData } from './cards.ts';
import { partOf, sizeOf } from './combos.ts';

export interface MapNode { id: string; n: number; region: number; i: number; boss: boolean; target: string; goals: string[] }
/** A node's progress: m = marks (bit 0 won, bit 1 its first goal, bit 2 its second), row = matches lost there in a row. */
export interface NodeMarks { m: number; row: number }
/** What a match says, for the goals. */
export interface MapResult { won: boolean; turn: number; lost: number; called: string[]; trapped: number; carried: string[] }

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The goals there are: does a match won meet it? (numbers: duelMap.goals) */
export const GOALS: Record<string, (r: MapResult, g: any, node: MapNode) => boolean> = {
  fast: (r, g) => r.turn <= g.turns, // won by that turn
  clean: (r, g) => r.lost <= g.most, // no more of one's beasts carried off
  combo: r => r.called.length > 0, // a combo fired
  trap: (r, g) => r.trapped >= g.n, // so many hunters in one's traps
  catch: (r, _g, node) => r.carried.includes(node.target), // the home's own beast among those carried
};

/** The wild beasts of some zones (the zoo's species by zone, the wild ones by their zones), the rarest first. */
function wildOf(data: GameData, zones: string[]): string[] {
  const rank = data.duel.card.rank as Record<string, number>, out: string[] = [];
  for (const id of Object.keys(data.creatures)) {
    if (id[0] === '_' || data.spirits.species[id] || !beastCard(data, id)) continue;
    const z = (data.species && data.species[id] && [data.species[id].zone]) || (data.wildlife && data.wildlife.species[id] && data.wildlife.species[id].zones) || [];
    if (z.some((x: string) => zones.includes(x))) out.push(id);
  }
  return out.sort((a, b) => rank[rarityOf(data, b)] - rank[rarityOf(data, a)] || (a < b ? -1 : 1));
}
/** Every beast a region's homes hold: its Linh Thú, its boss, its wild beasts. */
export function regionPool(data: GameData, region: number): string[] {
  const R = (data as any).duelMap.regions[region];
  return [...new Set([...R.spirits, R.boss, ...wildOf(data, R.zones)])];
}

/** The regions (ids, in the path's order) whose homes hold this beast: where it is hunted on the map (none: only the free hunts meet it). */
export function regionsOf(data: GameData, id: string): string[] {
  const R = (data as any).duelMap.regions as { id: string }[];
  return R.filter((_r, i) => regionPool(data, i).includes(id)).map(r => r.id);
}

let made: { of: unknown; nodes: MapNode[] } | null = null;
/** The nodes of the whole path, in order. */
export function mapNodes(data: GameData): MapNode[] {
  const M = (data as any).duelMap;
  if (made && made.of === M) return made.nodes;
  const nodes: MapNode[] = [], order: string[] = M.order, pairs: string[][] = [];
  order.forEach((a, i) => order.slice(i + 1).forEach(b => pairs.push([a, b]))); // (every two of them, in turn)
  M.regions.forEach((R: any, region: number) => {
    const used = new Set<string>(), wild = wildOf(data, R.zones).filter(id => !M.regions.some((x: any) => x.boss === id));
    const targets = [...R.spirits, ...wild].filter(id => !used.has(id) && used.add(id)).slice(0, M.homes);
    for (let i = 0; i <= M.homes; i++) {
      const n = nodes.length, boss = i === M.homes;
      const goals = boss ? M.bossGoals.slice(0, 2) : pairs[(n * 3) % pairs.length];
      nodes.push({ id: `${R.id}.${i + 1}`, n, region, i, boss, target: boss ? R.boss : targets[i % targets.length], goals });
    }
  });
  made = { of: M, nodes };
  return nodes;
}
export const nodeOf = (data: GameData, id: unknown): MapNode | null => (typeof id === 'string' ? mapNodes(data).find(x => x.id === id) || null : null);

/** The numbers of a goal at a node: duelMap.goals, but the first `duelMap.easy.homes` homes of every region (no boss) use the gentler `duelMap.easy.goals`. */
export function goalNums(data: GameData, node: MapNode, goal: string): any {
  const M = (data as any).duelMap, E = M.easy;
  return E && !node.boss && node.i < E.homes && E.goals && E.goals[goal] ? { ...(M.goals[goal] || {}), ...E.goals[goal] } : M.goals[goal] || {};
}
/** Which of the node's two goals this match met: [first, second] (false when the match was not won). */
export function goalsMet(data: GameData, node: MapNode, r: MapResult): boolean[] {
  return node.goals.map(g => r.won && !!GOALS[g] && GOALS[g](r, goalNums(data, node, g), node));
}
/** The marks a match adds to a node (won: bit 0; each goal met: its bit). */
export function marksOf(data: GameData, node: MapNode, r: MapResult): number {
  if (!r.won) return 0;
  return goalsMet(data, node, r).reduce((m, ok, k) => (ok ? m | (2 << k) : m), 1);
}
export const starCount = (m: number): number => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);

/** Where a player stands on the path: the first node not won (null: all of it is), how far into its region, and the nearest chest of that region not yet opened (`left`: stars it still wants; 0 = ready to open). */
export function mapNext(data: GameData, marks: Record<string, NodeMarks>, got: string[] = []) {
  const nodes = mapNodes(data), at = nodes.find(x => !((marks[x.id] && marks[x.id].m) & 1)) || null;
  if (!at) return null;
  const inRegion = nodes.filter(x => x.region === at.region), c = chestsOf(data, marks, got, at.region), chest = c.chests.find((x: { got: boolean }) => !x.got);
  return { node: at.id, target: at.target, region: at.region, done: at.i, of: inRegion.length, boss: inRegion[inRegion.length - 1].target, chest: chest ? { left: Math.max(0, chest.need - c.stars), k: chest.k } : null };
}
/** May this node be played: the first one, or the one before it is won. */
/** The help a player who lost `row` matches in a row at a node gets (duelMap.rescue.help; shared/duel/help.ts), or null. */
export function mapHelp(data: GameData, row: number): { side: 0; n: number; up: number; wiser: boolean; stars: number } | null {
  const H = (data as any).duelMap.rescue.help;
  return row >= H.from ? { side: 0, n: row, up: Math.min(H.most, Math.round((row - H.from + 1) * H.up * 100) / 100), wiser: false, stars: 0 } : null;
}
/** The matches lost in a row a home is played as if (a region's first homes: duelMap.rescue.opening), on top of the real ones. */
export const openRows = (data: GameData, node: MapNode): number => (node.boss ? 0 : ((data as any).duelMap.rescue.opening || [])[node.i] || 0);
export function playable(data: GameData, marks: Record<string, NodeMarks>, node: MapNode): boolean {
  const before = mapNodes(data)[node.n - 1];
  return !before || !!((marks[before.id] && marks[before.id].m) & 1);
}

/** A region's stars and its chests: [{ k, need, open (enough stars), got (claimed) }]. */
export function chestsOf(data: GameData, marks: Record<string, NodeMarks>, got: string[], region: number) {
  const M = (data as any).duelMap, nodes = mapNodes(data).filter(x => x.region === region);
  const stars = nodes.reduce((s, x) => s + starCount((marks[x.id] && marks[x.id].m) || 0), 0);
  return { stars, of: nodes.length * 3, chests: M.chests.map((per: number, k: number) => ({ id: `${M.regions[region].id}#${k + 1}`, k, need: per * nodes.length, open: stars >= per * nodes.length, got: got.includes(`${M.regions[region].id}#${k + 1}`) })) };
}

/**
 * The combos whose beasts can all be owned (pair, group, trick: an element or a ring is anybody's): of these, how many of
 * the beasts the player owns (`have` ids), and which ones would complete it (`missing`: any one of them, for a group).
 * @returns [{ id, need, have, missing }]
 */
export function combosOwned(data: GameData, have: string[], tricks: string[]) {
  const D = data.duel, out: { id: string; need: number; got: number; missing: string[] }[] = [];
  if (!D.comboRules.on) return out;
  const mine = have.map(id => ({ id, el: (beastCard(data, id) || { el: '' }).el }));
  for (const [id, c] of Object.entries(D.combos)) {
    if (c.kind === 'element' || c.kind === 'ring' || (c.kind === 'trick' && !tricks.includes(c.trick || ''))) continue;
    const need = sizeOf(c), got = partOf(c, mine).length;
    let missing: string[] = [];
    if (c.kind === 'pair') missing = (c.of as string[][]).filter(list => !list.some(x => have.includes(x))).flat();
    else missing = (c.of as string[]).filter(x => !have.includes(x));
    out.push({ id, need, got: Math.min(got, need), missing: got >= need ? [] : missing.filter(x => own(data.creatures, x)) });
  }
  return out;
}

/** The startup check of game-data duelMap. */
export function checkMap(data: GameData): string[] {
  const M = (data as any).duelMap, bad: string[] = [];
  if (!M) return ['duelMap: missing'];
  const n = (path: string, v: unknown, lo: number, hi: number) => { if (!(typeof v === 'number' && v >= lo && v <= hi)) bad.push(`duelMap.${path}: ${lo}..${hi}`); };
  n('homes', M.homes, 1, 20);
  for (const k of ['boss', 'climb']) n(`strength.${k}`, M.strength && M.strength[k], 0, 0.5);
  for (const k of ['home', 'boss']) n(`wits.${k}`, M.wits && M.wits[k], -1, 1);
  n('rescue.step', M.rescue && M.rescue.step, 0, 1);
  const H = (M.rescue && M.rescue.help) || {};
  n('rescue.help.from', H.from, 1, 20); n('rescue.help.up', H.up, 0, 1); n('rescue.help.most', H.most, 0, 2);
  n('tricksFrom', M.tricksFrom, 0, 100);
  if (M.easy) {
    n('easy.homes', M.easy.homes, 0, M.homes);
    for (const k of Object.keys((M.easy.goals) || {})) if (!M.goals[k]) bad.push(`duelMap.easy.goals.${k}: not a goal of duelMap.goals`);
    n('easy.goals.fast.turns', M.easy.goals && M.easy.goals.fast && M.easy.goals.fast.turns, 1, 50);
    n('easy.goals.clean.most', M.easy.goals && M.easy.goals.clean && M.easy.goals.clean.most, 0, 10);
    n('easy.goals.trap.n', M.easy.goals && M.easy.goals.trap && M.easy.goals.trap.n, 1, 10);
  }
  if (M.rescue && M.rescue.opening !== undefined && !(Array.isArray(M.rescue.opening) && M.rescue.opening.every((v: number) => Number.isInteger(v) && v >= 0 && v <= 10))) bad.push('duelMap.rescue.opening: [whole rows ≥ 0, ...] the first homes of a region play as if lost that many more times');
  n('hints', M.hints, 0, 5);
  if (!Array.isArray(M.order) || M.order.length < 2 || M.order.some((g: string) => !GOALS[g] || !M.goals[g])) bad.push(`duelMap.order: goals of ${Object.keys(GOALS).join(' | ')}, each in duelMap.goals`);
  if (!Array.isArray(M.bossGoals) || M.bossGoals.length !== 2 || M.bossGoals.some((g: string) => !GOALS[g] || !M.goals[g])) bad.push('duelMap.bossGoals: two goals');
  n('goals.fast.turns', M.goals && M.goals.fast && M.goals.fast.turns, 1, 50);
  n('goals.clean.most', M.goals && M.goals.clean && M.goals.clean.most, 0, 10);
  n('goals.trap.n', M.goals && M.goals.trap && M.goals.trap.n, 1, 10);
  if (!Array.isArray(M.chests) || !M.chests.every((v: number, i: number) => v > 0 && v <= 3 && (!i || v > M.chests[i - 1]))) bad.push('duelMap.chests: rising stars a node, 3 at most');
  const spot = (s: unknown) => Array.isArray(s) && s.length === 2 && s.every(v => typeof v === 'number' && v >= 0 && v <= 100);
  const spots = (where: string, P: any) => {
    if (!P) return;
    if (!Array.isArray(P.spots) || P.spots.length !== M.homes + 1 || !P.spots.every(spot)) bad.push(`duelMap.${where}.spots: ${M.homes + 1} [x, y]`);
    if (!Array.isArray(P.chestAt) || P.chestAt.length !== (M.chests || []).length || !P.chestAt.every(spot)) bad.push(`duelMap.${where}.chestAt: a [x, y] a chest`);
  };
  spots('path', M.path || {});
  const seen = new Set<string>();
  (M.regions || []).forEach((R: any, i: number) => {
    const at = `regions[${i}]`;
    if (!R.id || seen.has(R.id)) bad.push(`duelMap.${at}.id: one of its own`);
    seen.add(R.id);
    if (!data.spirits.species[R.boss]) bad.push(`duelMap.${at}.boss: a Linh Thú`);
    n(`${at}.power`, R.power, 4, 8);
    for (const id of R.spirits || []) if (!data.spirits.species[id] || !beastCard(data, id)) bad.push(`duelMap.${at}.spirits: ${id} is no Linh Thú`);
    if (!Array.isArray(R.zones) || !R.zones.length || wildOf(data, R.zones).length < data.duel.deck.beasts) bad.push(`duelMap.${at}.zones: zones with ${data.duel.deck.beasts} wild beasts or more`);
    if (typeof R.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(R.tint)) bad.push(`duelMap.${at}.tint: #rrggbb`);
    if (R.spots || R.chestAt) spots(at, R);
  });
  if (!(M.regions || []).length) bad.push('duelMap.regions: one or more');
  return bad;
}
