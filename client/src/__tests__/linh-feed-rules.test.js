/** "Cho ăn" on the Action button by a Linh Thú (game/linh-pen/feed-rules.js): offered with food, not when the server would refuse, not right after a feed. */
import { canFeedNow, FEED_PAUSE_MS } from '../game/linh-pen/feed-rules.js';
import vi from '../../../shared/i18n/vi/pen.json';
import en from '../../../shared/i18n/en/pen.json';

const base = { fedInfo: undefined, mealCap: 3, lastFedAt: 0, now: 100000 };
describe('the Action button feeds a Linh Thú', () => {
  it('offers Cho ăn with an empty bag too: the press tells where food comes from', () => expect(canFeedNow({ ...base })).toBe(true));
  it('does not offer it to a full friend holding all its meals, but does when a meal is missing', () => {
    expect(canFeedNow({ ...base, fedInfo: { m: 3, full: 1 } })).toBe(false);
    expect(canFeedNow({ ...base, fedInfo: { m: 1, full: 1 } })).toBe(true);
    expect(canFeedNow({ ...base, fedInfo: { m: 3 } })).toBe(true);
  });
  it('goes back to the pat for a few seconds after a feed, so both are one tap away', () => {
    expect(canFeedNow({ ...base, lastFedAt: base.now - 1000 })).toBe(false);
    expect(canFeedNow({ ...base, lastFedAt: base.now - FEED_PAUSE_MS - 1 })).toBe(true);
  });
  it('has its words in both languages', () => { expect(vi.feedAct).toContain('{name}'); expect(en.feedAct).toContain('{name}'); expect(vi.feedBtn && en.feedBtn).toBeTruthy(); });
});
