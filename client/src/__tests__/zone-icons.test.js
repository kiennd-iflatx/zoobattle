/**
 * Zone icons on the minimap (game/zone-icons.js): every zone of game-data `world` names a pixel icon
 * that exists, no two zones share one, and the "where I am" line and icon size follow their rules.
 */
jest.mock('../ui/dom.js', () => ({ btn: () => null })); // icons.js only needs it for buttons
import gameData from '@shared/game-data';
import { hasIcon } from '../ui/icons.js';
import { zoneIcon, zoneIconSpot, hereLine, iconPixelCss, ZONE_ICON_FALLBACK, BETWEEN_ZONES } from '../game/zone-icons.js';

describe('zone icons', () => {
  test('every zone has its own map icon that exists', () => {
    const seen = new Set();
    for (const z of gameData.zones) {
      expect([z.id, typeof z.mapIcon]).toEqual([z.id, 'string']);
      expect([z.id, hasIcon(zoneIcon(z))]).toEqual([z.id, true]);
      expect(seen.has(z.mapIcon)).toBe(false);
      seen.add(z.mapIcon);
    }
  });

  test('a zone without mapIcon falls back to the pin', () => {
    expect(zoneIcon({ id: 'x' })).toBe(ZONE_ICON_FALLBACK);
    expect(zoneIcon(null)).toBe(ZONE_ICON_FALLBACK);
    expect(hasIcon(ZONE_ICON_FALLBACK)).toBe(true);
  });

  test('icon sits in the middle of the zone bounds', () => {
    expect(zoneIconSpot({ x1: -10, z1: 4, x2: 20, z2: 10 })).toEqual({ x: 5, z: 7 });
  });

  test('the where-I-am line names the zone, or the walkway between zones', () => {
    expect(hereLine({ name: 'Đồng cỏ Savanna', mapIcon: 'lion' })).toEqual({ icon: 'lion', text: 'Đồng cỏ Savanna' });
    const between = hereLine(null);
    expect(between.text).toBe(BETWEEN_ZONES);
    expect(hasIcon(between.icon)).toBe(true);
  });

  test('icon pixels stay readable on the docked map and never huge on a phone', () => {
    expect(iconPixelCss(200) * 12).toBeGreaterThanOrEqual(16); // ≥ 16 px icons on the 200 px docked dial
    expect(iconPixelCss(80)).toBe(1.3);
    expect(iconPixelCss(1000)).toBe(1.75);
  });
});
