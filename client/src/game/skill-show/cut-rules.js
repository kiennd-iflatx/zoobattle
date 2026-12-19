/**
 * Which cut-in a skill gets, so a skill seen many times never gets boring (pure: tested in skill-show-rules.test.js).
 * Numbers: game-data skillLooks.cut. Rules, in order:
 *   1. Thần Thú: `divine` (two crossing bands ≈ 1.3 s) — shrunk to `full` when the setting is Short, `mini` when Off.
 *   2. The setting: Off → `pop` (the name over the beast), Short → `mini`.
 *   3. Rarity gating: only epic / legendary get a band; common and rare get `pop`.
 *   4. A big scene already in this turn (chain ×2+, Thần Thú, finisher) → `mini`.
 *   5. First use in this match, and not among the last few matches' skills → `full`; else `mini`.
 * Speed ×2 halves every length (cutIn `speed`). Layouts (`layoutOf`) vary the band so two in a row never look alike.
 */
import gameData from '@shared/game-data';

export const CUT_SETTINGS = ['full', 'short', 'off'];
const cfg = () => gameData.skillLooks.cut;

/**
 * @param {{ tier: string, divine?: boolean, setting?: string, seenInMatch?: boolean, seenRecently?: boolean, bigTurn?: boolean }} q
 * @returns {'divine'|'full'|'mini'|'pop'}
 */
export function cutKind({ tier, divine = false, setting = 'full', seenInMatch = false, seenRecently = false, bigTurn = false }) {
  if (divine) return setting === 'off' ? 'mini' : setting === 'short' ? 'full' : 'divine';
  if (setting === 'off') return 'pop';
  if (setting === 'short') return 'mini';
  if (!cfg().bandTiers.includes(tier)) return 'pop';
  if (bigTurn || seenInMatch || seenRecently) return 'mini';
  return 'full';
}

/** The remembered skills of the player's last few matches (per account, kept on the device). */
export const memory = {
  key: 'zoo.cutSeen',
  load(store = globalThis.localStorage) { try { const v = JSON.parse(store.getItem(this.key) || '[]'); return Array.isArray(v) ? v.slice(-cfg().rememberMatches) : []; } catch (_) { return []; } },
  /** Add this match's skills (a list of ids) and keep the last few matches. */
  save(matchSkills, store = globalThis.localStorage) {
    try { const all = this.load(store); all.push([...new Set(matchSkills)]); store.setItem(this.key, JSON.stringify(all.slice(-cfg().rememberMatches))); } catch (_) { /* private mode */ }
  },
  /** Was this skill among the last few matches'? */
  seen(id, store = globalThis.localStorage) { return this.load(store).some(m => m.includes(id)); },
};

const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/**
 * One of a few band layouts for this skill: the slant (deg, ±), height, vertical place, side flip, where the name sits, the painting's
 * zoom and pan. The beast picks it, its element rotates it, and the same beast always gets the same one; `prev` (the layout of the
 * cut-in just before) is never repeated.
 */
export function layoutOf(id, el, prev = -1) {
  const L = cfg().layouts, base = hash(id) + (['hoa', 'thuy', 'moc', 'kim', 'tho'].indexOf(el) + 1) * 7;
  let i = base % L.length;
  if (i === prev) i = (i + 1) % L.length;
  return { ...L[i], index: i, zoom: L[i].zoom * (0.94 + (hash(id + 'z') % 13) / 100) , pan: (hash(id + 'p') % 2 ? 1 : -1) * L[i].pan };
}
