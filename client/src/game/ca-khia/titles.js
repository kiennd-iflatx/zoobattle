/**
 * A chosen Cà khịa title under a name in Sở Thú: a small plate just below the name tag (the tag is ui/hud-home.js's; it says
 * where it stood by `a.headTop`, null when it is not shown: then neither is the title). My own head has no name tag (nobody
 * labels themselves): my title stands alone where my tag would be, over the arrow. One plate per titled person near me,
 * written only when it changed. Styles .kh-tt (ui-packs/v1/features/khia.css).
 *   createTitles() → { frame(list, camera) , clear() }   list = [{ model, title: { id, tier }, me? }]
 */
import * as THREE from 'three';
import { nameTagTop, tagScale } from '../../ui/tag-anchor.js';
import { t } from '../../i18n.js';
import { titleLabel } from './rules.js';

const _v = new THREE.Vector3();

export function createTitles() {
  const layer = document.createElement('div');
  layer.className = 'kh-tts';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const plates = new Map(); // model → { el, key, tf }

  function frame(list, camera) {
    const seen = new Set(), W = window.innerWidth, H = window.innerHeight, k = tagScale(camera);
    for (const { model: a, title, me } of list) {
      const lab = titleLabel(title);
      if (!lab || !a || !a.g || (!me && a.headTop == null)) continue; // (no name tag shown there: no title either)
      _v.set(a.g.position.x, a.g.position.y + nameTagTop(a, !!me), a.g.position.z).project(camera);
      if (_v.z > 1 || _v.z < -1) continue;
      let p = plates.get(a);
      if (!p) { p = { el: document.createElement('div'), key: '', tf: '' }; p.el.className = 'kh-tt'; layer.append(p.el); plates.set(a, p); }
      const key = `${lab.key}|${lab.tier}`;
      if (p.key !== key) { p.key = key; p.el.textContent = t(lab.key); p.el.className = `kh-tt kh-tier-${lab.tier}`; }
      const tf = `translate(${((_v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - _v.y) / 2 * H).toFixed(1)}px) translate(-50%, ${me ? '-100%' : '0'}) scale(${k.toFixed(2)})`; // (mine: standing on that spot, others': under their tag)
      if (p.tf !== tf) { p.tf = tf; p.el.style.transform = tf; }
      if (p.el.hidden) p.el.hidden = false;
      seen.add(a);
    }
    for (const [a, p] of plates) {
      if (seen.has(a)) continue;
      if (a.g && a.g.parent) { if (!p.el.hidden) p.el.hidden = true; } else { p.el.remove(); plates.delete(a); }
    }
  }
  function clear() { for (const p of plates.values()) p.el.remove(); plates.clear(); }
  return { frame, clear, dispose() { clear(); layer.remove(); } };
}
