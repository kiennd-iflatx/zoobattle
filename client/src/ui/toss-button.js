/**
 * The "Ném" button (Ném đồ ăn, game/feed-toss.js decides everything and calls syncToss() a few times a second). The button
 * itself is the controls view's (ui/controls-view.js through ui/controls-glue.js); this keeps the calls feed-toss makes.
 * Its face is the food in Nana's hand and how many of it she has that the nearest animal likes (grey at 0, showing what it
 * likes). Hidden away from animals and while riding (the rider's button takes its place).
 */
import { Controls } from './controls-glue.js';

/** What the gesture does (game/feed-toss.js): { down, move, up, cancel }. */
export function onTossGesture(h) { Controls.onTossGesture(h); }

/** The button's screen rect (for "dragged back onto the button = cancel"). */
export const tossButtonRect = () => Controls.tossRect();

/** view = null (hidden) or { item, count (suitable foods in the bag), food, species, aiming }. */
export function syncToss(view, touch) { Controls.setToss(view, touch); }

/** A short shake: nothing to throw at right now (no animal in reach). */
export function nudgeToss() { Controls.nudge(); }
