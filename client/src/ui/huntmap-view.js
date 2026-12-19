/**
 * Hunting map (target 24, contract 24): 11 regions going up, 121 homes, chests, the home picked and Đánh.
 * Pure view: no game, sound, storage or network. Texts come from `t`; pictures come in as nodes (the pins'
 * `picture`, `figure`, `hostFace`) or from `pictureOf(beastId)`; every action goes out through a callback.
 *
 * createHuntMapView({ t, tn, icon, pictureOf, close, pickNode, closeCard, fight, hunt, freeHunt, openChest,
 *   hintTap, regionTap, popClose }) -> { el, update(data), show(id), destroy() }
 *
 * data = { told, regions: [Region x11] (index 0 = first, drawn at the bottom), totalStars: {have, of},
 *   next: null | {node, region (index), done, of}, hints: [{comboId, beastName, node, regionId, n?, boss?}],
 *   have: [beastId], figure: Node, hostFace: Node, selected: nodeId|null, card: nodeId|null, pending: bool,
 *   look: chestId|null, pop: {coins, xp, beast?: {id, name}}|null, won: {from: nodeId, stars: [0..2]}|null }
 * Region = { id, tint, bg, bgThumb, stars, of, state: done|here|locked, spots: [[x, y] x11], chestAt: [[x, y] x3],
 *   nodes: [{id, i, boss, target, targetName, m, state: done|now|locked, open, row, goals: [{kind, text, tip, got}],
 *   picture?}], chests: [{id, k, need, open, got}] }   (x, y in % of the region from the left / from the top)
 * Layout: portrait = map column + bottom card; landscape = map column + the picked home at the right (DECIDED,
 * from 640 px); desktop (scr-desk) = journey list at the left as well.
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { tabs } from '../ui2/tabs.js';
import { hint, reward } from '../ui2/kit.js';
import { arm, node, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { pillEl, rowEl } from '../ui2/list.js';
import { avatarEl } from '../ui2/widgets.js';

const POP_MS = 4500;
const SVG = 'http://www.w3.org/2000/svg';

function put(box, child) {
  const n = node(child);
  if (n && n.nodeType) {
    if (box.firstChild !== n || box.childNodes.length !== 1) box.replaceChildren(n);
  } else if (box.firstChild) box.replaceChildren();
}

function setKids(box, kids) {
  if (box.childNodes.length !== kids.length || kids.some((k, i) => box.childNodes[i] !== k)) box.replaceChildren(...kids);
}

function setVar(n, name, value) {
  const v = value == null ? '' : String(value);
  if (n.style.getPropertyValue(name) !== v) {
    if (v) n.style.setProperty(name, v);
    else n.style.removeProperty(name);
  }
}

function family(n, prefix, value) {
  const want = value ? prefix + value : '';
  for (const c of [...n.classList]) if (c.startsWith(prefix) && c !== want) n.classList.remove(c);
  if (want) setClass(n, want, true);
}

/**
 * The trail of one region as the old map drew it (refactor_v1 map.js trail): a Catmull-Rom curve through every home, entering
 * from below and leaving upward straight at x 50 (so the regions join), a bend halfway between two homes (a seeded wobble: the
 * same every time), each stretch a little wider or narrower (`g`, 0.86-1.14). In the region's 100 x 150 box; `r` seeds the wobble.
 * Returns one { d, g } per stretch from home to home.
 */
