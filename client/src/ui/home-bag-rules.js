/**
 * Pure rules of the home bag panel (ui/bag.js): which kind an item is, how the bag is grouped and which home animals
 * like an item. Everything comes from game-data (homestead.crops, homestead.animals, species), nothing is typed here.
 */

const PER_ROW = 6;

/** crop piece kind (homestead.crops key) → the bag kind it makes */
const KIND_OF_PIECE = { veg_bed: 'veg', field: 'grain', tree: 'fruit' };

/** 'veg' | 'grain' | 'fruit' | 'other': the yard piece that grows the item, or the one its mill product comes from. */
export function kindOf(item, crops) {
  const grown = piece => Object.entries(crops).find(([k, v]) => KIND_OF_PIECE[k] && v.items && Object.values(v.items).includes(piece));
  let hit = grown(item);
  if (!hit && crops.mill) { const from = Object.keys(crops.mill).find(k => crops.mill[k] === item); if (from) hit = grown(from); }
  return hit ? KIND_OF_PIECE[hit[0]] : 'other';
}

/**
 * [[item, count]] → [{ kind, total, items: [[item, count]] }]: kinds with the most things first, inside a kind the
 * biggest count first (ties keep the order picked).
 */
export function groupBag(entries, crops) {
  const by = new Map();
  for (const [id, n] of entries) {
    const k = kindOf(id, crops);
    if (!by.has(k)) by.set(k, { kind: k, total: 0, items: [] });
    const g = by.get(k);
    g.total += n; g.items.push([id, n]);
  }
  const groups = [...by.values()];
  for (const g of groups) g.items.sort((a, b) => b[1] - a[1]);
  return groups.sort((a, b) => b.total - a.total);
}

/** Kind tabs (words) show whenever the bag holds 2 kinds or more, however few the items (the owner wants the word tabs always). */
export function showKindTabs(kinds) {
  return kinds >= 2;
}

/** Species ids living in the yard (homestead.animals) whose favourite food includes `item`. */
export function likedBy(item, homeAnimals, species) {
  const out = [];
  for (const a of homeAnimals) {
    const s = species[a.species];
    if (s && Array.isArray(s.favorite) && s.favorite.includes(item) && !out.includes(a.species)) out.push(a.species);
  }
  return out;
}
