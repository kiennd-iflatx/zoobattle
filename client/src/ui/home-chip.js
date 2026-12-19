/**
 * The home's player card (level, XP, coins, the face) is the card of the HUD view now: ui/hud-glue.js feeds it from the profile.
 * main.ts imports this file at boot; importing it builds the HUD.
 */
export { Hud } from './hud-glue.js';
