/**
 * Đua Mây làn: a library skill (skillOf), its name and icon (its element's) for the lane race, its HUD and the race
 * card (game/lane-race/index.js, game/lane-race/panel.js). The skill library is shared/skill-lib over game-data skills.
 */
import gameData from '@shared/game-data';
import { buildLibrary } from '@shared/skill-lib';
import * as LR from '@shared/lane-race';
import { t } from '../../i18n.js';
import { formatNum } from '../../ui/big-number.js';

const SKILL_ICON = { fire: '☄️', ice: '💠', bolt: '🌩️', wind: '🌬️', water: '🫗', rock: '🗿', flash: '🌞', metal: '🗡️', wood: '🌱' };
let LIB = null;
const lib = () => LIB || (LIB = buildLibrary(gameData.skills, gameData.arena));
/** A library skill by id (names in this language), the library built when first asked. */
export const skillOf = id => (id && lib().byId[id]) || null;
export const skillName = id => { const sk = skillOf(id); return sk ? sk.name : ''; };
export const skillIcon = id => { const sk = skillOf(id); return (sk && SKILL_ICON[sk.element]) || '✨'; };

/**
 * What the skill does on the lanes, one short line for the pickers: its act (shared/lane-race skillUse) and what a hit
 * does (game-data cloudRace.hits, the skill's own seconds when it names them), e.g. "Sóng quanh mình trúng 2 người gần
 * nhất · đẩy lùi, chậm 0,6s".
 */
export function skillLine(id) {
  const sk = skillOf(id);
  if (!sk) return '';
  const u = LR.skillUse(sk), C = gameData.cloudRace, H = (C.hits && C.hits[u.hit]) || {};
  const sec = formatNum(H.sec || 1);
  return t('cloud.lane.skillLine', { act: t(`cloud.lane.act.${u.act}`, { n: C.lane.skill.waveMax }), hit: t(`cloud.lane.hit.${u.hit}`, { sec }) });
}
