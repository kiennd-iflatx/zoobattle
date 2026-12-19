/**
 * The first screen of a hunt, up from the tap on "Đánh" (or a map node's): the two of them, VS, on the painted ground. The match's
 * own code and data may still be coming (a slow link, CrazyGames); this stays up until the match's own VS has played and lifts
 * (hud.js lift), so the order is always VS, table, "dealing" at the real deal, and the home never shows through. If the wait is long
 * it holds on its last frame with a small calm ring. Plain elements and CSS in the main bundle, so it is there at once.
 */
import './cover.css';
import { el } from '../../ui/dom.js';
import { drawAvatar } from '../../ui/avatar.js';
import { assetUrl } from '../../ui/asset-url.js';
import { Registry } from '../../engine/registry.js';
import { app } from '../player.js';
import { Profile } from '../profile-state.js';
import { dressLook, outfitOf } from '../wear.js';
import { t } from '../../i18n.js';

let cover = null;

/** One side: the face (drawn at once), the name. `look` null = not known yet (a map's foe): a plain "?" face. */
function side(i, look, text) {
  const s = el('div', `dc-side s${i}`), c = document.createElement('canvas');
  c.width = 48; c.height = 56;
  if (look) { try { drawAvatar(c, look, 4); } catch (e) { console.error(e); } }
  s.append(c, el('b', '', text));
  return s;
}

/**
 * @param {{ character?: string, name?: string }} [foe] who is met, as far as the tap knows (none: a face to come)
 * @returns {() => void} take it away at once (the match did not come)
 */
export function coverUp(foe = {}) {
  coverDown(true);
  const reg = Registry.characters, first = [...reg.values()][0];
  const me = reg.get(app.character) || first, other = foe.character ? reg.get(foe.character) || first : null, p = Profile.state;
  const myLook = me ? (p ? dressLook(me.look, outfitOf(p.equipped), p.hair && p.hair.worn) : me.look) : null;
  const c = el('div', 'dc-cover', ''), v = el('div', 'dc-vs');
  c.style.setProperty('--vs-wide', `url('${assetUrl('duel/vs-ngang.webp')}')`);
  c.style.setProperty('--vs-tall', `url('${assetUrl('duel/vs-doc.webp')}')`);
  v.append(side(1, other && other.look, foe.name || ''), el('b', 'dc-word', 'VS'), side(0, myLook, (app.playerName || '').replace(/^\[[^\]]*\]\s*/, '') || t('duel.me')));
  c.append(v, el('i', 'dc-ring'));
  document.body.append(c);
  cover = c;
  return () => { if (cover === c) coverDown(true); };
}

/** The match's own VS is up: the ring (a long wait) is not wanted any more. */
export function coverCalm() { if (cover) cover.classList.add('calm'); }

/** Away: faded (`now`: at once). Safe when none is up. */
export function coverDown(now = false) {
  const c = cover;
  if (!c) return;
  cover = null;
  if (now) { c.remove(); return; }
  c.classList.add('out');
  setTimeout(() => c.remove(), 320);
}
