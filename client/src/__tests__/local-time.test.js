/** Times shown to a player are in the player's own time zone (client/src/local-time.js), and the client takes the server's schedule. */
import gameData from '@shared/game-data';
import { applyServerSchedule } from '@shared/schedule-profile';
import { localClock, localDayDiff, localWeekday, localHour } from '../local-time.js';

const DAY = 86400000;
const ms = Date.UTC(2026, 11, 7, 20, 0); // a Monday, 20:00 UTC

describe('local time of a show', () => {
  it('reads the browser zone, not the zone of the schedule', () => {
    const d = new Date(ms);
    expect(localHour(ms)).toBe(d.getHours());
    expect(localWeekday(ms)).toBe((d.getDay() + 6) % 7);
    expect(localClock(ms, 'en-US')).toBe(d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
  });
  it('counts days on the player calendar', () => {
    expect(localDayDiff(ms, ms)).toBe(0);
    expect(localDayDiff(ms + DAY, ms)).toBe(1);
    expect(localDayDiff(ms - DAY, ms)).toBe(-1);
  });
});

describe('the bundled schedule yields to the server one', () => {
  it('applyServerSchedule replaces the venue in place', () => {
    const before = JSON.parse(JSON.stringify({ v: gameData.venue }));
    try {
      const ref = gameData.venue;
      expect(applyServerSchedule(gameData, { utcOffsetMin: 0, schedule: [{ id: 'x', kind: 'concert', name: 'X', at: '20:00', durationMin: 6 }] })).toBe(true);
      expect(gameData.venue).toBe(ref); // same object: modules holding it see the change
      expect(gameData.venue.schedule.map(s => s.id)).toEqual(['x']);
    } finally {
      Object.assign(gameData.venue, before.v);
    }
  });
});
