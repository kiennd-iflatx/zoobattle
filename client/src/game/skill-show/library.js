/**
 * The skill show library: every skill of the game in the new style, from ONE table (game-data skillLooks, a line a Linh Thú
 * skill) plus the ordinary hit per element and the five Thần Thú. `showOf(id)` makes a fresh show (templates.js / divine.js).
 *   id     'basic_<el>' | 'divine_<el>' | a Linh Thú id
 *   key    the i18n key of its name (`duel.act_<id>`, `duel.combo_<el>_shout`) — the page or the duel turns it into text
 */
import gameData from '@shared/game-data';
import { lookOf } from './parts.js';
import { TEMPLATES } from './templates.js';
import { DIVINE } from './divine.js';

const D = () => gameData.skillLooks;
export const ELEMENTS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
export const TIERS = ['common', 'rare', 'epic', 'legendary'];

/** Every entry of the library: `{ id, type, beast, el, tier, template, accent, colour, key }`. */
export function entries() {
  const d = D(), out = [];
  for (const [id, l] of Object.entries(d.looks)) out.push({ id, type: 'skill', beast: id, el: l.element, tier: l.tier, template: l.template, accent: l.accent, colour: d.elements[l.element].ui, key: `duel.act_${id}` });
  for (const el of ELEMENTS) {
    const b = d.basic[el], dv = d.divine[el];
    out.push({ id: `basic_${el}`, type: 'basic', beast: b.beast, el, tier: 'common', template: 'basic', accent: { prop: b.prop, col: null, snd: 'duel_hit' }, colour: d.elements[el].ui, key: '' });
    out.push({ id: `divine_${el}`, type: 'divine', beast: dv.beast, el, tier: 'divine', template: 'divine', accent: { prop: '', col: dv.colour, snd: 'heavy_thud' }, colour: dv.colour, key: `duel.combo_${el}_shout` });
  }
  return out;
}
export const entryOf = id => entries().find(e => e.id === id);
/** The entry of a Linh Thú's skill, or null (a beast with no line, an ordinary card). */
export const skillEntry = beastId => { const l = D().looks[beastId]; return l ? { id: beastId, type: 'skill', beast: beastId, el: l.element, tier: l.tier, template: l.template, accent: l.accent, colour: D().elements[l.element].ui, key: `duel.act_${beastId}` } : null; };
/** An ordinary card's light attack of its element. */
export const basicEntry = el => (ELEMENTS.includes(el) ? entries().find(e => e.id === `basic_${el}`) : null);
/** The cut-in kind of an entry (rarity gating lives in cut-rules.js). */
/**
 * A fresh show of an entry: `{ moves, fx, hits, end, aim, … }` (times in ms; fx are functions `(V, ctx)`).
 * @param {{ small?: number }} [o] `small`: the beast's own scale in the fight (a grow move is relative to it)
 */
export function showOf(entry, o = {}) {
  const L = lookOf(entry, entry.type === 'divine' ? 'divine' : entry.type === 'basic' ? 'common' : entry.tier);
  const make = entry.type === 'divine' ? DIVINE[entry.el] : TEMPLATES[entry.template];
  const s = make(L, o);
  s.id = entry.id; s.el = entry.el; s.colour = entry.colour; s.look = L; s.entry = entry;
  s.summon = s.summon || entry.type === 'divine';
  s.moves.forEach(m => { m.p = { ...m.p }; });
  s.fx.sort((a, b) => a[0] - b[0]);
  return s;
}
