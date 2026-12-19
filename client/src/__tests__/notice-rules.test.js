/**
 * Notice rules (client/src/ui/notice-rules.js): which news reaches the screen, and the notice policy at its bottom
 * (crowd rules, the same whoever caused the notice).
 */
import {
  JOIN_TOAST_MAX_PLAYERS, joinToastWanted, questMarks, questMilestone, takeNoticeSlot,
  queueNews, newsHoldMs, NEWS_MIN_MS, layerRule, newcomerQuiet,
} from '../ui/notice-rules.js';
import gameData from '@shared/game-data';
import { bubbleSlotFree, capNearest, burstCount, BUBBLES_MAX, repeatBlocked, toastLimits, posterWanted, newsRateOk, nearBudget, REPEAT_MS, NEWS_RATE, TOAST_PHONE_MAX_MS } from '../ui/notice-rules.js';
import fs from 'fs';
import path from 'path';

describe('takeNoticeSlot', () => {
  const L = { noticesPerPlayer: 3, noticeWindowSec: 600 };
  test('one budget for all games: the 4th in the window is refused, a slot frees after it', () => {
    const times = [];
    expect(takeNoticeSlot(times, 0, L)).toBe(true);      // race
    expect(takeNoticeSlot(times, 1000, L)).toBe(true);   // hide and seek
    expect(takeNoticeSlot(times, 2000, L)).toBe(true);   // arena
    expect(takeNoticeSlot(times, 3000, L)).toBe(false);  // over budget
    expect(times).toHaveLength(3);
    expect(takeNoticeSlot(times, 600001, L)).toBe(true); // the first left the window
  });
});

describe('layerRule (one main layer at a time)', () => {
  test('a centre card waits while a panel is open, even the card of my own moment', () => {
    expect(layerRule({}).card).toBe(true);
    expect(layerRule({ overlay: true }).card).toBe(false);
    expect(layerRule({ overlay: true, ownMoment: true, moment: true }).card).toBe(false);
  });
  test('a round or a moment holds cards; the moment\'s own card passes it', () => {
    expect(layerRule({ playing: true }).card).toBe(false);
    expect(layerRule({ moment: true }).card).toBe(false);
    expect(layerRule({ moment: true, ownMoment: true }).card).toBe(true);
  });
  test('news waits under a panel, a round or a moment', () => {
    expect(layerRule({}).news).toBe(true);
    expect(layerRule({ overlay: true }).news).toBe(false);
    expect(layerRule({ playing: true }).news).toBe(false);
    expect(layerRule({ moment: true }).news).toBe(false);
  });
});

describe('toastLimits (two lines on every screen; a phone: shorter lived, one waiting, the newest waiter wins)', () => {
  test('desktop keeps two lines and the given time', () => {
    const l = toastLimits({ small: false });
    expect(l.max).toBe(2); expect(l.maxMs).toBe(Infinity); expect(l.wait).toBe(4);
  });
  test('a phone also shows two lines, for a short time, one waiting', () => {
    const l = toastLimits({ small: true });
    expect(l.max).toBe(2); expect(l.maxMs).toBe(TOAST_PHONE_MAX_MS); expect(l.wait).toBe(1);
  });
});

describe('nearBudget', () => {
  test('caps live words', () => { expect(nearBudget(2)).toBe(true); expect(nearBudget(3)).toBe(false); });
});
