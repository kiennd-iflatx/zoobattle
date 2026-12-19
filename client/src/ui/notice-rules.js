/**
 * Notice rules — pure decisions about which news reaches the screen, kept apart so they are unit
 * tested (__tests__/notice-rules.test.js). The module that owns a piece of news asks them;
 * ui/notifications.js and UI.toast show what passes.
 */
import '@shared/game-data';

/**
 * Lobby notices ("X mở sảnh đua thú!"): one budget for every booth game together, at most
 * `noticesPerPlayer` in any `noticeWindowSec`. Takes a slot (pushes `now` into `times`) when one is free.
 * @param {number[]} times  moments of the notices shown so far, oldest first (kept by the caller)
 */
export function takeNoticeSlot(times, now, { noticesPerPlayer, noticeWindowSec }) {
  while (times.length && now - times[0] > noticeWindowSec * 1000) times.shift();
  if (times.length >= noticesPerPlayer) return false;
  times.push(now);
  return true;
}

export const TOAST_PHONE_MAX_MS = 2200;

/** The notice lines' limits: `small` = a phone (touch or narrow screen). Two lines on every screen class (the line stack sits under the quest line); a phone's lines live shorter. */
export function toastLimits({ small = false } = {}) {
  return small ? { max: 2, maxMs: TOAST_PHONE_MAX_MS, wait: 1 } : { max: 2, maxMs: Infinity, wait: 4 }; // wait: lines that may queue behind (the oldest queued one is dropped for a newer)
}

/** Words/sounds of others near me: true while fewer than `max` are alive; `live` = number now on screen. */
export const nearBudget = (live, max = 3) => live < max;

/**
 * One main layer at a time. The main layers are a panel (Hub, ⚙️, 🎮 card, Đi đâu?, the 🔔 list…, ui/overlays.js
 * anyOpen), a centre card (notifications.js queue) and a booth game's own screen (Games.playing). Never two at once:
 *  - a centre card waits while a round is played, a moment of mine is on (MomentHold) or a panel is open; it shows
 *    once the last of them ends (a card of the moment itself passes the moment, not a panel);
 *  - news waits while a round is played, a moment is on or a panel is open (the news column lies beside a narrow
 *    window's panel, over a phone's): it goes in the 🔔 list and one "N tin mới" line comes after.
 * @param {{ playing?: boolean, moment?: boolean, overlay?: boolean, ownMoment?: boolean }} s
 *   ownMoment: the card belongs to the moment that holds the rest (queueCard { moment: true })
 * @returns {{ card: boolean, news: boolean }} what may show now
 */
export function layerRule({ playing = false, moment = false, overlay = false, ownMoment = false } = {}) {
  return {
    card: !overlay && (ownMoment || (!playing && !moment)),
    news: !playing && !moment && !overlay,
  };
}

/** An invite that waited out an event: the seconds it still has, or 0 when too little is left to answer (never shown late). */
export function inviteLeftSec(expiresIn, heldMs, minSec = 4) {
  const left = expiresIn - heldMs / 1000;
  return left >= minSec ? left : 0;
}
