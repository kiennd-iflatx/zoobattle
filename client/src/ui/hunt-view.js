/**
 * Hunt screen (target 23, contract 23): choose one of three homes, see the deck, fight.
 * Pure view: no game, sound, storage or network. Texts come from `t`, everything else from update(data);
 * every action goes out through a callback. Pictures (beast pictures, the host's face) come in as nodes.
 *
 * createHuntView({ t, tn, icon, close, help, choose, bigCard, editDeck, openMap, fight })
 *   -> { el, update(data), destroy() }
 *
 * data = {
 *   homes: null | [{ name?, key?, face: Node, best: Card | null, bestName?: string }]   null = waiting
 *   deck: [Card] (12)       at: 0..2       gift?: card id       lesson?: bool       pending?: bool
 *   map: { next: undefined | null | { regionId, done, of, bossName }, hints: [{ comboId, beastName,
 *          regionId, n?, boss? }], tint: colour, picture: Node } | null
 * }
 * Card = { id, kind: 'beast'|'trick', el, rarity, stars, picture: Node, trick?: 'trap'|'spell' }
 * The selected home (0..2) is the view's own state: it starts at 0 whenever new homes arrive.
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { arm, node, setAttr, setClass, setText } from '../ui2/live.js';
import { beastCard } from '../ui2/beast.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { avatarEl, floatPill } from '../ui2/widgets.js';

const ELEMENTS = { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' };
const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const HOLD_MS = 500;

/** Put one node (or nothing) in a box; same node = no DOM write. */
function put(box, child) {
  const n = node(child);
  if (n && n.nodeType) {
    if (box.firstChild !== n || box.childNodes.length !== 1) box.replaceChildren(n);
  } else if (box.firstChild) box.replaceChildren();
}

function rankOf(card) {
  return card && RANKS.includes(card.rarity) ? card.rarity : 'common';
}

