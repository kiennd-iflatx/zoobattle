import { t } from '../i18n.js';
/**
 * Zone icons on the minimap (pure): each zone of game-data `world` names its 12×12 pixel icon in
 * `mapIcon`; the map draws it on a cream disc at the zone's centre instead of the zone's name, the
 * name shows on hover (desktop) and in the "where I am" line under the dial.
 */
export const ZONE_ICON_FALLBACK = 'pin';
/** What the "where I am" line says on the walkways between zones. */
export const BETWEEN_ZONES = t('play.loiDiGiuaCac');

/** The pixel icon key of a zone (game-data zones[].mapIcon). */
export function zoneIcon(zone) {
  return (zone && zone.mapIcon) || ZONE_ICON_FALLBACK;
}

/** Where a zone's icon sits: the middle of its bounds in world metres ({ x1, z1, x2, z2 } from zones.js). */
export function zoneIconSpot(zone) {
  return { x: (zone.x1 + zone.x2) / 2, z: (zone.z1 + zone.z2) / 2 };
}

/** The line under the dial: { icon, text } for the zone I stand in (null = between zones). */
export function hereLine(zone) {
  return zone ? { icon: zoneIcon(zone), text: zone.name } : { icon: 'walk', text: BETWEEN_ZONES };
}

/**
 * Size of one icon pixel in CSS px for a dial `dialCss` px wide: ~18 px icons on the 200 px docked
 * map, bigger on a phone's big round window.
 */
export function iconPixelCss(dialCss) {
  return Math.max(1.3, Math.min(1.75, dialCss / 140));
}
