/**
 * Game data — split by domain under game-data/ so many people can edit different areas (species,
 * quests, chaos, items…) without merge conflicts. The one source for both sides: the client imports
 * it (`import gameData from '@shared/game-data'`), the server requires game-data.js, a one-line shim
 * onto this file's default export. Add a top-level section = add a fragment + list it here.
 */
import species from './game-data/species.json' with { type: 'json' };
import world from './game-data/world.json' with { type: 'json' };
import characters from './game-data/characters.json' with { type: 'json' };
import items from './game-data/items.json' with { type: 'json' };
import economy from './game-data/economy.json' with { type: 'json' };
import achievements from './game-data/achievements.json' with { type: 'json' };
import social from './game-data/social.json' with { type: 'json' };
import minigames from './game-data/minigames.json' with { type: 'json' };
import playerZoo from './game-data/playerZoo.json' with { type: 'json' };
import venue from './game-data/venue.json' with { type: 'json' };
import scheduleProfiles from './game-data/scheduleProfiles.json' with { type: 'json' };
import flair from './game-data/flair.json' with { type: 'json' };
import wildlife from './game-data/wildlife.json' with { type: 'json' };
import hair from './game-data/hair.json' with { type: 'json' };
import raid from './game-data/raid.json' with { type: 'json' };
import spirits from './game-data/spirits.json' with { type: 'json' };
import ladder from './game-data/ladder.json' with { type: 'json' };
import bots from './game-data/bots.json' with { type: 'json' };
import cloudRace from './game-data/cloudRace.json' with { type: 'json' };
import skills from './game-data/skills.json' with { type: 'json' };
import creatures from './game-data/creatures.json' with { type: 'json' };
import rules from './game-data/rules.json' with { type: 'json' };
import homestead from './game-data/homestead.json' with { type: 'json' };
import duel from './game-data/duel.json' with { type: 'json' };
import duelMap from './game-data/duelMap.json' with { type: 'json' };
import duelActs from './game-data/duelActs.json' with { type: 'json' };
import duelStage from './game-data/duelStage.json' with { type: 'json' };
import duelActsB from './game-data/duelActsB.json' with { type: 'json' };
import comboActs from './game-data/comboActs.json' with { type: 'json' };
import homequest from './game-data/homequest.json' with { type: 'json' };
import plaza from './game-data/plaza.json' with { type: 'json' };
import linhPen from './game-data/linhPen.json' with { type: 'json' };
import wildBeast from './game-data/wildBeast.json' with { type: 'json' };
import moment from './game-data/moment.json' with { type: 'json' };
import caKhia from './game-data/caKhia.json' with { type: 'json' };
import trophy from './game-data/trophy.json' with { type: 'json' };
import skillLooks from './game-data/skillLooks.json' with { type: 'json' };
import resume from './game-data/resume.json' with { type: 'json' };
import telemetry from './game-data/telemetry.json' with { type: 'json' };
import ui from './game-data/ui.json' with { type: 'json' };
import soundFeel from './game-data/soundFeel.json' with { type: 'json' };
import { arenaCardsOf } from './creature-arena.ts';
import { signatureArena } from './skill-lib.ts';
import type { Card as ArenaCard, WarnTable } from './arena-card.ts';
import { useWarn } from './arena-card.ts';

const merged = {
  ...species,
  ...world,
  ...characters,
  ...items,
  ...economy,
  ...achievements,
  ...social,
  ...minigames,
  ...playerZoo,
  ...venue,
  ...scheduleProfiles,
  ...flair,
  ...wildlife,
  ...hair,
  ...raid,
  ...spirits,
  ...ladder,
  ...bots,
  ...cloudRace,
  ...skills,
  ...creatures,
  ...rules,
  ...homestead,
  ...duel,
  ...duelMap,
  ...duelActs,
  ...duelStage,
  ...duelActsB,
  duelActs: { ...duelActs.duelActs, ...duelActsB.duelActs }, // (the skills' shows, in two files)
  ...comboActs,
  ...homequest,
  ...plaza,
  ...linhPen,
  ...wildBeast,
  ...moment,
  ...caKhia,
  ...trophy,
  ...skillLooks,
  ...resume,
  ...telemetry,
  ...ui,
  ...soundFeel,
};
// The arena's cards are a view of the creature cards (creatures.json): built here, never written by hand
const gameData = {
  ...merged,
  arena: { ...merged.arena, species: arenaCardsOf(merged.creatures, { ...signatureArena(merged.skills as never), ...((merged.skills as unknown as { arenaSkills?: Record<string, Record<string, unknown>> }).arenaSkills || {}) }) as unknown as Record<string, ArenaCard> },
};

useWarn((merged.arena as unknown as { warn?: WarnTable }).warn);

export default gameData;
