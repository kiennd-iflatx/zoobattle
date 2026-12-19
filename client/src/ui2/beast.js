import { stars } from './kit.js';
import { arm, blocked, node, setAttr, setClass, setText, setUi, view } from './live.js';

const RARITY = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const ELEMENT = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const SIZES = ['xs', 'sm', 'md'];

function part(cls, tag) {
  const n = document.createElement(tag || 'span');
  n.className = cls;
  return n;
}

/**
 * One beast card face (My beasts deck and dex, Hunt deck strip). Text and formatted numbers come from the caller.
 * pic (node) · name · rarity (common..legendary: the frame and the gem colour) · stars (0 = none; 2..5 get the tier
 * ring) · element (hoa thuy moc kim tho: the tint) · badge (node: the element picture, top-right) · tag (text, top-left,
 * such as "Lv 3") · power (text, shown alone) or hp + atk (texts, with hpIcon / atkIcon nodes) · size:
 * 'xs' (picture, frame, gem, stars: a deck strip) | 'sm' (+ name) | 'md' (+ name and numbers, the default).
 * state: '' | 'selected' (lifted, lit frame) | 'picked' (a leaf-green frame and a tick: already in the deck; the art is
 * never faded) | 'locked' (dark, `lockText`) | 'empty' (a dashed slot, `emptyText`). A card with onClick / act is a
 * button. `starIcon` = () => a star picture node.
 * Opt-in options (a card without them looks as before): `plate` (the name on its own plate UNDER the picture, target 25)
 * · `tagIcon` (a picture node before the tag text: element / role) · `plus` (a small green add mark at the picture's
 * corner; on an 'empty' card it is the big plus of a tappable slot, which then takes the tap like any card) · `dot` (a red
 * "new" dot) · `bob` (a slow lift: "put it here") · the class `ui-bc-pop` (the kit's short pop-in, added by the caller).
 */