export function createHuntView({
  t,
  tn,
  icon,
  close,
  help,
  choose,
  bigCard,
  editDeck,
  openMap,
  fight,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  let last = {};
  let selected = 0;
  let homesSig = '';
  let pressed = false;
  let dead = false;

  /* ---------- one card for the kit's beastCard: element, rarity, stars, badge (a trick: the trap / spell picture) ---------- */
  const starIcon = () => pic('star');
  /** `ref` keeps the badge picture nodes of one card (a node lives in one place). */
  function cardData(card, ref, size, extra) {
    const c = card || {};
    const trick = c.kind === 'trick';
    const badgeName = trick ? (c.trick === 'spell' ? 'sparkle' : 'net') : ELEMENTS[c.el] || '';
    if (badgeName && !ref[badgeName]) ref[badgeName] = pic(badgeName);
    return {
      pic: c.picture, size, starIcon,
      rarity: trick ? 'common' : rankOf(c),
      element: trick || !ELEMENTS[c.el] ? '' : c.el,
      stars: trick ? 0 : Math.min(5, c.stars | 0),
      badge: badgeName ? ref[badgeName] : null,
      ...extra,
    };
  }

  /* ---------- header: paw + title, ?, ✕ ---------- */
  const helpBtn = button({
    kind: 'icon', glyph: '?', label: t('duel.howTo'), className: 'hu-help', ui: 'hunt-help', act: 'help',
    onClick: () => fire(help),
  });

  /* ---------- the Bản đồ săn pill (floats above the panel, target 23) and the hints ---------- */
  const mapIcon = pic('map');
  const mapIconLeft = pic('map');
  const stripData = (line, picture) => ({
    ui: 'hunt-map', act: 'map', label: t('duelmap.open'), sub: line, pic: picture, icon: mapIcon,
    ariaLabel: line ? t('duelmap.open') + ': ' + line : t('duelmap.open'),
    onClick: () => fire(openMap),
  });
  const strip = floatPill(stripData('', mapIconLeft));
  const hints = el('div', 'hu-hints');
  const hintRows = [];

  function hintText(h) {
    const where = h.boss
      ? t('duelmap.boss_' + h.regionId)
      : t('duelmap.where', { region: t('duelmap.region_' + h.regionId), n: h.n });
    return t('duelmap.hint', { combo: t('duel.combo_' + h.comboId), beast: h.beastName || '', where });
  }

  function paintMap(d) {
    const m = d.map && typeof d.map === 'object' ? d.map : null;
    const list = m && Array.isArray(m.hints) ? m.hints.slice(0, 2) : [];
    const hide = !!d.lesson || !m || (m.next === undefined && list.length === 0);
    if (strip.el.hidden !== hide) strip.el.hidden = hide;
    if (hints.hidden !== (hide || list.length === 0)) hints.hidden = hide || list.length === 0;
    if (hide) return;
    const next = m.next;
    let line = '';
    if (next === null) line = t('duelmap.allDone');
    else if (next && typeof next === 'object') {
      line = t('duelmap.next', {
        region: t('duelmap.region_' + next.regionId), done: next.done, of: next.of, boss: next.bossName || '',
      });
    }
    strip.update(stripData(line, next && typeof next === 'object' && m.picture ? m.picture : mapIconLeft));
    while (hintRows.length < list.length) {
      const row = el('p', 'hu-hint');
      const ico = el('span', 'hu-hint-ico');
      put(ico, pic('sparkle'));
      const text = el('span', 'hu-hint-text');
      row.append(ico, text);
      hintRows.push({ row, text });
    }
    list.forEach((h, i) => setText(hintRows[i].text, hintText(h)));
    const rows = hintRows.slice(0, list.length).map((r) => r.row);
    if (hints.childNodes.length !== rows.length || rows.some((r, i) => hints.childNodes[i] !== r)) hints.replaceChildren(...rows);
  }

  /* ---------- the three homes ---------- */
  const homesBox = el('div', 'hu-homes');
  const homeCards = [];
  function homeCard(i) {
    const b = el('button', 'hu-home');
    b.type = 'button';
    const face = avatarEl('span', 'hu-face');
    const name = el('span', 'hu-name');
    const art = beastCard({ size: 'sm' });
    setClass(art.el, 'hu-beast', true);
    const tag = el('span', 'hu-tag');
    b.append(face, name, art.el, tag);
    const card = { el: b, face, name, art, tag, icons: {}, i };
    return card;
  }
  for (let i = 0; i < 3; i++) homeCards.push(homeCard(i));

  function homeName(h) {
    if (!h) return '';
    if (h.key) return t(h.key);
    return h.name == null ? '' : String(h.name);
  }

  function paintHomes(d) {
    const waiting = !Array.isArray(d.homes);
    const list = waiting ? [null, null, null] : d.homes.slice(0, 3);
    setClass(homesBox, 'hu-one', list.length === 1);
    setClass(homesBox, 'hu-waiting', waiting);
    const used = homeCards.slice(0, list.length);
    if (homesBox.childNodes.length !== used.length || used.some((c, i) => homesBox.childNodes[i] !== c.el)) {
      homesBox.replaceChildren(...used.map((c) => c.el));
    }
    list.forEach((h, i) => {
      const c = homeCards[i];
      setClass(c.el, 'hu-wait', waiting);
      if (waiting) {
        c.el.disabled = true;
        arm(c.el, {}, null);
        setAttr(c.el, 'aria-label', null);
        setAttr(c.el, 'aria-pressed', null);
        put(c.face, null);
        setText(c.name, '');
        if (c.art.el.hidden) c.art.el.hidden = false;
        if (c.tag.hidden) c.tag.hidden = false;
        c.art.update(cardData(null, c.icons, 'sm'));
        setText(c.tag, '');
        return;
      }
      if (c.el.disabled) c.el.disabled = false;
      arm(c.el, { act: 'home', id: String(i), ui: 'hunt-home' }, () => {
        if (c.held) { c.held = false; return; }
        pick(i);
      });
      put(c.face, h && h.face);
      const name = homeName(h);
      setText(c.name, name);
      setAttr(c.name, 'title', name || null);
      const best = h && h.best && typeof h.best === 'object' ? h.best : null;
      if (c.art.el.hidden !== !best) c.art.el.hidden = !best;
      if (c.tag.hidden !== !best) c.tag.hidden = !best;
      if (best) {
        c.art.update(cardData(best, c.icons, 'sm', { name: h.bestName ? String(h.bestName) : '' }));
        setText(c.tag, t('duel.rank_' + rankOf(best)));
      }
      const words = [name, best && h.bestName ? h.bestName : '', best ? t('duel.rank_' + rankOf(best)) : '']
        .filter(Boolean).join(' · ');
      setAttr(c.el, 'aria-label', words || null);
    });
    paintSelected(waiting ? -1 : selected, list.length);
  }

  function paintSelected(sel, count) {
    homeCards.forEach((c, i) => {
      const on = i === sel && i < count;
      setClass(c.el, 'hu-on', on);
      setAttr(c.el, 'aria-pressed', sel < 0 || i >= count ? null : on ? 'true' : 'false');
    });
  }

  function pick(i) {
    const list = Array.isArray(last.homes) ? last.homes : null;
    if (!list || i < 0 || i >= list.length) return;
    if (i !== selected) {
      selected = i;
      paintSelected(selected, list.length);
    }
    fire(choose, i);
  }

  /* long press on a home card = its beast shown big; the click that ends the press does nothing else */
  let holdTimer = 0;
  let holdCard = null;
  const clearHold = () => {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = 0;
    holdCard = null;
  };
  const onDown = (e) => {
    const hit = e.target && e.target.closest ? e.target.closest('.hu-home') : null;
    const c = hit ? homeCards.find((x) => x.el === hit) : null;
    if (!c || hit.disabled) return;
    clearHold();
    holdCard = c;
    c.held = false;
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      const h = Array.isArray(last.homes) ? last.homes[c.i] : null;
      if (!h || !h.best) return;
      c.held = true;
      fire(bigCard, h.best);
    }, HOLD_MS);
  };
  homesBox.addEventListener('pointerdown', onDown);
  homesBox.addEventListener('pointerup', clearHold);
  homesBox.addEventListener('pointercancel', clearHold);
  homesBox.addEventListener('pointerleave', clearHold);
  const noMenu = (e) => { if (holdCard || (e.target && e.target.closest && e.target.closest('.hu-home'))) e.preventDefault(); };
  homesBox.addEventListener('contextmenu', noMenu);

  /* ---------- the deck: 12 mini cards (6 × 2 on a phone, 12 × 1 wider), keyed by id ---------- */
  const deckBox = el('div', 'hu-deck');
  deckBox.setAttribute('role', 'group');
  setAttr(deckBox, 'aria-label', t('duel.deck'));
  /* a row wider than its box slides with the wheel too (a mouse has no swipe) */
  deckBox.addEventListener('wheel', (e) => { if (deckBox.scrollWidth > deckBox.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { deckBox.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  const minis = new Map();
  function miniOf(key) {
    let m = minis.get(key);
    if (!m) {
      const api = beastCard({ size: 'xs' });
      setClass(api.el, 'hu-mini', true);
      m = { el: api.el, api, icons: {}, key, card: null };
      minis.set(key, m);
    }
    return m;
  }
  function paintDeck(d) {
    const cards = Array.isArray(d.deck) ? d.deck : [];
    const seen = new Map();
    const keep = [];
    for (const card of cards) {
      const id = String(card && card.id != null ? card.id : '?');
      const k = (seen.get(id) || 0) + 1;
      seen.set(id, k);
      const key = k === 1 ? id : id + '#' + k;
      const m = miniOf(key);
      m.card = card;
      m.api.update(cardData(card, m.icons, 'xs', {
        ui: 'hunt-card', act: 'card', id: key, label: card && card.name ? String(card.name) : '',
        onClick: () => { if (m.card) fire(bigCard, m.card, Array.isArray(last.deck) ? last.deck : []); },
      }));
      setClass(m.el, 'hu-fresh', !!d.gift && card && card.id === d.gift && k === 1);
      keep.push(m.el);
    }
    for (const [key, m] of minis) if (!keep.includes(m.el)) minis.delete(key);
    if (deckBox.childNodes.length !== keep.length || keep.some((n, i) => deckBox.childNodes[i] !== n)) deckBox.replaceChildren(...keep);
  }

  /* ---------- deck button and Đánh ---------- */
  const pencil = pic('pencil');
  const deckData = (d) => ({
    label: [t('duel.deckN', { n: (d.at | 0) + 1 }), pencil],
    ariaLabel: t('duel.deckTitle') + ' · ' + t('duel.deckN', { n: (d.at | 0) + 1 }),
    className: 'hu-deckbtn', ui: 'hunt-deck', act: 'deck',
    onClick: () => fire(editDeck),
  });
  const deckBtn = button(deckData({}));
  const goData = (d) => {
    const ready = Array.isArray(d.homes) && d.homes.length > 0;
    return {
      kind: 'gold', label: t('duel.fight'), className: 'hu-go', ui: 'hunt-fight', act: 'fight',
      busy: !!d.pending || pressed,
      disabled: !ready,
      onClick: () => {
        if (pressed || last.pending || !Array.isArray(last.homes) || !last.homes.length) return;
        pressed = true;
        goBtn.update(goData(last));
        fire(fight, selected);
      },
    };
  };
  const goBtn = button(goData({}));

  const bottom = el('div', 'hu-bottom');
  bottom.append(deckBox, deckBtn.el, goBtn.el);

  const root = el('div', 'hu-root');
  root.append(hints, homesBox, bottom);

  const frame = panel({
    kind: 'full',
    fit: true,
    ui: 'hunt',
    closeUi: 'hunt-close',
    title: t('duel.hunt'),
    above: strip,
    titleIcon: pic('pawprint'),
    closeLabel: t('duel.close'),
    actions: [helpBtn],
    onClose: () => fire(close),
    body: [root],
  });

  loadFeature('hunt').catch(() => {});

  function update(data) {
    if (dead) return;
    const d = data && typeof data === 'object' ? data : {};
    const sig = Array.isArray(d.homes)
      ? d.homes.map((h) => [h && h.key, h && h.name, h && h.best && h.best.id].join('|')).join('/')
      : '';
    if (sig !== homesSig || (!Array.isArray(d.homes) && Array.isArray(last.homes)) || (Array.isArray(d.homes) && !Array.isArray(last.homes))) {
      selected = 0;
      homesSig = sig;
    }
    if (Array.isArray(d.homes) && selected >= d.homes.length) selected = 0;
    if (d.pending === false) pressed = false;
    last = d;
    paintMap(d);
    paintHomes(d);
    paintDeck(d);
    deckBtn.update(deckData(d));
    goBtn.update(goData(d));
  }

  function destroy() {
    if (dead) return;
    dead = true;
    clearHold();
    homesBox.removeEventListener('pointerdown', onDown);
    homesBox.removeEventListener('pointerup', clearHold);
    homesBox.removeEventListener('pointercancel', clearHold);
    homesBox.removeEventListener('pointerleave', clearHold);
    homesBox.removeEventListener('contextmenu', noMenu);
    frame.destroy();
  }

  update({});
  return { el: frame.el, update, destroy, get selected() { return selected; } };
}
