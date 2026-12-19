/**
 * What the owner's pen says to the rest of the home (a leaf; the server's look of one's own pen carries `cue`): the Hũ Xèng counted on
 * from the moment it was told, the egg nearest to hatching, the price of the next level. Read by the quest line (Hooks 'pen.cue',
 * game/homequest/smart.js), the brimming jar (./pen-world.js) and the Linh Thú that carries an egg (./egg-bearer.js).
 */
import gameData from '@shared/game-data';

const HOUR = 3600000;
let look = null, at = 0;

export const PenCue = {
  /** The owner's look of the pen (op 'look' with mine); others' looks and a room left clear it. */
  set(d) { look = d && d.mine && d.cue ? d : null; at = Date.now(); },
  /**
   * @returns null (no pen of mine in view) or { jar: { coins: what Gom Xèng gives now, full: the jar holds all it can, frac: how full it is, 0..1 }, egg: { ms, ready, rarity } | null (the
   * nearest to hatching, within linhPen.cue.eggSoonMin), up: what the next level costs (0: the last) }
   */
  get(now = Date.now()) {
    if (!look) return null;
    const c = look.cue, held = c.cap > 0 ? Math.min(c.cap, Math.max(c.jar, c.jar + c.rate * (now - at) / HOUR)) : c.jar; // (no Linh Thú in the pen: what is left in the jar can still be collected)
    const eggs = (look.eggs || []).slice().sort((a, b) => a.hatchAt - b.hatchAt), e = eggs[0], ms = e ? e.hatchAt - now : 0;
    return {
      jar: { coins: Math.max(0, Math.floor(Math.min(held, c.left))), full: c.cap > 0 && held >= c.cap - 0.5, frac: c.cap > 0 ? Math.min(1, held / c.cap) : (held > 0 ? 0.25 : 0) },
      egg: e && ms <= gameData.linhPen.cue.eggSoonMin * 60000 ? { ms, ready: ms <= 0, rarity: e.rarity } : null,
      up: look.up | 0,
    };
  },
};
