/**
 * When the Action button offers "Cho ăn" by a Linh Thú (pure; linh-feed.js and homequest/beast.js use it): always, so a
 * player with an empty bag still learns how (the press says where food comes from and walks to the garden); not when it is
 * a full friend with all its meals held (the server would refuse), nor right after a feed (then the button goes back to
 * "Vuốt ve" so both are one tap away).
 */
export const FEED_PAUSE_MS = 8000;
export function canFeedNow({ fedInfo, mealCap, lastFedAt, now }) {
  if (fedInfo && fedInfo.full && fedInfo.m >= mealCap) return false;
  return !(lastFedAt && now - lastFedAt < FEED_PAUSE_MS);
}
