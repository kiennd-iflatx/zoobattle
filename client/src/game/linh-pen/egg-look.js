/** The look of an egg (and of the hatch card after it) by rarity. Pure: from game-data. */
import gameData from '@shared/game-data';

export const eggLook = r => { const R = gameData.spirits.rarities[r] || {}; const hex = s => parseInt(String(s || '#ffffff').slice(1), 16); return { shell: [hex(R.egg), hex('#ffffff')], color: R.egg || '#ffd23f', glow: hex(R.egg), drama: { rare: 1, epic: 2, legendary: 3 }[r] || 1, tier: r === 'legendary' ? 'huyen' : r === 'epic' ? 'hiem' : 'quy' }; };