function trailStretches(r, pts) {
  const rnd = (k) => { const v = Math.sin((r + 1) * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const all = [];
  pts.forEach((p, i) => {
    all.push(p);
    const q = pts[i + 1];
    if (!q) return;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    const w = (rnd(i) - 0.5) * Math.min(7, len * 0.18);
    all.push([(p[0] + q[0]) / 2 - (dy / len) * w, (p[1] + q[1]) / 2 + (dx / len) * w]);
  });
  const P = [[50, 162], ...all, [50, -12]];
  const f = (n) => n.toFixed(2);
  const out = [];
  for (let s = 0; s < pts.length - 1; s++) {
    let d = '';
    for (let k = 2 * s; k < 2 * s + 2; k++) {
      const [p0, p1, p2, p3] = [P[k], P[k + 1], P[k + 2], P[k + 3]];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += (k === 2 * s ? 'M' + f(p1[0]) + ' ' + f(p1[1]) : '') + 'C' + [c1, c2, p2].map((q) => f(q[0]) + ' ' + f(q[1])).join(' ');
    }
    out.push({ d, g: 0.86 + rnd(s + 50) * 0.28 });
  }
  return out;
}

export function createHuntMapView({
  t,
  tn,
  icon,
  pictureOf,
  close,
  pickNode,
  closeCard,
  fight,
  hunt,
  freeHunt,
  openChest,
  hintTap,
  regionTap,
  popClose,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const beastPic = (id, name) => {
    const n = typeof pictureOf === 'function' ? pictureOf(id) : null;
    if (n && n.nodeType) return n;
    const tile = el('span', 'hm-letter', String(name || id || '?').slice(0, 1).toUpperCase());
    return tile;
  };
  let last = {};
  let dead = false;
  let pressed = false;
  let placed = false;
  let popTimer = 0;
  let popSig = '';
  let wonSig = '';
  let lookSig = '';
  let selSig = '';
  let raf = 0;
  const nodes = new Map();      // node id -> { data, region index, pin api }
  const regionEls = [];

  /* ---------- the board: one scroller, 11 regions stacked (region 0 at the bottom) ---------- */
  const scroller = el('div', 'hm-scroll');
  const board = el('div', 'hm-board');
  scroller.append(board);
  arm(scroller, { act: 'board' }, (e) => {
    if (e && e.target && e.target.closest && e.target.closest('.hm-pin, .hm-chest, .hm-tab')) return;
    if (last.card && !land()) fire(closeCard);
  });

  function regionOf(r) {
    let g = regionEls[r];
    if (g) return g;
    const box = el('div', 'hm-region');
    const ground = el('div', 'hm-ground');
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'hm-road');
    svg.setAttribute('viewBox', '0 0 100 150');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const pick = () => fire(regionTap, r);
    const tab = tabs({ className: 'ui-tabs-region hm-tab', act: 'region', items: [], onPick: pick });
    const starIco = pic('star');
    const layer = el('div', 'hm-layer');
    box.append(ground, svg, layer, tab.el);
    g = { el: box, ground, svg, tab, pick, starIco, layer, pathSig: '', pins: new Map(), chests: new Map() };
    regionEls[r] = g;
    return g;
  }

  function pinOf(g, id) {
    let p = g.pins.get(id);
    if (p) return p;
    const b = el('button', 'hm-pin');
    b.type = 'button';
    const ribbon = el('span', 'hm-ribbon');
    const face = avatarEl('span', 'hm-face');
    const lock = el('span', 'hm-lock');
    put(lock, pic('lock'));
    const num = el('span', 'hm-num');
    const stars = el('span', 'hm-pstars');
    const starEls = [0, 1, 2].map(() => {
      const s = el('span', 'hm-pstar');
      put(s, pic('star'));
      stars.append(s);
      return s;
    });
    b.append(ribbon, face, lock, num, stars);
    arm(b, { act: 'pin', id, ui: 'huntmap-pin' }, () => fire(pickNode, id));
    p = { el: b, ribbon, face, lock, num, starEls, picSet: null };
    g.pins.set(id, p);
    return p;
  }

  function chestOf(g, id) {
    let c = g.chests.get(id);
    if (c) return c;
    const b = el('button', 'hm-chest');
    b.type = 'button';
    const ico = el('span', 'hm-chest-ico');
    put(ico, pic('chest'));
    const need = el('span', 'hm-need');
    const needStar = el('span', 'hm-ico');
    put(needStar, pic('star'));
    const needNum = el('span', 'hm-need-num');
    need.append(needStar, needNum);
    b.append(ico, need);
    arm(b, { act: 'chest', id, ui: 'huntmap-chest' }, () => fire(openChest, id));
    c = { el: b, need, needNum };
    g.chests.set(id, c);
    return c;
  }

  const figure = el('span', 'hm-fig');
  figure.setAttribute('aria-hidden', 'true');

  function regionName(id) { return t('duelmap.region_' + id); }

  function paintBoard(d) {
    const regions = Array.isArray(d.regions) ? d.regions : [];
    const told = !!d.told;
    setVar(board, '--hm-n', regions.length || 1);
    nodes.clear();
    const els = [];
    regions.forEach((rg, r) => {
      const g = regionOf(r);
      els.push(g.el);
      setVar(g.el, '--hm-r', regions.length - 1 - r);
      setVar(g.el, '--hm-tint', rg.tint || '');
      family(g.el, 'hm-reg-', rg.state || 'locked');
      setClass(g.el, 'hm-last', r === 0); /* nothing below: its ground ends at its own bottom */
      setClass(g.el, 'hm-cap', r === regions.length - 1); /* nothing above: its ground starts at its own top */
      const bg = rg.bg ? 'url("' + String(rg.bg).replace(/"/g, '%22') + '")' : '';
      setVar(g.ground, '--hm-bg', bg);
      setClass(g.ground, 'hm-painted', !!bg);
      const score = (rg.stars | 0) + '/' + (rg.of | 0);
      g.tab.update({
        className: 'ui-tabs-region hm-tab', act: 'region', onPick: g.pick,
        items: [{ id: String(r), ui: 'huntmap-region', label: regionName(rg.id), title: regionName(rg.id) + ' \u00b7 ' + score, meta: { text: score, icon: g.starIco } }],
      });
      if (g.tab.el.hidden !== !told) g.tab.el.hidden = !told;
      const spots = Array.isArray(rg.spots) ? rg.spots : [];
      const pts = [[50, 150], ...spots.map((s) => [Number(s[0]) || 0, (Number(s[1]) || 0) * 1.5]), [50, 0]];
      const sig = pts.map((p) => p.join(',')).join(';');
      if (sig !== g.pathSig) {
        g.pathSig = sig;
        const stretches = trailStretches(r, pts);
        const paths = [];
        for (const c of ['hm-road-edge', 'hm-road-way', 'hm-road-dots']) { /* edges first, then the way, then the pebbles: the joins of two stretches stay clean */
          for (const st of stretches) {
            const p = document.createElementNS(SVG, 'path');
            p.setAttribute('class', c);
            p.setAttribute('vector-effect', 'non-scaling-stroke');
            p.setAttribute('d', st.d);
            p.style.setProperty('--hm-g', st.g.toFixed(2));
            paths.push(p);
          }
        }
        g.svg.replaceChildren(...paths);
      }
      const kids = [];
      const list = told && Array.isArray(rg.nodes) ? rg.nodes : [];
      const seen = new Set();
      list.forEach((n, k) => {
        const p = pinOf(g, n.id);
        seen.add(n.id);
        nodes.set(n.id, { data: n, r, pin: p });
        paintPin(p, n, rg, spots[n.i != null ? n.i : k] || [50, 50], d);
        kids.push(p.el);
      });
      for (const id of [...g.pins.keys()]) if (!seen.has(id)) g.pins.delete(id);
      const chests = told && Array.isArray(rg.chests) ? rg.chests : [];
      const seenC = new Set();
      chests.forEach((c, k) => {
        const ch = chestOf(g, c.id);
        seenC.add(c.id);
        const at = (rg.chestAt || [])[c.k != null ? c.k : k] || [80, 50];
        setVar(ch.el, '--hm-x', at[0]);
        setVar(ch.el, '--hm-y', at[1]);
        const state = c.got ? 'got' : c.open ? 'ready' : 'locked';
        family(ch.el, 'hm-ch-', state);
        setClass(ch.el, 'hm-look', d.look === c.id);
        setText(ch.needNum, state === 'locked' ? String(c.need | 0) : '');
        if (ch.need.hidden !== (state !== 'locked')) ch.need.hidden = state !== 'locked';
        setAttr(ch.el, 'aria-label', state === 'got' ? t('duelmap.chestGot')
          : state === 'ready' ? t('duelmap.chestReady') : t('duelmap.chestNeed', { n: c.need | 0 }));
        kids.push(ch.el);
      });
      for (const id of [...g.chests.keys()]) if (!seenC.has(id)) g.chests.delete(id);
      const nowHere = told && list.find((n) => n.state === 'now');
      if (nowHere && d.figure) kids.push(figure);
      setKids(g.layer, kids);
    });
    setKids(board, els);
    /* the figure stands beside the "now" pin, on the side with more room */
    const now = [...nodes.values()].find((x) => x.data.state === 'now');
    put(figure, now ? d.figure : null);
    if (now) {
      const rg = regions[now.r];
      const at = (rg.spots || [])[now.data.i] || [50, 50];
      setVar(figure, '--hm-x', at[0]);
      setVar(figure, '--hm-y', at[1]);
      setClass(figure, 'hm-fig-left', Number(at[0]) > 50);
    }
  }

  function paintPin(p, n, rg, at, d) {
    setVar(p.el, '--hm-x', at[0]);
    setVar(p.el, '--hm-y', at[1]);
    family(p.el, 'hm-pin-', n.state || 'locked');
    setClass(p.el, 'hm-boss', !!n.boss);
    setClass(p.el, 'hm-sel', d.selected === n.id || (d.card === n.id && !land()));
    if (p.picSet !== n.target) {
      p.picSet = n.target;
      put(p.face, n.picture && n.picture.nodeType ? n.picture : beastPic(n.target, n.targetName));
    } else if (n.picture && n.picture.nodeType) put(p.face, n.picture);
    setText(p.num, n.boss ? '' : String((n.i | 0) + 1));
    if (p.num.hidden !== !!n.boss) p.num.hidden = !!n.boss;
    setText(p.ribbon, n.boss ? t('duelmap.bossTag') + ' ' + (n.targetName || '') : '');
    if (p.ribbon.hidden !== !n.boss) p.ribbon.hidden = !n.boss;
    const locked = n.state === 'locked';
    if (p.lock.hidden !== !locked) p.lock.hidden = !locked;
    const m = n.m | 0;
    p.starEls.forEach((s, i) => setClass(s, 'hm-got', !!(m & (1 << i))));
    const place = n.boss ? t('duelmap.boss_' + rg.id) : t('duelmap.where', { region: regionName(rg.id), n: (n.i | 0) + 1 });
    setAttr(p.el, 'aria-label', place + ' · ' + (n.targetName || ''));
  }

  /* ---------- the picked home: head, picture, target, three goals, note, Đánh ---------- */
  const detail = el('section', 'hm-detail');
  const dHead = el('div', 'hm-dhead');
  const dPlace = el('span', 'hm-plaque');
  const dX = button({ kind: 'icon', glyph: '\u2715', label: t('duel.close'), className: 'hm-dx', ui: 'huntmap-card-close', act: 'card-close', onClick: () => fire(closeCard) });
  dHead.append(dPlace, dX.el);
  const dHost = el('span', 'hm-host');
  const dBody = el('div', 'hm-dbody');
  const dPic = avatarEl('span', 'hm-dpic');
  const dInfo = el('div', 'hm-dinfo');
  const dLabel = el('span', 'hm-dlabel', t('duelmap.target'));
  const dName = el('span', 'hm-dname');
  const dGoals = el('ul', 'hm-goals');
  const goalRows = [0, 1, 2].map(() => {
    const li = el('li', 'hm-goal');
    const s = el('span', 'hm-gstar');
    put(s, pic('star'));
    const txt = el('span', 'hm-gtext');
    const main = el('span', 'hm-gmain');
    const tip = el('span', 'hm-gtip');
    txt.append(main, tip);
    li.append(s, txt);
    dGoals.append(li);
    return { li, main, tip };
  });
  dInfo.append(dLabel, dName, dGoals);
  dBody.append(dPic, dInfo);
  const dNote = hint({ text: '' });
  dNote.el.classList.add('hm-note');
  const fightData = (n, d) => {
    const ok = !!(n && n.open && n.state !== 'locked');
    return {
      kind: 'gold', label: t('duelmap.fight'), icon: dPaw, className: 'hm-go', ui: 'huntmap-fight', act: 'fight',
      disabled: !ok, busy: ok && (!!d.pending || pressed),
      onClick: () => {
        const cur = shownNode();
        if (pressed || last.pending || !cur || !cur.open || cur.state === 'locked') return;
        pressed = true;
        dGo.update(fightData(cur, last));
        fire(fight, cur.id);
      },
    };
  };
  const dPaw = pic('pawprint');
  const dGo = button(fightData(null, {}));
  /* wide screens only: lacking Linh Thú of the region, and the set hints */
  const dExtra = el('div', 'hm-dextra');
  const lackTitle = el('p', 'hm-dsub', t('duelmap.lacking'));
  const lackRow = el('div', 'hm-lack');
  const lackNone = el('p', 'hm-dnone', t('duelmap.lackNone'));
  const hintTitle = el('p', 'hm-dsub', t('duelmap.hintsTitle'));
  const sideHints = el('div', 'hm-shints');
  dExtra.append(lackTitle, lackRow, lackNone, hintTitle, sideHints);
  const dScroll = el('div', 'hm-dscroll');
  dScroll.append(dHost, dBody, dNote.el, dExtra);
  detail.append(dHead, dScroll, dGo.el);
  let dShown = '';
  const lackPics = new Map();

  function shownNode() {
    const id = land() ? (last.selected || nowId(last)) : last.card;
    const x = id ? nodes.get(id) : null;
    return x ? x.data : null;
  }
  function nowId(d) {
    for (const x of nodes.values()) if (x.data.state === 'now') return x.data.id;
    const regions = Array.isArray(d.regions) ? d.regions : [];
    const lastR = regions[regions.length - 1];
    const lastN = lastR && Array.isArray(lastR.nodes) ? lastR.nodes[lastR.nodes.length - 1] : null;
    return lastN ? lastN.id : null;
  }

  function paintDetail(d) {
    const n = shownNode();
    const x = n ? nodes.get(n.id) : null;
    const rg = x && Array.isArray(d.regions) ? d.regions[x.r] : null;
    const showCard = !land() && !!n;
    setClass(cardBox, 'hm-open', showCard);
    if (cardBox.hidden !== !showCard) cardBox.hidden = !showCard;
    if (foot.hidden !== showCard) foot.hidden = showCard;
    if (detail.hidden !== !n) detail.hidden = !n;
    if (!n || !rg) return;
    setVar(detail, '--hm-tint', rg.tint || '');
    setText(dPlace, n.boss ? t('duelmap.boss_' + rg.id) : t('duelmap.where', { region: regionName(rg.id), n: (n.i | 0) + 1 }));
    if (dShown !== n.id + '|' + n.target) {
      dShown = n.id + '|' + n.target;
      put(dPic, beastPic(n.target, n.targetName));
    }
    setText(dName, n.targetName || '');
    const goals = Array.isArray(n.goals) ? n.goals : [];
    goalRows.forEach((g, i) => {
      const go = goals[i];
      if (g.li.hidden !== !go) g.li.hidden = !go;
      if (!go) return;
      setClass(g.li, 'hm-got', !!go.got);
      setText(g.main, go.text || '');
      const tip = !go.got && go.kind !== 'win' && go.tip ? go.tip : '';
      setText(g.tip, tip);
      if (g.tip.hidden !== !tip) g.tip.hidden = !tip;
    });
    const locked = n.state === 'locked' || !n.open;
    const note = locked ? t('duelmap.locked') : n.state !== 'done' && (n.row | 0) > 0 ? t('duelmap.weaker') : '';
    dNote.update({ text: note, tone: locked ? 'bad' : '' });
    if (dNote.el.hidden !== !note) dNote.el.hidden = !note;
    put(dHost, d.hostFace || null);
    if (dHost.hidden !== !d.hostFace) dHost.hidden = !d.hostFace;
    /* lacking row: the region's prize beasts (and its Trùm) the player does not own */
    const have = new Set(Array.isArray(d.have) ? d.have : []);
    const lack = [];
    const seenB = new Set();
    for (const m of rg.nodes || []) {
      if (!m.target || seenB.has(m.target) || have.has(m.target)) continue;
      seenB.add(m.target);
      lack.push(m);
    }
    const lackEls = lack.map((m) => {
      let p = lackPics.get(m.target);
      if (!p) {
        p = avatarEl('span', 'hm-lackpic');
        p.append(beastPic(m.target, m.targetName));
        lackPics.set(m.target, p);
      }
      setAttr(p, 'title', m.targetName || null);
      return p;
    });
    setKids(lackRow, lackEls);
    if (lackRow.hidden !== !lack.length) lackRow.hidden = !lack.length;
    if (lackNone.hidden !== !!lack.length) lackNone.hidden = !!lack.length;
    const hints = Array.isArray(d.hints) ? d.hints : [];
    if (hintTitle.hidden !== !hints.length) hintTitle.hidden = !hints.length;
    paintHintList(sideHints, sideHintEls, hints, 'huntmap-side-hint');
    dGo.update(fightData(n, d));
  }

  /* ---------- hints (chips at the top of the column; on wide screens also in the right panel) ---------- */
  const hintBox = el('div', 'hm-hints');
  const hintEls = [];
  const sideHintEls = [];
  function hintText(h) {
    const where = h.boss
      ? t('duelmap.boss_' + h.regionId)
      : t('duelmap.where', { region: regionName(h.regionId), n: h.n });
    return t('duelmap.hint', { combo: t('duel.combo_' + h.comboId), beast: h.beastName || '', where });
  }
  function paintHintList(box, store, hints, ui) {
    while (store.length < hints.length) {
      const k = store.length;
      const b = rowEl('card', 'button', 'hm-hint');
      b.type = 'button';
      const ico = pic('sparkle');
      const line = hint({ icon: ico, text: '' });
      b.append(line.el);
      const item = { el: b, line, ico, node: null };
      arm(b, { act: 'hint', id: String(k), ui }, () => { if (item.node) fire(hintTap, item.node); });
      store.push(item);
    }
    hints.forEach((h, i) => {
      store[i].node = h.node;
      store[i].line.update({ icon: store[i].ico, text: hintText(h) });
    });
    setKids(box, store.slice(0, hints.length).map((x) => x.el));
  }

  /* ---------- stars chip, chest pop-up, bottom card, foot bar ---------- */
  const chip = pillEl('span', 'hm-stars');
  const chipStar = el('span', 'hm-ico');
  put(chipStar, pic('star'));
  const chipNum = el('span', 'hm-stars-num');
  chip.append(chipStar, chipNum);
  setAttr(chip, 'title', t('duelmap.stars'));

  const pop = el('button', 'hm-pop');
  pop.type = 'button';
  const popChest = el('span', 'hm-pop-chest');
  put(popChest, pic('chest'));
  const coinIco = pic('coin');
  const popCoins = reward({ tone: 'coin', icon: coinIco, text: '' });
  const popXp = reward({ tone: 'xp', text: '' });
  const popBeast = el('span', 'hm-pop-beast');
  const popBeastPic = el('span', 'hm-pop-pic');
  const popBeastText = el('span', '');
  popBeast.append(popBeastPic, popBeastText);
  pop.append(popChest, popCoins.el, popXp.el, popBeast);
  arm(pop, { act: 'pop', ui: 'huntmap-pop' }, () => fire(popClose));

  function paintPop(d) {
    const p = d.pop && typeof d.pop === 'object' ? d.pop : null;
    if (pop.hidden !== !p) pop.hidden = !p;
    const sig = p ? [p.coins, p.xp, p.beast && p.beast.id].join('|') : '';
    if (sig === popSig) return;
    popSig = sig;
    if (popTimer) clearTimeout(popTimer);
    popTimer = 0;
    if (!p) return;
    popCoins.update({ tone: 'coin', icon: coinIco, text: p.coins == null ? '' : String(p.coins) });
    popXp.update({ tone: 'xp', text: p.xp == null ? '' : '+' + String(p.xp) + ' XP' });
    if (popXp.el.hidden !== (p.xp == null)) popXp.el.hidden = p.xp == null;
    const b = p.beast && p.beast.id ? p.beast : null;
    if (popBeast.hidden !== !b) popBeast.hidden = !b;
    if (b) {
      put(popBeastPic, beastPic(b.id, b.name));
      setText(popBeastText, t('duelmap.chestBeast', { beast: b.name || '' }));
    }
    popTimer = setTimeout(() => { popTimer = 0; fire(popClose); }, POP_MS);
  }

  const cardBox = el('div', 'hm-card');
  const mapBox = el('div', 'hm-map');
  mapBox.append(scroller, chip, pop, cardBox);

  const freeBtn = button({ label: t('duelmap.free'), className: 'hm-free', ui: 'huntmap-free', act: 'free', onClick: () => fire(freeHunt) });
  const huntSmall = el('span', 'hm-hunt-line');
  const huntData = (d) => ({
    kind: 'secondary', label: [t('duelmap.hunt'), huntSmall], icon: huntPaw, className: 'hm-hunt', ui: 'huntmap-hunt', act: 'hunt',
    disabled: !d.told, onClick: () => fire(hunt),
  });
  const huntPaw = pic('pawprint');
  const huntBtn = button(huntData({}));
  const foot = el('div', 'hm-foot');
  foot.append(freeBtn.el, huntBtn.el);

  const col = el('div', 'hm-col');
  col.append(hintBox, mapBox, foot);
  const side = el('div', 'hm-side');

  /* ---------- journey list (desktop) ---------- */
  const journey = el('nav', 'hm-journey');
  const jHead = el('p', 'hm-jhead');
  const jIco = el('span', 'hm-jico');
  put(jIco, pic('map'));
  jHead.append(jIco, el('span', '', t('duelmap.journey')));
  const jList = el('div', 'hm-jlist');
  journey.append(jHead, jList);
  const jRows = [];
  function paintJourney(d) {
    const regions = Array.isArray(d.regions) ? d.regions : [];
    while (jRows.length < regions.length) {
      const r = jRows.length;
      const b = rowEl('card', 'button', 'hm-jrow');
      b.type = 'button';
      const thumb = el('span', 'hm-jthumb');
      const name = el('span', 'hm-jname');
      const stars = pillEl('span', 'hm-jstars');
      const sIco = el('span', 'hm-ico');
      put(sIco, pic('star'));
      const sNum = el('span', '');
      stars.append(sIco, sNum);
      const word = hint({ text: '' });
      word.el.classList.add('hm-jword');
      b.append(thumb, name, stars, word.el);
      arm(b, { act: 'jrow', id: String(r), ui: 'huntmap-journey-row' }, () => fire(regionTap, r));
      jRows.push({ el: b, thumb, name, sNum, word, state: '', src: '' });
    }
    const rows = [];
    for (let r = regions.length - 1; r >= 0; r--) {
      const rg = regions[r];
      const row = jRows[r];
      setText(row.name, regionName(rg.id));
      setText(row.sNum, (rg.stars | 0) + '/' + (rg.of | 0));
      setVar(row.el, '--hm-tint', rg.tint || '');
      const st = rg.state || 'locked';
      family(row.el, 'hm-reg-', st);
      if (row.state !== st) {
        row.state = st;
        row.ico = st === 'done' ? pic('check') : st === 'locked' ? pic('lock') : null;
      }
      row.word.update({ icon: row.ico, text: t(st === 'done' ? 'duelmap.regionDone' : st === 'here' ? 'duelmap.regionNow' : 'duelmap.regionLocked') });
      const src = rg.bgThumb || '';
      if (row.src !== src) {
        row.src = src;
        if (src) {
          const img = el('img', '');
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.src = src;
          row.thumb.replaceChildren(img);
        } else row.thumb.replaceChildren();
      }
      rows.push(row.el);
    }
    setKids(jList, rows);
  }

  /* the region in the middle of the board view is marked seen in the journey list (desktop only) */
  function markSeen() {
    raf = 0;
    if (dead || !wide() || !regionEls.length) return;
    const mid = scroller.scrollTop + scroller.clientHeight / 2;
    let seen = -1;
    regionEls.forEach((g, r) => {
      if (g.el.offsetTop <= mid && g.el.offsetTop + g.el.offsetHeight > mid) seen = r;
    });
    jRows.forEach((row, r) => setClass(row.el, 'hm-seen', r === seen));
    /* keep the seen row centred in the list */
    const row = jRows[seen];
    if (row && seen !== lastSeen) {
      lastSeen = seen;
      jList.scrollTop = Math.max(0, row.el.offsetTop - (jList.clientHeight - row.el.offsetHeight) / 2);
    }
  }
  let lastSeen = -1;
  const onScroll = () => {
    if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(markSeen);
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- scrolling: start with the "now" pin a little below the middle; keep the bottom distance on resize ---------- */
  function pinTop(id) {
    const x = nodes.get(id);
    if (!x) return null;
    const g = regionEls[x.r];
    return g.el.offsetTop + x.pin.el.offsetTop;
  }
  function chestTop(id) {
    for (const g of regionEls) {
      const c = g && g.chests.get(id);
      if (c) return g.el.offsetTop + c.el.offsetTop;
    }
    return null;
  }
  function scrollToY(y, smooth) {
    if (y == null) return;
    const top = Math.max(0, y - scroller.clientHeight * 0.55);
    if (smooth && typeof scroller.scrollTo === 'function') scroller.scrollTo({ top, behavior: 'smooth' });
    else scroller.scrollTop = top;
  }
  function show(id) {
    if (dead || !id) return;
    const y = nodes.has(id) ? pinTop(id) : chestTop(id);
    if (y == null) return;
    const view = scroller.scrollTop;
    if (y < view + 24 || y > view + scroller.clientHeight - 24) scrollToY(y, true);
  }
  let fromBottom = null;
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
      if (fromBottom != null) scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight - fromBottom;
    })
    : null;
  if (ro) ro.observe(board);
  scroller.addEventListener('scroll', () => {
    fromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
  }, { passive: true });
  function placeStart(d) {
    if (placed || !d.told || !scroller.isConnected || !scroller.clientHeight) return;
    const id = d.look ? null : nowId(d);
    const y = d.look ? chestTop(d.look) : pinTop(id);
    if (y == null) return;
    placed = true;
    scrollToY(y, false);
    fromBottom = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
  }

  /* ---------- a won map match: the figure walks from the won home to the next; the stars pop ---------- */
  function playWon(d) {
    const w = d.won && typeof d.won === 'object' ? d.won : null;
    const sig = w ? w.from + '|' + (w.stars || []).join(',') : '';
    if (sig === wonSig) return;
    wonSig = sig;
    if (!w || !figure.isConnected || typeof figure.animate !== 'function') return;
    const from = nodes.get(w.from);
    if (from && Array.isArray(w.stars)) {
      w.stars.forEach((s, k) => {
        const star = from.pin.starEls[s];
        if (star && typeof star.animate === 'function') {
          star.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.6)' }, { transform: 'scale(1)' }],
            { duration: 400, delay: k * 250, fill: 'backwards' });
        }
      });
    }
    if (!from || reduced()) return;
    const a = from.pin.el.getBoundingClientRect();
    const b = figure.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    figure.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 24}px)`, offset: 0.5 },
      { transform: 'translate(0, 0)' },
    ], { duration: 1100, easing: 'ease-in-out' });
  }

  /* ---------- orientation and width ---------- */
  const mq = (q) => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q) : null);
  const orient = mq('(orientation: landscape)');
  const still = mq('(prefers-reduced-motion: reduce)');
  const land = () => !!(orient && orient.matches);
  const reduced = () => !!(still && still.matches);
  const wide = () => typeof document !== 'undefined' && document.body && document.body.classList.contains('scr-desk');
  let placedIn = null;
  function placeDetail() {
    const target = land() ? side : cardBox;
    if (placedIn !== target) {
      placedIn = target;
      target.append(detail);
    }
  }
  const onOrient = () => {
    placeDetail();
    paintDetail(last);
    paintBoard(last);
  };
  if (orient) orient.addEventListener('change', onOrient);

  const root = el('div', 'hm-root');
  root.append(journey, col, side);

  const frame = panel({
    kind: 'full',
    ui: 'huntmap',
    closeUi: 'huntmap-close',
    title: t('duelmap.title'),
    closeLabel: t('duel.close'),
    onClose: () => fire(close),
    body: [root],
  });

  loadFeature('huntmap').catch(() => {});

  function update(data) {
    if (dead) return;
    const d = data && typeof data === 'object' ? data : {};
    if (d.pending === false) pressed = false;
    last = d;
    placeDetail();
    paintBoard(d);
    const hints = Array.isArray(d.hints) ? d.hints.slice(0, 2) : [];
    paintHintList(hintBox, hintEls, hints, 'huntmap-hint');
    if (hintBox.hidden !== !hints.length) hintBox.hidden = !hints.length;
    const ts = d.totalStars || {};
    setText(chipNum, (ts.have | 0) + '/' + (ts.of | 0));
    if (chip.hidden !== !d.told) chip.hidden = !d.told;
    setText(huntSmall, d.next && Array.isArray(d.regions) && d.regions[d.next.region]
      ? t('duelmap.nextShort', { region: regionName(d.regions[d.next.region].id), done: d.next.done, of: d.next.of })
      : '');
    huntBtn.update(huntData(d));
    paintDetail(d);
    paintPop(d);
    paintJourney(d);
    placeStart(d);
    if (!placed && d.told && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => placeStart(last));
    const sel = d.selected || '';
    if (sel !== selSig) { selSig = sel; if (sel && placed) show(sel); }
    const look = d.look || '';
    if (look !== lookSig) { lookSig = look; if (look && placed) show(look); }
    playWon(d);
    onScroll();
  }

  function destroy() {
    if (dead) return;
    dead = true;
    if (popTimer) clearTimeout(popTimer);
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    if (orient) orient.removeEventListener('change', onOrient);
    scroller.removeEventListener('scroll', onScroll);
    frame.destroy();
  }

  update({});
  return { el: frame.el, update, show, destroy };
}
