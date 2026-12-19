/**
 * Room list of the start card. One shared world: the card's own "Chơi ngay" button joins it and the line under it only says how
 * many are in. If the server ever exposes more than one public group again, each group is a row of the card (roomsData).
 */
import gameData from '@shared/game-data';
import { t, tn } from '../i18n.js';

const speciesName = id => (gameData.species[id] ? gameData.species[id].name : id);

/** The line under "Chơi ngay". */
export function onlineText(groups) {
  const n = groups.reduce((sum, g) => sum + g.playerCount, 0);
  return n > 0 ? tn('menu.online', n) : t('menu.onlineNone');
}

/**
 * The rows of the card's world list: none with a single group (the card's own button joins it).
 * @param {Array<{key, name, playerCount, capacity, roomCount, highlight}>} groups
 * @returns {Array<{id: string, name: string, sub: string}>}
 */
export function roomsData(groups) {
  if (groups.length <= 1) return [];
  return groups.map(g => ({
    id: g.key,
    name: g.name,
    sub: [
      `${g.playerCount}/${g.capacity}` + (g.roomCount > 1 ? ' ' + tn('menu.rooms', g.roomCount) : ''),
      g.highlight && g.highlight.length ? t('menu.featured') + g.highlight.map(speciesName).join(', ') : '',
    ].filter(Boolean).join(' · '),
  }));
}
