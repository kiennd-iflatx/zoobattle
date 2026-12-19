/**
 * The wardrobe's door: a tap on the HUD player card; the wardrobe itself (ui/wardrobe.js: the 3D figure, tabs, tiles, its stylesheet) is
 * downloaded at the first press, and in an idle moment a few seconds after the home shows (never on a saving or 2G link).
 */
import { fresh } from '../fresh-import.js';
import { HudBar } from './hud-registry.js';
import { Profile } from '../game/profile-state.js';
import { UI } from './hud.js';
import { t } from '../i18n.js';

const load = fresh(() => import('./wardrobe.js'));

// the player card (face + Lv) opens the wardrobe; the row button that used to is My beasts now (game/duel/plugin.js)
HudBar.setCardTap(() => { if (Profile.online) load().then(m => m.toggleWardrobe()).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); }); });

const c = navigator.connection;
if (!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')))) {
  setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(() => load().catch(() => {}), { timeout: 4000 }) : load().catch(() => {})), 8000);
}
