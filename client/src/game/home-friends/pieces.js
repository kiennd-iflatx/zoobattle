/** The pieces the friends' panel, the roof's list and a duel's end are made of. */
import { Registry } from '../../engine/registry.js';
import { el, btn } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { drawAvatar } from '../../ui/avatar.js';
import { dressLook, outfitOf } from '../wear.js';
import { app } from '../player.js';
import { t, shownName } from '../../i18n.js';

/** How one looks (a friend's `look`), dressed; `face`: the face they pull. */
export function dressed(look, pulls) {
  const who = Registry.characters.get(look.character) || [...Registry.characters.values()][0];
  return dressLook(who.look, outfitOf(look.worn), pulls ? { ...look.hair, face: pulls } : look.hair);
}
export function face(look, online) {
  const box = el('span', 'hf-face' + (online === undefined ? '' : online ? ' on' : ' off')), c = el('canvas');
  try { drawAvatar(c, dressed(look), 2); } catch (e) { console.error(e); }
  box.append(c);
  return box;
}
/** A line of a list: what it shows goes in a span (a <button> only wraps: Safari). */
export function line(parts, onTap) {
  const inner = el('span', 'hf-in');
  inner.append(...parts.filter(Boolean));
  const row = onTap ? btn('', onTap, 'hf-row') : el('div', 'hf-row');
  row.append(inner);
  return row;
}
/** `more`: smaller lines under the name (elements, or nothing). */
export function named(name, small, ...more) {
  const s = el('span', 'hf-name');
  s.append(el('b', '', shownName(name)));
  if (small) s.append(el('small', '', small));
  s.append(...more.filter(Boolean));
  return s;
}
export const act = (text, icon, onClick, cls = '') => { const b = btn('', onClick, `hf-btn ${cls}`), i = el('span', 'hf-in'); if (icon) i.append(pixelIcon(icon)); i.append(el('span', '', text)); b.append(i); return b; };

/* ── Two friends' duels ─────────────────────────────────── */
/** My own name in the game. */
export const myName = () => (app.playerName || '').replace(/^\[[^\]]*\]\s*/, '') || t('duel.me');
/** "Bi 5 – 3 Ngọc": the score with a friend ({ name, mine, theirs }), nothing before the first match. */
export function score(f) {
  if (!(f.mine + f.theirs > 0)) return null;
  const s = el('small', 'hf-score');
  s.append(el('span', '', myName()), el('b', '', ` ${f.mine} – ${f.theirs} `), el('span', '', shownName(f.name)));
  return s;
}
/** The title of the one who won so many in a row; `f.nemesis`: 1 = I, -1 = they. */
export function title(f) {
  if (!f.nemesis) return null;
  const s = el('small', `hf-nemesis${f.nemesis < 0 ? ' theirs' : ''}`);
  s.append(pixelIcon('trophy'), el('span', '', t('friends.nemesis', { name: f.nemesis > 0 ? f.name : myName() })));
  return s;
}
