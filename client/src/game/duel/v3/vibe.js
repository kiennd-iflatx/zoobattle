/** A short buzz of the phone (navigator.vibrate) where it is supported, never with reduced motion. */
import gameData from '@shared/game-data';
import { Settings } from '../../settings.js';
import { vibeOf } from './rules.js';

export function vibe(kind) {
  const p = vibeOf(gameData.duelStage.vibe, kind);
  if (!p || Settings.get('reduceMotion') || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try { navigator.vibrate(p); } catch { /* not allowed now */ }
}
