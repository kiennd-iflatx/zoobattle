/**
 * How the two sides take a moment (game-data duelMoods): one gloats (`joy`), the other aches (`woe`). Their faces, their
 * moves and what they say show to both; the rest of a mood (a word across the screen, coins, the red edge, the
 * sound) only to the one it belongs to: side 0, the screen's own player.
 */
import gameData from '@shared/game-data';
import { t } from '../../i18n.js';
import { snd } from './sounds.js';

const said = new Map(); // a moment's lines → the one said last
/** A line of several (one key, or a list), never the same twice running. */
function line(of) {
  if (!Array.isArray(of)) return of;
  const left = of.filter(k => k !== said.get(of[0])), key = left[Math.floor(Math.random() * left.length)];
  said.set(of[0], key);
  return key;
}

/** @param {'carry'|'trap'|'win'|'slow'} what @param {0|1} winner the side that gloats */
export function feel(show, what, winner) {
  const { ms, [what]: M } = gameData.duelMoods, { hud } = show, time = (M ? M.ms || ms : 0) / show.speed;
  if (!M || (show.clock.fast && !M.after)) return;
  for (const side of [0, 1]) {
    const mood = side === winner ? M.joy : M.woe;
    if (!mood) continue;
    hud.mood(side, { ...mood, say: mood.say && t(line(mood.say)) }, time);
    if (side !== 0) continue;
    if (mood.word) hud.say(t(line(mood.word)), 'gold', time);
    if (mood.gold) hud.coins(side, mood.gold, time);
    if (mood.edge) hud.edge(mood.edge, time);
    if (mood.sound) snd(mood.sound);
  }
}
