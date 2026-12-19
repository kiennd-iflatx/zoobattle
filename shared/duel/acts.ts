/** Đấu Linh Thú: the startup check of game-data `duelActs`, the scores of the skills' shows (client/src/game/duel/act.js). */
import type { GameData } from './cards.ts';
import { isBig } from './combos.ts';

const MOVES = ['crouch', 'leap', 'dash', 'slam', 'roar', 'thrown', 'flinch', 'shiver', 'lift', 'grow', 'rise', 'front', 'home', 'pose', 'orbit', 'whirl', 'hops', 'jab'];
const REST = ['shape', 'dim', 'flash', 'zoom', 'freeze', 'paint', 'hit', 'shake', 'sound', 'word', 'cards', 'sparks', 'dust'];
export const SHAPE_NAMES = ['circle', 'claw', 'crack', 'feather', 'fireburst', 'firetrail', 'glint', 'glow', 'ice', 'leaves', 'lightning', 'rays', 'rocks', 'shockwave', 'slash', 'smoke', 'streak', 'wave', 'whirlpool', 'white',
  'tentacle', 'coins', 'gear', 'butterflies', 'moon', 'ghostfire', 'vines', 'blizzard', 'meteor', 'soundwave', 'petals', 'paw', 'sun', 'sandstorm', 'orb', 'ink'];
/** A combo's show has these too (client combo-act.js). */
const COMBO = ['happen', 'deck', 'picture', 'flock', 'glass', 'plate', 'mood', 'film'];
/** What lasts needs its `ms`. */
const LASTS = [...MOVES, 'shape', 'dim', 'flash', 'zoom', 'freeze', 'paint', 'cards', 'deck', 'picture', 'flock', 'glass', 'plate'];

interface Score { ms: number; kind?: string; beats: [number, string, { ms?: number }?][] }
/** How long a score takes at ×1, ms: its timeline and what it stands still. */
export const lengthOf = (score: Score): number => score.beats.reduce((n, [, what, p]) => n + (what === 'freeze' ? (p && p.ms) || 0 : 0), score.ms);

/** The ceilings of a show (game-data duel.show.caps): an ordinary blow's steps and every score, back in place, added up. */
function checkCaps(data: GameData): string[] {
  const T = (data.duel as any).show || {}, caps = T.caps || {}, bad: string[] = [];
  for (const k of ['blow', 'skill', 'combo', 'big', 'turn', 'shake', 'flash']) if (!(caps[k] > 0)) bad.push(`duel.show.caps.${k} missing`);
  const blow = T.wind + T.lunge + T.stop + T.back * 1.15 + T.gap;
  if (blow > caps.blow) bad.push(`duel.show: an ordinary blow takes ${Math.round(blow)} ms, at most ${caps.blow}`);
  for (const [id, score] of Object.entries(data.duelActs || {})) {
    const kind = score.kind || 'skill', long = Array.isArray(score.beats) ? lengthOf(score) + T.back : 0;
    if (!['skill', 'combo', 'big'].includes(kind)) bad.push(`duelActs.${id}.kind: skill, combo or big`);
    else if (long > caps[kind]) bad.push(`duelActs.${id} takes ${long} ms, at most ${caps[kind]}`);
  }
  return bad;
}

/** One score: what is wrong with it goes to `bad`. */
function checkScore(data: GameData, name: string, score: any, verbs: string[], cast: string[], bad: string[]) {
  if (!(score.ms >= 300 && score.ms <= 6000)) bad.push(`${name}.ms must be 300..6000`);
  const who = [...cast, ...Object.keys(score.actors || {})];
  for (const a of Object.values(score.actors || {}) as { beast: string }[]) if (a.beast[0] !== '@' && !data.creatures[a.beast]) bad.push(`${name}.actors: unknown creature ${a.beast}`);
  if (!Array.isArray(score.beats) || !score.beats.some((b: unknown[]) => b[1] === 'hit' || b[1] === 'happen')) { bad.push(`${name}.beats: no hit`); return; }
  for (const [at, what, p = {}] of score.beats) {
    const here = `${name} [${at}, ${what}]`;
    if (!(at >= 0 && at <= score.ms)) bad.push(`${here}: when must be 0..${score.ms}`);
    if (!verbs.includes(what)) bad.push(`${here}: unknown`);
    if (LASTS.includes(what) && !(p.ms > 0)) bad.push(`${here}: ms missing`);
    if (p.who && !who.includes(p.who) && !(what === 'sound' && data.creatures[p.who])) bad.push(`${here}: unknown who ${p.who}`);
    if (what === 'shape' && !SHAPE_NAMES.includes(p.pic)) bad.push(`${here}: unknown pic ${p.pic}`);
    if ((what === 'picture' || what === 'flock') && !(typeof p.of === 'string')) bad.push(`${here}: of missing`);
  }
}

/** @returns what is wrong, one line each */
export function checkActs(data: GameData): string[] {
  const all = data.duelActs || {}, bad = checkCaps(data);
  for (const el of Object.keys(data.spirits.elements)) if (!all[`el_${el}`]) bad.push(`duelActs.el_${el} missing`);
  for (const [id, score] of Object.entries(all)) {
    if (id.startsWith('_')) continue;
    if (!id.startsWith('el_') && !data.creatures[id]) bad.push(`duelActs.${id}: unknown creature`);
    checkScore(data, `duelActs.${id}`, score, [...MOVES, ...REST], ['me', 'foe'], bad);
  }
  // the tricks' shows
  for (const [id, score] of Object.entries(data.duel.trickActs || {}) as [string, any][]) {
    if (!data.duel.tricks[id]) { bad.push(`duel.trickActs.${id}: unknown trick`); continue; }
    if (lengthOf(score) > 900) bad.push(`duel.trickActs.${id} takes ${lengthOf(score)} ms, at most 900`);
    checkScore(data, `duel.trickActs.${id}`, score, [...MOVES, ...REST], ['me', 'foe'], bad);
  }
  // the combos' shows: one each, no longer than their kind may be
  const shows = data.comboActs || {}, combos = data.duel.combos, caps = (data.duel as any).show.caps || {};
  for (const id of Object.keys(combos)) if (!shows[id]) bad.push(`comboActs.${id} missing`);
  for (const [id, score] of Object.entries(shows)) {
    if (!combos[id]) { bad.push(`comboActs.${id}: unknown combo`); continue; }
    const most = isBig(combos[id]) ? caps.big : caps.combo, long = lengthOf(score);
    if (long > most) bad.push(`comboActs.${id} takes ${long} ms, at most ${most}`);
    checkScore(data, `comboActs.${id}`, score, [...MOVES, ...REST, ...COMBO], ['me', 'foe', 'set', 'own', 'foes', 'hits'], bad);
  }
  return bad;
}
