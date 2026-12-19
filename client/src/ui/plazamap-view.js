/**
 * Zoo map (Bản đồ Sở Thú, target 22, contract 22). Pure view: no game, sound, storage or network.
 * The map picture is the game's canvas (129 : 97, passed in `picture`); the view only places it, keeps its
 * shape and puts on it: the spots (round chip + cream name plate), the friends (green dot + name tag), the
 * moment (gold chip + gold plate), the race rings and racers, and my red dot. Positions are % of the picture,
 * as the game computes them from the room's real layout.
 * Name plates are laid out by the view (contract "label placement"): under the chip, else above, left, right,
 * above-left, above-right, always inside the picture, never over another chip or plate. The layout runs when
 * the spots or the picture size change, never when only `you`, friends or racers move.
 *
 * createPlazaMapView({ t, tn, icon, close, goSpot, goFriend, goMoment }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { arm, setAttr, setClass, setText } from '../ui2/live.js';
import { iconUrl, loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { pillEl } from '../ui2/list.js';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
};

/* A point on the picture: the box is as big as the picture and moved by its own size, so a % moves it by that
   % of the picture (transform only: racers glide between updates without a layout animation). */
const MOVED = new WeakMap(); // the last transform written on a node (no read-back of the style)
function moveTo(n, v) {
  if (MOVED.get(n) === v) return;
  MOVED.set(n, v);
  n.style.transform = v;
}
function place(box, left, top) {
  moveTo(box, 'translate(' + num(left) + '%, ' + num(top) + '%)');
}

const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};

