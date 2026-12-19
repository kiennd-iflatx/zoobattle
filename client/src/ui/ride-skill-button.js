/**
 * The rider's one button (nét riêng theo dáng): Phóng / Vút / Té nước by the way the Linh Thú moves. It lives in the
 * action cluster (ui/controls-view.js, in Ném's place; never both). Shown only while seated on a Linh Thú; a ring and
 * the seconds show the cooldown. game/spirit-ride.js decides everything and calls sync() every frame; this only
 * passes it on (ui/controls-glue.js).
 */
import { Controls } from './controls-glue.js';
import { Games } from '../game/games.js';
import { DESKTOP } from './screen.js';
import { t } from '../i18n.js';

let side = null; // the ride skill as a side button entry (Games.addSide), or null while not riding
let press = () => {};
Games.addSide(() => (!DESKTOP.matches ? side : null));
Controls.onRide(() => press());

/** What a press does (game/spirit-ride.js useSkill). */
export function onRideSkillPress(fn) { press = fn || (() => {}); }

/**
 * Draw the button: `view` = null (hidden) or { skill: 'dash'|'soar'|'splash', ready, left (s), frac (0..1 of the
 * cooldown left) }; `key` = the key's name shown on it.
 */
export function syncRideSkill(view, key = 'E') {
  side = view && view.skill ? { id: 'ride', label: t('ride.' + view.skill), ready: 1 - (view.frac || 0), ring: true, count: view.left > 0 ? Math.ceil(view.left) : 0, disabled: !view.ready, run: () => press() } : null;
  // While a game owns the action slot on a compact screen the ride skill is one of its SIDE buttons (ui/game-hud.js), not a second button in the cluster
  const asSide = !!side && !DESKTOP.matches && Games.playing();
  Controls.setRide(view && !asSide ? view : null, key);
}
