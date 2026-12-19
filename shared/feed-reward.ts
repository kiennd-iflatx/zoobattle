/**
 * Feed reward (game-data rewards.feedAnimal): the coins and XP one rewarded feed pays, by the food
 * given. A food the species loves (its `favorite` list, or a food every animal loves:
 * `universalFavorite`) pays its row in `byFood`, so dearer food pays more and a food bought on the
 * spot still comes out ahead; any other food, or a food with no row, pays the default { coins, xp }.
 * Only the first rewards.feedAnimal.dailyPerSpecies feeds of a species a day pay (the server counts).
 *
 * Both sides use it: the server pays it (server/src/profile.js feed), the client can show it before
 * the player commits. `data` is the whole game-data object (rewards, items, species).
 */
export interface FeedRow { coins: number; xp: number }
export interface FeedData {
  rewards: { feedAnimal: FeedRow & { byFood?: Record<string, FeedRow> } };
  items: Record<string, { food?: boolean; universalFavorite?: boolean }>;
  species: Record<string, { favorite?: string[] }>;
}

/** Whether `speciesId` loves `itemId` (its own favourite, or a food every animal loves). */
export function isFavoriteFood(data: FeedData, itemId: string, speciesId: string): boolean {
  const item = data.items[itemId];
  if (!item || !item.food) return false;
  if (item.universalFavorite) return true;
  const sp = data.species[speciesId];
  return !!(sp && Array.isArray(sp.favorite) && sp.favorite.includes(itemId));
}

/** What feeding `itemId` to `speciesId` pays. */
export function feedReward(data: FeedData, itemId: string, speciesId: string): FeedRow & { favorite: boolean } {
  const rule = data.rewards.feedAnimal;
  const favorite = isFavoriteFood(data, itemId, speciesId);
  const row = (favorite && rule.byFood && rule.byFood[itemId]) || rule;
  return { coins: row.coins, xp: row.xp, favorite };
}