export function beastCard(data = {}) {
  const el = document.createElement('article');
  const face = part('ui-bc-face');
  const art = part('ui-bc-art');
  const tag = part('ui-bc-tag');
  const badge = part('ui-bc-badge');
  const gem = part('ui-bc-gem');
  const name = part('ui-bc-name', 'p');
  const nums = part('ui-bc-nums');
  const pow = part('ui-bc-pow');
  const hp = part('ui-bc-hp');
  const atk = part('ui-bc-atk');
  const tick = part('ui-bc-tick');
  tick.textContent = '✓';
  const plus = part('ui-bc-plus');
  plus.textContent = '+';
  plus.setAttribute('aria-hidden', 'true');
  const dot = part('ui-bc-dot');
  dot.setAttribute('aria-hidden', 'true');
  const tagIco = part('ui-bc-tag-ico');
  const tagTxt = part('ui-bc-tag-txt');
  tag.append(tagTxt);
  const lock = part('ui-bc-lock');
  const star = stars({ ring: true, size: 'sm' });
  star.el.classList.add('ui-bc-stars');
  gem.setAttribute('aria-hidden', 'true');
  tick.setAttribute('aria-hidden', 'true');
  face.append(art, gem, name, nums);
  el.append(face);
  let picNode = null;
  let badgeNode = null;
  let tagNode = null;
  let hpPart = [null, null];
  let atkPart = [null, null];
  const api = view(el, (d) => {
    setUi(el, d);
    const size = SIZES.includes(d.size) ? d.size : 'md';
    const rarity = RARITY.includes(d.rarity) ? d.rarity : 'common';
    const element = ELEMENT.includes(d.element) ? d.element : '';
    const state = ['selected', 'picked', 'locked', 'empty'].includes(d.state) ? d.state : '';
    setClass(el, 'ui-bc', true);
    setAttr(el, 'data-size', size);
    setAttr(el, 'data-rarity', rarity);
    setAttr(el, 'data-el', element || null);
    setAttr(el, 'data-state', state || null);
    setAttr(el, 'data-plate', d.plate ? '' : null);
    setAttr(el, 'data-bob', d.bob ? '' : null);
    setAttr(el, 'aria-label', d.label || d.name || null);
    const pn = node(d.pic);
    if (pn) { if (picNode !== pn) { art.replaceChildren(pn); picNode = pn; } }
    else if (picNode) { art.replaceChildren(); picNode = null; }
    const sn = Math.max(0, Math.min(5, Number(d.stars) || 0));
    star.update({ value: sn, max: sn || 1, ring: true, size: 'sm', icon: d.starIcon });
    if (sn > 0) { if (star.el.parentNode !== face) face.append(star.el); } else if (star.el.parentNode) star.el.remove();
    setText(name, d.name || '');
    const tn = node(d.tagIcon);
    if (tn) { if (tagNode !== tn) { tagIco.replaceChildren(tn); tagNode = tn; } if (tagIco.parentNode !== tag) tag.prepend(tagIco); }
    else if (tagNode) { tagIco.remove(); tagNode = null; }
    if (d.tag || tn) { setText(tagTxt, d.tag || ''); if (tag.parentNode !== face) face.append(tag); } else if (tag.parentNode) tag.remove();
    const bn = node(d.badge);
    if (bn) { if (badgeNode !== bn) { badge.replaceChildren(bn); badgeNode = bn; } if (badge.parentNode !== face) face.append(badge); }
    else if (badgeNode) { badge.remove(); badgeNode = null; }
    const withNums = size === 'md' && state !== 'locked' && state !== 'empty';
    const want = [];
    if (withNums && d.power != null && d.power !== '') { setText(pow, d.power); want.push(pow); }
    else if (withNums && (d.hp != null || d.atk != null)) {
      for (const [box, icon, val, slot] of [[hp, d.hpIcon, d.hp, hpPart], [atk, d.atkIcon, d.atk, atkPart]]) {
        if (val == null || val === '') continue;
        const ic = node(icon);
        const txt = String(val);
        if (slot[0] !== ic || slot[1] !== txt || box.childNodes.length !== (ic ? 2 : 1)) {
          box.replaceChildren(...(ic ? [ic, document.createTextNode(txt)] : [document.createTextNode(txt)]));
          slot[0] = ic; slot[1] = txt;
        }
        want.push(box);
      }
    }
    if (nums.childNodes.length !== want.length || want.some((n, i) => nums.childNodes[i] !== n)) nums.replaceChildren(...want);
    if (state === 'locked') { setText(lock, d.lockText || ''); if (lock.parentNode !== face) face.append(lock); } else if (lock.parentNode) lock.remove();
    if (state === 'empty') { setText(name, d.emptyText || ''); }
    if (state === 'picked') { if (tick.parentNode !== el) el.append(tick); } else if (tick.parentNode) tick.remove();
    const mark = !!d.plus && state !== 'locked' && state !== 'picked';
    if (mark) { if (plus.parentNode !== el) el.append(plus); } else if (plus.parentNode) plus.remove();
    if (d.dot && state !== 'empty') { if (dot.parentNode !== el) el.append(dot); } else if (dot.parentNode) dot.remove();
    const clickable = !!(d.onClick || d.act) && (state !== 'empty' || !!d.plus);
    setAttr(el, 'role', clickable ? 'button' : null);
    if (clickable && el.tabIndex !== 0) el.tabIndex = 0;
    else if (!clickable && el.hasAttribute('tabindex')) el.removeAttribute('tabindex');
    setAttr(el, 'aria-pressed', clickable && state === 'selected' ? 'true' : null);
    arm(el, { ...d, act: d.act || (d.onClick ? 'beast' : null) }, clickable ? () => {
      const live = api.bag.data || {};
      if (blocked({ ...live, locked: false })) return;
      if (live.onClick) live.onClick(live.id);
    } : null);
  });
  api.update(data);
  return api;
}
