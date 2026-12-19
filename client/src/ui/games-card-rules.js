/**
 * What the 🎮 games card shows (ui/games-card.js), as a pure function of the games' sections, so
 * it is unit tested. Leaf module: imports only the language layer.
 *
 * A section (one per booth game, `GamesCard.define`) answers:
 *   enabled()    → the game is switched on (FEATURES)
 *   joinable()   → the player may join an open lobby of it now (counts on the 🎮 dot)
 *   ownCard()    → the player's own lobby card of this game is up: it replaces the list
 *   hidesCard()  → the player is in a round of it: the list stays hidden meanwhile
 *   closesCard() → the list closes for good (on the start grid or racing)
 *   barOn()      → the 🎮 button glows (a round of this game is on)
 */
import { t, tn } from '../i18n.js';

/**
 * The warning under a mount's skill in a chooser when the skill eats a bag item (game-data
 * `<game>.mounts.<id>.skill.item`, e.g. the panda's bamboo): which item, how many the player has, and
 * where to buy it when none. null for a skill that needs nothing.
 * @param {{ item?: string } | null} skill
 * @param {{ items: Object<string, { name: string, icon?: string }>, have: number, shop?: string[] }} ctx
 * @returns {{ text: string, lacking: boolean } | null}
 */
export function skillNeed(skill, { items, have, shop = [] }) {
  const id = skill && skill.item;
  const def = id && items && items[id];
  if (!def) return null;
  const what = `${def.icon ? def.icon + ' ' : ''}${def.name}`;
  if (have > 0) return { text: t('games.skillHave', { what, n: have }), lacking: false };
  return { text: t(shop.includes(id) ? 'games.skillNeedShop' : 'games.skillNeed', { what }), lacking: true };
}

/**
 * What a game's block in the 🎮 card is for, by the room's lobby phase alone: an open lobby is joined
 * whatever the rules for OPENING one say (night, cooldown, no booth, a guest). Only the "open" step
 * waits for those.
 * @param {string} phase 'invite' | 'countdown' (a lobby is open) | a round phase | 'idle'
 * @param {string[]} [running] the phases of a round that already started
 * @returns {'join'|'running'|'open'}
 */
export function lobbyStep(phase, running = []) {
  if (phase === 'invite' || phase === 'countdown') return 'join';
  if (running.includes(phase)) return 'running';
  return 'open';
}

/**
 * Why a lobby cannot be OPENED now (never why one cannot be joined): the first reason in the order
 * guest, night, no booth; null when opening is fine.
 * @param {{ guest?: boolean, pauseWait?: number, booth?: boolean, guestText: string, pauseText: (min: number) => string, boothText: string }} o
 */
export function openBlock({ guest, pauseWait = 0, booth, guestText, pauseText, boothText }) {
  if (guest) return guestText;
  if (pauseWait > 0) return pauseText(pauseWait);
  if (!booth) return boothText;
  return null;
}

/**
 * A game tile's status chip in the picker. Tones, in the order the tiles are sorted:
 *   'mine' the player is in it (its screen opens straight from 🎮), 'join' an open lobby to join
 *   ("Tham gia"), 'live' a round or a show is on, 'open' / 'wait' idle (open one / a show later),
 *   'off' nothing to do here now (dimmed, the text says why).
 */
export const TONE_RANK = { mine: 0, join: 1, live: 2, open: 3, wait: 3, off: 4 };

/**
 * The status of a lobby game (open a lobby at the booth, others join) from its own rules.
 * @param {{ mine?: boolean, phase: string, running?: string[], players?: number, max?: number,
 *   guest?: boolean, booth?: boolean, pauseWait?: number, idle: string, live?: string }} o
 * @returns {{ text: string, tone: string }}
 */
export function lobbyStatus({ mine = false, phase, running = [], players = 0, max = 0, guest, booth, pauseWait = 0, idle, live = t('games.live') }) {
  if (mine) return { text: t('games.mine'), tone: 'mine' };
  const step = lobbyStep(phase, running);
  if (step === 'join') return { text: tn('games.lobbyOpen', max || players, { n: `${players}${max ? `/${max}` : ''}` }), tone: 'join' };
  if (step === 'running') return { text: live, tone: 'live' };
  if (guest) return { text: t('games.loginToOpen'), tone: 'off' };
  if (pauseWait > 0) return { text: t('games.showSoon'), tone: 'off' };
  if (!booth) return { text: t('games.needBooth'), tone: 'off' };
  return { text: idle, tone: 'open' };
}

/**
 * The picker's tiles in order: by tone (TONE_RANK, an unknown tone with the idle ones), then by
 * the game's `order`. Returns a new array.
 * @param {{ id: string, order?: number, status: { tone: string } }[]} tiles
 */
export function tileOrder(tiles) {
  const rank = t => TONE_RANK[t.status && t.status.tone] ?? TONE_RANK.open;
  return tiles.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t)
    || (a.t.order ?? 100) - (b.t.order ?? 100) || a.i - b.i).map(x => x.t);
}

/**
 * Which screen the card opens on: the game the player is in, else the one asked for (a lobby
 * notice's "Tham gia", "Đua lại"…) when this room offers it, else null = the picker.
 * @param {{ tiles: { id: string, status: { tone: string } }[], asked?: string | null }} o
 */
export function landing({ tiles, asked }) {
  const mine = tiles.find(t => t.status && t.status.tone === 'mine');
  if (mine) return mine.id;
  if (asked && tiles.some(t => t.id === asked)) return asked;
  return null;
}


/** The ids of the games whose "Cách chơi" was shown, from what was stored (anything broken: none). */
export function seenList(raw) {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
  } catch { return []; }
}

export function cardView({ sections, lobbyOpen, online, invitesOn }) {
  const has = (s, k) => !!(s[k] && s[k]());
  if (sections.some(s => has(s, 'closesCard'))) lobbyOpen = false;
  const any = sections.some(s => has(s, 'enabled'));
  const own = sections.some(s => has(s, 'ownCard'));
  const held = sections.some(s => has(s, 'hidesCard'));
  const joinable = sections.filter(s => has(s, 'joinable'));
  // At the booth the list folds; a game with a lobby waiting for the player opens by itself, the
  // later one in the list first (the race before hide and seek)
  const autoId = joinable.length ? joinable[joinable.length - 1].id : null;
  return {
    lobbyOpen,
    visible: any && online && lobbyOpen && !own && !held,
    joinable,
    badge: invitesOn ? joinable.length : 0,
    autoId,
    barOn: sections.some(s => has(s, 'barOn')),
  };
}