export function createPlazaMapView({ t, tn, icon, close, goSpot, goFriend, goMoment }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name || 'pin') || null : null);

  /* One walk per tap: the game closes the map at once; a refused walk keeps it open, so a short guard only
     swallows the second tap of a double tap. */
  let lastGo = 0;
  const go = (fn, arg) => {
    const now = Date.now();
    if (now - lastGo < 400) return;
    lastGo = now;
    fire(fn, arg);
  };

  /* Picture frame and its layers (bottom to top): picture, race rings, spots, plates, moment, friends,
     racers, me. */
  const map = el('div', 'pm-map');
  const picBox = el('div', 'pm-pic');
  const rings = el('div', 'pm-layer pm-rings');
  const chips = el('div', 'pm-layer pm-chips');
  const plates = el('div', 'pm-layer pm-plates');
  const momentLayer = el('div', 'pm-layer pm-momentl');
  const friendLayer = el('div', 'pm-layer pm-friends');
  const racerLayer = el('div', 'pm-layer pm-racers');
  const meBox = el('div', 'pm-at pm-me-at');
  const meDot = el('span', 'pm-me');
  meBox.append(meDot);
  meBox.setAttribute('aria-hidden', 'true');
  map.append(picBox, rings, chips, plates, momentLayer, friendLayer, racerLayer, meBox);

  const hint = el('p', 'pm-hint');
  hint.textContent = t('plaza.map.tapHint');
  const body = el('div', 'pm-body');
  body.append(map, hint);

  const frame = panel({
    kind: 'full',
    fit: 'content',
    ui: 'plazamap',
    closeUi: 'plazamap-close',
    title: t('plaza.mapTitle'),
    titleIcon: iconUrl('map'),
    closeLabel: t('plaza.mapClose'),
    onClose: () => fire(close),
    body: [body],
  });
  frame.el.classList.add('pm-panel');

  /* ---------- spots ---------- */
  const spots = new Map(); // id -> { at, chip, ico, plate, name, sub, data }
  let order = [];

  function makeSpot(id) {
    const at = el('div', 'pm-at');
    const chip = el('button', 'pm-spot');
    chip.type = 'button';
    const face = el('span', 'pm-chip');
    const ico = el('span', 'pm-ico');
    ico.setAttribute('aria-hidden', 'true');
    face.append(ico);
    chip.append(face);
    at.append(chip);
    const plate = pillEl('button', 'pm-plate');
    plate.type = 'button';
    plate.tabIndex = -1;
    const name = el('span', 'pm-name');
    const sub = pillEl('span', 'pm-sub');
    sub.hidden = true;
    plate.append(name, sub);
    const tap = () => go(goSpot, id);
    arm(chip, { act: 'spot', id, ui: 'plazamap-spot' }, tap);
    arm(plate, { act: 'spot', id }, tap);
    return { at, chip, ico, plate, name, sub, data: null, iconName: null };
  }

  /* The stage's sub word: a ready string, or { on } / { n } / { h, m } / { h } formatted here. */
  function subText(s) {
    const v = s && s.sub;
    if (v == null || v === '') return '';
    if (typeof v === 'string') return v;
    if (v.on) return t('plaza.map.wildOn');
    if (v.h != null && v.m != null) return t('plaza.map.wildSoonHm', { h: v.h, m: v.m });
    if (v.h != null) return t('plaza.map.wildSoonH', { h: v.h });
    if (v.n != null) return t('plaza.map.wildSoon', { n: v.n });
    return '';
  }

  /** Returns true when a plate's size may have changed (the plates must be laid out again). */
  function writeSpot(s, d) {
    const prev = s.data || {};
    let moved = !s.data;
    const label = d.label == null ? '' : String(d.label);
    const sub = subText(d);
    const subOn = !!(d.subOn || (d.sub && d.sub.on));
    if (s.iconName !== (d.icon || 'pin')) {
      s.iconName = d.icon || 'pin';
      const n = pic(s.iconName);
      s.ico.replaceChildren(...(n ? [n] : []));
    }
    if (prev.left !== d.left || prev.top !== d.top) { place(s.at, d.left, d.top); moved = true; }
    setClass(s.chip, 'pm-zone', String(d.id).startsWith('zone_'));
    if (s.name.textContent !== label) { setText(s.name, label); moved = true; }
    const tip = t('plaza.map.go', { name: label });
    setAttr(s.chip, 'aria-label', tip);
    setAttr(s.chip, 'title', tip);
    setAttr(s.plate, 'title', tip);
    if (s.sub.textContent !== sub) { setText(s.sub, sub); moved = true; }
    if (s.sub.hidden !== !sub) { s.sub.hidden = !sub; moved = true; }
    setClass(s.sub, 'is-on', subOn);
    s.data = { left: d.left, top: d.top };
    return moved;
  }

  function updateSpots(list) {
    const seen = new Set();
    let relayout = false;
    const next = [];
    for (const d of Array.isArray(list) ? list : []) {
      if (!d || d.id == null || seen.has(String(d.id))) continue;
      const id = String(d.id);
      seen.add(id);
      let s = spots.get(id);
      if (!s) { s = makeSpot(id); spots.set(id, s); relayout = true; }
      if (writeSpot(s, d)) relayout = true;
      next.push(id);
    }
    for (const [id, s] of spots) {
      if (seen.has(id)) continue;
      s.at.remove();
      s.plate.remove();
      spots.delete(id);
      relayout = true;
    }
    const sameOrder = next.length === order.length && next.every((id, i) => order[i] === id);
    if (!sameOrder) {
      order = next;
      const ats = next.map((id) => spots.get(id).at);
      const ps = next.map((id) => spots.get(id).plate);
      if (!(chips.childNodes.length === ats.length && ats.every((n, i) => chips.childNodes[i] === n))) chips.replaceChildren(...ats);
      if (!(plates.childNodes.length === ps.length && ps.every((n, i) => plates.childNodes[i] === n))) plates.replaceChildren(...ps);
    }
    return relayout;
  }

  /* ---------- moment ---------- */
  const momentAt = el('div', 'pm-at');
  const momentChip = el('button', 'pm-spot pm-moment');
  momentChip.type = 'button';
  const momentFace = el('span', 'pm-chip');
  const momentIco = el('span', 'pm-ico');
  momentIco.setAttribute('aria-hidden', 'true');
  momentFace.append(momentIco);
  momentChip.append(momentFace);
  momentAt.append(momentChip);
  const momentPlate = pillEl('button', 'pm-plate pm-plate-moment');
  momentPlate.type = 'button';
  momentPlate.tabIndex = -1;
  const momentName = el('span', 'pm-name');
  momentPlate.append(momentName);
  const momentTap = () => go(goMoment);
  arm(momentChip, { act: 'moment', ui: 'plazamap-moment' }, momentTap);
  arm(momentPlate, { act: 'moment' }, momentTap);
  let momentLast = null;
  let starOn = false;

  /** Returns true when the moment's plate must be placed again. */
  function updateMoment(m) {
    const on = !!(m && typeof m === 'object');
    if (!on) {
      if (momentLast) {
        momentAt.remove();
        momentPlate.remove();
        momentLast = null;
      }
      return false;
    }
    let again = !momentLast;
    if (!starOn) {
      const n = pic('star');
      momentIco.replaceChildren(...(n ? [n] : []));
      starOn = true;
    }
    if (!momentAt.parentNode) momentLayer.append(momentAt, momentPlate);
    const label = m.label == null ? '' : String(m.label);
    if (!momentLast || momentLast.left !== m.left || momentLast.top !== m.top) { place(momentAt, m.left, m.top); again = true; }
    if (momentName.textContent !== label) { setText(momentName, label); again = true; }
    const tip = t('plaza.map.moment', { name: label });
    setAttr(momentChip, 'aria-label', tip);
    setAttr(momentChip, 'title', tip);
    setAttr(momentPlate, 'title', tip);
    momentLast = { left: m.left, top: m.top };
    return again;
  }

  /* ---------- friends (keyed by id; they move twice a second, plates do not follow them) ---------- */
  const friends = new Map();
  let friendOrder = [];
  let tagRoom = 0; // % of the picture width a name tag needs on the right of its dot (from the last layout)

  function makeFriend(id) {
    const at = el('div', 'pm-at');
    const b = el('button', 'pm-friend');
    b.type = 'button';
    const dot = el('span', 'pm-fdot');
    dot.setAttribute('aria-hidden', 'true');
    const tag = el('span', 'pm-ftag');
    b.append(dot, tag);
    at.append(b);
    arm(b, { act: 'friend', id, ui: 'plazamap-friend' }, () => go(goFriend, id));
    return { at, b, tag, last: null };
  }

  function flipFriend(f) {
    if (!f.last) return;
    setClass(f.b, 'is-flip', tagRoom > 0 && num(f.last.left) + tagRoom > 100);
  }

  function updateFriends(list) {
    const seen = new Set();
    const next = [];
    for (const d of Array.isArray(list) ? list : []) {
      if (!d || d.id == null || seen.has(String(d.id))) continue;
      const id = String(d.id);
      seen.add(id);
      let f = friends.get(id);
      if (!f) { f = makeFriend(id); friends.set(id, f); }
      const name = d.name == null ? '' : String(d.name);
      const last = f.last || {};
      if (last.left !== d.left || last.top !== d.top) place(f.at, d.left, d.top);
      if (last.name !== name) {
        setText(f.tag, name);
        const tip = t('plaza.map.go', { name });
        setAttr(f.b, 'aria-label', tip);
        setAttr(f.b, 'title', tip);
      }
      f.last = { left: d.left, top: d.top, name };
      flipFriend(f);
      next.push(id);
    }
    for (const [id, f] of friends) {
      if (seen.has(id)) continue;
      f.at.remove();
      friends.delete(id);
    }
    const same = next.length === friendOrder.length && next.every((id, i) => friendOrder[i] === id);
    if (!same) {
      friendOrder = next;
      const ats = next.map((id) => friends.get(id).at);
      if (!(friendLayer.childNodes.length === ats.length && ats.every((n, i) => friendLayer.childNodes[i] === n))) friendLayer.replaceChildren(...ats);
    }
  }

  /* ---------- race overlay (rings and racers keyed by their place in the lists) ---------- */
  const ringEls = [];
  const racerEls = [];
  let finishIcon = null;

  function updateRace(r) {
    const on = !!(r && typeof r === 'object');
    const ringList = on && Array.isArray(r.rings) ? r.rings : [];
    const racerList = on && Array.isArray(r.racers) ? r.racers : [];
    const next = on ? Number(r.next) : -1;
    ringList.forEach((d, i) => {
      let e = ringEls[i];
      if (!e) {
        const at = el('div', 'pm-at');
        const ring = el('span', 'pm-ring');
        const mark = el('span', 'pm-ring-n');
        ring.append(mark);
        at.append(ring);
        at.setAttribute('aria-hidden', 'true');
        e = { at, ring, mark, last: null };
        ringEls[i] = e;
      }
      if (!e.at.parentNode) rings.append(e.at);
      const last = e.last || {};
      if (last.left !== d.left || last.top !== d.top) place(e.at, d.left, d.top);
      const finish = !!d.finish;
      if (last.finish !== finish) {
        if (finish) {
          if (!finishIcon) finishIcon = pic('race');
          e.mark.replaceChildren(...(finishIcon ? [finishIcon] : []));
        } else {
          e.mark.replaceChildren(document.createTextNode(String(i + 1)));
        }
      }
      setClass(e.ring, 'is-next', i === next);
      setClass(e.ring, 'is-finish', finish);
      e.last = { left: d.left, top: d.top, finish };
    });
    for (let i = ringList.length; i < ringEls.length; i++) {
      if (ringEls[i].at.parentNode) ringEls[i].at.remove();
      ringEls[i].last = null;
    }
    racerList.forEach((d, i) => {
      let e = racerEls[i];
      if (!e) {
        const at = el('div', 'pm-at pm-glide');
        const dot = el('span', 'pm-racer');
        at.append(dot);
        at.setAttribute('aria-hidden', 'true');
        e = { at, dot, last: null };
        racerEls[i] = e;
      }
      if (!e.at.parentNode) racerLayer.append(e.at);
      const last = e.last || {};
      if (last.left !== d.left || last.top !== d.top) place(e.at, d.left, d.top);
      const rank = d.rank == null ? '' : String(d.rank);
      if (last.rank !== rank) setText(e.dot, rank);
      setClass(e.dot, 'is-me', !!d.me);
      e.last = { left: d.left, top: d.top, rank };
    });
    for (let i = racerList.length; i < racerEls.length; i++) {
      if (racerEls[i].at.parentNode) racerEls[i].at.remove();
      racerEls[i].last = null;
    }
  }

  /* ---------- me ---------- */
  let youLast = null;
  function updateYou(y) {
    const on = !!(y && typeof y === 'object');
    if (meBox.hidden !== !on) meBox.hidden = !on;
    if (!on) { youLast = null; return; }
    if (!youLast || youLast.left !== y.left || youLast.top !== y.top) place(meBox, y.left, y.top);
    youLast = { left: y.left, top: y.top };
  }

  /* ---------- plate layout ---------- */
  let placed = []; // rects of placed plates (px of the picture), for the moment's plate
  let chipRects = [];
  let size = { w: 0, h: 0 };

  function candidates(cx, cy, r, w, h, g) {
    return [
      [cx - w / 2, cy + r + g], // under
      [cx - w / 2, cy - r - g - h], // above
      [cx - r - g - w, cy - h / 2], // left
      [cx + r + g, cy - h / 2], // right
      [cx - w - r * 0.4, cy - r - g - h], // above-left
      [cx + r * 0.4, cy - r - g - h], // above-right
      [cx - w - r * 0.4, cy + r + g], // under-left
      [cx + r * 0.4, cy + r + g], // under-right
    ];
  }

  function best(cx, cy, r, w, h, g, others, W, H, pad) {
    let pick = null;
    let pickScore = Infinity;
    for (const [x0, y0] of candidates(cx, cy, r, w, h, g)) {
      const inside = x0 >= pad && y0 >= pad && x0 + w <= W - pad && y0 + h <= H - pad;
      const x = Math.min(Math.max(x0, pad), Math.max(pad, W - w - pad));
      const y = Math.min(Math.max(y0, pad), Math.max(pad, H - h - pad));
      const box = { x, y, w, h };
      let score = inside ? 0 : 1; // a clamped plate is a last resort
      for (const o of others) score += overlap(box, o) * 4;
      if (score < pickScore) { pick = box; pickScore = score; }
      if (score === 0) break;
    }
    return pick;
  }

  /* Reads first (picture size, chip size, every plate size), then writes every position. */
  function layout() {
    const W = map.clientWidth;
    const H = map.clientHeight;
    if (W < 8 || H < 8) return;
    size = { w: W, h: H };
    const probe = spots.size ? spots.values().next().value.chip.firstChild : momentFace;
    const chipSize = probe && probe.offsetWidth ? probe.offsetWidth : 0;
    const r = chipSize / 2;
    const g = Math.max(1, chipSize * 0.08);
    const pad = Math.max(2, chipSize * 0.1);
    const list = order.map((id) => spots.get(id)).filter(Boolean);
    const dims = list.map((s) => ({ w: s.plate.offsetWidth, h: s.plate.offsetHeight }));
    const mDims = momentLast ? { w: momentPlate.offsetWidth, h: momentPlate.offsetHeight } : null;
    const anyTag = friends.size ? friends.values().next().value.tag : null;
    const tagW = anyTag ? anyTag.offsetWidth + (anyTag.offsetLeft || 0) : 0;

    chipRects = [];
    for (const s of list) {
      const cx = (num(s.data.left) / 100) * W;
      const cy = (num(s.data.top) / 100) * H;
      chipRects.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    }
    if (momentLast) {
      const cx = (num(momentLast.left) / 100) * W;
      const cy = (num(momentLast.top) / 100) * H;
      chipRects.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    }
    /* Top rows first, so a plate pushed up by a neighbour below never meets one placed earlier above it. */
    const idx = list.map((s, i) => i).sort((a, b) => num(list[a].data.top) - num(list[b].data.top) || num(list[a].data.left) - num(list[b].data.left));
    placed = [];
    const out = new Array(list.length);
    for (const i of idx) {
      const s = list[i];
      const cx = (num(s.data.left) / 100) * W;
      const cy = (num(s.data.top) / 100) * H;
      const box = best(cx, cy, r, dims[i].w, dims[i].h, g, [...chipRects, ...placed], W, H, pad);
      placed.push(box);
      out[i] = box;
    }
    const mBox = momentLast && mDims ? placeMomentBox(mDims, r, g, pad) : null;
    tagRoom = tagW ? (tagW / W) * 100 : 0;

    list.forEach((s, i) => {
      moveTo(s.plate, 'translate(' + Math.round(out[i].x) + 'px, ' + Math.round(out[i].y) + 'px)');
    });
    if (mBox) writeMoment(mBox);
    for (const f of friends.values()) flipFriend(f);
  }

  function placeMomentBox(d, r, g, pad) {
    const cx = (num(momentLast.left) / 100) * size.w;
    const cy = (num(momentLast.top) / 100) * size.h;
    const own = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
    return best(cx, cy, r, d.w, d.h, g, [own, ...chipRects, ...placed], size.w, size.h, pad);
  }

  function writeMoment(box) {
    moveTo(momentPlate, 'translate(' + Math.round(box.x) + 'px, ' + Math.round(box.y) + 'px)');
  }

  /* The moment appeared or moved: place only its plate among the others (the others do not move). */
  function layoutMoment() {
    if (!momentLast || !size.w) { layout(); return; }
    const probe = momentFace;
    const r = (probe.offsetWidth || 0) / 2;
    const g = Math.max(1, r * 0.16);
    const pad = Math.max(2, r * 0.2);
    const box = placeMomentBox({ w: momentPlate.offsetWidth, h: momentPlate.offsetHeight }, r, g, pad);
    writeMoment(box);
  }

  let raf = 0;
  let want = 0; // 1 = moment only, 2 = everything
  const queue = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
  const unqueue = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  function schedule(level) {
    want = Math.max(want, level);
    if (raf) return;
    raf = queue(() => {
      raf = 0;
      const w = want;
      want = 0;
      if (w >= 2) layout();
      else if (w === 1) layoutMoment();
    });
  }

  /* Rotation / resize: the picture refits, the plates are laid out again once. */
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (map.clientWidth !== size.w || map.clientHeight !== size.h) schedule(2);
    });
    ro.observe(map);
  }

  loadFeature('plazamap').then(() => schedule(2)).catch(() => {});

  let picNode = null;
  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const p = d.picture && d.picture.nodeType ? d.picture : null;
    if (p !== picNode) {
      picNode = p;
      picBox.replaceChildren(...(p ? [p] : []));
    }
    const all = updateSpots(d.spots);
    const again = updateMoment(d.moment || null);
    updateFriends(d.friends);
    updateRace(d.race || null);
    updateYou(d.you || null);
    if (all) schedule(2);
    else if (again) schedule(1);
  }

  function destroy() {
    if (raf) unqueue(raf);
    raf = 0;
    if (ro) ro.disconnect();
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
