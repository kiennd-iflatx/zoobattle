/**
 * Shared Validation — Rate limit constants and input validation.
 */

import gameData from './game-data.ts';
import { PLAYER_NAME_MAX, CHAT_MAX } from './config.ts';

export interface RateLimit {
  capacity: number;
  refillPerSec: number;
}

// Rate limit definitions: { capacity, refillPerSec }
export const RATE_LIMITS: Readonly<Record<string, RateLimit>> = Object.freeze({
  movement: { capacity: 20, refillPerSec: 20 },  // 20 inputs/sec
  chat:     { capacity: 3,  refillPerSec: 0.3 },  // 3 messages per 10s (all / nearby)
  whisper:  { capacity: 6,  refillPerSec: 0.6 },  // 6 private messages per 10s: a typed conversation
  action:   { capacity: 5,  refillPerSec: 1 },    // 5 per 5s
  sitStand: { capacity: 4,  refillPerSec: 0.4 },  // 4 per 10s
  game:     { capacity: 12, refillPerSec: 4 },    // inventory, shop, feed, collect
  play:     { capacity: 30, refillPerSec: 12 },   // booth games (MSG.GAME): blows, dodges, skills mid-match come fast
});      // violations before kick
export const KICK_WINDOW_SEC = 60;     // window for counting violations
export const KICK_COOLDOWN_SEC = 30;   // IP cooldown after kick

// Movement validation
export const MAX_WALK_SPEED: number = gameData.sim.walkSpeed; // normal walk speed (game-data sim.walkSpeed: the one source, the client walks at it too)
export const MAX_RUN_SPEED: number = MAX_WALK_SPEED;         // no sprint any more: the same as walking
export const SPEED_TOLERANCE: number = gameData.sim.speedTolerance; // tolerance for latency

// Input validation functions

// Guests used to be shown as "[Khách] Tên": no name carries the mark any more (nothing tells a guest from anyone), but one that comes back from
// an old client or an old save is stripped here, and brackets are still not allowed in typed names.
const GUEST_PREFIX = '[Khách] ';

export function cleanName(name: unknown): string {
  if (typeof name !== 'string') return '';
  const bare = name.startsWith(GUEST_PREFIX) ? name.slice(GUEST_PREFIX.length) : name;
  return bare.replace(/[\u0000-\u001f<>[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, PLAYER_NAME_MAX);
}

/** Comparison key for "is this name taken": letter case, Unicode form and spacing do not count. */
export function nameKey(name: unknown): string {
  return cleanName(name).normalize('NFC').toLocaleLowerCase('vi');
}

// Control characters and invisible format characters (zero-width, bidi overrides). The zero-width
// joiner U+200D stays: emoji sequences use it.
const CHAT_TEXT_STRIP = /[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

/** Typed chat text (whispers): one line, no hidden characters, at most CHAT_MAX characters. */
export function cleanChatText(text: unknown): string {
  if (typeof text !== 'string') return '';
  const flat = text.slice(0, CHAT_MAX * 8).normalize('NFC')
    .replace(/\s+/g, ' ').replace(CHAT_TEXT_STRIP, '').replace(/ {2,}/g, ' ').trim();
  return Array.from(flat).slice(0, CHAT_MAX).join('').trim();
}

