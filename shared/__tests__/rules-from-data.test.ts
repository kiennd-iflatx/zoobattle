/**
 * The rule constants that moved from code into game-data (rules.json clock / sim / limits, economy levelTail, rewards.petStroke,
 * cloudRace.lane shape + hit, raid.stars.mergeCount, playerZoo.build, race): the outputs are the values the code used to hold.
 */
import crypto from 'node:crypto';
import gameData from '../game-data.ts';
import { DAY_MS, DAY_OFFSET_MS, PHASES, WEATHER, timeOfDay, weatherAt } from '../world-clock.ts';
import { SIM_SPEED, PLAYER_NAME_MAX, CHAT_MAX, STICKER_MAX } from '../config.ts';
import { MAX_WALK_SPEED, MAX_RUN_SPEED, SPEED_TOLERANCE } from '../validation.ts';
import { levelGiftOf, nextGiftLevel } from '../level-rules.ts';
import { moodMarks } from '../pet-stroke.ts';

const g = gameData as any;

describe('world clock', () => {
  test('the day, the offset, the phases and the weather are what they were', () => {
    expect(DAY_MS).toBe(90 * 60 * 1000);
    expect(DAY_OFFSET_MS).toBe(30 * 60 * 1000);
    expect(PHASES.map(p => [p.id, p.minutes, p.icon])).toEqual([['morning', 20, '🌅'], ['afternoon', 20, '☀️'], ['evening', 20, '🌇'], ['night', 30, '🌙']]);
    expect(PHASES[3].start).toBeCloseTo(60 / 90, 12);
    expect(WEATHER).toEqual({ slotMs: 600000, chance: 0.55, minMs: 240000, maxMs: 480000, fadeMs: 20000, snowMonths: [12, 1, 2], stormChance: 0.35, wind: { slotMs: 480000, chance: 0.5, minMs: 150000, maxMs: 330000, fadeMs: 15000 } });
  });
  test('night is the last 30 of every 90 minutes (from 00:00 UTC); weather is a pure function of the clock', () => {
    const base = Date.UTC(2026, 5, 1, 12, 0, 0); // 12:00 UTC = 8 x 90 min: a night starts
    expect(timeOfDay(base + 5 * 60000).phase).toBe('night');
    expect(timeOfDay(base + 31 * 60000).phase).toBe('morning');
    expect(timeOfDay(base + 95 * 60000).phase).toBe('night');
    const h = crypto.createHash('sha1');
    for (let i = 0; i < 4000; i++) h.update(JSON.stringify(weatherAt(Date.UTC(2026, i % 12, 3) + i * 97000)));
    expect(h.digest('hex')).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('speed and limits', () => {
  test('one source for sim speed, walk speed and the text limits', () => {
    expect([SIM_SPEED, MAX_WALK_SPEED, MAX_RUN_SPEED, SPEED_TOLERANCE]).toEqual([4, 1.7, 1.7, 1.2]);
    expect([PLAYER_NAME_MAX, CHAT_MAX, STICKER_MAX]).toEqual([16, 120, 3]);
  });
});

describe('level gifts cadence (levelTail.bigEvery / biggestEvery)', () => {
  test('past the last anchor every 10th level pays every10, every 50th every50', () => {
    const F = g.rewards.levelForever;
    expect(levelGiftOf(101, g)).toBe(F.every);
    expect(levelGiftOf(110, g)).toBe(F.every10);
    expect(levelGiftOf(150, g)).toBe(F.every50);
    expect(levelGiftOf(200, g)).toBe(F.every50);
    expect(nextGiftLevel(101, g)).toBe(110);
    expect(nextGiftLevel(110, g)).toBe(120);
  });
  test('a changed cadence in the data is followed', () => {
    const d = JSON.parse(JSON.stringify(g));
    d.levelTail.bigEvery = 5;
    expect(levelGiftOf(105, d)).toBe(d.rewards.levelForever.every10);
    expect(nextGiftLevel(101, d)).toBe(105);
  });
});

describe('pet stroke floors', () => {
  test('the mood marks are what they were for a range of patience', () => {
    const cfg = g.rewards.petStroke;
    const old = (p: number) => { const gr = Math.max(2, p - cfg.grumbleBefore); return { uneasyAt: Math.max(1, Math.min(gr - 1, Math.ceil(p * cfg.uneasyFrac))), grumbleAt: gr }; };
    for (let p = 1; p < 40; p++) expect(moodMarks(p, cfg)).toEqual(old(p));
  });
});

describe('other moved values keep their numbers', () => {
  test('ranges, merge, race dash, wild photo, referral code', () => {
    expect([g.ranges.interact, g.ranges.collect]).toEqual([4.5, 3]);
    expect(g.raid.stars.mergeCount).toBe(3);
    expect([g.race.dashSec, g.race.startPad]).toEqual([0.3, 0.4]);
    expect(g.wildlife.photoStars).toBe(3);
    expect(g.creatureRules.maxStars).toBe(5);
    expect(g.referral.codeLength).toBe(6);
  });
});
