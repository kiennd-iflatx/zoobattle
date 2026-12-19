import { listen, nodes, setAttr, setOwn, view } from './live.js';

export const ZONES = ['tl', 'tr', 'bl', 'br', 'tc', 'bc'];

/** One HUD anchor. zone is tl, tr, bl, br, tc or bc. Children stack in the zone. */
export function anchor(zone, children) {
  const initial = zone && typeof zone === 'object' ? zone : { zone, children: children || [] };
  const el = document.createElement('div');
  const unlisten = listen(el);
  let own = [];
  let prevZone = '';
  const api = view(el, (data) => {
    setAttr(el, 'data-ui', data.ui || null);
    const z = data.zone || 'tl';
    const drop = prevZone && prevZone !== z ? ['ui-anchor-' + prevZone] : [];
    own = setOwn(el, own.concat(drop), ['ui-anchor', 'ui-anchor-' + z]);
    prevZone = z;
    if (el.dataset.zone !== z) el.dataset.zone = z;
    const kids = nodes(data.children);
    const sameKids = el.childNodes.length === kids.length && kids.every((n, i) => el.childNodes[i] === n);
    if (!sameKids) el.replaceChildren(...kids);
  });
  api.update(initial);
  api.destroy = () => { unlisten(); };
  return api;
}
